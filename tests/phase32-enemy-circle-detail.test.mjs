// Phase 32 敵魔法陣の再設置廃止・詳細パネル手札上表示
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Battle, createBattle } from '../src/engine/engine.js';
import { createDevProfile, buildDevBattleConfig }
  from '../src/dev/dev-core.js';

function devBattle(enemyId, opts = {}) {
  const cfg = buildDevBattleConfig(createDevProfile(), enemyId,
    { seed: 32, ...opts });
  return { cfg, b: createBattle(cfg) };
}

test('phase32: 敵魔法陣は破壊後、複数ターン経っても再設置されない', () => {
  for (const enemyId of ['lost-magic-creature', 'forbidden-giant',
    'forbidden-grimoire-guardian']) {
    const { b } = devBattle(enemyId);
    b.mulligan([]);
    assert.ok(b.magic[1].circles.length, enemyId);
    assert.equal(b._destroyCircle(1, 'test'), true);
    const ev = b.publicEvents.find(e =>
      e.type === 'magic_circle_destroyed' && e.side === 1);
    assert.equal(ev.respawnPending, false, enemyId);
    for (let i = 0; i < 4 && b.winner === null; i++) {
      b.apply({ type: 'endTurn' });
      assert.deepEqual(b.magic[1].circles, [], `${enemyId} turn ${i}`);
      assert.equal(b.magic[1].circleRespawnPending, false, enemyId);
    }
    assert.ok(!b.publicEvents.some(e =>
      e.source === 'enemy-circle-respawn'), enemyId);
  }
});

test('phase32: 旧セーブの再設置待ちは破壊済みとして移行し復活しない', () => {
  const { b } = devBattle('academy-guard');
  b.mulligan([]);
  b._destroyCircle(1, 'test');
  const old = b.serialize();
  old.magic[1].circleRespawnPending = true; // Phase 31以前の保存形式
  const restored = Battle.deserialize(old);
  assert.deepEqual(restored.magic[1].circles, []);
  assert.equal(restored.magic[1].circleRespawnPending, false);
  restored.apply({ type: 'endTurn' }); // 敵ターン開始
  assert.equal(restored.current, 1);
  assert.deepEqual(restored.magic[1].circles, []);
});

test('phase32: 覚醒前に破壊済みなら覚醒しても魔法陣は復活しない', () => {
  const { b } = devBattle('magic-final-boss');
  b.mulligan([]);
  b._destroyCircle(1, 'test');
  b.hp[1] = Math.floor(b.maxHp[1] / 2);
  b._resolve();
  assert.equal(b.enemyAwakeningState.awakened, true);
  assert.deepEqual(b.magic[1].circles, []);
  assert.ok(!b.publicEvents.some(e =>
    e.type === 'magic_circle_enhanced' &&
    e.source === 'enemy-awakening'));
});

test('phase32: プレイヤー側魔法陣の仕様は不変（破壊後、技能で再設置可）', () => {
  const { b } = devBattle('lost-magic-creature',
    { leaderId: 'magic-girl' });
  b.mulligan([]);
  assert.notEqual(b.magic[0].power, null);
  b.magic[0].power = b.magic[0].maxPower; // 展開コスト分の魔力を用意
  const install = () => b.legalActions(0).find(a =>
    a.type === 'leaderSkill' && a.target?.circleId === 'flame');
  assert.ok(install(), '魔法陣展開が合法手にある');
  b.apply(install());
  assert.deepEqual(b.magic[0].circles, [{ circleId: 'flame', level: 1 }]);
  assert.equal(b._destroyCircle(0, 'test'), true);
  assert.deepEqual(b.magic[0].circles, []);
  // 次の自分のターンに技能で再び設置できる（敵初期魔法陣とは別仕様）
  b.apply({ type: 'endTurn' });
  b.apply({ type: 'endTurn' });
  assert.equal(b.current, 0);
  b.magic[0].power = b.magic[0].maxPower;
  assert.ok(install());
  b.apply(install());
  assert.deepEqual(b.magic[0].circles, [{ circleId: 'flame', level: 1 }]);
});

test('phase32: 詳細パネルは手札上へ大きく表示し再設置表示を出さない', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(!app.includes('enemy-magic-circle-pending'));
  assert.ok(!app.includes('次の敵ターンに再設置'));
  assert.ok(!app.includes('次の敵ターン開始時に再設置される'));
  assert.ok(app.includes('detail-circle-wrap'));
  assert.ok(app.includes('敵の魔法陣'));
  // 手札上（bottom基準）・幅600設計座標・大きな文字
  assert.ok(css.includes('bottom:calc(var(--px)*252)'));
  assert.ok(css.includes('width:calc(var(--px)*600)'));
  assert.ok(css.includes('.detail-circle-wrap{display:flex'));
  assert.ok(css.includes('font-size:calc(var(--px)*20)'));
  assert.ok(css.includes('font-size:calc(var(--px)*16)'));
});
