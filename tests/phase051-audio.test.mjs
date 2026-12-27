// Phase 05.1 操作性改善・音響基盤テスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import {
  BGM_TRACKS, SE_TRACKS, AUDIO_SETTINGS_KEY, AUDIO_DEFAULT_SETTINGS,
  normalizeAudioSettings, loadAudioSettings, bgmForScene, createAudioManager,
} from '../src/session/audio.js';

const root = new URL('..', import.meta.url).pathname;

class FakeAudio {
  constructor(src) {
    this.src = src; this.loop = false; this.volume = 1; this.paused = true;
    this.listeners = {};
    FakeAudio.instances.push(this);
  }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  load() {}
  removeAttribute() {}
  addEventListener(name, fn) { (this.listeners[name] ??= []).push(fn); }
  emit(name) { (this.listeners[name] || []).forEach(fn => fn()); }
}
FakeAudio.instances = [];

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    map,
  };
}
function manager(opts = {}) {
  FakeAudio.instances = [];
  return createAudioManager({
    storage: fakeStorage(), AudioCtor: FakeAudio, fadeMs: 0, ...opts,
  });
}

test('BGM11種・SE27種のマニフェストとファイル実在', () => {
  assert.equal(Object.keys(BGM_TRACKS).length, 11);
  assert.equal(Object.keys(SE_TRACKS).length, 27);
  for (const [id, t] of Object.entries({ ...BGM_TRACKS, ...SE_TRACKS })) {
    assert.ok(existsSync(root + t.file), `${id}: ${t.file}`);
    assert.ok(statSync(root + t.file).size > 1000, `${id} size`);
    assert.equal(t.status, 'provisional');
  }
  for (const id of ['bgm_title', 'bgm_station', 'bgm_facility', 'bgm_train',
    'bgm_map_toy', 'bgm_battle_toy', 'bgm_elite_toy', 'bgm_boss_toy',
    'bgm_awaken_toy', 'bgm_victory', 'bgm_defeat'])
    assert.ok(BGM_TRACKS[id], id);
  const cats = {};
  for (const t of Object.values(SE_TRACKS)) cats[t.category] = (cats[t.category] || 0) + 1;
  assert.deepEqual(cats, { ui: 7, battle: 13, reward: 7 });
});

test('場面→BGM対応（覚醒・強敵・施設・結果）', () => {
  assert.equal(bgmForScene({ screen: 'title' }), 'bgm_title');
  assert.equal(bgmForScene({ screen: 'station' }), 'bgm_station');
  assert.equal(bgmForScene({ screen: 'station', facility: 'workshop' }), 'bgm_facility');
  assert.equal(bgmForScene({ screen: 'station', facility: 'carriage' }), 'bgm_facility');
  assert.equal(bgmForScene({ screen: 'world' }), 'bgm_train');
  assert.equal(bgmForScene({ screen: 'map' }), 'bgm_map_toy');
  assert.equal(bgmForScene({ screen: 'battle', enemyKind: 'normal' }), 'bgm_battle_toy');
  assert.equal(bgmForScene({ screen: 'battle', enemyKind: 'elite' }), 'bgm_elite_toy');
  assert.equal(bgmForScene({ screen: 'battle', enemyKind: 'midboss' }), 'bgm_elite_toy');
  assert.equal(bgmForScene({ screen: 'battle', enemyKind: 'finalboss' }), 'bgm_boss_toy');
  assert.equal(bgmForScene({ screen: 'battle', enemyKind: 'finalboss', awakened: true }),
    'bgm_awaken_toy');
  assert.equal(bgmForScene({ screen: 'result', result: 'win' }), 'bgm_victory');
  assert.equal(bgmForScene({ screen: 'result', result: 'lose' }), 'bgm_defeat');
});

test('設定の正規化・永続保存・復元（セーブ本体と分離）', () => {
  assert.deepEqual(normalizeAudioSettings(null), AUDIO_DEFAULT_SETTINGS);
  assert.deepEqual(normalizeAudioSettings({ master: 2, bgm: -1, se: 'x', muted: 'yes' }),
    { master: 1, bgm: 0, se: AUDIO_DEFAULT_SETTINGS.se, muted: false });
  const storage = fakeStorage();
  const m = manager({ storage });
  m.setSettings({ master: 0.5, bgm: 0.4, se: 0.3, muted: true });
  assert.ok(storage.map.has(AUDIO_SETTINGS_KEY));
  const restored = loadAudioSettings(storage);
  assert.deepEqual(restored, { master: 0.5, bgm: 0.4, se: 0.3, muted: true });
  // 壊れた保存値でも既定値で継続
  assert.deepEqual(loadAudioSettings(fakeStorage({ [AUDIO_SETTINGS_KEY]: '{broken' })),
    AUDIO_DEFAULT_SETTINGS);
});

test('初回操作前は再生せず、unlock後に保留BGM開始・二重再生防止', () => {
  const m = manager();
  m.setBgm('bgm_title');
  assert.equal(m.state().playing, false);
  assert.equal(FakeAudio.instances.length, 0);
  m.unlock();
  assert.equal(m.state().currentBgm, 'bgm_title');
  assert.equal(m.state().playing, true);
  assert.equal(FakeAudio.instances.length, 1);
  assert.equal(FakeAudio.instances[0].loop, true);
  m.setBgm('bgm_title'); // 同一BGMは作り直さない
  m.unlock();
  assert.equal(FakeAudio.instances.length, 1);
});

