// 『境界列車と幻想の絵本』Phase 09 切符ポスト共通クエスト基盤。
//
// 個別クエストごとに画面・戦闘・保存処理を作り直さないための共通層。
// クエスト・切符・難易度・敵・消費枚数・報酬は
// src/data/quest-masters.js のデータ定義で拡張する。
//
// 保存失敗時動作（docs/SAVE_STATE_MACHINE.md）:
//  - 切符購入: 変更復元型（restore）。決定的処理のため失敗時は
//    変更前へ戻し、再操作できる（購入自体は run.js の
//    purchaseSpecialTicket 共通基盤を使う）。
//  - 戦闘結果確定（勝利時の切符消費＋報酬付与／敗北等の統計）:
//    進行停止型（stop）。抽選結果を含む候補を一度だけ作り、
//    保存成功後のみ次周回・結果確定へ進む。保存失敗時は同一候補を
//    保持して再保存のみ行い、再抽選・二重付与をしない。
//    二重確定は processId（確定済み処理ID）で防ぐ。
import { PythonRandom, hashSeedString } from '../engine/rng.js';
import {
  QUEST_CONFIG, QUEST_TICKETS, QUESTS, questDef, questDifficultyDef,
  questTicketDef, expandQuestEnemyDeck,
} from '../data/quest-masters.js';
import { GIFT_MAP } from '../data/affection-masters.js';
import { ensureAffection, grantGift } from './affection.js';
import { resolveLeader, leaderLevelFromExp } from '../data/growth.js';
import { PLAYER_DECK_SIZE, WORLD_LAWS } from '../data/run-masters.js';

const isPlainObject = v =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const isNonNegInt = v => Number.isSafeInteger(v) && v >= 0;

export function emptyQuestStats() {
  return { attempts: 0, wins: 0, losses: 0, draws: 0, retreats: 0,
           ticketsSpent: 0, giftsGranted: 0 };
}
export function emptyTicketPostProgress() {
  return {
    initialGrantClaimed: {}, // ticketId -> true（初期配布の二重配布防止）
    settledProcessIds: [],   // 確定済み処理ID（直近分のみ保持）
    stats: {},               // questId -> difficultyId -> emptyQuestStats()
    lastSettings: null,      // 前回の出発準備条件（再挑戦・初期表示用）
  };
}

// 切符ポスト進捗とクエスト切符所持枠を初期値で補完する。
// 旧セーブ（ticketPost なし・special.pink なし）でも初期配布を
// 一度だけ受け取り、そのまま遊べる。既存の所持数・統計は消さない。
export function ensureTicketPost(profile, { tickets = QUEST_TICKETS } = {}) {
  if (!isPlainObject(profile.ticketOffice)) profile.ticketOffice = {};
  const office = profile.ticketOffice;
  if (!isPlainObject(office.tickets)) office.tickets = {};
  if (!isPlainObject(office.tickets.special)) office.tickets.special = {};
  for (const t of tickets)
    if (!Number.isInteger(office.tickets.special[t.ticketId]))
      office.tickets.special[t.ticketId] = 0;
  if (!isPlainObject(profile.ticketPost))
    profile.ticketPost = emptyTicketPostProgress();
  const post = profile.ticketPost;
  if (!isPlainObject(post.initialGrantClaimed)) post.initialGrantClaimed = {};
  if (!Array.isArray(post.settledProcessIds)) post.settledProcessIds = [];
  if (!isPlainObject(post.stats)) post.stats = {};
  if (post.lastSettings === undefined) post.lastSettings = null;
  for (const t of tickets) {
    if (post.initialGrantClaimed[t.ticketId]) continue;
    // 初期配布は一度だけ。配布済みフラグと所持数を同じ保存で確定する。
    if (t.initialGrant > 0)
      office.tickets.special[t.ticketId] += t.initialGrant;
    post.initialGrantClaimed[t.ticketId] = true;
  }
  return post;
}

export function questTicketCount(profile, ticketId) {
  ensureTicketPost(profile);
  return profile.ticketOffice.tickets.special[ticketId] || 0;
}

export function questStatsOf(profile, questId, difficultyId) {
  ensureTicketPost(profile);
  const byDiff = profile.ticketPost.stats[questId] ||= {};
  return byDiff[difficultyId] ||= emptyQuestStats();
}

