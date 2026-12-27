// Phase 02.1 バランス拡張検証（測定のみ。仕様・カード性能・仮値は変更しない）
// 既存 scripts/balance.mjs と同一条件でシード範囲だけを拡張する:
//   - 旧Phase01条件: seed 1..N（既存は1..30）
//   - 各敵7種: s=1..N、run seed 9000+s / battle seed 50000+s
//     （初期デッキ・満HP・報酬なし、プレイヤー側もルールAI 'balanced'、マリガンなし）
//   - ラン全体: seed 2001..(2000+N) × 2方策（avoid=回避 / battle=戦闘、
//     simulateRun の方策定義は既存 balance.mjs と同一）
// 追加集計: 敗因内訳（ノード種別／敵kind／敵ID別）、強敵（elite）の遭遇・勝敗、
//   異常終了数、平均ターン、平均残HP、ボス特殊行動発動数（旧定義＋内訳）、
//   実行時間、既存 results/balance.json（30シード）との比較。
// 使い方: node scripts/balance-extended.mjs [--seeds=100]
import { readFileSync, writeFileSync } from 'node:fs';
import { createBattle } from '../src/engine/engine.js';
import { chooseAction } from '../src/ai/rule-agent.js';
import { ENEMIES, getEnemy } from '../src/data/enemies.js';
import { createProfile, createRun, planRoute, buildBattleConfig, completeBattle,
         openChest, getEventState, applyEventChoice, restChoice } from '../src/run/run.js';
import { runHeadlessSeeds } from '../src/session/session.js';

const seedsArg = process.argv.find((a) => a.startsWith('--seeds='));
const N = seedsArg ? Number(seedsArg.slice('--seeds='.length)) : 100;
if (!Number.isInteger(N) || N <= 0) throw new Error(`--seeds must be a positive integer (got ${seedsArg})`);

const t0 = performance.now();
const lap = () => Math.round(performance.now() - t0);
const round = (v, d = 2) => (v === null || v === undefined || Number.isNaN(v) ? null : +v.toFixed(d));
const mean = (rows, f) => (rows.length ? rows.reduce((a, r) => a + f(r), 0) / rows.length : null);
const median = (rows, f) => {
  if (!rows.length) return null;
  const vs = rows.map(f).sort((a, b) => a - b);
  const m = Math.floor(vs.length / 2);
  return vs.length % 2 ? vs[m] : (vs[m - 1] + vs[m]) / 2;
};
// Wilson score interval (95%) for a binomial rate; helps judge whether
// a 30-seed vs N-seed difference is more than sampling noise.
function wilson(wins, n) {
  if (!n) return null;
  const z = 1.959964, p = wins / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return { low: round(Math.max(0, c - h), 4), high: round(Math.min(1, c + h), 4) };
}
const rateBlock = (wins, n) => ({ wins, n, rate: round(n ? wins / n : null, 4), wilson95: wilson(wins, n) });

// 既存 balance.mjs の playBattle と同一（bossFx は旧定義: type に 'boss' を含む
// publicEvents の件数。内訳と boss_action 件数を追加で数えるだけ）。
function playBattle(config, enemyStyle = 'balanced') {
  const b = createBattle(config);
  b.apply({ type: 'mulligan', indices: [] });
  let actions = 0;
  while (b.winner === null && actions < 2000) {
    const side = b.current;
    const a = chooseAction(b.observation(side), b.legalActions(side), side === 1 ? enemyStyle : 'balanced');
    if (!a) break;
    b.apply(a); actions++;
  }
  const bossEvents = b.publicEvents.filter((e) => String(e.type).includes('boss'));
  const bossFxByType = {};
  for (const e of bossEvents) bossFxByType[e.type] = (bossFxByType[e.type] || 0) + 1;
  return { winner: b.winner === 0 ? 'player' : b.winner === 1 ? 'enemy' : 'draw',
           hp: [...b.hp], playerTurns: b.playerTurns, actions, abnormal: b.winner === null,
           bossFx: bossEvents.length, bossFxByType,
           bossActions: bossEvents.filter((e) => e.type === 'boss_action').length };
}

