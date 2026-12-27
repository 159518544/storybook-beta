// Phase 05.4 編集範囲拡大のバランス影響実測（同一シード比較）
// 旧: 報酬では1枚交換のみ／新: 報酬で自由編集（自動構築で再編成＝上限寄り）
// 休憩は両条件とも回復（旧の休憩編集廃止分は含まない）。数値は変更しない。
import { writeFileSync, mkdirSync } from 'node:fs';
import { createBattle } from '../src/engine/engine.js';
import { chooseAction, chooseActionWithStats } from '../src/ai/rule-agent.js';
import { getEnemy } from '../src/data/enemies.js';
import { COLLECTIBLE_CARDS, getCard } from '../src/data/cards.js';
import {
  createProfile, createRun, planRoute, buildBattleConfig, completeBattle,
  openChest, getEventState, applyEventChoice, restChoice, grantCards,
  pendingExchangeOffers, applyExchange, applyExchangeDeckEdit,
} from '../src/run/run.js';
import { buildAutoDeck } from '../src/run/deck-builder.js';

const SEEDS = Number(process.argv[2] || 100);

function playBattle(config, enemyStyle) {
  const b = createBattle(config);
  b.apply({ type: 'mulligan', indices: [] });
  let actions = 0;
  while (b.winner === null && actions < 2000) {
    const side = b.current;
    const legal = b.legalActions(side);
    const a = side === 1
      ? chooseActionWithStats(b.observation(side), legal, enemyStyle).action
      : chooseAction(b.observation(side), legal, 'balanced',
        { search: false });
    if (!a) break;
    b.apply(a); actions += 1;
  }
  return { winner: b.winner === 0 ? 'player'
    : b.winner === 1 ? 'enemy' : 'draw', hp: [...b.hp] };
}
function adventureProfile() {
  const p = createProfile();
  grantCards(p, COLLECTIBLE_CARDS.flatMap(c =>
    Array(Math.max(0, 3 - (p.ownedCardCounts[c.cardId] || 0)))
      .fill(c.cardId)));
  const deck = buildAutoDeck(p,
    { leaderId: 'traveler', themeId: 'doll-expand' }).counts;
  p.deck = Object.entries(deck).flatMap(([id, n]) => Array(n).fill(id));
  const saved = p.deckRoom.decks
    .find(x => x.leaderId === p.leaderId) || p.deckRoom.decks[0];
  saved.cards = { ...deck };
  return p;
}
function resolveOffers(profile, run, policy) {
  for (const offer of pendingExchangeOffers(run)) {
    if (policy === 'new') {
      // 自由編集の上限寄り評価: テーマ自動構築で全体を再編成
      const counts = buildAutoDeck(profile,
        { leaderId: run.leaderId, themeId: 'doll-expand' }).counts;
      const deck = Object.entries(counts)
        .flatMap(([id, n]) => Array(n).fill(id));
      try {
        applyExchangeDeckEdit(profile, run, offer.id, deck);
        continue;
      } catch { /* フォールバックでスキップ */ }
    } else {
      // 旧: 報酬カードと最高コストの1枚を交換（上限3枚ならスキップ）
      const copies = run.deck.filter(id => id === offer.cardId).length;
      if (copies < 3) {
        let idx = -1, best = -1;
        run.deck.forEach((id, i) => {
          if (id !== offer.cardId && getCard(id).cost > best) {
            best = getCard(id).cost; idx = i;
          }
        });
        if (idx >= 0) {
          try { applyExchange(profile, run, offer.id, idx); continue; }
          catch { /* skip */ }
        }
      }
    }
    try { applyExchange(profile, run, offer.id, null); } catch {}
  }
}
function simulate(seed, policy) {
  const profile = adventureProfile();
  const run = createRun(profile, { seed });
  const route = planRoute(run.map, { prefer: 'avoid' });
  let battles = 0, wins = 0;
  for (const node of route) {
    if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type)) {
      battles += 1;
      const enemy = getEnemy(node.enemyId);
      const cfg = buildBattleConfig(profile, run, node,
        seed * 100 + node.layer);
      const r = playBattle(cfg, enemy.aiStyle);
      completeBattle(profile, run, node.id,
        { winner: r.winner, endHp: Math.max(0, r.hp[0]) });
      resolveOffers(profile, run, policy);
      if (r.winner === 'player') wins += 1;
      else return { cleared: false, failAt: node.type, battles, wins };
    } else if (node.type === 'chest') {
      openChest(profile, run, node.id);
      resolveOffers(profile, run, policy);
    } else if (node.type === 'rest') {
      restChoice(profile, run, node.id, 'heal');
    } else if (node.type === 'event') {
      getEventState(run, node);
      const tries = [['heal', {}], ['play', {}],
        ['buff', { targetCardId: run.deck.find(id => id.includes('_u')) }],
        ['box0', {}], ['invite', {}], ['watch', {}], ['leave', {}]];
      let done = false;
      for (const [cid, opts] of tries) {
        try { applyEventChoice(profile, run, node.id, cid, opts);
          done = true; break; } catch {}
      }
      if (!done) return { cleared: false, failAt: 'event-stuck',
        battles, wins };
    }
    if (run.status !== 'active') break;
  }
  return { cleared: run.status === 'cleared', failAt: null, battles, wins };
}
const startedAt = Date.now();
const out = { generatedAt: new Date().toISOString(), seeds: SEEDS,
  conditions: {
    route: 'avoid', playerAi: 'rule balanced (search:false)',
    enemyAi: 'current search AI', deck: 'doll-expand auto, all owned x3, Lv1',
    old: '報酬で1枚交換のみ（最高コストと交換）',
    new: '報酬で自由編集（テーマ自動構築で再編成＝上限寄り評価）',
    rest: '両条件とも回復（休憩編集廃止の影響は含まない）',
  }, policies: {} };
for (const policy of ['old', 'new']) {
  const rows = Array.from({ length: SEEDS }, (_, i) =>
    simulate(31001 + i, policy));
  const cleared = rows.filter(r => r.cleared).length;
  out.policies[policy] = {
    cleared, clearRate: +(cleared / SEEDS * 100).toFixed(1),
    avgBattles: +(rows.reduce((s, r) => s + r.battles, 0) / SEEDS)
      .toFixed(2),
    avgWins: +(rows.reduce((s, r) => s + r.wins, 0) / SEEDS).toFixed(2),
    failAt: rows.filter(r => !r.cleared)
      .reduce((m, r) => (m[r.failAt] = (m[r.failAt] || 0) + 1, m), {}),
  };
  console.log(policy, JSON.stringify(out.policies[policy]));
}
out.elapsedMs = Date.now() - startedAt;
mkdirSync(new URL('../results', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/phase054-balance.json', import.meta.url),
  JSON.stringify(out, null, 2));
console.log('wrote results/phase054-balance.json elapsedMs', out.elapsedMs);
