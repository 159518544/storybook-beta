// Phase 45 検証版で未解放衣装も着せ替え可能化 実ブラウザ検証（assert型）
// 検証版: 未解放衣装の立ち絵表示・試着・確定・再読み込み保持・戦闘反映
// 通常版: ？表示・使用不可維持。スマホ横844×390。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, ensureDifficultyProgress,
  ensureProfileFields, selectProfileLeader,
} from '../src/run/run.js';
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
const devBase = 'file://' + root + 'dev.html?fast=1&fx=skip';
const normalBase = 'file://' + root + 'index.html?fast=1&fx=skip';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase45-${name}.png`) });
const profile = () => page.evaluate(() => window.__game.getProfile());

function leadersProfile(leaderId) {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.countryProgress.magic.normal.clears = 1;
  p.countryProgress.magic.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  for (const id of ['doll-girl', 'magic-girl'])
    if (!p.unlockedLeaders.includes(id)) p.unlockedLeaders.push(id);
  for (const id of ['endless-play', 'endless-quest'])
    if (!p.unlockedLaws.includes(id)) p.unlockedLaws.push(id);
  p.tutorial = { ...p.tutorial, status: 'legacy', mode: 'skip',
    stage: 'done' };
  ensureDifficultyProgress(p);
  ensureProfileFields(p);
  selectProfileLeader(p, leaderId);
  return p;
}
async function loadDev(leaderId) {
  await page.goto(devBase);
  await page.evaluate(json => {
    localStorage.clear();
    localStorage.setItem(
      'storybook-dev11:storybook-phase02-profile', json);
  }, serializeProfile(leadersProfile(leaderId)));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
}
async function openCloset() {
  await tid('facility-restroom').click();
  await page.waitForSelector('[data-testid="rest-room-stage"]');
  await sleep(600);
  await tid('rest-furniture-closet').click(); await sleep(400);
}

// 1) タイトル・通常版に検証有効化コードなし
await page.goto(normalBase + '&title=1');
await page.waitForSelector('[data-testid="title-version"]',
  { timeout: 15000 });
check('Phase 45表示',
  (await tid('title-version').innerText()).includes('Phase 45'));
const indexHtml = readFileSync(root + 'index.html', 'utf8');
check('通常版に検証ロジック・有効化コードなし',
  !/storybook-dev11|__sbDev|allowLockedOutfitSelection: true|検証用・未解放/
    .test(indexHtml));
check('検証版に有効化コードあり',
  readFileSync(root + 'dev.html', 'utf8')
    .includes('allowLockedOutfitSelection: true'));

// 2) 検証版・人形の少女: 未解放衣装も表示・着せ替え可能
await loadDev('doll-girl');
await openCloset();
const panelText = await tid('rest-costume-panel').innerText();
check('検証版衣装一覧11種すべて立ち絵表示・？なし',
  await tid('outfit-select').count() === 11 &&
  await page.locator('[data-testid="outfit-select"] img.rest-costume-img')
    .count() === 11 &&
  await page.locator('.rest-costume-silhouette').count() === 0 &&
  await page.locator('[data-testid="outfit-select"].locked').count() === 0);
check('未解放衣装名と検証用ラベル・入手条件が表示される',
  panelText.includes('桜の振袖') &&
  panelText.includes('検証用・未解放') &&
  panelText.includes('Expert初回完全手動クリアで解放（Expertは準備中）') &&
  panelText.includes('入手方法は未決定（後日決定）'),
  panelText.slice(0, 600));
await shot('dev-costume-list');
await page.locator(
  '[data-testid="outfit-select"][data-outfit-id="doll-girl-expert"]')
  .click();
await sleep(300);
check('Expert衣装を試着でき鏡に表示（セーブ未変更）',
  await tid('rest-costume-mirror').getAttribute('data-outfit-id') ===
    'doll-girl-expert' &&
  (await page.locator('[data-testid="rest-costume-mirror"] img')
    .getAttribute('src')).includes('doll_girl_expert') &&
  (await profile()).selectedOutfit['doll-girl'] === 'doll-girl-default');
await shot('dev-expert-preview');
await tid('outfit-confirm').click(); await sleep(600);
const afterConfirm = await profile();
check('確定で着替えでき立ち絵反映・解放済みにはならない',
  afterConfirm.selectedOutfit['doll-girl'] === 'doll-girl-expert' &&
  !afterConfirm.unlockedOutfits.includes('doll-girl-expert') &&
  await tid('rest-leader-standee').getAttribute('data-outfit-id') ===
    'doll-girl-expert' &&
  (await tid('rest-leader-img').getAttribute('src'))
    .includes('doll_girl_expert'));
await tid('rest-panel-close').click(); await sleep(300);
await shot('dev-rest-room-expert-outfit');
// 再読み込みで保持され、通常キーには書かれない
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(400);
check('再読み込み後も未解放衣装選択を保持・通常セーブ不変',
  (await profile()).selectedOutfit['doll-girl'] === 'doll-girl-expert' &&
  await page.evaluate(() =>
    localStorage.getItem('storybook-phase03-checkpoint') === null &&
    Object.keys(localStorage)
      .some(k => k.startsWith('storybook-dev11:'))));

// 3) 戦闘表示へ反映
await page.goto(devBase + '&debug=1');
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(400);
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]');
await sleep(300);
for (let i = 0; i < 2 && await tid('difficulty-normal').isHidden(); i++) {
  await tid('difficulty-prev').click(); await sleep(300);
}
await tid('difficulty-normal').click(); await sleep(300);
if (!(await tid('debug-seed').count())) {
  await tid('debug-toggle').click(); await sleep(200);
}
await tid('debug-seed').fill('1');
await tid('debug-depart').click();
await page.waitForSelector('[data-testid="map"]');
await sleep(400);
await page.locator(
  '[data-testid="map-node"][data-available="true"][data-node-type="battle"]')
  .first().click();
await sleep(800);
const battleImg = page.locator('[data-testid="ally-leader"] img.leader-full');
check('戦闘画面の味方リーダーに桜の振袖が反映',
  await battleImg.count() === 1 &&
  (await battleImg.getAttribute('src')).includes('doll_girl_expert'));
await shot('dev-battle-expert-outfit');

// 4) 検証版・天才魔法少女
await loadDev('magic-girl');
await openCloset();
check('天才魔法少女衣装一覧9種すべて立ち絵表示',
  await tid('outfit-select').count() === 9 &&
  await page.locator('[data-testid="outfit-select"] img.rest-costume-img')
    .count() === 9 &&
  (await tid('rest-costume-panel').innerText()).includes('紫の魔女衣装'));
await page.locator(
  '[data-testid="outfit-select"][data-outfit-id="magic-girl-witch"]')
  .click();
await sleep(300);
await tid('outfit-confirm').click(); await sleep(600);
check('天才魔法少女の未解放衣装に着替えでき立ち絵反映',
  (await profile()).selectedOutfit['magic-girl'] === 'magic-girl-witch' &&
  !(await profile()).unlockedOutfits.includes('magic-girl-witch') &&
  (await tid('rest-leader-img').getAttribute('src'))
    .includes('magic_girl_witch'));
await shot('dev-magic-costume-list');

// 5) 通常版は現行維持（？表示・使用不可）
await page.goto(normalBase);
await page.evaluate(json => {
  localStorage.clear();
  localStorage.setItem('storybook-phase02-profile', json);
}, serializeProfile(leadersProfile('doll-girl')));
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(400);
await openCloset();
check('通常版は未解放9種が？表示のまま',
  await tid('outfit-select').count() === 11 &&
  await page.locator('[data-testid="outfit-select"].locked').count() === 9 &&
  await page.locator('.rest-costume-silhouette').count() === 9 &&
  !(await tid('rest-costume-panel').innerText()).includes('桜の振袖'));
await page.locator(
  '[data-testid="outfit-select"][data-outfit-id="doll-girl-expert"]')
  .click();
await sleep(300);
check('通常版ではExpert衣装を使用拒否',
  (await profile()).selectedOutfit['doll-girl'] === 'doll-girl-default' &&
  (await tid('rest-message').innerText()).includes('未解放'));
await shot('normal-costume-list');

// 6) スマホ横844×390（検証版）
await page.setViewportSize({ width: 844, height: 390 });
await loadDev('doll-girl');
await openCloset();
check('スマホ横で検証版衣装一覧11種・横スクロールなし',
  await tid('outfit-select').count() === 11 &&
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 1));
await shot('dev-costume-list-mobile');

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
