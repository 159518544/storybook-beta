// Phase 04.2 比較検証: 現行AI（1手貪欲）vs 改善AI（限定的複数手探索）
// 同一カード性能・デッキ・HP・シード。人形合成は両条件で有効（エンジン共通）。
// プレイヤー側は両条件とも従来ルールAI（balanced）で固定する。
// 使い方: node scripts/phase042-compare.mjs [敵ごとシード数] [冒険シード数]
import { writeFileSync, mkdirSync } from 'node:fs';
import { createBattle } from '../src/engine/engine.js';
import { chooseAction, chooseActionWithStats } from '../src/ai/rule-agent.js';
import { ENEMIES, getEnemy } from '../src/data/enemies.js';
import { getCard } from '../src/data/cards.js';
import {
  createProfile, createRun, planRoute, buildBattleConfig, completeBattle,
  openChest, getEventState, applyEventChoice, restChoice, applyExchange,
  pendingExchangeOffers,
} from '../src/run/run.js';

const ENEMY_SEEDS = Number(process.argv[2] || 50);
const RUN_SEEDS = Number(process.argv[3] || 100);
const pct = (n, d) => d ? +(n / d * 100).toFixed(1) : null;
const quantile = (arr, q) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};

function playBattle(config, enemyStyle, variant) {
  const b = createBattle(config);
  b.apply({ type: 'mulligan', indices: [] });
  let actions = 0, illegal = 0;
  const m = { guardDecisions: 0, guardAttacks: 0, guardTurns: 0,
    guardBreaks: 0, lethalChances: 0, lethalMissed: 0,
    thinkMs: [], nodes: [] };
  let turnGuardUids = null, turnLethal = false;
  while (b.winner === null && actions < 2000) {
    const side = b.current;
    const legal = b.legalActions(side);
    let a;
    if (side === 1) {
      // 敵ターン開始時点の防壁・致死可能性を記録
      if (turnGuardUids === null) {
        turnGuardUids = b.board[0]
          .filter(u => u.keywords.includes('guard')).map(u => u.uid);
        if (turnGuardUids.length) m.guardTurns += 1;
        const readyAtk = b.board[1]
          .filter(u => u.atk > 0 && !u.attacked &&
            (u.keywords.includes('rush') || u.summonedTurn < b.playerTurns))
          .reduce((s, u) => s + u.atk, 0);
        const guardHp = b.board[0]
          .filter(u => u.keywords.includes('guard'))
          .reduce((s, u) => s + u.hp, 0);
        turnLethal = readyAtk - guardHp >= b.hp[0];
        if (turnLethal) m.lethalChances += 1;
      }
      const hasGuard = b.board[0].some(u => u.keywords.includes('guard'));
      const hasAttack = legal.some(x => x.type === 'attack');
      const t0 = performance.now();
      if (variant === 'new') {
        const r = chooseActionWithStats(b.observation(side), legal, enemyStyle);
        a = r.action;
        if (r.stats) { m.thinkMs.push(r.stats.elapsedMs); m.nodes.push(r.stats.nodes); }
      } else {
        a = chooseAction(b.observation(side), legal, enemyStyle, { search: false });
        m.thinkMs.push(performance.now() - t0);
      }
      if (hasGuard && hasAttack) {
        m.guardDecisions += 1;
        if (a?.type === 'attack') m.guardAttacks += 1;
      }
    } else {
      a = chooseAction(b.observation(side), legal, 'balanced', { search: false });
    }
    if (!a || !legal.some(x => JSON.stringify(x) === JSON.stringify(a))) {
      illegal += 1;
      break;
    }
    b.apply(a); actions += 1;
    if (side === 1 && (a.type === 'endTurn' || b.winner !== null)) {
      if (turnGuardUids?.length &&
          turnGuardUids.every(uid => !b.board[0].some(u => u.uid === uid)))
        m.guardBreaks += 1;
      if (turnLethal && b.winner !== 1) m.lethalMissed += 1;
      turnGuardUids = null; turnLethal = false;
    }
  }
  return { winner: b.winner === 0 ? 'player' : b.winner === 1 ? 'enemy' : 'draw',
    hp: [...b.hp], playerTurns: b.playerTurns, abnormal: b.winner === null,
    illegal, fusions: b.publicEvents.filter(e => e.type === 'doll_fusion').length,
    ...m };
}

