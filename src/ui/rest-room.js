// Phase 03.3D 旅人の休憩室: 育成プレビュー・会話選択の純粋ヘルパ。
// UI描画は app.js、永続化は run.js が担う。プレビューは無消費・無変更で、
// 確定時のみ useMemoryFragments が全条件検証後にまとめて消費する。
import {
  resolveLeader, leaderLevelFromExp, leaderExpProgress,
  LEADER_MAX_LEVEL, LEADER_MAX_EXP, LEADER_CUMULATIVE_EXP, MEMORY_FRAGMENT_EXP,
} from '../data/growth.js';
import {
  CONVERSATIONS, conversationsFor, LEVEL_MILESTONES,
} from '../data/rest-room.js';

export const MEMORY_MODES = [
  { id: 'one', label: '1個使う' },
  { id: 'count', label: '個数指定' },
  { id: 'target', label: '目標Lv' },
  { id: 'max', label: '最大まで' },
];

// 次に性能が変化するLv（最大HP・パッシブ・アクティブのいずれか）。
// 性能不変Lvでは偽の強化表示をせず、この到達点を明示する。
const leaderSignature = (leaderId, level) => {
  const d = resolveLeader(leaderId, level);
  return [d.maxHp, d.passive.text, d.active.text].join('|');
};
export function nextLeaderGrowthLevel(leaderId, fromLevel) {
  if (fromLevel >= LEADER_MAX_LEVEL) return null;
  const base = leaderSignature(leaderId, fromLevel);
  for (let lv = fromLevel + 1; lv <= LEADER_MAX_LEVEL; lv++)
    if (leaderSignature(leaderId, lv) !== base) return lv;
  return null;
}
export function leaderGrowthDiff(leaderId, fromLevel, toLevel) {
  const before = resolveLeader(leaderId, fromLevel);
  const after = resolveLeader(leaderId, toLevel);
  const diffs = [];
  if (before.maxHp !== after.maxHp)
    diffs.push(`最大HP ${before.maxHp} → ${after.maxHp}`);
  if (before.passive.text !== after.passive.text)
    diffs.push(`パッシブ：${after.passive.text}`);
  if (before.active.text !== after.active.text)
    diffs.push(`技能「${after.active.name}」：${after.active.text}`);
  return diffs;
}

// 記憶の欠片使用プレビュー（純粋関数。素材・EXPは変更しない）。
// mode: 'one' | 'count' | 'target' | 'max'
// 最大Lvを超える分は消費しない（必要分へ切り上げて表示する）。
// 上限付近の余剰EXPは既存仕様どおり消えるため wastedExp で明示する。
export function planMemoryUse({ leaderId, exp, fragments, mode = 'one',
  count = 1, targetLevel = null }) {
  const fromLevel = leaderLevelFromExp(exp);
  const progress = leaderExpProgress(exp);
  const before = resolveLeader(leaderId, fromLevel);
  const base = {
    leaderId, mode, fromLevel, exp, fragments,
    expToNext: progress.expToNext, isMax: progress.isMax,
    nextGrowthLevel: nextLeaderGrowthLevel(leaderId, fromLevel),
    before,
  };
  if (progress.isMax)
    return { ...base, ok: false, reason: 'max-level', count: 0,
      requestedCount: 0, expGain: 0, wastedExp: 0, toLevel: fromLevel,
      after: before, remaining: fragments, diffs: [] };
  const remainingExp = LEADER_MAX_EXP - exp;
  const maxUseful = Math.ceil(remainingExp / MEMORY_FRAGMENT_EXP);
  let requested;
  if (mode === 'one') requested = 1;
  else if (mode === 'count') requested = count;
  else if (mode === 'target') {
    const target = Math.min(LEADER_MAX_LEVEL,
      Math.max(fromLevel + 1, targetLevel ?? fromLevel + 1));
    requested = Math.ceil(
      (LEADER_CUMULATIVE_EXP[target - 1] - exp) / MEMORY_FRAGMENT_EXP);
  } else if (mode === 'max') requested = Math.min(fragments, maxUseful);
  else throw new Error(`unknown memory mode: ${mode}`);
  if (!Number.isInteger(requested) || requested < 1)
    return { ...base, ok: false, reason: 'invalid-count', count: 0,
      requestedCount: requested, expGain: 0, wastedExp: 0,
      toLevel: fromLevel, after: before, remaining: fragments, diffs: [] };
  const useCount = Math.min(requested, maxUseful);
  const expGain = Math.min(useCount * MEMORY_FRAGMENT_EXP, remainingExp);
  const wastedExp = useCount * MEMORY_FRAGMENT_EXP - expGain;
  const toLevel = leaderLevelFromExp(exp + expGain);
  const after = resolveLeader(leaderId, toLevel);
  const enough = fragments >= useCount;
  return {
    ...base, ok: enough, reason: enough ? '' : 'not-enough-fragments',
    count: useCount, requestedCount: requested,
    capped: useCount < requested,
    expGain, wastedExp, toLevel, after,
    remaining: fragments - useCount,
    diffs: leaderGrowthDiff(leaderId, fromLevel, toLevel),
    milestones: LEVEL_MILESTONES.filter(
      lv => fromLevel < lv && lv <= toLevel),
  };
}

