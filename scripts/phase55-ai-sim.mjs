// Phase 55 AI実測簡易: 血の女王ロザリアLv30（HP36）・月影通常カード中心25枚
// 全Lv10相当（検証プロファイルのカードLvは既定1のため、デッキは通常30種から
// 構成のみ固定）vs 月影敵8種。数値は変更しない。
import { createDevProfile, runAiBattles, unlockRoseliaForDev,
  setAllCardLevels } from '../src/dev/dev-core.js';
import { MOONSHADOW_ENEMIES } from '../src/data/enemies.js';
import { writeFileSync, mkdirSync } from 'node:fs';
const N = Number(process.argv[2] || 50);
const deck = ['moon_n03','moon_n03','moon_n04','moon_n04','moon_n05',
  'moon_n05','moon_n07','moon_n09','moon_r01','moon_r01','moon_r03',
  'moon_r04','moon_r05','moon_r05','moon_r08','moon_sr01','moon_sr01',
  'moon_sr02','moon_sr03','moon_sr03','moon_sr04','moon_sr05',
  'moon_ur01','moon_ur02','moon_ur03'];
const profile = createDevProfile('rich');
unlockRoseliaForDev(profile);
setAllCardLevels(profile, 10);
const rows = [];
let wins = 0;
for (const e of MOONSHADOW_ENEMIES) {
  const r = runAiBattles(profile, e.enemyId, N, { seed: 55000,
    leaderId: 'roselia', leaderLevel: 30, deck });
  wins += r.playerWins;
  const p = r.playerWins / N;
  const ci = 1.96 * Math.sqrt(p * (1 - p) / N) * 100;
  rows.push({ enemyId: e.enemyId, name: e.name, battles: N,
    playerWins: r.playerWins, draws: r.draws,
    playerWinRate: +(p * 100).toFixed(1), ci95: +ci.toFixed(1),
    avgTurns: r.avgTurns });
  console.log(JSON.stringify(rows[rows.length - 1]));
}
const total = N * MOONSHADOW_ENEMIES.length;
console.log(JSON.stringify({ totalWins: wins, total,
  rate: +(wins / total * 100).toFixed(1) }));
mkdirSync('results', { recursive: true });
writeFileSync('results/phase55-ai-sim.json', JSON.stringify({
  battlesPerEnemy: N, seed: 55000, leader: '血の女王ロザリア Lv30',
  deck, rows, totalWins: wins, total }, null, 2));
