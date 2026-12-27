// Phase 31 AI対AI簡易実測: 新規カード入り魔法デッキ vs 従来デッキ（同一シード）
// 魔法リーダーLv30・25枚、魔法敵8種×100戦。数値は変更しない。
import { createDevProfile, runAiBattles } from '../src/dev/dev-core.js';
import { MAGIC_ENEMIES } from '../src/data/enemies.js';
import { writeFileSync, mkdirSync } from 'node:fs';
const N = Number(process.argv[2] || 100);
const baseDeck = ['mgc_n01','mgc_n01','mgc_n02','mgc_n02','mgc_n05',
  'mgc_n05','mgc_n06','mgc_n07','mgc_n08','mgc_n09','mgc_n10','mgc_n11',
  'mgc_n12','mgc_r01','mgc_r02','mgc_r03','mgc_r06','mgc_r07','mgc_r08',
  'mgc_r09','mgc_sr02','mgc_sr04','mgc_sr08','mgc_ur05','mgc_ur02'];
const newDeck = ['mgc_n01','mgc_n01','mgc_n02','mgc_n02','mgc_n05',
  'mgc_n05','mgc_n06','mgc_n07','mgc_n08','mgc_n09','mgc_n10','mgc_n11',
  'mgc_n12','mgc_r01','mgc_r02','mgc_r03','mgc_r06','mgc_r12','mgc_sr11',
  'mgc_sr12','mgc_sr02','mgc_sr04','mgc_ur06','mgc_ur07','mgc_ur02'];
const profile = createDevProfile();
const rows = [];
for (const [label, deck] of [['base', baseDeck], ['new', newDeck]]) {
  let wins = 0;
  for (const e of MAGIC_ENEMIES) {
    const r = runAiBattles(profile, e.enemyId, N, { seed: 31000,
      leaderId: 'magic-girl', leaderLevel: 30, deck });
    wins += r.playerWins;
    const p = r.playerWins / N;
    const ci = 1.96 * Math.sqrt(p * (1 - p) / N) * 100;
    rows.push({ deck: label, enemyId: e.enemyId, name: e.name,
      battles: N, playerWins: r.playerWins, draws: r.draws,
      playerWinRate: +(p * 100).toFixed(1), ci95: +ci.toFixed(1),
      avgTurns: r.avgTurns });
    console.log(JSON.stringify(rows[rows.length - 1]));
  }
  console.log(JSON.stringify({ deck: label, totalWins: wins,
    total: N * MAGIC_ENEMIES.length,
    rate: +(wins / (N * MAGIC_ENEMIES.length) * 100).toFixed(1) }));
}
mkdirSync('results', { recursive: true });
writeFileSync('results/phase31-ai-sim.json',
  JSON.stringify({ battlesPerEnemy: N, seed: 31000, rows }, null, 2));
