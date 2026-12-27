// Phase 04.2: 人形合成＋敵戦闘AI改善＋toy_u08初回限定廃止
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { getCard, getLeader, CARD_MAP } from '../src/data/cards.js';
import { ENEMIES, BOSS_PUBLIC_INFO, ENEMY_TACTICS } from '../src/data/enemies.js';
import { COLLECTIBLE_CARD_IDS, TOKEN_IDS } from '../src/data/run-masters.js';
import { cardObtainMethod } from '../src/data/library.js';
import { CARD_ART } from '../src/data/assets.js';
import { Battle, createBattle } from '../src/engine/engine.js';
import {
  chooseAction, chooseActionLegacy, chooseActionWithStats, scoreAction,
} from '../src/ai/rule-agent.js';
import { planAnimationSteps } from '../src/ui/animation-manager.js';
import {
  createProfile, createRun, availableNodes, completeBattle, grantCards,
  serializeProfile, deserializeProfile, openChest, restChoice,
  applyEventChoice,
} from '../src/run/run.js';
import { EVENTS } from '../src/data/run-masters.js';

const unit = (b, cardId, over = {}) => {
  const c = getCard(cardId);
  return { uid: b.nextUid++, cardId, level: 1, atk: c.atk, hp: c.hp,
    maxHp: c.hp, keywords: [...c.keywords], attacked: false,
    summonedTurn: 0, token: !!c.token, deckOrigin: !c.token,
    generated: !!c.token, source: null, ...over };
};
// 敵ターン開始直前の局面を作り、endTurn で敵ターン開始処理を走らせる
function fusionBattle(enemyLeader = 'windup-playmate', cfg = {}) {
  const b = createBattle({ seed: 11, shuffle: false,
    leaders: [getLeader('traveler'), getLeader(enemyLeader)], ...cfg });
  b.apply({ type: 'mulligan', indices: [] });
  return b;
}
function toEnemyTurn(b) { b.apply({ type: 'endTurn' }); assert.equal(b.current, 1); }

// ---------- 人形合成 ----------
test('04.2 合成: 小型人形2体で合体人形3/3・即時攻撃が誕生し同ターン攻撃可能', () => {
  const b = fusionBattle();
  b.board[1] = [unit(b, 'toy_t01'), unit(b, 'toy_t01')];
  assert.ok(b.announcements().some(a => a.text?.includes('人形合成')));
  toEnemyTurn(b);
  assert.equal(b.board[1].length, 1);
  const fused = b.board[1][0];
  assert.equal(fused.cardId, 'toy_t03');
  assert.equal(fused.atk, 3); assert.equal(fused.hp, 3);
  assert.ok(fused.keywords.includes('rush'));
  const legal = b.legalActions(1);
  assert.ok(legal.some(a => a.type === 'attack' && a.uid === fused.uid),
    '疾走（即時攻撃）で召喚ターンから攻撃できる');
  const ev = b.publicEvents.find(e => e.type === 'doll_fusion');
  assert.ok(ev && ev.materialUids.length === 2 && ev.uid === fused.uid);
});

test('04.2 合成: 0体・1体では発動せず、4体でも1ターン最大1回', () => {
  for (const n of [0, 1]) {
    const b = fusionBattle();
    b.board[1] = Array.from({ length: n }, () => unit(b, 'toy_t01'));
    toEnemyTurn(b);
    assert.equal(b.board[1].filter(u => u.cardId === 'toy_t03').length, 0);
  }
  const b = fusionBattle();
  b.board[1] = Array.from({ length: 4 }, () => unit(b, 'toy_t01'));
  toEnemyTurn(b);
  assert.equal(b.board[1].filter(u => u.cardId === 'toy_t03').length, 1);
  assert.equal(b.board[1].filter(u => u.cardId === 'toy_t01').length, 2);
  assert.equal(b.publicEvents.filter(e => e.type === 'doll_fusion').length, 1);
});

test('04.2 合成: 盤面5体でも可能で合成後は4体、素材は盤面順の先頭2体', () => {
  const b = fusionBattle();
  const dolls = [unit(b, 'toy_t01'), unit(b, 'toy_t01'), unit(b, 'toy_t01')];
  b.board[1] = [unit(b, 'toy_u01'), dolls[0], unit(b, 'toy_u02'), dolls[1], dolls[2]];
  toEnemyTurn(b);
  assert.equal(b.board[1].length, 4);
  const ev = b.publicEvents.find(e => e.type === 'doll_fusion');
  assert.deepEqual(ev.materialUids, [dolls[0].uid, dolls[1].uid]);
  assert.ok(b.board[1].some(u => u.uid === dolls[2].uid));
});

