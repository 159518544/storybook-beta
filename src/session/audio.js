// Phase 05.1 音響基盤（BGM/SE一元管理）
// 表示・演出専用。ゲームロジック・乱数・報酬・セーブ本体には一切影響しない。
// 音量設定はセーブ本体と分離した専用キーへ保存し、既存セーブ互換を維持する。
// 正式音源へ差し替える場合は assets/audio/ の同名ファイルを置き換えるだけでよい
// （ID→ファイル対応は下記マニフェストが正）。ファイル欠落・読込失敗時は
// その音だけ無音で継続し、ゲーム進行を止めない。

export const AUDIO_SETTINGS_KEY = 'storybook-audio-settings-v1';
export const AUDIO_DEFAULT_SETTINGS = Object.freeze({
  master: 0.8, bgm: 0.7, se: 0.8, muted: false,
});

// BGMマニフェスト: ID → ファイル・場面・方向性（仮BGMは自前合成、provisional）
export const BGM_TRACKS = Object.freeze({
  bgm_title: { file: 'assets/audio/bgm/bgm_title.mp3', scene: 'タイトル', direction: '幻想的なオルゴール', loop: true, status: 'provisional' },
  bgm_station: { file: 'assets/audio/bgm/bgm_station.mp3', scene: '境界駅', direction: 'ピアノと時計音', loop: true, status: 'provisional' },
  bgm_facility: { file: 'assets/audio/bgm/bgm_facility.mp3', scene: '各施設', direction: '穏やかで落ち着いた曲', loop: true, status: 'provisional' },
  bgm_train: { file: 'assets/audio/bgm/bgm_train.mp3', scene: '列車・世界選択', direction: '神秘的な宇宙旅行', loop: true, status: 'provisional' },
  bgm_map_toy: { file: 'assets/audio/bgm/bgm_map_toy.mp3', scene: '星座マップ', direction: '童話・冒険', loop: true, status: 'provisional' },
  bgm_battle_toy: { file: 'assets/audio/bgm/bgm_battle_toy.mp3', scene: '通常戦闘', direction: '軽快な人形劇', loop: true, status: 'provisional' },
  bgm_elite_toy: { file: 'assets/audio/bgm/bgm_elite_toy.mp3', scene: '強敵・中ボス', direction: '不穏な人形劇', loop: true, status: 'provisional' },
  bgm_boss_toy: { file: 'assets/audio/bgm/bgm_boss_toy.mp3', scene: '最終ボス', direction: '悲しく幻想的な旋律', loop: true, status: 'provisional' },
  bgm_awaken_toy: { file: 'assets/audio/bgm/bgm_awaken_toy.mp3', scene: 'ボス覚醒', direction: '緊迫感と悲壮感', loop: true, status: 'provisional' },
  bgm_victory: { file: 'assets/audio/bgm/bgm_victory.mp3', scene: '勝利', direction: '短い達成演出', loop: true, status: 'provisional' },
  bgm_defeat: { file: 'assets/audio/bgm/bgm_defeat.mp3', scene: '敗北', direction: '静かで切ない曲', loop: true, status: 'provisional' },
});

// SEマニフェスト: cooldownMs は同一SEの連打間引き、原則として確定時に再生する
const se = (label, category, cooldownMs = 90) => ({
  file: `assets/audio/se/${label.id}.mp3`, label: label.name, category,
  cooldownMs, status: 'provisional',
});
export const SE_TRACKS = Object.freeze(Object.fromEntries([
  // UI系
  ['se_select', '選択', 'ui', 70], ['se_confirm', '決定', 'ui', 90],
  ['se_cancel', 'キャンセル', 'ui', 90], ['se_facility_enter', '施設入室', 'ui', 300],
  ['se_book_open', '絵本を開く', 'ui', 300], ['se_page_turn', 'ページをめくる', 'ui', 160],
  ['se_ticket', '切符発行', 'ui', 200],
  // 戦闘系
  ['se_draw', 'カードを引く', 'battle', 120], ['se_card_play', 'カード使用', 'battle', 120],
  ['se_summon', 'ユニット召喚', 'battle', 150], ['se_attack', '通常攻撃', 'battle', 120],
  ['se_damage', 'ダメージ', 'battle', 120], ['se_guard', '防壁', 'battle', 200],
  ['se_destroy', 'ユニット破壊', 'battle', 150], ['se_heal', '回復', 'battle', 180],
  ['se_buff', 'バフ', 'battle', 180], ['se_magic', '魔法発動', 'battle', 180],
  ['se_fusion', '人形合成', 'battle', 300], ['se_awaken', 'ボス覚醒', 'battle', 600],
  ['se_turn_end', 'ターン終了', 'battle', 250],
  // 育成・報酬系
  ['se_card_get', 'カード獲得', 'reward', 200], ['se_upgrade', 'カード強化', 'reward', 300],
  ['se_leader_levelup', 'リーダーレベルアップ', 'reward', 400],
  ['se_chest', '宝箱開封', 'reward', 300], ['se_summon_gacha', '通常召喚', 'reward', 400],
  ['se_get_sr', 'SR獲得', 'reward', 400], ['se_get_ur', 'UR獲得（予約枠）', 'reward', 400],
].map(([id, name, category, cooldownMs]) =>
  [id, se({ id, name }, category, cooldownMs)])));

