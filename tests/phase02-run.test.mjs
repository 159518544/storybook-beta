// Phase 02 ラン層テスト（戦闘エンジンには依存しない）
import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, getEnemy } from '../src/data/enemies.js';
import {
  CARD_POOL, CARD_META, LIMITED_CARD_ID, TOKEN_IDS, REWARD_TABLE, CHEST_TABLE,
  BLESSINGS, CURSES, TEMP_BUFFS, EVENTS,
} from '../src/data/run-masters.js';
import {
  createProfile, generateMap, validateMap, createRun, availableNodes, enumerateRoutes,
  drawRewards, grantCards, completeBattle, openChest, getEventState,
  applyEventChoice, restChoice, validateDeckEdit, retreat, finishReturn,
  buildBattleConfig, serializeProfile, deserializeProfile,
  serializeRun, deserializeRun, planRoute,
} from '../src/run/run.js';
import { PythonRandom } from '../src/engine/rng.js';

// ---- 補助 ----
const nodeOfType = (run, type) =>
  availableNodes(run).find((n) => n.type === type);
const layerNode = (run, layer, type) =>
  run.map.layers[layer - 1].find((n) => n.type === type);

// イベントを何もせず通過する（forgotten-plushのみ選択肢IDがwatch）
function leaveEvent(profile, run) {
  const node = nodeOfType(run, 'event');
  const event = EVENTS.find((e) => e.eventId === node.eventId);
  const choice = event.choices.find((c) => c.id === 'leave' || c.id === 'watch');
  applyEventChoice(profile, run, node.id, choice.id);
}

// Phase 03.2 星座マップ対応: マス内容はランダム生成のため、
// 目的のマスが第1段階にあるシードを決定的に探す／汎用にマスを確定して進む。
function runWithAvailable(profile, type, startSeed = 1) {
  for (let seed = startSeed; seed < startSeed + 500; seed++) {
    const run = createRun(profile, { seed });
    if (nodeOfType(run, type)) return run;
  }
  throw new Error(`no seed with available ${type}`);
}
function settleGeneric(profile, run, node) {
  if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type))
    return completeBattle(profile, run, node.id,
      { winner: 'player', endHp: Math.max(1, Math.min(run.maxHp, run.hp)) });
  if (node.type === 'event') {
    const event = EVENTS.find((e) => e.eventId === node.eventId);
    const choice = event.choices.find((c) => c.id === 'leave' || c.id === 'watch');
    return applyEventChoice(profile, run, node.id, choice.id);
  }
  if (node.type === 'chest') return openChest(profile, run, node.id);
  if (node.type === 'rest') return restChoice(profile, run, node.id, 'heal');
  throw new Error(`cannot settle ${node.type}`);
}
function advanceToBoss(profile, run, bossType) {
  const order = ['event', 'rest', 'chest', 'battle', 'elite'];
  for (let step = 0; step < 6 && !nodeOfType(run, bossType); step++) {
    const candidates = [...availableNodes(run)]
      .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
    if (!candidates.length) break;
    settleGeneric(profile, run, candidates[0]);
  }
  return nodeOfType(run, bossType);
}

function runWithLinked(profile, firstType, secondType, startSeed = 1) {
  for (let seed = startSeed; seed < startSeed + 1000; seed++) {
    const run = createRun(profile, { seed });
    const first = availableNodes(run).find(n => n.type === firstType &&
      n.links.some(id => run.map.layers[1].find(m => m.id === id)?.type === secondType));
    if (first) return { run, first };
  }
  throw new Error(`no seed with ${firstType} -> ${secondType}`);
}
function runWithAvailableTypes(profile, types, startSeed = 1) {
  for (let seed = startSeed; seed < startSeed + 1000; seed++) {
    const run = createRun(profile, { seed });
    if (types.every(t => nodeOfType(run, t))) return run;
  }
  throw new Error(`no seed with ${types}`);
}
const advanceToMidboss = (profile, run) => advanceToBoss(profile, run, 'midboss');
const advanceToFinalboss = (profile, run) => advanceToBoss(profile, run, 'finalboss');
function clearRun(profile, seed) {
  const run = createRun(profile, { seed });
  const mid = advanceToMidboss(profile, run);
  completeBattle(profile, run, mid.id, { winner: 'player', endHp: 20 });
  const fin = advanceToFinalboss(profile, run);
  const result = completeBattle(profile, run, fin.id, { winner: 'player', endHp: 15 });
  return { run, result };
}

