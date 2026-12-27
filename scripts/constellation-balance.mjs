// Phase 03.2 星座マップ生成実測＋変更前後バランス比較
// 生成: 10000シードのマス出現率（基本比率とは別に実測を集計）
// バランス: 旧マップ（legacy）と星座マップを同一シード・同一方策・
// ルールAI同士（人間勝率ではない）で比較する。数値調整は行わない。
import { writeFileSync } from 'node:fs';
import { createBattle } from '../src/engine/engine.js';
import { chooseAction } from '../src/ai/rule-agent.js';
import { getEnemy } from '../src/data/enemies.js';
import { MAP_GENERATION_CONFIG } from '../src/data/constellation.js';
import {
  createProfile, createRun, generateMap, generateLegacyMap, validateMap,
  planRoute, buildBattleConfig, completeBattle, openChest,
  getEventState, applyEventChoice, restChoice,
} from '../src/run/run.js';

// ---- 生成実測 ----
const GEN_SEEDS = 10000;
const counts = { battle: 0, elite: 0, event: 0, chest: 0, rest: 0 };
let fallbacks = 0, attemptsTotal = 0, eliteAvoid = 0, battleAvoid = 0;
for (let seed = 1; seed <= GEN_SEEDS; seed++) {
  const map = generateMap(seed);
  const v = validateMap(map);
  if (!v.ok) throw new Error(`seed ${seed}: ${v.errors.join('; ')}`);
  if (map.generation.usedFallback) fallbacks++;
  attemptsTotal += map.generation.attempts;
  if (v.hasEliteAvoidRoute) eliteAvoid++;
  if (v.hasAvoidBattlePath) battleAvoid++;
  for (const n of map.layers.flat())
    if ([1, 2, 4, 5].includes(n.layer)) counts[n.type]++;
}
const totalNodes = GEN_SEEDS * 12;
const generation = {
  seeds: GEN_SEEDS,
  baseWeights: MAP_GENERATION_CONFIG.weights,
  minimums: MAP_GENERATION_CONFIG.minimums,
  measuredCounts: counts,
  measuredRates: Object.fromEntries(Object.entries(counts)
    .map(([k, v]) => [k, +(v / totalNodes * 100).toFixed(2)])),
  avgAttempts: +(attemptsTotal / GEN_SEEDS).toFixed(2),
  fallbacks,
  eliteAvoidRouteRate: +(eliteAvoid / GEN_SEEDS * 100).toFixed(1),
  battleEliteAvoidRouteRate: +(battleAvoid / GEN_SEEDS * 100).toFixed(1),
};
console.log('generation', JSON.stringify(generation));

// ---- バランス比較 ----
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
  return {
    winner: b.winner === 0 ? 'player' : b.winner === 1 ? 'enemy' : 'draw',
    hp: [...b.hp],
  };
}
function simulateRun(seed, policy, mapKind) {
  const profile = createProfile(); // Lv1・初期デッキ（成長なしでマップ差だけを見る）
  const run = createRun(profile, { seed });
  if (mapKind === 'legacy') run.map = generateLegacyMap(seed);
  const route = planRoute(run.map, { prefer: policy });
  let battles = 0, reachedLayer = 0;
  for (const node of route) {
    reachedLayer = node.layer;
    if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type)) {
      battles++;
      const enemy = getEnemy(node.enemyId);
      const cfg = buildBattleConfig(profile, run, node, seed * 100 + node.layer);
      const r = playBattle(cfg, enemy.aiStyle);
      completeBattle(profile, run, node.id,
        { winner: r.winner, endHp: Math.max(0, r.hp[0]) });
      if (r.winner !== 'player')
        return { seed, cleared: false, reachedLayer, failAt: node.type, battles, hp: run.hp };
    } else if (node.type === 'chest') {
      openChest(profile, run, node.id);
    } else if (node.type === 'rest') {
      restChoice(profile, run, node.id, 'heal');
    } else if (node.type === 'event') {
      const tries = [['heal', {}], ['play', {}],
        ['buff', { targetCardId: run.deck.find(id => id.includes('_u')) }],
        ['box0', {}], ['invite', {}], ['watch', {}], ['leave', {}]];
      let done = false;
      for (const [cid, opts] of tries) {
        try { applyEventChoice(profile, run, node.id, cid, opts); done = true; break; }
        catch { /* 次の選択肢へ */ }
      }
      if (!done) return { seed, cleared: false, reachedLayer, failAt: 'event-stuck', battles, hp: run.hp };
    }
    if (run.status !== 'active') break;
  }
  return { seed, cleared: run.status === 'cleared', reachedLayer, battles, hp: run.hp };
}
const SEEDS = 200;
const balance = {};
for (const mapKind of ['legacy', 'constellation']) {
  balance[mapKind] = {};
  for (const policy of ['avoid', 'battle']) {
    const rows = Array.from({ length: SEEDS }, (_, i) =>
      simulateRun(3001 + i, policy, mapKind));
    const cleared = rows.filter(r => r.cleared).length;
    balance[mapKind][policy] = {
      seeds: SEEDS,
      cleared,
      clearRate: +(cleared / SEEDS * 100).toFixed(1),
      reachedMidboss: rows.filter(r => r.reachedLayer >= 3).length,
      reachedFinalboss: rows.filter(r => r.reachedLayer >= 6).length,
      avgBattles: +(rows.reduce((a, r) => a + r.battles, 0) / SEEDS).toFixed(2),
      avgHp: +(rows.reduce((a, r) => a + r.hp, 0) / SEEDS).toFixed(1),
      failAt: rows.filter(r => !r.cleared)
        .reduce((m, r) => (m[r.failAt] = (m[r.failAt] || 0) + 1, m), {}),
    };
    console.log(mapKind, policy, JSON.stringify(balance[mapKind][policy]));
  }
}
const out = {
  generatedAt: new Date().toISOString(),
  note: 'ルールAI同士・Lv1初期デッキ・即時交換/ボス前編集なし。人間勝率ではない。',
  generation, balance,
};
writeFileSync(new URL('../results/constellation-balance.json', import.meta.url),
  JSON.stringify(out, null, 2));
console.log('wrote results/constellation-balance.json');
