// Phase 41 おもちゃの国Hard AI実測（HP40/覚醒20・終演コスト6）（簡易）。
// プレイヤーは既存オート方針（balanced）、敵は既存adaptive AI。
// 数値は変更せず、指定デッキ・覚醒・再召喚条件のまま測定する。
import { Battle } from '../src/engine/engine.js';
import { chooseAction } from '../src/ai/rule-agent.js';
import { autoBattleAgent } from '../src/auto/policy.js';
import { resolveLeader } from '../src/data/growth.js';
import { CARD_MAP, COLLECTIBLE_CARDS } from '../src/data/cards.js';
import { buildAutoDeck } from '../src/run/deck-builder.js';
import {
  createProfile, createRun, buildBattleConfig, ensureDifficultyProgress,
} from '../src/run/run.js';

function profile() {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true;
  p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl')) p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play')) p.unlockedLaws.push('endless-play');
  ensureDifficultyProgress(p);
  return p;
}

function configFor(condition, seed) {
  const p = profile();
  const run = createRun(p, { seed, difficulty: 'hard' });
  const config = buildBattleConfig(p, run, 'finalboss', seed);
  if (condition.leaderId !== 'traveler' || condition.leaderLevel !== 1) {
    config.leaders[0] = resolveLeader(condition.leaderId, condition.leaderLevel);
    config.maxHp[0] = config.leaders[0].maxHp;
    config.startHp[0] = config.leaders[0].maxHp;
  }
  if (condition.lawId) config.law = condition.lawId;
  if (condition.deck === 'auto-all') {
    p.unlockedCards = COLLECTIBLE_CARDS.map(c => c.cardId);
    p.ownedCardCounts = Object.fromEntries(
      COLLECTIBLE_CARDS.map(c => [c.cardId, 3]));
    p.cardLevels = Object.fromEntries(
      COLLECTIBLE_CARDS.map(c => [c.cardId, condition.cardLevel]));
    const built = buildAutoDeck(p, { leaderId: condition.leaderId });
    config.decks[0] = Object.entries(built.counts)
      .flatMap(([id, n]) => Array(n).fill(id));
    condition.deckCards = [...config.decks[0]];
  }
  if (condition.cardLevel > 1) {
    config.deckLevels[0] = config.decks[0].map(() => condition.cardLevel);
    config.cardLevels[0] = Object.fromEntries(
      Object.values(CARD_MAP).filter(c => c.collectible)
        .map(c => [c.cardId, condition.cardLevel]));
  }
  return config;
}

function measure(condition, battles = 100) {
  let wins = 0, losses = 0, draws = 0, awakened = 0, revives = 0;
  let turns = 0, winHp = 0, actions = 0;
  const started = performance.now();
  for (let i = 0; i < battles; i++) {
    const config = configFor(condition, 40000 + i);
    const battle = new Battle(config);
    let guard = 0;
    while (battle.winner === null) {
      if (++guard > 2000) throw new Error(`action limit: ${condition.id}/${i}`);
      const side = battle.phase === 'mulligan' ? 0 : battle.current;
      const legal = battle.legalActions(side);
      const obs = battle.observation(side);
      const action = side === 0
        ? autoBattleAgent.choose(obs, legal, { policy: 'balanced' })
        : chooseAction(obs, legal, config.aiStyle);
      battle.apply(action);
      actions++;
    }
    const result = battle.result();
    if (result.winner === 'player') { wins++; winHp += result.hp[0]; }
    else if (result.winner === 'enemy') losses++;
    else draws++;
    if (battle.bossState.awakeningUsed) awakened++;
    revives += battle.bossState.reviveAttempts;
    turns += result.playerTurns;
  }
  const p = wins / battles;
  const z = 1.96;
  const denom = 1 + z * z / battles;
  const center = (p + z * z / (2 * battles)) / denom;
  const margin = z * Math.sqrt((p * (1 - p) + z * z / (4 * battles)) / battles) / denom;
  return {
    ...condition, battles, wins, losses, draws,
    winRate: p,
    winRateCi95: [Math.max(0, center - margin), Math.min(1, center + margin)],
    awakenedRate: awakened / battles,
    avgReviveAttempts: revives / battles,
    avgPlayerTurns: turns / battles,
    avgWinHp: wins ? winHp / wins : null,
    avgActions: actions / battles,
    seconds: (performance.now() - started) / 1000,
  };
}

const conditions = [
  { id: 'traveler-lv1-initial', leaderId: 'traveler', leaderLevel: 1,
    cardLevel: 1, lawId: null },
  { id: 'doll-girl-lv30-cards-lv10-initial-deck', leaderId: 'doll-girl',
    leaderLevel: 30, cardLevel: 10, lawId: 'endless-play' },
  { id: 'doll-girl-lv30-cards-lv10-auto-deck-all-cards', leaderId: 'doll-girl',
    leaderLevel: 30, cardLevel: 10, lawId: 'endless-play', deck: 'auto-all' },
];
const battles = Number(process.argv[2] || 100);
const results = [];
for (const c of conditions.filter(c => !process.argv[3] || c.id === process.argv[3])) {
  const r = measure(c, battles);
  results.push(r);
  console.error(`${c.id}: ${r.wins}/${battles} (${(r.winRate * 100).toFixed(1)}%)`);
}
console.log(JSON.stringify(results, null, 2));
