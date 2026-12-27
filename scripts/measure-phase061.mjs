// Phase 06.1 実測: AI比較・Lv別/デッキタイプ別勝率・冒険効率・負荷
// 使い方: node scripts/measure-phase061.mjs [--quick]
import { writeFileSync, mkdirSync } from 'node:fs';
import { Battle } from '../src/engine/engine.js';
import { chooseAction } from '../src/ai/rule-agent.js';
import {
  createProfile, createRun, buildBattleConfig, ensureDeckRoom,
  getSelectedSavedDeck, saveSavedDeck,
} from '../src/run/run.js';
import { CARD_POOL } from '../src/data/run-masters.js';
import { DECK_THEMES } from '../src/data/deck-synergy.js';
import { buildDeckDraft } from '../src/run/deck-builder.js';
import { createAutoBattleAgent } from '../src/auto/policy.js';
import { runAutoAdventure } from '../src/auto/runner.js';
import { executeSkip } from '../src/run/skip.js';

const quick = process.argv.includes('--quick');
const root = new URL('..', import.meta.url).pathname;

function unlockedProfile({ level = 1, allCards = false } = {}) {
  const p = createProfile();
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.library.encounteredEnemies = ['plush-guardian', 'forgotten-doll-girl'];
  if (allCards) {
    for (const c of CARD_POOL) {
      if (!p.unlockedCards.includes(c.cardId)) p.unlockedCards.push(c.cardId);
      p.ownedCardCounts[c.cardId] = 3;
    }
    if (!p.unlockedCards.includes('toy_u08')) p.unlockedCards.push('toy_u08');
    p.ownedCardCounts.toy_u08 = 3;
  } else if (!p.unlockedCards.includes('toy_u08')) {
    p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
  }
  for (const id of p.unlockedCards) p.cardLevels[id] = level;
  p.leaderProgress.traveler.exp = level >= 10 ? 440 : level >= 5 ? 110 : 0;
  ensureDeckRoom(p);
  p.skip.tickets = 1000;
  p.skip.firstGrantClaimed.toy.normal = true;
  return p;
}
const ci95 = (wins, n) => {
  if (!n) return [0, 0];
  const p = wins / n, z = 1.96, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d;
  const m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [Math.max(0, c - m), Math.min(1, c + m)];
};
const avg = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
const median = xs => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

// --- 戦闘AI比較（同一シード・同一デッキ） ---
function battleOnce({ level, enemyType, seed, agent }) {
  const p = unlockedProfile({ level });
  const run = createRun(p, { seed: `measure:${seed}`, controlMode: 'auto' });
  const node = run.map.layers.flat().find(n => n.type === enemyType)
    || { id: 'measure-node', type: enemyType, enemyId: {
      battle: 'lost-paper-soldier', elite: 'toy-train-conductor',
      midboss: 'plush-guardian', finalboss: 'forgotten-doll-girl',
    }[enemyType], layer: 1, links: [] };
  const config = buildBattleConfig(p, run, node, seed);
  const battle = new Battle(config);
  const t0 = performance.now();
  let actions = 0, maxStepMs = 0;
  while (battle.winner === null && actions++ < 2000) {
    const side = battle.phase === 'mulligan' ? 0 : battle.current;
    const legal = battle.legalActions(side);
    const s0 = performance.now();
    const action = side === 0
      ? agent.choose(battle.observation(0), legal, {})
      : chooseAction(battle.observation(1), legal, config.aiStyle ?? 'balanced');
    if (side === 0) maxStepMs = Math.max(maxStepMs, performance.now() - s0);
    battle.apply(action);
  }
  return { win: battle.winner === 0, ms: performance.now() - t0, actions, maxStepMs };
}
const legacyAgent = createAutoBattleAgent(
  (obs, legal, style) => chooseAction(obs, legal, style, { search: false }));
const searchAgent = createAutoBattleAgent();
const battleSeeds = quick ? 12 : 40;
const aiCompare = [];
for (const level of [1, 5, 10]) {
  for (const enemyType of ['battle', 'elite', 'midboss', 'finalboss']) {
    for (const [name, agent] of [['legacy', legacyAgent], ['search-depth2', searchAgent]]) {
      const rs = [];
      for (let seed = 0; seed < battleSeeds; seed++)
        rs.push(battleOnce({ level, enemyType, seed: 1000 + seed, agent }));
      const wins = rs.filter(r => r.win).length;
      aiCompare.push({ level, enemyType, ai: name, battles: rs.length, wins,
        winRate: wins / rs.length, ci95: ci95(wins, rs.length),
        meanMs: avg(rs.map(r => r.ms)), medianMs: median(rs.map(r => r.ms)),
        maxStepMs: Math.max(...rs.map(r => r.maxStepMs)) });
      console.log(`battle Lv${level} ${enemyType} ${name}: ${wins}/${rs.length} ${avg(rs.map(r => r.ms)).toFixed(1)}ms`);
    }
  }
}

