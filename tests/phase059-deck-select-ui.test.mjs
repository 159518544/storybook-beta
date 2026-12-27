// Phase 05.9 デッキ選択UI改善＋共通デザイン基盤
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createProfile, serializeProfile, deserializeProfile, createSavedDeck,
  listSavedDecks, selectSavedDeck, DECK_SLOTS_PER_LEADER,
} from '../src/run/run.js';

const app = readFileSync('src/ui/app.js', 'utf8');
const css = readFileSync('src/ui/style.css', 'utf8');
const build = readFileSync('scripts/build.mjs', 'utf8');

test('大型ポップアップ廃止: menu/createダイアログなし・右パネル方式', () => {
  assert.ok(!app.includes("d.type === 'menu'"));
  assert.ok(!app.includes("d.type === 'create'"));
  assert.ok(app.includes("panel.dataset.testid = 'deck-select-panel'"));
  // 選択だけでは使用デッキを変更しない（スロットclickはselectSlotのみ）
  const slotClick = app.slice(app.indexOf("'deck-slot', () => {"),
    app.indexOf("'deck-slot', () => {") + 160);
  assert.ok(slotClick.includes('st.selectSlot = i'));
  assert.ok(!slotClick.includes('selectSavedDeck'));
  // 操作は右パネルに集約され既存testidを維持
  for (const id of ['deck-menu-edit', 'deck-menu-use', 'deck-menu-detail',
    'deck-menu-rename', 'deck-menu-cover', 'deck-menu-code',
    'deck-menu-delete', 'deck-create-manual', 'deck-create-copy',
    'deck-create-auto', 'deck-create-theme'])
    assert.ok(app.includes(`'${id}'`), id);
});

test('3領域構成: 左約20%・中央約55%・右約25%', () => {
  const grab = re => Number(css.match(re)[1]);
  const leaderL = grab(/\.deck59-leader\{left:([\d.]+)%/);
  const leaderW = grab(/\.deck59-leader\{left:[\d.]+%;top:[\d.]+%;width:([\d.]+)%/);
  const gridL = grab(/\.deck59-grid\{left:([\d.]+)%/);
  const gridW = grab(/\.deck59-grid\{left:[\d.]+%;right:auto;width:([\d.]+)%/);
  const panelL = grab(/\.deck59-panel\{position:absolute;left:([\d.]+)%/);
  const panelR = grab(/\.deck59-panel\{[^}]*right:([\d.]+)%/);
  assert.ok(Math.abs((leaderL + leaderW) - 20) < 1.5, '左20%');
  assert.ok(Math.abs(gridL - 21) < 1.5 && Math.abs(gridW - 53) < 2.5, '中央55%');
  assert.ok(Math.abs(panelL - 75.5) < 1.5 &&
    Math.abs((100 - panelL - panelR) - 25) < 2.5, '右25%');
  // 領域が重ならない
  assert.ok(leaderL + leaderW <= gridL);
  assert.ok(gridL + gridW <= panelL);
  // 選択枠は白輪郭、使用中は金マーク
  assert.ok(css.includes('.deck53-slot.focus{border:2px solid #fff'));
  assert.ok(app.includes("'◆ 使用中'"));
});

test('フォント共通化: Serif/Sansとフォールバック、分析同意と分離', () => {
  assert.ok(css.includes('--sb-font-serif:"Noto Serif JP"'));
  assert.ok(css.includes('--sb-font-sans:"Noto Sans JP"'));
  assert.ok(css.includes('"Hiragino Mincho ProN"'));
  assert.ok(css.includes('"Hiragino Kaku Gothic ProN"'));
  // 外部フォントは読み込まない: file起動・オフライン・同意前外部通信回避のため
  // Noto指定＋日本語フォールバック（取得失敗時仕様）を常時適用する
  assert.ok(!build.includes('fonts.googleapis.com'));
  // フォント読込は分析タグと無関係（gtagは同意後のみ・既存方針維持）
  assert.ok(!build.includes('gtag'));
});

test('共通UIトークン: 濃紺・金枠・金塗りは主操作のみ・細スクロールバー', () => {
  for (const token of ['--sb-navy:', '--sb-gold:', '--sb-radius:'])
    assert.ok(css.includes(token), token);
  assert.ok(css.includes('.deck59-op-primary{background:var(--sb-gold)'));
  assert.ok(css.includes('scrollbar-width:thin'));
  assert.ok(css.includes('.deck59-op:disabled{opacity:.55'));
});

test('9枠満杯・使用中切替・セーブ往復不変', () => {
  const p = createProfile();
  const leaderId = 'traveler';
  const base = listSavedDecks(p, leaderId)[0];
  while (listSavedDecks(p, leaderId).length < DECK_SLOTS_PER_LEADER)
    createSavedDeck(p, leaderId, {
      name: `デッキ${listSavedDecks(p, leaderId).length + 1}`,
      cards: base.cards, coverCardId: base.coverCardId });
  assert.equal(listSavedDecks(p, leaderId).length, 9);
  assert.throws(() => createSavedDeck(p, leaderId,
    { name: '超過', cards: base.cards }), /slots full/);
  const second = listSavedDecks(p, leaderId)[1];
  selectSavedDeck(p, second.deckId);
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(listSavedDecks(restored, leaderId).length, 9);
  assert.equal(restored.deckRoom.selectedDeckIdByLeader[leaderId],
    second.deckId);
});