// クエスト挑戦可否（切符不足の明示を含む）。UIと共通処理で共用する。
export function questChallengeStatus(profile, questId, difficultyId,
                                     { quests = QUESTS } = {}) {
  ensureTicketPost(profile);
  const quest = questDef(questId, quests);
  if (!quest?.implemented) throw new Error(`quest not implemented: ${questId}`);
  const difficulty = questDifficultyDef(quest, difficultyId);
  if (!difficulty?.implemented)
    throw new Error(`quest difficulty not implemented: ${questId}/${difficultyId}`);
  const ticket = questTicketDef(quest.ticketId);
  const ticketCount = questTicketCount(profile, quest.ticketId);
  const cost = difficulty.ticketCostPerWin;
  return {
    quest, difficulty, ticket, ticketCount,
    ticketCostPerWin: cost,
    canChallenge: ticketCount >= cost,
    shortage: Math.max(0, cost - ticketCount),
    maxWinsByTickets: Math.floor(ticketCount / cost),
  };
}

// Phase 09.2 切符不足の内訳。最低挑戦可能枚数（1勝分）の不足と、
// 予定周回数分の不足を区別する。購入数の初期値は予定周回分の不足。
export function questTicketShortage(profile, questId, difficultyId,
                                    runCount = 1, opts = {}) {
  const status = questChallengeStatus(profile, questId, difficultyId, opts);
  const runs = QUEST_CONFIG.runCountOptions.includes(runCount)
    ? runCount : 1;
  const plannedCost = runs * status.ticketCostPerWin;
  const plannedShortage = Math.max(0, plannedCost - status.ticketCount);
  return {
    ...status, runCount: runs, plannedCost,
    minimumShortage: status.shortage,
    plannedShortage,
    purchaseInitialCount: Math.max(1, plannedShortage),
  };
}

function drawGiftId(table, rng) {
  let roll = rng.random() * 100;
  for (const entry of table) {
    roll -= entry.weight;
    if (roll < 0) return entry.giftId;
  }
  return table[table.length - 1].giftId;
}

// 戦闘結果の確定（勝利時の切符消費＋報酬付与を一体で行う）。
// processId は呼び出し側が戦闘ごとに一意に採番する。同じ processId の
// 再確定は duplicate として無変更で返す（二重付与・二重消費防止）。
// 抽選は processId から決定的に導出するため、保存失敗で候補を保持して
// 再保存しても結果は変わらない（再抽選なし）。
export function settleQuestBattle(profile, {
  questId, difficultyId, outcome, usedAuto = false, processId,
  settings = null, quests = QUESTS,
} = {}) {
  ensureTicketPost(profile);
  ensureAffection(profile);
  if (!processId || typeof processId !== 'string')
    throw new Error('processId is required');
  const quest = questDef(questId, quests);
  if (!quest?.implemented) throw new Error(`quest not implemented: ${questId}`);
  const difficulty = questDifficultyDef(quest, difficultyId);
  if (!difficulty?.implemented)
    throw new Error(`quest difficulty not implemented: ${questId}/${difficultyId}`);
  if (!['win', 'lose', 'draw', 'retreat'].includes(outcome))
    throw new Error(`unknown quest outcome: ${outcome}`);
  const post = profile.ticketPost;
  if (post.settledProcessIds.includes(processId))
    return { duplicate: true, processId, questId, difficultyId,
             outcome: null, ticketsSpent: 0, gifts: [], giftTotal: 0,
             ticketCountAfter: questTicketCount(profile, quest.ticketId) };

  const cost = difficulty.ticketCostPerWin;
  const ticketCountBefore = questTicketCount(profile, quest.ticketId);
  if (outcome === 'win' && ticketCountBefore < cost)
    throw new Error(`quest ticket not enough: need ${cost}, have ${ticketCountBefore}`);

  // ここから先は失敗しない確定処理（検証はすべて完了済み）。
  const gifts = [];
  let ticketsSpent = 0;
  if (outcome === 'win') {
    profile.ticketOffice.tickets.special[quest.ticketId] -= cost;
    ticketsSpent = cost;
    const reward = difficulty.reward;
    if (reward?.type === 'gift') {
      // 既存制限と整合: その戦闘で一度でもオートを使ったらNのみ。
      const table = usedAuto ? reward.tables.auto : reward.tables.manual;
      const rng = new PythonRandom(`quest-reward:${processId}`);
      const counts = {};
      for (let i = 0; i < reward.count; i++) {
        const giftId = drawGiftId(table, rng);
        counts[giftId] = (counts[giftId] || 0) + 1;
      }
      for (const [giftId, count] of Object.entries(counts)) {
        const granted = grantGift(profile, giftId, count, 'quest');
        gifts.push({ giftId, count, ownedAfter: granted.ownedAfter,
                     rarity: GIFT_MAP[giftId]?.rarity ?? null });
      }
    }
  }
  const stats = questStatsOf(profile, questId, difficultyId);
  stats.attempts += 1;
  if (outcome === 'win') stats.wins += 1;
  else if (outcome === 'lose') stats.losses += 1;
  else if (outcome === 'draw') stats.draws += 1;
  else stats.retreats += 1;
  stats.ticketsSpent += ticketsSpent;
  const giftTotal = gifts.reduce((s, g) => s + g.count, 0);
  stats.giftsGranted += giftTotal;
  post.settledProcessIds.push(processId);
  while (post.settledProcessIds.length > QUEST_CONFIG.settledProcessIdLimit)
    post.settledProcessIds.shift();
  if (settings) recordQuestSettings(profile, settings);
  return {
    duplicate: false, processId, questId, difficultyId, outcome,
    usedAuto: !!usedAuto, ticketId: quest.ticketId, ticketsSpent,
    ticketCountAfter: questTicketCount(profile, quest.ticketId),
    gifts, giftTotal,
  };
}

