// Phase 25 AI対AI実測: 魔法デッキ（魔法リーダーLv30・25枚）対 魔法敵8種
// ＋魔法の国ラン通し（方針別クリア率目安）。数値は変更しない。
import { createDevProfile, runAiBattles, simulateMagicRun }
  from '../src/dev/dev-core.js';
import { MAGIC_ENEMIES } from '../src/data/enemies.js';
import { writeFileSync } from 'node:fs';

const N = Number(process.argv[2] || 100);
const RUNS = Number(process.argv[3] || 50);
const magicDeck = ['mgc_n01','mgc_n01','mgc_n02','mgc_n02','mgc_n05',
  'mgc_n05','mgc_n06','mgc_n07','mgc_n08','mgc_n09','mgc_n10','mgc_n11',
  'mgc_n12','mgc_r01','mgc_r02','mgc_r03','mgc_r06','mgc_r07','mgc_r08',
  'mgc_r09','mgc_sr02','mgc_sr04','mgc_sr08','mgc_ur05','mgc_ur02'];
const profile = createDevProfile();
const rows = [];
for (const e of MAGIC_ENEMIES) {
  const r = runAiBattles(profile, e.enemyId, N, { seed: 24000,
    leaderId: 'magic-girl', leaderLevel: 30, deck: magicDeck });
  const p = r.playerWins / N;
  const ci = 1.96 * Math.sqrt(p * (1 - p) / N) * 100;
  rows.push({ enemyId: e.enemyId, name: e.name, kind: e.kind,
    maxHp: e.maxHp, battles: N, playerWins: r.playerWins,
    enemyWins: r.enemyWins, draws: r.draws,
    playerWinRate: +(p * 100).toFixed(1), ci95: +ci.toFixed(1),
    avgTurns: r.avgTurns });
  console.log(JSON.stringify(rows[rows.length - 1]));
}
const runRows = [];
for (const policy of ['safe', 'balance', 'battle']) {
  let clears = 0, battles = 0;
  for (let i = 0; i < RUNS; i++) {
    const r = simulateMagicRun(profile,
      { seed: 24000 + i, policy, leaderLevel: 30, deck: magicDeck });
    if (r.cleared) clears++;
    battles += r.battleCount;
  }
  runRows.push({ policy, runs: RUNS, clears,
    clearRate: +(clears / RUNS * 100).toFixed(1),
    avgBattles: +(battles / RUNS).toFixed(2) });
  console.log(JSON.stringify(runRows[runRows.length - 1]));
}
writeFileSync('results/phase25-ai-sim.json',
  JSON.stringify({ battlesPerEnemy: N, rows, runRows }, null, 2));