// --- デッキタイプ別（テーマ自動構築・全カード所持3枚・Lv5） ---
const deckTypes = [];
const themeSeeds = quick ? 6 : 16;
for (const theme of DECK_THEMES) {
  const p0 = unlockedProfile({ level: 5, allCards: true });
  const draft = buildDeckDraft(p0, { method: 'theme', themeId: theme.id });
  for (const enemyType of ['elite', 'midboss', 'finalboss']) {
    let wins = 0; const times = [];
    for (let seed = 0; seed < themeSeeds; seed++) {
      const p = unlockedProfile({ level: 5, allCards: true });
      const deck = getSelectedSavedDeck(p, 'traveler');
      saveSavedDeck(p, deck.deckId, { cards: draft.counts });
      const run = createRun(p, { seed: `theme:${seed}`, controlMode: 'auto' });
      const node = run.map.layers.flat().find(n => n.type === enemyType);
      const config = buildBattleConfig(p, run, node, 2000 + seed);
      const battle = new Battle(config);
      const t0 = performance.now();
      let guard = 0;
      while (battle.winner === null && guard++ < 2000) {
        const side = battle.phase === 'mulligan' ? 0 : battle.current;
        const legal = battle.legalActions(side);
        battle.apply(side === 0
          ? searchAgent.choose(battle.observation(0), legal, {})
          : chooseAction(battle.observation(1), legal, config.aiStyle ?? 'balanced'));
      }
      if (battle.winner === 0) wins++;
      times.push(performance.now() - t0);
    }
    deckTypes.push({ theme: theme.id, label: theme.label, enemyType,
      battles: themeSeeds, wins, winRate: wins / themeSeeds,
      ci95: ci95(wins, themeSeeds), meanMs: avg(times) });
    console.log(`theme ${theme.id} ${enemyType}: ${wins}/${themeSeeds}`);
  }
}

// --- 冒険方針別効率（プロフィール毎回初期化で比較可能に） ---
const adventure = [];
const advSeeds = quick ? 10 : 30;
for (const level of [1, 10]) {
  for (const policy of ['safe', 'balanced', 'reward', 'battle']) {
    const summaries = [], finalTimes = [];
    for (let seed = 0; seed < advSeeds; seed++) {
      const p = unlockedProfile({ level });
      let finalAt = null;
      const { summary } = runAutoAdventure(p, {
        seed: 3000 + seed, settings: { policy, speed: 'skip' },
        onNode: (node, elapsed) => {
          if (node.type === 'finalboss' && finalAt === null) finalAt = elapsed;
        },
      });
      summaries.push(summary);
      if (finalAt !== null) finalTimes.push(finalAt);
    }
    const clears = summaries.filter(s => s.cleared).length;
    adventure.push({ level, policy, runs: advSeeds, clears,
      clearRate: clears / advSeeds, ci95: ci95(clears, advSeeds),
      reachedMidbossRate: avg(summaries.map(s => s.reachedMidboss ? 1 : 0)),
      reachedFinalRate: avg(summaries.map(s => s.reachedFinalBoss ? 1 : 0)),
      meanMs: avg(summaries.map(s => s.durationMs)),
      medianMs: median(summaries.map(s => s.durationMs)),
      meanFinalArrivalMs: finalTimes.length ? avg(finalTimes) : null,
      meanEarned: {
        coins: avg(summaries.map(s => s.earned.coins)),
        fragments: avg(summaries.map(s => s.earned.fragments)),
        memory: avg(summaries.map(s => s.earned.memory)),
        exp: avg(summaries.map(s => s.earned.exp)),
        cardsN: avg(summaries.map(s => s.cards.N)),
        cardsR: avg(summaries.map(s => s.cards.R)),
        cardsSRUR: avg(summaries.map(s => s.cards.SR + s.cards.UR)),
      } });
    console.log(`adventure Lv${level} ${policy}: clear ${clears}/${advSeeds} ${avg(summaries.map(s => s.durationMs)).toFixed(0)}ms`);
  }
}

// --- 10周/100周負荷（開発環境のみ。プロフィール継続） ---
function loadTest(runs) {
  const p = unlockedProfile({ level: 10 });
  const cpu0 = process.cpuUsage();
  const mem0 = process.memoryUsage();
  const t0 = performance.now();
  let clears = 0;
  for (let i = 0; i < runs; i++) {
    const { summary } = runAutoAdventure(p, {
      seed: `load:${i}`, settings: { policy: 'balanced', speed: 'skip' } });
    if (summary.cleared) clears++;
  }
  const cpu = process.cpuUsage(cpu0);
  const mem = process.memoryUsage();
  return { runs, clears, wallMs: performance.now() - t0,
    cpuMs: (cpu.user + cpu.system) / 1000,
    heapUsedDeltaMB: (mem.heapUsed - mem0.heapUsed) / 1048576,
    rssDeltaMB: (mem.rss - mem0.rss) / 1048576,
    heapUsedMB: mem.heapUsed / 1048576 };
}
const load10 = loadTest(10);
console.log('load10', load10);
const load100 = quick ? null : loadTest(100);
if (load100) console.log('load100', load100);

// --- スキップ効率との比較（同一プロフィール条件で10周実行を3回） ---
const skipRuns = [];
for (let i = 0; i < 3; i++) {
  const p = unlockedProfile({ level: 10 });
  const r = executeSkip(p, { countryId: 'toy', difficulty: 'normal',
    leaderId: 'traveler', runCount: 10, activeRun: null });
  skipRuns.push({ coins: r.coins / 10, fragments: r.fragments / 10,
    memory: r.memory / 10, exp: r.exp / 10,
    cardsN: r.cardsN / 10, cardsR: r.cardsR / 10 });
}
const skipPerRun = Object.fromEntries(Object.keys(skipRuns[0])
  .map(k => [k, avg(skipRuns.map(r => r[k]))]));

const out = {
  measuredAt: new Date().toISOString(), quick,
  aiCompare, deckTypes, adventure, load10, load100, skipPerRun,
  manualReferencePhase06: {
    note: 'Phase 06設計実測（手動1周平均）。人間プレイではなく当時のシミュレーション値',
    coins: 50.11, fragments: 91.39, memory: 8.72, exp: 245.25, cards: 9.34,
  },
};
mkdirSync(root + 'results', { recursive: true });
writeFileSync(root + 'results/phase061-measure.json',
  JSON.stringify(out, null, 2) + '\n');
console.log('wrote results/phase061-measure.json');
