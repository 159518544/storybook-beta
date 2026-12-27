// Phase 31 魔法の国新規カード6種 実ブラウザ検証（assert型）
// 編成（魔法43種・新規カード詳細）／工房／スマホ横844x390／通常版分離。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile, ensureTicketOffice }
  from '../src/run/run.js';
import { COLLECTIBLE_CARDS } from '../src/data/cards.js';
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
  { path: join(root, `screenshots/phase31-${name}.png`) });
const ownedIds = () => page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="deck-owned-card"]')]
    .map(e => e.dataset.cardId));

await page.goto(base);
await sleep(800);
const titleText = await page.locator('body').innerText();
check('通常版タイトル・Phase 31表示',
  titleText.includes('境界列車と幻想の絵本') &&
  titleText.includes('Phase 31'), titleText.slice(0, 200));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev/.test(readFileSync(root + 'index.html', 'utf8')));

const p = createProfile();
p.coins = 9999;
p.flags.midbossFirst = true;
p.unlockedCards = COLLECTIBLE_CARDS.map(c => c.cardId);
p.ownedCardCounts = Object.fromEntries(
  COLLECTIBLE_CARDS.map(c => [c.cardId, 3]));
ensureTicketOffice(p);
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
await tid('deck-filter-faction').selectOption('magic');
await sleep(600);
let ids = await ownedIds();
check('編成: 魔法フィルターで魔法43種のみ表示',
  ids.length === 43 && ids.every(id => id.startsWith('mgc_')),
  `${ids.length}`);
check('編成: 新規5種が表示される',
  ['mgc_ur06','mgc_sr11','mgc_sr12','mgc_r12','mgc_ur07']
    .every(id => ids.includes(id)));
check('編成: 生成専用魔導弾は表示されない', !ids.includes('mgc_t07'));
await shot('deck-filter-magic');

// 新規カード詳細（永劫の断罪）
await page.locator(
  '[data-testid="deck-owned-card"][data-card-id="mgc_ur06"]').click();
await sleep(700);
let body = await page.locator('body').innerText();
check('詳細: 永劫の断罪の名称・効果表示',
  body.includes('永劫の断罪') && body.includes('繰り返す'));
await shot('card-detail-ur06');
await page.keyboard.press('Escape'); await sleep(400);

// 工房
await page.goto(base + '?fast=1');
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(500);
await tid('facility-carriage').click(); await sleep(700);
await tid('deck-menu-edit').click(); await sleep(900);
await tid('deck-to-workshop').click(); await sleep(900);
await tid('workshop-filter-faction').selectOption('magic');
await sleep(700);
const wsIds = await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="workshop-list"] [data-card-id]')]
    .map(e => e.dataset.cardId));
check('工房: 魔法43種のみ表示',
  new Set(wsIds).size === 43 && wsIds.every(id => id.startsWith('mgc_')),
  `${wsIds.length}`);
await shot('workshop-filter-magic');

// スマホ横
await page.goto(base + '?fast=1');
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(500);
await tid('facility-carriage').click(); await sleep(700);
await tid('deck-menu-edit').click(); await sleep(900);
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
await tid('deck-filter-faction').selectOption('magic');
await sleep(600);
ids = await ownedIds();
check('スマホ横844x390: 魔法43種・横スクロールなし',
  ids.length === 43 && await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 2),
  `${ids.length}`);
await shot('deck-filter-magic-mobile');

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
