// Phase 06「回想の旅・スキップ攻略」確定処理（UI非依存）。
// 冒険ランを生成せず、戦闘・ルート・イベント処理には触れない。
// 検証→適用を一体管理し、途中で例外が出たらプロフィールを巻き戻す。
// 保存は呼び出し側（UI）が1回だけ行い、保存失敗時も巻き戻すこと。
import { PythonRandom } from '../engine/rng.js';
import { CARD_POOL, CARD_META, MAGIC_REWARD_POOL } from '../data/run-masters.js';
import { isPlayableCountryDifficulty, PLAYER_LEADER_IDS } from '../data/growth.js';
import {
  SKIP_CONFIG, skipDifficultyConfig, skipBaseReward,
} from '../data/skip-masters.js';
import {
  ensureProfileFields, grantCards, grantLeaderExp, countryStats,
  leaderLevelOf,
} from './run.js';

export { SKIP_CONFIG, skipBaseReward };

const clone = (v) => structuredClone(v);

export function emptySkipProgress(legacyCompensated = false) {
  return {
    tickets: 0,
    firstGrantClaimed: { toy: { normal: false, hard: false } },
    legacyCompensated,
    totalRuns: 0,
    history: {
      toy: {
        normal: { runs: 0, executions: 0, ticketsSpent: 0 },
        hard: { runs: 0, executions: 0, ticketsSpent: 0 },
      },
    },
    rewardStats: {
      coins: 0, fragments: 0, memory: 0, exp: 0,
      cardsN: 0, cardsR: 0, convertedFragments: 0,
    },
    executionSeq: 0,
  };
}

// 表示とロジックで同じ判定を使うための状態取得。
export function skipStatus(profile, countryId = 'toy', difficulty = 'normal',
                           activeRun = null) {
  ensureProfileFields(profile);
  const playable = isPlayableCountryDifficulty(countryId, difficulty);
  const clears = playable || profile.countryProgress?.[countryId]?.[difficulty]
    ? (profile.countryProgress?.[countryId]?.[difficulty]?.clears || 0) : 0;
  const unlocked = playable && clears >= 1;
  const cfg = skipDifficultyConfig(difficulty);
  return {
    countryId, difficulty, playable, clears, unlocked,
    tickets: profile.skip.tickets,
    ticketCostPerRun: cfg?.ticketCostPerRun ?? null,
    baseReward: skipBaseReward(difficulty),
    runCountOptions: [...SKIP_CONFIG.runCountOptions],
    activeRunBlocked: !!activeRun && activeRun.status === 'active',
    reason: !playable ? 'この国・難易度は未実装のため使用できません。'
      : !unlocked ? '対象の国・難易度を手動で1回クリアすると解放されます。'
      : activeRun?.status === 'active'
        ? '冒険が進行中のため、回想の旅は使用できません。' : '',
  };
}

const SKIP_POOL = [...CARD_POOL, ...MAGIC_REWARD_POOL];
function skipCardPool(countryId, rarity) {
  const excluded = new Set(SKIP_CONFIG.excludedCardIds);
  return SKIP_POOL.filter(c => c.rarity === rarity && !c.skipExcluded &&
    !excluded.has(c.cardId) &&
    // Phase 27: 魔法の国は魔法カードのみ、おもちゃは従来どおり無属性＋国
    (countryId === 'magic' ? c.faction === 'magic'
      : c.faction === 'neutral' || c.faction === countryId));
}

function drawSkipCard(rng, countryId) {
  const roll = rng.random() * 100;
  const { N, R } = SKIP_CONFIG.cardDraw.rarity;
  const rarity = roll < N ? 'N' : roll < N + R ? 'R' : null;
  if (!rarity) return null;
  const factionRoll = rng.random() * 100;
  const faction = countryId === 'magic' ? 'magic'
    : factionRoll < SKIP_CONFIG.cardDraw.faction.country
      ? countryId : 'neutral';
  let pool = skipCardPool(countryId, rarity).filter(c => c.faction === faction);
  if (!pool.length) pool = skipCardPool(countryId, rarity);
  if (!pool.length) return null;
  const index = typeof rng.randbelow === 'function'
    ? rng.randbelow(pool.length)
    : Math.floor(rng.random() * pool.length);
  return pool[index].cardId;
}

