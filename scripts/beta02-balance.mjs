// Closed Beta 0.2 バランス検証: デッキタイプ8種 × 敵7種（ルールAI対AI）＋冒険クリア率
// プレイヤー側は従来ルールAI（balanced・探索なし）、敵側は現行探索AI。
// 数値は初期仮値の実測であり、このスクリプトはカード性能を変更しない。
import { writeFileSync, mkdirSync } from 'node:fs';
import { createBattle } from '../src/engine/engine.js';
import { chooseAction, chooseActionWithStats } from '../src/ai/rule-agent.js';
import { ENEMIES, getEnemy } from '../src/data/enemies.js';
import { getCard, getLeader, COLLECTIBLE_CARDS } from '../src/data/cards.js';
import {
  createProfile, createRun, planRoute, buildBattleConfig, completeBattle,
  openChest, getEventState, applyEventChoice, restChoice, applyExchange,
  pendingExchangeOffers, grantCards,
} from '../src/run/run.js';

const SEEDS = Number(process.argv[2] || 20);
const RUN_SEEDS = Number(process.argv[3] || 30);
const d = pairs => pairs.flatMap(([id, n]) => Array(n).fill(id));

// 25枚・同一3枚以内。低コスト枚数は結果へ併記する。
export const ARCHETYPES = {
  doll_swarm: { name: '人形展開', deck: d([
    ['toy_u01',3],['toy_u03',3],['toy_s01',3],['toy_u11',3],['toy_u13',2],
    ['toy_s04',2],['toy_u04',2],['toy_u05',2],['neu_u10',2],['neu_s07',2],['toy_s09',1]]) },
  sacrifice: { name: '破壊・犠牲', deck: d([
    ['toy_u09',3],['toy_u03',3],['neu_s09',3],['toy_s05',3],['toy_u12',2],
    ['neu_u11',2],['toy_u01',3],['neu_s07',2],['toy_s06',2],['toy_u06',2]]) },
  resurrect: { name: '再召喚', deck: d([
    ['toy_u03',3],['toy_u09',3],['toy_s02',3],['toy_s03',2],['toy_u14',3],
    ['neu_u11',2],['toy_u01',3],['neu_s08',2],['toy_u02',2],['neu_s01',2]]) },
  fusion: { name: '合成', deck: d([
    ['toy_s01',3],['toy_u03',3],['toy_u11',3],['toy_s07',3],['toy_u13',2],
    ['toy_u01',3],['toy_s04',2],['neu_s07',2],['toy_u05',2],['toy_s09',2]]) },
  transform: { name: '変身', deck: d([
    ['toy_u17',3],['toy_s06',2],['toy_s05',2],['neu_u06',3],['neu_u07',2],
    ['toy_u02',3],['neu_s01',3],['neu_u02',3],['neu_s04',2],['neu_u09',2]]) },
  destroyed: { name: '累計破壊', deck: d([
    ['toy_u09',3],['toy_u03',3],['toy_s08',3],['toy_u15',2],['toy_u16',2],
    ['toy_u07',2],['neu_s09',2],['toy_u12',2],['toy_u01',3],['neu_s07',3]]) },
  spell_chain: { name: 'スペル連携', deck: d([
    ['neu_u10',3],['neu_u13',3],['neu_s07',3],['neu_s01',3],['neu_s03',2],
    ['neu_s08',2],['neu_s09',2],['toy_s04',2],['neu_u03',3],['neu_s05',2]]) },
  long_cycle: { name: '長期循環', deck: d([
    ['neu_s08',3],['neu_s10',3],['neu_s11',2],['neu_u12',2],['neu_s07',3],
    ['neu_u11',3],['neu_s04',2],['neu_u07',2],['toy_u14',2],['neu_s05',3]]) },
};
for (const [key, a] of Object.entries(ARCHETYPES)) {
  if (a.deck.length !== 25) throw new Error(`${key} deck ${a.deck.length}`);
  const counts = {};
  for (const id of a.deck) counts[id] = (counts[id] || 0) + 1;
  if (Math.max(...Object.values(counts)) > 3) throw new Error(`${key} copies`);
}

const pct = (n, den) => den ? +(n / den * 100).toFixed(1) : null;
const avg = xs => xs.length ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2) : null;
const quantile = (xs, q) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return +s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(2);
};

function battleConfig(deck, enemy, seed, startHp = 30) {
  return {
    seed, decks: [[...deck], [...enemy.deck]], deckSizes: [25, 20],
    leaders: [getLeader('traveler'),
      { leaderId: enemy.leaderId, name: enemy.name, maxHp: enemy.maxHp,
        passive: null, active: null, enemyKind: enemy.kind }],
    maxHp: [30, enemy.maxHp], startHp: [startHp, enemy.maxHp],
    firstPlayer: 0, boss: enemy.boss, fusionSide: 1,
    deckLevels: [deck.map(() => 1), [...enemy.deckLevels]],
  };
}

