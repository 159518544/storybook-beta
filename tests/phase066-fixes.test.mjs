// Phase 06.6 追加修正: BGM重複再生・冒険中デッキ引継ぎ
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioManager, bgmForScene } from '../src/session/audio.js';
import {
  createProfile, createRun, openBossPrep, bossPrepDeckEdit, retreat,
  finishReturn, getSavedDeck, createSavedDeck, grantCards,
  serializeCheckpoint, deserializeCheckpoint, deckCardCounts,
} from '../src/run/run.js';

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
  return { m, timers,
    tick: () => { for (const fn of [...timers.values()]) fn(); } };
}
const playing = () => FakeAudio.instances.filter(a => !a.paused);

test('BGM: クロスフェード中の連続切替で旧BGMが残らない', () => {
  const { m } = manager();
  m.unlock();
  m.setBgm('bgm_station');
  m.setBgm('bgm_battle_toy'); // フェード開始
  m.setBgm('bgm_boss_toy');   // フェード中に再切替
  m.setBgm('bgm_awaken_toy'); // 覚醒相当の高速切替
  // 再生中は現行＋直前フェードアウトの最大2つ、古いものは破棄済み
  assert.ok(playing().length <= 2, String(playing().length));
  assert.equal(m.state().currentBgm, 'bgm_awaken_toy');
  assert.ok(m.state().bgmActive <= 2);
  // 停止で全て止まる
  m.stopBgm();
  assert.equal(playing().length, 0);
  assert.equal(m.state().bgmActive, 0);
});

test('BGM: ミュート・非表示がフェードアウト中にも適用される', () => {
  const { m } = manager();
  m.unlock();
  m.setBgm('bgm_map_toy');
  m.setBgm('bgm_elite_toy');
  m.setMuted(true);
  assert.ok(FakeAudio.instances.every(a => a.paused || a.volume === 0));
  m.setMuted(false);
  m.setVisible(false);
  assert.equal(playing().length, 0);
  m.setVisible(true);
  assert.equal(playing().length, 1); // 現行のみ再開
  assert.equal(m.state().currentBgm, 'bgm_elite_toy');
});

test('BGM: rundeckは冒険用BGMを維持する', () => {
  assert.equal(bgmForScene({ screen: 'rundeck' }), 'bgm_map_toy');
  assert.equal(bgmForScene({ screen: 'map' }), 'bgm_map_toy');
});

test('デッキ引継ぎ: ボス前編集→撤退帰還→次回出発に反映', () => {
  const p = createProfile();
  grantCards(p, ['toy_u01', 'toy_u01', 'toy_u01']);
  const run = createRun(p, { seed: 21 });
  const deckId = run.growthSnapshot.deckId;
  const nameBefore = getSavedDeck(p, deckId).name;
  const lawBefore = getSavedDeck(p, deckId).lawId;
  // 別デッキを作成（影響を受けないことの確認用）
  const other = createSavedDeck(p, run.leaderId,
    { name: '予備', cards: deckCardCounts(run.deck) });
  const otherBefore = structuredClone(other.cards);
  const mid = run.map.layers.flat().find(n => n.type === 'midboss');
  // ボス前編集を直接開くため位置を合わせる
  run.position = run.map.layers[mid.layer - 2][0].id;
  run.visited = [run.position];
  openBossPrep(run, mid.id);
  const edited = [...run.deck];
  edited[edited.findIndex(id => id !== 'toy_u01')] = 'toy_u01';
  bossPrepDeckEdit(p, run, edited);
  assert.deepEqual(getSavedDeck(p, deckId).cards, deckCardCounts(edited));
  assert.equal(getSavedDeck(p, deckId).name, nameBefore);
  assert.equal(getSavedDeck(p, deckId).lawId, lawBefore);
  assert.deepEqual(getSavedDeck(p, other.deckId).cards, otherBefore);
  // 祝福・呪いは引き継がない
  run.blessings = ['x']; run.curses = ['y'];
  retreat(run); finishReturn(p, run);
  assert.deepEqual(run.blessings, []); assert.deepEqual(run.curses, []);
  // セーブ往復後も次回出発デッキが編集後になる
  const restored = deserializeCheckpoint(serializeCheckpoint(p, null, null));
  const run2 = createRun(restored.profile, { seed: 22 });
  assert.deepEqual([...run2.deck].sort(), [...edited].sort());
});
