// Phase 47 ガチャ演出「幻想の絵本」開帳（回帰・異常系）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  GachaBookPerformance, gachaHighestRarity, chooseGachaPerformance,
  gachaVideoCandidates, gachaDefaultQuality, loadGachaQuality,
  saveGachaQuality, GACHA_BOOK_QUALITY_KEY, GACHA_BOOK_VIDEO_FILES,
  GACHA_BOOK_WAITING_IMAGE, getActiveGachaSession,
} from '../src/ui/gacha-book.js';
import { GACHA_BOOK_ASSETS } from '../src/data/assets.js';
import { createAudioManager } from '../src/session/audio.js';

const root = new URL('..', import.meta.url).pathname;

// ---- フェイクDOM / タイマー ----
class FakeEl {
  constructor(tag, doc) {
    this.tagName = tag; this.ownerDocument = doc;
    this.children = []; this.dataset = {}; this.style = {};
    this.className = ''; this.textContent = ''; this.disabled = false;
    this.listeners = new Map(); this.parent = null; this.removed = false;
    this.classList = { add: c => { this.className += ' ' + c; } };
    if (tag === 'video') {
      this.currentTime = 0; this.paused = true; this.playMode = 'resolve';
      this.srcValue = '';
    }
    if (tag === 'canvas') { this.clientWidth = 1280; this.clientHeight = 720; }
  }
  setAttribute(k, v) { (this.attrs ??= {})[k] = v; }
  append(...kids) {
    for (const k of kids) { k.parent = this; this.children.push(k); }
  }
  remove() {
    this.removed = true;
    if (this.parent)
      this.parent.children = this.parent.children.filter(c => c !== this);
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  dispatch(type, ev = {}) {
    for (const fn of [...(this.listeners.get(type) || [])]) fn(ev);
  }
  listenerCount() {
    return [...this.listeners.values()].reduce((n, s) => n + s.size, 0);
  }
  getContext() {
    return { clearRect() {}, beginPath() {}, arc() {}, fill() {},
      set globalAlpha(v) {}, set fillStyle(v) {} };
  }
  // video用
  set src(v) { this.srcValue = v; }
  get src() { return this.srcValue; }
  removeAttribute(name) { if (name === 'src') this.srcValue = ''; }
  load() { this.loadCount = (this.loadCount || 0) + 1; }
  pause() { this.paused = true; }
  play() {
    if (this.playMode === 'reject')
      return Promise.reject(new Error('NotAllowedError'));
    if (this.playMode === 'throw') throw new Error('play throw');
    this.paused = false;
    return Promise.resolve();
  }
  find(testid) {
    if (this.dataset.testid === testid) return this;
    for (const c of this.children) { const hit = c.find?.(testid); if (hit) return hit; }
    return null;
  }
}
function fakeDoc() {
  const doc = new FakeEl('#document', null);
  doc.createElement = tag => new FakeEl(tag, doc);
  doc.body = new FakeEl('body', doc);
  doc.body.ownerDocument = doc;
  return doc;
}
function fakeClock() {
  let now = 0, seq = 0;
  const timers = new Map();
  return {
    now: () => now,
    setTimeout: (fn, ms) => { const id = ++seq; timers.set(id, { fn, at: now + ms }); return id; },
    clearTimeout: id => timers.delete(id),
    advance(ms) {
      const target = now + ms;
      for (;;) {
        const due = [...timers.entries()]
          .filter(([, t]) => t.at <= target)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]); now = due[1].at; due[1].fn();
      }
      now = target;
    },
    pending: () => timers.size,
  };
}
function makeSession(opts = {}) {
  const doc = fakeDoc();
  const clock = fakeClock();
  const events = { cards: 0, finish: [], se: [], stopSe: 0, states: [] };
  const session = new GachaBookPerformance({
    quality: '1440p',
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    now: clock.now,
    requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
    playSe: id => events.se.push(id),
    stopSe: () => { events.stopSe++; },
    onCards: () => { events.cards++; },
    onFinish: r => events.finish.push(r),
    onState: s => events.states.push(s),
    ...opts,
  });
  return { doc, clock, events, session };
}
const tick = () => new Promise(r => setImmediate(r));