test('04.2 合成: 除外は破壊扱いにしない（効果・累計・ゲージ・墓地なし）', () => {
  const b = fusionBattle();
  b.board[1] = [unit(b, 'toy_t01', { atk: 4, hp: 1, maxHp: 5 }),
                unit(b, 'toy_t01', { atk: 1, hp: 1 })];
  const destroyedBefore = b.destroyedCount[1];
  const graveBefore = b.graveyard[1].length;
  toEnemyTurn(b);
  const fused = b.board[1].find(u => u.cardId === 'toy_t03');
  assert.equal(fused.atk, 3); assert.equal(fused.hp, 3); // 強化・損傷を引き継がない
  assert.equal(b.destroyedCount[1], destroyedBefore);
  assert.equal(b.graveyard[1].length, graveBefore);
  assert.equal(b.gauge[1], 0);
  assert.equal(b.publicEvents.filter(e => e.type === 'unit_died').length, 0);
  assert.equal(b.publicEvents.filter(e =>
    e.type === 'token_vanished' && e.reason === 'fusion').length, 2);
  assert.equal(b.ledger.vanished.filter(v => v.reason === 'fusion').length, 2);
});

test('04.2 合成: プレイヤー側では自動合成しない', () => {
  const b = fusionBattle();
  b.board[0] = [unit(b, 'toy_t01'), unit(b, 'toy_t01')];
  b.apply({ type: 'endTurn' }); // 敵ターン（敵盤面に人形なし）
  b.apply({ type: 'endTurn' }); // プレイヤーターン開始
  assert.equal(b.current, 0);
  assert.equal(b.board[0].filter(u => u.cardId === 'toy_t01').length, 2);
  assert.equal(b.board[0].filter(u => u.cardId === 'toy_t03').length, 0);
});

test('04.2 合成: 最終ボスは再召喚→覚醒→人形合成の順で、素材はターン開始時点のみ', () => {
  const b = fusionBattle('forgotten-doll-girl', { boss: { kind: 'final' } });
  b.board[1] = [unit(b, 'toy_t01'), unit(b, 'toy_t01')];
  b.graveyard[1] = ['toy_u01'];
  b.graveyardInstances[1] = [{ uid: b.nextUid++, cardId: 'toy_u01', order: 0 }];
  b.ownTurns[1] = 3; // 次の敵ターンが4ターン目（再召喚）
  b.bossState.awakeningReserved = true;
  toEnemyTurn(b);
  const types = b.publicEvents.map(e => e.type);
  const iResummon = types.lastIndexOf('summon');
  const iAwaken = types.indexOf('boss_awakening');
  const iFusion = types.indexOf('doll_fusion');
  assert.ok(iAwaken >= 0 && iFusion > iAwaken, '覚醒の後に合成');
  assert.ok(b.board[1].some(u => u.cardId === 'toy_u01'), '再召喚されている');
  const fused = b.board[1].find(u => u.cardId === 'toy_t03');
  assert.equal(fused.atk, 3); assert.equal(fused.hp, 3);
  // 覚醒で召喚されたクマは強化済み2/5、合体人形は基礎3/3
  for (const bear of b.board[1].filter(u => u.cardId === 'toy_t02')) {
    assert.equal(bear.atk, 2); assert.equal(bear.hp, 5);
  }
});

test('04.2 合成: 保存・復元で fusionSide と合体人形が維持される', () => {
  const b = fusionBattle();
  b.board[1] = [unit(b, 'toy_t01'), unit(b, 'toy_t01')];
  toEnemyTurn(b);
  const restored = Battle.deserialize(b.serialize());
  assert.equal(restored.fusionSide, 1);
  assert.ok(restored.board[1].some(u => u.cardId === 'toy_t03'));
  assert.equal(restored.observation(1).fusionSide, 1);
});

test('04.2 合成: 合体人形は収集・抽選・編成対象外、仮イラスト登録済み', () => {
  const c = CARD_MAP.toy_t03;
  assert.equal(c.collectible, false);
  assert.equal(c.drawPool, false);
  assert.equal(c.token, true);
  assert.ok(!COLLECTIBLE_CARD_IDS.includes('toy_t03'));
  assert.ok(TOKEN_IDS.includes('toy_t03'));
  assert.equal(CARD_ART.toy_t03.file, 'assets/units/toy_t03.png');
  assert.equal(CARD_ART.toy_t03.status, 'provisional');
  assert.ok(existsSync(new URL('../assets/units/toy_t03.png', import.meta.url)));
  for (const e of ENEMIES) assert.match(e.text, /人形合成/);
  for (const id of ['plush-guardian', 'forgotten-doll-girl'])
    assert.ok(BOSS_PUBLIC_INFO[id].abilities.some(a => a.includes('人形合成')));
});

