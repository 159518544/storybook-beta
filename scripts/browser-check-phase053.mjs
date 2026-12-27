// Phase 05.3 デッキ編成システム刷新 実ブラウザ検証（assert型）
// 選択画面3x3・空き枠4方法・編集C案・分析展開・保存→選択画面反映・
// メニュー（詳細/名前/代表/コード/削除）・工房往復で編集中保持・
// キーボード・4解像度 bounding box 重なり/はみ出し/縦スクロールなし
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, createSavedDeck, selectSavedDeck,
  selectProfileLeader, getSelectedSavedDeck, recordLibraryEncounter,
} from '../src/run/run.js';
import { COLLECTIBLE_CARDS } from '../src/data/cards.js';
import { buildAutoDeck } from '../src/run/deck-builder.js';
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
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256')
    .update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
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
const shot = async name => {
  await tid('deck-room-stage').screenshot(
    { path: join(root, 'screenshots', name) });
};
const mode = () => tid('deck-room-stage').getAttribute('data-mode');
const deckTotal = async () =>
  Number(await tid('deck-count').getAttribute('data-total'));

function richProfile() {
  const dev = createProfile();
  dev.unlockedCards = COLLECTIBLE_CARDS.map(c => c.cardId);
  dev.ownedCardCounts = Object.fromEntries(
    dev.unlockedCards.map(id => [id, 3]));
  dev.unlockedLeaders = ['traveler', 'doll-girl'];
  dev.unlockedLaws = ['endless-play'];
  dev.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  dev.countryProgress.toy.normal.clears = 1;
  dev.countryProgress.toy.normal.firstClear = true;
  recordLibraryEncounter(dev, 'plush-guardian');
  recordLibraryEncounter(dev, 'forgotten-doll-girl');
  dev.materials = 9999; dev.coins = 9999;
  dev.cardLevels = { neu_u01: 10, toy_u03: 5, toy_u07: 3 };
  selectProfileLeader(dev, 'traveler');
  const first = getSelectedSavedDeck(dev, 'traveler');
  first.name = '人形展開型';
  first.cards = buildAutoDeck(dev,
    { leaderId: 'traveler', themeId: 'doll-expand' }).counts;
  first.coverCardId = 'toy_u07';
  createSavedDeck(dev, 'traveler', { name: 'スペル連携',
    cards: buildAutoDeck(dev,
      { leaderId: 'traveler', themeId: 'spell-synergy' }).counts });
  createSavedDeck(dev, 'traveler', { name: '速攻型',
    cards: buildAutoDeck(dev,
      { leaderId: 'traveler', themeId: 'rush' }).counts });
  selectSavedDeck(dev, first.deckId);
  dev.deck = Object.entries(first.cards)
    .flatMap(([id, n]) => Array(n).fill(id));
  return dev;
}
async function loadProfile() {
  await page.goto(base + '?debug=1&fx=skip');
  await page.evaluate(json => {
    localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json);
  }, serializeProfile(richProfile()));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(300);
  await tid('facility-carriage').click();
  await page.waitForSelector('[data-testid="deck-room-stage"]');
  await sleep(400);
}
// 指定要素同士の重なり・ステージ内収まり・ページスクロールを実測
async function layoutReport(pairs) {
  return page.evaluate(pairList => {
    const stage = document.querySelector('[data-testid="deck-room-stage"]');
    const sr = stage.getBoundingClientRect();
    const box = sel => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || r.width === 0) return null;
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom,
        w: r.width, h: r.height };
    };
    const overlap = (a, b) => a && b && a.x < b.right - 1 &&
      b.x < a.right - 1 && a.y < b.bottom - 1 && b.y < a.bottom - 1;
    const boxes = {};
    for (const [a, b] of pairList) {
      boxes[a] = boxes[a] || box(a);
      boxes[b] = boxes[b] || box(b);
    }
    return {
      overlaps: pairList.filter(([a, b]) => overlap(boxes[a], boxes[b]))
        .map(([a, b]) => `${a} x ${b}`),
      stage: { x: sr.x, y: sr.y, right: sr.right, bottom: sr.bottom,
        w: sr.width, h: sr.height },
      boxes,
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      iw: innerWidth, ih: innerHeight,
    };
  }, pairs);
}
const SELECT_PAIRS = [
  ['[data-testid="deck-slot-grid"]', '[data-testid="deck-leader-window"]'],
  ['.deck53-select-head', '[data-testid="deck-slot-grid"]'],
  ['.deck53-footer', '[data-testid="deck-slot-grid"]'],
  ['.deck53-select-head', '[data-testid="deck-leader-window"]'],
];
const EDIT_PAIRS = [
  ['.deck53-edit-head', '.deck53-filter-bar'],
  ['.deck53-filter-bar', '[data-testid="deck-owned-list"]'],
  ['[data-testid="deck-owned-list"]', '.deck53-strip'],
  ['.deck53-edit-head', '[data-testid="deck-owned-list"]'],
];
async function checkLayout(label, pairs) {
  const r = await layoutReport(pairs);
  check(`${label}: 領域の重なりなし`, r.overlaps.length === 0,
    r.overlaps.join(', '));
  check(`${label}: ステージが画面内・縦横スクロールなし`,
    r.stage.x >= -1 && r.stage.right <= r.iw + 1 &&
    r.scrollW <= r.iw + 2 && r.scrollH <= r.ih + 2,
    JSON.stringify({ stage: r.stage, scroll: [r.scrollW, r.scrollH],
      inner: [r.iw, r.ih] }));
  return r;
}

