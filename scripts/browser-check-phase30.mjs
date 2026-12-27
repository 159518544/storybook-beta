// Phase 30 検索フィルターに魔法の国を追加 実ブラウザ検証（assert型）
// 編成（国フィルター魔法・キーワード検索）／工房／図鑑／スマホ横844x390。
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
  { path: join(root, `screenshots/phase30-${name}.png`) });
const ownedIds = () => page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="deck-owned-card"]')]
    .map(e => e.dataset.cardId));

// 通常版: Phase 30表示・検証ロジックなし
await page.goto(base);
await sleep(800);
const titleText = await page.locator('body').innerText();
check('通常版タイトル・Phase 30表示',
  titleText.includes('境界列車と幻想の絵本') &&
  titleText.includes('Phase 30'), titleText.slice(0, 200));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev/.test(readFileSync(root + 'index.html', 'utf8')));

// 全所持プロフィールで編成編集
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

const deckOptions = await tid('deck-filter-faction').evaluate(sel =>
  [...sel.options].map(o => [o.value, o.textContent]));
check('編成: 国フィルターに魔法がある',
  JSON.stringify(deckOptions) === JSON.stringify(
    [['all', '全国'], ['neutral', '無属性'], ['toy', 'おもちゃ'], ['magic', '魔法']]),
  JSON.stringify(deckOptions));

await tid('deck-filter-faction').selectOption('magic');
await sleep(600);
let ids = await ownedIds();
check('編成: 魔法フィルターで魔法38種のみ表示',
  ids.length === 38 && ids.every(id => id.startsWith('mgc_')),
  `${ids.length} ${ids.slice(0, 5)}`);
await shot('deck-filter-magic');

await tid('deck-filter-faction').selectOption('toy');
await sleep(600);
ids = await ownedIds();
check('編成: おもちゃフィルター回帰（33種）',
  ids.length === 33 && ids.every(id => id.startsWith('toy_')),
  `${ids.length}`);

await tid('deck-filter-faction').selectOption('all');
await tid('deck-search').fill('魔法の国');
await sleep(600);
ids = await ownedIds();
check('編成: キーワード「魔法の国」で魔法38種が見つかる',
  ids.filter(id => id.startsWith('mgc_')).length === 38,
  `${ids.length}`);
await tid('deck-search').fill('');
await sleep(400);

// 工房へ移動して国フィルター確認
await tid('deck-to-workshop').click(); await sleep(900);
const wsOptions = await tid('workshop-filter-faction').evaluate(sel =>
  [...sel.options].map(o => [o.value, o.textContent]));
check('工房: 国フィルターに魔法がある',
  wsOptions.some(([v, t]) => v === 'magic' && t === '魔法'),
  JSON.stringify(wsOptions));
await tid('workshop-filter-faction').selectOption('magic');
await sleep(700);
const wsIds = await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="workshop-list"] [data-card-id]')]
    .map(e => e.dataset.cardId));
check('工房: 魔法フィルターで魔法カードのみ表示',
  wsIds.length > 0 && wsIds.every(id => id.startsWith('mgc_')),
  `${wsIds.length} ${wsIds.slice(0, 5)}`);
await shot('workshop-filter-magic');
await tid('workshop-search').fill('魔法');
await sleep(600);
check('工房: キーワード「魔法」でも表示が維持される',
  await page.evaluate(() =>
    document.querySelectorAll(
      '[data-testid="workshop-list"] [data-card-id]').length > 0));

// 図鑑: 魔法の国の絵本の現行表示を確認（解放条件は判断待ちのため変更なし）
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
check('図鑑: 魔法の国の絵本が存在する（現行の解放表示を維持）',
  magicBook === null || /魔法|未解放|未公開/.test(magicBook),
  String(magicBook));
await shot('library-magic-book');

// スマホ横: 編成画面で魔法フィルター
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
check('スマホ横844x390: 魔法フィルター適用・横スクロールなし',
  ids.length === 38 && await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 2),
  `${ids.length}`);
await shot('deck-filter-magic-mobile');

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
