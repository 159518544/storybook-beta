// Phase 33 詠唱・魔力連鎖タグ 実ブラウザ検証（assert型）
// 編成タグ選択・絞り込み／工房タグ選択／詳細タグ表示／スマホ横844x390。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile, ensureTicketOffice }
  from '../src/run/run.js';
import { COLLECTIBLE_CARDS } from '../src/data/cards.js';
import { synergyTagsOf } from '../src/data/deck-synergy.js';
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
  { path: join(root, `screenshots/phase33-${name}.png`) });
const ownedIds = () => page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="deck-owned-card"]')]
    .map(e => e.dataset.cardId));
const expected = tag => COLLECTIBLE_CARDS
  .filter(c => synergyTagsOf(c).includes(tag)).map(c => c.cardId);
const sameSet = (a, b) => a.length === b.length &&
  [...a].sort().join() === [...b].sort().join();

await page.goto(base);
await sleep(800);
const titleText = await page.locator('body').innerText();
check('通常版 Phase 33表示', titleText.includes('Phase 33'),
  titleText.slice(0, 200));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev/.test(readFileSync(root + 'index.html', 'utf8')));

const p = createProfile();
p.coins = 9999;
p.flags.midbossFirst = true;
p.unlockedCards = COLLECTIBLE_CARDS.map(c => c.cardId);
p.ownedCardCounts = Object.fromEntries(
  COLLECTIBLE_CARDS.map(c => [c.cardId, 3]));
ensureTicketOffice(p);
async function enterDeckRoom() {
  await page.goto(base + '?fast=1');
  await page.evaluate(json => {
    localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json);
  }, serializeProfile(p));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(500);
  if (await tid('consent-deny').count()) {
    await tid('consent-deny').click(); await sleep(300);
  }
  await tid('facility-carriage').click(); await sleep(700);
  await tid('deck-menu-edit').click(); await sleep(900);
}
await enterDeckRoom();

// タグ選択肢
const tagOptions = await page.evaluate(() =>
  [...document.querySelector('[data-testid="deck-filter-tag"]').options]
    .map(o => o.textContent));
check('編成: タグ選択肢に詠唱・魔力連鎖（全14タグ＋全タグ）',
  tagOptions.length === 15 && tagOptions.includes('詠唱') &&
  tagOptions.includes('魔力連鎖') && tagOptions[0] === '全タグ',
  tagOptions.join(','));

// 詠唱タグで絞り込み
await tid('deck-filter-tag').selectOption('chant');
await sleep(600);
let ids = await ownedIds();
check('編成: 詠唱タグで19種のみ表示', sameSet(ids, expected('chant')),
  `${ids.length} ${ids.join(',')}`);
await shot('deck-filter-chant');

// 魔力連鎖タグで絞り込み
await tid('deck-filter-tag').selectOption('chain');
await sleep(600);
ids = await ownedIds();
check('編成: 魔力連鎖タグで12種のみ表示', sameSet(ids, expected('chain')),
  `${ids.length} ${ids.join(',')}`);
await shot('deck-filter-chain');

// 詳細のタグ表示（禁忌の解呪 = 詠唱＋魔力連鎖）
await page.locator(
  '[data-testid="deck-owned-card"][data-card-id="mgc_sr04"]').click();
await sleep(700);
let body = await page.locator('body').innerText();
check('詳細: タグ表示に詠唱・魔力連鎖',
  /タグ：[^\n]*詠唱/.test(body) && /タグ：[^\n]*魔力連鎖/.test(body));
await shot('card-detail-sr04');
await page.keyboard.press('Escape'); await sleep(400);

// キーワード検索（タグ名）
await tid('deck-filter-tag').selectOption('all');
await sleep(400);
await tid('deck-search').fill('詠唱');
await sleep(600);
ids = await ownedIds();
check('編成: キーワード「詠唱」で19種', sameSet(ids, expected('chant')),
  `${ids.length}`);

// 工房タグフィルター
await enterDeckRoom();
await tid('deck-to-workshop').click(); await sleep(900);
await tid('workshop-filter-detail-toggle').click(); await sleep(500);
const wsOptions = await page.evaluate(() =>
  [...document.querySelector('[data-testid="workshop-filter-tag"]').options]
    .map(o => o.textContent));
check('工房: タグ選択肢に詠唱・魔力連鎖',
  wsOptions.includes('詠唱') && wsOptions.includes('魔力連鎖'),
  wsOptions.join(','));
await tid('workshop-filter-tag').selectOption('chant');
await sleep(700);
const wsIds = await page.evaluate(() =>
  [...new Set([...document.querySelectorAll(
    '[data-testid="workshop-list"] [data-testid="workshop-card"]')]
    .map(e => e.dataset.cardId))]);
check('工房: 詠唱タグで19種のみ表示', sameSet(wsIds, expected('chant')),
  `${wsIds.length}`);
await shot('workshop-filter-chant');

// スマホ横
await enterDeckRoom();
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
await tid('deck-filter-tag').selectOption('chain');
await sleep(600);
ids = await ownedIds();
check('スマホ横844x390: 魔力連鎖12種・横スクロールなし',
  sameSet(ids, expected('chain')) && await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 2),
  `${ids.length}`);
await shot('deck-filter-chain-mobile');

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\nphase33 browser: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