// 前回の出発準備条件を記録する（再挑戦時の条件引継ぎ・初期表示用）。
export function recordQuestSettings(profile, settings) {
  ensureTicketPost(profile);
  if (!isPlainObject(settings)) return null;
  const quest = questDef(settings.questId);
  if (!quest) return null;
  const difficulty = questDifficultyDef(quest, settings.difficultyId);
  profile.ticketPost.lastSettings = {
    questId: quest.questId,
    difficultyId: difficulty?.difficultyId ?? quest.difficulties[0].difficultyId,
    leaderId: typeof settings.leaderId === 'string' ? settings.leaderId : null,
    deckId: typeof settings.deckId === 'string' ? settings.deckId : null,
    controlMode: settings.controlMode === 'auto' ? 'auto' : 'manual',
    runCount: QUEST_CONFIG.runCountOptions.includes(settings.runCount)
      ? settings.runCount : 1,
  };
  return profile.ticketPost.lastSettings;
}

// クエスト戦闘configを既存戦闘エンジン用に組み立てる共通処理。
// 冒険ランとは分離し、リーダー・デッキ・法則は出発準備の選択を使う。
// 敵専用能力「人形合成」は付けない（fusionSide:null）。
export function buildQuestBattleConfig(profile, {
  questId, difficultyId, leaderId, deckCards, lawId = null, seed,
  quests = QUESTS,
} = {}) {
  const quest = questDef(questId, quests);
  if (!quest?.implemented) throw new Error(`quest not implemented: ${questId}`);
  const difficulty = questDifficultyDef(quest, difficultyId);
  if (!difficulty?.implemented)
    throw new Error(`quest difficulty not implemented: ${questId}/${difficultyId}`);
  if (!Array.isArray(deckCards) || deckCards.length !== PLAYER_DECK_SIZE)
    throw new Error(`quest deck must be ${PLAYER_DECK_SIZE} cards`);
  const enemy = difficulty.enemy;
  const { deck: enemyDeck, deckLevels: enemyLevels } =
    expandQuestEnemyDeck(enemy);
  const leaderLevel = leaderLevelFromExp(
    profile.leaderProgress?.[leaderId]?.exp ?? 0);
  const playerLeader = resolveLeader(leaderId, leaderLevel);
  const enemyLeader = {
    leaderId: enemy.enemyId, name: enemy.name, maxHp: enemy.maxHp,
    passive: null, active: null, enemyKind: 'quest',
  };
  const cardLevels = { ...(profile.cardLevels || {}) };
  return {
    seed: seed ?? hashSeedString(`quest:${questId}:${difficultyId}:${Date.now()}`),
    decks: [[...deckCards], enemyDeck],
    deckSizes: [deckCards.length, enemyDeck.length],
    leaders: [playerLeader, enemyLeader],
    maxHp: [playerLeader.maxHp, enemy.maxHp],
    startHp: [playerLeader.maxHp, enemy.maxHp],
    firstPlayer: 0,
    boss: null,
    fusionSide: null,
    cardLevels: [cardLevels, {}],
    deckLevels: [
      deckCards.map(id => cardLevels[id] ?? 1),
      enemyLevels,
    ],
    leaderLevel,
    country: 'quest',
    difficulty: difficultyId,
    law: lawId,
    lawDef: lawId ? structuredClone(WORLD_LAWS[lawId]) : null,
    enemyId: enemy.enemyId,
    aiStyle: enemy.aiStyle,
    questId,
    runEffects: { blessings: [], curses: [], tempBuffs: {} },
  };
}