// ---- 敵マスター ----
test('敵7種: 種類・HP・デッキ20枚・同一3枚以内', () => {
  assert.equal(ENEMIES.length, 7);
  const kinds = ENEMIES.map((e) => e.kind).sort();
  assert.deepEqual(kinds, ['elite', 'elite', 'finalboss', 'midboss', 'normal', 'normal', 'normal']);
  const hp = Object.fromEntries(ENEMIES.map((e) => [e.name, e.maxHp]));
  assert.deepEqual(hp, {
    '迷子の紙兵': 14, 'ぬいぐるみの門番': 12, 'ぜんまいの遊び相手': 14,
    '玩具列車の車掌': 20, 'からくり騎士団長': 22,
    'ぬいぐるみの守護者': 18, '忘れられた人形の少女': 32,
  });
  for (const enemy of ENEMIES) {
    assert.equal(enemy.deck.length, 20, enemy.enemyId);
    const counts = {};
    for (const id of enemy.deck) {
      assert.ok(CARD_META[id], `${enemy.enemyId}: unknown card ${id}`);
      counts[id] = (counts[id] || 0) + 1;
      assert.ok(counts[id] <= 3, `${enemy.enemyId}: ${id} x${counts[id]}`);
    }
    assert.equal(getEnemy(enemy.enemyId), enemy);
  }
  assert.equal(getEnemy('plush-guardian').boss, 'mid');
  assert.equal(getEnemy('forgotten-doll-girl').boss, 'final');
  assert.throws(() => getEnemy('nope'));
});

// ---- マップ ----
test('マップ100シード: 星座構造15地点49ルート・両ボス必須・強敵回避・休憩保証', () => {
  // Phase 03.2: 旧マップの「通常/強敵回避経路・第1層固定構成」から
  // 星座マップの確定仕様（15地点・49ルート・中ボス第3/最終ボス第6固定）へ更新。
  for (let seed = 1; seed <= 100; seed++) {
    const map = generateMap(seed);
    const v = validateMap(map);
    assert.ok(v.ok, `seed ${seed}: ${v.errors.join('; ')}`);
    assert.equal(map.kind, 'constellation');
    assert.equal(1 + map.layers.flat().length, 15);
    assert.deepEqual(map.layers.map(l => l.length), [3, 3, 1, 3, 3, 1]);
    assert.deepEqual(map.layers[2].map((n) => n.type), ['midboss']);
    assert.deepEqual(map.layers[5].map((n) => n.type), ['finalboss']);
    assert.equal(v.routeCount, 49);
    assert.equal(v.hasEliteAvoidRoute, true, `seed ${seed}`);
    assert.equal(v.restAccess, true, `seed ${seed}`);
    const route = planRoute(map, { prefer: 'avoid' });
    assert.equal(route.length, 6);
    assert.ok(route.every((n) => n.type !== 'elite'), `seed ${seed}`);
    assert.equal(route[2].type, 'midboss');
    assert.equal(route[5].type, 'finalboss');
  }
});

test('マップ生成はシード決定的で、シードにより変化する', () => {
  assert.deepEqual(generateMap(42), generateMap(42));
  assert.deepEqual(generateMap('abc'), generateMap('abc'));
  const variants = new Set(
    Array.from({ length: 20 }, (_, i) => JSON.stringify(generateMap(i + 1).layers)));
  assert.ok(variants.size > 10);
});

test('壊れたマップはvalidateMapで拒否される', () => {
  const map = generateMap(7);
  const noMidboss = structuredClone(map);
  noMidboss.layers[2][0].type = 'event';
  noMidboss.layers[2][0].eventId = 'repair-shop';
  delete noMidboss.layers[2][0].enemyId;
  assert.equal(validateMap(noMidboss).ok, false);
  const deadEnd = structuredClone(map);
  deadEnd.layers[0][0].links = [];
  assert.equal(validateMap(deadEnd).ok, false);
  const skipLayer = structuredClone(map);
  skipLayer.layers[0][0].links = [map.layers[2][0].id];
  assert.equal(validateMap(skipLayer).ok, false);
});