test('04.2 合成演出: doll-fusionステップ1件、省略モードでは演出なし', () => {
  const events = [
    { type: 'token_vanished', side: 1, uid: 10, cardId: 'toy_t01', reason: 'fusion' },
    { type: 'token_vanished', side: 1, uid: 11, cardId: 'toy_t01', reason: 'fusion' },
    { type: 'doll_fusion', side: 1, uid: 12, cardId: 'toy_t03', materialUids: [10, 11] },
    { type: 'summon', side: 1, uid: 12, cardId: 'toy_t03', token: true, source: 'doll-fusion' },
    { type: 'token_generated', side: 1, uid: 12, cardId: 'toy_t03', source: 'doll-fusion' },
  ];
  const steps = planAnimationSteps(events, { mode: 'normal',
    cardInfo: id => CARD_MAP[id] });
  assert.equal(steps.filter(s => s.kind === 'doll-fusion').length, 1);
  assert.deepEqual(steps[0].materialUids, [10, 11]);
  assert.deepEqual(planAnimationSteps(events, { mode: 'skip' }), []);
});

// ---------- 敵AI（テスト局面10件） ----------
function aiBattle(enemyLeader = 'windup-playmate') {
  const b = fusionBattle(enemyLeader);
  b.current = 1; b.phase = 'battle'; b.playerTurns = 6;
  b.ownTurns = [3, 3]; b.hand[1] = []; b.mana[1] = 0; b.maxMana[1] = 3;
  return b;
}
function runEnemyTurn(b, style = 'swarm', maxActions = 14) {
  const actions = [];
  for (let i = 0; i < maxActions && b.current === 1 && !b.winner; i++) {
    const legal = b.legalActions(1);
    const a = chooseAction(b.observation(1), legal, style);
    assert.ok(legal.some(x => JSON.stringify(x) === JSON.stringify(a)),
      `合法手のみ: ${JSON.stringify(a)}`);
    actions.push(a);
    b.apply(a);
    if (a.type === 'endTurn') break;
  }
  return actions;
}

test('04.2 AI局面1: 防壁1体を単独攻撃で破壊できる', () => {
  const b = aiBattle();
  b.board[1] = [unit(b, 'toy_u06')]; // 3/4防壁
  b.board[0] = [unit(b, 'toy_u02')]; // 1/3防壁
  const actions = runEnemyTurn(b);
  assert.equal(actions[0].type, 'attack');
  assert.equal(b.board[0].length, 0);
});

test('04.2 AI局面2: 防壁1体を複数ユニットで破壊できる（旧AIは終了していた）', () => {
  const b = aiBattle();
  b.board[1] = [unit(b, 'toy_u01'), unit(b, 'toy_t01')]; // 2/1 + 1/1
  b.board[0] = [unit(b, 'toy_u02')]; // 1/3防壁
  const obs = b.observation(1), legal = b.legalActions(1);
  // Phase 06.7 D案で1手評価も防壁突破を評価するようになり、
  // 旧AI（1手評価）でもターン終了ではなく攻撃を選ぶ
  assert.ok(legal.some(a => a.type === 'attack'));
  assert.equal(chooseActionLegacy(obs, legal, 'swarm').type, 'attack');
  assert.ok(scoreAction(obs, legal.find(a => a.type === 'attack'), 'swarm') > 0);
  const actions = runEnemyTurn(b);
  assert.ok(actions.filter(a => a.type === 'attack').length >= 2);
  assert.equal(b.board[0].length, 0, '集中攻撃で防壁を破壊');
});

test('04.2 AI局面3: スペルと通常攻撃を組み合わせて防壁を破壊できる', () => {
  const b = aiBattle();
  b.board[1] = [unit(b, 'toy_u01')]; // 2/1
  b.board[0] = [unit(b, 'toy_u02', { hp: 4, maxHp: 4 })]; // 1/4防壁
  b.hand[1] = ['neu_s01']; b.handCardLevels[1] = [1]; // 2ダメージ
  b.mana[1] = 3;
  runEnemyTurn(b);
  assert.equal(b.board[0].length, 0);
});