// --- 選択画面 ---
await loadProfile();
check('入室時は選択画面（3列×3行・9枠）', await mode() === 'select' &&
  await tid('deck-slot').count() === 3 &&
  await tid('deck-slot-empty').count() === 6);
check('保存数3/9・使用中・代表カード・平均Lv表示',
  (await tid('deck-saved-count').innerText()).includes('3 / 9') &&
  (await tid('deck-slot').first().innerText()).includes('使用中') &&
  (await tid('deck-slot').first().innerText()).includes('平均Lv') &&
  await tid('deck-slot-cover').count() === 3);
check('3列×3行の配置（x3種・y3種）', await page.evaluate(() => {
  const rects = [...document.querySelectorAll(
    '[data-testid="deck-slot"], [data-testid="deck-slot-empty"]')]
    .map(e => e.getBoundingClientRect());
  const xs = new Set(rects.map(r => Math.round(r.x / 10)));
  const ys = new Set(rects.map(r => Math.round(r.y / 10)));
  return rects.length === 9 && xs.size === 3 && ys.size === 3;
}));
check('世界法則選択が選択画面に残る', await tid('law-select').count() === 2);
check('戻るは左下・工房は右下', await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="deck-room-stage"]')
    .getBoundingClientRect();
  const back = document.querySelector('[data-testid="back-station"]')
    .getBoundingClientRect();
  const ws = document.querySelector('[data-testid="deck-to-workshop"]')
    .getBoundingClientRect();
  return back.left - stage.left < stage.width * 0.12 &&
    stage.bottom - back.bottom < stage.height * 0.14 &&
    stage.right - ws.right < stage.width * 0.12 &&
    stage.bottom - ws.bottom < stage.height * 0.14;
}));
await checkLayout('選択画面1600x900', SELECT_PAIRS);
await shot('phase053-select-1600x900.png');

// --- 空き枠4方法（キャンセルで元維持） ---
await tid('deck-slot-empty').first().click();
await sleep(250);
check('空き枠で4構築方法を右パネル表示（05.9）',
  await tid('deck-select-panel').isVisible() &&
  !(await tid('deck-dialog').isVisible()) &&
  await tid('deck-create-manual').count() === 1 &&
  await tid('deck-create-copy').count() === 1 &&
  await tid('deck-create-auto').count() === 1 &&
  await tid('deck-create-theme').count() === 1);
await shot('phase053-create-methods.png');
await tid('deck-slot').first().click(); // 05.9: パネル切替で戻る
await sleep(200);
check('キャンセルで選択画面・保存数不変', await mode() === 'select' &&
  (await tid('deck-saved-count').innerText()).includes('3 / 9'));