// ---- プロフィール・ラン作成 ----
test('createProfile初期値とcreateRun', () => {
  const p = createProfile();
  assert.equal(p.unlockedCards.length, 16);
  assert.deepEqual(p.unlockedLeaders, ['traveler']);
  assert.deepEqual(p.unlockedLaws, []);
  assert.deepEqual(p.flags, { midbossFirst: false, finalbossFirst: false, upperCountry: false });
  assert.equal(p.coins, 20);
  assert.equal(p.materials, 0);
  assert.equal(p.deck.length, 25);
  assert.equal(p.leaderId, 'traveler');
  assert.equal(p.lawId, null);

  const run = createRun(p, { seed: 5 });
  assert.equal(run.hp, 30);
  assert.equal(run.maxHp, 30);
  assert.equal(run.position, null);
  assert.equal(run.status, 'active');
  assert.deepEqual(availableNodes(run).map((n) => n.layer), [1, 1, 1]);
  assert.throws(() => createRun(p, { seed: 5, leaderId: 'doll-girl' }), /not unlocked/);
  assert.throws(() => createRun(p, { seed: 5, lawId: 'endless-play' }), /not unlocked/);
});

// ---- 報酬抽選 ----
test('報酬表: 枚数と確率合計100', () => {
  assert.equal(REWARD_TABLE.normal.count, 1);
  assert.equal(REWARD_TABLE.elite.count, 2);
  assert.equal(REWARD_TABLE.midboss.count, 2);
  assert.equal(REWARD_TABLE.finalboss.count, 3);
  for (const table of [...Object.values(REWARD_TABLE), CHEST_TABLE]) {
    assert.equal(Object.values(table.rarity).reduce((a, b) => a + b, 0), 100);
    assert.equal(Object.values(table.faction).reduce((a, b) => a + b, 0), 100);
  }
  assert.equal(REWARD_TABLE.normal.rarity.UR, 0);
  assert.equal(REWARD_TABLE.finalboss.faction.toy, 100);
  assert.equal(CARD_POOL.length, 49);
});

test('drawRewards: 枚数・通常UR0・限定/トークン除外・最終ボスおもちゃ100%', () => {
  const rng = new PythonRandom(123);
  assert.equal(drawRewards('normal', rng).length, 1);
  assert.equal(drawRewards('elite', rng).length, 2);
  assert.equal(drawRewards('midboss', rng).length, 2);
  assert.equal(drawRewards('finalboss', rng).length, 3);
  assert.equal(drawRewards('chest', rng).length, 1);
  assert.equal(drawRewards('normal', rng, { extra: 1 }).length, 2);

  const poolIds = new Set(CARD_POOL.map((c) => c.cardId));
  for (let i = 0; i < 2000; i++) {
    const [id] = drawRewards('normal', rng);
    assert.ok(poolIds.has(id));
    assert.notEqual(CARD_META[id].rarity, 'UR');
    assert.notEqual(id, LIMITED_CARD_ID);
    assert.ok(!TOKEN_IDS.includes(id));
  }
  for (let i = 0; i < 500; i++) {
    for (const id of drawRewards('finalboss', rng)) {
      assert.equal(CARD_META[id].faction, 'toy');
      assert.notEqual(id, LIMITED_CARD_ID);
    }
    for (const id of drawRewards('elite', rng)) assert.ok(poolIds.has(id));
    for (const id of drawRewards('chest', rng)) {
      assert.notEqual(CARD_META[id].rarity, 'UR');
      assert.ok(poolIds.has(id));
    }
  }
  assert.throws(() => drawRewards('unknown', rng));
});

test('grantCards: 新規・2枚目・3枚目は所持、4枚目以降のみ素材変換 N10/R30/SR100/UR300', () => {
  const p = createProfile();
  const [fresh] = grantCards(p, ['toy_u07']);
  assert.equal(fresh.isNew, true);
  assert.equal(fresh.kind, 'new');
  assert.equal(fresh.ownedAfter, 1);
  assert.ok(p.unlockedCards.includes('toy_u07'));
  const cases = [['neu_u01', 10], ['neu_u08', 30], ['neu_u09', 100], ['toy_u07', 300]];
  grantCards(p, ['neu_u08', 'neu_u09']);
  for (const [id, materials] of cases) {
    // 所持上限3枚まで補充してから、4枚目の変換を確認する
    while ((p.ownedCardCounts[id] || 0) < 3) grantCards(p, [id]);
    const before = p.materials;
    const [r] = grantCards(p, [id]);
    assert.equal(r.isNew, false);
    assert.equal(r.kind, 'converted');
    assert.equal(r.ownedAfter, 3);
    assert.equal(r.materials, materials);
    assert.equal(p.materials, before + materials);
  }
});

