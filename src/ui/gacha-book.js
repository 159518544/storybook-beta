// Phase 47 ガチャ演出「幻想の絵本」開帳モジュール。
// 抽選・チケット消費・カード付与・保存は呼び出し側で確定済みであることが前提。
// 本モジュールは表示専用で、抽選結果を変更しない。
// 同梱モジュール（gacha-impl-module）の不具合を修正した版:
//  - 試行IDで旧動画のイベント／タイマーを無効化する
//  - 読み込み失敗・再生拒否・再生途中エラーを区別して次画質へ代替する
//  - 再生途中の停止（進行なし）にもタイムアウトを設ける
//  - スキップ・離脱・終了時に動画・イベント・タイマー・SE・Canvasを確実に終了
//  - 結果画面（onCards）への遷移は1回だけ
//  - 待機中は最高レアリティを漏らさない共通表示（rarityクラス・データなし）
//  - UR動画は画質で尺が異なるため再生終了（ended）を基準に遷移する

export const GACHA_BOOK_RARITIES = ['N', 'R', 'SR', 'UR'];
export const GACHA_BOOK_KINDS = ['N', 'R', 'SR', 'UR', 'PROMOTION'];
export const GACHA_BOOK_QUALITIES = ['1440p', '1080p', '720p', 'off'];
export const GACHA_BOOK_QUALITY_LABELS = Object.freeze({
  '1440p': '高画質（1440p）', '1080p': '標準画質（1080p）',
  '720p': '軽量画質（720p）', off: '演出完全省略',
});
export const GACHA_BOOK_QUALITY_KEY = 'storybook-gacha-book-quality-v1';
// 昇格演出の発生率（仮値・演出専用）。URが実際に抽選された場合のみ判定し、
// 結果には影響しない。正式値は判断待ち（報告書参照）。
export const GACHA_PROMOTION_RATE = 0.3;
export const GACHA_BOOK_WAITING_IMAGE =
  'assets/gacha-book/images/book_closed.jpg';
const VIDEO_BASE = {
  N: '01_book_n', R: '02_book_r', SR: '03_book_sr',
  UR: '04_book_ur', PROMOTION: '05_book_promotion',
};
// 素材マニフェスト（src/data/assets.js の GACHA_BOOK_ASSETS）と対応する
// 実ファイル一覧。配布ビルドの参照収集が全動画を取り込むための明示参照でもある。
export const GACHA_BOOK_VIDEO_FILES = Object.freeze([
  'assets/gacha-book/videos/01_book_n.webm',
  'assets/gacha-book/videos/01_book_n_1080p.webm',
  'assets/gacha-book/videos/01_book_n_1440p.webm',
  'assets/gacha-book/videos/02_book_r.webm',
  'assets/gacha-book/videos/02_book_r_1080p.webm',
  'assets/gacha-book/videos/02_book_r_1440p.webm',
  'assets/gacha-book/videos/03_book_sr.webm',
  'assets/gacha-book/videos/03_book_sr_1080p.webm',
  'assets/gacha-book/videos/03_book_sr_1440p.webm',
  'assets/gacha-book/videos/04_book_ur.webm',
  'assets/gacha-book/videos/04_book_ur_1080p.webm',
  'assets/gacha-book/videos/04_book_ur_1440p.webm',
  'assets/gacha-book/videos/05_book_promotion.webm',
  'assets/gacha-book/videos/05_book_promotion_1080p.webm',
  'assets/gacha-book/videos/05_book_promotion_1440p.webm',
]);

