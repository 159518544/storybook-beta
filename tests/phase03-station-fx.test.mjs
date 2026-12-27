// 境界駅ホーム演出（2026-12-21）: A案CSS/Canvas＋B案透過素材8点
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { STATION_FX_ASSETS, stationFxFile, assetFile, assetInventory }
  from '../src/data/assets.js';
import { STATION_FX_DEFS } from '../src/ui/station-fx.js';

const root = new URL('..', import.meta.url).pathname;
const sha = f => createHash('sha256').update(readFileSync(root + f)).digest('hex');
const EXPECTED = {
  cloud_blue: '蒸気', cloud_purple: '蒸気', star_gold: '星空の瞬き',
  star_blue: '星空の瞬き・機関車装飾', glow_warm: 'ランタン明滅・機関車発光',
  magic_circle: '大時計周囲の回転', trail_blue: '時空の線路', trail_gold: '時空の線路',
};

test('駅演出素材8点が登録されファイル・SHA・マニフェストと一致する', () => {
  assert.deepEqual(Object.keys(STATION_FX_ASSETS).sort(),
    Object.keys(EXPECTED).sort());
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.station_fx_20261221;
  assert.equal(section.status, 'provisional');
  assert.equal(section.assets.length, 8);
  for (const [id, use] of Object.entries(EXPECTED)) {
    const a = STATION_FX_ASSETS[id];
    assert.equal(a.use, use, id);
    assert.equal(a.status, 'provisional', id);
    assert.equal(stationFxFile(id), `assets/station-fx/${id}.png`, id);
    assert.ok(existsSync(root + a.file), a.file);
    assert.equal(sha(a.file), a.sha256, id);
    const row = section.assets.find(r => r.id === id);
    assert.equal(row.sha256, a.sha256, id);
    assert.equal(row.file, a.file, id);
  }
  // 原本シート保持・採用済み駅背景は無改変
  assert.equal(sha('assets/cards/reference/station_fx_sheet_20261221.png'),
    '7b92943d3f2464376791259c92ffd3610be05c89c3d8d554278307745a737b02');
  assert.equal(assetFile('bg.boundary-station'),
    'assets/backgrounds/boundary_station_v1.png');
  assert.equal(sha('assets/backgrounds/boundary_station_v1.png'),
    'ee2063eb3d9ca99d3fbce342d052fe17887452e4549d2dfb021d40d111198c0b');
  const inv = assetInventory().filter(r => r.assetId.startsWith('station-fx.'));
  assert.equal(inv.length, 8);
  for (const row of inv) assert.ok(existsSync(root + row.file), row.file);
});

test('演出定義は7系統を独立調整でき低負荷で個数が減る', () => {
  assert.deepEqual(Object.keys(STATION_FX_DEFS).sort(),
    ['clock', 'lanterns', 'locomotive', 'particles', 'stars', 'steam', 'track']);
  for (const [name, def] of Object.entries(STATION_FX_DEFS)) {
    assert.equal(def.enabled, true, name);
    assert.ok(def.opacity > 0 && def.opacity <= 1, name);
    assert.ok(def.durationMs, name);
  }
  // 発生位置は背景座標系の%で範囲内
  const spots = [
    ...STATION_FX_DEFS.stars.spots, ...STATION_FX_DEFS.lanterns.spots,
    ...STATION_FX_DEFS.locomotive.spots,
    [STATION_FX_DEFS.steam.origin.x, STATION_FX_DEFS.steam.origin.y],
    [STATION_FX_DEFS.clock.center.x, STATION_FX_DEFS.clock.center.y],
    ...STATION_FX_DEFS.track.paths.flatMap(p => [p.from, p.to]),
  ];
  for (const [x, y] of spots) {
    assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 100, `${x},${y}`);
  }
  for (const name of ['stars', 'steam', 'particles']) {
    assert.ok(STATION_FX_DEFS[name].count.short <
      STATION_FX_DEFS[name].count.normal, name);
  }
  // 演出で使う素材IDはすべて登録済み
  const used = [...STATION_FX_DEFS.steam.assets,
    ...STATION_FX_DEFS.track.paths.map(p => p.asset)];
  for (const id of used) assert.ok(STATION_FX_ASSETS[id], id);
});

test('演出はクリック判定を妨げず遷移で停止する配線になっている', () => {
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  assert.match(css, /\.station-fx\{[^}]*pointer-events:none/);
  assert.match(css, /\.station-fx\{[^}]*z-index:1/);
  assert.match(css, /\.station-svg\{z-index:2\}/);
  assert.match(css, /\.station-fx\.fx-still \*\{animation:none!important\}/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  // 白い選択アウトライン維持
  assert.match(css, /\.facility-area:hover \.facility-poly[^{]*\{[^}]*stroke:#fff/);
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.match(app, /createStationFx\(fxSpeed\)/);
  assert.match(app, /stationFxHandle\?\.stop\(\); stationFxHandle = null;/);
  const fx = readFileSync(root + 'src/ui/station-fx.js', 'utf8');
  assert.match(fx, /cancelAnimationFrame/);
  assert.match(fx, /visibilitychange/);
  assert.match(fx, /prefers-reduced-motion/);
  // 旧駅アニメーションとの二重化なし
  assert.doesNotMatch(app, /st-star|st-flow|st-lantern|st-particle/);
  assert.doesNotMatch(css, /\.st-star|\.st-flow|\.st-lantern|\.st-particle/);
});
