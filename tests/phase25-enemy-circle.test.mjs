// Phase 25 敵魔法陣・魔力表示条件
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Battle, createBattle } from '../src/engine/engine.js';
import { MAGIC_ENEMIES } from '../src/data/enemies.js';
import { resolveLeader } from '../src/data/growth.js';
import { createDevProfile, buildDevBattleConfig }
  from '../src/dev/dev-core.js';

const EXPECT = {
  'lost-magic-creature': 'flame', 'runaway-student': 'flame',
  'academy-guard': 'flame', 'forgotten-chant-spirit': 'flame',
  'forbidden-giant': 'healing', 'forbidden-witch': 'flame',
  'forbidden-grimoire-guardian': 'healing', 'magic-final-boss': 'knowledge',
};
function devBattle(enemyId, opts = {}) {
  const cfg = buildDevBattleConfig(createDevProfile(), enemyId,
    { seed: 25, ...opts });
  return { cfg, b: createBattle(cfg) };
}
function setHand(b, side, ids) {
  b.hand[side] = [...ids];
  b.handCardLevels[side] = ids.map(() => 1);
  b.handGenerated[side] = ids.map(() => false);
  b.handCostDelta[side] = ids.map(() => 0);
}

test('phase25: 敵8種の初期魔法陣・魔力ゲージなし・常時設置', () => {
  for (const e of MAGIC_ENEMIES) {
    assert.equal(e.initialCircle, EXPECT[e.enemyId], e.enemyId);
    assert.equal(e.usesMagicGauge, false, e.enemyId);
    assert.equal(e.usesMagicCircle, true, e.enemyId);
    const { cfg, b } = devBattle(e.enemyId);
    assert.equal(cfg.leaders[1].magicPower, undefined, e.enemyId);
    assert.deepEqual(cfg.enemyCircle,
      { circleId: EXPECT[e.enemyId], side: 1, level: 1 });
    // マリガン中から設置済み（戦闘開始時から常時表示）
    assert.deepEqual(b.magic[1].circles[0],
      { circleId: EXPECT[e.enemyId], level: 1 }, e.enemyId);
    assert.equal(b.magic[1].power, null, e.enemyId);
    b.mulligan([]);
    assert.deepEqual(b.magic[1].circles[0],
      { circleId: EXPECT[e.enemyId], level: 1 }, e.enemyId);
    // 保存・復元で維持、改変は拒否
    const restored = Battle.deserialize(b.serialize());
    assert.deepEqual(restored.magic[1].circles, b.magic[1].circles);
    const bad = b.serialize();
    bad.enemyCircle = { circleId: 'amplification', side: 1, level: 1 };
    assert.throws(() => Battle.deserialize(bad), /enemyCircle/);
    // 旧セーブ（enemyCircle欠落）は config から補完
    const old = b.serialize();
    delete old.enemyCircle;
    assert.deepEqual(Battle.deserialize(old).enemyCircle, cfg.enemyCircle);
  }
});

test('phase25: 炎=スペルダメージ+1 / 癒し=終了時HP2 / 知識=初回スペルドロー', () => {
  // 炎: 敵スペル2ダメージ→3
  {
    const { b } = devBattle('lost-magic-creature');
    b.mulligan([]); b.apply({ type: 'endTurn' }); // 敵ターン
    assert.equal(b.current, 1);
    const unit = b._makeUnit(0, 'neu_u02',
      { token: false, deckOrigin: true, generated: false, source: 'test' });
    b.board[0].push(unit);
    setHand(b, 1, ['mgc_n05']); b.mana[1] = 8;
    const hpBefore = unit.hp;
    const act = b.legalActions(1).find(a => a.type === 'play');
    b.apply(act);
    assert.equal(hpBefore - unit.hp, 3);
    assert.ok(b.publicEvents.some(e =>
      e.type === 'magic_circle_trigger' && e.circleId === 'flame' &&
      e.amount === 1));
  }
  // 癒し: 敵ターン終了時HP2回復（魔力ゲージなしでも発動）
  {
    const { b } = devBattle('forbidden-giant');
    b.mulligan([]); b.apply({ type: 'endTurn' });
    b.hp[1] -= 5;
    b.apply({ type: 'endTurn' });
    assert.equal(b.hp[1], b.maxHp[1] - 3);
    assert.ok(b.publicEvents.some(e =>
      e.type === 'magic_circle_trigger' && e.circleId === 'healing'));
    assert.ok(b.publicEvents.some(e =>
      e.type === 'heal_leader' && e.source === 'magic-circle' &&
      e.amount === 2));
  }
  // 知識: 最初のスペルで1枚ドロー、2枚目では引かない
  {
    const { b } = devBattle('magic-final-boss');
    b.mulligan([]); b.apply({ type: 'endTurn' });
    setHand(b, 1, ['mgc_n08', 'mgc_n08']); b.mana[1] = 8;
    const deckBefore = b.deck[1].length;
    b.apply(b.legalActions(1).find(a => a.type === 'play'));
    assert.equal(b.deck[1].length, deckBefore - 1);
    b.apply(b.legalActions(1).find(a => a.type === 'play'));
    assert.equal(b.deck[1].length, deckBefore - 1);
  }
});

