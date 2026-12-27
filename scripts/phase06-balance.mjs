// Phase 06「回想の旅」設計用 読み取り専用計測（本体コード変更なし）
// 手動クリア1周の報酬期待値（ルート方策別）と、切符経済を含む育成速度シミュレーション。
import { generateMap, enumerateRoutes, planRoute, createProfile } from '../src/run/run.js';
import { REWARD_TABLE, CHEST_TABLE, CARD_POOL, DUPLICATE_MATERIALS } from '../src/data/run-masters.js';
import { BATTLE_RESOURCE_REWARDS, CHEST_RESOURCE_REWARD, CLEAR_BONUS,
  CARD_UPGRADE_COSTS, LEADER_CUMULATIVE_EXP } from '../src/data/growth.js';

// ---- ノード種別ごとの期待報酬（クリア前提。初回限定・条件・星座報酬は除外） ----
// event: 5種均等、報酬寄り選択（buff/invite/cargo/heal等）を仮定した期待値。
//   repair-shop:buff frag5 / surprise-box: 1/3card(frag5,mem1,exp10)+1/3blessing(同)+1/3curse(0)
//   forgotten-plush:invite card+frag5,mem1,exp10 / toy-train-stop:cargo coins10,frag5,mem1,exp10
//   doll-tea-party:heal frag5,exp10。祝福/呪いの二次効果は除外。
const EVENT_EXP = { coins: 2, fragments: 14 / 3, memory: 8 / 15, exp: 22 / 3, cards: 4 / 15 };
function nodeReward(type) {
  const r = { coins: 0, fragments: 0, memory: 0, exp: 0, cards: 0,
    rarity: { N: 0, R: 0, SR: 0, UR: 0 } };
  if (type === 'rest') return r;
  if (type === 'event') {
    Object.assign(r, { ...EVENT_EXP, rarity: { ...r.rarity } });
    for (const [k, v] of Object.entries(CHEST_TABLE.rarity))
      r.rarity[k] = EVENT_EXP.cards * v / 100;
    return r;
  }
  if (type === 'chest') {
    r.fragments = CHEST_RESOURCE_REWARD.fragments;
    r.memory = CHEST_RESOURCE_REWARD.memory;
    r.cards = CHEST_TABLE.count;
    for (const [k, v] of Object.entries(CHEST_TABLE.rarity)) r.rarity[k] = v / 100;
    return r;
  }
  const kind = type === 'battle' ? 'normal' : type;
  const t = REWARD_TABLE[kind], res = BATTLE_RESOURCE_REWARDS[kind];
  r.coins = t.coins; r.fragments = res.fragments; r.memory = res.memory; r.exp = res.exp;
  r.cards = t.count;
  for (const [k, v] of Object.entries(t.rarity)) r.rarity[k] = t.count * v / 100;
  if (type === 'midboss') { r.cards += 1; r.rarity.SR += 1; } // toy_u08固定
  if (type === 'finalboss') {
    r.fragments += CLEAR_BONUS.fragments; r.memory += CLEAR_BONUS.memory; r.exp += CLEAR_BONUS.exp;
  }
  return r;
}
const add = (a, b) => {
  for (const k of ['coins', 'fragments', 'memory', 'exp', 'cards']) a[k] += b[k];
  for (const k of ['N', 'R', 'SR', 'UR']) a.rarity[k] += b.rarity[k];
  return a;
};
const zero = () => ({ coins: 0, fragments: 0, memory: 0, exp: 0, cards: 0, rarity: { N: 0, R: 0, SR: 0, UR: 0 } });

