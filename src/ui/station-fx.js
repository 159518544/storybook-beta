// 境界駅ホーム演出（A案 CSS/Canvas ＋ B案 透過素材の個別アニメーション）
// 表示専用。ゲームロジック・保存・報酬・乱数には一切影響しない。
// 座標は駅背景 1672x941 に対する %（x/y=中心、size=背景幅に対する%）で統一し、
// 解像度が変わっても施設・背景からずれない。各演出は STATION_FX_DEFS で
// 速度・透明度・発生位置・個数を独立して調整できる。
import { stationFxFile } from '../data/assets.js';

export const STATION_FX_DEFS = {
  // 星空: 金/青の星素材＋CSS点。周期は個体ごとにランダム化（表示専用シード）
  stars: {
    enabled: true, opacity: 0.95, size: 3.6, durationMs: [2200, 4600],
    count: { normal: 14, short: 7 },
    spots: [
      [18, 9], [27, 5], [36, 12], [44, 6], [57, 8], [64, 13], [72, 6],
      [80, 11], [88, 7], [93, 15], [12, 16], [31, 17], [68, 18], [84, 19],
    ],
  },
  // 蒸気: 機関車の煙突から雲素材が上昇・拡大・消滅（位相ずらしで繰り返し）
  steam: {
    enabled: true, opacity: 0.65, size: 9, durationMs: 5200,
    count: { normal: 5, short: 3 },
    origin: { x: 67.4, y: 40.5 }, driftX: 3.5, riseY: 17,
    assets: ['cloud_blue', 'cloud_purple'],
  },
  // ランタン: 暖色光球素材＋CSS明滅。駅内のランタン位置に合わせる
  lanterns: {
    enabled: true, opacity: 0.55, size: 5.5, durationMs: [2600, 4200],
    spots: [
      [2.2, 30], [97.8, 30], [41, 36.5], [59, 36.5],
      [50.6, 57.5], [66, 57.5], [77, 57.5], [2, 70],
    ],
  },
  // 大時計: 周囲の時空魔法陣＋盤面再描画レイヤー＋独立した長針・短針・秒針。
  // 背景画像自体は改変せず、背景に描かれた元の針は盤面パッチで覆って
  // 二重表示を防ぐ（ローマ数字・目盛りはSVGで再描画）。
  // center は背景1672x941に対する%（実測した文字盤中心 837,220）。
  // 針は現実より速く、秒針1回転=16秒、長針はその1/60、短針は長針の1/12。
  // Phase 05.1: 時空を逆行する境界駅として通常時から反時計回りに動く。
  // ゲーム内の時間制限・乱数・セーブとは連動しない表示専用演出。
  clock: {
    enabled: true, opacity: 0.5, size: 20, durationMs: 60000,
    center: { x: 50.06, y: 23.38 },
    dial: { cx: 837, cy: 220, rx: 100, ry: 92 },
    hands: {
      secondPeriodMs: 16000, minuteRatio: 60, hourRatio: 12,
      initial: { hour: 7, minute: 8, second: 0 },
    },
    // 出発時: 針が逆回転し魔法陣・時空線路が発光する（短時間で収束）
    depart: { durationMs: 1100, shortDurationMs: 500, reverseDeg: 540 },
  },
  // 時空の線路: 光の軌跡素材が右奥の線路と中央ポータルへ流れる
  track: {
    enabled: true, opacity: 0.75, size: 13, durationMs: 3600,
    paths: [
      { asset: 'trail_blue', from: [88, 60], to: [76, 50], rotate: -18 },
      { asset: 'trail_gold', from: [84, 63], to: [73, 53], rotate: -14 },
      { asset: 'trail_blue', from: [43, 45], to: [50, 41], rotate: -8 },
    ],
  },
  // 機関車・客車: 魔法装飾（ダイヤ）のゆっくりした発光
  locomotive: {
    enabled: true, opacity: 0.6, size: 6, durationMs: 3400,
    spots: [[64.5, 50], [34, 57.5]],
  },
  // 駅全体: Canvasの光粒子（控えめに漂う）
  particles: {
    enabled: true, opacity: 0.8, durationMs: [9000, 16000],
    count: { normal: 36, short: 14 },
    sizePx: [1, 2.6], driftPxPerSec: [4, 11],
  },
};