export function gachaHighestRarity(results) {
  return (results || []).reduce((best, r) =>
    GACHA_BOOK_RARITIES.indexOf(r?.rarity) >
      GACHA_BOOK_RARITIES.indexOf(best) ? r.rarity : best, 'N');
}
// 昇格はUR抽選済みの場合のみ。kindOverride は検証モードのレアリティ指定用で、
// 通常経路では使わない（指定しても抽選結果・所持は変わらない）。
export function chooseGachaPerformance(results, opts = {}) {
  const highest = gachaHighestRarity(results);
  const hasUR = (results || []).some(r => r?.rarity === 'UR');
  if (opts.kindOverride && GACHA_BOOK_KINDS.includes(opts.kindOverride))
    return { highest, hasUR, promotion: opts.kindOverride === 'PROMOTION',
      kind: opts.kindOverride, overridden: true };
  const promotion = hasUR && opts.promotion === true;
  return { highest, hasUR, promotion,
    kind: promotion ? 'PROMOTION' : highest, overridden: false };
}
// 失敗時の代替順: 1440p→1080p→720p→（呼び出し側でCanvas）
export function gachaVideoCandidates(kind, quality,
    basePath = 'assets/gacha-book/videos/') {
  const base = String(basePath).replace(/\/?$/, '/');
  const name = VIDEO_BASE[kind];
  if (!name || quality === 'off') return [];
  const list = [];
  if (quality === '1440p') list.push(base + name + '_1440p.webm');
  if (quality === '1440p' || quality === '1080p')
    list.push(base + name + '_1080p.webm');
  list.push(base + name + '.webm'); // 720p原本
  return [...new Set(list)];
}
export function gachaDefaultQuality(env = {}) {
  const coarse = env.coarsePointer ??
    (typeof matchMedia !== 'undefined' &&
      matchMedia('(pointer: coarse)').matches);
  const w = env.innerWidth ??
    (typeof innerWidth !== 'undefined' ? innerWidth : 1920);
  const h = env.innerHeight ??
    (typeof innerHeight !== 'undefined' ? innerHeight : 1080);
  const narrow = Math.min(w, h) <= 820;
  return (coarse || narrow) ? '1080p' : '1440p';
}
// storage は公開版／検証版で分離済みのラッパを渡す（検証版は
// 検証専用プレフィックス付き）。キー自体は共通。
export function loadGachaQuality(storage, env) {
  try {
    const v = storage?.getItem?.(GACHA_BOOK_QUALITY_KEY);
    return GACHA_BOOK_QUALITIES.includes(v) ? v : gachaDefaultQuality(env);
  } catch { return gachaDefaultQuality(env); }
}
export function saveGachaQuality(quality, storage) {
  if (!GACHA_BOOK_QUALITIES.includes(quality))
    throw new Error('unknown gacha quality: ' + quality);
  try { storage?.setItem?.(GACHA_BOOK_QUALITY_KEY, quality); }
  catch { /* 保存不可でも演出は継続（既存の設定保存方針） */ }
  return quality;
}

let sessionSeq = 0;
let activeSession = null;
export const getActiveGachaSession = () => activeSession;