test('BGM切替で旧を停止し、覚醒切替・停止漏れなし', () => {
  const m = manager();
  m.unlock();
  m.setBgm('bgm_boss_toy');
  const boss = FakeAudio.instances.at(-1);
  m.setBgm('bgm_awaken_toy');
  assert.equal(boss.paused, true);
  assert.equal(m.state().currentBgm, 'bgm_awaken_toy');
  assert.equal(m.state().playing, true);
  m.stopBgm();
  assert.equal(m.state().currentBgm, null);
  assert.equal(m.state().playing, false);
  assert.ok(FakeAudio.instances.every(a => a.paused));
});

test('クロスフェードで旧BGMが最終的に破棄される', () => {
  const timers = [];
  const m = manager({
    fadeMs: 100,
    setInterval: fn => { timers.push(fn); return timers.length; },
    clearInterval: () => {},
  });
  m.unlock();
  m.setBgm('bgm_station');
  const old = FakeAudio.instances.at(-1);
  m.setBgm('bgm_facility');
  assert.equal(old.paused, false); // フェード中は両方鳴る
  for (let i = 0; i < 5; i++) timers.forEach(fn => fn());
  assert.equal(old.paused, true);
  assert.equal(m.state().currentBgm, 'bgm_facility');
});

test('音量・ミュートが再生中BGMへ即時反映', () => {
  const m = manager();
  m.unlock();
  m.setBgm('bgm_title');
  const el = FakeAudio.instances.at(-1);
  assert.ok(Math.abs(el.volume - 0.8 * 0.7) < 1e-9);
  m.setSettings({ master: 0.5, bgm: 0.5 });
  assert.ok(Math.abs(el.volume - 0.25) < 1e-9);
  m.setMuted(true);
  assert.equal(el.volume, 0);
  assert.equal(m.playSe('se_confirm'), false);
});

test('SE間引き・同時再生上限・未unlock時無音', () => {
  let t = 1000;
  const m = manager({ now: () => t });
  assert.equal(m.playSe('se_confirm'), false); // unlock前
  m.unlock();
  assert.equal(m.playSe('se_confirm'), true);
  assert.equal(m.playSe('se_confirm'), false); // cooldown内
  t += 200;
  assert.equal(m.playSe('se_confirm'), true);
  assert.equal(m.state().sePlayed.se_confirm, 2);
  // 同時再生上限（endedで解放）
  t += 1000;
  const ids = ['se_select', 'se_cancel', 'se_draw', 'se_attack', 'se_damage', 'se_guard'];
  for (const id of ids) m.playSe(id);
  assert.equal(m.playSe('se_heal'), false); // 上限到達
  FakeAudio.instances.at(-1).emit('ended');
  assert.equal(m.playSe('se_heal'), true);
  assert.equal(m.playSe('se_unknown'), false);
});

test('ページ非表示で一時停止し表示で再開', () => {
  const m = manager();
  m.unlock();
  m.setBgm('bgm_map_toy');
  assert.equal(m.state().playing, true);
  m.setVisible(false);
  assert.equal(m.state().playing, false);
  m.setVisible(true);
  assert.equal(m.state().playing, true);
});

test('音声ファイル欠落（error）でも継続し再試行しない', () => {
  const m = manager();
  m.unlock();
  m.setBgm('bgm_title');
  FakeAudio.instances.at(-1).emit('error');
  assert.equal(m.state().currentBgm, null);
  assert.deepEqual(m.state().unavailable, ['bgm_title']);
  const before = FakeAudio.instances.length;
  m.setBgm('bgm_station');
  m.setBgm('bgm_title'); // 欠落済みは作り直さない
  assert.equal(m.state().currentBgm, null);
  assert.equal(FakeAudio.instances.length, before + 1);
  assert.equal(m.playSe('se_confirm'), true);
  FakeAudio.instances.at(-1).emit('error');
  assert.equal(m.playSe('se_confirm'), false);
});

test('時計は反時計回り・施設間移動ボタン・コピー対策が組み込まれている', () => {
  const fx = readFileSync(root + 'src/ui/station-fx.js', 'utf8');
  assert.match(fx, /反時計回り/);
  assert.match(fx, /secondDeg = H\.initial\.second \* 6 -\s*\n?\s*\(elapsed/);
  assert.match(fx, /clockDirection = 'counterclockwise'/);
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.match(app, /'修復工房へ →', 'deck-to-workshop'/);
  assert.match(app, /'デッキ編成へ →', 'workshop-to-deck'/);
  assert.match(app, /goWorkshop\(\{ owned: ownedList\.scrollTop/); // Phase 05.3編集C案
  assert.match(app, /workshopListScroll = grid\.scrollTop/);
  assert.match(app, /addEventListener\?\.\('contextmenu'/);
  assert.match(app, /addEventListener\?\.\('dragstart'/);
  assert.match(app, /i\.draggable = false/);
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  assert.match(css, /-webkit-touch-callout:none/);
  assert.match(css, /textarea,input,select/);
});
