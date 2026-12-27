// Phase 05.9 デッキ選択UI（3領域＋右パネル）＋共通デザイン基盤 実ブラウザ検証
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, getSelectedSavedDeck, selectProfileLeader,
  createSavedDeck,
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
page.on('console', m => { if (m.type() === 'error' &&
  !/fonts\.|net::|Failed to load resource/.test(m.text())) errors.push(m.text()); });
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => tid('deck-room-stage').screenshot({ path: join(root, 'screenshots', name) });

function richProfile(deckCount = 3, longName = false) {
  const p = createProfile();
  p.unlockedCards = COLLECTIBLE_CARDS.map(c => c.cardId);
  p.ownedCardCounts = Object.fromEntries(p.unlockedCards.map(id => [id, 3]));
  p.cardLevels = Object.fromEntries(p.unlockedCards.map(id => [id, 1]));
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.materials = 9999; p.coins = 9999;
  selectProfileLeader(p, 'traveler');
  const first = getSelectedSavedDeck(p, 'traveler');
  first.cards = buildAutoDeck(p, { leaderId: 'traveler', themeId: 'doll-expand' }).counts;
  if (longName) first.name = 'とても長い名前のデッキ編成テスト用その壱';
  p.deck = Object.entries(first.cards).flatMap(([id, n]) => Array(n).fill(id));
  const themes = ['rush', 'transform', 'graveyard-reuse', 'spell-synergy',
    'long-cycle', 'destroy-sacrifice', 'doll-expand', 'rush'];
  for (let i = 1; i < deckCount; i++) {
    const d = buildAutoDeck(p, { leaderId: 'traveler', themeId: themes[i - 1] });
    createSavedDeck(p, 'traveler', { name: `デッキ${i + 1}`,
      cards: d.counts, coverCardId: d.coverCardId });
  }
  return p;
}
async function enterDeckRoom(profile) {
  await page.goto(base + '?debug=1&fx=skip');
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(profile));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]'); await sleep(300);
  await tid('facility-carriage').click();
  await page.waitForSelector('[data-testid="deck-room-stage"]'); await sleep(450);
}
const overlapCheck = () => page.evaluate(() => {
  const stage = document.querySelector('[data-testid="deck-room-stage"]')
    .getBoundingClientRect();
  const rect = sel => document.querySelector(sel)?.getBoundingClientRect();
  const leader = rect('.deck59-leader'), grid = rect('.deck59-grid'),
    panel = rect('.deck59-panel'), head = rect('.deck59-head'),
    footer = rect('.deck53-footer');
  const inside = r => r && r.left >= stage.left - 1 && r.right <= stage.right + 1 &&
    r.top >= stage.top - 1 && r.bottom <= stage.bottom + 1;
  const noOverlap = (a, b) => a.right <= b.left + 1 || b.right <= a.left + 1 ||
    a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
  return {
    ratios: {
      leader: (leader.left - stage.left + leader.width) / stage.width * 100,
      grid: grid.width / stage.width * 100,
      panel: panel.width / stage.width * 100,
    },
    inside: [leader, grid, panel, head].every(inside),
    separated: noOverlap(leader, grid) && noOverlap(grid, panel) &&
      noOverlap(head, grid) && noOverlap(grid, footer),
    scrollY: document.documentElement.scrollHeight >
      document.documentElement.clientHeight + 2,
    dialogHidden: document.querySelector('[data-testid="deck-dialog"]').hidden,
    slots: document.querySelectorAll(
      '[data-testid="deck-slot"],[data-testid="deck-slot-empty"]').length,
    fontSans: getComputedStyle(document.querySelector(
      '[data-testid="deck-menu-edit"],[data-testid="deck-create-manual"]'))
      .fontFamily,
    fontSerif: getComputedStyle(document.querySelector('.deck-room-title'))
      .fontFamily,
  };
});

// --- 基本: 3デッキ・右パネル・選択で使用中不変 ---
await enterDeckRoom(richProfile(3));
let m = await overlapCheck();
console.log('measure', m);
check('3領域比率 左約20/中央約55/右約25',
  Math.abs(m.ratios.leader - 20) < 2 && Math.abs(m.ratios.grid - 55) < 3 &&
  Math.abs(m.ratios.panel - 25) < 2, JSON.stringify(m.ratios));
check('領域分離・はみ出しなし・縦スクロールなし',
  m.inside && m.separated && !m.scrollY, JSON.stringify(m));
check('9枠表示・大型ポップアップなし', m.slots === 9 && m.dialogHidden);
check('フォント: ボタンSans・施設名Serif',
  /Noto Sans JP/.test(m.fontSans) && /Noto Serif JP/.test(m.fontSerif),
  `${m.fontSans} / ${m.fontSerif}`);
check('右パネルに編集・使用設定・詳細・小型操作',
  await tid('deck-menu-edit').count() === 1 &&
  await tid('deck-menu-use').count() === 1 &&
  await tid('deck-menu-detail').count() === 1 &&
  await tid('deck-menu-rename').count() === 1 &&
  await tid('deck-menu-delete').count() === 1 &&
  await tid('deck-panel-cover').count() === 1);
