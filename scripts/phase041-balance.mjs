// Phase 04.1 バランス実測（敵デッキLv・性能帯・費用）
// 使い方: node scripts/finalboss-balance.mjs <対象ルート> <ラベル>
// 例: node scripts/finalboss-balance.mjs ../storybook-museb-phase03.3g old
//     node scripts/finalboss-balance.mjs . new
// 同一シード・同一方策（ルールAI同士。人間勝率ではない）で旧新を比較する。
// 数値調整は行わない。
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';

const targetRoot = resolve(process.argv[2] || '.');
const label = process.argv[3] || 'new';
const imp = rel => import(pathToFileURL(join(targetRoot, rel)).href);
const { createBattle } = await imp('src/engine/engine.js');
const { chooseAction } = await imp('src/ai/rule-agent.js');
const { getEnemy } = await imp('src/data/enemies.js');
const { resolveCard } = await imp('src/data/growth.js');
const run = await imp('src/run/run.js');
const { createProfile, createRun, planRoute, buildBattleConfig, completeBattle,
  openChest, getEventState, applyEventChoice, restChoice, applyExchange,
  pendingExchangeOffers, openBossPrep, closeBossPrep, bossPrepDeckEdit } = run;

const SEEDS = 200;
function playBattle(config, enemyStyle = 'balanced') {
  const b = createBattle(config);
  b.apply({ type: 'mulligan', indices: [] });
  let actions = 0;
  while (b.winner === null && actions < 2000) {
    const side = b.current;
    const a = chooseAction(b.observation(side), b.legalActions(side),
      side === 1 ? enemyStyle : 'balanced');
    if (!a) break;
    b.apply(a); actions++;
  }
  const awakened = b.publicEvents.some(e =>
    e.type === 'boss_awakening' || e.type === 'boss_buff');
  const bears = b.publicEvents
    .filter(e => e.type === 'boss_awakening')
    .reduce((n, e) => n + (e.summonedUids?.length || 0), 0);
  return { winner: b.winner === 0 ? 'player' : b.winner === 1 ? 'enemy' : 'draw',
    hp: [...b.hp], playerTurns: b.playerTurns, abnormal: b.winner === null,
    awakened, bears };
}
const pct = (n, d) => d ? +(n / d * 100).toFixed(1) : null;
function summarize(rows) {
  const wins = rows.filter(r => r.winner === 'player').length;
  const awakenedRows = rows.filter(r => r.awakened);
  return {
    n: rows.length, wins, winRate: pct(wins, rows.length),
    draws: rows.filter(r => r.winner === 'draw').length,
    abnormal: rows.filter(r => r.abnormal).length,
    avgTurns: +(rows.reduce((a, r) => a + r.playerTurns, 0) / rows.length).toFixed(2),
    avgPlayerHpLeft: +(rows.reduce((a, r) => a + Math.max(0, r.hp[0]), 0) / rows.length).toFixed(2),
    awakeningRate: pct(awakenedRows.length, rows.length),
    winRateWhenAwakened: pct(
      awakenedRows.filter(r => r.winner === 'player').length, awakenedRows.length),
    avgBearsSummoned: +(rows.reduce((a, r) => a + r.bears, 0) / rows.length).toFixed(2),
  };
}
function growthProfile(deckLevel = 5, leaderExp = 440) {
  const profile = createProfile();
  if (deckLevel > 1)
    for (const id of new Set(profile.deck)) profile.cardLevels[id] = deckLevel;
  profile.leaderProgress.traveler.exp = leaderExp;
  return profile;
}
// 単独戦: 敵種別 × プレイヤーデッキLv1/5/10（リーダーLv1固定、満HP・初期デッキ）
// ＋最終ボスはデッキLv5+リーダーLv10（従来growth条件）も測る
const SOLO_ENEMIES = [
  ['normal', 'lost-paper-soldier', 'battle'],
  ['elite-conductor', 'toy-train-conductor', 'elite'],
  ['elite-captain', 'clockwork-knight-captain', 'elite'],
  ['midboss', 'plush-guardian', 'midboss'],
  ['finalboss', 'forgotten-doll-girl', 'finalboss'],
];
const solo = {};
for (const [name, enemyId, type] of SOLO_ENEMIES) {
  solo[name] = {};
  for (const deckLevel of [1, 5, 10]) {
    const rows = [];
    for (let s = 1; s <= SEEDS; s++) {
      const profile = growthProfile(deckLevel, 0);
      const r = createRun(profile, { seed: 9000 + s });
      const node = r.map.layers.flat().find(n => n.type === type) ||
        r.map.layers[0][0];
      node.type = type; node.enemyId = enemyId;
      rows.push(playBattle(buildBattleConfig(profile, r, node, 50000 + s),
        getEnemy(enemyId).aiStyle));
    }
    solo[name]['deckLv' + deckLevel] = summarize(rows);
    console.log(label, 'solo', name, 'deckLv' + deckLevel,
      JSON.stringify(solo[name]['deckLv' + deckLevel]));
  }
}
{
  const rows = [];
  for (let s = 1; s <= SEEDS; s++) {
    const profile = growthProfile(5, 440);
    const r = createRun(profile, { seed: 9000 + s });
    const node = r.map.layers.flat().find(n => n.type === 'finalboss') ||
      r.map.layers[0][0];
    node.type = 'finalboss'; node.enemyId = 'forgotten-doll-girl';
    rows.push(playBattle(buildBattleConfig(profile, r, node, 50000 + s),
      getEnemy('forgotten-doll-girl').aiStyle));
  }
  solo.finalboss.growthDeckLv5LeaderLv10 = summarize(rows);
  console.log(label, 'solo finalboss growth', JSON.stringify(solo.finalboss.growthDeckLv5LeaderLv10));
}
// ルート全体（星座マップ、即時交換＋ボス前編集あり、Lv1）
const RARITY_SCORE = { N: 1, R: 2, SR: 3, UR: 4 };
const cardScore = (id, level = 1) => {
  const c = resolveCard(id, level);
  return RARITY_SCORE[c.rarity] * 10 + (c.atk || 0) + (c.hp || 0) - c.cost;
};
function doExchanges(profile, r) {
  for (const offer of pendingExchangeOffers(r)) {
    const cand = cardScore(offer.cardId,
      r.growthSnapshot.cardLevels[offer.cardId] ?? 1);
    let weakest = -1, weakestScore = Infinity;
    r.deck.forEach((id, i) => {
      if (id === offer.cardId) return;
      const sc = cardScore(id, r.growthSnapshot.cardLevels[id] ?? 1);
      if (sc < weakestScore) { weakestScore = sc; weakest = i; }
    });
    try {
      applyExchange(profile, r, offer.id,
        weakest >= 0 && cand > weakestScore ? weakest : null);
    } catch { try { applyExchange(profile, r, offer.id, null); } catch {} }
  }
}
function prepEdit(profile, r, node) {
  openBossPrep(r, node.id);
  const pool = [...profile.unlockedCards]
    .sort((a, b) => cardScore(b, r.growthSnapshot.cardLevels[b] ?? 1) -
                    cardScore(a, r.growthSnapshot.cardLevels[a] ?? 1));
  const deck = [];
  for (const id of pool) {
    const owned = profile.ownedCardCounts?.[id] ?? 3;
    for (let i = 0; i < Math.min(3, owned) && deck.length < 20; i++) deck.push(id);
    if (deck.length >= 20) break;
  }
  if (deck.length === 20) { try { bossPrepDeckEdit(profile, r, deck); } catch {} }
  closeBossPrep(r);
}
function simulateRun(seed, policy) {
  const profile = createProfile();
  const materialsBefore = profile.materials;
  const r = createRun(profile, { seed });
  const route = planRoute(r.map, { prefer: policy });
  let battles = 0, failAt = null, reachedFinal = false, finalAwakened = false;
  for (const node of route) {
    if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type)) {
      battles++;
      if (node.type === 'midboss' || node.type === 'finalboss')
        prepEdit(profile, r, node);
      if (node.type === 'finalboss') reachedFinal = true;
      const enemy = getEnemy(node.enemyId);
      const res = playBattle(
        buildBattleConfig(profile, r, node, seed * 100 + node.layer),
        enemy.aiStyle);
      if (node.type === 'finalboss') finalAwakened = res.awakened;
      completeBattle(profile, r, node.id,
        { winner: res.winner, endHp: Math.max(0, res.hp[0]) });
      doExchanges(profile, r);
      if (res.winner !== 'player') { failAt = node.type; break; }
    } else if (node.type === 'chest') {
      openChest(profile, r, node.id); doExchanges(profile, r);
    } else if (node.type === 'rest') {
      restChoice(profile, r, node.id, 'heal');
    } else if (node.type === 'event') {
      const st = getEventState(r, node);
      const tries = [['heal', {}], ['play', {}],
        ['buff', { targetCardId: r.deck.find(id => id.includes('_u')) }],
        ['box0', {}], ['invite', {}], ['watch', {}], ['leave', {}]];
      let done = false;
      for (const [cid, opts] of tries) {
        try { applyEventChoice(profile, r, node.id, cid, opts); done = true; break; }
        catch {}
      }
      if (!done) { failAt = 'event-stuck'; break; }
      doExchanges(profile, r);
    }
    if (r.status !== 'active') break;
  }
  return { cleared: r.status === 'cleared', battles, failAt, reachedFinal,
    finalAwakened, materialsGained: profile.materials - materialsBefore };
}
const route = {};
for (const policy of ['avoid', 'battle']) {
  const rows = Array.from({ length: SEEDS }, (_, i) =>
    simulateRun(3001 + i, policy));
  const cleared = rows.filter(r => r.cleared).length;
  const reached = rows.filter(r => r.reachedFinal);
  route[policy] = {
    n: SEEDS, cleared, clearRate: pct(cleared, SEEDS),
    reachedFinalRate: pct(reached.length, SEEDS),
    finalWinRateWhenReached: pct(
      reached.filter(r => r.cleared).length, reached.length),
    awakeningRateWhenReached: pct(
      reached.filter(r => r.finalAwakened).length, reached.length),
    avgBattles: +(rows.reduce((a, r) => a + r.battles, 0) / SEEDS).toFixed(2),
    avgMaterialsGained: +(rows.reduce((a, r) => a + r.materialsGained, 0) / SEEDS).toFixed(1),
    failAt: rows.filter(r => !r.cleared)
      .reduce((m, r) => (m[r.failAt] = (m[r.failAt] || 0) + 1, m), {}),
  };
  console.log(label, 'route', policy, JSON.stringify(route[policy]));
}
// 強化費用到達周回数推定: ルート平均欠片獲得で割る（変換・交換所等は含まない下限寄り）
const { cardUpgradeTotalCost } = await imp('src/data/growth.js');
const deckIds = [...new Set(createProfile().deck)];
const costDeckLv5 = deckIds.reduce((a, id) => a + cardUpgradeTotalCost(id, 1, 5), 0);
const costDeckLv10 = deckIds.reduce((a, id) => a + cardUpgradeTotalCost(id, 1, 10), 0);
const costReach = {};
for (const policy of ['avoid', 'battle']) {
  const per = route[policy].avgMaterialsGained;
  costReach[policy] = { avgMaterialsPerRun: per,
    runsForDeckLv5: per ? +(costDeckLv5 / per).toFixed(1) : null,
    runsForDeckLv10: per ? +(costDeckLv10 / per).toFixed(1) : null };
}
const out = { label, targetRoot, seeds: SEEDS,
  note: 'ルールAI同士・同一シード・同一方策。人間勝率ではない。' +
    'solo=単独満HP・初期デッキ・リーダーLv1（growthのみリーダーLv10）、' +
    'route=星座マップLv1・即時交換＋ボス前編集（所持枚数内）あり。',
  bossMaxHp: getEnemy('forgotten-doll-girl').maxHp, solo, route,
  upgradeCosts: { deckUniqueCards: deckIds.length, costDeckLv5, costDeckLv10, costReach } };
writeFileSync(new URL(`../results/phase041-balance-${label}.json`, import.meta.url),
  JSON.stringify(out, null, 2));
console.log('wrote results/phase041-balance-' + label + '.json', JSON.stringify(out.upgradeCosts));
