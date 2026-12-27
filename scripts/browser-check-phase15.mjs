// Phase 15 ノベル表情・主人公台詞時表示／連続・100連召喚／天井ポイント
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, ensureTicketOffice, ensureProfileFields,
} from '../src/run/run.js';
import { cumulativePointsForRank } from '../src/run/affection.js';
import { STORY_EPISODES } from '../src/data/story-masters.js';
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
  { path: join(root, `screenshots/phase15-${name}.png`) });
const domClick = id => page.evaluate(testid => {
  document.querySelector(`[data-testid="${testid}"]`)?.click();
}, id);

function makeProfile({ tickets = 105, ceiling = 100 } = {}) {
  const p = createProfile();
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.library.encounteredEnemies = ['plush-guardian', 'forgotten-doll-girl'];
  p.leaderId = 'doll-girl';
  ensureProfileFields(p);
  p.affection['doll-girl'].totalPoints = cumulativePointsForRank(30);
  p.affectionEvents['doll-girl'].stories = {
    'doll-story-1': true, 'doll-story-2': true };
  const ep3 = STORY_EPISODES.find(e => e.episode === 3);
  const idx = ep3.lines.findIndex(l => l.text === 'あれ？');
  p.storyProgress['doll-girl'].resume = { storyId: 'doll-story-3', index: idx };
  p.storyProgress['doll-girl'].cgUnlocked = { 'cg1-new-ribbon': true };
  ensureTicketOffice(p);
  p.ticketOffice.tickets.summon = tickets;
  p.ticketOffice.ceilingPoints['limited-neutral'] = ceiling;
  p.coins = 9999;
  return p;
}
async function seed(profile) {
  await page.goto(base + '?fast=1');
  await page.evaluate(json => {
    localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json);
  }, serializeProfile(profile));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(500);
  if (await tid('consent-deny').count()) {
    await tid('consent-deny').click(); await sleep(300);
  }
}
const novelInfo = () => page.evaluate(() => ({
  index: document.querySelector('[data-testid="novel-stage"]')?.dataset.index,
  name: document.querySelector('.novel-name')?.textContent,
  text: document.querySelector('[data-testid="novel-text"]')?.textContent,
  standee: !!document.querySelector('[data-testid="novel-standee"]'),
  expr: document.querySelector('[data-testid="novel-standee"]')?.dataset.expr,
}));

// --- ノベル第3話「あれ？」→主人公「どうしたの？」 ---
await seed(makeProfile());
await tid('facility-restroom').click(); await sleep(700);
await tid('bond-album').click(); await sleep(500);
await domClick('story-episode-3'); await sleep(800);
let info = await novelInfo();
check('「あれ？」は通常表情で表示', info.expr === 'doll_neutral' &&
  info.standee, JSON.stringify(info));
await shot('novel-neutral');
// 全文表示→次行へ（最大4クリック）
for (let i = 0; i < 4 && info.name !== '主人公'; i++) {
  await tid('novel-stage').click(); await sleep(350);
  info = await novelInfo();
}
check('主人公台詞時も人形の少女を表示', info.name === '主人公' &&
  info.standee && info.expr === 'doll_neutral', JSON.stringify(info));
await shot('novel-hero-line');
await domClick('novel-close'); await sleep(500);

// --- 召喚: 10連→結果からもう10連→天井交換 ---
await page.goto(base + '?fast=1');
await page.waitForSelector('[data-testid="station-hub"]'); await sleep(500);
await tid('facility-tickets').click(); await sleep(700);
await tid('ticket-area-summon').click(); await sleep(700);
await tid('summon-banner-limited-neutral').click(); await sleep(600);
check('天井ポイント表示 100/1000',
  (await tid('summon-ceiling-points').innerText()).includes('100 / 1000'));
check('100連ボタン（切符105枚）',
  (await tid('summon-run-100').innerText()).includes('100回召喚'));
await shot('summon');
await tid('summon-run-10').click();
await page.waitForSelector('[data-testid="summon-result"]', { timeout: 15000 });
await sleep(500);
check('10連結果10枚＋連続ボタン', await page.evaluate(() =>
  document.querySelectorAll('[data-testid="summon-result-card"]').length === 10 &&
  !!document.querySelector('[data-testid="summon-again-10"]') &&
  !!document.querySelector('[data-testid="summon-again-100"]')));
await shot('summon-result-again');
await tid('summon-again-10').click();
await page.waitForSelector('[data-testid="summon-result"]', { timeout: 15000 });
await sleep(500);
check('もう10連の結果10枚・天井+10表示', await page.evaluate(() =>
  document.querySelectorAll('[data-testid="summon-result-card"]').length === 10 &&
  document.querySelector('[data-testid="summon-result"]')
    .textContent.includes('天井ポイント+10')));
await tid('summon-result-close').click(); await sleep(500);
check('天井ポイント120/1000に増加',
  (await tid('summon-ceiling-points').innerText()).includes('120 / 1000'),
  await tid('summon-ceiling-points').innerText());
await tid('summon-ceiling-btn').click(); await sleep(600);
check('天井交換画面（現在値・レート）', await page.evaluate(() => {
  const el = document.querySelector('[data-testid="summon-ceiling"]');
  return !!el && el.textContent.includes('120 / 1000') &&
    el.textContent.includes('UR 100pt');
}));
await shot('summon-ceiling');
await tid('summon-ceiling-exchange-neu_l07').click(); await sleep(700);
check('UR天井交換で残り20pt', await page.evaluate(() =>
  document.querySelector('[data-testid="summon-ceiling-current"]')
    ?.textContent.includes('20 / 1000')),
  await tid('summon-ceiling-current').innerText().catch(() => ''));

// --- 85枚で85連 ---
await seed(makeProfile({ tickets: 85, ceiling: 0 }));
await tid('facility-tickets').click(); await sleep(700);
await tid('ticket-area-summon').click(); await sleep(700);
await tid('summon-banner-limited-neutral').click(); await sleep(600);
const btn100 = await tid('summon-run-100').innerText();
check('85枚時は85連ボタン', btn100.includes('85回召喚'), btn100);
await tid('summon-run-100').click();
await page.waitForSelector('[data-testid="summon-result"]', { timeout: 20000 });
await sleep(800);
check('85連結果85枚・スクロール可能', await page.evaluate(() => {
  const grid = document.querySelector('.ticket-result-grid.many');
  const overlay = document.querySelector('[data-testid="summon-result"]');
  return document.querySelectorAll(
    '[data-testid="summon-result-card"]').length === 85 &&
    !!grid && overlay.scrollHeight >= overlay.clientHeight;
}));
check('切符0枚で連続ボタン無効', await page.evaluate(() =>
  document.querySelector('[data-testid="summon-again-10"]').disabled &&
  document.querySelector('[data-testid="summon-again-100"]').disabled));
await shot('summon-result-85');
await tid('summon-result-close').click(); await sleep(500);
check('85連後 天井ポイント85/1000',
  (await tid('summon-ceiling-points').innerText()).includes('85 / 1000'));

// --- スマホ横 ---
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
await shot('summon-mobile');
check('スマホ横で召喚画面表示・横はみ出しなし', await page.evaluate(() =>
  !!document.querySelector('[data-testid="summon-ceiling-btn"]') &&
  document.documentElement.scrollWidth <= innerWidth + 2));
check('コンソールエラーなし', errors.length === 0, errors.join(' | '));

await browser.close();
console.log(`phase15 browser: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
