// Phase 24 魔法の国ルート・敵デッキ・最終ボス仕様
import test from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from '../src/engine/engine.js';
import { MAGIC_ENEMIES, ENEMY_MAP } from '../src/data/enemies.js';
import { CARD_MAP, isLimitedGachaCard } from '../src/data/cards.js';
import { generateMagicRoute, validateMagicRoute, enumerateMagicRoutes,
  planMagicRoute, magicRouteBattleCount } from '../src/data/magic-route.js';
import { createDevProfile, buildDevBattleConfig, simulateMagicRun }
  from '../src/dev/dev-core.js';

test('phase24: ルート生成条件（1000シード）', () => {
  const l1Seen = new Set(), l2Seen = new Set(), eliteSeen = new Set();
  for (let seed = 0; seed < 1000; seed++) {
    const route = generateMagicRoute(seed);
    const check = validateMagicRoute(route);
    assert.ok(check.ok, `${seed}: ${check.errors.join(';')}`);
    assert.equal(route.structure, '3-3-1-3-1');
    assert.equal(route.playable, true); // Phase26 おもちゃNormalクリア後に出発可能
    assert.deepEqual(route.layers.map(l => l.length), [3, 3, 1, 3, 1]);
    assert.ok(route.layers[0].every(n => n.type !== 'elite'));
    const routes = enumerateMagicRoutes(route);
    assert.ok(routes.some(r => r.every(n => n.type !== 'elite')));
    assert.ok(routes.some(r => r[1].type === 'rest')); // 中ボス前休憩
    assert.ok(routes.some(r => r[3].type === 'rest')); // 最終ボス前休憩
    for (const r of routes) {
      assert.equal(r.length, 5);
      const normals = r.filter(n => n.type === 'battle')
        .map(n => n.enemyId);
      for (let i = 1; i < normals.length; i++)
        assert.notEqual(normals[i], normals[i - 1]);
    }
    for (const n of route.layers[0])
      if (n.enemyId) l1Seen.add(n.enemyId);
    l2Seen.add(route.layers[1].find(n => n.type === 'battle').enemyId);
    for (const layer of [route.layers[1], route.layers[3]])
      eliteSeen.add(layer.find(n => n.type === 'elite').enemyId);
    // 方針別戦闘数: 安全2〜3 / バランス3〜4 / 戦闘重視最大5
    const safe = magicRouteBattleCount(planMagicRoute(route, 'safe'));
    const bal = magicRouteBattleCount(planMagicRoute(route, 'balance'));
    const bat = magicRouteBattleCount(planMagicRoute(route, 'battle'));
    assert.ok(safe >= 2 && safe <= 3, `safe ${safe}`);
    assert.ok(bal >= 3 && bal <= 4, `balance ${bal}`);
    assert.equal(bat, 5);
  }
  assert.deepEqual([...l1Seen].sort(),
    ['lost-magic-creature', 'runaway-student']);
  assert.deepEqual([...l2Seen].sort(),
    ['academy-guard', 'forgotten-chant-spirit']);
  assert.equal(eliteSeen.size, 2);
  // 同一シード再現性
  assert.deepEqual(generateMagicRoute(42), generateMagicRoute(42));
});