await shot('phase059-after-1600x900.png');
// 2番目を選択 → パネル更新・使用中は1番目のまま
await tid('deck-slot').nth(1).click(); await sleep(300);
check('選択で右パネル更新', (await tid('deck-panel-name').innerText()) === 'デッキ2');
check('選択だけでは使用デッキ不変',
  (await tid('deck-slot').first().innerText()).includes('使用中') &&
  !(await tid('deck-slot').nth(1).innerText()).includes('使用中') &&
  await tid('deck-panel-in-use').count() === 0);
check('選択枠は白輪郭focus', await page.evaluate(() =>
  document.querySelectorAll('.deck53-slot.focus').length === 1 &&
  getComputedStyle(document.querySelector('.deck53-slot.focus'))
    .borderTopColor === 'rgb(255, 255, 255)'));
// 使用デッキ切替
await tid('deck-menu-use').click(); await sleep(300);
check('使用デッキ切替', (await tid('deck-slot').nth(1).innerText()).includes('使用中') &&
  await tid('deck-panel-in-use').count() === 1 &&
  await tid('deck-menu-use').isDisabled());
// 詳細・分析 → Escで閉じる
await tid('deck-menu-detail').click(); await sleep(300);
check('詳細・分析表示', await tid('deck-detail-list').count() === 1);
await page.keyboard.press('Escape'); await sleep(300);
check('Escで詳細を閉じる', await page.evaluate(() =>
  document.querySelector('[data-testid="deck-dialog"]').hidden));
// 名前変更
await tid('deck-menu-rename').click(); await sleep(250);
await tid('deck-rename-input').fill('連携デッキ改');
await tid('deck-rename-confirm').click(); await sleep(300);
check('名前変更がパネルと枠に反映',
  (await tid('deck-panel-name').innerText()) === '連携デッキ改' &&
  (await tid('deck-slot').nth(1).innerText()).includes('連携デッキ改'));
// 空き枠 → 4構築方法が右パネルに
await tid('deck-slot-empty').first().click(); await sleep(300);
check('空き枠で4構築方法を右パネル表示',
  await tid('deck-create-manual').count() === 1 &&
  await tid('deck-create-copy').count() === 1 &&
  await tid('deck-create-auto').count() === 1 &&
  await tid('deck-create-theme').count() === 1 &&
  await page.evaluate(() =>
    document.querySelector('[data-testid="deck-dialog"]').hidden));
await shot('phase059-empty-panel-1600x900.png');
// 複製
await tid('deck-create-copy').click(); await sleep(250);
await tid('deck-copy-source').first().click(); await sleep(400);
check('複製で編集画面へ', await tid('deck-count').count() === 1);
await tid('deck-back-select').click(); await sleep(300);
if (await tid('deck-unsaved-discard').count())
  { await tid('deck-unsaved-discard').click(); await sleep(300); }
// おまかせ自動編成 → 保存
await tid('deck-slot-empty').first().click(); await sleep(250);
await tid('deck-create-auto').click(); await sleep(500);
await page.locator('[data-testid="deck-save-btn"], [data-testid="deck-save"]')
  .first().click().catch(async () => {
    await page.getByRole('button', { name: /編成を保存/ }).click();
  });
await sleep(500);
check('自動編成を保存して枠追加', await tid('deck-slot').count() === 4,
  String(await tid('deck-slot').count()));
// 削除（確認経由）
await tid('deck-slot').nth(3).click(); await sleep(250);
await tid('deck-menu-delete').click(); await sleep(250);
check('削除は確認画面経由', await tid('deck-delete-confirm').count() === 1);
await tid('deck-delete-confirm').click(); await sleep(300);
check('削除完了', await tid('deck-slot').count() === 3);
// キーボード: 矢印で枠移動→Enterで選択
await tid('deck-slot').first().click(); await sleep(250);
await page.keyboard.press('ArrowRight'); await sleep(200);
await page.keyboard.press('ArrowRight'); await sleep(200);
await page.keyboard.press('Enter'); await sleep(300);
check('矢印キー＋Enterで枠選択できる',
  await page.evaluate(() =>
    document.querySelectorAll('.deck53-slot.focus').length === 1));
// 未解放リーダー
check('リーダー切替表示（解放済み2人）',
  await tid('deck-leader-select').count() >= 2);

// --- 9枠満杯＋長いデッキ名 ---
await enterDeckRoom(richProfile(9, true));
m = await overlapCheck();
check('9枠満杯・空き枠なし', await tid('deck-slot').count() === 9 &&
  await tid('deck-slot-empty').count() === 0);
check('長いデッキ名でも重なり・はみ出しなし', m.inside && m.separated);
await shot('phase059-full9-1600x900.png');

// --- 空きのみ（初期1枠） ---
await enterDeckRoom(richProfile(1));
check('初期状態は1枠＋空き8枠', await tid('deck-slot').count() === 1 &&
  await tid('deck-slot-empty').count() === 8);
check('最後の1枠は削除不可', await tid('deck-menu-delete').isDisabled());

// --- 解像度 ---
for (const [w, h, name] of [[1920, 1080, '1920x1080'], [1280, 720, '1280x720'],
  [844, 390, '844x390']]) {
  await page.setViewportSize({ width: w, height: h }); await sleep(400);
  m = await overlapCheck();
  check(`${name} 重なり・はみ出し・縦スクロールなし`,
    m.inside && m.separated && !m.scrollY, JSON.stringify(m));
  await shot(`phase059-after-${name}.png`);
}
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase059 browser: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
