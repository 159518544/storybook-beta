// Phase02 難易度実測: 旧30シード / 各敵30シード / ラン30シード×2方策
import { writeFileSync } from 'node:fs';
import { createBattle } from '../src/engine/engine.js';
import { chooseAction } from '../src/ai/rule-agent.js';
import { ENEMIES, getEnemy } from '../src/data/enemies.js';
import { createProfile, createRun, planRoute, buildBattleConfig, completeBattle,
         openChest, getEventState, applyEventChoice, restChoice, validateDeckEdit } from '../src/run/run.js';
import { runHeadlessSeeds } from '../src/session/session.js';

function playBattle(config, enemyStyle = 'balanced') {
  const b = createBattle(config);
  b.apply({ type: 'mulligan', indices: [] });
  let actions = 0, bossFx = 0;
  while (b.winner === null && actions < 2000) {
    const side = b.current;
    const a = chooseAction(b.observation(side), b.legalActions(side), side === 1 ? enemyStyle : 'balanced');
    if (!a) break;
    b.apply(a); actions++;
  }
  bossFx = b.publicEvents.filter(e => String(e.type).includes('boss')).length;
  return { winner: b.winner === 0 ? 'player' : b.winner === 1 ? 'enemy' : 'draw',
           hp: [...b.hp], playerTurns: b.playerTurns, actions, abnormal: b.winner === null, bossFx };
}

// 旧Phase01条件 30シード
const old30 = runHeadlessSeeds(Array.from({length:30},(_,i)=>i+1));
console.log('old30', old30.playerWins, old30.enemyWins, old30.draws, old30.abnormal, old30.avgPlayerTurns.toFixed(1));

// 各敵30シード（初期デッキ・満HP・報酬なし）
const perEnemy = {};
for (const e of ENEMIES) {
  const rows = [];
  for (let s = 1; s <= 30; s++) {
    const profile = createProfile();
    const run = createRun(profile, { seed: 9000 + s });
    const node = run.map.layers[0][0]; node.type = e.kind==='normal'?'battle':e.kind; node.enemyId = e.enemyId;
    rows.push(playBattle(buildBattleConfig(profile, run, node, 50000 + s), e.aiStyle));
  }
  perEnemy[e.enemyId] = { name: e.name, kind: e.kind, maxHp: e.maxHp,
    wins: rows.filter(r=>r.winner==='player').length,
    losses: rows.filter(r=>r.winner==='enemy').length,
    draws: rows.filter(r=>r.winner==='draw').length,
    abnormal: rows.filter(r=>r.abnormal).length,
    avgTurns: +(rows.reduce((a,r)=>a+r.playerTurns,0)/30).toFixed(1),
    avgHpLeft: +(rows.reduce((a,r)=>a+Math.max(0,r.hp[0]),0)/30).toFixed(1),
    avgBossFx: +(rows.reduce((a,r)=>a+r.bossFx,0)/30).toFixed(2) };
  console.log('enemy', e.enemyId, JSON.stringify(perEnemy[e.enemyId]));
}

// ラン全体シミュレーション
function simulateRun(seed, policy) {
  const profile = createProfile();
  const run = createRun(profile, { seed });
  const route = planRoute(run.map, { prefer: policy });
  let reached = 0, battles = 0, cards = 0;
  for (const node of route) {
    reached = node.layer;
    if (['battle','elite','midboss','finalboss'].includes(node.type)) {
      battles++;
      const enemy = getEnemy(node.enemyId);
      const cfg = buildBattleConfig(profile, run, node, seed * 100 + node.layer);
      const r = playBattle(cfg, enemy.aiStyle);
      const res = completeBattle(profile, run, node.id, { winner: r.winner, endHp: Math.max(0, r.hp[0]) });
      cards += res.rewards?.length || 0;
      if (r.winner !== 'player') return { seed, policy, cleared:false, reachedLayer: node.layer,
        failAt: node.type, hp: run.hp, battles, cards, coins: profile.coins, materials: profile.materials };
    } else if (node.type === 'chest') {
      const res = openChest(profile, run, node.id); cards += res.rewards?.length || 1;
    } else if (node.type === 'rest') {
      restChoice(profile, run, node.id, 'heal');
    } else if (node.type === 'event') {
      const st = getEventState(run, node);
      // 方策: 回復優先、次に祝福/強化、費用不足なら立ち去る
      const tries = [['heal',{}],['play',{}],['buff',{targetCardId: run.deck.find(id=>id.includes('_u'))}],
                     ['box0',{}],['invite',{}],['watch',{}],['leave',{}]];
      let done = false;
      for (const [cid, opts] of tries) {
        try { const res = applyEventChoice(profile, run, node.id, cid, opts);
              cards += res.rewards?.length || 0; done = true; break; } catch {}
      }
      if (!done) return { seed, policy, cleared:false, reachedLayer: node.layer, failAt:'event-stuck', hp: run.hp, battles, cards };
    }
    if (run.status !== 'active') break;
  }
  return { seed, policy, cleared: run.status === 'cleared', reachedLayer: reached,
           hp: run.hp, battles, cards, coins: profile.coins, materials: profile.materials,
           unlocked: profile.unlockedCards.length };
}
const runSim = {};
for (const policy of ['avoid','battle']) {
  const rows = Array.from({length:30},(_,i)=>simulateRun(2001+i, policy));
  runSim[policy] = { cleared: rows.filter(r=>r.cleared).length,
    reachedMid: rows.filter(r=>r.reachedLayer>=3).length,
    reachedFinal: rows.filter(r=>r.reachedLayer>=6).length,
    avgHp: +(rows.reduce((a,r)=>a+r.hp,0)/30).toFixed(1),
    avgCards: +(rows.reduce((a,r)=>a+r.cards,0)/30).toFixed(1),
    failAt: rows.filter(r=>!r.cleared).reduce((m,r)=>(m[r.failAt]=(m[r.failAt]||0)+1,m),{}),
    clearSeeds: rows.filter(r=>r.cleared).map(r=>r.seed), rows };
  console.log('run', policy, JSON.stringify({...runSim[policy], rows: undefined}));
}
const out = { generatedAt: new Date().toISOString(),
  old30: { playerWins: old30.playerWins, enemyWins: old30.enemyWins, draws: old30.draws,
           abnormal: old30.abnormal, avgPlayerTurns: +old30.avgPlayerTurns.toFixed(2),
           avgEndHp: old30.avgEndHp.map(v=>+v.toFixed(2)) },
  perEnemy, runSim };
writeFileSync(new URL('../results/balance.json', import.meta.url), JSON.stringify(out, null, 2));
console.log('wrote results/balance.json');
