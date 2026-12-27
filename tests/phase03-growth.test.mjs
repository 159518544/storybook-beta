// Phase 03: カード恒久強化・リーダー育成・報酬・即時交換・ボス前編集・保存移行
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, getCard } from '../src/data/cards.js';
import {
  resolveCard, resolveLeader, cardUpgradeCost, cardUpgradeTotalCost,
  nextGrowthLevel, CARD_MAX_LEVEL, LEADER_MAX_EXP, leaderLevelFromExp,
  allCardGrowthTables, leaderGrowthTable,
} from '../src/data/growth.js';
import {
  createProfile, createRun, completeBattle, openChest, applyEventChoice,
  getEventState, availableNodes, upgradeCard, useMemoryFragments, selectOutfit,
  applyExchange, pendingExchangeOffers, openBossPrep, closeBossPrep, bossPrepDeckEdit,
  buildBattleConfig, serializeProfile, deserializeProfile, serializeRun, deserializeRun,
  validateProfileRun, grantLeaderExp, conditionRewardStatus, retreat, finishReturn,
  cardLevelOf, leaderLevelOf, leaderExpOf,
} from '../src/run/run.js';
import { Battle } from '../src/engine/engine.js';

const collectible = CARDS.filter(c => !c.token);
const nodeOf = (run, type) => run.map.layers.flat().find(n => n.type === type);
const allNodes = run => run.map.layers.flat();
function goTo(run, node) {
  if (node.layer <= 1) { run.position = null; run.visited = []; return; }
  const prev = run.map.layers[node.layer - 2].find(n => n.links.includes(node.id)) ||
    run.map.layers[node.layer - 2][0];
  run.position = prev.id;
  if (!run.visited.includes(prev.id)) run.visited.push(prev.id);
}
function unlockAll(profile) {
  profile.unlockedCards = collectible.map(c => c.cardId);
  profile.unlockedLeaders = ['traveler', 'doll-girl'];
  profile.unlockedLaws = ['endless-play'];
  profile.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  profile.countryProgress.toy.normal.clears = 1;
  profile.countryProgress.toy.normal.firstClear = true;
  return profile;
}

test('全107種（Phase10限定7＋Phase12限定12＋Phase17魔法38含む）: Lv1は現行と完全一致し、Lv範囲・費用表が指示書どおり', () => {
  assert.equal(collectible.length, 151);
  const expected = { N: 300, R: 600, SR: 1200, UR: 2400 }; // Phase 04.1費用表
  for (const base of collectible) {
    const lv1 = resolveCard(base.cardId, 1);
    assert.equal(lv1.cost, base.cost, base.cardId);
    assert.equal(lv1.atk, base.atk, base.cardId);
    assert.equal(lv1.hp, base.hp, base.cardId);
    assert.equal(lv1.text, base.text, base.cardId);
    assert.deepEqual(lv1.effects, base.effects, base.cardId);
    assert.equal(cardUpgradeTotalCost(base.cardId, 1, 10), expected[base.rarity], base.cardId);
    for (let lv = 1; lv <= CARD_MAX_LEVEL; lv++) {
      const def = resolveCard(base.cardId, lv);
      assert.ok(def.cost >= 1, `${base.cardId} Lv${lv} cost`);
      if (def.kind === 'unit') assert.ok(def.atk >= 0 && def.hp >= 1);
    }
    assert.throws(() => resolveCard(base.cardId, 0));
    assert.throws(() => resolveCard(base.cardId, 11));
    assert.throws(() => resolveCard(base.cardId, 1.5));
  }
  // 個別テーブル（全カード同一成長ではない）
  const tables = allCardGrowthTables();
  const signatures = new Set(Object.values(tables).map(t =>
    t.map(r => `${r.cost}/${r.atk ?? '-'}/${r.hp ?? '-'}/${r.text}`).join('|')));
  assert.ok(signatures.size >= 20);
  // 蓄積Lvは次の性能成長Lvと累計費用を明示できる
  const next = nextGrowthLevel('neu_s05', 1);
  assert.ok(next.level > 1 && next.cumulativeCost > 0 && next.diff);
});