// ---------------------------------------------------------------- 会話選択
// 現在の状態から出現可能な特殊トリガー（pendingキューとは別に、
// 移行前の達成も拾う。未記録の履歴は捏造しない範囲で判定する）。
export function eligibleTriggers(profile, leaderId) {
  const triggers = new Set(['normal']);
  const exp = profile.leaderProgress?.[leaderId]?.exp ?? 0;
  if (leaderId === 'doll-girl' &&
      profile.unlockedLeaders?.includes('doll-girl'))
    triggers.add('leader-unlocked');
  if ((profile.countryProgress?.toy?.normal?.clears ?? 0) > 0)
    triggers.add('country-clear');
  if (leaderLevelFromExp(exp) >= LEVEL_MILESTONES[0])
    triggers.add('level-milestone');
  return triggers;
}

// 次に表示する会話を選ぶ（純粋関数）。
// 優先順: pendingキュー（対象リーダー）→ 未閲覧の特殊会話 → 通常会話。
// 同じ台詞が連続しないよう lastLineId は候補から外す（候補が1件のみなら許容）。
export function pickConversation(profile, leaderId, random01 = Math.random()) {
  const state = profile.restRoom?.conversation || { seen: [], pending: [] };
  const seen = new Set(state.seen || []);
  const pickFrom = (lines) => {
    if (!lines.length) return null;
    const fresh = lines.filter(l => l.lineId !== state.lastLineId);
    const pool = fresh.length ? fresh : lines;
    const idx = Math.min(pool.length - 1,
      Math.floor(Math.max(0, Math.min(0.999999, random01)) * pool.length));
    return pool[idx];
  };
  // 1) pending（帰還・敗北・解放・成長・攻略・衣装変更の直後イベント）
  const pending = (state.pending || []).filter(p => p.leaderId === leaderId);
  for (const entry of pending) {
    const lines = conversationsFor(leaderId, entry.trigger);
    if (lines.length)
      return { line: pickFrom(lines), trigger: entry.trigger, fromPending: true };
  }
  // 2) 未閲覧の特殊会話（状態から判定できるもの）
  for (const trigger of eligibleTriggers(profile, leaderId)) {
    if (trigger === 'normal') continue;
    const lines = conversationsFor(leaderId, trigger)
      .filter(l => !seen.has(l.lineId));
    if (lines.length)
      return { line: pickFrom(lines), trigger, fromPending: false };
  }
  // 3) 通常会話
  const lines = conversationsFor(leaderId, 'normal');
  return { line: pickFrom(lines), trigger: 'normal', fromPending: false };
}
export { CONVERSATIONS };