test('phase24: 敵8種の正式名・HP・デッキ・Lv配分・魔力使用可否', () => {
  const expect = [
    ['lost-magic-creature', '迷子の魔法生物', 16, { 1: 20 }],
    ['runaway-student', '暴走した学院生', 18, { 1: 20 }],
    ['academy-guard', '魔導学院の警備兵', 20, { 1: 20 }],
    ['forgotten-chant-spirit', '忘れられた詠唱精霊', 20, { 1: 20 }],
    ['forbidden-giant', '禁忌の魔導巨兵', 26, { 5: 20 }],
    ['forbidden-witch', '禁術に溺れた魔女', 24, { 5: 20 }],
    ['forbidden-grimoire-guardian', '禁書の守護者・グリモア', 30,
      { 1: 5, 5: 10, 10: 5 }],
    ['magic-final-boss', '天才魔法少女', 36, { 5: 10, 10: 10 }],
  ];
  assert.equal(MAGIC_ENEMIES.length, 8);
  for (const [id, name, hp, dist] of expect) {
    const e = ENEMY_MAP[id];
    assert.deepEqual([e.name, e.maxHp], [name, hp], id);
    assert.equal(e.deck.length, 20, id);
    const counts = {};
    for (const cardId of e.deck) {
      counts[cardId] = (counts[cardId] || 0) + 1;
      const c = CARD_MAP[cardId];
      assert.ok(['magic', 'neutral'].includes(c.faction), `${id} ${cardId}`);
      assert.ok(!c.token && !isLimitedGachaCard(cardId),
        `${id} ${cardId} 限定・生成専用は入れない`);
    }
    assert.ok(Math.max(...Object.values(counts)) <= 3, id);
    const got = {};
    for (const lv of e.deckLevels) got[lv] = (got[lv] || 0) + 1;
    assert.deepEqual(got, dist, id);
    // Phase 25: 魔力連鎖・詠唱・初期魔法陣は全敵、魔力ゲージは敵なし
    assert.equal(e.usesChain, true, id);
    assert.equal(e.usesChant, true, id);
    assert.equal(e.usesMagicGauge, false, id);
    assert.equal(e.usesMagicCircle, true, id);
    const cfg = buildDevBattleConfig(createDevProfile(), id, { seed: 1 });
    assert.equal(!!cfg.leaders[1].magicPower, false, id);
    assert.equal(cfg.leaders[1].active?.effect === 'installMagicCircle',
      false, id);
    assert.equal(cfg.enemyCircle?.circleId, e.initialCircle, id);
  }
  // 迷子の魔法生物はユーザー確定デッキ
  const lost = ENEMY_MAP['lost-magic-creature'].deck;
  const count = id => lost.filter(x => x === id).length;
  assert.deepEqual(
    ['mgc_n01', 'mgc_n02', 'mgc_n03', 'neu_u01', 'neu_u03',
     'mgc_n05', 'mgc_n12', 'mgc_n06', 'mgc_n10'].map(count),
    [3, 3, 2, 3, 2, 2, 2, 2, 1]);
});

function finalBossBattle() {
  const cfg = buildDevBattleConfig(createDevProfile(), 'magic-final-boss',
    { seed: 24, leaderId: 'magic-girl', leaderLevel: 30 });
  const b = new Battle(cfg);
  b.mulligan([]);
  return b;
}

test('phase24: 覚醒で世界改変の詠唱を設置し自短縮・自即時発動対象外', () => {
  const b = finalBossBattle();
  assert.equal(b.enemyAwakeningState.awakened, false);
  b.hp[1] = Math.floor(b.maxHp[1] / 2);
  b._resolve();
  assert.equal(b.enemyAwakeningState.awakened, true);
  const entry = b.magic[1].chanting.find(c => c.cardId === 'mgc_t06');
  assert.ok(entry, '覚醒詠唱が設置される');
  assert.equal(entry.remaining, 3);
  assert.equal(entry.protectedFromOwnerShorten, true);
  assert.equal(entry.protectedFromOwnerInstant, true);
  // ボス自身の短縮は不発（残りターン不変）
  assert.equal(b._reduceChantEntry(1, entry, 1, 'mgc_r06'), false);
  assert.equal(entry.remaining, 3);
  // ボス自身の即時発動でも発動しない
  b._triggerAllChants(1, 'mgc_ur01');
  assert.ok(b.magic[1].chanting.some(c => c.cardId === 'mgc_t06'));
  // 保存・復元でフラグ維持、再設置しない
  const restored = Battle.deserialize(b.serialize());
  const rEntry = restored.magic[1].chanting
    .find(c => c.cardId === 'mgc_t06');
  assert.ok(rEntry && rEntry.protectedFromOwnerShorten &&
    rEntry.protectedFromOwnerInstant);
  assert.equal(restored.magic[1].chanting
    .filter(c => c.cardId === 'mgc_t06').length, 1);
  // 改変フラグ（型不正）は拒否
  const tampered = b.serialize();
  tampered.magic[1].chanting[0].protectedFromOwnerShorten = 'yes';
  assert.throws(() => Battle.deserialize(tampered), /chanting entry/);
});

test('phase24: 覚醒詠唱は相手の妨害（取消）では打ち消せる', () => {
  const b = finalBossBattle();
  b.hp[1] = Math.floor(b.maxHp[1] / 2);
  b._resolve();
  const entry = b.magic[1].chanting.find(c => c.cardId === 'mgc_t06');
  assert.ok(entry);
  b._cancelChantEntry(1, entry, 'mgc_sr04');
  assert.ok(!b.magic[1].chanting.some(c => c.cardId === 'mgc_t06'));
});

test('phase24: DEV魔法の国ラン通し（方針別・HP引継ぎ）', () => {
  const profile = createDevProfile();
  for (const policy of ['safe', 'balance', 'battle']) {
    const result = simulateMagicRun(profile,
      { seed: 3, policy, leaderLevel: 30 });
    assert.equal(result.structure, '3-3-1-3-1');
    assert.equal(result.route.length, 5);
    assert.ok(result.steps.length >= 1 && result.steps.length <= 5);
    assert.equal(typeof result.cleared, 'boolean');
  }
});