// ---- 純粋関数 ----
test('最高レアリティ・昇格はUR抽選時のみ・10連複数URでも1演出', () => {
  assert.equal(gachaHighestRarity([{ rarity: 'N' }, { rarity: 'SR' }]), 'SR');
  assert.equal(gachaHighestRarity([]), 'N');
  assert.equal(chooseGachaPerformance([{ rarity: 'SR' }],
    { promotion: true }).kind, 'SR');
  assert.equal(chooseGachaPerformance([{ rarity: 'UR' }],
    { promotion: true }).kind, 'PROMOTION');
  assert.equal(chooseGachaPerformance([{ rarity: 'UR' }], {}).kind, 'UR');
  const ten = Array.from({ length: 10 },
    (_, i) => ({ rarity: i < 2 ? 'UR' : 'N' }));
  assert.equal(chooseGachaPerformance(ten, {}).highest, 'UR');
  // 検証モードのレアリティ指定
  assert.equal(chooseGachaPerformance([{ rarity: 'N' }],
    { kindOverride: 'PROMOTION' }).kind, 'PROMOTION');
});
test('画質候補の代替順 1440p→1080p→720p、offは動画なし', () => {
  assert.deepEqual(gachaVideoCandidates('UR', '1440p'),
    ['assets/gacha-book/videos/04_book_ur_1440p.webm',
     'assets/gacha-book/videos/04_book_ur_1080p.webm',
     'assets/gacha-book/videos/04_book_ur.webm']);
  assert.deepEqual(gachaVideoCandidates('N', '1080p'),
    ['assets/gacha-book/videos/01_book_n_1080p.webm',
     'assets/gacha-book/videos/01_book_n.webm']);
  assert.deepEqual(gachaVideoCandidates('SR', '720p'),
    ['assets/gacha-book/videos/03_book_sr.webm']);
  assert.deepEqual(gachaVideoCandidates('SR', 'off'), []);
  for (const kind of ['N', 'R', 'SR', 'UR', 'PROMOTION'])
    for (const q of ['1440p', '1080p', '720p'])
      for (const f of gachaVideoCandidates(kind, q))
        assert.ok(GACHA_BOOK_VIDEO_FILES.includes(f), f);
});
test('画質初期値 PC=1440p スマホ=1080p、保存はストレージ分離に従う', () => {
  assert.equal(gachaDefaultQuality(
    { coarsePointer: false, innerWidth: 1920, innerHeight: 1080 }), '1440p');
  assert.equal(gachaDefaultQuality(
    { coarsePointer: true, innerWidth: 844, innerHeight: 390 }), '1080p');
  assert.equal(gachaDefaultQuality(
    { coarsePointer: false, innerWidth: 390, innerHeight: 844 }), '1080p');
  const mk = prefix => {
    const m = new Map();
    return { getItem: k => m.get(prefix + k) ?? null,
      setItem: (k, v) => m.set(prefix + k, v), map: m };
  };
  const normal = mk(''), dev = mk('storybook-dev11:');
  saveGachaQuality('720p', normal);
  assert.equal(loadGachaQuality(normal), '720p');
  assert.notEqual(loadGachaQuality(dev,
    { coarsePointer: false, innerWidth: 1920, innerHeight: 1080 }), '720p');
  assert.ok(normal.map.has(GACHA_BOOK_QUALITY_KEY));
  assert.throws(() => saveGachaQuality('4k', normal));
});

