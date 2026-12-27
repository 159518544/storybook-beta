// Phase 06.6.1 BGM追加検証:
// ノベルが既存AudioManagerを共用し、ストーリー開始・終了・中断・再開・
// スキップ・回想場面切替、オート攻略10周で重複再生・停止漏れ・
// ミュート解除が発生しないこと。クロスフェード完了後は最大1曲、停止時0曲。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createAudioManager, bgmForScene } from '../src/session/audio.js';

class FakeAudio {
  static instances = [];
  constructor(src) {
    this.src = src; this.paused = true; this.volume = 1;
    this.loop = false; this.preload = '';
    FakeAudio.instances.push(this);
  }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  removeAttribute() { this.src = ''; }
  load() {}
  addEventListener() {}
}
function manager() {
  FakeAudio.instances = [];
  const timers = new Map(); let seq = 0;
  const m = createAudioManager({
    AudioCtor: FakeAudio, fadeMs: 700,
    setInterval: fn => { timers.set(++seq, fn); return seq; },
    clearInterval: id => timers.delete(id),
  });
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++)
      for (const fn of [...timers.values()]) fn();
  };
  return { m, tick, finishFade: () => tick(20) };
}
const playing = () => FakeAudio.instances.filter(a => !a.paused);

test('BGM構造: AudioManagerは単一・new Audioはaudio.js内のみ', () => {
  const srcRoot = new URL('../src/', import.meta.url).pathname;
  const files = [];
  const walk = dir => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js')) files.push(p);
    }
  };
  walk(srcRoot);
  let managers = 0;
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    managers += (text.match(/createAudioManager\(\{/g) || []).length;
    if (!f.endsWith('session/audio.js'))
      assert.doesNotMatch(text, /new Audio\(/, f);
  }
  assert.equal(managers, 1);
  const app = readFileSync(join(srcRoot, 'ui/app.js'), 'utf8');
  // ノベル開始は既存マネージャ経由、画面遷移はrender内syncBgmで一元化
  assert.match(app, /function startNovel[\s\S]*?audioManager\.setBgm\('bgm_facility'\)/);
  assert.match(app, /function syncBgm\(\)[\s\S]*?audioManager\.setBgm\(bgmForScene\(/);
});

test('BGM: ストーリー開始・回想切替・中断・再開・スキップ終了で重複なし', () => {
  const { m, tick, finishFade } = manager();
  m.unlock();
  const seq = [
    bgmForScene({ screen: 'station', facility: 'restroom' }), // 休憩室
    'bgm_facility', // ストーリー開始（startNovel）
    'bgm_facility', // 回想場面切替（同一BGM維持）
    'bgm_facility', // 中断（closeNovel→render同期）
    'bgm_facility', // 再開
    'bgm_facility', // スキップ→読了
    bgmForScene({ screen: 'station' }), // 境界駅へ戻る
  ];
  for (const id of seq) {
    m.setBgm(id);
    tick(3); // フェード途中で次へ進む高速遷移も含む
    assert.ok(playing().length <= 2, `${id}: ${playing().length}`);
    assert.ok(m.state().bgmActive <= 2);
  }
  finishFade();
  assert.equal(playing().length, 1);
  assert.equal(m.state().bgmActive, 1);
  assert.equal(m.state().currentBgm, 'bgm_station');
  m.stopBgm();
  assert.equal(playing().length, 0);
  assert.equal(m.state().bgmActive, 0);
});

test('BGM: オート攻略10周の高速遷移でも最大1曲・ミュート維持', () => {
  const { m, tick, finishFade } = manager();
  m.unlock();
  m.setMuted(true);
  const perRun = [
    { screen: 'world' }, { screen: 'map' }, { screen: 'battle' },
    { screen: 'reward' }, { screen: 'battle', enemyKind: 'elite' },
    { screen: 'bossprep' }, { screen: 'rundeck' },
    { screen: 'battle', enemyKind: 'midboss' },
    { screen: 'battle', enemyKind: 'finalboss' },
    { screen: 'battle', enemyKind: 'finalboss', awakened: true },
    { screen: 'result', result: 'win' }, { screen: 'station' },
  ];
  for (let run = 0; run < 10; run++) {
    for (const ctx of perRun) {
      m.setBgm(bgmForScene(ctx));
      tick(2); // クロスフェード完了前に次画面へ
      assert.ok(playing().length <= 2,
        `run${run} ${ctx.screen}: ${playing().length}`);
      assert.ok(m.state().bgmActive <= 2);
      // ミュートが勝手に解除されず、全BGM音量0
      assert.equal(m.settings.muted, true);
      assert.ok(playing().every(a => a.volume === 0));
    }
    finishFade();
    assert.equal(playing().length, 1, `run${run} fade完了後`);
    assert.equal(m.state().bgmActive, 1);
  }
  m.stopBgm();
  assert.equal(playing().length, 0);
  assert.equal(m.state().bgmActive, 0);
  // ミュート解除は明示操作のみで、再開しても1曲
  m.setMuted(false);
  m.setBgm('bgm_station');
  finishFade();
  assert.equal(playing().length, 1);
  assert.ok(playing()[0].volume > 0);
});

test('BGM: 非表示一時停止→復帰でも現行1曲のみ', () => {
  const { m, finishFade } = manager();
  m.unlock();
  m.setBgm('bgm_facility'); // ストーリー中
  m.setBgm('bgm_train');    // フェード中に非表示
  m.setVisible(false);
  assert.equal(playing().length, 0);
  m.setVisible(true);
  finishFade();
  assert.equal(playing().length, 1);
  assert.equal(m.state().currentBgm, 'bgm_train');
});