test('強化: 素材消費・上限・未解放・トークン・ラン中を拒否し失敗時は無変更', () => {
  const profile = createProfile();
  profile.materials = 100;
  const r = upgradeCard(profile, 'neu_u01');
  assert.equal(r.toLevel, 2);
  assert.equal(profile.materials, 90);
  assert.equal(cardLevelOf(profile, 'neu_u01'), 2);
  // 素材不足
  profile.materials = 0;
  assert.throws(() => upgradeCard(profile, 'neu_u01'), /not enough/);
  assert.equal(cardLevelOf(profile, 'neu_u01'), 2);
  // 未解放・トークン・未知
  profile.materials = 100000;
  assert.throws(() => upgradeCard(profile, 'toy_u07'), /not unlocked/);
  assert.throws(() => upgradeCard(profile, 'toy_t01'), /token/);
  assert.throws(() => upgradeCard(profile, 'nope'), /unknown/);
  // 上限
  profile.cardLevels.neu_u01 = 10;
  assert.throws(() => upgradeCard(profile, 'neu_u01'), /max level/);
  // ラン中
  const run = createRun(profile, { seed: 1 });
  assert.throws(() => upgradeCard(profile, 'neu_u02', run), /during a run/);
});

test('敵同IDには強化が適用されず、味方3コピー全てに反映される', () => {
  const profile = unlockAll(createProfile());
  profile.cardLevels = { neu_u01: 10 };
  const run = createRun(profile, { seed: 2 });
  const config = buildBattleConfig(profile, run, nodeOf(run, 'battle'), 7);
  assert.deepEqual(config.cardLevels, [{ neu_u01: 10 }, {}]);
  const battle = new Battle({
    seed: 7, leaders: config.leaders, decks: [config.decks[0], config.decks[0]], deckSizes: [25, 25],
    cardLevels: config.cardLevels, first: 0,
  });
  assert.equal(battle.cardLevelOf(0, 'neu_u01'), 10);
  assert.equal(battle.cardLevelOf(1, 'neu_u01'), 1);
  const obs = battle.observation(0);
  assert.deepEqual(obs.cardLevels, [{ neu_u01: 10 }, {}]);
  assert.equal(obs.self.hand.length, 4);
  assert.equal(obs.opponent.handCount, 5);
  assert.ok(!('hand' in obs.opponent));
  // 解決済み定義は味方Lv10（3/2）・敵Lv1（2/1）（Phase 04.1）
  assert.equal(battle._card(0, 'neu_u01').atk, 3);
  assert.equal(battle._card(0, 'neu_u01').hp, 2);
  assert.equal(battle._card(1, 'neu_u01').atk, 2);
  assert.equal(battle._card(1, 'neu_u01').hp, 1);
});

test('出発時スナップショット: ラン中の新規解放はLv1、次冒険で反映', () => {
  const profile = createProfile();
  profile.materials = 1000;
  upgradeCard(profile, 'neu_u01'); upgradeCard(profile, 'neu_u01');
  const run = createRun(profile, { seed: 3 });
  assert.equal(run.growthSnapshot.cardLevels.neu_u01, 3);
  assert.equal(run.growthSnapshot.leaderLevel, 1);
  // ラン中に解放されたカードはスナップショットに無くLv1
  const elite = nodeOf(run, 'elite');
  goTo(run, elite);
  const before = new Set(profile.unlockedCards);
  completeBattle(profile, run, elite.id, { winner: 'player', endHp: run.hp });
  for (const id of profile.unlockedCards)
    if (!before.has(id)) assert.equal(run.growthSnapshot.cardLevels[id], undefined);
});

test('リーダー成長表: Lv1現行一致、Lv10で主要能力完成・約75%、EXP曲線', () => {
  const t1 = resolveLeader('traveler', 1);
  assert.equal(t1.maxHp, 30);
  assert.equal(t1.passive.value, 2);
  assert.equal(t1.active.cost, 2);
  const t10 = resolveLeader('traveler', 10);
  const t30 = resolveLeader('traveler', 30);
  assert.equal(t10.active.cost, 1);
  assert.ok((t10.maxHp - 30) / (t30.maxHp - 30) >= 0.7);
  const d1 = resolveLeader('doll-girl', 1);
  assert.equal(d1.maxHp, 28);
  assert.equal(d1.active.gaugeCost, 5);
  assert.equal(d1.active.maxCost, 3);
  const d10 = resolveLeader('doll-girl', 10);
  assert.equal(d10.passive.value, 2);
  assert.equal(d10.active.maxCost, 4);
  assert.equal(leaderLevelFromExp(439), 9);
  assert.equal(leaderLevelFromExp(440), 10);
  assert.equal(leaderLevelFromExp(LEADER_MAX_EXP), 30);
  assert.equal(leaderGrowthTable('traveler').length, 30);
  assert.equal(leaderGrowthTable('doll-girl').length, 30);
});

