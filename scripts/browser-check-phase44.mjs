// Phase 44 人形の少女着せ替え7種 実ブラウザ検証（assert型）
// 休憩室衣装一覧（11種・Hard解放済み・Expert/未決定は未解放）／試着・確定／
// 未解放拒否／戦闘表示／スマホ横844×390。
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
const base = 'file://' + root + 'index.html?fast=1&fx=skip';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase44-${name}.png`) });
const profile = () => page.evaluate(() => window.__game.getProfile());

// おもちゃNormal＋Hardクリア済み（Hard衣装は読み込み時に解放される）
function hardClearedProfile() {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.countryProgress.toy.hard.clears = 1;
  p.countryProgress.toy.hard.firstClear = true;
  p.countryProgress.toy.hard.battlesWon = 1;
  p.skip.firstGrantClaimed.toy.hard = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl'))
    p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play'))
    p.unlockedLaws.push('endless-play');
  p.tutorial = { ...p.tutorial, status: 'legacy', mode: 'skip',
    stage: 'done' };
  ensureDifficultyProgress(p);
  ensureProfileFields(p);
  selectProfileLeader(p, 'doll-girl');
  return p;
}
async function loadProfile(profileOverride = null) {
  await page.goto(base);
  await page.evaluate(json => {
    localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json);
    localStorage.removeItem('storybook-phase02-run');
    localStorage.removeItem('storybook-phase03-checkpoint');
  }, serializeProfile(profileOverride || hardClearedProfile()));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
}

// 1) タイトル・通常版に検証ロジックなし
await page.goto(base + '&title=1');
await page.waitForSelector('[data-testid="title-version"]',
  { timeout: 15000 });
check('Phase 44表示',
  (await tid('title-version').innerText()).includes('Phase 44'));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev/.test(readFileSync(root + 'index.html', 'utf8')));

// 2) 休憩室・衣装コレクション
await loadProfile();
check('Hardクリア済みセーブで黒薔薇のドレスが解放済み',
  (await profile()).unlockedOutfits.includes('doll-girl-hard'));
await tid('facility-restroom').click();
await page.waitForSelector('[data-testid="rest-room-stage"]');
await sleep(600);
await tid('rest-furniture-closet').click(); await sleep(400);
const panelText = await tid('rest-costume-panel').innerText();
check('衣装一覧は人形の少女11種（既存4＋新規7）',
  await tid('outfit-select').count() === 11,
  `count=${await tid('outfit-select').count()}`);
check('Hard衣装名とExpert・未決定の条件が表示される',
  panelText.includes('黒薔薇のドレス') &&
  panelText.includes('Expert初回完全手動クリアで解放（Expertは準備中）') &&
  panelText.includes('入手方法は未決定（後日決定）'),
  panelText.slice(0, 600));
check('未解放は8種（絆2＋Expert＋未決定5）',
  await page.locator('[data-testid="outfit-select"].locked').count() === 8);
await shot('costume-list');

// Expert（未解放）は使用拒否
await page.locator('[data-testid="outfit-select"][data-outfit-id="doll-girl-expert"]')
  .click();
await sleep(300);
check('Expert衣装は未解放で使用拒否',
  (await profile()).selectedOutfit['doll-girl'] === 'doll-girl-default' &&
  (await tid('rest-message').innerText()).includes('未解放'));

// Hard衣装を試着→確定
await page.locator('[data-testid="outfit-select"][data-outfit-id="doll-girl-hard"]')
  .click();
await sleep(300);
check('試着プレビューに黒薔薇のドレスが表示されセーブは未変更',
  await tid('rest-costume-mirror').getAttribute('data-outfit-id') ===
    'doll-girl-hard' &&
  (await page.locator('[data-testid="rest-costume-mirror"] img')
    .getAttribute('src')).includes('doll_girl_hard') &&
  (await profile()).selectedOutfit['doll-girl'] === 'doll-girl-default');
await shot('costume-hard-preview');
await tid('outfit-confirm').click(); await sleep(600);
check('確定で着替えでき立ち絵に反映',
  (await profile()).selectedOutfit['doll-girl'] === 'doll-girl-hard' &&
  await tid('rest-leader-standee').getAttribute('data-outfit-id') ===
    'doll-girl-hard' &&
  (await tid('rest-leader-img').getAttribute('src'))
    .includes('doll_girl_hard'));
await tid('rest-panel-close').click(); await sleep(300);
await shot('rest-room-hard-outfit');

// 3) 戦闘表示へ反映
await page.goto(base + '&debug=1');
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(400);
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]');
await sleep(300);
// Hardクリア済みのため初期窓はHard・Expert。左へ戻してNormalを選ぶ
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
await page.locator('[data-testid="map-node"][data-available="true"][data-node-type="battle"]')
  .first().click();
await sleep(800);
const battleImg = page.locator('[data-testid="ally-leader"] img.leader-full');
check('戦闘画面の味方リーダーに黒薔薇のドレスが反映',
  await battleImg.count() === 1 &&
  (await battleImg.getAttribute('src')).includes('doll_girl_hard'));
await shot('battle-hard-outfit');


// 3.5) 天才魔法少女の衣装一覧（通常＋新規8種・全て未解放）
const magicProfile = hardClearedProfile();
magicProfile.countryProgress.magic.normal.clears = 1;
magicProfile.countryProgress.magic.normal.firstClear = true;
if (!magicProfile.unlockedLeaders.includes('magic-girl'))
  magicProfile.unlockedLeaders.push('magic-girl');
if (!magicProfile.unlockedLaws.includes('endless-quest'))
  magicProfile.unlockedLaws.push('endless-quest');
ensureProfileFields(magicProfile);
await loadProfile(magicProfile);
await tid('facility-restroom').click();
await page.waitForSelector('[data-testid="rest-room-stage"]');
await sleep(600);
await tid('rest-furniture-bed').click(); await sleep(400);
await page.locator('[data-testid="leader-select"][data-leader-id="magic-girl"]')
  .click();
await sleep(500);
await tid('rest-furniture-closet').click(); await sleep(400);
const magicPanel = await tid('rest-costume-panel').innerText();
check('天才魔法少女の衣装一覧は9種（通常＋新規8）・新規は未解放表示',
  await tid('outfit-select').count() === 9 &&
  await page.locator('[data-testid="outfit-select"].locked').count() === 8 &&
  magicPanel.includes('入手方法は未決定（後日決定）'),
  magicPanel.slice(0, 600));
await page.locator('[data-testid="outfit-select"][data-outfit-id="magic-girl-witch"]')
  .click();
await sleep(300);
check('天才魔法少女の新規衣装は未解放で使用拒否',
  (await profile()).selectedOutfit['magic-girl'] === 'magic-girl-default' &&
  (await tid('rest-message').innerText()).includes('未解放'));
await shot('magic-costume-list');

// 4) スマホ横844×390
await page.setViewportSize({ width: 844, height: 390 });
await loadProfile();
await tid('facility-restroom').click();
await page.waitForSelector('[data-testid="rest-room-stage"]');
await sleep(600);
await tid('rest-furniture-closet').click(); await sleep(400);
check('スマホ横で衣装一覧11種・横スクロールなし',
  await tid('outfit-select').count() === 11 &&
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 1));
await shot('costume-list-mobile');

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
