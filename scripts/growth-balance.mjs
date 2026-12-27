// Phase 03 バランス実測: ラン条件比較・敵単独Lv帯・周回シミュレーション
// 方策はルールAI同士の機械的方策であり、人間のクリア率ではない。
import { writeFileSync, mkdirSync } from 'node:fs';
import { createBattle } from '../src/engine/engine.js';
import { chooseAction } from '../src/ai/rule-agent.js';
import { ENEMIES, getEnemy } from '../src/data/enemies.js';
import { getCard } from '../src/data/cards.js';
import { resolveCard, cardUpgradeCost } from '../src/data/growth.js';
import {
  createProfile, createRun, planRoute, buildBattleConfig, completeBattle,
  openChest, getEventState, applyEventChoice, restChoice, applyExchange,
  pendingExchangeOffers, openBossPrep, closeBossPrep, bossPrepDeckEdit,
  upgradeCard, useMemoryFragments, finishReturn, retreat, cardLevelOf,
  leaderLevelOf,
} from '../src/run/run.js';

const RARITY_SCORE = { N: 1, R: 2, SR: 3, UR: 4 };
function cardScore(id, level = 1) {
  const c = resolveCard(id, level);
  return RARITY_SCORE[c.rarity] * 10 + (c.atk || 0) + (c.hp || 0) - c.cost;
}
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
  return { winner: b.winner === 0 ? 'player' : b.winner === 1 ? 'enemy' : 'draw',
           hp: [...b.hp], playerTurns: b.playerTurns, abnormal: b.winner === null };
}
// 即時交換方策: 候補スコアがデッキ最弱より高い場合のみ最弱と交換
function doExchanges(profile, run) {
  for (const offer of pendingExchangeOffers(run)) {
    const candScore = cardScore(offer.cardId, run.growthSnapshot.cardLevels[offer.cardId] ?? 1);
    let weakest = -1, weakestScore = Infinity;
    run.deck.forEach((id, i) => {
      if (id === offer.cardId) return;
      const s = cardScore(id, run.growthSnapshot.cardLevels[id] ?? 1);
      if (s < weakestScore) { weakestScore = s; weakest = i; }
    });
    try {
      applyExchange(profile, run, offer.id,
        weakest >= 0 && candScore > weakestScore ? weakest : null);
    } catch { try { applyExchange(profile, run, offer.id, null); } catch {} }
  }
}
// ボス前編集方策: 解放済みプールからスコア上位で20枚を再構築（最大3枚）
function prepEdit(profile, run, node) {
  openBossPrep(run, node.id);
  const pool = [...profile.unlockedCards]
    .sort((a, b) => cardScore(b, run.growthSnapshot.cardLevels[b] ?? 1) -
                    cardScore(a, run.growthSnapshot.cardLevels[a] ?? 1));
  const deck = [];
  for (const id of pool) {
    for (let i = 0; i < 3 && deck.length < 20; i++) deck.push(id);
    if (deck.length >= 20) break;
  }
  if (deck.length === 20) {
    try { bossPrepDeckEdit(profile, run, deck); } catch {}
  }
  closeBossPrep(run);
}
function growthProfile() {
  // 成長条件: 初期デッキのカードLv5＋リーダーLv10（解放範囲は初期のまま）
  const profile = createProfile();
  for (const id of new Set(profile.deck)) profile.cardLevels[id] = 5;
  profile.leaderProgress.traveler.exp = 440;
  return profile;
}
function simulateRun(seed, { policy, exchange, prep, growth, profile = null }) {
  profile = profile || (growth ? growthProfile() : createProfile());
  const run = createRun(profile, { seed });
  const route = planRoute(run.map, { prefer: policy });
  let reached = 0, battles = 0, failAt = null;
  for (const node of route) {
    reached = node.layer;
    if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type)) {
      battles++;
      if (prep && (node.type === 'midboss' || node.type === 'finalboss'))
        prepEdit(profile, run, node);
      const enemy = getEnemy(node.enemyId);
      const cfg = buildBattleConfig(profile, run, node, seed * 100 + node.layer);
      const r = playBattle(cfg, enemy.aiStyle);
      completeBattle(profile, run, node.id,
        { winner: r.winner, endHp: Math.max(0, r.hp[0]) });
      if (exchange) doExchanges(profile, run);
      else for (const o of pendingExchangeOffers(run))
        try { applyExchange(profile, run, o.id, null); } catch {}
      if (r.winner !== 'player') { failAt = node.type; break; }
    } else if (node.type === 'chest') {
      openChest(profile, run, node.id);
      if (exchange) doExchanges(profile, run);
      else for (const o of pendingExchangeOffers(run))
        try { applyExchange(profile, run, o.id, null); } catch {}
    } else if (node.type === 'rest') {
      restChoice(profile, run, node.id, 'heal');
    } else if (node.type === 'event') {
      getEventState(run, node);
      const tries = [['heal', {}], ['play', {}],
        ['buff', { tempBuffCardId: run.deck.find(id => id.includes('_u')) }],
        ['box0', {}], ['invite', {}], ['watch', {}], ['leave', {}]];
      for (const [cid, opts] of tries) {
        try { applyEventChoice(profile, run, node.id, cid, opts); break; } catch {}
      }
    }
    if (run.status !== 'active') break;
  }
  const cleared = run.status === 'cleared';
  if (run.status === 'active') retreat(run);
  finishReturn(profile, run);
  return { seed, cleared, reachedLayer: reached, failAt, battles,
           earned: { ...run.earned }, hp: run.hp };
}
const summarize = rows => ({
  runs: rows.length,
  clearRate: +(rows.filter(r => r.cleared).length / rows.length).toFixed(3),
  avgReachedLayer: +(rows.reduce((a, r) => a + r.reachedLayer, 0) / rows.length).toFixed(2),
  failAt: rows.filter(r => !r.cleared)
    .reduce((m, r) => (m[r.failAt] = (m[r.failAt] || 0) + 1, m), {}),
  avgEarned: {
    coins: +(rows.reduce((a, r) => a + r.earned.coins, 0) / rows.length).toFixed(1),
    fragments: +(rows.reduce((a, r) => a + r.earned.fragments, 0) / rows.length).toFixed(1),
    memory: +(rows.reduce((a, r) => a + r.earned.memory, 0) / rows.length).toFixed(2),
    exp: +(rows.reduce((a, r) => a + r.earned.exp, 0) / rows.length).toFixed(1),
  },
});

