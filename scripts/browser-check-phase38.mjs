// Phase 38 入手方法文言修正 実ブラウザ検証（assert型）
// 魔法絵本カード詳細（通常／中ボス固定／最終ボス／限定）の入手方法表示と
// スマホ横表示を確認する。公開反映はしない。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, grantCards, ensureProfileFields,
} from '../src/run/run.js';
import { collectionTargetCards } from '../src/data/library.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs'], { stdio: 'inherit' });
mkdirSync(root + 'screenshots', { recursive: true });
const policyPath =
  '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox'];
if (existsSync(policyPath)) args.push(
  `--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage(
  { viewport: { width: 1600, height: 900 }, hasTouch: true });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' &&
  !/fonts\.|net::|Failed to load resource/.test(m.text()))
  errors.push(m.text()); });
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase38-${name}.png`) });

function magicProfile() {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl')) p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play')) p.unlockedLaws.push('endless-play');
  grantCards(p, collectionTargetCards('magic').map(c => c.cardId));
  ensureProfileFields(p);
  return p;
}
async function loadLibrary(profile) {
  profile.tutorial = { ...profile.tutorial, status: 'legacy', mode: 'skip', stage: 'done' };
  await page.goto(base + '?fast=1&fx=skip');
  await page.evaluate(json => {
    localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json);
    localStorage.removeItem('storybook-phase02-run');
    localStorage.removeItem('storybook-phase03-checkpoint');
  }, serializeProfile(profile));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
  await tid('facility-library').click();
  await page.waitForSelector('[data-testid="library-stage"]');
  await sleep(400);
  await tid('library-open-book').click();
  await sleep(600);
}
// カード一覧をページ送りして対象カードの詳細を開き、入手方法文を返す
async function obtainTextOf(cardId) {
  for (let i = 0; i < 8; i++) {
    const card = page.locator(
      `[data-testid="library-card"][data-card-id="${cardId}"] .library-card-face`);
    if (await card.count()) {
      await card.first().click();
      await sleep(400);
      const detail = tid('library-card-detail');
      if (await detail.count())
        return (await detail.innerText()).replace(/\s+/g, ' ');
      return '';
    }
    const next = tid('library-page-next');
    if (!(await next.count()) || await next.isDisabled()) break;
    await next.click();
    await sleep(350);
  }
  return '';
}
async function closeDetail() {
  const close = tid('library-card-detail-close');
  if (await close.count()) { await close.click(); await sleep(300); }
}

await page.goto(base);
await sleep(800);
const titleText = await page.locator('body').innerText();
check('通常版タイトル・Phase 38表示',
  titleText.includes('境界列車と幻想の絵本') && titleText.includes('Phase 38'));

await loadLibrary(magicProfile());
await tid('library-book-magic').click(); await sleep(800);
await tid('library-chapter-cards').click(); await sleep(400);
check('魔法絵本カード一覧が見開き8枚表示', await tid('library-card').count() === 8);

const cases = [
  ['mgc_n01', '入手方法：魔法の国の報酬抽選・宝箱・イベント（通常召喚の対象外）', 'normal'],
  ['mgc_sr01', '入手方法：魔法の国中ボス討伐報酬（撃破のたびに獲得、所持上限3枚）', 'sr01'],
  ['mgc_ur01', '入手方法：魔法の国最終ボス討伐報酬（初回完全手動クリア固定）・魔法の国報酬抽選のUR枠', 'ur01'],
  ['mgc_sr05', '入手方法：魔法の国限定召喚（限定カード）', 'limited'],
];
for (const [cardId, expected, shotName] of cases) {
  const text = await obtainTextOf(cardId);
  check(`${cardId} 詳細の入手方法が現行仕様どおり`,
    text.includes(expected) && !/未確定|候補/.test(text), text.slice(0, 200));
  await page.mouse.move(8, 8); await sleep(350);
  await shot(shotName);
  await closeDetail();
  // 次の対象は一覧先頭から探し直すため章を再表示する
  await tid('library-chapter-world').click(); await sleep(300);
  await tid('library-chapter-cards').click(); await sleep(400);
}

// スマホ横: 中ボス固定カード詳細が収まり横スクロールなし
await page.setViewportSize({ width: 844, height: 390 });
await sleep(400);
const mobileText = await obtainTextOf('mgc_sr01');
check('スマホ横844×390でmgc_sr01詳細表示・画面内に収まり横スクロールなし',
  mobileText.includes('魔法の国中ボス討伐報酬') &&
  await page.evaluate(() => {
    const r = document.querySelector('[data-testid="library-card-detail"]')
      .getBoundingClientRect();
    return document.documentElement.scrollWidth <= window.innerWidth + 1 &&
      r.top >= -1 && r.bottom <= window.innerHeight + 1 &&
      r.left >= -1 && r.right <= window.innerWidth + 1;
  }),
  mobileText.slice(0, 200));
await page.mouse.move(8, 8); await sleep(350);
await shot('mobile-sr01');

// 通常版に検証ロジックなし・dev版もPhase 38
const indexHtml = readFileSync(root + 'index.html', 'utf8');
const devHtml = readFileSync(root + 'dev.html', 'utf8');
check('通常版に検証ロジックなし・dev版はPhase 38',
  !indexHtml.includes('storybook-dev11') &&
  devHtml.includes('storybook-dev11') &&
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 38'") &&
  !indexHtml.includes('正式な入手表は未確定'));
check('ページエラーなし', errors.length === 0, errors.join(' | '));

await browser.close();
console.log(`\nPhase 38 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
