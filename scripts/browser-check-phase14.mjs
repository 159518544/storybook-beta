// Phase 14 SR金/UR虹フレーム＋名称表示共通化 実ブラウザ検証（assert型）
// 編成（選択・編集・詳細）／書庫図鑑／工房／召喚（バナー・一覧・結果）／
// 戦闘手札（限定7種・最長名）／小型カード枠外名称／詳細全文／
// bounding box重なり（名称プレート×攻/HP、行×プレート）／クリック到達性／
// スマホ横844x390。扇状手札のカード同士の重なりは意図的表現として除外。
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
page.on('requestfailed', r => errors.push('requestfailed: ' + r.url()));
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase14-${name}.png`) });

function makeProfile() {
  const p = createProfile();
  p.coins = 9999;
  p.flags.midbossFirst = true; // toy_u08解放と整合
  p.unlockedCards = COLLECTIBLE_CARDS.map(c => c.cardId);
  p.ownedCardCounts = Object.fromEntries(
    COLLECTIBLE_CARDS.map(c => [c.cardId, 3]));
  ensureTicketOffice(p);
  p.ticketOffice.tickets.summon = 25;
  return p;
}
async function loadStation(query = '?fast=1') {
  await page.goto(base + query);
  await page.evaluate(json => {
    localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json);
  }, serializeProfile(makeProfile()));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(500);
  if (await tid('consent-deny').count()) {
    await tid('consent-deny').click(); await sleep(300);
  }
}

// 画面上の共通カードを監査する: フレーム割当・名称行・bounding box重なり。
// 戻り値 {count, byRarity, violations[], samples{cardId:{...}}}
const auditCards = selector => page.evaluate(sel => {
  const overlap = (a, b) => {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 2 && h > 2 ? `${Math.round(w)}x${Math.round(h)}` : null;
  };
  const cards = [...document.querySelectorAll(sel)];
  const violations = [];
  const byRarity = {};
  const samples = {};
  for (const card of cards) {
    const rarity = [...card.classList].find(c => c.startsWith('rarity-'))
      ?.slice(7) || '?';
    byRarity[rarity] = (byRarity[rarity] || 0) + 1;
    const id = card.dataset.cardId || '?';
    const frame = card.querySelector('.sb-card-frame');
    const expected = rarity === 'TOKEN' ? 'N' : rarity;
    if (!frame || !frame.getAttribute('src')
        .endsWith(`assets/cards/frames/${expected}.png`))
      violations.push(`${id}: frame=${frame?.getAttribute('src')} rarity=${rarity}`);
    if (frame && frame.complete && frame.naturalWidth === 0)
      violations.push(`${id}: frame画像破損`);
    const plate = card.querySelector('.sb-card-name');
    const sample = { rarity, nameMode: card.dataset.nameMode || null,
      frame: frame?.getAttribute('src') || null };
    if (card.dataset.nameMode === 'outside') {
      if (plate) violations.push(`${id}: 小型なのに枠内プレートあり`);
      sample.name = card.getAttribute('aria-label');
    } else if (!plate) {
      violations.push(`${id}: 名称プレートなし`);
    } else {
      const lines = [...plate.querySelectorAll('.sb-card-name-line')];
      sample.name = lines.map(l => l.textContent).join('');
      sample.lines = lines.map(l => l.textContent);
      sample.fontPx = parseFloat(getComputedStyle(plate).fontSize);
      if (lines.length < 1 || lines.length > 2)
        violations.push(`${id}: 行数${lines.length}`);
      if (plate.getAttribute('aria-label') !== sample.name)
        violations.push(`${id}: 名称全文不一致 ${sample.name}`);
      const pr = plate.getBoundingClientRect();
      const cr = card.getBoundingClientRect();
      if (pr.left < cr.left - 2 || pr.right > cr.right + 2 ||
          pr.bottom > cr.bottom + 2)
        violations.push(`${id}: プレートがカード外`);
      for (const line of lines) {
        const lr = line.getBoundingClientRect();
        if (lr.left < pr.left - 1 || lr.right > pr.right + 1 ||
            lr.top < pr.top - 1 || lr.bottom > pr.bottom + 1)
          violations.push(`${id}: 行「${line.textContent}」がプレート外`);
        if (line.scrollWidth > line.clientWidth + 1)
          violations.push(`${id}: 行「${line.textContent}」横あふれ`);
      }
      // 攻/HPとの重なりはカード内ローカル座標で判定する（扇状手札の
      // 回転で軸平行bounding boxが膨らみ、実際は離れていても交差するため）
      const local = el => ({ left: el.offsetLeft, top: el.offsetTop,
        right: el.offsetLeft + el.offsetWidth,
        bottom: el.offsetTop + el.offsetHeight });
      for (const med of card.querySelectorAll('.sb-attack,.sb-hp')) {
        const hit = overlap(local(plate), local(med));
        if (hit) violations.push(
          `${id}: 名称プレート×${med.className} 重なり${hit}`);
      }
      sample.plateW = Math.round(pr.width);
      sample.plateH = Math.round(pr.height);
      sample.cardW = Math.round(cr.width);
      sample.cardH = Math.round(cr.height);
    }
    samples[id] = sample;
  }
  return { count: cards.length, byRarity, violations, samples };
}, selector);

// --- A) 編成: デッキ選択（小型カバーは枠外名称） ---
await loadStation();
await tid('facility-carriage').click(); await sleep(700);
let audit = await auditCards(
  '[data-testid="deck-slot-cover"],[data-testid="deck-panel-cover"]');
check('編成選択: 代表カバーにフレーム割当・枠内プレートなし',
  audit.count >= 2 && audit.violations.length === 0,
  JSON.stringify(audit.violations));
const coverText = await page.evaluate(() => ({
  slot: document.querySelector('.deck53-slot-cover-name')?.textContent || '',
  panel: document.querySelector('[data-testid="deck-panel-meta"]')
    ?.textContent || '',
}));
check('編成選択: 小型カバーの名称は枠外テキストで表示',
  coverText.slot.includes('代表：') && coverText.panel.includes('代表：'),
  JSON.stringify(coverText));
await shot('deck-select');

// --- B) 編成: 編集一覧（全レア度・最長名・配置統一） ---
await tid('deck-menu-edit').click(); await sleep(700);
audit = await auditCards('[data-testid="deck-owned-face"]');
check('編成編集: 所持カード全件に共通フレーム・名称2行以内・重なりなし',
  audit.count === COLLECTIBLE_CARDS.length &&
  audit.violations.length === 0,
  `count=${audit.count} ${JSON.stringify(audit.violations.slice(0, 5))}`);
check('編成編集: N/R/SR/UR全フレームが一覧に存在',
  ['N', 'R', 'SR', 'UR'].every(r => audit.byRarity[r] > 0),
  JSON.stringify(audit.byRarity));
check('編成編集: 最長名 終末の人形・レクイエム は区切り2行',
  JSON.stringify(audit.samples.toy_u22?.lines) ===
  JSON.stringify(['終末の人形・', 'レクイエム']),
  JSON.stringify(audit.samples.toy_u22));
check('編成編集: 最長名 終演へのカウントダウン は自然な2行',
  JSON.stringify(audit.samples.toy_s11?.lines) ===
  JSON.stringify(['終演への', 'カウントダウン']),
  JSON.stringify(audit.samples.toy_s11));
const cardSizes = new Set(Object.values(audit.samples)
  .map(s => `${s.cardW}x${s.cardH}`));
const plateHeights = new Set(Object.values(audit.samples)
  .map(s => s.plateH));
check('編成編集: カード寸法・名称領域高さが一覧で統一（幅は種別共通仕様）',
  cardSizes.size === 1 && plateHeights.size === 1,
  [...cardSizes].join(',') + ' plateH=' + [...plateHeights].join(','));
await page.evaluate(() => document
  .querySelector('[data-testid="deck-owned-card"][data-card-id="toy_u22"]')
  ?.scrollIntoView({ block: 'center' }));
await sleep(400);
await shot('deck-edit-longname');
// クリック到達性: 最長名カード中心が最前面で到達でき、詳細が開く
const reach = await page.evaluate(() => {
  const item = document.querySelector(
    '[data-testid="deck-owned-card"][data-card-id="toy_u22"]');
  const r = item.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2,
    r.top + r.height / 2);
  return { hit: !!el && (item.contains(el) || el === item),
    tag: el?.className || '' };
});
check('編成編集: 最長名カードのクリック到達性', reach.hit,
  JSON.stringify(reach));
await page.locator(
  '[data-testid="deck-owned-card"][data-card-id="toy_u22"]').click();
await sleep(600);
const detail = await page.evaluate(() => ({
  name: document.querySelector('.deck-detail-name')?.textContent || '',
  frame: document.querySelector('[data-testid="deck-detail-face"] ' +
    '.sb-card-frame')?.getAttribute('src') || '',
  nameLines: document.querySelector('[data-testid="deck-detail-face"] ' +
    '.sb-card-name')?.dataset.nameLines || '',
}));
check('編成詳細: 正式名称全文＋UR虹フレーム',
  detail.name === '終末の人形・レクイエム' &&
  detail.frame.endsWith('frames/UR.png') && detail.nameLines === '2',
  JSON.stringify(detail));
await shot('deck-detail-ur');
await tid('deck-detail-close-x').click().catch(() => {});
await sleep(300);

// --- C) 書庫（図鑑）: カード一覧・詳細 ---
await loadStation();
await tid('facility-library').click(); await sleep(800);
await tid('library-open-book').click(); await sleep(1600);
// 全所持のため完全収集演出が出る場合は閉じてから進む
if (await tid('library-complete-close').count()) {
  await tid('library-complete-close').click(); await sleep(500);
}
await tid('library-book-toy').click(); await sleep(1000);
await tid('library-chapter-cards').click(); await sleep(700);
audit = await auditCards('[data-testid="library-card"] .sb-card');
check('図鑑: カード一覧に共通フレーム・名称重なりなし',
  audit.count > 0 && audit.violations.length === 0,
  `count=${audit.count} ${JSON.stringify(audit.violations.slice(0, 5))}`);
await shot('library-cards');
const firstLibrary = page.locator('[data-testid="library-card"] .sb-card')
  .first();
await firstLibrary.click(); await sleep(600);
const libDetail = await page.evaluate(() => ({
  name: document.querySelector('.library-detail-name')?.textContent || '',
  frame: document.querySelector('.library-detail-card .sb-card-frame')
    ?.getAttribute('src') || '',
}));
check('図鑑詳細: 正式名称全文＋フレーム表示',
  libDetail.name.length > 0 && libDetail.frame.includes('frames/'),
  JSON.stringify(libDetail));
await shot('library-detail');

// --- D) 工房 ---
await loadStation();
await tid('facility-workshop').click(); await sleep(900);
audit = await auditCards('[data-testid="workshop-card"] .sb-card');
check('工房: カード一覧に共通フレーム・名称重なりなし',
  audit.count > 0 && audit.violations.length === 0,
  `count=${audit.count} ${JSON.stringify(audit.violations.slice(0, 5))}`);
await shot('workshop');

// --- E) 召喚: バナー名称・排出一覧・結果 ---
await loadStation();
await tid('facility-tickets').click(); await sleep(700);
await tid('ticket-area-summon').click(); await sleep(700);
await tid('summon-banner-limited-toy').click(); await sleep(600);
const bannerNames = await page.evaluate(() =>
  [...document.querySelectorAll('.summon-banner-card-name')]
    .map(el => ({ text: el.textContent,
      clipped: el.scrollWidth > el.clientWidth + 1 ||
        el.scrollHeight > el.clientHeight + 1 })));
check('召喚バナー: 名称が省略されず全文表示',
  bannerNames.length === 4 && bannerNames.every(n => !n.clipped) &&
  bannerNames.some(n => n.text === '終末の人形・レクイエム'),
  JSON.stringify(bannerNames));
audit = await auditCards('[data-testid="summon-pool"] .sb-card');
check('召喚排出一覧: 共通フレーム・名称重なりなし',
  audit.count > 0 && audit.violations.length === 0,
  `count=${audit.count} ${JSON.stringify(audit.violations.slice(0, 5))}`);
await shot('summon');
await tid('summon-run-10').click();
await page.waitForSelector('[data-testid="summon-result"]',
  { timeout: 15000 });
await sleep(600);
audit = await auditCards('[data-testid="summon-result-card"] .sb-card');
check('召喚結果: 10枚に共通フレーム・名称重なりなし',
  audit.count === 10 && audit.violations.length === 0,
  `count=${audit.count} ${JSON.stringify(audit.violations.slice(0, 5))}`);
await shot('summon-result');
await tid('summon-result-close').click(); await sleep(400);

// --- F) 戦闘手札: 限定7種（SR金・UR虹・最長名2枚） ---
await page.goto(base + '?debug=1&fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(800);
if (await tid('consent-deny').count()) {
  await tid('consent-deny').click(); await sleep(300);
}
await tid('debug-start-battle').click(); await sleep(700);
if (await tid('mulligan-confirm').count()) {
  await tid('mulligan-confirm').click(); await sleep(500);
}
const drawer = tid('debug-drawer');
if (await drawer.count() &&
    !(await drawer.evaluate(d => d.open)))
  await tid('debug-drawer-toggle').click();
await sleep(200);
await tid('debug-scenario-phase10-limited').click(); await sleep(700);
if (await drawer.count() && await drawer.evaluate(d => d.open))
  await tid('debug-drawer-toggle').click();
await sleep(300);
audit = await auditCards('[data-testid="hand-card"]');
check('手札: 限定7種にSR金/UR虹フレーム・名称重なりなし',
  audit.count === 7 && audit.byRarity.SR > 0 && audit.byRarity.UR > 0 &&
  audit.violations.length === 0,
  `count=${audit.count} ${JSON.stringify(audit.byRarity)} ` +
  JSON.stringify(audit.violations.slice(0, 5)));
check('手札: 最長名2枚とも2行で全文表示',
  audit.samples.toy_u22?.lines?.length === 2 &&
  audit.samples.toy_s11?.lines?.length === 2,
  JSON.stringify([audit.samples.toy_u22, audit.samples.toy_s11]));
await shot('hand-limited');
// 詳細: 手札ホバーで小型カードは枠外名称（detail-head全文）
await page.locator('[data-testid="hand-card"][data-card-id="toy_u22"]')
  .hover();
await sleep(600);
const battleDetail = await page.evaluate(() => {
  const box = document.querySelector('[data-testid="card-detail"]');
  const small = box?.querySelector('.detail-card');
  return {
    head: box?.querySelector('.detail-head')?.textContent || '',
    nameMode: small?.dataset.nameMode || '',
    plate: !!small?.querySelector('.sb-card-name'),
    frame: small?.querySelector('.sb-card-frame')
      ?.getAttribute('src') || '',
  };
});
check('戦闘詳細: 小型カードは枠外に正式名称全文＋URフレーム',
  battleDetail.head === '終末の人形・レクイエム' &&
  battleDetail.nameMode === 'outside' && !battleDetail.plate &&
  battleDetail.frame.endsWith('frames/UR.png'),
  JSON.stringify(battleDetail));
await shot('battle-detail');

// --- G) スマホ横 844x390: 編成・手札・横スクロールなし ---
await page.setViewportSize({ width: 844, height: 390 });
await loadStation();
await tid('facility-carriage').click(); await sleep(700);
await tid('deck-menu-edit').click(); await sleep(700);
audit = await auditCards('[data-testid="deck-owned-face"]');
check('スマホ横844x390 編成: 名称重なり・行あふれなし',
  audit.count === COLLECTIBLE_CARDS.length &&
  audit.violations.length === 0,
  JSON.stringify(audit.violations.slice(0, 5)));
await page.evaluate(() => document
  .querySelector('[data-testid="deck-owned-card"][data-card-id="toy_u22"]')
  ?.scrollIntoView({ block: 'center' }));
await sleep(400);
await shot('mobile-deck-edit');
await page.goto(base + '?debug=1&fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(800);
if (await tid('consent-deny').count()) {
  await tid('consent-deny').click(); await sleep(300);
}
await tid('debug-start-battle').click(); await sleep(700);
if (await tid('mulligan-confirm').count()) {
  await tid('mulligan-confirm').click(); await sleep(500);
}
if (await drawer.count() && !(await drawer.evaluate(d => d.open)))
  await tid('debug-drawer-toggle').click();
await sleep(200);
await tid('debug-scenario-phase10-limited').click(); await sleep(700);
if (await drawer.count() && await drawer.evaluate(d => d.open))
  await tid('debug-drawer-toggle').click();
await sleep(300);
audit = await auditCards('[data-testid="hand-card"]');
const mobileOverflow = await page.evaluate(() =>
  document.documentElement.scrollWidth - innerWidth);
check('スマホ横844x390 手札: 最長名2行・重なりなし・横スクロールなし',
  audit.count === 7 && audit.violations.length === 0 &&
  audit.samples.toy_u22?.lines?.length === 2 && mobileOverflow <= 1,
  `overflow=${mobileOverflow} ` +
  JSON.stringify(audit.violations.slice(0, 5)));
await shot('mobile-hand');

check('コンソール/ページ/通信エラーなし', errors.length === 0,
  errors.slice(0, 5).join(' | '));
await browser.close();
console.log(`\nPhase 14 browser checks: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