test('grantCards: 未解放カードは新規、トークン・不明IDは拒否', () => {
  const p = createProfile();
  const batch = grantCards(p, ['toy_u02', 'toy_u02']);
  assert.deepEqual(batch.map((r) => r.isNew), [true, false]);
  assert.deepEqual(batch.map((r) => r.kind), ['new', 'second']);
  assert.equal(batch[1].materials, 0);
  assert.equal(p.ownedCardCounts.toy_u02, 2);
  assert.throws(() => grantCards(p, ['toy_t01']), /token/);
  assert.throws(() => grantCards(p, ['nope']), /unknown/);
});

// ---- 戦闘完了 ----
test('completeBattle勝利: 報酬・金貨・HP引継ぎ・再完了拒否・進行', () => {
  const p = createProfile();
  const run = runWithAvailable(p, 'battle', 11);
  const battle = nodeOfType(run, 'battle');
  const result = completeBattle(p, run, battle.id, { winner: 'player', endHp: 18 });
  assert.equal(result.rewards.length, 1);
  assert.equal(result.coins, 6);
  assert.equal(p.coins, 26);
  assert.equal(run.hp, 18);
  assert.equal(result.runStatus, 'active');
  assert.throws(
    () => completeBattle(p, run, battle.id, { winner: 'player', endHp: 18 }),
    /already settled/);
  // 次候補はリンク先のみで、訪問済み第1層には戻れない
  const next = availableNodes(run);
  assert.ok(next.length > 0 && next.every((n) => n.layer === 2));
  const otherL1 = run.map.layers[0].find((n) => n.id !== battle.id);
  assert.throws(() => openChest(p, run, otherL1.id));
});

test('強敵勝利は報酬2枚・金貨10、祝福で勝利時+3回復、呪いの追加報酬', () => {
  const p = createProfile();
  const run = runWithAvailable(p, 'elite', 12);
  run.blessings.push('plush-comfort');
  run.curses.push('broken-windup', 'torn-plush', 'endless-cleanup');
  run.maxHp = 25; // 破れたぬいぐるみ適用済み相当
  const elite = nodeOfType(run, 'elite');
  const materialsBefore = p.materials;
  const result = completeBattle(p, run, elite.id, { winner: 'player', endHp: 20 });
  assert.equal(result.rewards.length, 3); // 強敵2+壊れたぜんまい1
  assert.equal(result.coins, 13); // 10+片付け3
  assert.equal(run.hp, 23); // 20+安心感3
  assert.ok(p.materials >= materialsBefore + 10); // 破れたぬいぐるみ+10
  assert.equal(run.coinsEarned, 13);
});

test('初回中ボスでtoy_u08解放（1回のみ）、初回最終で少女・法則・上位フラグ', () => {
  const p = createProfile();
  const run = createRun(p, { seed: 21 });
  const mid = advanceToMidboss(p, run);
  const midResult = completeBattle(p, run, mid.id, { winner: 'player', endHp: 22 });
  assert.equal(midResult.rewards.length, 2);
  assert.equal(midResult.coins, 15);
  assert.deepEqual(midResult.fixedRewards.map((f) => f.type), ['card']);
  assert.equal(midResult.fixedRewards[0].cardId, 'toy_u08');
  assert.equal(midResult.fixedRewards[0].isNew, true);
  assert.ok(p.unlockedCards.includes('toy_u08'));
  assert.equal(p.flags.midbossFirst, true);

  const fin = advanceToFinalboss(p, run);
  const finResult = completeBattle(p, run, fin.id, { winner: 'player', endHp: 12 });
  assert.equal(finResult.rewards.length, 3);
  assert.equal(finResult.coins, 20);
  assert.deepEqual(finResult.fixedRewards.filter(f=>f.type!=='gift').map((f) => f.type), ['leader', 'law', 'flag']);
  assert.ok(finResult.giftDrops.some(d=>d.source==='first-clear')); // 06.5初回特典
  assert.ok(p.unlockedLeaders.includes('doll-girl'));
  assert.ok(p.unlockedLaws.includes('endless-play'));
  assert.equal(p.flags.finalbossFirst, true);
  assert.equal(p.flags.upperCountry, true);
  assert.equal(run.status, 'cleared');
  assert.deepEqual(availableNodes(run), []);

  // 2回目のランでは固定報酬は出ない
  const second = clearRun(p, 22);
  assert.ok(second.result.fixedRewards.every(f => f.type==='gift')); // 固定報酬の再付与なし（贈り物抽選のみ）
  assert.ok(!second.result.giftDrops.some(d=>d.source==='first-clear'));
  // 少女リーダー（最大HP28）と法則で出発できる
  const dollRun = createRun(p, { seed: 23, leaderId: 'doll-girl', lawId: 'endless-play' });
  assert.equal(dollRun.maxHp, 28);
  assert.equal(dollRun.hp, 28);
  assert.equal(dollRun.lawId, 'endless-play');
});

