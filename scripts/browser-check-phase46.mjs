// Phase 46 表示整合点検 実ブラウザ検証（assert型）
// 世界選択詳細（報酬タブ）でおもちゃ/魔法両国の報酬・衣装文言、
// Phase 46表示、通常版に検証ロジックなし、スマホ横844×390。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile, ensureDifficultyProgress,
  ensureProfileFields } from '../src/run/run.js';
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
const normalBase = 'file://' + root + 'index.html?fast=1&fx=skip';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase46-${name}.png`) });

function clearedProfile() {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl'))
    p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play'))
    p.unlockedLaws.push('endless-play');
  p.tutorial = { ...p.tutorial, status: 'legacy', mode: 'skip',
    stage: 'done' };
  ensureDifficultyProgress(p);
  ensureProfileFields(p);
  return p;
}
async function loadNormal() {
  await page.goto(normalBase);
  await page.evaluate(json => {
    localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json);
  }, serializeProfile(clearedProfile()));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
}
async function openWorldRewards(countryId) {
  await tid('facility-train').click();
  await page.waitForSelector('[data-testid="world-select"]');
  await sleep(500);
  await tid(`route-${countryId}`).click(); await sleep(300);
  await tid('world-tab-rewards').click(); await sleep(300);
  return tid('world-board-body').innerText();
}

// 1) Phase 46表示・通常版に検証ロジックなし
await page.goto(normalBase + '&title=1');
await page.waitForSelector('[data-testid="title-version"]',
  { timeout: 15000 });
check('Phase 46表示',
  (await tid('title-version').innerText()).includes('Phase 46'));
const indexHtml = readFileSync(root + 'index.html', 'utf8');
check('通常版に検証ロジック・有効化コードなし',
  !/storybook-dev11|__sbDev|allowLockedOutfitSelection: true|検証用・未解放/
    .test(indexHtml));
check('通常版に旧表記なし（衣装は後日・未制作名称未確定・Hard未実装）',
  !/初回固定報酬・衣装は後日|限定衣装：未制作|Hard初回攻略報酬予定|難易度選択 Hard（未実装/.test(indexHtml));

// 2) おもちゃの国 報酬タブ
await loadNormal();
const toyText = await openWorldRewards('toy');
check('おもちゃ報酬に黒薔薇のドレス（仮）・Hard初回完全手動クリア',
  toyText.includes('黒薔薇のドレス（仮）') &&
  toyText.includes('Hard初回完全手動クリア'), toyText.slice(0, 600));
check('おもちゃ報酬に桜の振袖（仮）・Expert準備中・その他5種未決定',
  toyText.includes('桜の振袖（仮）') &&
  toyText.includes('Expert（準備中）') &&
  toyText.includes('その他5種は入手方法未決定'));
check('おもちゃ難易度別報酬に2倍・衣装以外未決定・Expert/Lunatic準備中',
  toyText.includes('Normal最終ボス報酬の2倍') &&
  toyText.includes('衣装以外の初回固定報酬は未決定') &&
  toyText.includes('Expert／Lunatic：準備中') &&
  !toyText.includes('衣装は後日'));
await shot('world-toy-rewards');

// 3) 魔法の国 報酬タブ（同一画面で国切替）
await tid('route-magic').click(); await sleep(300);
const magicText = await tid('world-board-body').innerText();
check('魔法報酬に衣装8種入手方法未決定（仮名）',
  magicText.includes('天才魔法少女の衣装8種は入手方法未決定') &&
  magicText.includes('名称は仮名') &&
  !magicText.includes('限定衣装：未制作'), magicText.slice(0, 600));
check('魔法難易度別報酬にHard以降準備中',
  magicText.includes('Hard以降') && magicText.includes('準備中'));
await shot('world-magic-rewards');

// 4) スマホ横844×390（おもちゃ報酬タブ）
await page.setViewportSize({ width: 844, height: 390 });
await loadNormal();
const mobileText = await openWorldRewards('toy');
check('スマホ横で報酬文言表示・横スクロールなし',
  mobileText.includes('黒薔薇のドレス（仮）') &&
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 1));
await shot('world-toy-rewards-mobile');

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
