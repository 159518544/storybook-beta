// セッション層: 開始・マリガン・行動・終了・保存復元・ヘッドレス実行。
import { Battle, createBattle, nextBattleConfig } from '../engine/engine.js';
import { chooseAction } from '../ai/rule-agent.js';

export { createBattle, nextBattleConfig };
export function saveBattle(battle) { return JSON.stringify(battle.serialize()); }
export function loadBattle(json) { return Battle.deserialize(typeof json === 'string' ? JSON.parse(json) : json); }

// AI対AIヘッドレス1戦。両者とも観測＋合法手のみで判断する。
export function playHeadless(config = {}, maxActions = 2000) {
  const battle = createBattle(config);
  battle.apply({ type: 'mulligan', indices: [] });
  let actions = 0;
  while (battle.winner === null && actions < maxActions) {
    const side = battle.current;
    const action = chooseAction(battle.observation(side), battle.legalActions(side));
    if (!action) break;
    battle.apply(action);
    actions++;
  }
  return { ...battle.result(), actions, abnormal: battle.winner === null };
}
export function runHeadlessSeeds(seeds, config = {}) {
  const rows = seeds.map(seed => ({ seed, ...playHeadless({ ...config, seed }) }));
  const n = rows.length;
  const count = w => rows.filter(r => r.winner === w).length;
  return { games: n, playerWins: count('player'), enemyWins: count('enemy'), draws: count('draw'),
    abnormal: rows.filter(r => r.abnormal).length,
    avgPlayerTurns: rows.reduce((a, r) => a + r.playerTurns, 0) / n,
    avgEndHp: [0, 1].map(i => rows.reduce((a, r) => a + r.hp[i], 0) / n),
    rows };
}
