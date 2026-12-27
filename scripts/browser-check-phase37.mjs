// Phase 37 時空の記憶書庫・魔法の国絵本 実ブラウザ検証（assert型）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, grantCards, recordLibraryEncounter,
  recordConstellationStar, ensureProfileFields,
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
  { path: join(root, `screenshots/phase37-${name}.png`) });

function magicProfile() {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl')) p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play')) p.unlockedLaws.push('endless-play');
  grantCards(p, collectionTargetCards('magic').map(c => c.cardId));
  recordLibraryEncounter(p, 'lost-magic-creature');
  recordLibraryEncounter(p, 'forbidden-grimoire-guardian');
  const run = { map: { kind: 'constellation' }, country: 'magic',
    difficulty: 'normal' };
  for (const id of ['m1-left', 'm1-center', 'm2-center'])
    recordConstellationStar(p, run, { positionId: id });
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

await page.goto(base);
await sleep(800);
const titleText = await page.locator('body').innerText();
check('通常版タイトル・Phase 37表示',
  titleText.includes('境界列車と幻想の絵本') && titleText.includes('Phase 37'));

// 未解放: 魔法絵本は未公開表示で開けない
await loadLibrary(createProfile());
check('未解放時は魔法絵本が未解放表示',
  await page.evaluate(() => {
    const b = document.querySelector('[data-testid="library-book-magic"]');
    return !!b && b.classList.contains('locked') &&
      b.textContent.includes('未解放の絵本');
  }));
await tid('library-book-magic').click(); await sleep(300);
check('未解放の魔法絵本は開かない', await tid('library-reader').count() === 0);
await shot('locked-select');

// 解放後: 魔法絵本 46/46・完全収集
await loadLibrary(magicProfile());
check('魔法絵本が46/46・完全収集で表示', await page.evaluate(() => {
  const b = document.querySelector('[data-testid="library-book-magic"]');
  return !!b && !b.classList.contains('locked') &&
    b.textContent.includes('魔法の国の絵本') &&
    b.textContent.includes('収集 46 / 46種') &&
    b.textContent.includes('完全収集');
}));
await shot('select');
await tid('library-book-magic').click(); await sleep(800);
check('魔法絵本・世界の記憶が開く',
  await tid('library-reader').count() === 1 &&
  (await tid('library-pages').innerText()).includes('魔法の国の絵本'));
await shot('world');
await tid('library-chapter-cards').click(); await sleep(400);
check('カード一覧が見開き8枚表示', await tid('library-card').count() === 8);
await shot('cards');
await tid('library-chapter-people').click(); await sleep(400);
check('国の住人（魔法）が表示される',
  (await tid('library-pages').innerText()).includes('リーダー'));
await tid('library-chapter-stars').click(); await sleep(600);
check('星座画像・ルート21本・星11個が重なって表示', await page.evaluate(() => {
  const sil = document.querySelector('[data-testid="library-stars-silhouette"]');
  return sil && sil.complete && sil.naturalWidth > 0 &&
    sil.src.includes('magic_constellation') &&
    document.querySelectorAll('[data-testid="library-stars-route"]').length === 21 &&
    document.querySelectorAll('[data-testid="library-star"]').length === 11 &&
    document.querySelectorAll('[data-testid="library-star"][data-lit="1"]').length === 3;
}));
check('星座が見開き全面へ拡大され情報欄と重ならない', await page.evaluate(() => {
  const scene = document.querySelector('[data-testid="library-stars"]')
    .getBoundingClientRect();
  const reader = document.querySelector('[data-testid="library-reader"]')
    .getBoundingClientRect();
  const infoEl = document.querySelector('[data-testid="library-stars-info"]');
  const info = infoEl.getBoundingClientRect();
  const overlap = !(scene.bottom <= info.top || info.bottom <= scene.top ||
    scene.right <= info.left || info.right <= scene.left);
  return scene.width > reader.width * 0.8 && !overlap &&
    infoEl.textContent.includes('魔導書座') &&
    infoEl.textContent.includes('3 / 11星');
}));
await shot('stars');
// 章ボタン到達性（星座表示後も操作できる）
await tid('library-chapter-cards').click(); await sleep(400);
check('星座表示後も章切替できる', await tid('library-card').count() === 8);
await tid('library-back-select').click(); await sleep(400);
check('絵本選択へ戻れる', await page.locator('.library-book').count() === 3);

// スマホ横
await page.setViewportSize({ width: 844, height: 390 });
await sleep(400);
await tid('library-book-magic').click(); await sleep(800);
await tid('library-chapter-stars').click(); await sleep(600);
check('スマホ横844×390で星座表示・横スクロールなし', await page.evaluate(() =>
  document.querySelectorAll('[data-testid="library-star"]').length === 11 &&
  document.documentElement.scrollWidth <= window.innerWidth + 1));
await shot('mobile-stars');

// 通常版に検証ロジックなし
const indexHtml = readFileSync(root + 'index.html', 'utf8');
const devHtml = readFileSync(root + 'dev.html', 'utf8');
check('通常版に検証ロジックなし・dev版はPhase 37',
  !indexHtml.includes('storybook-dev11') &&
  devHtml.includes('storybook-dev11') &&
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 37'"));
check('ページエラーなし', errors.length === 0, errors.join(' | '));

await browser.close();
console.log(`\nPhase 37 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
