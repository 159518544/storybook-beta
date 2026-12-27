// Phase 05.7 デッキ編成画面 操作性・配分 実ブラウザ検証（assert型）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, getSelectedSavedDeck, selectProfileLeader,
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
await page.goto(base + '?debug=1&fx=skip');
await page.evaluate(json => { localStorage.clear();
  localStorage.setItem('storybook-phase02-profile', json); },
  serializeProfile(richProfile()));
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]'); await sleep(300);
await tid('facility-carriage').click();
await page.waitForSelector('[data-testid="deck-room-stage"]'); await sleep(400);
await tid('deck-slot-empty').first().click(); await sleep(200);
await tid('deck-create-manual').click(); await sleep(400);
check('自分で構築で編集画面・0枚', await total() === 0);

// 配分実測
const ratios = await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="deck-room-stage"]').getBoundingClientRect();
  const h = sel => document.querySelector(sel).getBoundingClientRect().height / stage.height * 100;
  const head = document.querySelector('.deck53-filter-bar').getBoundingClientRect();
  return { header: (head.bottom - stage.top) / stage.height * 100,
    owned: h('[data-testid="deck-owned-list"]'), strip: h('.deck53-strip'),
    stripFace: document.querySelector('.deck53-strip-face')?.getBoundingClientRect().width || 0 };
});
console.log('ratios', ratios);
check('配分 ヘッダー約12%', Math.abs(ratios.header - 12) < 1.5, String(ratios.header));
check('配分 所持一覧約48%', Math.abs(ratios.owned - 48) < 1.5, String(ratios.owned));
check('配分 編成デッキ約40%', Math.abs(ratios.strip - 40) < 1.5, String(ratios.strip));
check('シナジータグ等のフィルタ維持', await tid('deck-filter-tag').count() === 1 &&
  await tid('deck-search').count() === 1);

// Phase 06.7.2: カード本体クリックは詳細ポップアップ（枚数不変）、
// 枚数変更は＋/−ボタンのみ。初期状態では詳細非表示。
check('初期状態で詳細非表示', !(await tid('deck-detail-card').isVisible()));
const firstOwned = tid('deck-owned-card').first();
const firstId = await firstOwned.getAttribute('data-card-id');
await firstOwned.locator('[data-testid="deck-owned-face"]').click(); await sleep(300);
check('所持カードクリックで詳細表示・枚数不変',
  await tid('deck-detail-card').isVisible() && await total() === 0);
await tid('deck-detail-close').click(); await sleep(200);
check('閉じるボタンで詳細を閉じる', !(await tid('deck-detail-card').isVisible()));
// ＋ボタンで追加（詳細は開かない）
await page.locator(`[data-testid="deck-owned-card"][data-card-id="${firstId}"] [data-testid="deck-add-btn"]`).click(); await sleep(250);
check('＋ボタンで1枚追加・詳細は開かない',
  await total() === 1 && !(await tid('deck-detail-card').isVisible()));
await page.locator(`[data-testid="deck-owned-card"][data-card-id="${firstId}"] [data-testid="deck-add-btn"]`).click(); await sleep(250);
check('＋ボタン再度で2枚', await total() === 2);
// 編成済みクリックは詳細（削除されない）
await tid('deck-card').first().locator('.deck53-strip-face').click(); await sleep(300);
check('編成済みカードクリックで詳細表示・枚数不変',
  await tid('deck-detail-card').isVisible() && await total() === 2);
await page.keyboard.press('Escape'); await sleep(250);
check('Escで詳細だけ閉じる（編集画面に留まる）',
  !(await tid('deck-detail-card').isVisible()) && await total() === 2);
// −ボタンで削除（詳細は開かない）
await page.locator(`[data-testid="deck-card"][data-card-id="${firstId}"] [data-testid="deck-remove-btn"]`).click(); await sleep(250);
check('−ボタンで削除・詳細は開かない',
  await total() === 1 && !(await tid('deck-detail-card').isVisible()));
await shot('phase057-edit-1600x900.png');

// 右クリック詳細（追加されない）
await tid('deck-owned-card').nth(1).click({ button: 'right' }); await sleep(300);
check('右クリックで詳細表示・枚数不変', await tid('deck-detail-card').isVisible() && await total() === 1);
await shot('phase057-detail.png');
await tid('deck-detail-close').click(); await sleep(200);