function playBattle(config, enemyStyle) {
  const b = createBattle(config);
  b.apply({ type: 'mulligan', indices: [] });
  let actions = 0, illegal = 0;
  const thinkMs = [];
  const played = {}; // プレイヤー使用カード
  let handEmptyTurns = 0, playerTurnStarts = 0, deckEmpty = false;
  let lastPlayerTurn = -1;
  while (b.winner === null && actions < 2000) {
    const side = b.current;
    if (side === 0 && b.ownTurns[0] !== lastPlayerTurn) {
      lastPlayerTurn = b.ownTurns[0]; playerTurnStarts += 1;
      if (b.hand[0].length === 0) handEmptyTurns += 1;
      if (b.deck[0].length === 0) deckEmpty = true;
    }
    const legal = b.legalActions(side);
    let a;
    if (side === 1) {
      const r = chooseActionWithStats(b.observation(side), legal, enemyStyle);
      a = r.action;
      if (r.stats?.elapsedMs != null) thinkMs.push(r.stats.elapsedMs);
    } else {
      a = chooseAction(b.observation(side), legal, 'balanced', { search: false });
    }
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
  const count = (type, side = 0) => ev.filter(e => e.type === type && e.side === side).length;
  return {
    winner: b.winner === 0 ? 'player' : b.winner === 1 ? 'enemy' : 'draw',
    hp: [...b.hp], turns: b.playerTurns, illegal,
    abnormal: b.winner === null, thinkMs, played,
    handEmptyRate: playerTurnStarts ? handEmptyTurns / playerTurnStarts : 0,
    deckEmpty: deckEmpty || b.deck[0].length === 0,
    fatigue: b.fatigue[0],
    effects: {
      transform: count('transform'), destroyUnit: count('destroy_unit'),
      sacrifice: count('sacrifice'), fuseDolls: count('fuse_dolls'),
      generateCard: count('generate_card'), returnToHand: count('return_to_hand'),
      returnToDeck: count('return_to_deck'), dollFusionEnemy: count('doll_fusion', 1),
    },
    destroyed: [...b.destroyedCount],
  };
}

function summarize(rows, deck) {
  const think = rows.flatMap(r => r.thinkMs);
  const played = {};
  for (const r of rows) for (const [id, n] of Object.entries(r.played))
    played[id] = (played[id] || 0) + n;
  const deckCounts = {};
  for (const id of deck) deckCounts[id] = (deckCounts[id] || 0) + 1;
  const cardUse = Object.entries(deckCounts).map(([cardId, copies]) => ({
    cardId, name: getCard(cardId).name, copies,
    playedPerBattle: +( (played[cardId] || 0) / rows.length).toFixed(2),
    useRatePerCopy: pct(played[cardId] || 0, rows.length * copies),
  })).sort((a, b) => b.playedPerBattle - a.playedPerBattle);
  const effectKeys = Object.keys(rows[0]?.effects || {});
  return {
    n: rows.length,
    wins: rows.filter(r => r.winner === 'player').length,
    winRate: pct(rows.filter(r => r.winner === 'player').length, rows.length),
    losses: rows.filter(r => r.winner === 'enemy').length,
    draws: rows.filter(r => r.winner === 'draw').length,
    abnormal: rows.filter(r => r.abnormal).length,
    illegal: rows.reduce((s, r) => s + r.illegal, 0),
    avgTurns: avg(rows.map(r => r.turns)),
    avgEndHp: avg(rows.map(r => Math.max(0, r.hp[0]))),
    lowCostCopies: deck.filter(id => getCard(id).cost <= 2).length,
    handEmptyTurnRate: pct(rows.reduce((s, r) => s + r.handEmptyRate, 0), rows.length),
    deckEmptyRate: pct(rows.filter(r => r.deckEmpty).length, rows.length),
    fatigueBattles: rows.filter(r => r.fatigue > 0).length,
    avgDestroyed: avg(rows.map(r => r.destroyed[0])),
    effectsPerBattle: Object.fromEntries(effectKeys.map(k =>
      [k, avg(rows.map(r => r.effects[k]))])),
    thinkMs: { median: quantile(think, 0.5), p95: quantile(think, 0.95),
      max: think.length ? +Math.max(...think).toFixed(2) : null, decisions: think.length },
    cardUse,
  };
}

// 冒険: プロフィールを全解放・3枚所持にし、保存デッキをアーキタイプへ差し替えて出発。
function adventureProfile(deck) {
  const p = createProfile();
  grantCards(p, COLLECTIBLE_CARDS.flatMap(c =>
    Array(Math.max(0, 3 - (p.ownedCardCounts[c.cardId] || 0))).fill(c.cardId)));
  p.deck = [...deck];
  const saved = p.deckRoom.decks.find(x => x.leaderId === p.leaderId) || p.deckRoom.decks[0];
  saved.cards = {};
  for (const id of deck) saved.cards[id] = (saved.cards[id] || 0) + 1;
  return p;
}
function simulateAdventure(deck, seed) {
  const profile = adventureProfile(deck);
  const run = createRun(profile, { seed });
  const route = planRoute(run.map, { prefer: 'avoid' });
  let battles = 0;
  for (const node of route) {
    if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type)) {
      battles += 1;
      const enemy = getEnemy(node.enemyId);
      const cfg = buildBattleConfig(profile, run, node, seed * 100 + node.layer);
      const r = playBattle(cfg, enemy.aiStyle);
      completeBattle(profile, run, node.id,
        { winner: r.winner, endHp: Math.max(0, r.hp[0]) });
      for (const offer of pendingExchangeOffers(run)) {
        // 交換は行わずアーキタイプ構成を維持（戦略比較のため）
        try { applyExchange(profile, run, offer.id, null); } catch {}
      }
      if (r.winner !== 'player')
        return { cleared: false, failAt: node.type, battles };
    } else if (node.type === 'chest') openChest(profile, run, node.id);
    else if (node.type === 'rest') restChoice(profile, run, node.id, 'heal');
    else if (node.type === 'event') {
      getEventState(run, node);
      const tries = [['heal', {}], ['play', {}],
        ['buff', { targetCardId: run.deck.find(id => id.includes('_u')) }],
        ['box0', {}], ['invite', {}], ['watch', {}], ['leave', {}]];
      let done = false;
      for (const [cid, opts] of tries) {
        try { applyEventChoice(profile, run, node.id, cid, opts); done = true; break; }
        catch {}
      }
      if (!done) return { cleared: false, failAt: 'event-stuck', battles };
    }
    if (run.status !== 'active') break;
  }
  return { cleared: run.status === 'cleared', failAt: null, battles };
}

