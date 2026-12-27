// Phase 12.1 無属性限定UR6種イラスト統合 実ブラウザ検証（assert型）
// 召喚画面（排出カード一覧・詳細）・図鑑・戦闘手札/盤面・スマホ横844x390
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, ensureTicketOffice, grantCards,
} from '../src/run/run.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs', '--check'], { stdio: 'inherit' });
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
  { path: join(root, `screenshots/phase121-${name}.png`) });
const UR = ['neu_l07', 'neu_l08', 'neu_l09', 'neu_l10', 'neu_l11', 'neu_l12'];

async function loadProfile(mutate, query = '?fast=1') {
  const p = createProfile();
  p.coins = 1000;
  ensureTicketOffice(p);
  p.ticketOffice.tickets.summon = 25;
  mutate?.(p);
  await page.goto(base + query);
  await page.evaluate(json => {
    localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json);
  }, serializeProfile(p));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
}

// --- A) 召喚画面: 排出カード一覧のUR6種画像＋詳細 ---
await loadProfile();
await tid('facility-tickets').click();
await page.waitForSelector('[data-testid="ticket-office-stage"]');
await sleep(500);
await tid('ticket-area-summon').click();
await page.waitForSelector('[data-testid="ticket-summon"]');
await sleep(400);
await tid('summon-banner-limited-neutral').click();
await sleep(500);
check('無属性限定バナー表示', (await tid('summon-banner-art').innerText())
  .includes('限定カード12種類'));
await tid('summon-rates-btn').click(); await sleep(400);
await tid('summon-rates-btn').click(); await sleep(400);
const poolImgs = await page.evaluate(ids => ids.map(id => {
  const cell = document.querySelector(
    `[data-testid="summon-pool"] [data-card-id="${id}"]`);
  const img = cell?.querySelector('img.sb-card-art');
  return { id, src: img?.getAttribute('src') || null,
    natural: img?.naturalWidth || 0 };
}), UR);
check('排出カード一覧: UR6種のカード絵が読み込まれる',
  poolImgs.every(r => r.src?.includes(`neu_l`) && r.natural > 0),
  JSON.stringify(poolImgs));
await shot('summon-pool-ur');
// UR詳細（星海の守護者）
await page.locator('[data-testid="summon-pool"] [data-card-id="neu_l09"]')
  .first().click();
await sleep(600);
const detailText = await page.evaluate(() => document.body.innerText);
check('カード詳細: 星海の守護者の名称・説明・画像',
  detailText.includes('星海の守護者') &&
  await page.evaluate(() =>
    [...document.querySelectorAll('img')]
      .some(img => img.src.includes('neu_l09') && img.naturalWidth > 0)));
await shot('detail-ur');
await tid('card-detail-pop-close').click();
await sleep(300);
// スマホ横
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
check('スマホ横844x390: 召喚画面横スクロールなし',
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 2));
await shot('summon-mobile');
await page.setViewportSize({ width: 1600, height: 900 });

// --- B) 図鑑: UR6種所持で無属性絵本に表示 ---
await loadProfile(p => grantCards(p, UR));
await tid('facility-library').click();
await page.waitForSelector('[data-testid="library-stage"]');
await sleep(500);
await tid('library-open-book').click();
await sleep(1600);
await tid('library-book-neutral').click();
await sleep(1000);
await tid('library-chapter-cards').click();
await sleep(500);
// ページをめくりながらUR画像の出現を確認
const seenUr = new Set();
for (let i = 0; i < 8; i++) {
  const found = await page.evaluate(ids => ids.filter(id =>
    [...document.querySelectorAll('img')]
      .some(img => img.src.includes(id) && img.naturalWidth > 0)), UR);
  found.forEach(id => seenUr.add(id));
  if (seenUr.size === UR.length) break;
  const next = tid('library-page-next');
  if (!(await next.count()) || await next.isDisabled().catch(() => true)) break;
  await next.click(); await sleep(450);
}
check('図鑑: UR6種のカード絵が表示される', seenUr.size === UR.length,
  [...seenUr].join(','));
await shot('library-ur');

// --- C) 戦闘: UR手札・盤面（カード絵流用） ---
await page.goto(`${base}?debug=1&fx=skip`);
await page.evaluate(json => { localStorage.clear();
  localStorage.setItem('storybook-phase02-profile', json); },
  serializeProfile(createProfile()));
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(400);
await tid('debug-start-battle').click(); await sleep(600);
const mc = tid('mulligan-confirm');
if (await mc.count()) { await mc.click(); await sleep(400); }
const t = tid('debug-drawer-toggle'), drawer = tid('debug-drawer');
const isOpen = async () => await drawer.count() && await drawer.evaluate(d => d.open);
if (await t.count() && !(await isOpen())) await t.click();
await sleep(200);
await tid('debug-scenario-phase12-ur').click(); await sleep(500);
if (await t.count() && await isOpen()) await t.click();
await sleep(250);
const handImgs = await page.evaluate(ids => ids.map(id => {
  const card = document.querySelector(
    `[data-testid="hand-card"][data-card-id="${id}"]`);
  const img = card?.querySelector('img.sb-card-art');
  return { id, natural: img?.naturalWidth || 0 };
}), UR);
check('戦闘手札: UR6種のカード絵が表示される',
  handImgs.every(r => r.natural > 0), JSON.stringify(handImgs));
await shot('battle-ur-hand');
// 車掌を召喚し盤面表示（カード絵流用）を確認
await page.locator('[data-testid="hand-card"][data-card-id="neu_l07"]')
  .first().click();
await sleep(1000);
check('戦闘盤面: 車掌がカード絵流用で表示される',
  await page.evaluate(() => {
    const u = document.querySelector(
      '[data-testid="ally-unit"][data-card-id="neu_l07"]');
    const img = u?.querySelector('img');
    return !!u && !!img && img.src.includes('neu_l07') &&
      img.naturalWidth > 0;
  }));
await shot('battle-ur-board');
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
check('スマホ横844x390: 戦闘画面横スクロールなし',
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 2));
await shot('battle-mobile');

check('コンソール/ページエラーなし', errors.length === 0,
  errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} checks passed`);
process.exit(failures ? 1 : 0);