test('04.2 AI局面4: 味方を強化してから攻撃すると防壁を破壊できる', () => {
  const b = aiBattle();
  b.board[1] = [unit(b, 'toy_u01')]; // 2/1
  b.board[0] = [unit(b, 'toy_u02', { hp: 4, maxHp: 4 })]; // 1/4防壁
  b.hand[1] = ['neu_s03']; b.handCardLevels[1] = [1]; // +2/+2
  b.mana[1] = 3;
  const actions = runEnemyTurn(b);
  assert.equal(b.board[0].length, 0);
  assert.ok(actions.some(a => a.type === 'play'));
});

test('04.2 AI局面5: 防壁突破後にリーダーへの致死攻撃が可能になる', () => {
  const b = aiBattle('toy-train-conductor');
  b.hp[0] = 2;
  b.board[1] = [unit(b, 'toy_u06'), unit(b, 'neu_u02')]; // 3/4, 3/2
  b.board[0] = [unit(b, 'toy_u02')]; // 1/3防壁
  runEnemyTurn(b, 'aggro');
  assert.equal(b.winner, 1, '防壁を壊して致死攻撃まで実行');
});

test('04.2 AI局面6: 破壊時効果を持つ味方の攻撃が有効となる', () => {
  const b = aiBattle();
  b.board[1] = [unit(b, 'toy_u03')]; // 2/1 破壊時小型人形
  b.board[0] = [unit(b, 'toy_u02', { hp: 2, maxHp: 3 })]; // 1/2防壁
  const actions = runEnemyTurn(b);
  assert.equal(actions[0].type, 'attack');
  assert.equal(b.board[0].length, 0);
  assert.ok(b.board[1].some(u => u.cardId === 'toy_t01'),
    '破壊時効果で小型人形が残る');
});

test('04.2 AI局面7: からくり騎士の強化を利用した行動が可能になる', () => {
  const b = aiBattle('clockwork-knight-captain');
  const knight = unit(b, 'toy_u06'); // 3/4防壁・味方破壊時+1/+1
  b.board[1] = [knight, unit(b, 'toy_t01')];
  b.board[0] = [unit(b, 'neu_u07', { atk: 2, hp: 4, maxHp: 5 })]; // 2/4防壁
  runEnemyTurn(b, 'control');
  assert.equal(b.board[0].length, 0, '防壁を破壊');
  const after = b.board[1].find(u => u.uid === knight.uid);
  assert.ok(after && after.atk >= 4, `騎士が強化されている（atk=${after?.atk}）`);
});

test('04.2 AI局面8: 無理な攻撃より待機（合成素材保持）が有利なら終了する', () => {
  const b = aiBattle();
  b.board[1] = [unit(b, 'toy_t01'), unit(b, 'toy_t01')]; // 次ターン合成可能
  b.board[0] = [unit(b, 'neu_u07')]; // 1/5防壁
  const a = chooseAction(b.observation(1), b.legalActions(1), 'swarm');
  assert.equal(a.type, 'endTurn');
});

test('04.2 AI局面9: 非公開手札・山札順を変えても判断が変わらない', () => {
  const mk = () => {
    const b = aiBattle('clockwork-knight-captain');
    b.board[1] = [unit(b, 'toy_u01'), unit(b, 'toy_t01')];
    b.board[0] = [unit(b, 'toy_u02')];
    b.hand[1] = ['toy_s01']; b.handCardLevels[1] = [1];
    b.mana[1] = 4;
    return b;
  };
  const b1 = mk();
  const a1 = chooseAction(b1.observation(1), b1.legalActions(1), 'control');
  const b2 = mk();
  // 相手の非公開手札内容と山札順序だけを変更（枚数は同一）
  b2.hand[0] = b2.hand[0].map((h, i) =>
    ['neu_u09', 'neu_s02', 'toy_u07', 'neu_s06', 'toy_u08'][i % 5]);
  b2.deck[0] = [...b2.deck[0]].reverse();
  b2.deck[1] = [...b2.deck[1]].reverse();
  const a2 = chooseAction(b2.observation(1), b2.legalActions(1), 'control');
  assert.deepEqual(a2, a1);
});