const clamp01 = v => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : null;
};

export function normalizeAudioSettings(raw) {
  const out = { ...AUDIO_DEFAULT_SETTINGS };
  if (raw && typeof raw === 'object') {
    for (const k of ['master', 'bgm', 'se']) {
      const v = clamp01(raw[k]);
      if (v !== null) out[k] = v;
    }
    if (typeof raw.muted === 'boolean') out.muted = raw.muted;
  }
  return out;
}

export function loadAudioSettings(storage) {
  try {
    const raw = storage?.getItem?.(AUDIO_SETTINGS_KEY);
    return normalizeAudioSettings(raw ? JSON.parse(raw) : null);
  } catch { return { ...AUDIO_DEFAULT_SETTINGS }; }
}

// 画面状態 → BGM ID（純粋関数。テスト可能）
// ctx: {screen, facility, enemyKind, awakened, result}
export function bgmForScene(ctx = {}) {
  const { screen, facility, enemyKind, awakened, result } = ctx;
  switch (screen) {
    case 'title': return 'bgm_title';
    case 'world': return 'bgm_train';
    case 'battle':
      if (awakened) return 'bgm_awaken_toy';
      if (enemyKind === 'finalboss') return 'bgm_boss_toy';
      if (enemyKind === 'elite' || enemyKind === 'midboss') return 'bgm_elite_toy';
      return 'bgm_battle_toy';
    case 'result': return result === 'lose' ? 'bgm_defeat' : 'bgm_victory';
    case 'map': case 'event': case 'rest': case 'reward':
    case 'exchange': case 'bossprep': case 'rundeck': return 'bgm_map_toy';
    case 'station':
    default:
      return facility ? 'bgm_facility' : 'bgm_station';
  }
}

const MAX_CONCURRENT_SE = 6;