test('EXP付与: 対象分離・複数Lv・上限・敗北0・初回ボーナス1回', () => {
  const profile = unlockAll(createProfile());
  const r = grantLeaderExp(profile, null, 'traveler', 440, 'test');
  assert.equal(r.afterLevel, 10);
  assert.equal(leaderLevelOf(profile, 'doll-girl'), 1);
  const capped = grantLeaderExp(profile, null, 'traveler', 999999, 'test');
  assert.equal(capped.exp, LEADER_MAX_EXP);
  assert.equal(capped.afterLevel, 30);
  assert.throws(() => grantLeaderExp(profile, null, 'traveler', -1));
  // 敗北ではEXPなし、確定済みは保持
  const p2 = createProfile();
  const run = createRun(p2, { seed: 4 });
  const battle = availableNodes(run)[0];
  const lose = completeBattle(p2, run, battle.id, { winner: 'enemy', endHp: 0 });
  assert.equal(lose.exp, null);
  assert.equal(leaderExpOf(p2, 'traveler'), 0);
});

test('記憶の欠片: 未解放・最大Lv拒否、過剰消費防止、未使用リーダーにも使用可', () => {
  const profile = createProfile();
  profile.memoryFragments = 5;
  assert.throws(() => useMemoryFragments(profile, 'doll-girl', 1), /not unlocked/);
  const r = useMemoryFragments(profile, 'traveler', 2);
  assert.equal(r.consumed, 2); assert.equal(r.amount, 20);
  assert.equal(profile.memoryFragments, 3);
  assert.equal(leaderLevelOf(profile, 'traveler'), 2);
  // 上限近くでは必要分だけ消費
  profile.leaderProgress.traveler.exp = LEADER_MAX_EXP - 5;
  profile.memoryFragments = 10;
  const r2 = useMemoryFragments(profile, 'traveler', 10);
  assert.equal(r2.consumed, 1);
  assert.equal(r2.amount, 5);
  assert.equal(profile.memoryFragments, 9);
  assert.throws(() => useMemoryFragments(profile, 'traveler', 1), /max level/);
  profile.leaderProgress.traveler.exp = 0;
  assert.throws(() => useMemoryFragments(profile, 'traveler', 0), /positive/);
});

test('追加基礎報酬・統計・条件達成報酬（二重取得なし）', () => {
  const profile = createProfile();
  const run = createRun(profile, { seed: 5 });
  const normal = availableNodes(run).find(n => n.type === 'battle') || availableNodes(run)[0];
  const r = completeBattle(profile, run, normal.id, { winner: 'player', endHp: run.hp });
  assert.ok(r.baseFragments >= 4);
  assert.equal(r.exp.amount, 20);
  assert.equal(profile.countryProgress.toy.normal.battlesWon, 1);
  // 強敵10勝で条件報酬
  const p2 = unlockAll(createProfile());
  p2.countryProgress.toy.normal.eliteWins = 9;
  const run2 = createRun(p2, { seed: 6 });
  const elite = nodeOf(run2, 'elite');
  goTo(run2, elite);
  const r2 = completeBattle(p2, run2, elite.id, { winner: 'player', endHp: run2.hp });
  assert.equal(r2.memoryFragments >= 1, true);
  assert.ok(r2.conditionRewards.some(c => c.id === 'elite-wins-10'));
  assert.ok(conditionRewardStatus(p2).find(c => c.id === 'elite-wins-10').claimed);
  // 再度勝利しても再取得しない
  const elite2 = allNodes(run2).filter(n => n.type === 'elite' && n.id !== elite.id)[0];
  if (elite2) {
  goTo(run2, elite2);
    const r3 = completeBattle(p2, run2, elite2.id, { winner: 'player', endHp: run2.hp });
    assert.ok(!r3.conditionRewards.some(c => c.id === 'elite-wins-10'));
  }
});

