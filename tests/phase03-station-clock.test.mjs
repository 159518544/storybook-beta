// 境界駅 大時計アニメーション（2026-12-21）: 盤面再描画＋独立した針＋出発演出
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { STATION_FX_DEFS } from '../src/ui/station-fx.js';

const root = new URL('..', import.meta.url).pathname;
const sha = f => createHash('sha256').update(readFileSync(root + f)).digest('hex');

test('時計定義: 中心・盤面・針速度・出発演出を独立調整できる', () => {
  const c = STATION_FX_DEFS.clock;
  assert.equal(c.enabled, true);
  // 背景1672x941で実測した文字盤中心(837,220)と一致
  assert.ok(Math.abs(c.center.x - 837 / 1672 * 100) < 0.05);
  assert.ok(Math.abs(c.center.y - 220 / 941 * 100) < 0.05);
  assert.deepEqual([c.dial.cx, c.dial.cy], [837, 220]);
  assert.ok(c.dial.rx >= 95 && c.dial.ry >= 88, '元の針を覆える盤面サイズ');
  // 秒針は現実より速く12〜20秒/回転、長針・短針は時計の比率で連動
  assert.ok(c.hands.secondPeriodMs >= 12000 && c.hands.secondPeriodMs <= 20000);
  assert.equal(c.hands.minuteRatio, 60);
  assert.equal(c.hands.hourRatio, 12);
  assert.ok(c.depart.durationMs > 0 && c.depart.durationMs <= 2000);
  assert.ok(c.depart.shortDurationMs < c.depart.durationMs);
  assert.ok(c.depart.reverseDeg > 0, '出発時は逆回転');
});

test('盤面再描画で元の針を覆い、針は独立レイヤーで中心軸回転する', () => {
  const fx = readFileSync(root + 'src/ui/station-fx.js', 'utf8');
  assert.match(fx, /stfx-dial-face/);
  assert.match(fx, /CLOCK_NUMERALS/);
  for (const hand of ['hour', 'minute', 'second'])
    assert.match(fx, new RegExp(`stfx-hand-\\$\\{name\\}|hand\\('${hand}'|dataset\\.hand = '${hand}'`));
  assert.match(fx, /rotate\(\$\{secondDeg\} \$\{cx\} \$\{cy\}\)/);
  assert.match(fx, /departFx\(\)/);
  assert.match(fx, /fx-departing/);
  // 遷移停止・静止対応
  assert.match(fx, /clockStopped = true/);
  assert.match(fx, /cancelAnimationFrame\(clockRaf\)/);
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  assert.match(css, /\.stfx-clock-dial\{[^}]*pointer-events:none/);
  assert.match(css, /\.station-fx\.fx-departing \.stfx-clock\{/);
  assert.match(css, /\.station-fx\.fx-departing \.stfx-trail\{/);
  // 採用済み駅背景は無改変
  assert.equal(sha('assets/backgrounds/boundary_station_v1.png'),
    'ee2063eb3d9ca99d3fbce342d052fe17887452e4549d2dfb021d40d111198c0b');
});

test('出発フロー接続: 駅画面のみ演出後に遷移し二重出発を防ぐ', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.match(app, /stationFxHandle\?\.departFx\?\.\(\)/);
  assert.match(app, /if \(departing\) return;/);
  assert.match(app, /function departNow\(fixedSeed = null, opts = \{\}\)/);
});