const SEEDS = 200;
const conditions = [
  ['avoid-noexchange-noprep-lv1', { policy: 'avoid', exchange: false, prep: false, growth: false }],
  ['avoid-exchange-prep-lv1', { policy: 'avoid', exchange: true, prep: true, growth: false }],
  ['battle-noexchange-noprep-lv1', { policy: 'battle', exchange: false, prep: false, growth: false }],
  ['battle-exchange-prep-lv1', { policy: 'battle', exchange: true, prep: true, growth: false }],
  ['mixed-exchange-prep-lv1', { policy: 'mixed', exchange: true, prep: true, growth: false }],
  ['battle-exchange-prep-growth', { policy: 'battle', exchange: true, prep: true, growth: true }],
  ['avoid-exchange-prep-growth', { policy: 'avoid', exchange: true, prep: true, growth: true }],
];
const runConditions = {};
for (const [name, opts] of conditions) {
  const rows = [];
  for (let i = 0; i < SEEDS; i++) rows.push(simulateRun(2001 + i, opts));
  runConditions[name] = summarize(rows);
  console.log(name, JSON.stringify(runConditions[name]));
}

// 敵7種単独（満HP・初期デッキ）Lv帯別
const soloConditions = [
  ['lv1-leader1', p => {}],
  ['lv1-leader10', p => { p.leaderProgress.traveler.exp = 440; }],
  ['decklv5-leader10', p => {
    for (const id of new Set(p.deck)) p.cardLevels[id] = 5;
    p.leaderProgress.traveler.exp = 440;
  }],
  ['decklv10-leader30', p => {
    for (const id of new Set(p.deck)) p.cardLevels[id] = 10;
    p.leaderProgress.traveler.exp = 56485;
  }],
];
const solo = {};
for (const enemy of ENEMIES) {
  solo[enemy.enemyId] = { name: enemy.name, kind: enemy.kind, maxHp: enemy.maxHp };
  for (const [name, setup] of soloConditions) {
    let wins = 0, turns = 0, hp = 0;
    const N = 100;
    for (let s = 1; s <= N; s++) {
      const profile = createProfile(); setup(profile);
      const run = createRun(profile, { seed: 9000 + s });
      const node = run.map.layers[0][0];
      node.type = enemy.kind === 'normal' ? 'battle' : enemy.kind;
      node.enemyId = enemy.enemyId;
      const r = playBattle(buildBattleConfig(profile, run, node, 50000 + s), enemy.aiStyle);
      if (r.winner === 'player') wins++;
      turns += r.playerTurns; hp += Math.max(0, r.hp[0]);
    }
    solo[enemy.enemyId][name] = { winRate: wins / N,
      avgTurns: +(turns / N).toFixed(1), avgHpLeft: +(hp / N).toFixed(1) };
  }
  console.log('solo', enemy.enemyId, JSON.stringify(solo[enemy.enemyId]));
}