// --- テーマ別構築→編集C案→分析→undo/redo→保存 ---
await tid('deck-slot-empty').first().click();
await sleep(200);
await tid('deck-create-theme').click();
await sleep(200);
check('テーマ7種が選べる', await tid('deck-theme-option').count() === 7);
await page.locator('[data-testid="deck-theme-option"][data-theme-id="doll-expand"]')
  .click();
await sleep(600);
check('テーマ構築で編集画面・25枚・分析は初期非表示',
  await mode() === 'edit' && await deckTotal() === 25 &&
  await tid('deck-current-list').getAttribute('data-total') === '25' &&
  !(await tid('deck-analysis').isVisible()));
check('所持グリッドに大きなイラスト・Lv/所持/編成表示',
  await tid('deck-owned-card').count() >= 40 &&
  (await tid('deck-owned-card').first().innerText()).includes('所持×'));
await checkLayout('編集画面1600x900', EDIT_PAIRS);
await shot('phase053-edit-1600x900.png');
await tid('deck-analysis-toggle').click();
await sleep(300);
check('分析展開でマナ合計25・役割・シナジー・採用理由',
  await tid('deck-analysis').isVisible() &&
  await page.evaluate(() => {
    const cols = [...document.querySelectorAll(
      '[data-testid="deck-analysis"] .deck-mana-col')];
    const text = document.querySelector('[data-testid="deck-analysis"]')
      .textContent;
    return cols.reduce((s, c) => s + Number(c.dataset.count), 0) === 25 &&
      text.includes('役割分布') && text.includes('主要シナジー') &&
      text.includes('平均Lv') && text.includes('採用理由');
  }));
await shot('phase053-analysis.png');
await tid('deck-analysis-close').click();
await sleep(200);
// フィルタ
await tid('deck-search').fill('人形');
await sleep(250);
const filteredCount = await tid('deck-owned-card').count();
check('検索で絞り込める', filteredCount > 0 && filteredCount < 50,
  String(filteredCount));
await tid('deck-search').fill('');
await tid('deck-filter-tag').selectOption('transform');
await sleep(250);
check('タグフィルタ（変身）で人形遣いの魔女のみ',
  await tid('deck-owned-card').count() === 1 &&
  await tid('deck-owned-card').first().getAttribute('data-card-id') === 'toy_u17');
await tid('deck-filter-tag').selectOption('all');
await sleep(200);
// undo/redo
await page.locator('[data-testid="deck-card"] [data-testid="deck-remove-btn"]')
  .first().click();
await sleep(250);
check('編成帯から1枚外して24枚・即時追従', await deckTotal() === 24);
await tid('deck-undo').click();
await sleep(200);
check('undoで25枚に戻る', await deckTotal() === 25);
await tid('deck-redo').click();
await sleep(200);
check('redoで24枚', await deckTotal() === 24);
await tid('deck-undo').click();
await sleep(200);
await tid('deck-save').click();
await sleep(500);
check('保存で選択画面へ反映（4/9）', await mode() === 'select' &&
  (await tid('deck-saved-count').innerText()).includes('4 / 9') &&
  await tid('deck-slot').count() === 4);
await shot('phase053-saved-select.png');

// --- 保存済みメニュー: 詳細・名前変更・代表・コード ---
await tid('deck-slot').first().click();
await sleep(250);
check('保存済み枠で操作メニュー',
  await tid('deck-menu-edit').count() === 1 &&
  await tid('deck-menu-use').count() === 1 &&
  await tid('deck-menu-detail').count() === 1 &&
  await tid('deck-menu-rename').count() === 1 &&
  await tid('deck-menu-cover').count() === 1 &&
  await tid('deck-menu-code').count() === 1 &&
  await tid('deck-menu-delete').count() === 1);
await shot('phase053-deck-menu.png');
await tid('deck-menu-detail').click();
await sleep(300);
check('詳細で分析とカード一覧',
  (await tid('deck-dialog').innerText()).includes('マナ分布') &&
  await tid('deck-detail-list').count() === 1);
