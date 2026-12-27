// Phase 06.1 オート攻略の方針判断。
// 入力は公開情報・自分の手札・合法手・現在状態だけを使う。
// 敵の非公開手札/山札順序、宝箱・イベント箱の中身は参照しない。
// 戦闘AIは chooseAction 共通インターフェース経由で差し替え可能。
import { AUTO_CONFIG, normalizeAutoSettings } from '../data/auto-masters.js';
import { resolveCard } from '../data/growth.js';
import { chooseAction } from '../ai/rule-agent.js';
import { availableNodes, getNode } from '../run/run.js';

// 将来のAI交換口。agent は (obs, legalActions, style, options) => action。
export function createAutoBattleAgent(agent = chooseAction) {
  return {
    name: 'rule-search-depth2',
    choose(obs, legalActions, settings = {}) {
      if (!legalActions?.length) return null;
      if (legalActions[0].type === 'mulligan')
        return chooseMulligan(obs, legalActions);
      const action = agent(obs, legalActions, AUTO_CONFIG.ai.style, {
        search: AUTO_CONFIG.ai.search,
        depth: AUTO_CONFIG.ai.depth,
        nodeLimit: AUTO_CONFIG.ai.nodeLimit,
        timeMs: AUTO_CONFIG.ai.timeMs,
      });
      // 合法手以外は決して返さない（AI差し替え時の安全弁）
      const key = JSON.stringify(action);
      return legalActions.find(a => JSON.stringify(a) === key)
        || legalActions.find(a => a.type === 'endTurn')
        || legalActions[0];
    },
  };
}
export const autoBattleAgent = createAutoBattleAgent();

// マリガン: 低コストユニットを残し、高コスト過多を交換する簡易方針。
export function chooseMulligan(obs, legalActions) {
  const hand = obs?.self?.hand || [];
  const costs = obs?.self?.handCosts || hand.map(id => resolveCard(id).cost);
  const kinds = hand.map(id => resolveCard(id).kind);
  const lowUnits = hand.filter((_, i) => costs[i] <= 2 && kinds[i] === 'unit').length;
  const indices = [];
  hand.forEach((_, i) => {
    if (costs[i] >= 6) indices.push(i);
    else if (costs[i] >= 4 && lowUnits === 0) indices.push(i);
    else if (costs[i] >= 5 && kinds[i] === 'spell') indices.push(i);
  });
  // 全交換は避ける（最低1枚は残す）
  const use = indices.length >= hand.length ? indices.slice(0, -1) : indices;
  return legalActions.find(a =>
    JSON.stringify(a.indices || []) === JSON.stringify(use))
    || legalActions.find(a => !(a.indices || []).length)
    || legalActions[0];
}

const NODE_SCORE = {
  safe:     { battle: -14, elite: -90, chest: 10, event: 4, rest: 26, midboss: -6, finalboss: 0 },
  balanced: { battle: 2, elite: -18, chest: 16, event: 8, rest: 10, midboss: 0, finalboss: 0 },
  reward:   { battle: 6, elite: 34, chest: 30, event: 12, rest: -4, midboss: 8, finalboss: 0 },
  battle:   { battle: 24, elite: 18, chest: 4, event: -6, rest: -8, midboss: 6, finalboss: 0 },
};

// 現在地から最終ボスまでの全ルートを公開マップ情報で評価し、
// 次に進むマスを選ぶ。HPが低いほど休憩を優先し、戦闘系を避ける。
export function chooseRouteNode(run, settings = {}) {
  const { policy } = normalizeAutoSettings(settings);
  const starts = availableNodes(run);
  if (!starts.length) return null;
  const hpRatio = run.maxHp ? run.hp / run.maxHp : 1;
  const scoreNode = (node) => {
    let score = NODE_SCORE[policy][node.type] ?? 0;
    if (node.type === 'rest') score += (1 - hpRatio) * 70;
    if (['battle', 'elite', 'midboss'].includes(node.type))
      score -= (1 - hpRatio) * (node.type === 'elite' ? 80 : 35);
    if (policy === 'safe' && hpRatio < 0.45 && node.type === 'elite') score -= 120;
    return score;
  };
  let best = null, bestScore = -Infinity;
  const walk = (node, score, first) => {
    const total = score + scoreNode(node);
    if (node.type === 'finalboss' || !(node.links || []).length) {
      if (total > bestScore) { bestScore = total; best = first; }
      return;
    }
    for (const id of node.links) walk(getNode(run, id), total, first);
  };
  for (const node of starts) walk(node, 0, node);
  return best || starts[0];
}

