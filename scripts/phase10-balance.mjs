// Phase 10 バランス簡易実測: 限定7種入りデッキ vs おもちゃの国 敵7種。
// プレイヤー側はルールAI（balanced・探索なし）、敵側は現行探索AI。
// 数値調整は行わない。結果は results/phase10-balance.json へ保存する。
import { writeFileSync, mkdirSync } from 'node:fs';
import { createBattle } from '../src/engine/engine.js';
import { chooseAction, chooseActionWithStats } from '../src/ai/rule-agent.js';
import { ENEMIES } from '../src/data/enemies.js';
import { getCard, getLeader, LIMITED_GACHA_CARD_IDS }
  from '../src/data/cards.js';

const SEEDS = Number(process.argv[2] || 30);
const d = pairs => pairs.flatMap(([id, n]) => Array(n).fill(id));
// 25枚・同一3枚以内。限定7種を各1〜2枚、残りは人形展開＋破壊系の既存カード。
export const LIMITED_DECK = d([
  // Phase 10 限定7種（計10枚）
  ['toy_s10', 2], ['toy_u18', 2], ['toy_u19', 1], ['toy_u20', 1],
  ['toy_u21', 2], ['toy_u22', 1], ['toy_s11', 1],
  // 既存カード（計15枚）
  ['toy_u01', 3], ['toy_u03', 3], ['toy_s01', 2], ['toy_u09', 2],
  ['toy_u13', 2], ['toy_s05', 1], ['neu_s07', 2],
]);
if (LIMITED_DECK.length !== 25) throw new Error('deck size');

const pct = (n, den) => den ? +(n / den * 100).toFixed(1) : null;
const avg = xs => xs.length
  ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2) : null;

function playBattle(enemy, seed) {
  const b = createBattle({
    seed, decks: [[...LIMITED_DECK], [...enemy.deck]], deckSizes: [25, 20],
    leaders: [getLeader('traveler'),
      { leaderId: enemy.leaderId, name: enemy.name, maxHp: enemy.maxHp,
        passive: null, active: null, enemyKind: enemy.kind }],
    maxHp: [30, enemy.maxHp], startHp: [30, enemy.maxHp],
    firstPlayer: 0, boss: enemy.boss, fusionSide: 1,
    deckLevels: [LIMITED_DECK.map(() => 1), [...enemy.deckLevels]],
  });
  b.apply({ type: 'mulligan', indices: [] });
  let actions = 0, illegal = 0;
  const played = {};
  while (b.winner === null && actions < 2000) {
    const side = b.current;
    const legal = b.legalActions(side);
    const a = side === 1
      ? chooseActionWithStats(b.observation(side), legal, enemy.aiStyle).action
      : chooseAction(b.observation(side), legal, 'balanced', { search: false });
    if (!a || !legal.some(x => JSON.stringify(x) === JSON.stringify(a))) {
      illegal += 1; break;
    }
    if (side === 0 && a.type === 'play') {
      const id = b.hand[0][a.handIndex];
      played[id] = (played[id] || 0) + 1;
    }
    b.apply(a); actions += 1;
  }
  const ev = b.publicEvents;
  const count = (type, pred = () => true) =>
    ev.filter(e => e.type === type && e.side === 0 && pred(e)).length;
  return {
    winner: b.winner === 0 ? 'player' : b.winner === 1 ? 'enemy' : 'draw',
    turns: b.playerTurns, illegal, abnormal: b.winner === null, played,
    destroyed: b.destroyedCount[0],
    triggers: {
      boardFilled: count('board_filled'),
      tierAwaken: count('tier_awaken'),
      tierBlast: count('tier_blast'),
      requiemTrigger: count('attack_trigger'),
      auraDraw: count('leader_aura_trigger',
        e => e.kind === 'drawOnFirstDeckDeath'),
      auraDot: count('leader_aura_trigger',
        e => e.kind === 'dotEnemyLeader'),
      fizzle: count('effect_fizzle'),
    },
  };
}