test('04.2 AI局面10: 思考時間・ノード上限内で合法手を返す（最終ボス複雑局面）', () => {
  const b = aiBattle('forgotten-doll-girl');
  b.board[1] = [unit(b, 'toy_u06'), unit(b, 'toy_u03'), unit(b, 'toy_t01'),
                unit(b, 'toy_t01'), unit(b, 'toy_u05')];
  b.board[0] = [unit(b, 'neu_u07'), unit(b, 'neu_u02'), unit(b, 'neu_u04'),
                unit(b, 'neu_u06'), unit(b, 'neu_u01')];
  b.hand[1] = ['toy_s01', 'toy_u01', 'neu_s01', 'toy_u03', 'neu_s03'];
  b.handCardLevels[1] = [1, 1, 1, 1, 1];
  b.mana[1] = 8; b.maxMana[1] = 8;
  const legal = b.legalActions(1);
  const { action, stats } = chooseActionWithStats(
    b.observation(1), legal, 'control');
  assert.ok(legal.some(x => JSON.stringify(x) === JSON.stringify(action)));
  assert.ok(stats.nodes <= stats.nodeLimit + 64, `nodes=${stats.nodes}`);
  assert.ok(stats.elapsedMs < 1000, `elapsed=${stats.elapsedMs}ms`);
  assert.equal(stats.depth, ENEMY_TACTICS['forgotten-doll-girl'].depth);
});

test('04.2 AI: 探索は実戦状態・乱数を変更しない', () => {
  const b = aiBattle('clockwork-knight-captain');
  b.board[1] = [unit(b, 'toy_u01'), unit(b, 'toy_t01')];
  b.board[0] = [unit(b, 'toy_u02')];
  b.hand[1] = ['toy_s01']; b.handCardLevels[1] = [1];
  b.mana[1] = 4;
  const before = JSON.stringify(b.serialize());
  chooseAction(b.observation(1), b.legalActions(1), 'control');
  assert.equal(JSON.stringify(b.serialize()), before);
});

// ---------- toy_u08 初回限定廃止 ----------
function advanceToMidboss(p, run) {
  const order = ['event', 'rest', 'chest', 'battle', 'elite'];
  for (let step = 0; step < 6; step++) {
    const nodes = availableNodes(run);
    const mid = nodes.find(n => n.type === 'midboss');
    if (mid) return mid;
    const next = [...nodes].sort((a, b) =>
      order.indexOf(a.type) - order.indexOf(b.type))[0];
    if (!next) break;
    if (['battle', 'elite'].includes(next.type))
      completeBattle(p, run, next.id, { winner: 'player', endHp: 20 });
    else if (next.type === 'chest') openChest(p, run, next.id);
    else if (next.type === 'rest') restChoice(p, run, next.id, 'heal');
    else if (next.type === 'event') {
      const ev = EVENTS.find(e => e.eventId === next.eventId);
      const choice = ev.choices.find(c => ['leave', 'watch'].includes(c.id));
      applyEventChoice(p, run, next.id, choice.id);
    }
  }
  throw new Error('midboss not reached');
}

test('04.2 toy_u08: 説明・図鑑から初回限定表記が消えている', () => {
  assert.doesNotMatch(CARD_MAP.toy_u08.text, /初回限定/);
  assert.equal(CARD_MAP.toy_u08.bossReward, true);
  assert.match(cardObtainMethod(CARD_MAP.toy_u08), /撃破のたびに獲得/);
  assert.equal(CARD_MAP.toy_u08.special, undefined);
});

test('04.2 toy_u08: 既存セーブで入手済みでも次回獲得でき、3枚・上限変換まで共通処理', () => {
  const p = createProfile();
  grantCards(p, ['toy_u08']);
  p.flags.midbossFirst = true; // 旧セーブ相当（入手済み）
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(restored.ownedCardCounts.toy_u08, 1);
  // 2枚目・3枚目・4枚目変換（SR=100）
  const kinds = [];
  for (let i = 0; i < 3; i++) {
    const [r] = grantCards(restored, ['toy_u08']);
    kinds.push(r.kind);
    if (r.kind === 'converted') assert.equal(r.materials, 100);
  }
  assert.deepEqual(kinds, ['second', 'third', 'converted']);
  assert.equal(restored.ownedCardCounts.toy_u08, 3);
});

test('04.2 toy_u08: 中ボス撃破のたびに獲得し二重付与はしない', () => {
  const p = createProfile();
  const seen = [];
  for (let runNo = 0; runNo < 4; runNo++) {
    const run = createRun(p, { seed: 300 + runNo });
    const mid = advanceToMidboss(p, run);
    const result = completeBattle(p, run, mid.id,
      { winner: 'player', endHp: 20 });
    assert.equal(result.fixedRewards.length, 1);
    seen.push(result.fixedRewards[0].kind);
    // 同一ノードの再完了は不可（二重付与防止）
    assert.throws(() =>
      completeBattle(p, run, mid.id, { winner: 'player', endHp: 20 }));
  }
  assert.deepEqual(seen, ['new', 'second', 'third', 'converted']);
  assert.equal(p.ownedCardCounts.toy_u08, 3);
});