// 表示専用の決定的乱数（ゲーム乱数とは無関係。配置を毎回同じにする）
function fxRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const between = (rng, [a, b]) => a + rng() * (b - a);

function img(assetId, cls) {
  const e = document.createElement('img');
  e.src = stationFxFile(assetId);
  e.alt = '';
  e.className = cls;
  e.draggable = false;
  e.dataset.fxAsset = assetId;
  return e;
}
function place(e, x, y, sizePct) {
  e.style.left = `${x}%`;
  e.style.top = `${y}%`;
  if (sizePct) e.style.width = `${sizePct}%`;
}

// 大時計の盤面再描画レイヤー（背景は改変せず、元の針を覆う）。
// 文字盤全体をクリーム色グラデーションの楕円パッチで覆い、目盛り・
// ローマ数字・内側リングをSVGで再描画して雰囲気を保つ。針は独立グループ。
const CLOCK_NUMERALS = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII',
  'VIII', 'IX', 'X', 'XI'];
function buildClockDial(def) {
  const NS = 'http://www.w3.org/2000/svg';
  const { cx, cy, rx, ry } = def.dial;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1672 941');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.classList.add('stfx-clock-dial');
  svg.dataset.testid = 'station-clock';
  const mk = (tag, attrs, parent = svg) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    parent.append(e);
    return e;
  };
  const defs = mk('defs', {});
  const grad = mk('radialGradient', { id: 'stfx-dial-grad', cx: '42%', cy: '38%', r: '75%' }, defs);
  for (const [off, col] of [['0%', '#fff8dc'], ['55%', '#fbeec2'], ['100%', '#f3d894']])
    mk('stop', { offset: off, 'stop-color': col }, grad);
  // 盤面パッチ（元の針・数字を覆う）
  mk('ellipse', { cx, cy, rx, ry, class: 'stfx-dial-face', fill: 'url(#stfx-dial-grad)' });
  mk('ellipse', { cx, cy, rx: rx - 3, ry: ry - 3, class: 'stfx-dial-rim' });
  // 目盛り（60分刻み、時位置は長く太く）
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, hour = i % 5 === 0;
    const r1 = hour ? 0.855 : 0.895, r2 = 0.945;
    mk('line', {
      x1: cx + Math.sin(a) * rx * r1, y1: cy - Math.cos(a) * ry * r1,
      x2: cx + Math.sin(a) * rx * r2, y2: cy - Math.cos(a) * ry * r2,
      class: hour ? 'stfx-tick stfx-tick-hour' : 'stfx-tick',
    });
  }
  // ローマ数字（背景の意匠に合わせ IIII 表記）
  CLOCK_NUMERALS.forEach((label, i) => {
    const a = (i / 12) * Math.PI * 2;
    const t = mk('text', {
      x: cx + Math.sin(a) * rx * 0.76, y: cy - Math.cos(a) * ry * 0.76,
      class: 'stfx-numeral', 'text-anchor': 'middle', 'dominant-baseline': 'central',
    });
    t.textContent = label;
  });
  // 内側リングと四方位の小さな星飾り
  mk('ellipse', { cx, cy, rx: rx * 0.68, ry: ry * 0.68, class: 'stfx-dial-inner' });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const x = cx + Math.sin(a) * rx * 0.58, y = cy - Math.cos(a) * ry * 0.58;
    mk('path', {
      d: `M${x},${y - 7} L${x + 2},${y - 2} L${x + 7},${y} L${x + 2},${y + 2} ` +
         `L${x},${y + 7} L${x - 2},${y + 2} L${x - 7},${y} L${x - 2},${y - 2} Z`,
      class: 'stfx-dial-star',
    });
  }
  // 針（独立レイヤー、中心軸基準で回転。意匠は背景の装飾針に寄せる）
  const hand = (name, len, width, ornamentY, ornamentR) => {
    const g = mk('g', { class: `stfx-hand stfx-hand-${name}` });
    g.dataset.hand = name;
    mk('polygon', {
      points: `${cx},${cy + 16} ${cx - width},${cy} ${cx - width * 0.45},${cy - len * 0.72} ` +
        `${cx},${cy - len} ${cx + width * 0.45},${cy - len * 0.72} ${cx + width},${cy}`,
      class: 'stfx-hand-body',
    }, g);
    if (ornamentR) mk('circle', {
      cx, cy: cy - ornamentY, r: ornamentR, class: 'stfx-hand-ornament',
    }, g);
    return g;
  };
  const hands = {
    hour: hand('hour', 46, 7, 30, 8),
    minute: hand('minute', 70, 5.5, 50, 7),
  };
  const second = mk('g', { class: 'stfx-hand stfx-hand-second' });
  second.dataset.hand = 'second';
  mk('line', { x1: cx, y1: cy + 24, x2: cx, y2: cy - 80, class: 'stfx-second-line' }, second);
  mk('polygon', {
    points: `${cx},${cy - 86} ${cx - 4},${cy - 74} ${cx + 4},${cy - 74}`,
    class: 'stfx-second-tip',
  }, second);
  mk('circle', { cx, cy: cy + 20, r: 6, class: 'stfx-second-weight' }, second);
  hands.second = second;
  // 中心軸
  mk('circle', { cx, cy, r: 10, class: 'stfx-hub-outer' });
  mk('circle', { cx, cy, r: 4.5, class: 'stfx-hub-inner' });
  return { svg, hands };
}