test('敗北・引分は帰還し、取得済み報酬を保持、未討伐報酬なし', () => {
  for (const winner of ['enemy', 'draw']) {
    const p = createProfile();
    const { run, first: battle } = runWithLinked(p, 'battle', 'rest', 31);
    completeBattle(p, run, battle.id, { winner: 'player', endHp: 20 });
    const coinsAfterWin = p.coins;
    const cardsAfterWin = [...p.unlockedCards];
    restChoice(p, run, nodeOfType(run, 'rest').id, 'heal');
    const mid = nodeOfType(run, 'midboss');
    const result = completeBattle(p, run, mid.id, { winner, endHp: 0 });
    assert.equal(result.runStatus, 'returned');
    assert.equal(run.returnReason, winner === 'draw' ? 'draw' : 'defeat');
    assert.deepEqual(result.rewards, []);
    assert.equal(result.coins, 0);
    assert.equal(p.coins, coinsAfterWin);
    assert.deepEqual(p.unlockedCards, cardsAfterWin);
    assert.equal(p.flags.midbossFirst, false);
    assert.ok(!p.unlockedCards.includes('toy_u08'));
    // 帰還後は進めない
    assert.deepEqual(availableNodes(run), []);
    assert.throws(() => completeBattle(p, run, mid.id, { winner: 'player', endHp: 10 }));
  }
});

test('自主撤退とfinishReturn: ラン効果消去・HP全回復・デッキ同期', () => {
  const p = createProfile();
  const { run } = runWithLinked(p, 'event', 'chest', 33);
  leaveEvent(p, run);
  const chest = nodeOfType(run, 'chest');
  const chestResult = openChest(p, run, chest.id);
  assert.equal(chestResult.rewards.length, 1);
  run.blessings.push('play-invitation');
  run.curses.push('torn-plush');
  run.tempBuffs['toy-repair'] = 'neu_u01';
  run.maxHp = 25;
  run.hp = 10;
  retreat(run);
  assert.equal(run.status, 'returned');
  assert.equal(run.returnReason, 'retreat');
  assert.throws(() => retreat(run));
  finishReturn(p, run);
  assert.deepEqual(run.blessings, []);
  assert.deepEqual(run.curses, []);
  assert.deepEqual(run.tempBuffs, {});
  assert.equal(run.maxHp, 30);
  assert.equal(run.hp, 30);
  assert.deepEqual(p.deck, run.deck);
  // 宝箱の報酬は保持されている
  assert.ok(p.unlockedCards.includes(chestResult.cardIds[0]) ||
    chestResult.rewards[0].materials > 0);
});

// ---- イベント ----
function runWithEvent(eventId, seed = 41) {
  // Phase 03.2: マップはシード再生成と照合されるため、イベント種別を
  // 書き換えず、目的のイベントが第1段階にあるシードを決定的に探す。
  const p = createProfile();
  for (let s = seed; s < seed + 2000; s++) {
    const run = createRun(p, { seed: s });
    const node = availableNodes(run).find(n => n.type === 'event' && n.eventId === eventId);
    if (node) return { p, run, node };
  }
  throw new Error(`no seed with event ${eventId}`);
}