function summarizeBattles(rows) {
  const wins = rows.filter((r) => r.winner === 'player');
  const bossFxByType = {};
  for (const r of rows) for (const [k, v] of Object.entries(r.bossFxByType || {})) {
    bossFxByType[k] = (bossFxByType[k] || 0) + v;
  }
  return {
    games: rows.length,
    wins: wins.length,
    losses: rows.filter((r) => r.winner === 'enemy').length,
    draws: rows.filter((r) => r.winner === 'draw').length,
    winRate: rateBlock(wins.length, rows.length),
    abnormal: rows.filter((r) => r.abnormal).length,
    avgTurns: round(mean(rows, (r) => r.playerTurns), 2),
    medianTurns: round(median(rows, (r) => r.playerTurns), 1),
    // 既存定義: 敗北時は残HPを0として全戦平均
    avgHpLeft: round(mean(rows, (r) => Math.max(0, r.hp[0])), 2),
    avgHpLeftOnWin: round(mean(wins, (r) => Math.max(0, r.hp[0])), 2),
    avgEnemyHpLeft: round(mean(rows, (r) => Math.max(0, r.hp[1])), 2),
    totalBossFx: rows.reduce((a, r) => a + r.bossFx, 0),
    avgBossFx: round(mean(rows, (r) => r.bossFx), 3),
    totalBossActions: rows.reduce((a, r) => a + r.bossActions, 0),
    avgBossActions: round(mean(rows, (r) => r.bossActions), 3),
    bossFxByType,
  };
}

// ---- 1. 旧Phase01条件 Nシード ----
const tOldStart = lap();
const old = runHeadlessSeeds(Array.from({ length: N }, (_, i) => i + 1));
const tOld = lap() - tOldStart;
const oldSummary = {
  seeds: `1..${N}`,
  games: old.games,
  playerWins: old.playerWins, enemyWins: old.enemyWins, draws: old.draws,
  winRate: rateBlock(old.playerWins, old.games),
  abnormal: old.abnormal,
  avgPlayerTurns: round(old.avgPlayerTurns, 2),
  medianPlayerTurns: round(median(old.rows, (r) => r.playerTurns), 1),
  avgEndHp: old.avgEndHp.map((v) => round(v, 2)),
  avgHpLeftOnWin: round(mean(old.rows.filter((r) => r.winner === 'player'), (r) => Math.max(0, r.hp[0])), 2),
};
console.log('old', JSON.stringify(oldSummary));

// ---- 2. 各敵 Nシード（初期デッキ・満HP・報酬なし） ----
const tEnemyStart = lap();
const perEnemy = {};
for (const e of ENEMIES) {
  const rows = [];
  for (let s = 1; s <= N; s++) {
    const profile = createProfile();
    const run = createRun(profile, { seed: 9000 + s });
    const node = run.map.layers[0][0];
    node.type = e.kind === 'normal' ? 'battle' : e.kind;
    node.enemyId = e.enemyId;
    rows.push({ seed: s, ...playBattle(buildBattleConfig(profile, run, node, 50000 + s), e.aiStyle) });
  }
  perEnemy[e.enemyId] = {
    name: e.name, kind: e.kind, maxHp: e.maxHp, aiStyle: e.aiStyle,
    seedRange: `s=1..${N} (run 9000+s, battle 50000+s)`,
    ...summarizeBattles(rows),
    // 先頭30シードだけの部分集計（既存30シード結果との同一シード照合用）
    first30: summarizeBattles(rows.slice(0, 30)),
  };
  const p = perEnemy[e.enemyId];
  console.log('enemy', e.enemyId, `win ${p.wins}/${p.games} (${(p.winRate.rate * 100).toFixed(1)}%)`,
    `avgTurns ${p.avgTurns} avgHpLeft ${p.avgHpLeft} abnormal ${p.abnormal} avgBossFx ${p.avgBossFx}`);
}
const tEnemy = lap() - tEnemyStart;

