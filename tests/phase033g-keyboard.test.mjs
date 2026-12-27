// Phase 03.3G 全体UI・操作性改善: 共通キーボード基盤の純粋関数テスト
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  spatialMove, nextInGroup, isTypingTarget, shouldActivate, KB_DIRECTIONS,
} from '../src/ui/keyboard-nav.js';
import { ensureVisibleCamera, fitCamera } from '../src/ui/constellation-map.js';
import { LIBRARY_DEFS } from '../src/ui/library.js';

const rect = (left, top, priority = 0) =>
  ({ left, top, width: 80, height: 40, priority });

test('矢印キーの方向対応', () => {
  assert.deepEqual(KB_DIRECTIONS, {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  });
});

test('空間移動: 右・左・上・下の最近傍を選ぶ', () => {
  const rects = [rect(0, 0), rect(200, 0), rect(400, 0), rect(200, 200)];
  assert.equal(spatialMove(rects, 0, 'right'), 1);
  assert.equal(spatialMove(rects, 2, 'left'), 1);
  assert.equal(spatialMove(rects, 1, 'down'), 3);
  assert.equal(spatialMove(rects, 3, 'up'), 1);
});

test('空間移動: 端では反対側へ回り込む', () => {
  const rects = [rect(0, 0), rect(200, 0), rect(400, 0)];
  assert.equal(spatialMove(rects, 2, 'right'), 0);
  assert.equal(spatialMove(rects, 0, 'left'), 2);
});

test('空間移動: priorityが高い候補（進行可能マス等）を優先する', () => {
  // 同じ右方向に通常ボタンと優先候補がある場合、優先候補へ移る
  const rects = [rect(0, 100), rect(220, 40, 0), rect(260, 160, 3)];
  assert.equal(spatialMove(rects, 0, 'right'), 2);
});

test('空間移動: 空・範囲外は安全に扱う', () => {
  assert.equal(spatialMove([], 0, 'right'), -1);
  assert.equal(spatialMove([rect(0, 0)], -1, 'right'), 0);
  assert.equal(spatialMove([rect(0, 0)], 0, 'right'), -1);
});

test('Q/Eグループ循環: 前後・端の回り込み', () => {
  assert.equal(nextInGroup(3, 0, 1), 1);
  assert.equal(nextInGroup(3, 2, 1), 0);
  assert.equal(nextInGroup(3, 0, -1), 2);
  assert.equal(nextInGroup(3, -1, 1), 0);
  assert.equal(nextInGroup(0, 0, 1), -1);
});

test('入力欄フォーカス中はゲームキーとして扱わない', () => {
  assert.equal(isTypingTarget({ tagName: 'INPUT' }), true);
  assert.equal(isTypingTarget({ tagName: 'TEXTAREA' }), true);
  assert.equal(isTypingTarget({ tagName: 'SELECT' }), true);
  assert.equal(isTypingTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(isTypingTarget({ tagName: 'BUTTON' }), false);
  assert.equal(isTypingTarget(null), false);
});

test('決定の連発防止: 同一対象の短時間二重決定を止め、別対象は通す', () => {
  assert.equal(shouldActivate('reward-confirm', 1000, 'reward-confirm', 1050), false);
  assert.equal(shouldActivate('reward-confirm', 1000, 'reward-confirm', 1300), true);
  assert.equal(shouldActivate('reward-confirm', 1000, 'end-turn', 1010), true);
  assert.equal(shouldActivate('', 0, 'end-turn', 10), true);
});

test('星座カメラ: 画面外の選択マスが余白内へ収まるようパンする', () => {
  const viewW = 1200, viewH = 700;
  const fit = fitCamera(viewW, viewH);
  const cam = { k: fit.k * 2, tx: 0, ty: 0 };
  const moved = ensureVisibleCamera(cam, viewW, viewH, 1500, 1100, 110);
  const sx = 1500 * moved.k + moved.tx;
  const sy = 1100 * moved.k + moved.ty;
  assert.ok(sx <= viewW - 110 + 1, `sx=${sx}`);
  assert.ok(sy <= viewH - 110 + 1, `sy=${sy}`);
  assert.equal(moved.k, cam.k); // ズームは変えない
});

test('星座カメラ: 既に見えているマスではカメラを動かさない', () => {
  const viewW = 1200, viewH = 700;
  const fit = fitCamera(viewW, viewH);
  const cam = { k: fit.k, tx: fit.tx, ty: fit.ty };
  const moved = ensureVisibleCamera(cam, viewW, viewH, 800, 625, 110);
  assert.equal(moved.tx, cam.tx);
  assert.equal(moved.ty, cam.ty);
});

test('図書初期絵本: 机上配置（下寄り・大型）でヒントが画面内に収まる定義', () => {
  const { left, top, width } = LIBRARY_DEFS.openBook;
  assert.equal(left, 50);
  assert.ok(width >= 38, `width=${width}`);
  // 見開き素材 1501x1002、ステージ 1672x941 換算で下端が92%未満
  const heightPct = (width / 100 * 1672) * (1002 / 1501) / 941 * 100;
  assert.ok(top + heightPct / 2 < 92, `bottom=${top + heightPct / 2}`);
});