test('イベント5種が定義され、選択肢を持つ', () => {
  assert.equal(EVENTS.length, 5);
  assert.equal(BLESSINGS.length, 4);
  assert.equal(CURSES.length, 4);
  assert.equal(TEMP_BUFFS.length, 4);
  for (const e of EVENTS) assert.ok(e.choices.length >= 3, e.eventId);
});

test('修理屋/停留所: 金貨5でHP5回復、費用不足は拒否してノード未消費', () => {
  const { p, run, node } = runWithEvent('repair-shop');
  run.hp = 10;
  p.coins = 4;
  assert.throws(() => applyEventChoice(p, run, node.id, 'heal'), /not enough coins/);
  assert.equal(run.settled[node.id], undefined);
  assert.equal(p.coins, 4);
  p.coins = 20;
  const result = applyEventChoice(p, run, node.id, 'heal');
  assert.equal(result.coinsDelta, -5);
  assert.equal(run.hp, 15);
  assert.throws(() => applyEventChoice(p, run, node.id, 'leave'), /already settled/);
});

test('一時強化: 対象指定で付与、対象なしは代替金貨、不正対象は拒否', () => {
  const a = runWithEvent('repair-shop');
  const state = getEventState(a.run, a.node);
  state.buffCandidates = ['toy-repair', 'lightening', 'wooden-sword-polish', 'repair-gift'];
  const r1 = applyEventChoice(a.p, a.run, a.node.id, 'buff', { targetCardId: 'neu_u01' });
  assert.deepEqual(r1.tempBuff, { buffId: 'toy-repair', targetCardId: 'neu_u01' });
  assert.equal(a.run.tempBuffs['toy-repair'], 'neu_u01');

  const b = runWithEvent('doll-tea-party');
  const coinsBefore = b.p.coins;
  const r2 = applyEventChoice(b.p, b.run, b.node.id, 'buff', {});
  assert.equal(r2.alternative, 'coins');
  assert.equal(b.p.coins, coinsBefore + 5);
  assert.deepEqual(b.run.tempBuffs, {});

  const c = runWithEvent('repair-shop');
  getEventState(c.run, c.node).buffCandidates =
    ['toy-repair', 'lightening', 'wooden-sword-polish', 'repair-gift'];
  // ユニット専用強化にスペル対象は拒否
  assert.throws(
    () => applyEventChoice(c.p, c.run, c.node.id, 'buff', { targetCardId: 'neu_s01' }),
    /unit/);
  assert.equal(c.run.settled[c.node.id], undefined);
});

test('びっくり箱: 事前配置がシード決定的で、再読込でもリロールされない', () => {
  const a = runWithEvent('surprise-box', 55);
  const b = runWithEvent('surprise-box', 55);
  const stateA = getEventState(a.run, a.node);
  const stateB = getEventState(b.run, b.node);
  assert.deepEqual(stateA.boxes, stateB.boxes);
  assert.deepEqual(
    stateA.boxes.map((x) => x.contents).sort(), ['blessing', 'card', 'curse']);
  // セーブ往復後も箱の中身は同じ
  const restored = deserializeRun(serializeRun(a.run));
  assert.deepEqual(getEventState(restored, a.node.id).boxes, stateA.boxes);
  // カードの箱を開けると事前配置どおりのカード
  const cardBox = stateA.boxes.find((x) => x.contents === 'card');
  const result = applyEventChoice(a.p, a.run, a.node.id, `box${cardBox.index}`);
  assert.equal(result.rewards[0].cardId, cardBox.cardId);
});

test('忘れられたぬいぐるみ: 遊ぶ=祝福（重複除外）、誘う=国カード', () => {
  const a = runWithEvent('forgotten-plush');
  a.run.blessings.push('secret-toy-box', 'plush-comfort', 'golden-windup');
  const r1 = applyEventChoice(a.p, a.run, a.node.id, 'play');
  assert.equal(r1.blessingId, 'play-invitation');
  assert.equal(new Set(a.run.blessings).size, 4);

  const b = runWithEvent('forgotten-plush');
  b.run.blessings.push(...BLESSINGS.map((x) => x.id));
  const coinsBefore = b.p.coins;
  const r2 = applyEventChoice(b.p, b.run, b.node.id, 'play');
  assert.equal(r2.blessingId, null);
  assert.equal(r2.alternative, 'coins');
  assert.equal(b.p.coins, coinsBefore + 5);
  assert.equal(b.run.blessings.length, 4);

  const c = runWithEvent('forgotten-plush');
  const r3 = applyEventChoice(c.p, c.run, c.node.id, 'invite');
  assert.equal(CARD_META[r3.rewards[0].cardId].faction, 'toy');
  assert.notEqual(r3.rewards[0].cardId, LIMITED_CARD_ID);
});