// ---- 演出状態管理 ----
test('待機中はレアリティを漏らさず動画も読み込まない、開帳→終了で結果へ1回', () => {
  const { doc, events, session } = makeSession();
  const results = Object.freeze([Object.freeze({ rarity: 'UR' })]);
  session.start(doc.body, results);
  const rootEl = session.root;
  assert.equal(session.state, 'waiting');
  assert.ok(!/UR|SR|rarity/.test(rootEl.className), rootEl.className);
  assert.deepEqual(Object.keys(rootEl.dataset).sort(),
    ['performance', 'sessionId', 'state', 'testid']);
  assert.equal(session.video.src, '');
  assert.equal(session.video.preload, 'none');
  assert.equal(session.waitingImg.src, GACHA_BOOK_WAITING_IMAGE);
  session.open();
  assert.equal(session.state, 'loading');
  assert.match(session.video.src, /04_book_ur_1440p\.webm$/);
  assert.equal(session.waitingImg.style.opacity, '1'); // 黒画面なし
  session.video.dispatch('canplay');
  assert.equal(session.waitingImg.style.opacity, '1'); // 再生開始まで待機画像
  session.video.dispatch('playing');
  assert.equal(session.state, 'playing');
  assert.equal(session.waitingImg.style.opacity, '0');
  assert.equal(session.video.style.opacity, '1');
  assert.deepEqual(events.se, ['se_book_open', 'se_get_ur']);
  session.video.dispatch('ended');
  assert.equal(events.cards, 1);
  assert.equal(session.state, 'finished');
  assert.ok(rootEl.removed);
  assert.equal(session.video.src, '');
  assert.equal(getActiveGachaSession(), null);
  // 終了後の旧イベント・スキップで二重遷移しない
  session.video.dispatch('ended');
  session.skip();
  assert.equal(events.cards, 1);
});
test('読み込み失敗は画質代替→Canvas→結果、失敗理由を区別して記録', () => {
  const { doc, clock, events, session } = makeSession();
  session.start(doc.body, [{ rarity: 'SR' }]);
  session.open();
  assert.match(session.video.src, /_1440p\.webm$/);
  session.video.dispatch('error');
  assert.match(session.video.src, /_1080p\.webm$/);
  assert.equal(session.waitingImg.style.opacity, '1');
  session.video.dispatch('error');
  assert.match(session.video.src, /03_book_sr\.webm$/);
  session.video.dispatch('error');
  assert.equal(session.state, 'canvas');
  assert.deepEqual(session.failures.map(f => f.reason),
    ['load-error', 'load-error', 'load-error']);
  clock.advance(1600);
  assert.equal(events.cards, 1);
  assert.deepEqual(events.finish, ['canvas']);
});
test('再生拒否（play() reject）は読み込み失敗と区別して次画質へ', async () => {
  const { doc, events, session } = makeSession();
  session.start(doc.body, [{ rarity: 'R' }]);
  session.open();
  session.video.playMode = 'reject';
  session.video.dispatch('canplay');
  await tick();
  assert.match(session.video.src, /02_book_r_1080p\.webm$/);
  assert.equal(session.failures[0].reason, 'play-rejected');
  assert.equal(session.failures[0].phase, 'starting');
  session.video.playMode = 'resolve';
  session.video.dispatch('canplay');
  session.video.dispatch('playing');
  session.video.dispatch('ended');
  assert.equal(events.cards, 1);
});
test('再生途中エラーは次画質へ代替しSEは試行ごとに1回', () => {
  const { doc, events, session } = makeSession();
  session.start(doc.body, [{ rarity: 'UR' }]);
  session.open();
  session.video.dispatch('canplay');
  session.video.dispatch('playing');
  session.video.dispatch('error');
  assert.equal(session.failures[0].reason, 'playback-error');
  assert.match(session.video.src, /_1080p\.webm$/);
  assert.equal(session.waitingImg.style.opacity, '1');
  session.video.dispatch('canplay');
  session.video.dispatch('playing');
  assert.deepEqual(events.se,
    ['se_book_open', 'se_get_ur', 'se_get_ur']);
  session.video.dispatch('ended');
  assert.equal(events.cards, 1);
});
test('再生途中の停止（進行なし）と読み込み停滞にタイムアウト', () => {
  const a = makeSession({ stallTimeoutMs: 2000 });
  a.session.start(a.doc.body, [{ rarity: 'N' }]);
  a.session.open();
  a.session.video.dispatch('canplay');
  a.session.video.dispatch('playing');
  a.clock.advance(2500);
  assert.equal(a.session.failures[0].reason, 'playback-stalled');
  assert.match(a.session.video.src, /_1080p\.webm$/);
  a.session.finish('leave');

  const b = makeSession({ loadTimeoutMs: 3000 });
  b.session.start(b.doc.body, [{ rarity: 'N' }]);
  b.session.open();
  b.clock.advance(3000);
  assert.equal(b.session.failures[0].reason, 'load-timeout');
  assert.match(b.session.video.src, /_1080p\.webm$/);
  b.session.finish('leave');
  assert.equal(b.events.cards, 0);
});
test('進行している動画は停止タイムアウトで切られない', () => {
  const { doc, clock, events, session } =
    makeSession({ stallTimeoutMs: 2000 });
  session.start(doc.body, [{ rarity: 'N' }]);
  session.open();
  session.video.dispatch('canplay');
  session.video.dispatch('playing');
  for (let i = 1; i <= 6; i++) {
    clock.advance(1000);
    session.video.currentTime = i;
    session.video.dispatch('timeupdate');
  }
  assert.equal(session.state, 'playing');
  assert.equal(session.failures.length, 0);
  session.video.dispatch('ended');
  assert.equal(events.cards, 1);
});
test('スキップは開始前・再生中とも結果へ1回、後始末完了', () => {
  const a = makeSession();
  a.session.start(a.doc.body, [{ rarity: 'SR' }]);
  a.session.skip();
  assert.equal(a.events.cards, 1);
  assert.equal(a.session.video.src, '');
  assert.ok(a.session.root.removed);

  const b = makeSession();
  b.session.start(b.doc.body, [{ rarity: 'SR' }]);
  b.session.open();
  b.session.video.dispatch('canplay');
  b.session.video.dispatch('playing');
  b.session.root.find('summon-fx-skip').dispatch('click');
  assert.equal(b.events.cards, 1);
  assert.equal(b.session.video.paused, true);
  assert.equal(b.session.video.src, '');
  assert.equal(b.session.video.listenerCount(), 0);
  assert.equal(b.clock.pending(), 0);
  assert.ok(b.events.stopSe >= 1);
});
test('画面離脱 finish は結果へ遷移せず全て終了する', () => {
  const { doc, clock, events, session } = makeSession();
  session.start(doc.body, [{ rarity: 'UR' }]);
  session.open();
  session.video.dispatch('canplay');
  session.video.dispatch('playing');
  assert.equal(session.finish('leave'), true);
  assert.equal(events.cards, 0);
  assert.deepEqual(events.finish, ['leave']);
  assert.equal(session.video.listenerCount(), 0);
  assert.equal(clock.pending(), 0);
  assert.ok(session.root.removed);
  assert.equal(session.finish('leave'), false);
});
test('連続召喚: 旧セッションのイベント・タイマーが次演出に干渉しない', () => {
  const a = makeSession();
  a.session.start(a.doc.body, [{ rarity: 'UR' }]);
  a.session.open();
  const oldVideo = a.session.video;
  const b = makeSession();
  b.session.start(b.doc.body, [{ rarity: 'N' }]);
  // 旧セッションは差し替え終了（結果遷移なし）
  assert.equal(a.events.cards, 0);
  assert.deepEqual(a.events.finish, ['superseded']);
  oldVideo.dispatch('ended');
  a.clock.advance(10000);
  assert.equal(a.events.cards, 0);
  assert.equal(b.session.state, 'waiting');
  b.session.open();
  b.session.video.dispatch('canplay');
  b.session.video.dispatch('playing');
  b.session.video.dispatch('ended');
  assert.equal(b.events.cards, 1);
});
test('演出完全省略は動画を読み込まず即結果へ', () => {
  const { doc, events, session } = makeSession({ quality: 'off' });
  session.start(doc.body, [{ rarity: 'UR' }]);
  assert.equal(events.cards, 1);
  assert.equal(session.video.src, '');
  assert.deepEqual(events.finish, ['off']);
});