test('phase25/32: 破壊後は再設置しない・破壊前は強化可能', () => {
  const { b } = devBattle('lost-magic-creature');
  b.mulligan([]);
  // 破壊前はカードによる強化が可能（敵自身の強化効果）
  assert.equal(b._enhanceCircle(1, false, 'test'), true);
  assert.equal(b.magic[1].circles[0].level, 2);
  assert.equal(b._destroyCircle(1, 'test'), true);
  assert.deepEqual(b.magic[1].circles, []);
  assert.equal(b.magic[1].circleRespawnPending, false);
  // 保存・復元でも復活しない。型不正は拒否
  const restored = Battle.deserialize(b.serialize());
  assert.deepEqual(restored.magic[1].circles, []);
  const bad = b.serialize();
  bad.magic[1].circleRespawnPending = 'yes';
  assert.throws(() => Battle.deserialize(bad), /circleRespawnPending/);
  // 次の敵ターン開始時も再設置されない（Phase 32）
  b.apply({ type: 'endTurn' });
  assert.equal(b.current, 1);
  assert.deepEqual(b.magic[1].circles, []);
  assert.ok(!b.publicEvents.some(e =>
    e.type === 'magic_circle_installed' &&
    e.source === 'enemy-circle-respawn'));
});

test('phase25/32: 最終ボス覚醒で知識Lv2（ドロー2）・破壊後は復活しない', () => {
  const { b } = devBattle('magic-final-boss');
  b.mulligan([]);
  b.hp[1] = Math.floor(b.maxHp[1] / 2);
  b._resolve();
  assert.equal(b.enemyAwakeningState.awakened, true);
  assert.deepEqual(b.magic[1].circles, [{ circleId: 'knowledge', level: 2 }]);
  assert.ok(b.publicEvents.some(e =>
    e.type === 'magic_circle_enhanced' && e.source === 'enemy-awakening'));
  // 覚醒後ドロー2枚
  b.apply({ type: 'endTurn' });
  setHand(b, 1, ['mgc_n08']); b.mana[1] = 8;
  const deckBefore = b.deck[1].length;
  b.apply(b.legalActions(1).find(a => a.type === 'play'));
  assert.equal(b.deck[1].length, deckBefore - 2);
  // 破壊後は敵ターンが来ても再設置されない（Phase 32）
  b._destroyCircle(1, 'test');
  b.apply({ type: 'endTurn' }); // プレイヤーターン
  b.apply({ type: 'endTurn' }); // 敵ターン開始
  assert.deepEqual(b.magic[1].circles, []);
});

test('phase25: 魔力表示条件（UI）と演出省略時も効果処理', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  // 空詠唱枠・自分の魔法陣は魔法リーダー（powerあり）のみ
  assert.ok(app.includes("magic?.power !== null && magic?.power !== undefined"));
  assert.ok(app.includes('enemy-magic-circle'));
  assert.ok(app.includes('circle-triggered'));
  assert.ok(app.includes("case 'magic_circle_trigger':"));
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  // 演出はエンジンイベント再生のみ。エンジン単体（演出なし）で効果が完結する
  const { b } = devBattle('forbidden-grimoire-guardian');
  b.mulligan([]);
  b.apply({ type: 'endTurn' });
  b.hp[1] -= 4;
  b.apply({ type: 'endTurn' });
  assert.equal(b.hp[1], b.maxHp[1] - 2);
  // おもちゃ敵には初期魔法陣なし・魔力なし
  const toy = devBattle('lost-paper-soldier');
  assert.equal(toy.cfg.enemyCircle, null);
  assert.deepEqual(toy.b.magic[1].circles, []);
  assert.equal(toy.b.magic[0].power, null);
  // 魔法リーダー使用時は自分の魔力あり
  const magicLeader = buildDevBattleConfig(createDevProfile(),
    'lost-magic-creature', { seed: 1, leaderId: 'magic-girl' });
  const mb = createBattle(magicLeader);
  assert.notEqual(mb.magic[0].power, null);
});