await tid('deck-dialog-cancel').click();
await sleep(200);
await tid('deck-slot').nth(1).click();
await sleep(200);
await tid('deck-menu-rename').click();
await sleep(200);
await tid('deck-rename-input').fill('連携デッキ改');
await tid('deck-rename-confirm').click();
await sleep(300);
check('名前変更が選択画面へ反映',
  (await tid('deck-slot').nth(1).innerText()).includes('連携デッキ改'));
await tid('deck-slot').nth(1).click();
await sleep(200);
await tid('deck-menu-use').click();
await sleep(300);
check('使用デッキ設定で使用中バッジが移動',
  (await tid('deck-slot').nth(1).innerText()).includes('使用中'));
await tid('deck-slot').nth(1).click();
await sleep(200);
await tid('deck-menu-cover').click();
await sleep(300);
check('代表カード候補がデッキ内カード分表示',
  await tid('deck-cover-option').count() >= 10);
await tid('deck-cover-option').first().click();
await sleep(300);
check('代表カード変更メッセージ',
  (await tid('deck-message').innerText()).includes('代表カード'));
await tid('deck-slot').nth(1).click();
await sleep(200);
await tid('deck-menu-code').click();
await sleep(300);
const codeText = await tid('deck-code-export').inputValue();
check('デッキコード発行（SBDECK1形式）', codeText.startsWith('SBDECK1.'));
await shot('phase053-deck-code.png');
// 改変コードは拒否
await tid('deck-code-import').fill(codeText.slice(0, -1) + '0');
await tid('deck-code-import-btn').click();
await sleep(250);
check('改変コードはエラー表示で取り込まない',
  (await tid('deck-code-error').innerText()).length > 0 &&
  await mode() === 'select');
// 正規コードは編集ドラフトへ（空き枠あり）
await tid('deck-code-import').fill(codeText);
await tid('deck-code-import-btn').click();
await sleep(400);
check('コード読込で編集画面・25枚', await mode() === 'edit' &&
  await deckTotal() === 25);
await tid('deck-back-select').click();
await sleep(250);
check('未保存ドラフトで戻ると確認ダイアログ',
  await tid('deck-dialog').isVisible());
await tid('deck-unsaved-discard').click();
await sleep(300);
check('破棄して選択画面へ・保存数不変', await mode() === 'select' &&
  (await tid('deck-saved-count').innerText()).includes('4 / 9'));

// --- 手動・複製・おまかせ経路 ---
await tid('deck-slot-empty').first().click();
await sleep(200);
await tid('deck-create-manual').click();
await sleep(300);
check('手動構築は0枚から', await mode() === 'edit' && await deckTotal() === 0);
await page.locator('[data-testid="deck-owned-card"] [data-testid="deck-add-btn"]:not(:disabled)')
  .first().click();
await sleep(250);
check('所持グリッドの＋で追加', await deckTotal() === 1);
await page.locator('[data-testid="deck-owned-card"] [data-testid="deck-remove-btn"]:not(:disabled)')
  .first().click();
await sleep(250);
check('所持グリッドの−で削除', await deckTotal() === 0);
await tid('deck-back-select').click();
await sleep(300);
check('0枚手動ドラフトは確認なしで戻れる', await mode() === 'select');
await tid('deck-slot-empty').first().click();
await sleep(200);
await tid('deck-create-copy').click();
await sleep(200);
check('複製元リスト表示', await tid('deck-copy-source').count() === 4);
await tid('deck-copy-source').first().click();
await sleep(300);
check('複製で25枚ドラフト（未保存）', await mode() === 'edit' &&
  await deckTotal() === 25 &&
  (await tid('deck-count').innerText()).includes('未保存'));
await tid('deck-back-select').click();
await sleep(200);
await tid('deck-unsaved-discard').click();
await sleep(300);
await tid('deck-slot-empty').first().click();
await sleep(200);
await tid('deck-create-auto').click();
await sleep(600);
check('おまかせ構築で25枚', await mode() === 'edit' && await deckTotal() === 25);
await tid('deck-save').click();
await sleep(500);
check('おまかせ保存で5/9', await mode() === 'select' &&
  (await tid('deck-saved-count').innerText()).includes('5 / 9'));

