// Phase 06.7 AI比較: 06.6.1 AI vs 06.7 AI（D案）同一シード・同一デッキ
// プレイヤー側は両条件とも新1手評価で固定し、敵AIだけを入れ替える。
import { writeFileSync, mkdirSync } from 'node:fs';
import { createBattle } from '../src/engine/engine.js';
import { chooseAction as chooseNew } from '../src/ai/rule-agent.js';
import { chooseAction as chooseOld } from '../../storybook-museb-phase06.6.1/src/ai/rule-agent.js';
import { ENEMIES } from '../src/data/enemies.js';
import { createProfile, createRun, buildBattleConfig } from '../src/run/run.js';

const SEEDS = Number(process.argv[2] || 30);
function play(config, style, enemyChoose) {
  const b = createBattle(config);
  b.apply({ type: 'mulligan', indices: [] });
  let actions = 0;
  const m = { guardDecisions: 0, guardAttacks: 0, guardTurns: 0,
    guardBreaks: 0, thinkMs: [] };
  let turnGuardUids = null;
  while (b.winner === null && actions < 2000) {
    const side = b.current;
    const legal = b.legalActions(side);
    let a;
    if (side === 1) {
      if (turnGuardUids === null) {
        turnGuardUids = b.board[0].filter(u => u.keywords.includes('guard'))
          .map(u => u.uid);
        if (turnGuardUids.length) m.guardTurns++;
      }
      const hasGuard = b.board[0].some(u => u.keywords.includes('guard'));
      const hasAttack = legal.some(x => x.type === 'attack');
      const t0 = performance.now();
      a = enemyChoose(b.observation(side), legal, style);
      m.thinkMs.push(performance.now() - t0);
      if (hasGuard && hasAttack) {
        m.guardDecisions++;
        if (a?.type === 'attack') m.guardAttacks++;
      }
    } else {
      a = chooseNew(b.observation(side), legal, 'balanced', { search: false });
    }
    if (!a || !legal.some(x => JSON.stringify(x) === JSON.stringify(a))) break;
    b.apply(a); actions++;
    if (side === 1 && (a.type === 'endTurn' || b.winner !== null)) {
      if (turnGuardUids?.length &&
          turnGuardUids.every(uid => !b.board[0].some(u => u.uid === uid)))
        m.guardBreaks++;
      turnGuardUids = null;
    }
  }
  return { winner: b.winner, playerTurns: b.playerTurns, ...m };
}
const pct = (n, d) => d ? +(n / d * 100).toFixed(1) : null;
const avg = a => a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : null;
const out = { seedsPerEnemy: SEEDS, variants: {} };
for (const [name, choose] of [['phase0661', chooseOld], ['phase067', chooseNew]]) {
  const rows = [];
  for (const enemy of ENEMIES) {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const p = createProfile();
      const run = createRun(p, { seed: `ai067-${seed}` });
      const node = run.map.layers[0][0];
      node.type = enemy.kind === 'normal' ? 'battle' : enemy.kind;
      node.enemyId = enemy.enemyId;
      const config = buildBattleConfig(p, run, node, 67000 + seed);
      rows.push({ enemyId: enemy.enemyId, ...play(config, enemy.aiStyle, choose) });
    }
  }
  const sum = k => rows.reduce((a, r) => a + r[k], 0);
  out.variants[name] = {
    battles: rows.length,
    enemyWinRate: pct(rows.filter(r => r.winner === 1).length, rows.length),
    playerWinRate: pct(rows.filter(r => r.winner === 0).length, rows.length),
    avgPlayerTurns: avg(rows.map(r => r.playerTurns)),
    guardAttackRate: pct(sum('guardAttacks'), sum('guardDecisions')),
    guardDecisions: sum('guardDecisions'),
    guardBreakRatePerGuardTurn: pct(sum('guardBreaks'), sum('guardTurns')),
    guardTurns: sum('guardTurns'),
    avgThinkMs: avg(rows.flatMap(r => r.thinkMs)),
    maxThinkMs: Math.max(...rows.flatMap(r => r.thinkMs)).toFixed(2),
  };
  console.log(name, out.variants[name]);
}
mkdirSync(new URL('../results', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/phase067-ai-compare.json', import.meta.url),
  JSON.stringify(out, null, 2));
