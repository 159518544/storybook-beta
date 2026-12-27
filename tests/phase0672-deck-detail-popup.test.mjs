// Phase 06.7.2 デッキ編成カード詳細 中央ポップアップ化
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProfile, serializeProfile, deserializeProfile } from '../src/run/run.js';

const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');
// デッキ編集画面（renderCarriage）の該当範囲だけを見る
const edit = app.slice(app.indexOf('// ---------- 編集画面（C案） ----------'),
  app.indexOf('// ---------- 切符売り場'));

test('詳細は初期非表示・中央オーバーレイ（右常設パネル廃止）', () => {
  assert.ok(edit.includes("detailOverlay.dataset.testid = 'deck-detail-overlay'"));
  assert.ok(edit.includes('detailOverlay.hidden = true;'));
  assert.ok(edit.includes("detailWrap.setAttribute('role', 'dialog')"));
  // 旧右パネル配置CSSはポップアップ用に上書きされ、中央配置になる
  assert.ok(css.includes('.deck-detail-overlay{position:absolute;inset:0'));
  assert.ok(css.includes('place-items:center'));
  assert.ok(css.includes('.deck-detail-overlay[hidden]{display:none}'));
});

test('ホバー自動表示廃止・クリック/右クリック/長押しでのみ開く', () => {
  assert.ok(!edit.includes("addEventListener('mouseenter'"));
  assert.ok(edit.includes('function openDeckDetail(cardId'));
  assert.ok(edit.includes("node.addEventListener('click'"));
  assert.ok(edit.includes("if (ev.target.closest('button')) return;")); // ＋/−で開かない
  assert.ok(edit.includes("node.addEventListener('contextmenu'"));
  assert.ok(edit.includes('pressTimer = setTimeout(openDetail, 550)'));
  // ドラッグ・長押し直後のクリック抑制を維持
  assert.ok(edit.includes('if (!clickSuppressed()) openDeckDetail(cardId, node)'));
});

test('ポップアップ内容: 拡大カード・Lv・コスト/攻撃/HP・効果全文・所持/編成枚数', () => {
  for (const marker of ['deck-detail-face', 'deck-detail-lv',
      'コスト ${def.cost}', '攻撃力 ${def.atk}', 'HP ${def.hp}',
      'カード効果', 'cardFullText(def)',
      'deck-detail-owned-count', 'deck-detail-indeck-count',
      '所持枚数', '編成枚数', 'deck-detail-close'])
    assert.ok(edit.includes(marker), marker);
  // 強化ボタンは通常編成時のみ維持、戻る際に詳細を再表示しない
  assert.ok(edit.includes("btn('↑ このカードを強化', 'deck-to-workshop-card'"));
  assert.ok(edit.includes('st.detailCardId = null; // 戻った際に詳細を再表示しない'));
});

test('閉じる経路: 閉じるボタン・外側クリック・Esc（編成室から出ない）', () => {
  assert.ok(edit.includes('if (ev.target === detailOverlay) closeDeckDetail();'));
  assert.ok(edit.includes('function closeDeckDetail()'));
  // Escは編成室を出る処理より前に詳細を閉じる
  const esc = app.slice(app.indexOf('function kbEscape()'));
  assert.ok(esc.indexOf('deck-detail-overlay') <
    esc.indexOf("kbClick('deck-back-select')"));
  // 閉じても再描画しない（編成・スクロール・検索条件維持）
  const close = edit.slice(edit.indexOf('function closeDeckDetail()'),
    edit.indexOf('function wireCardDetail'));
  assert.ok(!close.includes('render()') && !close.includes('refreshOwned'));
});

test('操作説明文が新仕様（クリック=詳細、＋/−=枚数変更、Enter=詳細）', () => {
  assert.ok(!app.includes('Enterで1枚追加') && !app.includes('Enterで1枚削除'));
  assert.equal((edit.match(/Enterで詳細表示、＋・−ボタンで枚数変更/g) || []).length, 2);
});

test('セーブ往復不変（表示・操作のみの変更、保存基盤に触れない）', () => {
  const p = createProfile();
  const restored = deserializeProfile(serializeProfile(p));
  assert.deepEqual(restored.deck, p.deck);
  assert.deepEqual(restored.ownedCardCounts, p.ownedCardCounts);
});
