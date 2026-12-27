// Phase 36 詳細ポップ残留バグ修正（画面遷移時に閉じる共通処理）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');

test('phase36: 版表示', () => {
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
});

test('phase36: render() が過渡オーバーレイを閉じる共通処理を呼ぶ', () => {
  // 詳細ポップは document.body 直下のため #game 差し替えでは消えない。
  // render() 冒頭で閉じることで工房・図鑑・編成など全画面の遷移で残らない。
  assert.ok(app.includes('function closeTransientOverlays()'));
  const renderBody = app.slice(app.indexOf('function render() {'));
  const head = renderBody.slice(0, renderBody.indexOf("root.innerHTML = '';"));
  assert.ok(head.includes('closeTransientOverlays();'),
    'render() はDOM差し替え前にオーバーレイを閉じる');
  assert.ok(head.includes("if (screen !== 'battle') detailCard = null;"),
    '戦闘外では戦闘詳細の状態も残さない');
});

test('phase36: closeCardDetailPop は残留ポップと監視を確実に除去する', () => {
  const body = app.slice(app.indexOf('function closeCardDetailPop()'),
    app.indexOf('function closeTransientOverlays()'));
  assert.ok(body.includes("document.querySelectorAll('.card-detail-pop')"));
  assert.ok(body.includes('cardPopObserver?.disconnect()'));
  assert.ok(body.includes('cardPopAnchor = null'));
});

test('phase36: アンカー消失時もポップを閉じる（フィルター再描画等）', () => {
  assert.ok(app.includes('cardPopAnchor = anchor || null;'));
  assert.ok(app.includes('!cardPopAnchor.isConnected'));
  assert.ok(app.includes('new MutationObserver'));
});