// スキップ確定処理。検証に失敗したら無変更で例外を投げる。
// 戻り値は結果画面・GA4表示用の集計（保存対象ではない）。
export function executeSkip(profile, {
  countryId = 'toy', difficulty = 'normal', leaderId,
  runCount, activeRun = null,
} = {}) {
  ensureProfileFields(profile);
  const snapshot = clone(profile);
  try {
    if (!isPlayableCountryDifficulty(countryId, difficulty))
      throw new Error(`skip not playable: ${countryId}/${difficulty}`);
    const stats = countryStats(profile, countryId, difficulty);
    if (!stats || stats.clears < 1)
      throw new Error(`skip locked: ${countryId}/${difficulty} is not cleared`);
    if (activeRun && activeRun.status === 'active')
      throw new Error('skip blocked while a run is active');
    if (!PLAYER_LEADER_IDS.includes(leaderId) ||
        !profile.unlockedLeaders.includes(leaderId))
      throw new Error(`skip leader is not unlocked: ${leaderId}`);
    if (!SKIP_CONFIG.runCountOptions.includes(runCount))
      throw new Error(`invalid skip runCount: ${runCount}`);
    const cfg = skipDifficultyConfig(difficulty);
    const ticketsSpent = cfg.ticketCostPerRun * runCount;
    if (profile.skip.tickets < ticketsSpent)
      throw new Error(
        `not enough memory tickets: need ${ticketsSpent}, have ${profile.skip.tickets}`);

    const executionSeq = profile.skip.executionSeq;
    const rng = new PythonRandom(
      `skip:${executionSeq}:${countryId}:${difficulty}`);
    const base = skipBaseReward(difficulty);
    const fixed = {
      coins: base.coins * runCount,
      fragments: base.fragments * runCount,
      memory: base.memory * runCount,
      exp: base.exp * runCount,
    };
    // 周回ごとに独立抽選する（複数周回でも抽選回数を省略しない）
    const drawnCardIds = [];
    for (let i = 0; i < runCount; i++) {
      const cardId = drawSkipCard(rng, countryId);
      if (cardId) drawnCardIds.push(cardId);
    }

    profile.skip.tickets -= ticketsSpent;
    profile.coins += fixed.coins;
    profile.materials += fixed.fragments;
    profile.memoryFragments += fixed.memory;
    const cardResults = grantCards(profile, drawnCardIds);
    const convertedFragments =
      cardResults.reduce((s, r) => s + r.materials, 0);
    // 会話キューはスキップで進めない（設計§3.7）。EXP付与自体は共通経路。
    const pendingBefore = clone(profile.restRoom?.conversation?.pending || []);
    const expResult = grantLeaderExp(
      profile, null, leaderId, fixed.exp, 'skip');
    if (profile.restRoom?.conversation)
      profile.restRoom.conversation.pending = pendingBefore;

    const skip = profile.skip;
    skip.totalRuns += runCount;
    skip.history[countryId] ||= {};
    skip.history[countryId][difficulty] ||=
      { runs: 0, executions: 0, ticketsSpent: 0 };
    const hist = skip.history[countryId][difficulty];
    hist.runs += runCount;
    hist.executions += 1;
    hist.ticketsSpent += ticketsSpent;
    const cardsN = cardResults.filter(
      r => CARD_META[r.cardId]?.rarity === 'N').length;
    const cardsR = cardResults.length - cardsN;
    skip.rewardStats.coins += fixed.coins;
    skip.rewardStats.fragments += fixed.fragments;
    skip.rewardStats.memory += fixed.memory;
    skip.rewardStats.exp += expResult.amount;
    skip.rewardStats.cardsN += cardsN;
    skip.rewardStats.cardsR += cardsR;
    skip.rewardStats.convertedFragments += convertedFragments;
    skip.executionSeq += 1;

    return {
      countryId, difficulty, leaderId, runCount, ticketsSpent,
      ticketsRemaining: skip.tickets, executionSeq,
      coins: fixed.coins,
      fragments: fixed.fragments + convertedFragments,
      baseFragments: fixed.fragments, convertedFragments,
      memory: fixed.memory,
      exp: expResult.amount, expRequested: fixed.exp,
      leaderLevelBefore: expResult.beforeLevel,
      leaderLevelAfter: expResult.afterLevel,
      leaderLevel: leaderLevelOf(profile, leaderId),
      // 抽選試行回数（周回ごとに1回。外れ含む）。結果画面・検証用で保存対象ではない
      cardDrawAttempts: runCount,
      cards: cardResults, cardsN, cardsR,
    };
  } catch (e) {
    // 適用途中の例外でも無変更に戻す（切符だけ失われる状態を作らない）
    for (const k of Object.keys(profile)) delete profile[k];
    Object.assign(profile, snapshot);
    throw e;
  }
}