export class GachaBookPerformance {
  // opts: {quality, storage, promotion, kindOverride, waitingImage,
  //   videoBasePath, playSe(id), stopSe(), onCards(results, perf, id),
  //   onFinish(reason, id), onState(state, id), loadTimeoutMs,
  //   stallTimeoutMs, canvasFallbackMs, setTimeout, clearTimeout,
  //   requestAnimationFrame, cancelAnimationFrame, now}
  constructor(opts = {}) {
    this.opts = opts;
    this.id = 'gacha-book-' + (++sessionSeq);
    this.state = 'idle'; // idle|waiting|loading|playing|canvas|cards|finished
    this.quality = GACHA_BOOK_QUALITIES.includes(opts.quality)
      ? opts.quality : loadGachaQuality(opts.storage);
    this.timers = new Set();
    this.listeners = []; // [target, type, fn, options]
    this.attempt = null; // {id,index,phase,settled,lastTime,lastProgressAt}
    this.attemptSeq = 0;
    this.canvasAnim = null;
    this.finished = false;
    this.cardsShown = false;
    this.sePlayed = false;
    this.failures = []; // [{src, reason}] 検証・報告用
    // ブラウザのタイマー／RAFは未束縛呼び出しでIllegal invocationになるため
    // 必ずアロー関数でラップする
    this._setTimeout = opts.setTimeout ?? ((fn, ms) => setTimeout(fn, ms));
    this._clearTimeout = opts.clearTimeout ?? (id => clearTimeout(id));
    this._raf = opts.requestAnimationFrame ??
      (typeof requestAnimationFrame !== 'undefined'
        ? cb => requestAnimationFrame(cb) : null);
    this._caf = opts.cancelAnimationFrame ??
      (typeof cancelAnimationFrame !== 'undefined'
        ? id => cancelAnimationFrame(id) : null);
    this._now = opts.now ?? (() => Date.now());
  }
  isCurrent() { return activeSession === this && !this.finished; }
  setState(s) {
    this.state = s;
    if (this.root) this.root.dataset.state = s;
    this.opts.onState?.(s, this.id);
  }
  later(ms, fn) {
    const id = this._setTimeout(() => {
      this.timers.delete(id);
      if (this.isCurrent()) fn();
    }, ms);
    this.timers.add(id);
    return id;
  }
  clearTimer(id) {
    if (id == null) return;
    this._clearTimeout(id);
    this.timers.delete(id);
  }
  on(target, type, fn, options) {
    const wrapped = e => { if (this.isCurrent()) fn(e); };
    target.addEventListener(type, wrapped, options);
    const entry = [target, type, wrapped, options];
    this.listeners.push(entry);
    return entry;
  }
  off(entry) {
    if (!entry) return;
    const [t, type, fn, o] = entry;
    t.removeEventListener?.(type, fn, o);
    this.listeners = this.listeners.filter(e => e !== entry);
  }
  stopVideo() {
    const video = this.video;
    if (!video) return;
    try { video.pause(); } catch { /* noop */ }
    try { video.removeAttribute('src'); } catch { /* noop */ }
    try { video.load(); } catch { /* noop */ }
    video.style.opacity = '0';
  }
  // 試行単位の後始末: 旧試行のイベント・タイマーを次試行へ残さない
  cleanupAttempt() {
    const a = this.attempt;
    if (!a) return;
    for (const entry of a.listeners) this.off(entry);
    a.listeners = [];
    this.clearTimer(a.loadTimer);
    this.clearTimer(a.stallTimer);
    a.loadTimer = a.stallTimer = null;
  }
  cleanup() {
    this.cleanupAttempt();
    this.attempt = null;
    for (const id of [...this.timers]) this.clearTimer(id);
    for (const entry of [...this.listeners]) this.off(entry);
    if (this.canvasAnim != null && this._caf) this._caf(this.canvasAnim);
    this.canvasAnim = null;
    this.stopVideo();
    try { this.opts.stopSe?.(this.id); } catch { /* noop */ }
  }
  // 結果画面への遷移（1回だけ）。通常終了・スキップ・Canvas代替の共通経路。
  showCards(reason = 'ended') {
    if (this.finished || this.cardsShown) return false;
    this.cardsShown = true;
    this.setState('cards');
    this.cleanup();
    if (activeSession === this) activeSession = null;
    this.root?.remove();
    this.finished = true;
    this.setState('finished');
    this.opts.onCards?.(this.results, this.perf, this.id, reason);
    this.opts.onFinish?.(reason, this.id);
    return true;
  }
  // 画面離脱・差し替え時の終了。結果画面へは遷移しない
  // （pendingは保存済みのため結果確認導線から後で確認できる）。
  finish(reason = 'leave') {
    if (this.finished || this.cardsShown) return false;
    this.finished = true;
    this.cleanup();
    if (activeSession === this) activeSession = null;
    this.root?.remove();
    this.setState('finished');
    this.opts.onFinish?.(reason, this.id);
    return true;
  }
  skip() { return this.showCards('skip'); }

