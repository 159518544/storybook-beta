// Phase 06.1 オート攻略のヘッドレス実行（実測・自動テスト用）。
// UI駆動と同じ既存エンジン/ラン層を使い、別エンジンは作らない。
// ブラウザUIは手動・オート双方向切替のため画面フローを駆動するが、
// 判断（policy）と報酬分離（run.js）は共通である。
import { Battle } from '../engine/engine.js';
import { chooseAction } from '../ai/rule-agent.js';
import { EVENT_MAP, CARD_META } from '../data/run-masters.js';
import { AUTO_CONFIG, normalizeAutoSettings } from '../data/auto-masters.js';
import {
  createRun, buildBattleConfig, completeBattle, openChest, applyEventChoice,
  restChoice, finishReturn, beginRunBattleControl, ensureRunControl,
  runControlClass,
} from '../run/run.js';
import { autoBattleAgent, chooseRouteNode, chooseEventChoice } from './policy.js';

export function runAutoBattle(profile, run, node, { agent = autoBattleAgent } = {}) {
  ensureRunControl(run);
  beginRunBattleControl(run, node.id);
  const config = buildBattleConfig(profile, run, node);
  const battle = new Battle(config);
  let actions = 0;
  while (battle.winner === null) {
    if (++actions > AUTO_CONFIG.maxBattleActions)
      throw new Error(`auto battle action limit exceeded at ${node.id}`);
    const side = battle.phase === 'mulligan' ? 0 : battle.current;
    const legal = battle.legalActions(side);
    if (!legal.length) throw new Error(`no legal actions at ${node.id} side ${side}`);
    const obs = battle.observation(side);
    const action = side === 0
      ? agent.choose(obs, legal, run.control.settings)
      : chooseAction(obs, legal, config.aiStyle ?? 'balanced');
    if (!action) throw new Error(`AI returned no action at ${node.id}`);
    battle.apply(action);
  }
  const result = battle.result();
  const completed = completeBattle(profile, run, node.id, {
    winner: result.winner, endHp: result.hp[0],
  });
  return { battle: result, completed, actions };
}

export function summarizeAutoRun(run, startedAt = null) {
  const cards = { N: 0, R: 0, SR: 0, UR: 0, convertedFragments: 0, newCards: 0 };
  for (const entry of run.rewardsLog || []) {
    const rarity = CARD_META[entry.cardId]?.rarity;
    if (rarity && cards[rarity] !== undefined) cards[rarity]++;
    if (entry.converted) cards.convertedFragments += entry.materials || 0;
    if (entry.isNew) cards.newCards++;
  }
  return {
    seed: run.seed,
    status: run.status,
    returnReason: run.returnReason,
    cleared: run.returnReason === 'cleared',
    adventureClass: runControlClass(run),
    nodesVisited: run.visited.length,
    reachedFinalBoss: run.map.layers.flat()
      .some(n => n.type === 'finalboss' && run.visited.includes(n.id)),
    reachedMidboss: run.map.layers.flat()
      .some(n => n.type === 'midboss' && run.visited.includes(n.id)),
    earned: { ...run.earned },
    cards,
    durationMs: startedAt === null ? null : performance.now() - startedAt,
  };
}

// 1周分の完全オート冒険。自動停止設定はUI駆動側の機能のため、
// ヘッドレス実測では停止せず最後まで実行する。
export function runAutoAdventure(profile, {
  seed, leaderId, lawId, country = 'toy', difficulty = 'normal',
  settings = {}, agent = autoBattleAgent, onNode = null,
} = {}) {
  const normalized = normalizeAutoSettings(settings);
  const startedAt = performance.now();
  const run = createRun(profile, {
    seed, leaderId, lawId, country, difficulty,
    controlMode: 'auto', autoSettings: normalized,
  });
  let guard = 0;
  while (run.status === 'active') {
    if (++guard > 100) throw new Error('auto adventure node limit exceeded');
    const node = chooseRouteNode(run, normalized);
    if (onNode) onNode(node, performance.now() - startedAt);
    if (!node) throw new Error('auto adventure has no available node');
    if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type)) {
      runAutoBattle(profile, run, node, { agent });
    } else if (node.type === 'chest') {
      openChest(profile, run, node.id);
    } else if (node.type === 'event') {
      const choice = chooseEventChoice(profile, run, node,
        EVENT_MAP[node.eventId], normalized);
      try {
        applyEventChoice(profile, run, node.id, choice.choiceId, choice.opts);
      } catch {
        // 合法な代替手段（立ち去る）へフォールバックし、ノードを詰まらせない
        const leave = EVENT_MAP[node.eventId].choices
          .find(c => ['leave', 'watch'].includes(c.id));
        if (!leave) throw new Error(`event ${node.eventId} has no fallback choice`);
        applyEventChoice(profile, run, node.id, leave.id);
      }
    } else if (node.type === 'rest') {
      restChoice(profile, run, node.id, 'heal');
    } else {
      throw new Error(`unknown node type: ${node.type}`);
    }
    for (const offer of run.pendingExchanges || [])
      if (!offer.used) offer.skipped = true;
  }
  const summary = summarizeAutoRun(run, startedAt);
  finishReturn(profile, run);
  return { run, summary };
}

export function runAutoSession(profile, {
  seed = 1, runCount = 1, stopOnDefeat = true, settings = {}, ...rest
} = {}) {
  const summaries = [];
  for (let i = 0; i < runCount; i++) {
    const { summary } = runAutoAdventure(profile, {
      ...rest, seed: `${seed}:auto:${i}`, settings,
    });
    summaries.push(summary);
    if (stopOnDefeat && !summary.cleared) break;
  }
  return summaries;
}