// 保存データ検証（改変・破損セーブの拒否）。run.js の
// validateProfileData から呼ばれる。ensure 済みであることが前提。
export function validateTicketPostData(profile, fail) {
  const post = profile.ticketPost;
  if (!isPlainObject(post)) fail('ticketPost is required');
  if (!isPlainObject(post.initialGrantClaimed))
    fail('ticketPost.initialGrantClaimed invalid');
  for (const [ticketId, claimed] of Object.entries(post.initialGrantClaimed)) {
    if (!questTicketDef(ticketId))
      fail(`ticketPost.initialGrantClaimed unknown ticket: ${ticketId}`);
    if (claimed !== true)
      fail(`ticketPost.initialGrantClaimed must be true: ${ticketId}`);
  }
  for (const t of QUEST_TICKETS)
    if (post.initialGrantClaimed[t.ticketId] !== true)
      fail(`ticketPost.initialGrantClaimed missing: ${t.ticketId}`);
  if (!Array.isArray(post.settledProcessIds) ||
      post.settledProcessIds.length > QUEST_CONFIG.settledProcessIdLimit ||
      new Set(post.settledProcessIds).size !== post.settledProcessIds.length ||
      post.settledProcessIds.some(id => typeof id !== 'string' || !id))
    fail('ticketPost.settledProcessIds invalid');
  if (!isPlainObject(post.stats)) fail('ticketPost.stats invalid');
  for (const [questId, byDiff] of Object.entries(post.stats)) {
    const quest = questDef(questId);
    if (!quest) fail(`ticketPost.stats unknown quest: ${questId}`);
    if (!isPlainObject(byDiff)) fail(`ticketPost.stats invalid: ${questId}`);
    for (const [difficultyId, stats] of Object.entries(byDiff)) {
      const difficulty = questDifficultyDef(quest, difficultyId);
      if (!difficulty)
        fail(`ticketPost.stats unknown difficulty: ${questId}/${difficultyId}`);
      if (!isPlainObject(stats)) fail('ticketPost.stats entry invalid');
      for (const key of ['attempts', 'wins', 'losses', 'draws', 'retreats',
                         'ticketsSpent', 'giftsGranted'])
        if (!isNonNegInt(stats[key]))
          fail(`ticketPost.stats.${key} invalid: ${questId}/${difficultyId}`);
      if (stats.attempts !==
          stats.wins + stats.losses + stats.draws + stats.retreats)
        fail(`ticketPost.stats attempts mismatch: ${questId}/${difficultyId}`);
      if (stats.ticketsSpent !== stats.wins * difficulty.ticketCostPerWin)
        fail(`ticketPost.stats ticketsSpent mismatch: ${questId}/${difficultyId}`);
      const giftPerWin = difficulty.reward?.type === 'gift'
        ? difficulty.reward.count : 0;
      if (stats.giftsGranted !== stats.wins * giftPerWin)
        fail(`ticketPost.stats giftsGranted mismatch: ${questId}/${difficultyId}`);
    }
  }
  if (post.lastSettings !== null) {
    const s = post.lastSettings;
    if (!isPlainObject(s) || !questDef(s.questId) ||
        !questDifficultyDef(questDef(s.questId), s.difficultyId) ||
        !['manual', 'auto'].includes(s.controlMode) ||
        !QUEST_CONFIG.runCountOptions.includes(s.runCount) ||
        (s.leaderId !== null && typeof s.leaderId !== 'string') ||
        (s.deckId !== null && typeof s.deckId !== 'string'))
      fail('ticketPost.lastSettings invalid');
  }
}