// ---- 3. ラン全体 Nシード × 2方策 ----
// simulateRun は既存 balance.mjs と同一方策。敗因（敵ID/kind）と戦闘ごとの
// 統計（ターン/残HP/ボス特殊行動/異常終了）を追加で記録するだけ。
function simulateRun(seed, policy) {
  const profile = createProfile();
  const run = createRun(profile, { seed });
  const route = planRoute(run.map, { prefer: policy });
  let reached = 0, battles = 0, cards = 0;
  const battleLog = [];
  const finish = (extra) => ({
    seed, policy, reachedLayer: reached, hp: run.hp, battles, cards,
    coins: profile.coins, materials: profile.materials, battleLog, ...extra,
  });
  for (const node of route) {
    reached = node.layer;
    if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type)) {
      battles++;
      const enemy = getEnemy(node.enemyId);
      const cfg = buildBattleConfig(profile, run, node, seed * 100 + node.layer);
      const r = playBattle(cfg, enemy.aiStyle);
      battleLog.push({
        layer: node.layer, nodeType: node.type, enemyId: node.enemyId,
        enemyName: enemy.name, kind: enemy.kind,
        winner: r.winner, playerTurns: r.playerTurns,
        hpLeft: Math.max(0, r.hp[0]), enemyHpLeft: Math.max(0, r.hp[1]),
        abnormal: r.abnormal, bossFx: r.bossFx, bossActions: r.bossActions,
        bossFxByType: r.bossFxByType,
      });
      const res = completeBattle(profile, run, node.id, { winner: r.winner, endHp: Math.max(0, r.hp[0]) });
      cards += res.rewards?.length || 0;
      if (r.winner !== 'player') {
        return finish({ cleared: false, failAt: node.type, failKind: enemy.kind,
                        failEnemyId: node.enemyId, failEnemyName: enemy.name,
                        failLayer: node.layer });
      }
    } else if (node.type === 'chest') {
      const res = openChest(profile, run, node.id); cards += res.rewards?.length || 1;
    } else if (node.type === 'rest') {
      restChoice(profile, run, node.id, 'heal');
    } else if (node.type === 'event') {
      const st = getEventState(run, node);
      void st;
      // 方策: 回復優先、次に祝福/強化、費用不足なら立ち去る（既存と同一）
      const tries = [['heal', {}], ['play', {}], ['buff', { targetCardId: run.deck.find((id) => id.includes('_u')) }],
                     ['box0', {}], ['invite', {}], ['watch', {}], ['leave', {}]];
      let done = false;
      for (const [cid, opts] of tries) {
        try { const res = applyEventChoice(profile, run, node.id, cid, opts);
              cards += res.rewards?.length || 0; done = true; break; } catch {}
      }
      if (!done) return finish({ cleared: false, failAt: 'event-stuck', failKind: 'event',
                                 failEnemyId: null, failEnemyName: null, failLayer: node.layer });
    }
    if (run.status !== 'active') break;
  }
  return finish({ cleared: run.status === 'cleared',
                  unlocked: profile.unlockedCards.length });
}

const countBy = (rows, key) => rows.reduce((m, r) => {
  const k = r[key] ?? '(none)'; m[k] = (m[k] || 0) + 1; return m;
}, {});

function summarizeRunPolicy(rows) {
  const failed = rows.filter((r) => !r.cleared);
  const allBattles = rows.flatMap((r) => r.battleLog);
  // 種別（kind）ごとの遭遇・勝敗・戦闘統計。強敵ルートの厳しさは elite 行で見る。
  const byKind = {};
  for (const kind of [...new Set(allBattles.map((b) => b.kind))]) {
    const bs = allBattles.filter((b) => b.kind === kind);
    byKind[kind] = {
      encounters: bs.length,
      wins: bs.filter((b) => b.winner === 'player').length,
      losses: bs.filter((b) => b.winner !== 'player').length,
      winRate: rateBlock(bs.filter((b) => b.winner === 'player').length, bs.length),
      abnormal: bs.filter((b) => b.abnormal).length,
      avgTurns: round(mean(bs, (b) => b.playerTurns), 2),
      avgHpLeft: round(mean(bs, (b) => b.hpLeft), 2),
      avgHpLeftOnWin: round(mean(bs.filter((b) => b.winner === 'player'), (b) => b.hpLeft), 2),
      totalBossFx: bs.reduce((a, b) => a + b.bossFx, 0),
      avgBossFx: round(mean(bs, (b) => b.bossFx), 3),
      totalBossActions: bs.reduce((a, b) => a + b.bossActions, 0),
      avgBossActions: round(mean(bs, (b) => b.bossActions), 3),
    };
  }
  const byEnemy = {};
  for (const enemyId of [...new Set(allBattles.map((b) => b.enemyId))]) {
    const bs = allBattles.filter((b) => b.enemyId === enemyId);
    byEnemy[enemyId] = {
      name: bs[0].enemyName, kind: bs[0].kind,
      encounters: bs.length,
      wins: bs.filter((b) => b.winner === 'player').length,
      losses: bs.filter((b) => b.winner !== 'player').length,
      winRate: rateBlock(bs.filter((b) => b.winner === 'player').length, bs.length),
      abnormal: bs.filter((b) => b.abnormal).length,
      avgTurns: round(mean(bs, (b) => b.playerTurns), 2),
      avgHpLeft: round(mean(bs, (b) => b.hpLeft), 2),
      avgBossFx: round(mean(bs, (b) => b.bossFx), 3),
      avgBossActions: round(mean(bs, (b) => b.bossActions), 3),
    };
  }
  return {
    runs: rows.length,
    cleared: rows.filter((r) => r.cleared).length,
    clearRate: rateBlock(rows.filter((r) => r.cleared).length, rows.length),
    reachedMid: rows.filter((r) => r.reachedLayer >= 3).length,
    reachedMidRate: rateBlock(rows.filter((r) => r.reachedLayer >= 3).length, rows.length),
    reachedFinal: rows.filter((r) => r.reachedLayer >= 6).length,
    reachedFinalRate: rateBlock(rows.filter((r) => r.reachedLayer >= 6).length, rows.length),
    // 最終ボス到達者のうちクリアした割合
    clearRateGivenFinal: rateBlock(
      rows.filter((r) => r.cleared).length,
      rows.filter((r) => r.reachedLayer >= 6).length),
    avgHp: round(mean(rows, (r) => r.hp), 2),
    avgHpOnClear: round(mean(rows.filter((r) => r.cleared), (r) => r.hp), 2),
    avgCards: round(mean(rows, (r) => r.cards), 2),
    avgBattles: round(mean(rows, (r) => r.battles), 2),
    avgReachedLayer: round(mean(rows, (r) => r.reachedLayer), 2),
    abnormalBattles: allBattles.filter((b) => b.abnormal).length,
    totalBattles: allBattles.length,
    avgBattleTurns: round(mean(allBattles, (b) => b.playerTurns), 2),
    totalBossFx: allBattles.reduce((a, b) => a + b.bossFx, 0),
    totalBossActions: allBattles.reduce((a, b) => a + b.bossActions, 0),
    // 敗因内訳（敗北ランの中での内訳。割合は全ラン比と敗北ラン比の両方）
    failAt: countBy(failed, 'failAt'),
    failByKind: countBy(failed, 'failKind'),
    failByEnemyId: countBy(failed, 'failEnemyId'),
    failByEnemyName: countBy(failed, 'failEnemyName'),
    failByLayer: countBy(failed, 'failLayer'),
    battlesByKind: byKind,
    battlesByEnemy: byEnemy,
    clearSeeds: rows.filter((r) => r.cleared).map((r) => r.seed),
    rows,
  };
}