// 周回シミュレーション: 恒久プロフィールで混合方策＋交換＋ボス前編集を繰り返す
// 強化方策: デッキ内カードを均等に（最もLvの低いものから）素材が足りる限り強化。
// 記憶の欠片は使用中リーダーへ随時使用。
function progression(seedBase, maxRuns = 60) {
  const profile = createProfile();
  const milestones = { firstUpgrade: null, firstCardLv5: null, firstCardLv10: null,
    deckAvgLv5: null, leaderLv10: null, leaderLv20: null, leaderLv30: null };
  let clears = 0, fragmentsEarned = 0, fragmentsSpent = 0, memoryEarned = 0;
  for (let runNo = 1; runNo <= maxRuns; runNo++) {
    const before = { ...profile, materials: profile.materials };
    const result = simulateRun(seedBase + runNo,
      { policy: 'mixed', exchange: true, prep: true, growth: false, profile });
    if (result.cleared) clears++;
    fragmentsEarned += result.earned.fragments;
    memoryEarned += result.earned.memory;
    while (profile.memoryFragments > 0) {
      try { useMemoryFragments(profile, profile.leaderId, 1); } catch { break; }
    }
    let upgraded = true;
    while (upgraded) {
      upgraded = false;
      const candidates = [...new Set(profile.deck)]
        .filter(id => profile.unlockedCards.includes(id) && cardLevelOf(profile, id) < 10)
        .sort((a, b) => cardLevelOf(profile, a) - cardLevelOf(profile, b) ||
          cardUpgradeCost(a, cardLevelOf(profile, a)) - cardUpgradeCost(b, cardLevelOf(profile, b)));
      for (const id of candidates) {
        if (profile.materials >= cardUpgradeCost(id, cardLevelOf(profile, id))) {
          const r = upgradeCard(profile, id);
          fragmentsSpent += r.cost;
          upgraded = true;
          if (milestones.firstUpgrade === null) milestones.firstUpgrade = runNo;
          break;
        }
      }
    }
    const levels = [...new Set(profile.deck)].map(id => cardLevelOf(profile, id));
    if (milestones.firstCardLv5 === null && Math.max(...levels) >= 5) milestones.firstCardLv5 = runNo;
    if (milestones.firstCardLv10 === null && Math.max(...levels) >= 10) milestones.firstCardLv10 = runNo;
    if (milestones.deckAvgLv5 === null &&
        levels.reduce((a, b) => a + b, 0) / levels.length >= 5) milestones.deckAvgLv5 = runNo;
    const lv = leaderLevelOf(profile, profile.leaderId);
    if (milestones.leaderLv10 === null && lv >= 10) milestones.leaderLv10 = runNo;
    if (milestones.leaderLv20 === null && lv >= 20) milestones.leaderLv20 = runNo;
    if (milestones.leaderLv30 === null && lv >= 30) milestones.leaderLv30 = runNo;
    if (milestones.leaderLv30 !== null && milestones.firstCardLv10 !== null) break;
  }
  return { clears, milestones, fragmentsEarned, fragmentsSpent, memoryEarned,
           finalLeaderLevel: leaderLevelOf(profile, profile.leaderId),
           unlockedCards: profile.unlockedCards.length };
}
const progressions = [];
for (let i = 0; i < 20; i++) {
  const p = progression(70000 + i * 1000);
  progressions.push(p);
  console.log('progression', i, JSON.stringify(p));
}
const median = arr => {
  const v = arr.filter(x => x !== null).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : null;
};
const progressionSummary = {
  profiles: progressions.length, maxRuns: 60,
  avgClears: +(progressions.reduce((a, p) => a + p.clears, 0) / progressions.length).toFixed(1),
  milestoneMedianRuns: Object.fromEntries(
    Object.keys(progressions[0].milestones).map(k =>
      [k, median(progressions.map(p => p.milestones[k]))])),
  milestoneReached: Object.fromEntries(
    Object.keys(progressions[0].milestones).map(k =>
      [k, progressions.filter(p => p.milestones[k] !== null).length])),
  avgFragmentsEarned: +(progressions.reduce((a, p) => a + p.fragmentsEarned, 0) / progressions.length).toFixed(0),
  avgFragmentsSpent: +(progressions.reduce((a, p) => a + p.fragmentsSpent, 0) / progressions.length).toFixed(0),
  avgMemoryEarned: +(progressions.reduce((a, p) => a + p.memoryEarned, 0) / progressions.length).toFixed(1),
};
console.log('progressionSummary', JSON.stringify(progressionSummary));

mkdirSync(new URL('../results', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/growth-balance.json', import.meta.url), JSON.stringify({
  generatedAt: new Date().toISOString(),
  note: 'ルールAI同士の機械的方策。交換=候補スコアがデッキ最弱より高い場合のみ交換。' +
        'ボス前編集=解放済みプールをスコア順に最大3枚で再構築。成長条件=初期デッキLv5+リーダーLv10。',
  runSeeds: SEEDS, runConditions, solo, progressionSummary, progressions,
}, null, 2));
console.log('wrote results/growth-balance.json');
