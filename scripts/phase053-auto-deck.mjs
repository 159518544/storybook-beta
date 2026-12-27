// Phase 05.3 自動構築の実測: テーマ別構築結果・採用理由サマリ・処理時間・
// 既存AI（rule-agent）同士のheadless試験戦闘を results/phase053-auto-deck.json
// へ出力する。勝率はAI同士の小標本であり、人間の勝率を断定しない。
import { writeFileSync, mkdirSync } from 'node:fs';
import { createProfile, selectProfileLeader, recordLibraryEncounter }
  from '../src/run/run.js';
import { COLLECTIBLE_CARDS } from '../src/data/cards.js';
import { DECK_THEMES } from '../src/data/deck-synergy.js';
import { buildAutoDeck, AUTO_DECK_WEIGHTS, AUTO_DECK_CURVE }
  from '../src/run/deck-builder.js';
import { analyzeDeck } from '../src/ui/deck-room.js';
import { getEnemy } from '../src/data/enemies.js';
import { resolveLeader } from '../src/data/growth.js';
import { playHeadless } from '../src/session/session.js';

const profile = createProfile();
profile.unlockedCards = COLLECTIBLE_CARDS.map(c => c.cardId);
profile.ownedCardCounts = Object.fromEntries(
  profile.unlockedCards.map(id => [id, 3]));
profile.unlockedLeaders = ['traveler', 'doll-girl'];
profile.unlockedLaws = ['endless-play'];
profile.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
profile.countryProgress.toy.normal.clears = 1;
profile.countryProgress.toy.normal.firstClear = true;
recordLibraryEncounter(profile, 'plush-guardian');
recordLibraryEncounter(profile, 'forgotten-doll-girl');
// 実Lv評価の確認用に一部を強化済みにする（決定的な固定条件）
profile.cardLevels = { neu_u01: 10, toy_u03: 5, toy_u07: 3, neu_u04: 5 };
selectProfileLeader(profile, 'traveler');

const ENEMY_IDS = ['lost-paper-soldier', 'windup-playmate',
  'clockwork-knight-captain'];
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const expand = counts => Object.entries(counts)
  .flatMap(([id, n]) => Array(n).fill(id));

function battleSummary(leaderId, counts) {
  const deck = expand(counts);
  const byEnemy = {};
  let wins = 0, losses = 0, draws = 0, abnormal = 0, turns = 0, games = 0;
  for (const enemyId of ENEMY_IDS) {
    const enemy = getEnemy(enemyId);
    const rows = SEEDS.map(seed => playHeadless({
      seed, decks: [deck, [...enemy.deck]], deckSizes: [25, 20],
      leaders: [resolveLeader(leaderId, 1),
        { leaderId: enemy.leaderId, name: enemy.name, maxHp: enemy.maxHp,
          passive: null, active: null, enemyKind: enemy.kind }],
      maxHp: [resolveLeader(leaderId, 1).maxHp, enemy.maxHp],
      startHp: [resolveLeader(leaderId, 1).maxHp, enemy.maxHp],
      boss: enemy.boss, fusionSide: 1,
      cardLevels: [profile.cardLevels, {}],
    }));
    const w = rows.filter(r => r.winner === 'player').length;
    byEnemy[enemyId] = { games: rows.length, playerWins: w,
      enemyWins: rows.filter(r => r.winner === 'enemy').length,
      draws: rows.filter(r => r.winner === 'draw').length,
      abnormal: rows.filter(r => r.abnormal).length,
      avgPlayerTurns: rows.reduce((s, r) => s + r.playerTurns, 0) / rows.length };
    wins += w;
    losses += byEnemy[enemyId].enemyWins;
    draws += byEnemy[enemyId].draws;
    abnormal += byEnemy[enemyId].abnormal;
    turns += rows.reduce((s, r) => s + r.playerTurns, 0);
    games += rows.length;
  }
  return { games, playerWins: wins, enemyWins: losses, draws, abnormal,
    winRate: games ? wins / games : 0,
    avgPlayerTurns: games ? turns / games : 0, byEnemy,
    note: 'rule-agent同士・先攻固定・小標本。人間の勝率ではない。' };
}

const builds = [];
for (const themeId of [null, ...DECK_THEMES.map(t => t.id)]) {
  const leaderId = themeId === 'doll-expand' || themeId === 'destroy-sacrifice'
    ? 'doll-girl' : 'traveler';
  const times = [];
  let result = null;
  for (let i = 0; i < 3; i++) {
    const started = performance.now();
    result = buildAutoDeck(profile, { leaderId, themeId });
    times.push(performance.now() - started);
  }
  times.sort((a, b) => a - b);
  const analysis = analyzeDeck(profile, result.counts);
  console.log(`${result.themeLabel}: ${result.total}枚 core=${result.coreCopies}` +
    ` curve=${Object.values(result.curveActual).join('/')}` +
    ` median=${times[1].toFixed(1)}ms`);
  const battles = battleSummary(leaderId, result.counts);
  console.log(`  headless ${battles.playerWins}/${battles.games}勝` +
    ` (abnormal=${battles.abnormal})`);
  builds.push({
    themeId, themeLabel: result.themeLabel, leaderId,
    ok: result.ok, total: result.total, shortage: result.shortage,
    coreCopies: result.coreCopies, warnings: result.warnings,
    curveTarget: result.curveTarget, curveActual: result.curveActual,
    buildMs: { runs: times.map(t => Number(t.toFixed(2))),
      median: Number(times[1].toFixed(2)) },
    counts: result.counts,
    cards: result.reasons.map(r => ({ cardId: r.cardId, name: r.name,
      count: r.count, level: r.level, cost: r.cost, score: r.score,
      components: r.components, tags: r.tags, reason: r.reason })),
    analysis: {
      averageCost: Number(analysis.averageCost.toFixed(3)),
      averageLevel: Number(analysis.averageLevel.toFixed(3)),
      units: analysis.units, spells: analysis.spells,
      byFaction: analysis.byFaction, byRarity: analysis.byRarity,
      roles: analysis.roles,
      mainSynergies: analysis.mainSynergies.slice(0, 6),
    },
    battles,
  });
}
const output = {
  generatedBy: 'scripts/phase053-auto-deck.mjs',
  conditions: {
    owned: '収集50種すべて所持3枚',
    cardLevels: profile.cardLevels,
    weights: AUTO_DECK_WEIGHTS, curve: AUTO_DECK_CURVE,
    battleEnemies: ENEMY_IDS, battleSeeds: SEEDS,
    battleNote: '両陣営rule-agent、先攻はプレイヤー側固定、' +
      'リーダーLv1・法則なし・祝福/呪いなし。勝率断定なし。',
  },
  builds,
};
mkdirSync(new URL('../results', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/phase053-auto-deck.json', import.meta.url),
  JSON.stringify(output, null, 1));
console.log('wrote results/phase053-auto-deck.json');
