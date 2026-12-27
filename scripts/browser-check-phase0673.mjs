// Phase 06.7.3 CGギャラリー整理 実ブラウザ検証（assert型）
// 日常イベントCGタブなし・個別ストーリーCGのみ・準備中表示なし・
// 未解放プレースホルダー・全画面鑑賞・閉じる・スマホ横844x390
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, ensureDeckRoom, ensureProfileFields,
} from '../src/run/run.js';
import { cumulativePointsForRank } from '../src/run/affection.js';
import { completeStory } from '../src/run/story.js';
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
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase0673-${name}.png`) });
const domClick = id => page.evaluate(testid => {
  document.querySelector(`[data-testid="${testid}"]`)?.click();
}, id);

function profileAt(rank, readUpto = 0) {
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
  for (let ep = 1; ep <= readUpto; ep++)
    completeStory(p, 'doll-girl', `doll-story-${ep}`);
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
async function openGallery() {
  await tid('station-clock-gallery').click(); await sleep(600);
}

// --- 未解放状態（1600x900） ---
await seed(profileAt(100));
await openGallery();
check('時計クリックでCGギャラリー表示', await tid('cg-gallery').count() === 1);
check('日常イベントCGタブなし',
  await tid('gallery-tab-daily').count() === 0 &&
  await tid('gallery-tab-story').count() === 0);
const lockedText = await tid('cg-gallery').innerText();
check('日常イベント・準備中表示なし',
  !lockedText.includes('日常イベント') && !lockedText.includes('準備中') &&
  !lockedText.includes('今後追加'));
check('個別ストーリーCG5枚のみ一覧', await page.evaluate(() =>
  document.querySelectorAll('[data-testid^="gallery-cg-"]').length) === 5);
check('未解放はプレースホルダー5枚', await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid^="gallery-cg-"]')]
    .every(e => e.dataset.unlocked === 'false' && e.disabled)));
check('閉じるボタン到達可能', await page.evaluate(() => {
  const b = document.querySelector('[data-testid="gallery-close"]');
  const r = b.getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2,
    r.top + r.height / 2);
  return top === b || b.contains(top);
}));
await shot('gallery-locked-1600x900');
await domClick('gallery-close'); await sleep(400);
check('閉じるでギャラリー終了', await tid('cg-gallery').count() === 0);

// --- 解放済み・全画面鑑賞 ---
await seed(profileAt(100, 10));
await openGallery();
check('読了済みは全CG解放', await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid^="gallery-cg-"]')]
    .every(e => e.dataset.unlocked === 'true')));
await shot('gallery-unlocked-1600x900');
await domClick('gallery-cg-cg1-new-ribbon'); await sleep(600);
check('全画面鑑賞表示・画像読込', await page.evaluate(() => {
  const img = document.querySelector('[data-testid="gallery-view-img"]');
  return !!img && img.complete && img.naturalWidth > 0;
}));
await shot('gallery-view-1600x900');
await domClick('gallery-back'); await sleep(400);
check('一覧へ戻る', await tid('gallery-view').count() === 0 &&
  await page.evaluate(() =>
    document.querySelectorAll('[data-testid^="gallery-cg-"]').length) === 5);
await page.keyboard.press('Escape'); await sleep(400);
check('Escでギャラリー終了', await tid('cg-gallery').count() === 0);

// --- スマホ横 844x390 ---
await page.setViewportSize({ width: 844, height: 390 });
await seed(profileAt(100, 2));
await openGallery();
check('スマホ横: タブなし・CG5枚・日常表示なし',
  await tid('gallery-tab-daily').count() === 0 &&
  await page.evaluate(() =>
    document.querySelectorAll('[data-testid^="gallery-cg-"]').length) === 5 &&
  !(await tid('cg-gallery').innerText()).includes('日常イベント'));
check('スマホ横: パネルが画面内に収まる', await page.evaluate(() => {
  const p = document.querySelector('.gallery-panel');
  const r = p.getBoundingClientRect();
  return r.left >= -1 && r.right <= innerWidth + 1 &&
    r.top >= -1 && r.bottom <= innerHeight + 1;
}));
check('スマホ横: 縦スクロールなし', await page.evaluate(() =>
  document.documentElement.scrollHeight <= innerHeight + 1));
await shot('gallery-844x390');
await domClick('gallery-cg-cg1-new-ribbon'); await sleep(600);
check('スマホ横: 全画面鑑賞表示',
  await tid('gallery-view-img').count() === 1);
await shot('gallery-view-844x390');
await domClick('gallery-close'); await sleep(400);
check('スマホ横: 閉じるで終了', await tid('cg-gallery').count() === 0);

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase0673 browser: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