// 共通音響マネージャ。AudioCtor / storage / now / timers はテスト用に注入可能。
export function createAudioManager(opts = {}) {
  const storage = opts.storage ?? null;
  const AudioCtor = opts.AudioCtor ??
    (typeof Audio !== 'undefined' ? Audio : null);
  const now = opts.now ?? (() => Date.now());
  const fadeMs = opts.fadeMs ?? 700;
  const setTimer = opts.setInterval ?? ((fn, ms) => setInterval(fn, ms));
  const clearTimer = opts.clearInterval ?? (id => clearInterval(id));

  let settings = loadAudioSettings(storage);
  let unlocked = false;      // 初回操作（自動再生制限解除）済みか
  let desiredBgm = null;     // 再生したいBGM ID（未解除時は保留）
  let current = null;        // {id, el, fadingOut}
  const bgmEntries = new Set(); // 再生中・フェードアウト中を一元管理（06.6）
  let fadeTimer = null;
  let hiddenPaused = false;
  const unavailable = new Set(); // 読込失敗したID（再試行しない）
  const seLastAt = new Map();
  const seActive = new Set(); // {id, el}
  const sePlayed = {};       // 検証用カウント

  const bgmVolume = () => settings.muted ? 0 : settings.master * settings.bgm;
  const seVolume = () => settings.muted ? 0 : settings.master * settings.se;

  function persist() {
    try { storage?.setItem?.(AUDIO_SETTINGS_KEY, JSON.stringify(settings)); }
    catch { /* 保存失敗でも継続 */ }
  }
  function makeEl(file, loop) {
    if (!AudioCtor) return null;
    try {
      const el = new AudioCtor(file);
      el.loop = !!loop;
      el.preload = 'auto';
      return el;
    } catch { return null; }
  }
  function safePlay(el) {
    try {
      const p = el.play?.();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return true;
    } catch { return false; }
  }
  function dispose(entry) {
    if (!entry) return;
    bgmEntries.delete(entry);
    if (current === entry) current = null;
    try { entry.el.pause?.(); } catch { /* noop */ }
    try { entry.el.removeAttribute?.('src'); entry.el.load?.(); } catch { /* noop */ }
  }
  // フェード停止時はフェードアウト中の旧BGMも確実に停止・破棄する。
  // （タイマーだけ解除すると旧Audioが流れ続け、停止・ミュートでも残る）
  function stopFade() {
    if (fadeTimer !== null) { clearTimer(fadeTimer); fadeTimer = null; }
    for (const entry of [...bgmEntries])
      if (entry.fadingOut) dispose(entry);
  }
  function disposeAllBgm() {
    if (fadeTimer !== null) { clearTimer(fadeTimer); fadeTimer = null; }
    for (const entry of [...bgmEntries]) dispose(entry);
    current = null;
  }

  // クロスフェード: 新BGMをフェードイン、旧BGMをフェードアウトして破棄。
  // fadeMs=0 または同一IDの場合は即時切替／何もしない（二重再生防止）。
  function startBgm(id) {
    if (current && current.id === id && !current.fadingOut) {
      if (current.el.paused && unlocked && !hiddenPaused) safePlay(current.el);
      return;
    }
    const track = BGM_TRACKS[id];
    if (!track || unavailable.has(id)) {
      // 欠落時は無音で継続（旧BGMは全て止める）
      disposeAllBgm();
      return;
    }
    const el = makeEl(track.file, track.loop);
    if (!el) return;
    const entry = { id, el, fadingOut: false };
    const old = current;
    // 連続切替: 前回フェードアウト中の旧BGMは残さず即時破棄する
    for (const e of [...bgmEntries]) if (e !== old) dispose(e);
    if (fadeTimer !== null) { clearTimer(fadeTimer); fadeTimer = null; }
    current = entry;
    bgmEntries.add(entry);
    el.volume = fadeMs > 0 && old ? 0 : bgmVolume();
    el.addEventListener?.('error', () => {
      unavailable.add(id);
      if (current === entry) current = null;
      dispose(entry);
    });
    if (unlocked && !hiddenPaused) safePlay(el);
    if (old) {
      old.fadingOut = true;
      if (fadeMs <= 0) { dispose(old); return; }
      const steps = Math.max(1, Math.round(fadeMs / 50));
      let step = 0;
      const oldVol = old.el.volume;
      fadeTimer = setTimer(() => {
        step++;
        const r = Math.min(1, step / steps);
        try {
          el.volume = bgmVolume() * r;
          old.el.volume = oldVol * (1 - r);
        } catch { /* noop */ }
        if (r >= 1) { stopFade(); dispose(old); }
      }, 50);
    }
  }

  return {
    get settings() { return { ...settings }; },
    get unlocked() { return unlocked; },
    // 初回操作で呼ぶ。以後、保留中のBGMを開始する。
    unlock() {
      if (unlocked) return;
      unlocked = true;
      if (desiredBgm) startBgm(desiredBgm);
      else if (current && current.el.paused && !hiddenPaused) safePlay(current.el);
    },
    setBgm(id) {
      if (id === desiredBgm && current?.id === id) return;
      desiredBgm = id;
      if (!id) { disposeAllBgm(); return; }
      if (unlocked) startBgm(id);
    },
    stopBgm() { this.setBgm(null); },
    playSe(id) {
      const track = SE_TRACKS[id];
      if (!track || !unlocked || unavailable.has(id)) return false;
      if (seVolume() <= 0) return false;
      const t = now();
      if (t - (seLastAt.get(id) ?? -Infinity) < track.cooldownMs) return false;
      if (seActive.size >= MAX_CONCURRENT_SE) return false;
      const el = makeEl(track.file, false);
      if (!el) return false;
      seLastAt.set(id, t);
      el.volume = seVolume();
      const entry = { id, el };
      seActive.add(entry);
      const done = () => seActive.delete(entry);
      el.addEventListener?.('ended', done);
      el.addEventListener?.('error', () => { unavailable.add(id); done(); });
      sePlayed[id] = (sePlayed[id] || 0) + 1;
      if (!safePlay(el)) { done(); return false; }
      return true;
    },
    // Phase 47: 演出スキップ・離脱・試行切替時にSEを確実に止める。
    // id指定時はそのSEのみ、省略時は再生中の全SEを停止する。
    stopSe(id = null) {
      let stopped = 0;
      for (const entry of [...seActive]) {
        if (id && entry.id !== id) continue;
        seActive.delete(entry);
        try { entry.el.pause?.(); } catch { /* noop */ }
        try { entry.el.removeAttribute?.('src'); entry.el.load?.(); }
        catch { /* noop */ }
        stopped++;
      }
      return stopped;
    },
    setSettings(patch = {}) {
      settings = normalizeAudioSettings({ ...settings, ...patch });
      persist();
      // ミュート・音量変更はフェードアウト中も含め全BGMへ適用
      for (const entry of bgmEntries) {
        try {
          entry.el.volume = entry.fadingOut
            ? Math.min(entry.el.volume, bgmVolume()) : bgmVolume();
        } catch { /* noop */ }
      }
      return { ...settings };
    },
    setMuted(muted) { return this.setSettings({ muted: !!muted }); },
    // ページ非表示時はBGMを一時停止し、表示復帰で再開する（SEは自然終了）
    setVisible(visible) {
      if (!visible) {
        let anyPlaying = false;
        for (const entry of bgmEntries) {
          if (!entry.el.paused) anyPlaying = true;
          try { entry.el.pause?.(); } catch { /* noop */ }
        }
        if (anyPlaying) hiddenPaused = true;
      } else if (hiddenPaused) {
        hiddenPaused = false;
        if (current && unlocked) safePlay(current.el);
      }
    },
    state() {
      return {
        settings: { ...settings }, unlocked, desiredBgm,
        currentBgm: current?.id ?? null,
        playing: !!current && !current.el.paused,
        hiddenPaused,
        unavailable: [...unavailable],
        sePlayed: { ...sePlayed },
        seActive: seActive.size,
        bgmActive: bgmEntries.size,
      };
    },
  };
}