function summarize(rows) {
  const think = rows.flatMap(r => r.thinkMs);
  const nodes = rows.flatMap(r => r.nodes);
  const sum = k => rows.reduce((s, r) => s + r[k], 0);
  return {
    n: rows.length,
    playerWins: rows.filter(r => r.winner === 'player').length,
    playerWinRate: pct(rows.filter(r => r.winner === 'player').length, rows.length),
    enemyWins: rows.filter(r => r.winner === 'enemy').length,
    draws: rows.filter(r => r.winner === 'draw').length,
    abnormal: rows.filter(r => r.abnormal).length,
    illegal: sum('illegal'),
    avgTurns: +(rows.reduce((s, r) => s + r.playerTurns, 0) / rows.length).toFixed(2),
    guardAttackRate: pct(sum('guardAttacks'), sum('guardDecisions')),
    guardDecisions: sum('guardDecisions'),
    guardBreakRate: pct(sum('guardBreaks'), sum('guardTurns')),
    guardTurns: sum('guardTurns'),
    lethalChances: sum('lethalChances'), lethalMissed: sum('lethalMissed'),
    fusionsPerBattle: +(sum('fusions') / rows.length).toFixed(2),
    thinkMs: { median: quantile(think, 0.5), p95: quantile(think, 0.95),
      max: think.length ? Math.max(...think) : null, decisions: think.length },
    nodes: nodes.length ? { median: quantile(nodes, 0.5),
      p95: quantile(nodes, 0.95), max: Math.max(...nodes) } : null,
  };
}

const perEnemy = {};
for (const e of ENEMIES) {
  perEnemy[e.enemyId] = { name: e.name, kind: e.kind };
  for (const variant of ['legacy', 'new']) {
    const rows = [];
    for (let s = 1; s <= ENEMY_SEEDS; s++) {
      const profile = createProfile();
      const run = createRun(profile, { seed: 9000 + s });
      const node = run.map.layers[0][0];
      node.type = e.kind === 'normal' ? 'battle' : e.kind;
      node.enemyId = e.enemyId;
      rows.push(playBattle(
        buildBattleConfig(profile, run, node, 50000 + s), e.aiStyle, variant));
    }
    perEnemy[e.enemyId][variant] = summarize(rows);
  }
  console.log('enemy', e.enemyId, JSON.stringify(perEnemy[e.enemyId]));
}

// 冒険全体（Phase 04.1新性能・改善AI・人形合成あり）
function simulateRun(seed, policy) {
  const profile = createProfile();
  const run = createRun(profile, { seed });
  const route = planRoute(run.map, { prefer: policy });
  let battles = 0;
  for (const node of route) {
    if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type)) {
      battles += 1;
      const enemy = getEnemy(node.enemyId);
      const cfg = buildBattleConfig(profile, run, node, seed * 100 + node.layer);
      const r = playBattle(cfg, enemy.aiStyle, 'new');
      const res = completeBattle(profile, run, node.id,
        { winner: r.winner, endHp: Math.max(0, r.hp[0]) });
      for (const offer of pendingExchangeOffers(run)) {
        // 即時交換: 獲得カードが最弱デッキカードより強ければ交換する
        const score = id => { const c = getCard(id);
          return c.kind === 'unit' ? c.atk + c.hp : 4; };
        let weakest = -1, weakestScore = Infinity;
        run.deck.forEach((id, i) => {
          if (id === offer.cardId) return;
          const sc = score(id);
          if (sc < weakestScore) { weakestScore = sc; weakest = i; }
        });
        try {
          applyExchange(profile, run, offer.id,
            weakest >= 0 && score(offer.cardId) > weakestScore ? weakest : null);
        } catch { try { applyExchange(profile, run, offer.id, null); } catch {} }
      }
      if (r.winner !== 'player')
        return { cleared: false, failAt: node.type, battles };
    } else if (node.type === 'chest') openChest(profile, run, node.id);
    else if (node.type === 'rest') restChoice(profile, run, node.id, 'heal');
    else if (node.type === 'event') {
      const st = getEventState(run, node);
      const tries = [['heal', {}], ['play', {}],
        ['buff', { targetCardId: run.deck.find(id => id.includes('_u')) }],
        ['box0', {}], ['invite', {}], ['watch', {}], ['leave', {}]];
      let done = false;
      for (const [cid, opts] of tries) {
        try { applyEventChoice(profile, run, node.id, cid, opts); done = true; break; }
        catch { /* 次の選択肢 */ }
      }
      if (!done) return { cleared: false, failAt: 'event-stuck', battles };
    }
    if (run.status !== 'active') break;
  }
  return { cleared: run.status === 'cleared', failAt: null, battles };
}
const adventure = {};
for (const policy of ['avoid', 'battle']) {
  const rows = Array.from({ length: RUN_SEEDS }, (_, i) =>
    simulateRun(2001 + i, policy));
  adventure[policy] = { n: RUN_SEEDS,
    cleared: rows.filter(r => r.cleared).length,
    clearRate: pct(rows.filter(r => r.cleared).length, RUN_SEEDS),
    failAt: rows.filter(r => !r.cleared)
      .reduce((m, r) => (m[r.failAt] = (m[r.failAt] || 0) + 1, m), {}) };
  console.log('adventure', policy, JSON.stringify(adventure[policy]));
}

mkdirSync(new URL('../results', import.meta.url), { recursive: true });
const out = { generatedAt: new Date().toISOString(),
  enemySeeds: ENEMY_SEEDS, runSeeds: RUN_SEEDS, perEnemy, adventure };
writeFileSync(new URL('../results/phase042-compare.json', import.meta.url),
  JSON.stringify(out, null, 2));
console.log('wrote results/phase042-compare.json');