test('玩具列車の停留所: 危険な貨物=呪い+金貨10、破れたぬいぐるみで最大HP-5', () => {
  const { p, run, node } = runWithEvent('toy-train-stop');
  getEventState(run, node).curseCandidates =
    ['torn-plush', 'broken-windup', 'heavy-toy-box', 'endless-cleanup'];
  run.hp = 28;
  const coinsBefore = p.coins;
  const result = applyEventChoice(p, run, node.id, 'cargo');
  assert.equal(result.curseId, 'torn-plush');
  assert.equal(p.coins, coinsBefore + 10);
  assert.equal(run.maxHp, 25);
  assert.equal(run.hp, 25); // 新上限に丸め
});

test('お茶会: HP4回復と、祝福/呪いランダムは事前生成どおり', () => {
  const a = runWithEvent('doll-tea-party');
  a.run.hp = 10;
  const r1 = applyEventChoice(a.p, a.run, a.node.id, 'heal');
  assert.equal(r1.hpDelta, 4);
  assert.equal(a.run.hp, 14);

  const b = runWithEvent('doll-tea-party', 61);
  const outcome = getEventState(b.run, b.node).teaOutcome;
  const r2 = applyEventChoice(b.p, b.run, b.node.id, 'random');
  if (outcome === 'blessing') assert.ok(r2.blessingId);
  else assert.ok(r2.curseId);
});

// ---- 休憩・編集 ----
test('休憩: 回復は最大HP30%切上・上限まで、排他で再利用不可', () => {
  const p = createProfile();
  const { run } = runWithLinked(p, 'event', 'rest', 71);
  leaveEvent(p, run);
  const rest = nodeOfType(run, 'rest');
  run.hp = 10;
  const result = restChoice(p, run, rest.id, 'heal');
  assert.equal(result.healed, 9); // ceil(30*0.3)
  assert.equal(run.hp, 19);
  assert.throws(() => restChoice(p, run, rest.id, 'edit', p.deck), /already settled/);

  const p2 = createProfile();
  const { run: run2 } = runWithLinked(p2, 'event', 'rest', 72);
  leaveEvent(p2, run2);
  run2.hp = 29;
  assert.equal(restChoice(p2, run2, nodeOfType(run2, 'rest').id, 'heal').healed, 1);
});

test('デッキ編集検証: 25枚・同一3・解放済みのみ', () => {
  const p = createProfile();
  assert.equal(validateDeckEdit(p, p.deck).ok, true);
  assert.equal(validateDeckEdit(p, p.deck.slice(0, 24)).ok, false);
  const fourCopies = [...Array(4).fill('neu_u01'), ...p.deck.slice(4)];
  assert.equal(validateDeckEdit(p, fourCopies).ok, false);
  const locked = [...p.deck];
  locked[0] = 'toy_u07';
  const check = validateDeckEdit(p, locked);
  assert.equal(check.ok, false);
  assert.ok(check.errors.some((e) => e.includes('not unlocked')));
  const token = [...p.deck];
  token[0] = 'toy_t01';
  assert.equal(validateDeckEdit(p, token).ok, false);
});

test('休憩: Phase 05.4でデッキ変更は廃止され回復専用、editは拒否して未消費', () => {
  const p = createProfile();
  grantCards(p, ['toy_u01']);
  const { run } = runWithLinked(p, 'event', 'rest', 73);
  leaveEvent(p, run);
  const rest = nodeOfType(run, 'rest');
  const before = [...run.deck];
  const edited = [...run.deck];
  edited[0] = 'toy_u01';
  assert.throws(() => restChoice(p, run, rest.id, 'edit', edited),
    /rest choice must be 'heal'/);
  assert.equal(run.settled[rest.id], undefined); // 拒否では消費されない
  assert.deepEqual(run.deck, before);
  run.hp = 10;
  const result = restChoice(p, run, rest.id, 'heal');
  assert.equal(result.healed, 9);
  assert.deepEqual(run.deck, before);
  assert.throws(() => restChoice(p, run, rest.id, 'heal'), /already settled/);
});