// ---- 素材・統合 ----
test('素材15動画＋待機画像が存在しマニフェストのSHA-256と一致', () => {
  assert.equal(GACHA_BOOK_VIDEO_FILES.length, 15);
  const manifest = JSON.parse(
    readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const listed = new Map(manifest.gachaBookPhase47.assets
    .map(a => [a.file, a.sha256]));
  assert.equal(listed.size, 16);
  for (const file of [...GACHA_BOOK_VIDEO_FILES, GACHA_BOOK_WAITING_IMAGE]) {
    assert.ok(existsSync(root + file), file);
    const sha = createHash('sha256')
      .update(readFileSync(root + file)).digest('hex');
    assert.equal(listed.get(file), sha, file);
    const entry = Object.values(GACHA_BOOK_ASSETS)
      .find(a => a.file === file);
    assert.ok(entry, file);
    assert.equal(entry.sha256, sha, file);
    assert.equal(entry.status, 'approved');
  }
});
test('本体統合: 保存確定後にのみ演出開始、画質UI、Phase 47表示', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  const exec = app.slice(app.indexOf('function executeSummon'),
    app.indexOf('function ticketSummonPanel'));
  assert.ok(exec.indexOf('commitSave') < exec.indexOf('startSummonFx'),
    'commitSave成功後に演出開始');
  assert.ok(exec.includes('if (!committed.ok) throw committed.error;'),
    '保存失敗時は演出開始しない');
  for (const needle of ['gacha-quality-settings', 'gacha-quality-',
    'GACHA_PROMOTION_RATE', 'loadGachaQuality(storage)',
    'saveGachaQuality(q, storage)', "session.finish('leave')",
    'ticket-result-cell'])
    assert.ok(app.includes(needle), needle);
  // 待機オーバーレイ側で最高レアリティを表示しない
  const overlay = app.slice(app.indexOf('function ticketSummonFxOverlay'),
    app.indexOf('function ticketSummonResultOverlay'));
  assert.ok(!overlay.includes('highestRarity'), overlay);
  // 検証用プレビューはDEV_ONLY内のみ
  const devStart = app.lastIndexOf('/*__DEV_ONLY_START__*/');
  assert.ok(app.indexOf('previewGachaBook') > devStart);
  const indexHtml = readFileSync(root + 'index.html', 'utf8');
  const devHtml = readFileSync(root + 'dev.html', 'utf8');
  assert.ok(!indexHtml.includes('previewGachaBook'));
  assert.ok(!indexHtml.includes('dev47-gacha'));
  assert.ok(devHtml.includes('previewGachaBook'));
  assert.ok(devHtml.includes('dev47-gacha-preview'));
  // 配布ビルドが動画を取り込む
  const dist = readFileSync(root + 'scripts/build-dist.mjs', 'utf8');
  assert.ok(dist.includes('webm'));
});
test('audioManager.stopSe で再生中SEを確実に停止できる', () => {
  const made = [];
  class FakeAudio {
    constructor(file) { this.file = file; this.paused = false; made.push(this); }
    addEventListener() {}
    play() { return Promise.resolve(); }
    pause() { this.paused = true; }
    removeAttribute() { this.src = ''; }
    load() {}
  }
  const m = createAudioManager({
    storage: null, AudioCtor: FakeAudio, now: () => 100000 });
  m.unlock();
  assert.equal(m.playSe('se_get_ur'), true);
  assert.equal(m.state().seActive, 1);
  assert.equal(m.stopSe(), 1);
  assert.equal(m.state().seActive, 0);
  assert.equal(made[0].paused, true);
});

test('既定RAFは未束縛呼び出しにならない（実ブラウザIllegal invocation回帰）', () => {
  const prev = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = function () {
    if (this && this !== globalThis)
      throw new Error('Illegal invocation');
    return 1;
  };
  try {
    const doc = fakeDoc();
    const clock = fakeClock();
    const session = new GachaBookPerformance({
      quality: '720p', setTimeout: clock.setTimeout,
      clearTimeout: clock.clearTimeout, now: clock.now,
      cancelAnimationFrame: () => {},
    });
    session.start(doc.body, [{ rarity: 'N' }]);
    assert.equal(session.state, 'waiting');
    assert.equal(session.root.dataset.state, 'waiting');
    session.finish('leave');
  } finally {
    if (prev === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = prev;
  }
});
