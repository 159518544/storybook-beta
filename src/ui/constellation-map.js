// 星座型冒険マップ（Phase 03.2）の表示定義と純粋ヘルパ。
// 地点・接続の定義は src/data/constellation.js、生成・収集は src/run/run.js。
// ここはカメラ計算と星装飾の選択だけを持つ（表示専用、ゲームロジック無関係）。
import { CONSTELLATION_WORLD, NODE_STAR_ASSET } from '../data/constellation.js';

export const CONSTELLATION_MAP_DEFS = {
  world: CONSTELLATION_WORLD,
  // 星座シルエット: ワールド中央に巨大表示（半透明で操作対象より目立たせない）
  silhouette: { x: 800, y: 625, height: 1210, opacity: 0.27, glowOpacity: 0.85 },
  facilityWidth: 148,
  bossFacilityWidth: 168,
  starSize: 54,
  trainWidth: 118,
  camera: { focusZoom: 1.9, minZoomRatio: 0.92, maxZoomRatio: 3.4, framePadX: 150, framePadY: 155, overviewPadX: 135, overviewPadY: 175 },
  moveMs: 620,
  moveShortMs: 260,
  completeMs: 2600,
};

// 全体表示のカメラ（ワールド全体が収まる倍率で中央寄せ）
export function fitCamera(viewW, viewH) {
  const { width, height } = CONSTELLATION_WORLD;
  const k = Math.min(viewW / width, viewH / height);
  return { k, tx: (viewW - width * k) / 2, ty: (viewH - height * k) / 2 };
}

// 指定地点を中心に置くカメラ（現在地追従・全体表示からの拡大）
export function focusCamera(viewW, viewH, x, y, zoomRatio = CONSTELLATION_MAP_DEFS.camera.focusZoom) {
  const fit = fitCamera(viewW, viewH);
  const k = fit.k * zoomRatio;
  return clampCamera({ k, tx: viewW / 2 - x * k, ty: viewH / 2 - y * k }, viewW, viewH);
}

// カメラがワールド外へ行き過ぎないよう制限する（小さい場合は中央寄せ）
export function clampCamera(cam, viewW, viewH) {
  const { width, height } = CONSTELLATION_WORLD;
  const fit = fitCamera(viewW, viewH);
  const k = Math.min(Math.max(cam.k, fit.k * CONSTELLATION_MAP_DEFS.camera.minZoomRatio),
    fit.k * CONSTELLATION_MAP_DEFS.camera.maxZoomRatio);
  const clampAxis = (t, view, world) => {
    const scaled = world * k;
    if (scaled <= view) return (view - scaled) / 2;
    return Math.min(0, Math.max(view - scaled, t));
  };
  return { k, tx: clampAxis(cam.tx, viewW, width), ty: clampAxis(cam.ty, viewH, height) };
}

// マスの星装飾: 種類（強敵・ボス）と攻略状態を別々に表現する。
// 攻略済みは金星を優先し、未攻略の強敵・ボスは専用装飾、
// 選択可能・選択中は白金星、それ以外は銀星（暗い光）。
export function starAssetForNode(node, { cleared = false, available = false, selected = false } = {}) {
  if (node.type === 'arrival') return null;
  if (cleared) return NODE_STAR_ASSET.cleared;
  if (node.type === 'elite') return NODE_STAR_ASSET.elite;
  if (node.type === 'midboss') return NODE_STAR_ASSET.midboss;
  if (node.type === 'finalboss') return NODE_STAR_ASSET.finalboss;
  if (selected) return NODE_STAR_ASSET.selected;
  if (available) return NODE_STAR_ASSET.available;
  return NODE_STAR_ASSET.uncleared;
}

// 施設同士が重ならないか（ワールド座標の矩形近似で検証）
export function facilityOverlaps(positions, width = CONSTELLATION_MAP_DEFS.facilityWidth) {
  const overlaps = [];
  const box = p => {
    const w = (p.positionId === 'midboss' || p.positionId === 'finalboss')
      ? CONSTELLATION_MAP_DEFS.bossFacilityWidth : width;
    return { x0: p.x - w / 2, x1: p.x + w / 2,
             y0: p.y - w / 2, y1: p.y + w / 2 }; // ラベルは施設下部に重ねる
  };
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      const a = box(positions[i]), b = box(positions[j]);
      if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1)
        overlaps.push([positions[i].positionId, positions[j].positionId]);
    }
  }
  return overlaps;
}

// 選択マスが画面外へ出ないよう、最小限だけカメラをパンする（純粋関数）
// ズームは変えず、点が margin 内側に収まる位置まで tx/ty を寄せる。
export function ensureVisibleCamera(cam, viewW, viewH, x, y, margin = 90) {
  if (!cam) return cam;
  let { tx, ty } = cam;
  const sx = x * cam.k + tx, sy = y * cam.k + ty;
  if (sx < margin) tx += margin - sx;
  else if (sx > viewW - margin) tx -= sx - (viewW - margin);
  if (sy < margin) ty += margin - sy;
  else if (sy > viewH - margin) ty -= sy - (viewH - margin);
  return clampCamera({ k: cam.k, tx, ty }, viewW, viewH);
}

// Phase 05.6 自動カメラ: 指定地点群（現在地＋移動可能施設＋その先）が
// 画面内に収まる倍率・位置を返す純粋関数。手動カメラ操作は廃止し、
// 攻略画面・全体マップともこの自動フレーミングだけで表示する。
export function frameCamera(viewW, viewH, points,
  padX = CONSTELLATION_MAP_DEFS.camera.framePadX,
  padY = CONSTELLATION_MAP_DEFS.camera.framePadY) {
  if (!points?.length || viewW <= 0 || viewH <= 0) return fitCamera(viewW, viewH);
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const x0 = Math.min(...xs) - padX, x1 = Math.max(...xs) + padX;
  const y0 = Math.min(...ys) - padY, y1 = Math.max(...ys) + padY;
  const k = Math.min(viewW / Math.max(x1 - x0, 1), viewH / Math.max(y1 - y0, 1));
  return { k, tx: viewW / 2 - ((x0 + x1) / 2) * k, ty: viewH / 2 - ((y0 + y1) / 2) * k };
}
// 全体マップ用（全地点が1画面に収まる）
export function overviewCamera(viewW, viewH, points) {
  return frameCamera(viewW, viewH, points,
    CONSTELLATION_MAP_DEFS.camera.overviewPadX,
    CONSTELLATION_MAP_DEFS.camera.overviewPadY);
}