test('即時交換: 強敵/宝箱/中ボスのみ・1枠1枚・スキップ・候補再利用拒否', () => {
  const profile = unlockAll(createProfile());
  const run = createRun(profile, { seed: 8 });
  // 通常戦勝利では交換候補なし
  const normal = availableNodes(run).find(n => n.type === 'battle');
  const rn = completeBattle(profile, run, normal.id, { winner: 'player', endHp: run.hp });
  assert.equal(rn.exchangeOffers.length, 0);
  // 強敵勝利で候補
  const elite = nodeOf(run, 'elite');
  goTo(run, elite);
  const deckBefore = [...run.deck];
  const re = completeBattle(profile, run, elite.id, { winner: 'player', endHp: run.hp });
  assert.ok(re.exchangeOffers.length >= 1);
  const offer = pendingExchangeOffers(run)[0];
  const materialsBefore = profile.materials;
  const idx = run.deck.findIndex(id => id !== offer.cardId);
  applyExchange(profile, run, offer.id, idx);
  assert.equal(run.deck[idx], offer.cardId);
  assert.equal(profile.materials, materialsBefore); // 素材は交換で変わらない
  assert.throws(() => applyExchange(profile, run, offer.id, 0), /already resolved/);
  // スキップ
  const rest = pendingExchangeOffers(run);
  for (const o of rest) applyExchange(profile, run, o.id, null);
  assert.equal(pendingExchangeOffers(run).length, 0);
  assert.notDeepEqual(run.deck, deckBefore);
  // 宝箱
  const chest = nodeOf(run, 'chest');
  if (chest && !run.settled[chest.id]) {
  goTo(run, chest);
    const rc = openChest(profile, run, chest.id);
    assert.ok(rc.exchangeOffers.length >= 1);
    assert.ok(rc.memoryFragments >= 1);
  }
});

test('ボス直前準備: 情報・自由編集・取消で不変・回復なし', () => {
  const profile = unlockAll(createProfile());
  const run = createRun(profile, { seed: 9 });
  const mid = nodeOf(run, 'midboss');
  goTo(run, mid);
  run.hp = 10;
  const hpBefore = run.hp, seedBefore = run.seed;
  openBossPrep(run, mid.id);
  assert.equal(run.prepNodeId, mid.id);
  const newDeck = [...run.deck];
  newDeck[0] = 'toy_u07';
  bossPrepDeckEdit(profile, run, newDeck);
  assert.equal(run.deck[0], 'toy_u07');
  assert.equal(run.hp, hpBefore);
  assert.equal(run.seed, seedBefore);
  closeBossPrep(run);
  assert.equal(run.prepNodeId, null);
  // 準備を開いていない編集は拒否
  assert.throws(() => bossPrepDeckEdit(profile, run, newDeck), /not open/);
  // 通常マスは準備画面対象外
  const normal = nodeOf(run, 'battle');
  run.position = null; run.visited = [];
  assert.throws(() => openBossPrep(run, normal.id));
});

test('未解放Hard・未制作国は出発不可、衣装ロックは装備不可で性能不変', () => {
  const profile = unlockAll(createProfile());
  assert.throws(() => createRun(createProfile(),
    { seed: 1, difficulty: 'hard' }), /not unlocked/);
  assert.throws(() => createRun(profile, { seed: 1, country: 'locked-country-2' }), /not playable/);
  assert.throws(() => selectOutfit(profile, 'doll-girl', 'doll-girl-hard'), /not unlocked/);
  const before = resolveLeader('doll-girl', 10);
  selectOutfit(profile, 'doll-girl', 'doll-girl-default');
  assert.deepEqual(resolveLeader('doll-girl', 10), before);
});