const runSim = {};
for (const policy of ['avoid', 'battle']) {
  const rows = Array.from({ length: N }, (_, i) => simulateRun(2001 + i, policy));
  runSim[policy] = summarizeRunPolicy(rows);
  const s = runSim[policy];
  console.log('run', policy,
    `clear ${s.cleared}/${s.runs} (${(s.clearRate.rate * 100).toFixed(1)}%)`,
    `mid ${s.reachedMid} final ${s.reachedFinal}`,
    `failByKind ${JSON.stringify(s.failByKind)}`,
    `failByEnemy ${JSON.stringify(s.failByEnemyId)}`,
    `abnormalBattles ${s.abnormalBattles}/${s.totalBattles}`);
}
const tRun = lap() - tEnemyStart - tEnemy;

// ---- 4. 既存30シード結果との比較 ----
let comparison = null;
try {
  const prev = JSON.parse(readFileSync(new URL('../results/balance.json', import.meta.url), 'utf8'));
  const pp = (a, b) => round((a - b) * 100, 1); // percentage points
  comparison = {
    baselineFile: 'results/balance.json',
    baselineGeneratedAt: prev.generatedAt ?? null,
    baselineSeeds: 30,
    note: '拡張側は既存30シードを同一シード式で含む。差は百分率ポイント(pp)。'
      + 'ただし現行srcで先頭30シードを再実行すると中ボス関連のみ既存値と一致しない'
      + '（reproducibility参照。旧条件・他6敵は完全一致）。そのため中ボスとラン到達/クリアの'
      + '30→100差には、シード拡張分に加えてこの不一致分が混ざる。',
    reproducibility: {
      oldFirst30PlayerWins: old.rows.slice(0, 30).filter((r) => r.winner === 'player').length,
      oldBaselinePlayerWins: prev.old30.playerWins,
      perEnemyFirst30MatchesBaseline: Object.fromEntries(
        Object.entries(perEnemy).map(([id, cur]) => [id, cur.first30.wins === prev.perEnemy[id]?.wins])),
      runFirst30: Object.fromEntries(['avoid', 'battle'].map((policy) => {
        const rows30 = runSim[policy].rows.slice(0, 30);
        return [policy, {
          cleared: rows30.filter((r) => r.cleared).length,
          baselineCleared: prev.runSim[policy].cleared,
          reachedFinal: rows30.filter((r) => r.reachedLayer >= 6).length,
          baselineReachedFinal: prev.runSim[policy].reachedFinal,
          failAt: countBy(rows30.filter((r) => !r.cleared), 'failAt'),
          baselineFailAt: prev.runSim[policy].failAt,
        }];
      })),
    },
    old: {
      baselineWinRate: round(prev.old30.playerWins / 30, 4),
      extendedWinRate: oldSummary.winRate.rate,
      deltaPp: pp(oldSummary.winRate.rate, prev.old30.playerWins / 30),
      baselineAvgPlayerTurns: prev.old30.avgPlayerTurns,
      extendedAvgPlayerTurns: oldSummary.avgPlayerTurns,
    },
    perEnemy: Object.fromEntries(Object.entries(perEnemy).map(([id, cur]) => {
      const base = prev.perEnemy[id];
      return [id, base ? {
        name: cur.name, kind: cur.kind,
        baselineWins: base.wins, baselineWinRate: round(base.wins / 30, 4),
        extendedWins: cur.wins, extendedWinRate: cur.winRate.rate,
        deltaPp: pp(cur.winRate.rate, base.wins / 30),
        first30Wins: cur.first30.wins,
        first30MatchesBaseline: cur.first30.wins === base.wins,
        baselineAvgTurns: base.avgTurns, extendedAvgTurns: cur.avgTurns,
        baselineAvgHpLeft: base.avgHpLeft, extendedAvgHpLeft: cur.avgHpLeft,
        baselineAvgBossFx: base.avgBossFx, extendedAvgBossFx: cur.avgBossFx,
      } : { name: cur.name, kind: cur.kind, baseline: null }];
    })),
    runSim: Object.fromEntries(['avoid', 'battle'].map((policy) => {
      const base = prev.runSim[policy], cur = runSim[policy];
      return [policy, {
        baselineCleared: base.cleared, baselineClearRate: round(base.cleared / 30, 4),
        extendedCleared: cur.cleared, extendedClearRate: cur.clearRate.rate,
        clearDeltaPp: pp(cur.clearRate.rate, base.cleared / 30),
        baselineReachedMidRate: round(base.reachedMid / 30, 4),
        extendedReachedMidRate: cur.reachedMidRate.rate,
        reachedMidDeltaPp: pp(cur.reachedMidRate.rate, base.reachedMid / 30),
        baselineReachedFinalRate: round(base.reachedFinal / 30, 4),
        extendedReachedFinalRate: cur.reachedFinalRate.rate,
        reachedFinalDeltaPp: pp(cur.reachedFinalRate.rate, base.reachedFinal / 30),
        baselineFailAt: base.failAt, extendedFailAt: cur.failAt,
      }];
    })),
  };
  console.log('comparison', JSON.stringify({
    old: comparison.old,
    perEnemyDeltaPp: Object.fromEntries(Object.entries(comparison.perEnemy).map(([k, v]) => [k, v.deltaPp])),
    runSim: comparison.runSim,
  }, null, 1));
} catch (err) {
  console.log('comparison skipped:', err.message);
}