const started = Date.now();
const perEnemy = [];
const allRows = [];
for (const enemy of ENEMIES) {
  const rows = [];
  for (let i = 0; i < SEEDS; i++)
    rows.push(playBattle(enemy, 20261224 + i * 7919));
  allRows.push(...rows);
  const wins = rows.filter(r => r.winner === 'player').length;
  perEnemy.push({
    enemyId: enemy.enemyId, name: enemy.name, kind: enemy.kind,
    aiStyle: enemy.aiStyle, n: rows.length, wins,
    winRate: pct(wins, rows.length),
    losses: rows.filter(r => r.winner === 'enemy').length,
    draws: rows.filter(r => r.winner === 'draw').length,
    abnormal: rows.filter(r => r.abnormal).length,
    illegal: rows.reduce((s, r) => s + r.illegal, 0),
    avgTurns: avg(rows.map(r => r.turns)),
    avgDestroyed: avg(rows.map(r => r.destroyed)),
  });
  console.log(`${enemy.name}: 勝率${pct(wins, rows.length)}% (${wins}/${rows.length})`);
}
const deckCounts = {};
for (const id of LIMITED_DECK) deckCounts[id] = (deckCounts[id] || 0) + 1;
const playedTotal = {};
for (const r of allRows)
  for (const [id, n] of Object.entries(r.played))
    playedTotal[id] = (playedTotal[id] || 0) + n;
const cardUse = LIMITED_GACHA_CARD_IDS.map(cardId => ({
  cardId, name: getCard(cardId).name, copies: deckCounts[cardId],
  playedTotal: playedTotal[cardId] || 0,
  playedPerBattle: +((playedTotal[cardId] || 0) / allRows.length).toFixed(2),
  useRatePerCopy: pct(playedTotal[cardId] || 0,
    allRows.length * deckCounts[cardId]),
}));
const triggerTotals = {};
for (const r of allRows)
  for (const [k, n] of Object.entries(r.triggers))
    triggerTotals[k] = (triggerTotals[k] || 0) + n;
const wins = allRows.filter(r => r.winner === 'player').length;
const result = {
  phase: 'Phase 10 バランス簡易実測（数値変更なし）',
  method: 'プレイヤー: ルールAI balanced・探索なし / 敵: 現行探索AI（敵種別style）',
  leader: 'traveler', deck: deckCounts, seedsPerEnemy: SEEDS,
  seedBase: 20261224, seedStep: 7919,
  elapsedMs: Date.now() - started,
  overall: {
    n: allRows.length, wins, winRate: pct(wins, allRows.length),
    losses: allRows.filter(r => r.winner === 'enemy').length,
    draws: allRows.filter(r => r.winner === 'draw').length,
    abnormal: allRows.filter(r => r.abnormal).length,
    illegal: allRows.reduce((s, r) => s + r.illegal, 0),
    avgTurns: avg(allRows.map(r => r.turns)),
    avgDestroyed: avg(allRows.map(r => r.destroyed)),
  },
  perEnemy, cardUse,
  triggersPerBattle: Object.fromEntries(Object.entries(triggerTotals)
    .map(([k, n]) => [k, +(n / allRows.length).toFixed(2)])),
  triggerTotals,
};
mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/phase10-balance.json', import.meta.url),
  JSON.stringify(result, null, 2) + '\n');
console.log(`全体: 勝率${result.overall.winRate}% (${wins}/${allRows.length}) ` +
  `平均ターン${result.overall.avgTurns} 平均累計破壊${result.overall.avgDestroyed} ` +
  `異常${result.overall.abnormal} 不正手${result.overall.illegal}`);
for (const c of cardUse)
  console.log(`${c.cardId} ${c.name}: ${c.copies}枚 使用${c.playedTotal}回 ` +
    `(${c.playedPerBattle}/戦・1枚あたり${c.useRatePerCopy}%)`);
console.log('発動/戦:', JSON.stringify(result.triggersPerBattle));