const SEEDS = 20000;
const policies = { avoid: zero(), battle: zero(), randomRoute: zero() };
const nodeCounts = { avoid: {}, battle: {}, randomRoute: {} };
for (let s = 1; s <= SEEDS; s++) {
  const map = generateMap(s * 7919, 'toy');
  for (const [name, route] of [['avoid', planRoute(map, { prefer: 'avoid' })],
                               ['battle', planRoute(map, { prefer: 'battle' })]]) {
    for (const n of route) {
      add(policies[name], nodeReward(n.type));
      nodeCounts[name][n.type] = (nodeCounts[name][n.type] || 0) + 1 / SEEDS;
    }
  }
  const routes = enumerateRoutes(map);
  for (const route of routes)
    for (const n of route) {
      const r = nodeReward(n.type);
      for (const k of ['coins', 'fragments', 'memory', 'exp', 'cards']) r[k] /= routes.length;
      for (const k of ['N', 'R', 'SR', 'UR']) r.rarity[k] /= routes.length;
      add(policies.randomRoute, r);
      nodeCounts.randomRoute[n.type] = (nodeCounts.randomRoute[n.type] || 0) + 1 / routes.length / SEEDS;
    }
}
const manual = {};
for (const [name, tot] of Object.entries(policies)) {
  const avg = zero();
  for (const k of ['coins', 'fragments', 'memory', 'exp', 'cards']) avg[k] = tot[k] / SEEDS;
  for (const k of ['N', 'R', 'SR', 'UR']) avg.rarity[k] = tot.rarity[k] / SEEDS;
  // 収集飽和時（全カード3枚所持）の重複変換で増える絵本の欠片
  avg.conversionSaturated = Object.entries(avg.rarity)
    .reduce((sum, [k, v]) => sum + v * DUPLICATE_MATERIALS[k], 0);
  manual[name] = avg;
  console.log(`manual-${name}`, JSON.stringify({
    nodes: Object.fromEntries(Object.entries(nodeCounts[name]).map(([k, v]) => [k, +v.toFixed(3)])),
    coins: +avg.coins.toFixed(2), fragmentsBase: +avg.fragments.toFixed(2),
    memory: +avg.memory.toFixed(2), exp: +avg.exp.toFixed(2), cards: +avg.cards.toFixed(2),
    rarity: Object.fromEntries(Object.entries(avg.rarity).map(([k, v]) => [k, +v.toFixed(3)])),
    conversionSaturated: +avg.conversionSaturated.toFixed(2),
    fragmentsSaturatedTotal: +(avg.fragments + avg.conversionSaturated).toFixed(2),
  }));
}

// ---- 育成コスト ----
const cum = (rarity, toLv) => CARD_UPGRADE_COSTS[rarity].slice(0, toLv - 1).reduce((a, b) => a + b, 0);
console.log('card-cost-cumulative', JSON.stringify(Object.fromEntries(
  ['N', 'R', 'SR', 'UR'].map(r => [r, { lv5: cum(r, 5), lv10: cum(r, 10) }]))));
console.log('leader-cumulative-exp', JSON.stringify({
  lv10: LEADER_CUMULATIVE_EXP[9], lv20: LEADER_CUMULATIVE_EXP[19], lv30: LEADER_CUMULATIVE_EXP[29] }));
const poolNR = CARD_POOL.filter(c => c.rarity === 'N' || c.rarity === 'R');
console.log('pool', JSON.stringify({
  total: CARD_POOL.length,
  byRarity: Object.fromEntries(['N', 'R', 'SR', 'UR'].map(r =>
    [r, CARD_POOL.filter(c => c.rarity === r).length])),
  nrToy: poolNR.filter(c => c.faction === 'toy').length,
  nrNeutral: poolNR.filter(c => c.faction === 'neutral').length,
}));