// 長押し詳細（タッチpointerイベント）
await page.evaluate(() => {
  const el = document.querySelectorAll('[data-testid="deck-owned-card"]')[2];
  el.dispatchEvent(new PointerEvent('pointerdown',
    { bubbles: true, pointerType: 'touch', pointerId: 7 }));
});
await sleep(800);
check('長押しで詳細表示・枚数不変', await tid('deck-detail-card').isVisible() && await total() === 1);
await page.evaluate(() => document.querySelectorAll('[data-testid="deck-owned-card"]')[2]
  .dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', pointerId: 7 })));
await tid('deck-detail-close').click(); await sleep(200);

// 矢印キー選択＋白発光＋Enter追加
await page.keyboard.press('ArrowRight'); await sleep(300);
const sel1 = await page.evaluate(() => {
  const el = document.querySelector('.kb-selected');
  return el ? { tid: el.dataset.testid, id: el.dataset.cardId,
    outline: getComputedStyle(el).outlineColor,
    kb: document.body.classList.contains('kb-active') } : null;
});
console.log('sel1', sel1);
check('矢印キーでカード選択・白発光枠', !!sel1 && sel1.kb &&
  (sel1.tid === 'deck-owned-card' || sel1.tid === 'deck-card') &&
  /255, 255, 255/.test(sel1.outline), JSON.stringify(sel1));
await shot('phase057-kb-selected.png');
const beforeEnter = await total();
await page.keyboard.press('Enter'); await sleep(300);
check('Enterで選択カードの詳細表示・枚数不変（06.7.2）',
  await tid('deck-detail-card').isVisible() && await total() === beforeEnter,
  `${beforeEnter}->${await total()}`);
await page.keyboard.press('Escape'); await sleep(250);
check('Escで詳細を閉じ編集画面に留まる',
  !(await tid('deck-detail-card').isVisible()) &&
  await tid('deck-owned-card').count() > 0);
await page.keyboard.press('ArrowDown'); await sleep(300);
const sel2 = await page.evaluate(() =>
  document.querySelector('.kb-selected')?.dataset.testid || '');
check('下矢印で選択移動（編成帯方向）', sel2 !== '', sel2);

// 4解像度レイアウト
for (const [w, h] of [[1920, 1080], [1600, 900], [1280, 720], [844, 390]]) {
  await page.setViewportSize({ width: w, height: h }); await sleep(400);
  const r = await page.evaluate(() => {
    const stage = document.querySelector('[data-testid="deck-room-stage"]').getBoundingClientRect();
    const box = sel => { const e = document.querySelector(sel);
      if (!e) return null; const b = e.getBoundingClientRect();
      return { x: b.x, y: b.y, right: b.right, bottom: b.bottom }; };
    const pairs = [['.deck53-edit-head', '.deck53-filter-bar'],
      ['.deck53-filter-bar', '[data-testid="deck-owned-list"]'],
      ['[data-testid="deck-owned-list"]', '.deck53-strip']];
    const overlaps = pairs.filter(([a, b]) => { const A = box(a), B = box(b);
      return A && B && A.x < B.right - 1 && B.x < A.right - 1 && A.y < B.bottom - 1 && B.y < A.bottom - 1; });
    const strip = box('.deck53-strip');
    const save = box('[data-testid="deck-save"]');
    return { overlaps: overlaps.length,
      inside: strip.bottom <= stage.bottom + 1 && save.bottom <= stage.bottom + 1 &&
        save.right <= stage.right + 1,
      pageScroll: document.documentElement.scrollHeight > innerHeight + 1 ||
        document.documentElement.scrollWidth > innerWidth + 1 };
  });
  check(`レイアウト ${w}x${h} 重なり・はみ出し・縦スクロールなし`,
    r.overlaps === 0 && r.inside && !r.pageScroll, JSON.stringify(r));
  await shot(`phase057-edit-${w}x${h}.png`);
}
check('ページエラーなし', errors.length === 0, errors.join(' | '));
console.log(`\n${checks - failures}/${checks} passed`);
await browser.close();
process.exit(failures ? 1 : 0);