// Phase 09.2 自動停止判定。設定が明示ONの項目だけ停止する。
// 新規設定は全項目OFF（auto-masters defaultSettings）のため、
// 強敵・中ボス・最終ボス前でもオートを維持して戦闘へ入る。
// 専用クエスト（1戦完結型）にはこの判定を適用しない。
export function autoStopReasonForNode(node, settings = {}) {
  const stops = normalizeAutoSettings(settings).autoStops;
  if (node?.type === 'elite' && stops.elite) return '強敵の前';
  if (node?.type === 'midboss' && stops.midboss) return '中ボスの前';
  if (node?.type === 'finalboss' && stops.finalboss) return '最終ボスの前';
  if (node?.type === 'event' && stops.event) return 'イベントの前';
  return null;
}

// イベント判断。event は公開定義（選択肢テキスト）のみ。
// 箱の中身・招待カード・ランダム結果は参照しない。
export function chooseEventChoice(profile, run, node, event, settings = {}, publicInfo = {}) {
  const { policy } = normalizeAutoSettings(settings);
  const hpRatio = run.maxHp ? run.hp / run.maxHp : 1;
  const ids = event.choices.map(c => c.id);
  const has = (id) => ids.includes(id);
  const leave = ids.find(id => ['leave', 'watch'].includes(id)) || ids[ids.length - 1];
  const buffTarget = [...new Set(run.deck)]
    .map(id => ({ id, card: resolveCard(id, run.growthSnapshot?.cardLevels?.[id] ?? 1) }))
    .filter(x => x.card.kind === 'unit')
    .sort((a, b) => (b.card.cost - a.card.cost) || a.id.localeCompare(b.id))[0]?.id || null;
  const buffId = (publicInfo.buffCandidateIds || [])[0] || null;
  const buff = has('buff') && buffTarget
    ? { choiceId: 'buff', opts: { targetCardId: buffTarget, buffId } } : null;

  switch (node.eventId) {
    case 'repair-shop':
    case 'toy-train-stop': {
      if (has('heal') && profile.coins >= 5 &&
          (hpRatio < 0.55 || (policy === 'safe' && hpRatio < 0.75)))
        return { choiceId: 'heal', opts: {} };
      if (node.eventId === 'repair-shop' && buff) return buff;
      if (node.eventId === 'toy-train-stop' && has('cargo') &&
          policy === 'reward' && hpRatio > 0.6)
        return { choiceId: 'cargo', opts: {} };
      return { choiceId: leave, opts: {} };
    }
    case 'surprise-box': {
      // 中身不明の賭け。安全重視は開けず、それ以外は1つ目を開ける。
      if (policy === 'safe' || hpRatio < 0.35) return { choiceId: leave, opts: {} };
      return { choiceId: 'box0', opts: {} };
    }
    case 'forgotten-plush': {
      if (policy === 'reward' && has('invite')) return { choiceId: 'invite', opts: {} };
      if (has('play')) return { choiceId: 'play', opts: {} };
      return { choiceId: leave, opts: {} };
    }
    case 'doll-tea-party': {
      if (has('heal') && hpRatio < 0.8) return { choiceId: 'heal', opts: {} };
      if (buff) return buff;
      if (has('heal')) return { choiceId: 'heal', opts: {} };
      return { choiceId: leave, opts: {} };
    }
    default:
      return { choiceId: leave, opts: {} };
  }
}

// 演出速度 → AI行動間隔・敵行動間隔・AnimationManagerモード。
// 速度は表示だけを変え、合法手・効果・報酬・乱数には影響しない。
export function autoSpeedTiming(speed) {
  switch (speed) {
    case 'normal': return { playerDelay: 650, enemyDelay: 620, fxMode: 'normal', mapDelay: 650 };
    case 'x4': return { playerDelay: 90, enemyDelay: 90, fxMode: 'short', mapDelay: 120 };
    case 'skip': return { playerDelay: 0, enemyDelay: 0, fxMode: 'skip', mapDelay: 0 };
    case 'x2':
    default: return { playerDelay: 280, enemyDelay: 280, fxMode: 'short', mapDelay: 300 };
  }
}