// ---- 育成速度シミュレーション（期待値ベース、randomRoute平均を手動1周とする） ----
// 変換は「未飽和=0、飽和=全変換」の両極で挟む。金貨は交換所換算（欠片20=金貨10）を別掲。
const M = manual.randomRoute;
const skipTables = {
  // 初期案: 固定50% + N40/R10
  initial50: { coins: Math.round(M.coins * 0.5), fragments: Math.round(M.fragments * 0.5),
    memory: Math.round(M.memory * 0.5), exp: Math.round(M.exp * 0.5), cardN: 0.40, cardR: 0.10 },
  // 推奨案（後述の根拠）: 約10%水準
  recommended: { coins: 6, fragments: 10, memory: 1, exp: 30, cardN: 0.35, cardR: 0.10 },
};
function totals(manualRuns, skips, skip) {
  return {
    coins: M.coins * manualRuns + skip.coins * skips,
    fragmentsBase: M.fragments * manualRuns + skip.fragments * skips,
    conversionSaturated: M.conversionSaturated * manualRuns +
      (skip.cardN * DUPLICATE_MATERIALS.N + skip.cardR * DUPLICATE_MATERIALS.R) * skips,
    memory: M.memory * manualRuns + skip.memory * skips,
    exp: M.exp * manualRuns + skip.exp * skips,
    cardsNR: (M.rarity.N + M.rarity.R) * manualRuns + (skip.cardN + skip.cardR) * skips,
    cardsSRUR: (M.rarity.SR + M.rarity.UR) * manualRuns,
  };
}
const scenarios = [
  ['manual-only x1', 1, 0], ['manual-only x5', 5, 0], ['manual-only x10', 10, 0],
  ['first-clear +30skip', 1, 30], ['manual5 +70skip', 5, 70], ['manual10 +110skip', 10, 110],
];
for (const [tableName, skip] of Object.entries(skipTables)) {
  console.log(`skip-table-${tableName}`, JSON.stringify(skip));
  for (const [label, m, s] of scenarios) {
    const t = totals(m, s, skip);
    console.log(`  ${label}`, JSON.stringify(Object.fromEntries(
      Object.entries(t).map(([k, v]) => [k, +v.toFixed(1)]))));
  }
}
// マイルストーン到達に必要な手動周回数（切符を全使用する定常サイクル: 手動1周=切符10枚）
// 定常: 手動1周あたり総獲得 = M + 10*skip。初回30枚は一回限りボーナスとして別掲。
for (const [tableName, skip] of Object.entries(skipTables)) {
  const perCycle = totals(1, 10, skip);
  const fragPerCycleUnsat = perCycle.fragmentsBase;
  const fragPerCycleSat = perCycle.fragmentsBase + perCycle.conversionSaturated;
  const expPerCycle = perCycle.exp + perCycle.memory * 10; // 記憶の欠片を全てEXP化した場合
  console.log(`per-manual-cycle-${tableName}`, JSON.stringify({
    fragmentsUnsaturated: +fragPerCycleUnsat.toFixed(1),
    fragmentsSaturated: +fragPerCycleSat.toFixed(1),
    expInclMemory: +expPerCycle.toFixed(1),
    manualCyclesForLeaderLv10: +(LEADER_CUMULATIVE_EXP[9] / expPerCycle).toFixed(2),
    manualCyclesForLeaderLv20: +(LEADER_CUMULATIVE_EXP[19] / expPerCycle).toFixed(1),
    manualCyclesForLeaderLv30: +(LEADER_CUMULATIVE_EXP[29] / expPerCycle).toFixed(1),
    manualCyclesForOneNLv10Unsat: +(cum('N', 10) / fragPerCycleUnsat).toFixed(2),
    manualCyclesForDeckAvgLv5Unsat: +((15 * 100) / fragPerCycleUnsat).toFixed(1), // 15種×平均100仮定
  }));
}
const perManualOnly = totals(1, 0, skipTables.recommended);
console.log('per-manual-only', JSON.stringify({
  fragmentsUnsaturated: +perManualOnly.fragmentsBase.toFixed(1),
  fragmentsSaturated: +(perManualOnly.fragmentsBase + perManualOnly.conversionSaturated).toFixed(1),
  expInclMemory: +(perManualOnly.exp + perManualOnly.memory * 10).toFixed(1),
  manualRunsForLeaderLv10: +(LEADER_CUMULATIVE_EXP[9] / (perManualOnly.exp + perManualOnly.memory * 10)).toFixed(2),
  manualRunsForLeaderLv20: +(LEADER_CUMULATIVE_EXP[19] / (perManualOnly.exp + perManualOnly.memory * 10)).toFixed(1),
  manualRunsForLeaderLv30: +(LEADER_CUMULATIVE_EXP[29] / (perManualOnly.exp + perManualOnly.memory * 10)).toFixed(1),
}));
// 初期所持（収集開始点）
const p = createProfile();
console.log('initial-owned-kinds', Object.keys(p.ownedCardCounts).length,
  'initial-coins', p.coins);