// mode: 'normal' 全演出 / 'short' 低負荷（個数・頻度削減） / 'skip' 静止
// prefers-reduced-motion 時は mode によらず静止する。
export function createStationFx(mode = 'normal') {
  const reduced = typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const still = mode === 'skip' || reduced;
  const tier = mode === 'short' ? 'short' : 'normal';
  const rng = fxRng(20261221);
  const root = document.createElement('div');
  root.className = 'station-fx' + (still ? ' fx-still' : '') +
    (tier === 'short' && !still ? ' fx-low' : '');
  root.dataset.testid = 'station-fx';
  root.dataset.fxMode = still ? 'still' : tier;
  root.setAttribute('aria-hidden', 'true');
  const D = STATION_FX_DEFS;

  // 大時計の魔法陣（最背面）
  if (D.clock.enabled) {
    const ring = img('magic_circle', 'stfx-clock');
    place(ring, D.clock.center.x, D.clock.center.y, D.clock.size);
    ring.style.setProperty('--fx-opacity', D.clock.opacity);
    ring.style.animationDuration = `${D.clock.durationMs}ms`;
    root.append(ring);
  }
  // 大時計の盤面＋針（魔法陣の上、判定SVGの下）
  let clockHands = null, clockRaf = 0, clockStopped = false, clockRestart = null;
  let departTimer = 0;
  let departStart = -1, departExtraDeg = 0;
  const clockStart = performance.now();
  const setHandAngles = now => {
    if (!clockHands) return;
    const H = D.clock.hands;
    const elapsed = still ? 0 : Math.max(0, now - clockStart);
    let extra = departExtraDeg;
    if (departStart >= 0) {
      const dur = tier === 'short' ? D.clock.depart.shortDurationMs
        : D.clock.depart.durationMs;
      const p = Math.min(1, (now - departStart) / dur);
      const ease = p < 0.5 ? 2 * p * p : 1 - ((-2 * p + 2) ** 2) / 2;
      extra = departExtraDeg - D.clock.depart.reverseDeg * ease;
      if (p >= 1) { departExtraDeg = extra; departStart = -1; }
    }
    // Phase 05.1 反時計回り（経過項を負に。出発時の逆回転加速 extra と同方向）
    const secondDeg = H.initial.second * 6 -
      (elapsed / H.secondPeriodMs) * 360 + extra;
    const minuteDeg = (H.initial.minute + H.initial.second / 60) * 6 -
      (elapsed / (H.secondPeriodMs * H.minuteRatio)) * 360 +
      extra / H.minuteRatio;
    const hourDeg = ((H.initial.hour % 12) + H.initial.minute / 60) * 30 -
      (elapsed / (H.secondPeriodMs * H.minuteRatio * H.hourRatio)) * 360 +
      extra / (H.minuteRatio * H.hourRatio);
    const { cx, cy } = D.clock.dial;
    clockHands.second.setAttribute('transform', `rotate(${secondDeg} ${cx} ${cy})`);
    clockHands.minute.setAttribute('transform', `rotate(${minuteDeg} ${cx} ${cy})`);
    clockHands.hour.setAttribute('transform', `rotate(${hourDeg} ${cx} ${cy})`);
    root.dataset.clockSecondDeg = secondDeg.toFixed(2);
    root.dataset.clockMinuteDeg = minuteDeg.toFixed(2);
    root.dataset.clockHourDeg = hourDeg.toFixed(2);
    root.dataset.clockDirection = 'counterclockwise';
  };
  if (D.clock.enabled) {
    const dial = buildClockDial(D.clock);
    clockHands = dial.hands;
    root.append(dial.svg);
    setHandAngles(clockStart);
    if (!still) {
      let lastTick = 0;
      const clockLoop = now => {
        clockRaf = 0;
        if (clockStopped || document.hidden) return;
        // 低負荷（short）では更新間隔を落とす
        if (tier !== 'short' || now - lastTick >= 120 || departStart >= 0) {
          lastTick = now;
          setHandAngles(now);
        }
        clockRaf = requestAnimationFrame(clockLoop);
      };
      clockRaf = requestAnimationFrame(clockLoop);
      clockRestart = () => {
        if (!clockStopped && !clockRaf && !document.hidden)
          clockRaf = requestAnimationFrame(clockLoop);
      };
    }
  }
  // 星空
  if (D.stars.enabled) {
    const n = Math.min(D.stars.count[tier], D.stars.spots.length);
    for (let i = 0; i < n; i++) {
      const [x, y] = D.stars.spots[i];
      const star = img(i % 2 ? 'star_blue' : 'star_gold', 'stfx-star');
      place(star, x + (rng() - 0.5) * 2, y + (rng() - 0.5) * 2,
        D.stars.size * between(rng, [0.6, 1.25]));
      star.style.setProperty('--fx-opacity', D.stars.opacity);
      star.style.animationDuration = `${between(rng, D.stars.durationMs)}ms`;
      star.style.animationDelay = `${-rng() * 4000}ms`;
      root.append(star);
    }
    // CSSの小さな点星（素材星の間を埋める）
    const dots = tier === 'short' ? 8 : 18;
    for (let i = 0; i < dots; i++) {
      const dot = document.createElement('span');
      dot.className = 'stfx-dot';
      dot.style.left = `${4 + rng() * 92}%`;
      dot.style.top = `${2 + rng() * 22}%`;
      dot.style.animationDuration = `${between(rng, D.stars.durationMs)}ms`;
      dot.style.animationDelay = `${-rng() * 4000}ms`;
      root.append(dot);
    }
  }
  // 時空の線路の光
  if (D.track.enabled) {
    D.track.paths.forEach((p, i) => {
      const trail = img(p.asset, 'stfx-trail');
      place(trail, p.from[0], p.from[1], D.track.size);
      trail.style.setProperty('--fx-opacity', D.track.opacity);
      trail.style.setProperty('--fx-dx', `${p.to[0] - p.from[0]}cqw`);
      trail.style.setProperty('--fx-dy', `${p.to[1] - p.from[1]}cqh`);
      trail.style.setProperty('--fx-rot', `${p.rotate}deg`);
      trail.style.animationDuration = `${D.track.durationMs}ms`;
      trail.style.animationDelay = `${-i * (D.track.durationMs / D.track.paths.length)}ms`;
      root.append(trail);
    });
  }
  // ランタンの明滅
  if (D.lanterns.enabled) {
    for (const [x, y] of D.lanterns.spots) {
      const glow = img('glow_warm', 'stfx-lantern');
      place(glow, x, y, D.lanterns.size);
      glow.style.setProperty('--fx-opacity', D.lanterns.opacity);
      glow.style.animationDuration = `${between(rng, D.lanterns.durationMs)}ms`;
      glow.style.animationDelay = `${-rng() * 3000}ms`;
      root.append(glow);
    }
  }
  // 機関車・客車の魔法装飾の発光
  if (D.locomotive.enabled) {
    for (const [x, y] of D.locomotive.spots) {
      const glow = img('glow_warm', 'stfx-loco');
      place(glow, x, y, D.locomotive.size);
      glow.style.setProperty('--fx-opacity', D.locomotive.opacity);
      glow.style.animationDuration = `${D.locomotive.durationMs}ms`;
      glow.style.animationDelay = `${-rng() * 2000}ms`;
      root.append(glow);
      const spark = img('star_blue', 'stfx-loco-star');
      place(spark, x, y, D.locomotive.size * 0.55);
      spark.style.setProperty('--fx-opacity', 0.85);
      spark.style.animationDuration = `${D.locomotive.durationMs}ms`;
      root.append(spark);
    }
  }
  // 蒸気（煙突から上昇・拡大・消滅）
  if (D.steam.enabled) {
    const n = D.steam.count[tier];
    for (let i = 0; i < n; i++) {
      const puff = img(D.steam.assets[i % D.steam.assets.length], 'stfx-steam');
      place(puff, D.steam.origin.x, D.steam.origin.y, D.steam.size);
      puff.style.setProperty('--fx-opacity', D.steam.opacity);
      puff.style.setProperty('--fx-drift', `${D.steam.driftX}cqw`);
      puff.style.setProperty('--fx-rise', `${-D.steam.riseY}cqh`);
      puff.style.animationDuration = `${D.steam.durationMs}ms`;
      puff.style.animationDelay = `${-(i * D.steam.durationMs) / n}ms`;
      root.append(puff);
    }
  }
  // 光粒子（Canvas）
  let raf = 0, stopped = false, resizeObs = null;
  const onVisibility = () => {
    if (!document.hidden && !still && !stopped && !raf) loop();
    if (!document.hidden) clockRestart?.();
  };
  let loop = () => {};
  if (D.particles.enabled) {
    const canvas = document.createElement('canvas');
    canvas.className = 'stfx-particles';
    canvas.dataset.testid = 'station-fx-particles';
    root.append(canvas);
    const ctx = canvas.getContext('2d');
    const count = D.particles.count[tier];
    const parts = Array.from({ length: count }, () => ({
      x: rng(), y: rng(),
      r: between(rng, D.particles.sizePx),
      speed: between(rng, D.particles.driftPxPerSec),
      sway: between(rng, [0.4, 1.4]), phase: rng() * Math.PI * 2,
      gold: rng() < 0.6,
    }));
    const resize = () => {
      const w = root.clientWidth || 1, h = root.clientHeight || 1;
      const dpr = Math.min(window.devicePixelRatio || 1, tier === 'short' ? 1 : 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };
    const draw = t => {
      const w = canvas.width, h = canvas.height;
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      for (const p of parts) {
        const rise = ((t / 1000) * p.speed) % (h + 20);
        const y = h + 10 - ((p.y * (h + 20) + rise) % (h + 20));
        const x = p.x * w + Math.sin(t / 1600 * p.sway + p.phase) * 14;
        const fade = Math.min(1, y / (h * 0.25), (h - y) / (h * 0.15) + 0.2);
        ctx.globalAlpha = D.particles.opacity * Math.max(0, Math.min(1, fade)) * 0.75;
        ctx.fillStyle = p.gold ? '#ffe9b0' : '#bfe4ff';
        ctx.shadowColor = p.gold ? 'rgba(255,220,140,.9)' : 'rgba(160,210,255,.9)';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(x, y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    loop = t => {
      raf = 0;
      if (stopped || still || document.hidden) return;
      if (!canvas.width) resize();
      draw(t || performance.now());
      raf = requestAnimationFrame(loop);
    };
    // DOM接続後にサイズを取り、静止時は1回だけ描く
    queueMicrotask(() => {
      if (stopped) return;
      resize();
      if (still) draw(12000);
      else loop();
    });
    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(() => { resize(); if (still) draw(12000); });
      resizeObs.observe(root);
    }
    document.addEventListener('visibilitychange', onVisibility);
  }

  return {
    el: root,
    // 列車出発時: 針の逆回転＋魔法陣・時空線路の発光。
    // 戻り値は演出時間(ms)。省略/静止時は0で即時遷移できる。
    departFx() {
      if (still || clockStopped || !D.clock.enabled) return 0;
      const dur = tier === 'short' ? D.clock.depart.shortDurationMs
        : D.clock.depart.durationMs;
      departStart = performance.now();
      root.classList.add('fx-departing');
      root.dataset.departing = '1';
      clearTimeout(departTimer);
      departTimer = setTimeout(() => {
        root.classList.remove('fx-departing');
        delete root.dataset.departing;
      }, dur);
      clockRestart?.();
      return dur;
    },
    stop() {
      stopped = true;
      clockStopped = true;
      if (clockRaf) cancelAnimationFrame(clockRaf);
      clockRaf = 0;
      clearTimeout(departTimer);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      resizeObs?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      root.remove();
    },
    get running() { return !stopped && !still && raf !== 0; },
  };
}