test('保存往復・旧セーブ移行・改変拒否・照合', () => {
  const profile = unlockAll(createProfile());
  profile.materials = 500; profile.memoryFragments = 3;
  upgradeCard(profile, 'neu_u01');
  grantLeaderExp(profile, null, 'traveler', 100, 'test');
  const run = createRun(profile, { seed: 11 });
  const p2 = deserializeProfile(serializeProfile(profile));
  const r2 = deserializeRun(serializeRun(run));
  assert.deepEqual(p2, profile);
  assert.deepEqual(r2, run);
  assert.equal(validateProfileRun(p2, r2), true);
  // スナップショット改変
  const tampered = JSON.parse(serializeRun(run));
  tampered.growthSnapshot.cardLevels = { neu_u01: 10 };
  assert.throws(() => validateProfileRun(profile, deserializeRun(tampered)), /exceeds/);
  const tampered2 = JSON.parse(serializeProfile(profile));
  tampered2.cardLevels = { toy_u07: 99 };
  assert.throws(() => deserializeProfile(tampered2));
  const tampered3 = JSON.parse(serializeProfile(profile));
  tampered3.claimedRewards = ['elite-wins-10'];
  assert.throws(() => deserializeProfile(tampered3), /condition/);
  const tampered4 = JSON.parse(serializeRun(run));
  tampered4.difficulty = 'hard';
  assert.throws(() => deserializeRun(tampered4), /map does not match/);
  assert.throws(() => deserializeProfile({ version: 'unknown-9.9' }), /unsupported/);
  // 旧Phase02移行
  const legacyProfile = {
    version: 'phase02-profile-1.0',
    unlockedCards: [...profile.unlockedCards],
    unlockedLeaders: ['traveler', 'doll-girl'], unlockedLaws: ['endless-play'],
    flags: { midbossFirst: true, finalbossFirst: true, upperCountry: true },
    coins: 77, materials: 123, deck: [...profile.deck],
    leaderId: 'doll-girl', lawId: 'endless-play',
  };
  const migrated = deserializeProfile(legacyProfile);
  assert.equal(migrated.coins, 77);
  assert.equal(migrated.materials, 123);
  assert.equal(migrated.memoryFragments, 0);
  assert.deepEqual(migrated.cardLevels, {});
  assert.equal(migrated.countryProgress.toy.normal.clears, 1); // 最低限のみ
  assert.equal(migrated.countryProgress.toy.normal.eliteWins, 0); // 捏造しない
  assert.equal(migrated.legacyUnknown, true);
  // 旧ラン移行はLv1スナップショットで継続
  const legacyRun = JSON.parse(serializeRun(run));
  legacyRun.version = 'phase02-run-1.0';
  delete legacyRun.difficulty; delete legacyRun.growthSnapshot;
  delete legacyRun.pendingExchanges; delete legacyRun.prepNodeId; delete legacyRun.earned;
  legacyRun.baseMaxHp = 30; legacyRun.maxHp = 30; legacyRun.hp = 30;
  const migratedRun = deserializeRun(legacyRun);
  assert.equal(migratedRun.growthSnapshot.leaderLevel, 1);
  assert.deepEqual(migratedRun.growthSnapshot.cardLevels, {});
});

test('敗北・撤退後も確定報酬/EXP/統計が保持され二重取得しない', () => {
  const profile = createProfile();
  // Phase 03.2: 第1段階に通常戦があるシードを決定的に探す
  let run = null;
  for (let seed = 12; seed < 512 && !run; seed++) {
    const candidate = createRun(profile, { seed });
    if (availableNodes(candidate).some(n => n.type === 'battle')) run = candidate;
  }
  const normal = availableNodes(run).find(n => n.type === 'battle');
  completeBattle(profile, run, normal.id, { winner: 'player', endHp: run.hp });
  const expAfter = leaderExpOf(profile, 'traveler');
  const materialsAfter = profile.materials;
  retreat(run);
  finishReturn(profile, run);
  finishReturn(profile, run); // 冪等
  assert.equal(leaderExpOf(profile, 'traveler'), expAfter);
  assert.equal(profile.materials, materialsAfter);
  assert.equal(profile.countryProgress.toy.normal.battlesWon, 1);
});

test('イベント指定報酬は1回だけ（再表示・リロードで増えない）', () => {
  const profile = createProfile();
  const run = createRun(profile, { seed: 13 });
  const eventNode = nodeOf(run, 'event');
  goTo(run, eventNode);
  getEventState(run, eventNode.id);
  const choice = { id: eventNode.eventId === 'doll-tea-party' ? 'heal'
    : eventNode.eventId === 'forgotten-plush' ? 'watch' : 'leave' };
  const before = profile.materials;
  const opts = choice.id === 'buff' ? { tempBuffCardId: run.deck[0] } : {};
  const result = applyEventChoice(profile, run, eventNode.id, choice.id, opts);
  assert.ok(result.fragments >= 0);
  assert.equal(profile.materials, before + result.fragments);
  assert.throws(() => applyEventChoice(profile, run, eventNode.id, choice.id, opts));
  assert.equal(profile.materials, before + result.fragments);
});