// ---- カード収集モンテカルロ（初期所持から。手動はランダムルート+実抽選テーブル） ----
import { drawRewards } from '../src/run/run.js';
function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rarityOf = Object.fromEntries(CARD_POOL.map(c => [c.cardId, c.rarity]));
rarityOf.toy_u08 = 'SR';
function grantSim(owned, cardId) {
  const n = owned[cardId] || 0;
  if (n >= 3) return DUPLICATE_MATERIALS[rarityOf[cardId]];
  owned[cardId] = n + 1; return 0;
}
function manualRunCards(rng, owned) {
  const map = generateMap(Math.floor(rng() * 1e9), 'toy');
  const routes = enumerateRoutes(map);
  const route = routes[Math.floor(rng() * routes.length)];
  let conversion = 0, cards = 0;
  const rngObj = { random: rng };
  for (const node of route) {
    let ids = [];
    if (node.type === 'battle') ids = drawRewards('normal', rngObj);
    else if (node.type === 'elite') ids = drawRewards('elite', rngObj);
    else if (node.type === 'midboss') ids = [...drawRewards('midboss', rngObj), 'toy_u08'];
    else if (node.type === 'finalboss') ids = drawRewards('finalboss', rngObj);
    else if (node.type === 'chest') ids = drawRewards('chest', rngObj);
    else if (node.type === 'event' && rng() < 4 / 15) ids = drawRewards('chest', rngObj);
    for (const id of ids) { conversion += grantSim(owned, id); cards++; }
  }
  return { conversion, cards };
}
function skipCard(rng, owned, table) {
  const roll = rng();
  const rarity = roll < table.cardN ? 'N' : roll < table.cardN + table.cardR ? 'R' : null;
  if (!rarity) return 0;
  const faction = rng() < 0.7 ? 'toy' : 'neutral';
  let pool = CARD_POOL.filter(c => c.rarity === rarity && c.faction === faction);
  if (!pool.length) pool = CARD_POOL.filter(c => c.rarity === rarity);
  return grantSim(owned, pool[Math.floor(rng() * pool.length)].cardId);
}
const TRIALS = 2000;
for (const [tableName, skip] of Object.entries(skipTables)) {
  const checkpoints = { 'manual1': [], 'manual1+30skip': [], 'manual5': [], 'manual5+70skip': [],
    'manual10': [], 'manual10+110skip': [] };
  for (let t = 0; t < TRIALS; t++) {
    const rng = mulberry(12345 + t);
    const owned = { ...createProfile().ownedCardCounts };
    let conversion = 0;
    const snap = (label, o, conv) => checkpoints[label].push({
      kinds: Object.keys(o).length,
      nrKinds: Object.keys(o).filter(id => ['N', 'R'].includes(rarityOf[id])).length,
      fullCopies: Object.values(o).filter(n => n >= 3).length,
      conversion: conv,
    });
    const withSkips = (label, count) => {
      const o = { ...owned }; let conv = conversion;
      for (let i = 0; i < count; i++) conv += skipCard(rng, o, skip);
      snap(label, o, conv);
    };
    for (let m = 1; m <= 10; m++) {
      conversion += manualRunCards(rng, owned).conversion;
      if (m === 1) { snap('manual1', owned, conversion); withSkips('manual1+30skip', 30); }
      if (m === 5) { snap('manual5', owned, conversion); withSkips('manual5+70skip', 70); }
      if (m === 10) { snap('manual10', owned, conversion); withSkips('manual10+110skip', 110); }
    }
  }
  console.log(`collection-${tableName} (trials=${TRIALS})`);
  for (const [label, rows] of Object.entries(checkpoints)) {
    const avg = k => rows.reduce((a, r) => a + r[k], 0) / rows.length;
    console.log(`  ${label}`, JSON.stringify({
      kinds: +avg('kinds').toFixed(1), nrKinds: +avg('nrKinds').toFixed(1),
      fullCopiesKinds: +avg('fullCopies').toFixed(1), conversionFragments: +avg('conversion').toFixed(0) }));
  }
}
