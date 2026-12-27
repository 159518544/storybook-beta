// Phase 36 詳細ポップ残留バグ修正 実ブラウザ検証（assert型）
// 工房で詳細表示→閉じずにホーム遷移でパネル残留なし／他施設／スマホ横。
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
  { path: join(root, `screenshots/phase36-${name}.png`) });
const popCount = () => page.evaluate(() =>
  document.querySelectorAll('[data-testid="card-detail-pop"]').length);

await page.goto(base);
await sleep(800);
const titleText = await page.locator('body').innerText();
check('通常版タイトル・Phase 36表示',
  titleText.includes('境界列車と幻想の絵本') &&
  titleText.includes('Phase 36'), titleText.slice(0, 200));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev/.test(readFileSync(root + 'index.html', 'utf8')));
check('検証版 dev.html に Phase 36 表示',
  readFileSync(root + 'dev.html', 'utf8').includes('Phase 36'));

const p = createProfile();
p.coins = 9999;
p.flags.midbossFirst = true;
p.unlockedCards = COLLECTIBLE_CARDS.map(c => c.cardId);
p.ownedCardCounts = Object.fromEntries(
  COLLECTIBLE_CARDS.map(c => [c.cardId, 3]));
ensureTicketOffice(p);
const seedAndGoStation = async () => {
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
};
await seedAndGoStation();

// --- 工房: ホバー詳細表示→閉じずにホーム（マウスを動かさず遷移） ---
await tid('facility-workshop').click(); await sleep(800);
await page.waitForSelector('[data-testid="workshop-card"]');
const wsCard = page.locator('[data-testid="workshop-card"] .sb-card').first();
await wsCard.hover(); await sleep(500);
check('工房: ホバーで詳細ポップ表示', await popCount() === 1);
await shot('workshop-detail-open');
// キーボード遷移等を想定し、マウス移動（mouseout）なしで戻るボタンを起動
await page.evaluate(() =>
  document.querySelector('[data-testid="workshop-back-station"]').click());
await sleep(700);
check('工房→ホーム: 詳細ポップ残留なし', await popCount() === 0,
  `pop=${await popCount()}`);
check('工房→ホーム: 駅ホーム表示',
  await tid('station-hub').count() === 1);
await shot('home-after-workshop');

// --- 工房: 詳細表示→閉じずに編成へ施設間遷移 ---
await tid('facility-workshop').click(); await sleep(800);
await page.waitForSelector('[data-testid="workshop-card"]');
await page.locator('[data-testid="workshop-card"] .sb-card').first()
  .hover(); await sleep(500);
check('工房: 再入室後もホバー詳細表示', await popCount() === 1);
await page.evaluate(() =>
  document.querySelector('[data-testid="workshop-to-deck"]').click());
await sleep(900);
check('工房→編成: 詳細ポップ残留なし', await popCount() === 0,
  `pop=${await popCount()}`);

// --- 図鑑: 詳細表示→閉じずにホーム ---
await seedAndGoStation();
await tid('facility-library').click(); await sleep(900);
// 収集完了演出がポインタを遮るため図鑑内遷移は evaluate で起動する
await page.evaluate(() =>
  document.querySelector('[data-testid="library-open-book"]').click());
await sleep(600);
await page.evaluate(() =>
  document.querySelector('[data-testid="library-complete-close"]')?.click());
await sleep(600);
await page.evaluate(() =>
  document.querySelector('[data-testid="library-book-toy"]').click());
await sleep(1400);
await page.evaluate(() =>
  document.querySelector('[data-testid="library-chapter-cards"]').click());
await sleep(600);
const libCard = page.locator(
  '[data-testid="library-card"] .sb-card[data-card-id]').first();
if (await libCard.count()) {
  await page.evaluate(() => {
    const card = document.querySelector(
      '[data-testid="library-card"] .sb-card[data-card-id]');
    card.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  });
  await sleep(500);
  const shown = await popCount();
  check('図鑑: ホバーで詳細ポップ表示', shown === 1, `pop=${shown}`);
  await page.evaluate(() =>
    document.querySelector('[data-testid="back-station"]')?.click());
  await sleep(700);
  check('図鑑→ホーム: 詳細ポップ残留なし', await popCount() === 0,
    `pop=${await popCount()}`);
} else {
  check('図鑑: カード要素あり', false, 'no .sb-card in library');
}

// --- スマホ横 844x390: 工房詳細→ホーム ---
await page.setViewportSize({ width: 844, height: 390 });
await seedAndGoStation();
await tid('facility-workshop').click(); await sleep(800);
await page.waitForSelector('[data-testid="workshop-card"]');
await page.locator('[data-testid="workshop-card"] .sb-card').first()
  .hover(); await sleep(500);
check('スマホ横: 工房ホバー詳細表示', await popCount() === 1);
await page.evaluate(() =>
  document.querySelector('[data-testid="workshop-back-station"]').click());
await sleep(700);
check('スマホ横: ホーム遷移後ポップ残留なし', await popCount() === 0,
  `pop=${await popCount()}`);
await shot('mobile-home');

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\nPhase 36 browser checks: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