const startedAt = Date.now();
const results = {};
for (const [key, arch] of Object.entries(ARCHETYPES)) {
  const perEnemy = {};
  const allRows = [];
  for (const enemy of ENEMIES) {
    const rows = [];
    for (let s = 1; s <= SEEDS; s++) {
      rows.push(playBattle(
        battleConfig(arch.deck, enemy, 700000 + s * 131), enemy.aiStyle));
    }
    perEnemy[enemy.enemyId] = { name: enemy.name, kind: enemy.kind,
      ...summarize(rows, arch.deck) };
    allRows.push(...rows);
  }
  const advRows = Array.from({ length: RUN_SEEDS }, (_, i) =>
    simulateAdventure(arch.deck, 31001 + i));
  results[key] = {
    name: arch.name, deck: arch.deck,
    overall: summarize(allRows, arch.deck), perEnemy,
    adventure: { n: RUN_SEEDS, policy: 'avoid', exchange: 'none',
      cleared: advRows.filter(r => r.cleared).length,
      clearRate: pct(advRows.filter(r => r.cleared).length, RUN_SEEDS),
      failAt: advRows.filter(r => !r.cleared)
        .reduce((m, r) => (m[r.failAt] = (m[r.failAt] || 0) + 1, m), {}) },
  };
  console.log(key, arch.name,
    'overall', results[key].overall.winRate + '%',
    'finalboss', perEnemy['forgotten-doll-girl'].winRate + '%',
    'adventure', results[key].adventure.clearRate + '%',
    'turns', results[key].overall.avgTurns);
}
const out = { generatedAt: new Date().toISOString(), seedsPerEnemy: SEEDS,
  runSeeds: RUN_SEEDS, elapsedMs: Date.now() - startedAt,
  conditions: {
    playerAi: 'rule balanced (search:false)', enemyAi: 'current search AI',
    playerDeckSize: 25, enemyDeckSize: 20, playerLevel: 1,
    enemyLevels: 'normal all Lv1 / elite Lv5x6 / midboss Lv5x10 / finalboss all Lv5',
    startHp: 30, note: '新規数値は初期仮値。強すぎる場合も調整候補提案のみ。',
  }, archetypes: results };
mkdirSync(new URL('../results', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/beta02-balance.json', import.meta.url),
  JSON.stringify(out, null, 2));
console.log('wrote results/beta02-balance.json elapsedMs', out.elapsedMs);
