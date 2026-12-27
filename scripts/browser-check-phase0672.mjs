// Phase 06.7.2 デッキ編成カード詳細 中央ポップアップ化 実ブラウザ検証（assert型）
// 初期非表示・ホバー無効・クリック詳細・＋/−枚数変更・閉じる3経路・
// 編成/スクロール/検索維持・保存ボタン重なり/到達性・冒険中編集・
// PC 1600x900 / スマホ横 844x390
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, getSelectedSavedDeck, selectProfileLeader,
  createRun, completeBattle, availableNodes, pendingExchangeOffers,
  serializeCheckpoint, CHECKPOINT_KEY,
} from '../src/run/run.js';
import { COLLECTIBLE_CARDS } from '../src/data/cards.js';
import { buildAutoDeck } from '../src/run/deck-builder.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs', '--check'], { stdio: 'inherit' });
mkdirSync(root + 'screenshots', { recursive: true });
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox'];
if (existsSync(policyPath)) args.push(
  `--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox', chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, hasTouch: true });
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
const total = async () => Number(await tid('deck-count').getAttribute('data-total'));
const detailVisible = async () => tid('deck-detail-card').isVisible();
const shot = name => tid('deck-room-stage').screenshot({ path: join(root, 'screenshots', name) });

function richProfile() {
  const p = createProfile();
  p.unlockedCards = COLLECTIBLE_CARDS.map(c => c.cardId);
  p.ownedCardCounts = Object.fromEntries(p.unlockedCards.map(id => [id, 3]));
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.materials = 9999; p.coins = 9999;
  selectProfileLeader(p, 'traveler');
  const first = getSelectedSavedDeck(p, 'traveler');
  first.cards = buildAutoDeck(p, { leaderId: 'traveler', themeId: 'doll-expand' }).counts;
  p.deck = Object.entries(first.cards).flatMap(([id, n]) => Array(n).fill(id));
  return p;
}
async function loadProfile() {
  await page.goto(base + '?debug=1&fx=skip');
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(richProfile()));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]'); await sleep(300);
  await tid('facility-carriage').click();
  await page.waitForSelector('[data-testid="deck-room-stage"]'); await sleep(400);
  await tid('deck-slot').first().click(); await sleep(250);
  await tid('deck-menu-edit').click(); await sleep(400);
}
// 保存ボタンの重なり・クリック到達性（bounding box + elementFromPoint）
const saveReach = () => page.evaluate(() => {
  const save = document.querySelector('[data-testid="deck-save"]');
  const b = save.getBoundingClientRect();
  const stage = document.querySelector('[data-testid="deck-room-stage"]')
    .getBoundingClientRect();
  const others = ['.deck53-edit-head', '.deck53-filter-bar',
    '[data-testid="deck-owned-list"]', '[data-testid="deck-current-list"]',
    '[data-testid="deck-analysis"]', '[data-testid="deck-undo"]',
    '[data-testid="deck-redo"]', '[data-testid="deck-analysis-toggle"]'];
  const overlaps = others.filter(sel => {
    const e = document.querySelector(sel);
    if (!e || e.hidden) return false;
    const r = e.getBoundingClientRect();
    return b.x < r.right - 1 && r.x < b.right - 1 &&
      b.y < r.bottom - 1 && r.y < b.bottom - 1;
  });
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  const hit = document.elementFromPoint(cx, cy);
  return { overlaps, inside: b.x >= stage.x - 1 && b.right <= stage.right + 1 &&
      b.y >= stage.y - 1 && b.bottom <= stage.bottom + 1,
    reachable: hit === save || save.contains(hit),
    hit: hit?.dataset?.testid || hit?.className || '' };
});

// ---------- PC 1600x900 通常編成 ----------
await loadProfile();
check('編集画面・25枚', await total() === 25);
check('初期状態で詳細非表示（オーバーレイhidden）',
  !(await detailVisible()) && await page.evaluate(() =>
    document.querySelector('[data-testid="deck-detail-overlay"]').hidden));
await shot('phase0672-normal-1600x900.png');
let reach = await saveReach();
check('保存ボタンが他UIと重ならずクリック到達可能',
  reach.overlaps.length === 0 && reach.inside && reach.reachable,
  JSON.stringify(reach));
// ホバーでは開かない
await tid('deck-owned-card').first().hover(); await sleep(500);
check('ホバーでは詳細が開かない',
  !(await detailVisible()) && await tid('card-detail-pop').count() === 0);

// 検索条件＋スクロール位置を用意してから詳細を開閉する
await tid('deck-search').fill('人形'); await sleep(300);
const filtered = await tid('deck-owned-card').count();
check('検索で絞り込み', filtered > 0 && filtered < 50, String(filtered));
await page.evaluate(() => {
  document.querySelector('[data-testid="deck-owned-list"]').scrollTop = 240;
  document.querySelector('[data-testid="deck-current-list"]').scrollLeft = 160;
});
await sleep(150);
const before = await page.evaluate(() => ({
  ownedScroll: document.querySelector('[data-testid="deck-owned-list"]').scrollTop,
  stripScroll: document.querySelector('[data-testid="deck-current-list"]').scrollLeft,
  query: document.querySelector('[data-testid="deck-search"]').value,
  total: document.querySelector('[data-testid="deck-count"]').dataset.total,
}));
console.log('before', before);

// 所持カード画像クリックで中央ポップアップ
const firstOwned = tid('deck-owned-card').first();
const firstId = await firstOwned.getAttribute('data-card-id');
await firstOwned.locator('[data-testid="deck-owned-face"]').click(); await sleep(350);
check('所持カードクリックで詳細ポップアップ・枚数不変',
  await detailVisible() && await total() === 25);
const pop = await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="deck-room-stage"]')
    .getBoundingClientRect();
  const box = document.querySelector('[data-testid="deck-detail-card"]')
    .getBoundingClientRect();
  const face = document.querySelector('[data-testid="deck-detail-face"]')
    .getBoundingClientRect();
  return { text: document.querySelector('[data-testid="deck-detail-card"]').innerText,
    centerDx: Math.abs((box.x + box.width / 2) - (stage.x + stage.width / 2)),
    centerDy: Math.abs((box.y + box.height / 2) - (stage.y + stage.height / 2)),
    inside: box.x >= stage.x - 1 && box.right <= stage.right + 1 &&
      box.y >= stage.y - 1 && box.bottom <= stage.bottom + 1,
    faceW: face.width, cardId: document.querySelector(
      '[data-testid="deck-detail-face"]').dataset.cardId };
});
console.log('popup', { centerDx: pop.centerDx, centerDy: pop.centerDy, faceW: pop.faceW });
check('ポップアップが画面中央・画面内',
  pop.centerDx < 4 && pop.centerDy < 4 && pop.inside, JSON.stringify(pop));
check('拡大カード表示（対象カード・十分な大きさ）',
  pop.cardId === firstId && pop.faceW > 180, JSON.stringify(pop));
check('内容: レア度・所属・種別・Lv・コスト・効果全文・所持/編成枚数',
  /(N|R|SR|UR)・(無属性|おもちゃの国)・(ユニット|スペル)/.test(pop.text) &&
  /Lv\.(\d+|MAX)/.test(pop.text) && /コスト \d+/.test(pop.text) &&
  pop.text.includes('カード効果') && pop.text.includes('所持枚数') &&
  /所持枚数\s*3枚/.test(pop.text) && /編成枚数\s*\d+枚/.test(pop.text) &&
  pop.text.includes('閉じる'), pop.text.slice(0, 300));
check('通常編成では強化ボタン維持', await tid('deck-to-workshop-card').count() === 1);
await shot('phase0672-popup-1600x900.png');
// 閉じる直前の状態（クリック時の自動スクロール分を除き、開閉で不変かを見る）
const opened = await page.evaluate(() => ({
  ownedScroll: document.querySelector('[data-testid="deck-owned-list"]').scrollTop,
  stripScroll: document.querySelector('[data-testid="deck-current-list"]').scrollLeft,
}));
// 閉じるボタン
await tid('deck-detail-close').click(); await sleep(250);
check('閉じるボタンで閉じる', !(await detailVisible()));
let after = await page.evaluate(() => ({
  ownedScroll: document.querySelector('[data-testid="deck-owned-list"]').scrollTop,
  stripScroll: document.querySelector('[data-testid="deck-current-list"]').scrollLeft,
  query: document.querySelector('[data-testid="deck-search"]').value,
  total: document.querySelector('[data-testid="deck-count"]').dataset.total,
}));
check('閉じた後に編成・スクロール・検索条件を維持',
  after.total === before.total && after.query === before.query &&
  Math.abs(after.ownedScroll - opened.ownedScroll) <= 1 &&
  Math.abs(after.stripScroll - opened.stripScroll) <= 1,
  JSON.stringify({ before, opened, after }));

// ＋/−では詳細が開かず枚数だけ変わる
await tid('deck-search').fill(''); await sleep(300);
const stripFirst = tid('deck-card').first();
const stripId = await stripFirst.getAttribute('data-card-id');
await page.locator(`[data-testid="deck-card"][data-card-id="${stripId}"] [data-testid="deck-remove-btn"]`)
  .click(); await sleep(300);
check('−ボタンで1枚削除・詳細は開かない',
  await total() === 24 && !(await detailVisible()));
await page.locator(`[data-testid="deck-owned-card"][data-card-id="${stripId}"] [data-testid="deck-add-btn"]`)
  .click(); await sleep(300);
check('＋ボタンで1枚追加・詳細は開かない',
  await total() === 25 && !(await detailVisible()));

// 編成済みから詳細 → 外側クリックで閉じる
await tid('deck-card').first().locator('.deck53-strip-face').click(); await sleep(350);
check('編成済みカードクリックで詳細表示・枚数不変',
  await detailVisible() && await total() === 25);
const stageBox = await tid('deck-room-stage').boundingBox();
await page.mouse.click(stageBox.x + 14, stageBox.y + 14); await sleep(300);
check('ポップアップ外側クリックで閉じる（編集画面に留まる）',
  !(await detailVisible()) && await tid('deck-owned-card').count() > 0);
// 再度開いてEscで閉じる
await tid('deck-card').first().locator('.deck53-strip-face').click(); await sleep(350);
check('再度詳細表示', await detailVisible());
await page.keyboard.press('Escape'); await sleep(300);
check('Escで詳細だけ閉じる（未保存ダイアログや画面遷移なし）',
  !(await detailVisible()) && await tid('deck-owned-card').count() > 0 &&
  !(await tid('deck-dialog').isVisible()));
// 右クリック・長押しでも開く（維持）
await tid('deck-owned-card').nth(1).click({ button: 'right' }); await sleep(350);
check('右クリックで詳細表示・枚数不変',
  await detailVisible() && await total() === 25);
await tid('deck-detail-close-x').click(); await sleep(250);
check('×ボタンで閉じる', !(await detailVisible()));
await page.evaluate(() => {
  document.querySelectorAll('[data-testid="deck-owned-card"]')[2]
    .dispatchEvent(new PointerEvent('pointerdown',
      { bubbles: true, pointerType: 'touch', pointerId: 11 }));
});
await sleep(800);
check('長押しで詳細表示・枚数不変',
  await detailVisible() && await total() === 25);
await page.evaluate(() => document.querySelectorAll('[data-testid="deck-owned-card"]')[2]
  .dispatchEvent(new PointerEvent('pointerup',
    { bubbles: true, pointerType: 'touch', pointerId: 11 })));
await tid('deck-detail-close').click(); await sleep(250);
// キーボード: 矢印選択→Enterで詳細、Escで閉じる
await page.keyboard.press('ArrowRight'); await sleep(300);
await page.keyboard.press('Enter'); await sleep(350);
check('Enterで選択カードの詳細表示・枚数不変',
  await detailVisible() && await total() === 25);
await page.keyboard.press('Escape'); await sleep(300);
check('Escで閉じて編集画面に留まる',
  !(await detailVisible()) && await tid('deck-owned-card').count() > 0);
reach = await saveReach();
check('詳細非表示の通常状態で保存ボタン到達可能',
  reach.overlaps.length === 0 && reach.reachable, JSON.stringify(reach));

// ---------- スマホ横 844x390 ----------
await page.setViewportSize({ width: 844, height: 390 }); await sleep(450);
check('スマホ横: 初期詳細非表示', !(await detailVisible()));
reach = await saveReach();
check('スマホ横: 保存ボタンが重ならず到達可能',
  reach.overlaps.length === 0 && reach.inside && reach.reachable,
  JSON.stringify(reach));
await shot('phase0672-normal-844x390.png');
await tid('deck-owned-card').first()
  .locator('[data-testid="deck-owned-face"]').click(); await sleep(400);
const popPhone = await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="deck-room-stage"]')
    .getBoundingClientRect();
  const box = document.querySelector('[data-testid="deck-detail-card"]')
    .getBoundingClientRect();
  const close = document.querySelector('[data-testid="deck-detail-close"]')
    .getBoundingClientRect();
  const hit = document.elementFromPoint(
    close.x + close.width / 2, close.y + close.height / 2);
  return { inside: box.x >= stage.x - 1 && box.right <= stage.right + 1 &&
      box.y >= stage.y - 1 && box.bottom <= stage.bottom + 1,
    closeReachable: hit?.dataset?.testid === 'deck-detail-close',
    pageScroll: document.documentElement.scrollHeight > innerHeight + 1 };
});
check('スマホ横: ポップアップ画面内・閉じる到達可能・縦スクロールなし',
  await detailVisible() && popPhone.inside && popPhone.closeReachable &&
  !popPhone.pageScroll, JSON.stringify(popPhone));
await shot('phase0672-popup-844x390.png');
await tid('deck-detail-close').click(); await sleep(250);
check('スマホ横: 閉じるボタンで閉じる', !(await detailVisible()));
await page.setViewportSize({ width: 1600, height: 900 }); await sleep(400);

// ---------- 冒険中編集（runMode） ----------
function exchangeCheckpoint() {
  for (let seed = 1; seed < 200; seed++) {
    const profile = richProfile();
    const run = createRun(profile, { seed });
    let offer = null;
    for (let step = 0; step < 8 && !offer; step++) {
      const nodes = availableNodes(run);
      const elite = nodes.find(n => n.type === 'elite');
      const target = elite || nodes.find(n =>
        ['battle', 'chest', 'event', 'rest'].includes(n.type)) || nodes[0];
      if (!target) break;
      if (['battle', 'elite', 'midboss'].includes(target.type)) {
        completeBattle(profile, run, target.id,
          { winner: 'player', endHp: Math.max(1, run.hp) });
      } else break;
      offer = pendingExchangeOffers(run)[0] || null;
      if (!offer && target.type === 'elite') break;
    }
    if (offer) return serializeCheckpoint(profile, run);
  }
  throw new Error('no exchange checkpoint');
}
await page.goto(base + '?debug=1&fx=skip');
await page.evaluate(([key, value]) => {
  localStorage.clear(); localStorage.setItem(key, value);
}, [CHECKPOINT_KEY, exchangeCheckpoint()]);
await page.reload(); await sleep(600);
await tid('exchange-edit-deck').click();
await page.waitForSelector('[data-testid="deck-room-stage"]'); await sleep(400);
const runTotal = await total();
check('冒険中編集: 初期詳細非表示',
  runTotal > 0 && !(await detailVisible()), String(runTotal));
await tid('deck-owned-card').first().hover(); await sleep(450);
check('冒険中編集: ホバーでは開かない', !(await detailVisible()));
await tid('deck-owned-card').first()
  .locator('[data-testid="deck-owned-face"]').click(); await sleep(350);
const runPopText = await tid('deck-detail-card').innerText();
check('冒険中編集: クリックで詳細・枚数不変・強化ボタンなし',
  await detailVisible() && await total() === runTotal &&
  runPopText.includes('所持枚数') && runPopText.includes('編成枚数') &&
  await tid('deck-to-workshop-card').count() === 0);
await shot('phase0672-runmode-popup-1600x900.png');
await page.keyboard.press('Escape'); await sleep(300);
check('冒険中編集: Escで詳細だけ閉じる',
  !(await detailVisible()) && await tid('deck-owned-card').count() > 0);
const runStripId = await tid('deck-card').first().getAttribute('data-card-id');
await page.locator(`[data-testid="deck-card"][data-card-id="${runStripId}"] [data-testid="deck-remove-btn"]`)
  .click(); await sleep(300);
check('冒険中編集: −ボタンで削除・詳細は開かない',
  await total() === runTotal - 1 && !(await detailVisible()));
await tid('deck-card').first().locator('.deck53-strip-face').click(); await sleep(350);
check('冒険中編集: 編成済みからも詳細表示',
  await detailVisible() && await total() === runTotal - 1);
await tid('deck-detail-close').click(); await sleep(250);
check('冒険中編集: 閉じるボタンで閉じる', !(await detailVisible()));

check('ページエラーなし', errors.length === 0, errors.join(' | '));
console.log(`\n${checks - failures}/${checks} passed`);
await browser.close();
process.exit(failures ? 1 : 0);
