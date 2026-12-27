// Phase 05.6 冒険マップUI改善: 自動カメラ・全体マップ・選択/決定分離
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOY_CONSTELLATION_POSITIONS } from '../src/data/constellation.js';
import { frameCamera, overviewCamera } from '../src/ui/constellation-map.js';
import { createProfile, createRun, serializeRun, deserializeRun } from '../src/run/run.js';

const inside = (cam, pts, w, h, margin = 0) => pts.every(pt => {
  const sx = pt.x * cam.k + cam.tx, sy = pt.y * cam.k + cam.ty;
  return sx >= margin && sx <= w - margin && sy >= margin && sy <= h - margin;
});

test('攻略フレーム: 現在地+移動可能+その先が各解像度で画面内', () => {
  const byId = new Map(TOY_CONSTELLATION_POSITIONS.map(p => [p.positionId, p]));
  for (const [w, h] of [[1500, 850], [1150, 680], [900, 520], [560, 300]]) {
    for (const cur of TOY_CONSTELLATION_POSITIONS) {
      const pts = [cur];
      for (const id of cur.links) {
        pts.push(byId.get(id));
        for (const l2 of byId.get(id).links) pts.push(byId.get(l2));
      }
      assert.ok(inside(frameCamera(w, h, pts), pts, w, h), `${cur.positionId} ${w}x${h}`);
    }
  }
});

test('全体マップ: 全15地点が1画面に収まる', () => {
  for (const [w, h] of [[1880, 950], [1560, 780], [1240, 600], [800, 320]])
    assert.ok(inside(overviewCamera(w, h, TOY_CONSTELLATION_POSITIONS),
      TOY_CONSTELLATION_POSITIONS, w, h), `${w}x${h}`);
});

test('UI配線: 全体マップ閲覧専用・Esc復帰・選択保持・手動カメラなし', () => {
  const app = readFileSync('src/ui/app.js', 'utf8');
  assert.ok(app.includes("mapViewMode = 'overview'"));
  assert.ok(app.includes("mapViewMode = 'focus'; render(); return true")); // Esc
  assert.ok(app.includes('全体マップ（閲覧専用）'));
  assert.ok(app.includes('if (overview || mapMoving) return')); // 進行なし
  assert.ok(!app.includes("addEventListener('wheel'"));
  assert.ok(!app.includes('zoomCameraAt'));
  const css = readFileSync('src/ui/style.css', 'utf8');
  assert.ok(css.includes('.cnode.selected .cnode-facility{outline:4px solid #fff'));
  assert.ok(css.includes('.constellation-route.next{stroke:#ffd76a'));
});

test('冒険途中セーブ往復でマップ状態が不変（表示変更のみ）', () => {
  const profile = createProfile();
  const run = createRun(profile, { seed: 42 });
  const restored = deserializeRun(serializeRun(run), profile);
  assert.equal(restored.position, run.position);
  assert.deepEqual(restored.map, run.map);
  assert.deepEqual(restored.visited, run.visited);
});

test('回帰: mapViewMode/mapLastPositionが宣言済み（未宣言だとrenderMap例外で空白）', () => {
  const app = readFileSync('src/ui/app.js', 'utf8');
  assert.ok(/let mapViewMode = 'focus', mapLastPosition = undefined;/.test(app));
  assert.ok(app.includes("mapViewMode = 'focus'; mapLastPosition = undefined;"));
});