  start(container, results) {
    if (activeSession && !activeSession.finished)
      activeSession.finish('superseded');
    activeSession = this;
    this.results = results || [];
    this.perf = chooseGachaPerformance(this.results, this.opts);
    const doc = container.ownerDocument ||
      (typeof document !== 'undefined' ? document : null);
    const root = doc.createElement('div');
    // 待機中は最高レアリティを漏らさない: rarityクラス・kindデータなし
    root.className = 'gacha-book-root';
    root.dataset.testid = 'summon-fx';
    root.dataset.performance = 'gacha-book';
    root.dataset.sessionId = this.id;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', '召喚演出');
    this.root = root;
    const canvas = doc.createElement('canvas');
    canvas.className = 'gacha-book-canvas';
    canvas.dataset.testid = 'gacha-book-canvas';
    const img = doc.createElement('img');
    img.className = 'gacha-book-waiting';
    img.alt = '閉じた幻想の絵本';
    img.dataset.testid = 'gacha-book-waiting';
    img.src = this.opts.waitingImage || GACHA_BOOK_WAITING_IMAGE;
    const video = doc.createElement('video');
    video.className = 'gacha-book-video';
    video.dataset.testid = 'gacha-book-video';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'none'; // 演出開始（絵本を開く）まで読み込まない
    video.setAttribute('playsinline', '');
    const label = doc.createElement('div');
    label.className = 'gacha-book-label';
    label.dataset.testid = 'gacha-book-label';
    label.textContent = '絵本を押して開いてください';
    const openBtn = doc.createElement('button');
    openBtn.className = 'gacha-book-open';
    openBtn.textContent = '絵本を開く';
    openBtn.dataset.testid = 'gacha-book-open';
    const skipBtn = doc.createElement('button');
    skipBtn.className = 'gacha-book-skip';
    skipBtn.textContent = '演出をスキップ';
    skipBtn.dataset.testid = 'summon-fx-skip';
    root.append(canvas, img, video, label, openBtn, skipBtn);
    container.append(root);
    this.canvas = canvas; this.waitingImg = img; this.video = video;
    this.label = label; this.openBtn = openBtn; this.skipBtn = skipBtn;
    this.on(openBtn, 'click', () => this.open());
    this.on(img, 'click', () => this.open());
    this.on(skipBtn, 'click', () => this.skip());
    this.on(doc, 'keydown', e => {
      if (e.key === 'Escape') this.skip();
      else if ((e.key === 'Enter' || e.key === ' ') &&
          this.state === 'waiting') { e.preventDefault?.(); this.open(); }
    });
    this.startParticles();
    this.setState('waiting'); // 押すまで開かない
    if (this.quality === 'off') this.showCards('off');
    return this.id;
  }
  startParticles() {
    const canvas = this.canvas;
    const ctx = canvas?.getContext?.('2d');
    if (!ctx || !this._raf) return;
    canvas.width = canvas.clientWidth || 1280;
    canvas.height = canvas.clientHeight || 720;
    const stars = Array.from({ length: 90 }, (_, i) => ({
      x: ((i * 37.7) % 100) / 100, y: ((i * 53.3) % 100) / 100,
      r: 0.6 + (i % 5) * 0.35, p: i * 0.7,
    }));
    const draw = t => {
      if (!this.isCurrent()) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const s of stars) {
        ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t / 1400 + s.p));
        ctx.fillStyle = '#ffe9b0';
        ctx.beginPath();
        ctx.arc(s.x * canvas.width, s.y * canvas.height, s.r, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      this.canvasAnim = this._raf(draw);
    };
    this.canvasAnim = this._raf(draw);
  }
  playResultSe() {
    if (this.sePlayed) return; // 代替再生でSEを重ねない
    this.sePlayed = true;
    const id = this.perf.promotion || this.perf.highest === 'UR'
      ? 'se_get_ur'
      : this.perf.highest === 'SR' ? 'se_get_sr' : 'se_summon_gacha';
    try { this.opts.playSe?.(id, this.id); } catch { /* noop */ }
  }
  open() {
    if (!this.isCurrent() || this.state !== 'waiting') return false;
    this.openBtn.disabled = true;
    this.label.textContent = '絵本を開いています…';
    try { this.opts.playSe?.('se_book_open', this.id); } catch { /* noop */ }
    const candidates = gachaVideoCandidates(this.perf.kind, this.quality,
      this.opts.videoBasePath);
    if (!candidates.length) { this.canvasFallback(); return true; }
    this.tryVideo(candidates, 0);
    return true;
  }
  tryVideo(candidates, index) {
    if (!this.isCurrent()) return;
    if (index >= candidates.length) { this.canvasFallback(); return; }
    this.cleanupAttempt();
    const attempt = {
      id: ++this.attemptSeq, index, src: candidates[index],
      phase: 'loading', settled: false, listeners: [],
      lastTime: 0, lastProgressAt: this._now(),
      loadTimer: null, stallTimer: null,
    };
    this.attempt = attempt;
    this.setState('loading');
    // 読み込み中は待機画像を表示し黒画面にしない
    this.waitingImg.style.opacity = '1';
    this.video.style.opacity = '0';
    const isAttempt = () =>
      this.isCurrent() && this.attempt === attempt && !attempt.settled;
    const fail = reason => {
      if (!isAttempt()) return;
      attempt.settled = true;
      this.failures.push({ src: attempt.src, reason,
        phase: attempt.phase });
      this.cleanupAttempt();
      this.stopVideo();
      try { this.opts.stopSe?.(this.id); } catch { /* noop */ }
      this.sePlayed = false; // 次試行の再生開始でSEを1回だけ鳴らす
      this.tryVideo(candidates, index + 1);
    };
    attempt.fail = fail;
    const listen = (type, fn) =>
      attempt.listeners.push(this.on(this.video, type, fn));
    listen('error', () => fail(
      attempt.phase === 'playing' ? 'playback-error'
        : attempt.phase === 'starting' ? 'play-error' : 'load-error'));
    listen('canplay', () => {
      if (!isAttempt() || attempt.phase !== 'loading') return;
      attempt.phase = 'starting';
      this.clearTimer(attempt.loadTimer);
      // 再生開始（playing）までは待機画像を維持する
      let p;
      try { p = this.video.play(); }
      catch { fail('play-rejected'); return; }
      if (p && typeof p.catch === 'function')
        p.catch(() => fail('play-rejected'));
      // play()が解決してもplayingが来ない場合の監視
      attempt.loadTimer = this.later(
        this.opts.playStartTimeoutMs ?? 5000, () => {
          if (attempt.phase === 'starting') fail('play-timeout');
        });
    });
    listen('playing', () => {
      if (!isAttempt()) return;
      attempt.phase = 'playing';
      attempt.lastTime = this.video.currentTime || 0;
      attempt.lastProgressAt = this._now();
      this.clearTimer(attempt.loadTimer);
      this.setState('playing');
      this.waitingImg.style.opacity = '0';
      this.video.style.opacity = '1';
      this.label.textContent = '';
      this.openBtn.style.display = 'none';
      this.playResultSe();
      this.armStallWatch(attempt, fail);
    });
    listen('timeupdate', () => {
      if (!isAttempt() || attempt.phase !== 'playing') return;
      const t = this.video.currentTime || 0;
      if (t > attempt.lastTime + 0.01) {
        attempt.lastTime = t;
        attempt.lastProgressAt = this._now();
      }
    });
    listen('ended', () => {
      if (!isAttempt()) return;
      attempt.settled = true;
      this.showCards('ended'); // 尺は画質で異なるため終了基準で遷移
    });
    attempt.loadTimer = this.later(this.opts.loadTimeoutMs ?? 8000, () => {
      if (attempt.phase === 'loading') fail('load-timeout');
    });
    try {
      this.video.src = attempt.src;
      this.video.load();
    } catch { fail('load-error'); }
  }
  // 再生途中の停止監視: currentTimeが進まない状態が続いたら次画質へ
  armStallWatch(attempt, fail) {
    const stallMs = this.opts.stallTimeoutMs ?? 4000;
    const tick = () => {
      if (!this.isCurrent() || this.attempt !== attempt ||
          attempt.settled || attempt.phase !== 'playing') return;
      if (this._now() - attempt.lastProgressAt >= stallMs) {
        fail('playback-stalled');
        return;
      }
      attempt.stallTimer = this.later(Math.min(500, stallMs), tick);
    };
    attempt.stallTimer = this.later(Math.min(500, stallMs), tick);
  }
  canvasFallback() {
    if (!this.isCurrent() || this.cardsShown) return;
    this.cleanupAttempt();
    this.attempt = null;
    this.stopVideo();
    this.setState('canvas');
    this.root?.classList.add('gacha-book-canvas-fallback');
    this.waitingImg.style.opacity = '1';
    this.label.textContent = '';
    this.openBtn.style.display = 'none';
    this.playResultSe();
    this.later(this.opts.canvasFallbackMs ?? 1600,
      () => this.showCards('canvas'));
  }
}