// ---- 5. 出力 ----
const totalAbnormal =
  oldSummary.abnormal
  + Object.values(perEnemy).reduce((a, e) => a + e.abnormal, 0)
  + Object.values(runSim).reduce((a, s) => a + s.abnormalBattles, 0);
const out = {
  generatedAt: new Date().toISOString(),
  script: 'scripts/balance-extended.mjs',
  seedsPerCondition: N,
  conditions: {
    oldPhase01: `runHeadlessSeeds seed 1..${N}（両者ルールAI、マリガンなし）`,
    perEnemy: `各敵 s=1..${N}、run seed 9000+s / battle seed 50000+s、初期デッキ・満HP・報酬なし、プレイヤー側ルールAI 'balanced'、敵側は各敵aiStyle、マリガンなし`,
    runSim: `seed 2001..${2000 + N} × avoid/battle。simulateRun方策は既存balance.mjsと同一（回避/戦闘ルート、イベントは回復優先、休息はheal）`,
    bossFxDefinition: "旧定義: publicEvents のうち type に 'boss' を含む件数。bossActions は type==='boss_action' の件数、bossFxByType が内訳",
    avgHpLeftDefinition: '敗北時は残HP0として全戦平均（既存定義）。avgHpLeftOnWin は勝利戦のみ',
  },
  timingMs: {
    oldPhase01: tOld,
    perEnemy: tEnemy,
    runSim: tRun,
    total: lap(),
  },
  totalAbnormal,
  old: oldSummary,
  perEnemy,
  runSim,
  comparison,
};
out.timingMs.total = lap();
writeFileSync(new URL('../results/balance-extended.json', import.meta.url), JSON.stringify(out, null, 2));
console.log(`wrote results/balance-extended.json seeds=${N} totalMs=${out.timingMs.total} totalAbnormal=${totalAbnormal}`);
