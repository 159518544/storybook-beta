// Phase 04.1 ゲームバランス調整: 性能帯・費用・敵デッキLv・個体レベル保持
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCard, cardUpgradeTotalCost, performanceLevel,
  nextPerformanceLevel } from '../src/data/growth.js';
import { ENEMIES, getEnemy } from '../src/data/enemies.js';
import { Battle } from '../src/engine/engine.js';
import { createProfile, createRun, buildBattleConfig } from '../src/run/run.js';
import { planUpgrade } from '../src/ui/workshop.js';

// [cost, atk, hp] Lv1/Lv5/Lv10（仕様表）
const UNITS = {
  neu_u01: [[1,2,1],[1,2,2],[1,3,2]], neu_u02: [[2,3,2],[2,3,3],[2,4,3]],
  neu_u03: [[2,1,2],[2,1,3],[2,1,4]], neu_u04: [[3,3,3],[3,4,3],[3,5,3]],
  neu_u05: [[4,4,3],[4,5,3],[4,5,4]], neu_u06: [[2,1,3],[2,1,4],[2,1,5]],
  neu_u07: [[3,1,5],[3,1,6],[3,1,7]], neu_u08: [[5,3,4],[5,3,5],[5,4,5]],
  neu_u09: [[6,5,6],[6,5,7],[6,6,7]],
  toy_u01: [[1,2,1],[1,3,1],[1,4,1]], toy_u02: [[2,1,3],[2,1,4],[2,1,5]],
  toy_u03: [[2,2,1],[2,3,1],[2,3,2]], toy_u04: [[3,2,2],[3,2,3],[3,3,3]],
  toy_u05: [[3,2,3],[3,2,4],[3,2,5]], toy_u06: [[5,3,4],[5,3,5],[5,4,5]],
  toy_u08: [[5,2,6],[5,2,7],[5,2,8]], toy_u07: [[7,5,6],[7,5,7],[7,6,7]],
};
test('全ユニット17種: Lv1/5/10ステータスが仕様表どおり、基礎成長合計+2以内', () => {
  for (const [id, rows] of Object.entries(UNITS)) {
    [1, 5, 10].forEach((lv, i) => {
      const d = resolveCard(id, lv);
      assert.deepEqual([d.cost, d.atk, d.hp], rows[i], `${id} Lv${lv}`);
    });
    const a = resolveCard(id, 1), b = resolveCard(id, 10);
    assert.ok((b.atk - a.atk) + (b.hp - a.hp) <= 2, id);
  }
});
test('性能帯: Lv1-4=Lv1、Lv5-9=Lv5、Lv10=Lv10（境界Lv4/9含む）', () => {
  assert.deepEqual([1,4,5,9,10].map(performanceLevel), [1,1,5,5,10]);
  assert.equal(nextPerformanceLevel(1), 5);
  assert.equal(nextPerformanceLevel(5), 10);
  assert.equal(nextPerformanceLevel(10), null);
  for (const id of [...Object.keys(UNITS),
                    'neu_s01','neu_s02','neu_s03','neu_s04','neu_s05','neu_s06',
                    'toy_s01','toy_s02','toy_s03']) {
    const sig = lv => { const d = resolveCard(id, lv);
      return JSON.stringify([d.cost, d.atk, d.hp, d.effects, d.text]); };
    assert.equal(sig(4), sig(1), `${id} Lv4`);
    assert.equal(sig(9), sig(5), `${id} Lv9`);
  }
});
test('特殊能力成長: 仕様表どおり（例外からくり騎士は強化なし）', () => {
  const fx = (id, lv) => resolveCard(id, lv).effects;
  assert.equal(fx('neu_u08', 5)[0].value2, 0);
  assert.deepEqual([fx('neu_u08', 10)[0].value, fx('neu_u08', 10)[0].value2], [1, 1]);
  assert.match(resolveCard('neu_u08', 10).text, /\+1\/\+1/);
  assert.equal(fx('neu_u09', 10)[0].value, 5);
  assert.equal(fx('toy_u04', 10)[0].value, 2);
  assert.equal(fx('toy_u05', 5)[0].condition, 'allyCount>=3');
  assert.equal(fx('toy_u05', 10)[0].condition, 'allyCount>=2');
  assert.equal(fx('toy_u08', 10)[0].value, 3);
  assert.deepEqual([fx('toy_u07', 5)[0].value2, fx('toy_u07', 5)[1].value], [6, 3]);
  assert.deepEqual([fx('toy_u07', 10)[0].value2, fx('toy_u07', 10)[1].value], [6, 4]);
  assert.deepEqual(fx('toy_u06', 10), fx('toy_u06', 1));
  // スペル
  assert.deepEqual([1,5,10].map(lv => fx('neu_s01', lv)[0].value), [2,3,4]);
  assert.deepEqual([1,5,10].map(lv => fx('neu_s02', lv)[0].value), [2,2,3]);
  assert.deepEqual([1,5,10].map(lv => [fx('neu_s03', lv)[0].value, fx('neu_s03', lv)[0].value2]),
    [[2,2],[3,2],[3,3]]);
  assert.deepEqual([1,5,10].map(lv => fx('neu_s04', lv)[0].value), [4,5,6]);
  assert.deepEqual([1,5,10].map(lv => resolveCard('neu_s05', lv).cost), [3,3,2]);
  assert.deepEqual([1,5,10].map(lv => resolveCard('neu_s06', lv).cost), [3,3,2]);
  assert.deepEqual([1,5,10].map(lv => fx('toy_s01', lv)[0].value), [2,2,3]);
  assert.deepEqual([1,5,10].map(lv => [fx('toy_s02', lv)[0].value, fx('toy_s02', lv)[0].maxCost]),
    [[1,2],[1,2],[1,3]]); // 旧不一致解消: 体数1のまま上限コスト3
  assert.deepEqual([1,5,10].map(lv => [fx('toy_s03', lv)[0].value, fx('toy_s03', lv)[0].maxCost]),
    [[3,2],[3,2],[3,3]]);
  // 効果文一致（代表）
  assert.match(resolveCard('toy_s02', 10).text, /コスト3以下.*1体/);
  assert.match(resolveCard('toy_u05', 10).text, /2体以上/);
});
test('費用累計: Lv5 N75/R150/SR300/UR600、Lv10 300/600/1200/2400', () => {
  const rep = { N: 'neu_u01', R: 'neu_u08', SR: 'neu_u09', UR: 'toy_u07' };
  const lv5 = { N: 75, R: 150, SR: 300, UR: 600 };
  const lv10 = { N: 300, R: 600, SR: 1200, UR: 2400 };
  for (const [r, id] of Object.entries(rep)) {
    assert.equal(cardUpgradeTotalCost(id, 1, 5), lv5[r], r);
    assert.equal(cardUpgradeTotalCost(id, 1, 10), lv10[r], r);
  }
});
test('次の性能成長Lvへの一括強化プレビュー（無消費）', () => {
  const p1 = planUpgrade({ cardId: 'neu_u01', fromLevel: 1, mode: 'next',
    materials: 1000, unlocked: true });
  assert.equal(p1.toLevel, 5); assert.equal(p1.cost, 75); assert.ok(p1.ok);
  const p2 = planUpgrade({ cardId: 'neu_u01', fromLevel: 7, mode: 'next',
    materials: 1000, unlocked: true });
  assert.equal(p2.toLevel, 10);
  assert.equal(p2.cost, cardUpgradeTotalCost('neu_u01', 7, 10));
  const poor = planUpgrade({ cardId: 'neu_u01', fromLevel: 1, mode: 'next',
    materials: 74, unlocked: true });
  assert.equal(poor.ok, false); assert.equal(poor.reason, 'not-enough-materials');
});
test('敵デッキLv配分: 通常0・強敵6・中ボス10・最終20枚がLv5', () => {
  const want = { normal: 0, elite: 6, midboss: 10, finalboss: 20 };
  for (const e of ENEMIES) {
    assert.equal(e.deck.length, 20, e.enemyId);
    assert.equal(e.deckLevels.length, 20, e.enemyId);
    assert.equal(e.deckLevels.filter(lv => lv === 5).length, want[e.kind], e.enemyId);
    assert.ok(e.deckLevels.every(lv => lv === 1 || lv === 5), e.enemyId);
  }
});
test('個体レベル: 同一ID混在・召喚/破壊/再召喚/バウンス/保存復元で維持', () => {
  const deck = Array(20).fill('toy_u03'); // ぜんまい人形（破壊時トークン）
  const b = new Battle({ seed: 3, shuffle: false, deckSize: 20, maxCopies: null,
    decks: [deck, deck],
    deckLevels: [deck.map((_, i) => i % 2 ? 5 : 1), deck.map(() => 5)] });
  b.mulligan([]);
  // 手札レベルが混在し、観測は自手札のみ（敵手札レベル非公開）
  const obs = b.observation(0);
  assert.ok(obs.self.handLevels.includes(1) && obs.self.handLevels.includes(5));
  assert.ok(!('handLevels' in obs.opponent) && !('hand' in obs.opponent));
  // 保存復元で維持
  const c = Battle.deserialize(b.serialize());
  assert.deepEqual(c.handCardLevels, b.handCardLevels);
  assert.deepEqual(c.deckCardLevels, b.deckCardLevels);
  // Lv5個体を召喚 → 3/1、破壊→墓地レベル維持→再召喚で3/1
  b.mana[0] = 8;
  const idx = b.hand[0].findIndex((id, i) => b.handCardLevels[0][i] === 5);
  b.apply({ type: 'play', handIndex: idx, target: null });
  const unit = b.board[0].find(u => u.cardId === 'toy_u03');
  assert.equal(unit.level, 5); assert.deepEqual([unit.atk, unit.hp], [3, 1]);
  unit.hp = 0; b._resolve();
  const grave = b.graveyardInstances[0].find(g => g.cardId === 'toy_u03');
  assert.equal(grave.level, 5);
  const revived = b._resurrectInstance(0, grave.uid, 'test');
  assert.equal(revived.level, 5); assert.deepEqual([revived.atk, revived.hp], [3, 1]);
  // バウンスで手札レベル維持
  b._applyEffect(1, { trigger: 'onPlay', target: 'enemyUnit', effect: 'bounce',
    value: 0, value2: 0 }, { side: 0, uid: revived.uid }, null, 'neu_s06');
  const hi = b.hand[0].lastIndexOf('toy_u03');
  assert.equal(b.handCardLevels[0][hi], 5);
  // 改変（レベル多重集合不一致）は拒否
  b.mana[0] = b.maxMana[0];
  const s = b.serialize(); s.handCardLevels[0][0] = 10;
  assert.throws(() => Battle.deserialize(s), /conservation/);
});
test('プレイヤー育成と敵レベル分離: buildBattleConfig', () => {
  const profile = createProfile();
  profile.cardLevels = { neu_u01: 10 };
  const run = createRun(profile, { seed: 5 });
  const node = run.map.layers.flat().find(n => n.type === 'finalboss');
  const cfg = buildBattleConfig(profile, run, node, 1);
  assert.ok(cfg.deckLevels[1].every(lv => lv === 5));
  cfg.decks[0].forEach((id, i) =>
    assert.equal(cfg.deckLevels[0][i], id === 'neu_u01' ? 10 : 1));
  assert.equal(getEnemy('forgotten-doll-girl').deckLevels.filter(lv => lv === 5).length, 20);
});
test('トークンは恒久強化対象外・性能従来', () => {
  for (const lv of [1, 5, 10]) {
    const a = resolveCard('toy_t01', lv), b = resolveCard('toy_t02', lv);
    assert.deepEqual([a.cost, a.atk, a.hp], [0, 1, 1]);
    assert.deepEqual([b.cost, b.atk, b.hp, b.keywords], [0, 1, 3, ['guard']]);
  }
});
