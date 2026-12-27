// Phase 21 AI対AI実測: 魔法デッキ（魔法リーダーLv30・25枚）対 魔法敵7種。
// 敵側は敵マスターのデッキ・HP・戦術・固有能力をそのまま使う。
import { createDevProfile, runAiBattles } from '../src/dev/dev-core.js';
import { MAGIC_ENEMIES } from '../src/data/enemies.js';

const N = Number(process.argv[2] || 100);
const magicDeck = ['mgc_n01','mgc_n01','mgc_n02','mgc_n02','mgc_n05',
  'mgc_n05','mgc_n06','mgc_n07','mgc_n08','mgc_n09','mgc_n10','mgc_n11',
  'mgc_n12','mgc_r01','mgc_r02','mgc_r03','mgc_r06','mgc_r07','mgc_r08',
  'mgc_r09','mgc_sr02','mgc_sr04','mgc_sr08','mgc_ur05','mgc_ur02'];
const profile = createDevProfile();
const rows = [];
for (const e of MAGIC_ENEMIES) {
  const t0 = Date.now();
  const r = runAiBattles(profile, e.enemyId, N, { seed: 21000,
    leaderId: 'magic-girl', leaderLevel: 30, deck: magicDeck });
  const turns = r.battles.reduce((a, b) => a + (b.turns || 0), 0) / N;
  rows.push({ enemyId: e.enemyId, name: e.name, kind: e.kind,
    maxHp: e.maxHp, battles: N, playerWins: r.playerWins,
    enemyWins: r.enemyWins, draws: r.draws,
    playerWinRate: +(r.playerWins / N * 100).toFixed(1),
    avgTurns: +turns.toFixed(1), ms: Date.now() - t0 });
  console.log(JSON.stringify(rows[rows.length - 1]));
}
console.log(JSON.stringify({ total: rows.reduce((a, r) => a + r.battles, 0),
  rows }, null, 2));
