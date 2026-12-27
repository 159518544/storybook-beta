// Phase 06.6 個別ストーリー・イベントCG 実ブラウザ検証（assert型）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, ensureDeckRoom, ensureProfileFields,
} from '../src/run/run.js';
import { cumulativePointsForRank } from '../src/run/affection.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs', '--check'],
  { stdio: 'inherit' });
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
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase066-${name}.png`) });
const domClick = id => page.evaluate(testid => {
  document.querySelector(`[data-testid="${testid}"]`)?.click();
}, id);

function profileAt(rank) {
  const p = createProfile();
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.library.encounteredEnemies = ['plush-guardian', 'forgotten-doll-girl'];
  ensureDeckRoom(p);
  p.leaderId = 'doll-girl';
  ensureProfileFields(p);
  p.affection['doll-girl'].totalPoints = cumulativePointsForRank(rank);
  return p;
}
async function seed(profile) {
  await page.goto(`${base}?debug=1&fx=skip`);
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(profile));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
}
async function openAlbum() {
  await tid('facility-restroom').click(); await sleep(700);
  await tid('bond-album').click(); await sleep(500);
}
async function skipFinish() {
  await domClick('novel-skip'); await sleep(300);
  await tid('novel-stage').click(); await sleep(500);
  const done = await tid('novel-finish').count();
  await domClick('novel-finish-close'); await sleep(500);
  return done === 1;
}

// --- 時計ギャラリー（未解放） ---
await seed(profileAt(100));
await tid('station-clock-gallery').click(); await sleep(600);
check('時計クリックでCGギャラリー表示', await tid('cg-gallery').count() === 1);
check('未解放CGはプレースホルダー5枚', await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid^="gallery-cg-"]')]
    .every(e => e.dataset.unlocked === 'false')));
await shot('gallery-locked-1600x900');
check('日常イベントCGタブ・準備中表示なし（Phase 06.7.3）',
  await tid('gallery-tab-daily').count() === 0 &&
  !(await tid('cg-gallery').innerText()).includes('日常イベント'));
await domClick('gallery-close'); await sleep(400);

// --- アルバムと第1話 ---
await openAlbum();
check('アルバムに全10話', await page.evaluate(() =>
  document.querySelectorAll('[data-testid^="story-episode-"]').length) === 10);
check('高Rankでも第1話のみ未読・他は順序ロック', await page.evaluate(() => {
  const s = n => document.querySelector(
    `[data-testid="story-episode-${n}"]`).dataset.state;
  return s(1) === 'unread' && s(2) === 'locked' && s(10) === 'locked';
}));
await shot('album-1600x900');
await domClick('story-episode-1'); await sleep(700);
check('ノベル画面表示・談話室背景', await page.evaluate(() => {
  const st = document.querySelector('[data-testid="novel-stage"]');
  return !!st && st.dataset.bg === 'lounge' &&
    document.querySelector('[data-testid="novel-bg"]')?.complete;
}));
await shot('novel-ep1-1600x900');
await tid('novel-stage').click(); await sleep(300);
await tid('novel-stage').click(); await sleep(300);
check('クリック進行と話者名', await page.evaluate(() =>
  document.querySelector('[data-testid="novel-stage"]').dataset.index === '2' &&
  document.querySelector('.novel-name')?.textContent === '人形の少女'));
await domClick('novel-log-toggle'); await sleep(300);
check('会話ログ表示', await tid('novel-log').count() === 1);
await shot('novel-log-1600x900');
await domClick('novel-log-toggle'); await sleep(200);
await domClick('novel-hide-ui'); await sleep(300);
check('UI非表示', await tid('novel-box').count() === 0);
await tid('novel-stage').click(); await sleep(300);
check('クリックでUI復帰（進行しない）', await page.evaluate(() =>
  !!document.querySelector('[data-testid="novel-box"]') &&
  document.querySelector('[data-testid="novel-stage"]').dataset.index === '2'));
// 中断→再開位置
await domClick('novel-close'); await sleep(500);
await domClick('story-episode-1'); await sleep(600);
check('中断位置から再開', await page.evaluate(() =>
  document.querySelector('[data-testid="novel-stage"]').dataset.index === '2'));
check('スキップ→読了確定', await skipFinish());
check('第1話読了・第2話未読', await page.evaluate(() => {
  const s = n => document.querySelector(
    `[data-testid="story-episode-${n}"]`).dataset.state;
  return s(1) === 'read' && s(2) === 'unread';
}));

// --- 第2話CGとギャラリー鑑賞 ---
await domClick('story-episode-2'); await sleep(600);
for (let i = 0; i < 40; i++) {
  const cg = await page.evaluate(() =>
    document.querySelector('[data-testid="novel-stage"]').dataset.cg);
  if (cg) break;
  await tid('novel-stage').click(); await sleep(120);
}
check('CG①表示・立ち絵非表示', await page.evaluate(() =>
  document.querySelector('[data-testid="novel-stage"]').dataset.cg ===
    'cg1-new-ribbon' &&
  !document.querySelector('[data-testid="novel-standee"]')));
await shot('novel-cg1-1600x900');
await skipFinish();
await domClick('back-station'); await sleep(600);
await tid('station-clock-gallery').click(); await sleep(600);
check('CG①解放済みサムネイル', await page.evaluate(() =>
  document.querySelector('[data-testid="gallery-cg-cg1-new-ribbon"]')
    .dataset.unlocked === 'true'));
await domClick('gallery-cg-cg1-new-ribbon'); await sleep(500);
check('CG全画面鑑賞', await tid('gallery-view-img').count() === 1);
await shot('gallery-view-1600x900');
await page.keyboard.press('Escape'); await sleep(300);
await page.keyboard.press('Escape'); await sleep(400);

// --- 第3話名前変更・第5話衣装 ---
await openAlbum();
await domClick('story-episode-3'); await sleep(600);
await skipFinish();
check('第3話読了で表示名ルディア', await page.evaluate(() =>
  document.querySelector('[data-testid="rest-status"]')
    .textContent.includes('ルディア')));
await domClick('story-episode-4'); await sleep(600);
await skipFinish();
await domClick('story-episode-5'); await sleep(600);
await skipFinish();
check('第5話読了でRank50衣装解放', await page.evaluate(() =>
  window.__game.getProfile().unlockedOutfits
    .includes('doll-girl-bond50')));
await shot('album-after-ep5-1600x900');

// --- スマホ横 ---
await page.setViewportSize({ width: 844, height: 390 });
await sleep(400);
await domClick('story-episode-6'); await sleep(700);
check('スマホ横でノベルはみ出しなし', await page.evaluate(() => {
  const st = document.querySelector('[data-testid="novel-stage"]')
    .getBoundingClientRect();
  const box = document.querySelector('[data-testid="novel-box"]')
    .getBoundingClientRect();
  return st.left >= -1 && st.right <= innerWidth + 1 &&
    box.left >= st.left && box.right <= st.right &&
    box.bottom <= st.bottom + 1;
}));
await shot('novel-mobile-844x390');
await page.keyboard.press('Escape'); await sleep(400);
check('Escでノベルを閉じる', await tid('novel').count() === 0);
check('ページエラーなし', errors.length === 0, errors.join(' | '));

await browser.close();
console.log(`\nphase066 browser: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
