// Phase 19 魔法の国カード残り22種カード絵差し替え 実ブラウザ検証（assert型）
// 編成編集一覧（20種画像）／詳細／DEV検証戦闘の手札／スマホ横844x390。
// 図鑑の魔法の国の絵本は未解放（正式ルート未確定）のため、図鑑では
// 未解放表示であることを確認し、一覧表示は編成画面で検証する。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, ensureTicketOffice,
} from '../src/run/run.js';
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
  { path: join(root, `screenshots/phase19-${name}.png`) });
const IDS = ['mgc_n10', 'mgc_n11', 'mgc_n12',
  ...[...Array(10)].map((_, i) => `mgc_sr${String(i + 1).padStart(2, '0')}`),
  ...[...Array(5)].map((_, i) => `mgc_ur${String(i + 1).padStart(2, '0')}`)];

// 通常版: Phase 19表示・検証ロジックなし
await page.goto(base);
await sleep(800);
const titleText = await page.locator('body').innerText();
check('通常版タイトル・Phase 19表示',
  titleText.includes('境界列車と幻想の絵本') &&
  titleText.includes('Phase 19'), titleText.slice(0, 200));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev|dev17-magic/.test(
    readFileSync(root + 'index.html', 'utf8')));

// 全所持プロフィールで編成編集一覧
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
// 画像の遅延読込を待つため各カードへスクロールしてから判定
const imgs = await page.evaluate(async ids => {
  const out = [];
  for (const id of ids) {
    const cell = document.querySelector(
      `[data-testid="deck-owned-card"][data-card-id="${id}"]`);
    cell?.scrollIntoView({ block: 'center' });
    await new Promise(r => setTimeout(r, 120));
    const img = cell?.querySelector('img.sb-card-art');
    out.push({ id, src: img?.getAttribute('src') || null,
      natural: img?.naturalWidth || 0 });
  }
  return out;
}, IDS);
check('編成一覧: 魔法残り収集18種のカード絵が全て読み込まれる',
  imgs.every(r => r.src?.includes(`cards/art/${r.id}.png`) && r.natural > 0),
  JSON.stringify(imgs.filter(r => !(r.natural > 0))));
await page.evaluate(() => document.querySelector(
  '[data-testid="deck-owned-card"][data-card-id="mgc_ur01"]')
  ?.scrollIntoView({ block: 'center' }));
await sleep(500);
await shot('deck-magic-art');
// 詳細: 禁書を統べる少女
await page.locator(
  '[data-testid="deck-owned-card"][data-card-id="mgc_ur01"]').click();
await sleep(700);
const detail = await page.evaluate(() => ({
  name: document.querySelector('.deck-detail-name')?.textContent || '',
  art: document.querySelector('[data-testid="deck-detail-face"] ' +
    'img.sb-card-art')?.getAttribute('src') || '',
  natural: document.querySelector('[data-testid="deck-detail-face"] ' +
    'img.sb-card-art')?.naturalWidth || 0,
}));
check('詳細: 禁書を統べる少女の名称・カード絵',
  detail.name === '禁書を統べる少女' &&
  detail.art.includes('cards/art/mgc_ur01.png') && detail.natural > 0,
  JSON.stringify(detail));
await shot('detail-mgc-ur01');
await tid('deck-detail-close-x').click().catch(() => {});
await sleep(300);
// スマホ横: 編成一覧
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
check('スマホ横844x390: 編成画面横スクロールなし',
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 2));
await shot('deck-mobile');
await page.setViewportSize({ width: 1600, height: 900 });

// 図鑑: 魔法の国の絵本は未解放表示（現行仕様）
await page.goto(base + '?fast=1');
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(500);
await tid('facility-library').click(); await sleep(800);
await tid('library-open-book').click(); await sleep(1600);
if (await tid('library-complete-close').count()) {
  await tid('library-complete-close').click(); await sleep(500);
}
const magicBook = await page.evaluate(() => {
  const b = document.querySelector('[data-testid="library-book-magic"]');
  return b ? b.textContent : null;
});
check('図鑑: 魔法の国の絵本は未解放表示（正式ルート未確定）',
  magicBook === null || /未解放|未公開/.test(magicBook),
  String(magicBook));
await shot('library-magic-locked');

// DEV検証戦闘: 手札の初級火炎魔法にカード絵
await page.goto('file://' + root + 'dev.html');
await sleep(800);
check('DEVバッジ・Phase 19表示',
  await tid('dev11-badge').isVisible() &&
  (await tid('dev11-badge').innerText()).includes('Phase 19'));
await tid('dev11-toggle').click(); await sleep(300);
await tid('dev11-rich').click(); await sleep(300);
await tid('dev17-magic-grant').click(); await sleep(300);
await tid('dev17-magic-battle').click(); await sleep(1500);
check('DEV戦闘画面表示', await tid('battle-stage').isVisible());
const hand = await page.evaluate(() => {
  const card = document.querySelector(
    '[data-testid="hand-card"][data-card-id="mgc_n05"]');
  const img = card?.querySelector('img.sb-card-art');
  return { found: !!card, src: img?.getAttribute('src') || null,
    natural: img?.naturalWidth || 0 };
});
check('戦闘手札: 初級火炎魔法のカード絵が表示される',
  hand.found && hand.src?.includes('cards/art/mgc_n05.png') &&
  hand.natural > 0, JSON.stringify(hand));
await shot('battle-hand-magic');
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
check('スマホ横844x390: 戦闘画面表示・横スクロールなし',
  await tid('battle-stage').isVisible() &&
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 2));
await shot('battle-mobile');

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