// ---- 戦闘config ----
test('buildBattleConfig: デッキ・リーダー・HP・ボス・法則・ラン効果', () => {
  const p = createProfile();
  const run = runWithAvailable(p, 'battle', 81);
  run.hp = 17;
  run.blessings.push('secret-toy-box');
  run.tempBuffs['lightening'] = 'neu_s02';
  const battle = nodeOfType(run, 'battle');
  const config = buildBattleConfig(p, run, battle, 999);
  assert.equal(config.seed, 999);
  assert.deepEqual(config.decks[0], run.deck);
  assert.equal(config.decks[1].length, 20);
  assert.equal(config.leaders[0].leaderId, 'traveler');
  assert.equal(config.leaders[1].name, getEnemy(battle.enemyId).name);
  assert.deepEqual(config.maxHp, [30, getEnemy(battle.enemyId).maxHp]);
  assert.deepEqual(config.startHp, [17, getEnemy(battle.enemyId).maxHp]);
  assert.equal(config.firstPlayer, 0);
  assert.equal(config.boss, null);
  assert.equal(config.law, null);
  assert.deepEqual(config.runEffects.blessings, ['secret-toy-box']);
  assert.deepEqual(config.runEffects.tempBuffs, { lightening: 'neu_s02' });
  // config側の変更がランに波及しない
  config.decks[0][0] = 'toy_u07';
  config.runEffects.blessings.push('x');
  assert.notEqual(run.deck[0], 'toy_u07');
  assert.deepEqual(run.blessings, ['secret-toy-box']);

  const mid = layerNode(run, 3, 'midboss');
  assert.equal(buildBattleConfig(p, run, mid).boss, 'mid');
  const fin = layerNode(run, 6, 'finalboss');
  const finConfig = buildBattleConfig(p, run, fin);
  assert.equal(finConfig.boss, 'final');
  assert.equal(finConfig.leaders[1].maxHp, 32); // Phase 03.3H: 24→32
  assert.equal(typeof finConfig.seed, 'number');
});

// ---- 保存・復元 ----
test('セーブ往復: プロフィールとラン（進行・イベント状態含む）', () => {
  const p = createProfile();
  const run = runWithAvailableTypes(p, ['event', 'battle'], 91);
  const eventNode = nodeOfType(run, 'event');
  getEventState(run, eventNode);
  completeBattle(p, run, nodeOfType(run, 'battle').id, { winner: 'player', endHp: 21 });

  const p2 = deserializeProfile(serializeProfile(p));
  assert.deepEqual(p2, p);
  const run2 = deserializeRun(serializeRun(run));
  assert.deepEqual(run2, run);
  // 復元後も進行できる
  assert.ok(availableNodes(run2).length > 0);
});

test('壊れたセーブは拒否される', () => {
  const p = createProfile();
  const run = createRun(p, { seed: 93 });
  assert.throws(() => deserializeProfile('not json'));
  assert.throws(() => deserializeRun('{'));
  const badVersion = { ...p, version: 'phase01' };
  assert.throws(() => deserializeProfile(JSON.stringify(badVersion)), /version/);
  const badCard = { ...p, unlockedCards: [...p.unlockedCards, 'nope'] };
  assert.throws(() => deserializeProfile(JSON.stringify(badCard)), /unknown/);
  const badCoins = { ...p, coins: -1 };
  assert.throws(() => deserializeProfile(JSON.stringify(badCoins)), /coins/);
  const badMap = structuredClone(run);
  badMap.map.layers[5][0].type = 'rest';
  delete badMap.map.layers[5][0].enemyId;
  assert.throws(() => deserializeRun(JSON.stringify(badMap)), /map/);
  const badHp = { ...run, hp: 999 };
  assert.throws(() => deserializeRun(JSON.stringify(badHp)), /hp/);
  const badBlessing = { ...run, blessings: ['secret-toy-box', 'secret-toy-box'] };
  assert.throws(() => deserializeRun(JSON.stringify(badBlessing)), /blessings/);
});