// --- 削除確認 ---
await tid('deck-slot').nth(4).click();
await sleep(200);
await tid('deck-menu-delete').click();
await sleep(200);
check('削除は確認ダイアログ', await tid('deck-dialog').isVisible() &&
  await tid('deck-delete-confirm').count() === 1);
await tid('deck-dialog-cancel').click();
await sleep(200);
check('削除キャンセルで枠維持', await tid('deck-slot').count() === 5);
await tid('deck-slot').nth(4).click();
await sleep(200);
await tid('deck-menu-delete').click();
await sleep(200);
await tid('deck-delete-confirm').click();
await sleep(400);
check('削除で4/9に戻る', await tid('deck-slot').count() === 4);

// --- リーダー切替 ---
await page.locator('[data-testid="deck-leader-select"][data-leader-id="doll-girl"]')
  .click();
await sleep(400);
check('リーダー切替で専用9枠（1/9）', await mode() === 'select' &&
  (await tid('deck-saved-count').innerText()).includes('1 / 9') &&
  await tid('deck-slot-empty').count() === 8);
await page.locator('[data-testid="deck-leader-select"][data-leader-id="traveler"]')
  .click();
await sleep(400);
check('旅人へ戻ると4/9', (await tid('deck-saved-count').innerText())
  .includes('4 / 9'));

// --- 工房往復で編集中保持 ---
await tid('deck-slot').first().click();
await sleep(200);
await tid('deck-menu-edit').click();
await sleep(300);
await page.locator('[data-testid="deck-card"] [data-testid="deck-remove-btn"]')
  .first().click();
await sleep(250);
check('編集開始・24枚', await mode() === 'edit' && await deckTotal() === 24);
await tid('deck-to-workshop').click();
await sleep(500);
check('編集画面から修復工房へ直接移動',
  await page.locator('[data-testid="workshop-stage"]').count() === 1);
await tid('workshop-to-deck').click();
await sleep(500);
check('工房から戻っても編集中24枚を保持',
  await mode() === 'edit' && await deckTotal() === 24);
await tid('deck-undo').click();
await sleep(200);
await tid('deck-back-select').click();
await sleep(300);
check('undoで保存内容へ戻り確認なしで一覧へ', await mode() === 'select');

// --- キーボード ---
await page.keyboard.press('ArrowRight');
await sleep(250);
await page.keyboard.press('Enter');
await sleep(350);
check('矢印キー＋Enterで枠選択・右パネル更新（05.9）',
  await page.evaluate(() =>
    document.querySelectorAll('.deck53-slot.focus').length === 1) &&
  await tid('deck-select-panel').isVisible() &&
  !(await tid('deck-dialog').isVisible()));
await tid('deck-menu-detail').click();
await sleep(300);
await page.keyboard.press('Escape');
await sleep(250);
check('Escで詳細ダイアログが閉じる', !(await tid('deck-dialog').isVisible()));

// --- 解像度別レイアウト ---
for (const [w, h] of [[1920, 1080], [1600, 900], [1280, 720], [844, 390]]) {
  await page.setViewportSize({ width: w, height: h });
  await sleep(450);
  await checkLayout(`選択画面${w}x${h}`, SELECT_PAIRS);
  await shot(`phase053-select-${w}x${h}.png`);
  await tid('deck-slot').first().click();
  await sleep(200);
  await tid('deck-menu-edit').click();
  await sleep(350);
  await checkLayout(`編集画面${w}x${h}`, EDIT_PAIRS);
  await shot(`phase053-edit-${w}x${h}.png`);
  await tid('deck-back-select').click();
  await sleep(300);
}
check('背景画像が読み込めている', await page.evaluate(() => {
  const bg = document.querySelector('[data-testid="deck-room-bg"]');
  return bg.complete && bg.naturalWidth > 0;
}));
check('コンソールエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
