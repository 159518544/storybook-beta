// 『境界列車と幻想の絵本』Phase 02 ラン層
// マップ生成・報酬・イベント・休憩・帰還・保存を担う。戦闘エンジンには依存せず、
// buildBattleConfig でエンジン用configを組み立てるだけに留める。
// 乱数は用途別にシードから決定的に導出する（報酬/宝箱/イベントはノード単位で固定され、
// 再読み込みでリロールされない。確定済みノードは settled で二重獲得を防ぐ）。
import { PythonRandom, hashSeedString } from '../engine/rng.js';
import {
  ENEMY_MAP, getEnemy, NORMAL_ENEMY_IDS, ELITE_ENEMY_IDS,
  MIDBOSS_ENEMY_ID, FINALBOSS_ENEMY_ID, BOSS_PUBLIC_INFO,
  TOY_HARD_BOSS, TOY_HARD_BOSS_PUBLIC_INFO,
} from '../data/enemies.js';
import {
  CONSTELLATION_DEFS, constellationDef, MAP_GENERATION_CONFIG,
  RANDOM_NODE_TYPES, CONSTELLATION_REWARDS,
} from '../data/constellation.js';
export { CONSTELLATION_DEFS, MAP_GENERATION_CONFIG, CONSTELLATION_REWARDS };
import {
  MAGIC_ROUTE_LAYERS, MAGIC_ROUTE_FIRST_LAYER_ENEMIES,
  MAGIC_ROUTE_SECOND_LAYER_ENEMIES, MAGIC_ROUTE_ELITE_ENEMIES,
  MAGIC_ROUTE_MIDBOSS_ID, MAGIC_ROUTE_FINALBOSS_ID,
} from '../data/magic-route.js';
import {
  MOONSHADOW_ROUTE_LAYERS, MOONSHADOW_ROUTE_FIRST_LAYER_ENEMIES,
  MOONSHADOW_ROUTE_SECOND_LAYER_ENEMIES, MOONSHADOW_ROUTE_ELITE_ENEMIES,
  MOONSHADOW_ROUTE_MIDBOSS_ID, MOONSHADOW_ROUTE_FINALBOSS_ID,
} from '../data/moonshadow-route.js';
import {
  CARD_POOL, CARD_META, LIMITED_CARD_ID, TOKEN_IDS,
  MAGIC_REWARD_POOL, MAGIC_BOSS_REWARD_CARD, MAGIC_MIDBOSS_REWARD_CARD_ID,
  MOONSHADOW_REWARD_POOL,
  INITIAL_UNLOCKED_CARDS, INITIAL_DECK, BETA02_MIGRATION_GRANT,
  PLAYER_DECK_SIZE, ENEMY_DECK_SIZE, LEGACY_PLAYER_DECK_SIZE, DUPLICATE_MATERIALS,
  REWARD_TABLE, CHEST_TABLE, PLAYER_LEADERS, WORLD_LAWS,
  FINALBOSS_LAW_ID, FINALBOSS_LEADER_ID, MAGIC_LAW_ID,
  BLESSINGS, CURSES, TEMP_BUFFS, BLESSING_MAP, CURSE_MAP, TEMP_BUFF_MAP,
  ALTERNATIVE_COINS, EVENT_MAP, EVENT_IDS,
} from '../data/run-masters.js';
import {
  LIBRARY_BOOKS, COUNTRY_COLLECTION_REWARDS, TOTAL_COLLECTION_REWARDS,
  collectionStatusFor, totalCollectionStatus,
} from '../data/library.js';
import {
  CONVERSATION_MAP, CONVERSATION_TRIGGERS, LEVEL_MILESTONES,
} from '../data/rest-room.js';
import {
  TICKET_OFFICE_CONFIG, ROUTES, SPECIAL_TICKETS, SPECIAL_TICKET_IDS,
  specialTicketDef, SUMMON_BANNERS, SUMMON_BANNER_IDS, summonBannerDef,
  SHOP_PERMANENT_PRODUCTS, SHOP_ROTATING_TEMPLATES, SHOP_ROTATING_SLOTS,
  SHOP_LIMITED_PRODUCTS, MEMORIAL_TICKETS, MEMORIAL_TICKET_IDS,
  cardObtainRouteKind, CARD_OBTAIN_ROUTES,
} from '../data/ticket-office.js';
export {
  TICKET_OFFICE_CONFIG, ROUTES, SPECIAL_TICKETS, SUMMON_BANNERS,
  SHOP_PERMANENT_PRODUCTS, SHOP_LIMITED_PRODUCTS, MEMORIAL_TICKETS,
  CARD_OBTAIN_ROUTES,
};
export { LIBRARY_BOOKS, COUNTRY_COLLECTION_REWARDS, TOTAL_COLLECTION_REWARDS };
import { SKIP_CONFIG } from '../data/skip-masters.js';
import { AFFECTION_CONFIG, FIRST_CLEAR_GIFT, GIFT_MAP, GIFT_DROP_TABLE } from '../data/affection-masters.js';
import { ensureAffection, addAffection, rollGiftDrop, rollGiftDrops,
  grantGift, grantGiftCommon,
  validateAffectionData, isAffectionTarget, affectionStatus, sendGift,
  buyGift, bondRewardStatus, claimBondReward, completeAffectionEvent,
  giftPointsFor, characterDisplayName, affectionRank,
  syncBondRewardOutfits, validateStoryProgress } from './affection.js';
import { STORY_CGS } from '../data/story-masters.js';
export { ensureAffection, addAffection, affectionStatus, sendGift,
  grantGift, grantGiftCommon, rollGiftDrops, buyGift, bondRewardStatus, claimBondReward,
  completeAffectionEvent, giftPointsFor, characterDisplayName,
  syncBondRewardOutfits };
import { AUTO_CONFIG, normalizeAutoSettings } from '../data/auto-masters.js';
// Phase 39 難易度出現・解放・選択状態（国ごと）
import {
  DIFFICULTY_IDS, emptyDifficultyProgress, ensureDifficultyProgress,
  difficultyStatus, visibleDifficultyIds, initialTicketWindow,
  selectDifficulty, moveTicketWindow, recordDifficultyFirstClear,
  consumePendingDifficultyFx, pendingDifficultyFx,
  difficultyDescription, hardStarCompletionText,
  tutorialTicketDifficulties, tutorialTicketState,
} from './difficulty.js';
export {
  DIFFICULTY_IDS, emptyDifficultyProgress, ensureDifficultyProgress,
  difficultyStatus, visibleDifficultyIds, initialTicketWindow,
  selectDifficulty, moveTicketWindow, recordDifficultyFirstClear,
  consumePendingDifficultyFx, pendingDifficultyFx,
  difficultyDescription, hardStarCompletionText,
  tutorialTicketDifficulties, tutorialTicketState,
};
// Phase 09.1 基本チュートリアル状態（旧セーブは ensureTutorial で補完）
import { ensureTutorial, emptyTutorial, validateTutorialData }
  from './tutorial.js';
// Phase 09 切符ポスト共通クエスト基盤（データ定義は quest-masters.js）
import {
  ensureTicketPost, emptyTicketPostProgress, questTicketCount,
  questChallengeStatus, questTicketShortage, settleQuestBattle,
  recordQuestSettings,
  buildQuestBattleConfig, validateTicketPostData,
} from './quest.js';
import { QUEST_TICKETS, QUESTS, questTicketDef } from '../data/quest-masters.js';
export {
  ensureTicketPost, questTicketCount, questChallengeStatus,
  questTicketShortage,
  settleQuestBattle, recordQuestSettings, buildQuestBattleConfig,
  QUEST_TICKETS, QUESTS,
};
import {
  resolveCard, resolveLeader, cardUpgradeCost, CARD_MAX_LEVEL,
  leaderLevelFromExp, leaderExpProgress, LEADER_MAX_EXP, MEMORY_FRAGMENT_EXP,
  BATTLE_RESOURCE_REWARDS, CHEST_RESOURCE_REWARD, CLEAR_BONUS, FIRST_CLEAR_EXP_BONUS,
  HARD_REWARD_MULTIPLIER,
  EVENT_RESOURCE_REWARDS, CONDITION_REWARDS, COUNTRIES, DIFFICULTIES, OUTFITS,
  isPlayableCountryDifficulty, PLAYER_LEADER_IDS,
} from '../data/growth.js';
export { resolveCard, resolveLeader };

export const PROFILE_VERSION = 'phase061-profile-1.0';
export const PHASE06_PROFILE_VERSION = 'phase06-profile-1.0';
export const BETA02_PROFILE_VERSION = 'beta02-profile-1.0';
export const BETA01_PROFILE_VERSION = 'phase033i-profile-1.0';
export const PHASE033E_PROFILE_VERSION = 'phase033e-profile-1.0';
export const RUN_VERSION = 'phase061-run-1.0';
export const PHASE06_RUN_VERSION = 'phase032-run-1.0';
export const PREV_PROFILE_VERSION = 'phase033d-profile-1.0';
export const PHASE033C_PROFILE_VERSION = 'phase033c-profile-1.0';
export const PHASE033B_PROFILE_VERSION = 'phase033b-profile-1.0';
export const PHASE032_PROFILE_VERSION = 'phase032-profile-1.0';
export const PHASE03_PROFILE_VERSION = 'phase03-profile-1.0';
export const PREV_RUN_VERSION = 'phase03-run-1.0';
export const LEGACY_PROFILE_VERSION = 'phase02-profile-1.0';
export const LEGACY_RUN_VERSION = 'phase02-run-1.0';

const clone = (v) => structuredClone(v);
const isNonNegInt = (v) => Number.isSafeInteger(v) && v >= 0;
// マスターの継承プロパティ（constructor等）は実在するIDではない（Phase 03.1検収P1）。
const hasId = (master, id) => typeof id === 'string' && Object.hasOwn(master, id);

// ---- Phase 03.3I: カード所持枚数（全レア度共通で上限3枚） ----
// unlockedCards は「1枚以上所持する種類」の互換リストとして維持し、
// ownedCardCounts が実際の所持枚数を持つ。両者は常に一致させる。
export const CARD_OWNED_MAX = 3;
export function ownedCountOf(profile, cardId) {
  const n = profile?.ownedCardCounts?.[cardId];
  if (Number.isInteger(n)) return n;
  return profile?.unlockedCards?.includes(cardId) ? 1 : 0;
}
// 旧解放フラグ方式からの移行・補完。根拠: 解放済み=最低1枚、
// 初期/保存/進行中デッキに編成されている枚数までは所持していたとみなす。
// 過去の獲得履歴は生成しない。既に ownedCardCounts がある場合は
// 解放リストとの不足分のみ1枚で補い、デッキ編成枚数まで引き上げる
// （ライブ状態の同期用。保存データの厳格検証は validateProfileData 側）。
export function ensureOwnedCardCounts(profile, extraDecks = []) {
  if (!profile || typeof profile !== 'object') return profile;
  if (!Array.isArray(profile.unlockedCards)) profile.unlockedCards = [];
  const decks = [INITIAL_DECK, profile.deck, ...(profile.deckRoom?.decks || []).map(d => d.cards),
                 ...extraDecks];
  const derived = !isPlainObjectLoose(profile.ownedCardCounts);
  if (derived) {
    profile.ownedCardCounts = {};
    for (const id of profile.unlockedCards)
      if (hasId(CARD_META, id) && !TOKEN_IDS.includes(id))
        profile.ownedCardCounts[id] = 1;
  }
  const owned = profile.ownedCardCounts;
  // 不正な所持データ（未知ID・トークン・上限超過等）は同期で隠さず、
  // validateProfileData の厳格検証で拒否できるようそのまま残す。
  for (const id of profile.unlockedCards)
    if (hasId(CARD_META, id) && !TOKEN_IDS.includes(id) && !owned[id])
      owned[id] = 1;
  for (const deck of derived || extraDecks.length ? decks : []) {
    if (!deck) continue;
    const counts = Array.isArray(deck)
      ? deck.reduce((m, id) => (m[id] = (m[id] || 0) + 1, m), {})
      : deck;
    for (const [id, n] of Object.entries(counts)) {
      if (!hasId(CARD_META, id) || TOKEN_IDS.includes(id)) continue;
      if (!profile.unlockedCards.includes(id)) continue;
      if (Number.isInteger(n) && n > (owned[id] || 0))
        owned[id] = Math.min(CARD_OWNED_MAX, n);
    }
  }
  const kept = profile.unlockedCards.filter(id =>
    owned[id] >= 1 || !hasId(CARD_META, id) || TOKEN_IDS.includes(id));
  for (const id of Object.keys(CARD_META))
    if (owned[id] >= 1 && !kept.includes(id)) kept.push(id);
  profile.unlockedCards = kept;
  return profile;
}
const isPlainObjectLoose = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// rng引数は PythonRandom / シード値（数値・文字列）/ {random()} のいずれも受ける。
function normalizeRng(rng) {
  if (rng == null) return { random: Math.random };
  if (typeof rng === 'number' || typeof rng === 'string') return new PythonRandom(rng);
  if (typeof rng.random === 'function') return rng;
  throw new Error('rng must be a PythonRandom, a seed, or an object with random()');
}

function weightedPick(rng, weights) {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  if (total <= 0) throw new Error('weightedPick: no positive weight');
  let roll = rng.random() * total;
  for (const [key, w] of entries) {
    roll -= w;
    if (roll < 0) return key;
  }
  return entries[entries.length - 1][0];
}

function shuffled(rng, array) {
  const a = [...array];
  if (typeof rng.shuffle === 'function') return rng.shuffle(a);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const deriveRng = (run, purpose, nodeId) =>
  new PythonRandom(`${run.seed}:${purpose}:${nodeId}`);

// ---------------------------------------------------------------- プロフィール
// 星座恒久収集（国ID・難易度・星位置IDで管理。進行中ランの状態とは分離）
export const emptyConstellationProgress = () => ({
  stars: {}, // positionId -> true（攻略記録。マス内容が変わっても同一位置は同一対象）
  counts: {}, // positionId -> 攻略回数（Phase 03.3B 星の足跡。旧記録は回数不明）
  milestones: { half: false, full: false },
  rewardsClaimed: {}, // 段階報酬ID -> true（二重取得防止。報酬内容は未確定）
});
// 時空の記憶書庫（Phase 03.3B）の恒久収集管理。
// 達成フラグ・受領フラグ・解放済み外見を保持し、将来カードが追加されても
// 獲得済みの限定表紙・称号を取り消さない（達成時の対象数も記録する）。
export const emptyLibraryProgress = () => ({
  encounteredEnemies: [], // 遭遇済み敵ID（人物図鑑の公開条件）
  experiencedEvents: [],  // 経験済みイベントID（物語記録）
  countries: Object.fromEntries(LIBRARY_BOOKS.filter(b => b.faction).map(b => [
    b.bookId, { achieved: {}, claimed: {}, achievedAt: {} }])),
  total: { achieved: {}, claimed: {}, achievedAt: {} },
  unlockedCosmetics: [], // 'toy:complete-cover' 等（制作済み外見のみ）
  pendingCompleteFx: [], // 完全収集演出の未再生キュー（bookId）
});
// 旅人の休憩室（Phase 03.3D）の恒久状態。会話の閲覧記録と、
// 状況別会話の未再生キュー（pending）を保持する。好感度・報酬はない。
export const emptyRestRoomProgress = () => ({
  conversation: {
    seen: [],       // 閲覧済み台詞ID
    lastLineId: null, // 直前の台詞（連続回避用）
    pending: [],    // [{trigger, leaderId}] 状況別会話キュー
  },
});
export function ensureRestRoom(profile) {
  if (!profile.restRoom || typeof profile.restRoom !== 'object')
    profile.restRoom = emptyRestRoomProgress();
  const conv = profile.restRoom.conversation;
  if (!conv || typeof conv !== 'object')
    profile.restRoom.conversation = emptyRestRoomProgress().conversation;
  else {
    if (!Array.isArray(conv.seen)) conv.seen = [];
    if (!Array.isArray(conv.pending)) conv.pending = [];
    if (conv.lastLineId === undefined) conv.lastLineId = null;
  }
  // 仮衣装（メイド衣装）は確認用に選択可能。旧セーブにも解放を補う。
  if (Array.isArray(profile.unlockedOutfits))
    for (const outfit of OUTFITS)
      if (outfit.unlockedByDefault &&
          !profile.unlockedOutfits.includes(outfit.outfitId))
        profile.unlockedOutfits.push(outfit.outfitId);
  return profile.restRoom;
}
// 状況別会話をキューへ積む（同一トリガー・同一リーダーの重複は積まない）
export function queueConversation(profile, trigger, leaderId) {
  if (!CONVERSATION_TRIGGERS.includes(trigger) || trigger === 'normal')
    return false;
  if (!PLAYER_LEADER_IDS.includes(leaderId)) return false;
  ensureRestRoom(profile);
  const pending = profile.restRoom.conversation.pending;
  if (pending.some(p => p.trigger === trigger && p.leaderId === leaderId))
    return false;
  pending.push({ trigger, leaderId });
  return true;
}
// 会話表示の記録。pending の該当トリガーを消費し、閲覧済みにする。
export function recordConversationSeen(profile, lineId) {
  const lineDef = CONVERSATION_MAP[lineId];
  if (!lineDef) throw new Error(`unknown conversation line: ${lineId}`);
  ensureRestRoom(profile);
  const conv = profile.restRoom.conversation;
  if (!conv.seen.includes(lineId)) conv.seen.push(lineId);
  conv.lastLineId = lineId;
  conv.pending = conv.pending.filter(p =>
    !(p.trigger === lineDef.trigger && p.leaderId === lineDef.leaderId));
  return { lineId, trigger: lineDef.trigger, leaderId: lineDef.leaderId };
}
const emptyCountryConstellation = () => ({
  normal: emptyConstellationProgress(),
  hard: emptyConstellationProgress(),
});
const emptyDiffStats = () =>
  ({ clears: 0, firstClear: false, eliteWins: 0, midbossWins: 0, battlesWon: 0 });
const emptyCountryStats = () => ({
  normal: emptyDiffStats(), hard: emptyDiffStats(),
  // Phase 39 Expert/Lunatic統計枠（未実装の間は0固定・検証で拒否）
  expert: emptyDiffStats(), lunatic: emptyDiffStats(),
});

// ---- Phase 03.3E 切符売り場・交換所・召喚 ----
// 価格・確率・天井は src/data/ticket-office.js の仮値（正式値ではない）。
// 購入・消費・召喚・ポイント・重複変換は、事前検証を全て通してから
// 一括で確定する（一貫した取引。途中で失敗して一部だけ進むことはない）。
export const emptyTicketOfficeProgress = () => ({
  routes: { unlocked: ['toy'], purchased: [] }, // おもちゃの国は無料解放
  tickets: {
    summon: 0,
    special: Object.fromEntries(SPECIAL_TICKET_IDS.map(id => [id, 0])),
    consumedDepartures: [], // 特別切符を消費した出発ID（二重消費防止）
  },
  exchangePoints: Object.fromEntries(SUMMON_BANNER_IDS.map(id => [id, 0])),
  // Phase 15 天井ポイント（ガチャごと・上限1000。既存交換ポイントとは別管理）
  ceilingPoints: Object.fromEntries(SUMMON_BANNER_IDS.map(id => [id, 0])),
  shop: {
    refreshCount: 0,        // 冒険帰還のたびに+1（開き直しでは増えない）
    rotating: [],           // [{slot, productId, templateId, cardId, purchased}]
    limitedPurchased: [],   // 購入済み限定商品ID（1回限り）
  },
  summon: {
    banners: Object.fromEntries(SUMMON_BANNER_IDS.map(id => [id, {
      totalCount: 0, pityCounter: 0, history: [],
    }])),
    pending: null, // 演出未確認の召喚結果（確定済み。再読み込みで再抽選しない）
  },
  memorial: { obtained: [] },
  limitedCardsObtained: [], // 交換所/召喚限定カード（現状未制作のため空）
});

// 更新商品は refreshCount から決定的に生成する（プロフィール状態に依存
// しないため、セーブ検証で再生成と照合でき、開き直しリロールも起きない）。
export function generateRotatingProducts(refreshCount) {
  const rng = new PythonRandom(`ticket-shop-rotating:${refreshCount}`);
  const templates = shuffled(rng, SHOP_ROTATING_TEMPLATES)
    .slice(0, SHOP_ROTATING_SLOTS);
  return templates.map((tpl, slot) => {
    let cardId = null;
    if (tpl.grantCardFromPool === 'neutral-rare') {
      const pool = CARD_POOL.filter(c =>
        c.faction === 'neutral' && ['R', 'SR'].includes(c.rarity));
      cardId = pool[Math.floor(rng.random() * pool.length)].cardId;
    }
    return {
      slot, templateId: tpl.templateId,
      productId: `rot-${refreshCount}-${slot}-${tpl.templateId}`,
      cardId, purchased: false,
    };
  });
}
function resolveRotatingProduct(entry) {
  const tpl = SHOP_ROTATING_TEMPLATES.find(t => t.templateId === entry.templateId);
  if (!tpl) return null;
  const priceGold = tpl.priceGoldByRarity
    ? tpl.priceGoldByRarity[CARD_META[entry.cardId]?.rarity] : tpl.priceGold;
  return { ...tpl, productId: entry.productId, slot: entry.slot,
           cardId: entry.cardId, purchased: entry.purchased, priceGold,
           grant: entry.cardId ? { cardId: entry.cardId } : tpl.grant,
           kind: 'rotating' };
}

export function ensureTicketOffice(profile) {
  if (!profile.ticketOffice || typeof profile.ticketOffice !== 'object')
    profile.ticketOffice = emptyTicketOfficeProgress();
  const t = profile.ticketOffice;
  const empty = emptyTicketOfficeProgress();
  if (!t.routes || typeof t.routes !== 'object') t.routes = empty.routes;
  if (!Array.isArray(t.routes.unlocked)) t.routes.unlocked = ['toy'];
  if (!t.routes.unlocked.includes('toy')) t.routes.unlocked.push('toy');
  // Phase 26: 魔法の国はおもちゃNormalクリアで解放（既存クリア者は即解放）。
  // 解放状態はクリア記録から導出し、ここでは路線リストへ冪等に同期する。
  if ((profile.countryProgress?.toy?.normal?.clears || 0) >= 1 &&
      !t.routes.unlocked.includes('magic'))
    t.routes.unlocked.push('magic');
  // Phase 48: 月影の国は暫定で魔法Normalクリアで解放（既存クリア者は即解放）
  if ((profile.countryProgress?.magic?.normal?.clears || 0) >= 1 &&
      !t.routes.unlocked.includes('moonshadow'))
    t.routes.unlocked.push('moonshadow');
  if (!Array.isArray(t.routes.purchased)) t.routes.purchased = [];
  if (!t.tickets || typeof t.tickets !== 'object') t.tickets = empty.tickets;
  if (!Number.isInteger(t.tickets.summon)) t.tickets.summon = 0;
  if (!t.tickets.special || typeof t.tickets.special !== 'object')
    t.tickets.special = {};
  for (const id of SPECIAL_TICKET_IDS)
    if (!Number.isInteger(t.tickets.special[id])) t.tickets.special[id] = 0;
  if (!Array.isArray(t.tickets.consumedDepartures))
    t.tickets.consumedDepartures = [];
  if (!t.exchangePoints || typeof t.exchangePoints !== 'object')
    t.exchangePoints = {};
  for (const id of SUMMON_BANNER_IDS)
    if (!Number.isInteger(t.exchangePoints[id])) t.exchangePoints[id] = 0;
  // Phase 15: 旧セーブは天井ポイント0で補完（累計回数からの遡及付与なし）
  if (!t.ceilingPoints || typeof t.ceilingPoints !== 'object')
    t.ceilingPoints = {};
  for (const id of SUMMON_BANNER_IDS)
    if (!Number.isInteger(t.ceilingPoints[id])) t.ceilingPoints[id] = 0;
  if (!t.shop || typeof t.shop !== 'object') t.shop = empty.shop;
  if (!Number.isInteger(t.shop.refreshCount)) t.shop.refreshCount = 0;
  if (!Array.isArray(t.shop.rotating) || !t.shop.rotating.length)
    t.shop.rotating = generateRotatingProducts(t.shop.refreshCount);
  if (!Array.isArray(t.shop.limitedPurchased)) t.shop.limitedPurchased = [];
  if (!t.summon || typeof t.summon !== 'object') t.summon = empty.summon;
  if (!t.summon.banners || typeof t.summon.banners !== 'object')
    t.summon.banners = {};
  for (const id of SUMMON_BANNER_IDS)
    if (!t.summon.banners[id])
      t.summon.banners[id] = { totalCount: 0, pityCounter: 0, history: [] };
  if (t.summon.pending === undefined) t.summon.pending = null;
  if (!t.memorial || typeof t.memorial !== 'object') t.memorial = { obtained: [] };
  if (!Array.isArray(t.memorial.obtained)) t.memorial.obtained = [];
  if (!Array.isArray(t.limitedCardsObtained)) t.limitedCardsObtained = [];
  syncMemorialTickets(profile);
  return t;
}

// 条件判定（路線・限定商品・記念切符で共通）。履歴は既存記録のみ参照する。
export function ticketConditionSatisfied(profile, condition) {
  if (!condition) return true;
  const stats = profile.countryProgress?.[condition.country]?.[condition.difficulty];
  switch (condition.type) {
    case 'countryFirstClear': return !!stats?.firstClear;
    case 'eliteWins': {
      const total = Object.values(profile.countryProgress || {})
        .reduce((sum, c) => sum + (c.normal?.eliteWins || 0) +
          (c.hard?.eliteWins || 0), 0);
      return total >= condition.count;
    }
    case 'collectionRate': {
      const total = Object.keys(CARD_META).length;
      return total > 0 &&
        (profile.unlockedCards?.length || 0) / total >= condition.rate;
    }
    case 'constellationRate': {
      const def = constellationDef(condition.country);
      const prog = profile.constellation?.[condition.country]?.[condition.difficulty];
      if (!def || !prog) return false;
      const count = def.collectiblePositionIds
        .filter(id => prog.stars?.[id]).length;
      return count / def.collectiblePositionIds.length >= condition.rate;
    }
    case 'specialAdventure': return false; // 特殊冒険は未実装
    default: return false;
  }
}

// 記念切符は条件達成で自動取得（消費されない）。取得済みは取り消さない。
export function syncMemorialTickets(profile) {
  const t = profile.ticketOffice;
  if (!t?.memorial) return [];
  const newly = [];
  for (const def of MEMORIAL_TICKETS) {
    if (t.memorial.obtained.includes(def.memorialId)) continue;
    if (ticketConditionSatisfied(profile, def.condition)) {
      t.memorial.obtained.push(def.memorialId);
      newly.push(def.memorialId);
    }
  }
  return newly;
}
export function memorialTicketStatus(profile) {
  ensureTicketOffice(profile);
  return MEMORIAL_TICKETS.map(def => ({
    ...def,
    obtained: profile.ticketOffice.memorial.obtained.includes(def.memorialId),
    conditionSatisfied: ticketConditionSatisfied(profile, def.condition),
  }));
}

// ---------------------------------------------------------------- 国解放
// Phase 26: 魔法の国の解放条件はおもちゃの国Normalクリア。
// 解放状態は保存フラグではなく countryProgress から導出する
// （既存クリア者は移行なしで即解放。履歴の捏造はしない）。
export function countryUnlockStatus(profile, countryId) {
  const country = COUNTRIES.find(c => c.countryId === countryId) || null;
  if (!country) return { countryId, implemented: false, unlocked: false,
    reason: 'unknown-country', unlockText: '' };
  const req = country.unlockRequires || null;
  const clears = req
    ? (profile?.countryProgress?.[req.countryId]?.[req.difficulty]?.clears || 0)
    : 0;
  const unlocked = !!country.playable && (!req || clears >= (req.clears || 1));
  return { countryId, implemented: !!country.playable, unlocked,
    unlockRequires: req, clears,
    unlockText: country.unlockText || '',
    reason: !country.playable ? 'country-not-implemented'
      : unlocked ? null : 'clear-required' };
}
export const isCountryUnlocked = (profile, countryId) =>
  countryUnlockStatus(profile, countryId).unlocked;

// ---------------------------------------------------------------- 路線解放
export function routeStatus(profile, routes = ROUTES) {
  ensureTicketOffice(profile);
  return routes.map(route => ({
    ...route,
    unlocked: profile.ticketOffice.routes.unlocked.includes(route.countryId),
    purchased: profile.ticketOffice.routes.purchased.includes(route.countryId),
    conditionSatisfied: ticketConditionSatisfied(profile, route.condition),
    purchasable: route.implemented && !route.freeUnlock &&
      !profile.ticketOffice.routes.unlocked.includes(route.countryId) &&
      ticketConditionSatisfied(profile, route.condition),
  }));
}
export function isRouteUnlocked(profile, countryId) {
  ensureTicketOffice(profile);
  return profile.ticketOffice.routes.unlocked.includes(countryId);
}
// 路線購入（永続解放・再購入不要）。未制作国は購入できない。
export function purchaseRoute(profile, countryId, routes = ROUTES) {
  ensureTicketOffice(profile);
  const route = routes.find(r => r.countryId === countryId);
  if (!route) throw new Error(`unknown route: ${countryId}`);
  if (profile.ticketOffice.routes.unlocked.includes(countryId))
    throw new Error(`route already unlocked: ${countryId}（再購入不要）`);
  if (!route.implemented)
    throw new Error(`route not implemented: ${countryId}（未制作国は購入不可）`);
  if (!ticketConditionSatisfied(profile, route.condition))
    throw new Error(`route condition not satisfied: ${countryId}`);
  if (!Number.isInteger(route.priceGold) || route.priceGold < 0)
    throw new Error(`route price invalid: ${countryId}`);
  if (profile.coins < route.priceGold)
    throw new Error(`not enough coins: need ${route.priceGold}, have ${profile.coins}`);
  profile.coins -= route.priceGold;
  profile.ticketOffice.routes.unlocked.push(countryId);
  profile.ticketOffice.routes.purchased.push(countryId);
  return { countryId, priceGold: route.priceGold, coins: profile.coins };
}

// ---------------------------------------------------------------- 特別切符
// 未実装の特殊冒険は購入・使用できない。消費は出発確定時のみで、
// 出発IDで二重消費を防ぐ（キャンセル時は呼ばれない＝消費しない）。
export function purchaseSpecialTicket(profile, ticketId,
    defs = SPECIAL_TICKETS, count = 1) {
  ensureTicketOffice(profile);
  const def = defs.find(t => t.ticketId === ticketId);
  if (!def) throw new Error(`unknown special ticket: ${ticketId}`);
  if (!def.implemented)
    throw new Error(`special ticket not implemented: ${ticketId}（未実装のため購入不可）`);
  if (!Number.isInteger(def.priceGold) || def.priceGold < 0)
    throw new Error(`special ticket price invalid: ${ticketId}`);
  // Phase 09.2 複数購入: 全額を検証してから一体で消費・付与する
  // （金貨不足時に一部だけ購入されることはない）。
  if (!Number.isInteger(count) || count < 1 || count > 99)
    throw new Error(`special ticket purchase count invalid: ${count}`);
  const totalPrice = def.priceGold * count;
  if (profile.coins < totalPrice)
    throw new Error(`not enough coins: need ${totalPrice}, have ${profile.coins}`);
  profile.coins -= totalPrice;
  profile.ticketOffice.tickets.special[ticketId] =
    (profile.ticketOffice.tickets.special[ticketId] || 0) + count;
  return { ticketId, priceGold: def.priceGold, totalPrice,
           purchased: count, coins: profile.coins,
           count: profile.ticketOffice.tickets.special[ticketId] };
}
// Phase 09: クエスト切符の購入は切符売り場・切符ポスト共通で
// purchaseSpecialTicket 基盤を使う（所持数は同一の正本を参照する）。
export function purchaseQuestTicket(profile, ticketId, count = 1) {
  ensureTicketPost(profile);
  if (!questTicketDef(ticketId))
    throw new Error(`unknown quest ticket: ${ticketId}`);
  return purchaseSpecialTicket(profile, ticketId, SPECIAL_TICKETS, count);
}
export function consumeSpecialTicketForDeparture(
    profile, ticketId, { country, difficulty, departureId } = {},
    defs = SPECIAL_TICKETS) {
  ensureTicketOffice(profile);
  const def = defs.find(t => t.ticketId === ticketId);
  if (!def) throw new Error(`unknown special ticket: ${ticketId}`);
  if (!def.implemented)
    throw new Error(`special ticket not implemented: ${ticketId}（未実装のため使用不可）`);
  if (def.usableCountries?.length && !def.usableCountries.includes(country))
    throw new Error(`special ticket not usable in country: ${country}`);
  if (def.usableDifficulties?.length &&
      !def.usableDifficulties.includes(difficulty))
    throw new Error(`special ticket not usable in difficulty: ${difficulty}`);
  if (!departureId) throw new Error('departureId is required');
  const tickets = profile.ticketOffice.tickets;
  if (tickets.consumedDepartures.includes(departureId))
    throw new Error(`special ticket already consumed for departure: ${departureId}`);
  if ((tickets.special[ticketId] || 0) < 1)
    throw new Error(`special ticket not owned: ${ticketId}`);
  tickets.special[ticketId] -= 1;
  tickets.consumedDepartures.push(departureId);
  return { ticketId, departureId, count: tickets.special[ticketId] };
}

// ---------------------------------------------------------------- 交換所
export function shopStatus(profile) {
  ensureTicketOffice(profile);
  const t = profile.ticketOffice;
  return {
    coins: profile.coins,
    refreshCount: t.shop.refreshCount,
    permanent: SHOP_PERMANENT_PRODUCTS.map(p => ({ ...p, kind: 'permanent' })),
    rotating: t.shop.rotating.map(resolveRotatingProduct),
    limited: SHOP_LIMITED_PRODUCTS.map(p => ({
      ...p, kind: 'limited',
      purchased: t.shop.limitedPurchased.includes(p.productId),
      conditionSatisfied: p.implemented === false
        ? false : ticketConditionSatisfied(profile, p.condition),
    })),
  };
}
// 冒険帰還時のみ更新商品を入れ替える（開き直し・再読み込みでは更新しない）。
export function refreshShopOnReturn(profile) {
  ensureTicketOffice(profile);
  const shop = profile.ticketOffice.shop;
  shop.refreshCount += 1;
  shop.rotating = generateRotatingProducts(shop.refreshCount);
  return { refreshCount: shop.refreshCount, rotating: shop.rotating };
}
function applyShopGrant(profile, grant) {
  const applied = {};
  if (grant.materials) {
    profile.materials += grant.materials;
    applied.materials = grant.materials;
  }
  if (grant.memoryFragments) {
    profile.memoryFragments += grant.memoryFragments;
    applied.memoryFragments = grant.memoryFragments;
  }
  if (grant.summonTickets) {
    profile.ticketOffice.tickets.summon += grant.summonTickets;
    applied.summonTickets = grant.summonTickets;
  }
  if (grant.cardId) {
    const [r] = grantCards(profile, [grant.cardId]);
    applied.card = r;
  }
  return applied;
}
export function purchaseShopProduct(profile, productId) {
  ensureTicketOffice(profile);
  const status = shopStatus(profile);
  const product = [...status.permanent, ...status.rotating, ...status.limited]
    .find(p => p.productId === productId);
  if (!product) throw new Error(`unknown shop product: ${productId}`);
  if (product.implemented === false)
    throw new Error(`shop product not implemented: ${productId}（未制作）`);
  if (product.kind === 'rotating' && product.purchased)
    throw new Error(`shop product already purchased: ${productId}`);
  if (product.kind === 'limited') {
    if (product.purchased)
      throw new Error(`shop product already purchased: ${productId}`);
    if (!product.conditionSatisfied)
      throw new Error(`shop product condition not satisfied: ${productId}`);
  }
  if (!Number.isInteger(product.priceGold) || product.priceGold < 0)
    throw new Error(`shop product price invalid: ${productId}`);
  if (profile.coins < product.priceGold)
    throw new Error(`not enough coins: need ${product.priceGold}, have ${profile.coins}`);
  // ここから確定（検証済みのため途中失敗しない）
  profile.coins -= product.priceGold;
  const applied = applyShopGrant(profile, product.grant || {});
  if (product.kind === 'rotating') {
    const entry = profile.ticketOffice.shop.rotating
      .find(e => e.productId === productId);
    if (entry) entry.purchased = true;
  }
  if (product.kind === 'limited')
    profile.ticketOffice.shop.limitedPurchased.push(productId);
  return { productId, kind: product.kind, priceGold: product.priceGold,
           coins: profile.coins, applied };
}
export function buySummonTickets(profile, count = 1) {
  ensureTicketOffice(profile);
  if (!Number.isInteger(count) || count < 1)
    throw new Error(`summon ticket count invalid: ${count}`);
  const priceGold = TICKET_OFFICE_CONFIG.summonTicketPriceGold * count;
  if (profile.coins < priceGold)
    throw new Error(`not enough coins: need ${priceGold}, have ${profile.coins}`);
  profile.coins -= priceGold;
  profile.ticketOffice.tickets.summon += count;
  return { count, priceGold, coins: profile.coins,
           summonTickets: profile.ticketOffice.tickets.summon };
}

// ---------------------------------------------------------------- 召喚
export function summonPoolCards(banner) {
  if (banner.poolCardIds) return banner.poolCardIds.map(id => CARD_META[id])
    .filter(Boolean);
  return CARD_POOL.filter(c => c.faction === banner.poolFaction);
}
const RARITY_ORDER = ['N', 'R', 'SR', 'UR'];
export function rollSummonRarity(rng, rates) {
  return weightedPick(rng, rates);
}
// レア度抽選→そのレア度のプールから均等抽選。プールに無いレア度
// （現行無属性プールのUR）は次点レア度へフォールバックする。
export function drawSummonCard(rng, banner, forcedRarity = null) {
  const rolled = forcedRarity || rollSummonRarity(rng, banner.rates);
  const pool = summonPoolCards(banner);
  let rarity = rolled;
  while (rarity && !pool.some(c => c.rarity === rarity)) {
    const idx = RARITY_ORDER.indexOf(rarity);
    rarity = idx > 0 ? RARITY_ORDER[idx - 1] : null;
  }
  if (!rarity) throw new Error(`summon pool is empty: ${banner.bannerId}`);
  const candidates = pool.filter(c => c.rarity === rarity);
  const card = candidates[Math.floor(rng.random() * candidates.length)];
  return { cardId: card.cardId, rarity: card.rarity, rolledRarity: rolled,
           pityForced: !!forcedRarity };
}
// Phase 26: 魔法の国限定召喚は魔法の国解放（おもちゃNormalクリア）で開催。
export function summonUnlockStatus(profile, banner) {
  if (!banner) return { unlocked: false, reason: 'unknown-banner' };
  if (banner.unlockCondition === 'moonshadow-country-release') {
    const st = countryUnlockStatus(profile, 'moonshadow');
    return { unlocked: st.unlocked,
      reason: st.unlocked ? null : 'moonshadow-country-locked',
      unlockText: '魔法の国Normalをクリアすると解放されます（暫定）' };
  }
  if (banner.unlockCondition === 'magic-country-release') {
    const st = countryUnlockStatus(profile, 'magic');
    return { unlocked: st.unlocked,
      reason: st.unlocked ? null : 'magic-country-locked',
      unlockText: 'おもちゃの国Normalをクリアすると解放されます' };
  }
  return { unlocked: true, reason: null, unlockText: '' };
}
export function summonStatus(profile, bannerId = 'normal') {
  ensureTicketOffice(profile);
  const banner = summonBannerDef(bannerId);
  if (!banner) throw new Error(`unknown summon banner: ${bannerId}`);
  const state = profile.ticketOffice.summon.banners[bannerId];
  const pool = summonPoolCards(banner);
  // 個別排出率（同レアリティ均等）。提供割合表示の正本。
  const rarityCounts = {};
  for (const c of pool) rarityCounts[c.rarity] = (rarityCounts[c.rarity] || 0) + 1;
  const cardRates = pool.map(c => ({
    cardId: c.cardId, rarity: c.rarity,
    rate: rarityCounts[c.rarity] ? banner.rates[c.rarity] / rarityCounts[c.rarity] : 0,
  }));
  const pity = banner.pity === undefined
    ? TICKET_OFFICE_CONFIG.pityThreshold : banner.pity;
  const pointsPerSummon = banner.exchangePointsPerSummon === undefined
    ? TICKET_OFFICE_CONFIG.exchangePointsPerSummon
    : banner.exchangePointsPerSummon;
  const unlock = summonUnlockStatus(profile, banner);
  return {
    banner, active: banner.active, unlocked: unlock.unlocked,
    unlockReason: unlock.reason, unlockText: unlock.unlockText,
    summonTickets: profile.ticketOffice.tickets.summon,
    exchangePoints: profile.ticketOffice.exchangePoints[bannerId] || 0,
    exchangePointsPerSummon: pointsPerSummon,
    ceilingPoints: profile.ticketOffice.ceilingPoints[bannerId] || 0,
    ceilingPointsMax: TICKET_OFFICE_CONFIG.ceilingPointsMax,
    ceilingPointsPerSummon: TICKET_OFFICE_CONFIG.ceilingPointsPerSummon,
    ceilingExchangeCostByRarity:
      { ...TICKET_OFFICE_CONFIG.ceilingExchangeCostByRarity },
    totalCount: state.totalCount,
    pityCounter: state.pityCounter,
    pityThreshold: pity,
    pityRemaining: pity === null ? null
      : Math.max(0, pity - state.pityCounter),
    pointExchangeCost: pointsPerSummon > 0
      ? TICKET_OFFICE_CONFIG.pointExchangeCost : null,
    pool, cardRates,
    pending: profile.ticketOffice.summon.pending,
  };
}
// 召喚実行。結果は演出開始前に確定し、pendingとして保存される。
// 再読み込みしても結果は変わらず、二重付与も起きない（付与は確定時のみ）。
export function performSummon(profile, bannerId = 'normal', count = 1,
                              rng = null, banners = SUMMON_BANNERS,
                              opts = {}) {
  ensureTicketOffice(profile);
  const banner = banners.find(b => b.bannerId === bannerId);
  if (!banner) throw new Error(`unknown summon banner: ${bannerId}`);
  if (!banner.active)
    throw new Error(`summon banner not active: ${bannerId}（未開催）`);
  if (!summonUnlockStatus(profile, banner).unlocked)
    throw new Error(`summon banner locked: ${bannerId}（おもちゃの国Normalクリアで解放）`);
  // Phase 15: 1回・10回・100回（所持分のみの端数連も可。UIが所持数で丸める）
  if (!Number.isInteger(count) || count < 1 || count > 100)
    throw new Error(`summon count must be 1..100: ${count}`);
  const t = profile.ticketOffice;
  // Phase 10 processId冪等: 同一processIdの再実行では再抽選・再消費しない。
  const processId = opts.processId ?? null;
  if (processId) {
    if (t.summon.pending?.processId === processId) {
      const pending = t.summon.pending;
      return { bannerId: pending.bannerId, count: pending.count,
        results: pending.results, pointsGained: pending.pointsGained,
        highestRarity: pending.highestRarity, processId,
        alreadyProcessed: true,
        summonTickets: t.tickets.summon,
        exchangePoints: t.exchangePoints[bannerId] || 0,
        pityCounter: t.summon.banners[bannerId]?.pityCounter ?? 0,
        totalCount: t.summon.banners[bannerId]?.totalCount ?? 0 };
    }
    const doneState = t.summon.banners[bannerId];
    if (doneState?.history?.some(h => h.processId === processId))
      return { bannerId, count, results: [], pointsGained: 0,
        highestRarity: null, processId, alreadyProcessed: true,
        summonTickets: t.tickets.summon,
        exchangePoints: t.exchangePoints[bannerId] || 0,
        pityCounter: doneState.pityCounter, totalCount: doneState.totalCount };
  }
  if (t.summon.pending)
    throw new Error('summon result is pending（前回の結果確認が未完了）');
  if (t.tickets.summon < count)
    throw new Error(`not enough summon tickets: need ${count}, have ${t.tickets.summon}`);
  if (!summonPoolCards(banner).length)
    throw new Error(`summon pool is empty: ${bannerId}`);
  const random = normalizeRng(rng);
  const state = t.summon.banners[bannerId] ||
    (t.summon.banners[bannerId] = { totalCount: 0, pityCounter: 0, history: [] });
  // 抽選を先に全て確定してから一括で消費・付与する
  // 天井はバナー定義に従う（限定召喚は pity:null = 天井なし）。
  // 未定義の検証用バナーは従来設定へフォールバックする。
  const pityThreshold = banner.pity === undefined
    ? TICKET_OFFICE_CONFIG.pityThreshold : banner.pity;
  let pity = pityThreshold === null ? 0 : state.pityCounter;
  const draws = [];
  for (let i = 0; i < count; i++) {
    const forced = pityThreshold !== null &&
      pity + 1 >= pityThreshold ? 'UR' : null;
    const draw = drawSummonCard(random, banner, forced);
    draws.push(draw);
    if (pityThreshold !== null)
      pity = draw.rolledRarity === 'UR' ? 0 : pity + 1;
  }
  const granted = grantCards(profile, draws.map(d => d.cardId));
  const results = draws.map((d, i) => ({ ...d, ...granted[i] }));
  const pointsPerSummon = banner.exchangePointsPerSummon === undefined
    ? TICKET_OFFICE_CONFIG.exchangePointsPerSummon
    : banner.exchangePointsPerSummon;
  const pointsGained = count * pointsPerSummon;
  // Phase 15 天井ポイント: 1回ごとに1pt、上限1000（超過分は切り捨て）
  const ceilingBefore = t.ceilingPoints[bannerId] || 0;
  const ceilingAfter = Math.min(TICKET_OFFICE_CONFIG.ceilingPointsMax,
    ceilingBefore + count * TICKET_OFFICE_CONFIG.ceilingPointsPerSummon);
  const ceilingPointsGained = ceilingAfter - ceilingBefore;
  t.tickets.summon -= count;
  state.totalCount += count;
  state.pityCounter = pity;
  state.history.push({ count, cardIds: draws.map(d => d.cardId),
                       rarities: draws.map(d => d.rarity), pointsGained,
                       ceilingPointsGained,
                       ...(processId ? { processId } : {}) });
  // 限定カード入手記録（図鑑・検証用。重複なし）
  for (const d of draws)
    if (CARD_META[d.cardId]?.acquisition === 'limited-gacha' &&
        !t.limitedCardsObtained.includes(d.cardId))
      t.limitedCardsObtained.push(d.cardId);
  t.exchangePoints[bannerId] =
    (t.exchangePoints[bannerId] || 0) + pointsGained;
  t.ceilingPoints[bannerId] = ceilingAfter;
  const highestRarity = results.reduce((best, r) =>
    RARITY_ORDER.indexOf(r.rarity) > RARITY_ORDER.indexOf(best)
      ? r.rarity : best, 'N');
  t.summon.pending = { bannerId, count, results, pointsGained, ceilingPointsGained, highestRarity,
                       ...(processId ? { processId } : {}) };
  return { bannerId, count, results, pointsGained, ceilingPointsGained,
           ceilingPoints: t.ceilingPoints[bannerId],
           highestRarity, processId,
           summonTickets: t.tickets.summon,
           exchangePoints: t.exchangePoints[bannerId],
           pityCounter: state.pityCounter, totalCount: state.totalCount };
}
// 演出確認完了でpendingを消す（付与は済んでいるため再付与しない）。
export function acknowledgeSummonResult(profile) {
  ensureTicketOffice(profile);
  const pending = profile.ticketOffice.summon.pending;
  profile.ticketOffice.summon.pending = null;
  return pending;
}
// 交換ポイントによる指定カード交換（対象はバナープール内のみ）。
export function exchangeSummonPoints(profile, bannerId, cardId,
                                     banners = SUMMON_BANNERS) {
  ensureTicketOffice(profile);
  const banner = banners.find(b => b.bannerId === bannerId);
  if (!banner) throw new Error(`unknown summon banner: ${bannerId}`);
  if (banner.exchangePointsPerSummon === 0)
    throw new Error(`point exchange not available: ${bannerId}（交換ポイント対象外）`);
  if (!summonPoolCards(banner).some(c => c.cardId === cardId))
    throw new Error(`card not in summon pool: ${cardId}`);
  const cost = TICKET_OFFICE_CONFIG.pointExchangeCost;
  const points = profile.ticketOffice.exchangePoints[bannerId] || 0;
  if (points < cost)
    throw new Error(`not enough exchange points: need ${cost}, have ${points}`);
  const [granted] = grantCards(profile, [cardId]);
  profile.ticketOffice.exchangePoints[bannerId] = points - cost;
  return { bannerId, cardId, cost, ...granted,
           exchangePoints: profile.ticketOffice.exchangePoints[bannerId] };
}
// Phase 15 天井ポイント交換（対象は各ガチャの排出プール内のみ。
// レア度別コスト N5/R10/SR50/UR100。所持上限・超過変換は grantCards 既存仕様）
export function exchangeCeilingPoints(profile, bannerId, cardId,
                                      banners = SUMMON_BANNERS) {
  ensureTicketOffice(profile);
  const banner = banners.find(b => b.bannerId === bannerId);
  if (!banner) throw new Error(`unknown summon banner: ${bannerId}`);
  if (!banner.active)
    throw new Error(`summon banner not active: ${bannerId}（未開催）`);
  if (!summonUnlockStatus(profile, banner).unlocked)
    throw new Error(`summon banner locked: ${bannerId}（おもちゃの国Normalクリアで解放）`);
  const card = summonPoolCards(banner).find(c => c.cardId === cardId);
  if (!card) throw new Error(`card not in summon pool: ${cardId}`);
  const cost = TICKET_OFFICE_CONFIG.ceilingExchangeCostByRarity[card.rarity];
  if (cost === undefined)
    throw new Error(`ceiling exchange not available: ${card.rarity}`);
  const points = profile.ticketOffice.ceilingPoints[bannerId] || 0;
  if (points < cost)
    throw new Error(`not enough ceiling points: need ${cost}, have ${points}`);
  const [granted] = grantCards(profile, [cardId]);
  profile.ticketOffice.ceilingPoints[bannerId] = points - cost;
  if (CARD_META[cardId]?.acquisition === 'limited-gacha' &&
      !profile.ticketOffice.limitedCardsObtained.includes(cardId))
    profile.ticketOffice.limitedCardsObtained.push(cardId);
  return { bannerId, cardId, cost, rarity: card.rarity, ...granted,
           ceilingPoints: profile.ticketOffice.ceilingPoints[bannerId] };
}
export function ceilingExchangeCost(rarity) {
  return TICKET_OFFICE_CONFIG.ceilingExchangeCostByRarity[rarity] ?? null;
}
// カードの入手経路分類（図鑑・報告書用）
export function cardObtainRoutes(cardId) {
  const kind = cardObtainRouteKind(
    CARD_META[cardId] || { cardId }, LIMITED_CARD_ID, TOKEN_IDS);
  return { kind, routes: CARD_OBTAIN_ROUTES[kind] || [] };
}
export function ticketOfficeStatus(profile) {
  ensureTicketOffice(profile);
  const t = profile.ticketOffice;
  return {
    coins: profile.coins,
    summonTickets: t.tickets.summon,
    specialTickets: { ...t.tickets.special },
    exchangePoints: { ...t.exchangePoints },
    ceilingPoints: { ...t.ceilingPoints },
    routes: routeStatus(profile),
    memorial: memorialTicketStatus(profile),
    shopRefreshCount: t.shop.refreshCount,
    pendingSummon: t.summon.pending,
  };
}


// ---- Phase 03.3C デッキ編成室: リーダーごとの複数保存デッキ（D案） ----
// Phase 05.3: 保存枠は1リーダー9枠（3列×3行）。旧3枠セーブは上限緩和のみで
// 既存デッキID・選択・所持をそのまま維持する（移行処理は不要）。
// profile.deck は「現在リーダーの選択中保存デッキ」の互換ミラー。
// Phase 06.6: 冒険中デッキ変更の確定時は、出発時の保存デッキ
// （run.growthSnapshot.deckId）にも反映し、次回攻略へ引き継ぐ。
export const DECK_SLOTS_PER_LEADER = 9;
export const DECK_DISPLAY_MODES = ['list', 'illustration'];
export const DECK_NAME_MAX_LENGTH = 24;
export function deckCardCounts(deck) {
  const counts = {};
  if (Array.isArray(deck)) for (const id of deck) counts[id] = (counts[id] || 0) + 1;
  else if (deck && typeof deck === 'object')
    for (const [id, n] of Object.entries(deck)) if (n > 0) counts[id] = n;
  return counts;
}
export function expandDeckCards(cards) {
  const counts = deckCardCounts(cards);
  const out = [];
  for (const id of Object.keys(CARD_META))
    for (let i = 0; i < (counts[id] || 0); i++) out.push(id);
  // 未知IDは検証で弾くため、ここでは末尾に残して不一致を検出可能にする
  for (const [id, n] of Object.entries(counts))
    if (!hasId(CARD_META, id)) for (let i = 0; i < n; i++) out.push(id);
  return out;
}
const deckTotal = (cards) => Object.values(deckCardCounts(cards))
  .reduce((sum, n) => sum + n, 0);
// 枚数マップのキー順に依存しない一致判定
export function sameDeckCounts(a, b) {
  const ca = deckCardCounts(a), cb = deckCardCounts(b);
  const keys = new Set([...Object.keys(ca), ...Object.keys(cb)]);
  for (const k of keys) if ((ca[k] || 0) !== (cb[k] || 0)) return false;
  return true;
}
function nextDeckId(profile, leaderId) {
  const used = new Set((profile.deckRoom?.decks || []).map(d => d.deckId));
  let n = 1;
  while (used.has(`deck-${leaderId}-${n}`)) n++;
  return `deck-${leaderId}-${n}`;
}
function defaultDeckName(profile, leaderId) {
  const used = new Set((profile.deckRoom?.decks || [])
    .filter(d => d.leaderId === leaderId).map(d => d.name));
  let n = 1;
  while (used.has(`デッキ${n}`)) n++;
  return `デッキ${n}`;
}
export function normalizeDeckName(name) {
  if (typeof name !== 'string') throw new Error('deck name must be a string');
  const trimmed = name.trim();
  if (!trimmed) throw new Error('deck name must not be empty');
  if ([...trimmed].length > DECK_NAME_MAX_LENGTH)
    throw new Error(`deck name too long (max ${DECK_NAME_MAX_LENGTH})`);
  if (/[\u0000-\u001f\u007f]/.test(trimmed))
    throw new Error('deck name contains control characters');
  return trimmed;
}
// 保存可能編成の検証（25枚・同一3枚・解放済み・トークン禁止）。編集中の一時状態はUI側で保持する
export function validateSavedDeckCards(profile, cards) {
  const expanded = expandDeckCards(cards);
  const check = validateDeckEdit(profile, expanded);
  const errors = [...check.errors];
  if (cards && !Array.isArray(cards) && typeof cards === 'object') {
    for (const [id, n] of Object.entries(cards)) {
      if (!Number.isInteger(n) || n < 1 || n > 3)
        errors.push(`invalid count for ${id}: ${n}`);
    }
  }
  return { ok: errors.length === 0, errors, total: expanded.length };
}
export function listSavedDecks(profile, leaderId) {
  ensureDeckRoom(profile);
  return profile.deckRoom.decks.filter(d => d.leaderId === leaderId);
}
export function getSavedDeck(profile, deckId) {
  ensureDeckRoom(profile);
  return profile.deckRoom.decks.find(d => d.deckId === deckId) || null;
}
export function getSelectedSavedDeck(profile, leaderId = profile.leaderId) {
  ensureDeckRoom(profile);
  const id = profile.deckRoom.selectedDeckIdByLeader[leaderId];
  return profile.deckRoom.decks.find(d => d.deckId === id) || null;
}
export function syncProfileDeckMirror(profile) {
  const selected = getSelectedSavedDeck(profile, profile.leaderId);
  if (selected) {
    profile.deck = expandDeckCards(selected.cards);
    // 旧共通設定 profile.lawId は選択中デッキの装備を映すミラー。
    // 正本はデッキ単位の deck.lawId（Phase 06.3）。
    profile.lawId = selected.lawId ?? null;
  }
  return profile.deck;
}
export function validateDeckLawId(profile, lawId) {
  if (lawId === undefined || lawId === null) return null;
  if (!hasId(WORLD_LAWS, lawId)) throw new Error(`unknown lawId: ${lawId}`);
  if (!profile.unlockedLaws?.includes(lawId))
    throw new Error(`law not unlocked: ${lawId}`);
  return lawId;
}
// Phase 22 世界法則の解放条件（国・難易度別初回クリア）。
// 魔法の国は未解放のため通常プレイでは条件を満たせず未解放表示になる。
// 正式ルート接続時はクリア確定処理から unlockLawForCountryClear を呼ぶ。
export function lawUnlockStatus(profile, lawId) {
  const law = WORLD_LAWS[lawId];
  if (!law) throw new Error(`unknown lawId: ${lawId}`);
  const unlocked = !!profile.unlockedLaws?.includes(lawId);
  const u = law.unlock || null;
  const clears = u
    ? (profile.countryProgress?.[u.countryId]?.[u.difficulty]?.clears || 0)
    : 0;
  return { lawId, unlocked, unlock: u, clears,
    conditionMet: !!u && clears >= 1 };
}
export function unlockLawForCountryClear(profile, countryId,
                                           difficulty = 'normal') {
  const granted = [];
  for (const law of Object.values(WORLD_LAWS)) {
    if (law.unlock?.countryId !== countryId ||
        law.unlock?.difficulty !== difficulty) continue;
    if (profile.unlockedLaws.includes(law.lawId)) continue;
    profile.unlockedLaws.push(law.lawId);
    if (!profile.lawGuideShown?.[law.lawId])
      profile.lawGuidePending = law.lawId;
    granted.push(law.lawId);
  }
  return granted;
}
export function setSavedDeckLaw(profile, deckId, lawId) {
  ensureDeckRoom(profile);
  const deck = getSavedDeck(profile, deckId);
  if (!deck) throw new Error(`unknown deckId: ${deckId}`);
  deck.lawId = validateDeckLawId(profile, lawId);
  if (deck.leaderId === profile.leaderId &&
      profile.deckRoom.selectedDeckIdByLeader[deck.leaderId] === deck.deckId)
    profile.lawId = deck.lawId;
  return deck;
}
export function selectedDeckLawId(profile, leaderId = profile.leaderId) {
  return getSelectedSavedDeck(profile, leaderId)?.lawId ?? null;
}
// 旧共有デッキを従来選択リーダーの初期枠へ移行し、他の解放済みリーダーにも
// 同じ編成の初期枠を用意して出発不能にならないようにする。既存デッキは消さない。
export function ensureDeckRoom(profile) {
  const legacyDeck = Array.isArray(profile.deck) && profile.deck.length
    ? profile.deck : INITIAL_DECK;
  if (!profile.deckRoom || typeof profile.deckRoom !== 'object' ||
      !Array.isArray(profile.deckRoom.decks)) {
    profile.deckRoom = {
      decks: [], selectedDeckIdByLeader: {}, display: { mode: 'list' },
    };
  }
  const room = profile.deckRoom;
  // Phase 06.3 移行: lawId未設定の既存デッキは旧共通設定を継承する。
  // 一度設定されればデッキ単位が正本で、再移行で上書きしない。
  for (const deck of room.decks) {
    if (deck && typeof deck === 'object' && deck.lawId === undefined)
      deck.lawId = profile.lawId && profile.unlockedLaws?.includes(profile.lawId)
        ? profile.lawId : null;
  }
  if (!room.selectedDeckIdByLeader || typeof room.selectedDeckIdByLeader !== 'object')
    room.selectedDeckIdByLeader = {};
  if (!room.display || typeof room.display !== 'object') room.display = { mode: 'list' };
  if (!DECK_DISPLAY_MODES.includes(room.display.mode)) room.display.mode = 'list';
  let created = false;
  for (const leaderId of PLAYER_LEADER_IDS) {
    if (!profile.unlockedLeaders?.includes(leaderId)) continue;
    let decks = room.decks.filter(d => d.leaderId === leaderId);
    if (!decks.length) {
      const deck = {
        deckId: nextDeckId(profile, leaderId), leaderId,
        name: defaultDeckName(profile, leaderId),
        cards: deckCardCounts(legacyDeck),
        lawId: profile.lawId && profile.unlockedLaws?.includes(profile.lawId)
          ? profile.lawId : null,
      };
      room.decks.push(deck);
      decks = [deck];
      created = true;
    }
    const selected = decks.find(d => d.deckId === room.selectedDeckIdByLeader[leaderId]);
    if (!selected) room.selectedDeckIdByLeader[leaderId] = decks[0].deckId;
  }
  if (created && profile.unlockedLeaders?.includes(profile.leaderId))
    syncProfileDeckMirror(profile);
  return room;
}
function requireUnlockedLeader(profile, leaderId) {
  if (!hasId(PLAYER_LEADERS, leaderId)) throw new Error(`unknown leaderId: ${leaderId}`);
  if (!profile.unlockedLeaders?.includes(leaderId))
    throw new Error(`leader not unlocked: ${leaderId}`);
}
// 代表カード（任意項目）: 未設定は自動選択。設定時はデッキ内の
// 収集可能カードでなければならない（旧セーブは未設定のまま受理する）。
export function validateCoverCardId(cards, coverCardId) {
  if (coverCardId === undefined || coverCardId === null) return null;
  const counts = deckCardCounts(cards);
  if (typeof coverCardId !== 'string' || !hasId(CARD_META, coverCardId) ||
      TOKEN_IDS.includes(coverCardId) || !(counts[coverCardId] > 0))
    throw new Error(`invalid coverCardId: ${coverCardId}`);
  return coverCardId;
}
export function setSavedDeckCover(profile, deckId, coverCardId) {
  ensureDeckRoom(profile);
  const deck = getSavedDeck(profile, deckId);
  if (!deck) throw new Error(`unknown deckId: ${deckId}`);
  const cover = validateCoverCardId(deck.cards, coverCardId);
  if (cover) deck.coverCardId = cover;
  else delete deck.coverCardId;
  return deck;
}
export function createSavedDeck(profile, leaderId,
    { name, cards, coverCardId, lawId = null } = {}) {
  ensureDeckRoom(profile);
  requireUnlockedLeader(profile, leaderId);
  const decks = listSavedDecks(profile, leaderId);
  if (decks.length >= DECK_SLOTS_PER_LEADER)
    throw new Error(`deck slots full for ${leaderId} (max ${DECK_SLOTS_PER_LEADER})`);
  const counts = deckCardCounts(cards ?? getSelectedSavedDeck(profile, leaderId)?.cards
    ?? INITIAL_DECK);
  const check = validateSavedDeckCards(profile, counts);
  if (!check.ok) throw new Error(`invalid deck: ${check.errors.join('; ')}`);
  const deck = {
    deckId: nextDeckId(profile, leaderId), leaderId,
    name: normalizeDeckName(name ?? defaultDeckName(profile, leaderId)),
    cards: counts,
    lawId: validateDeckLawId(profile, lawId),
  };
  const cover = validateCoverCardId(counts, coverCardId);
  if (cover) deck.coverCardId = cover;
  profile.deckRoom.decks.push(deck);
  return deck;
}
export function duplicateSavedDeck(profile, deckId, name) {
  ensureDeckRoom(profile);
  const source = getSavedDeck(profile, deckId);
  if (!source) throw new Error(`unknown deckId: ${deckId}`);
  return createSavedDeck(profile, source.leaderId, {
    name: name ?? `${source.name}のコピー`.slice(0, DECK_NAME_MAX_LENGTH),
    cards: { ...source.cards },
    coverCardId: source.coverCardId ?? null,
    lawId: source.lawId ?? null,
  });
}
export function renameSavedDeck(profile, deckId, name) {
  const deck = getSavedDeck(profile, deckId);
  if (!deck) throw new Error(`unknown deckId: ${deckId}`);
  deck.name = normalizeDeckName(name);
  return deck;
}
export function saveSavedDeck(profile, deckId,
    { name, cards, coverCardId, lawId } = {}) {
  ensureDeckRoom(profile);
  const deck = getSavedDeck(profile, deckId);
  if (!deck) throw new Error(`unknown deckId: ${deckId}`);
  requireUnlockedLeader(profile, deck.leaderId);
  const counts = deckCardCounts(cards ?? deck.cards);
  const check = validateSavedDeckCards(profile, counts);
  if (!check.ok) throw new Error(`invalid deck: ${check.errors.join('; ')}`);
  if (name !== undefined) deck.name = normalizeDeckName(name);
  if (lawId !== undefined) deck.lawId = validateDeckLawId(profile, lawId);
  deck.cards = counts;
  if (coverCardId !== undefined) {
    const cover = validateCoverCardId(counts, coverCardId);
    if (cover) deck.coverCardId = cover;
    else delete deck.coverCardId;
  } else if (deck.coverCardId && !(counts[deck.coverCardId] > 0)) {
    delete deck.coverCardId; // 編成から外れた代表は自動選択へ戻す
  }
  if (deck.leaderId === profile.leaderId &&
      profile.deckRoom.selectedDeckIdByLeader[deck.leaderId] === deck.deckId)
    syncProfileDeckMirror(profile);
  return deck;
}
export function selectSavedDeck(profile, deckId) {
  ensureDeckRoom(profile);
  const deck = getSavedDeck(profile, deckId);
  if (!deck) throw new Error(`unknown deckId: ${deckId}`);
  requireUnlockedLeader(profile, deck.leaderId);
  profile.deckRoom.selectedDeckIdByLeader[deck.leaderId] = deck.deckId;
  if (deck.leaderId === profile.leaderId) syncProfileDeckMirror(profile);
  return deck;
}
export function deleteSavedDeck(profile, deckId) {
  ensureDeckRoom(profile);
  const deck = getSavedDeck(profile, deckId);
  if (!deck) throw new Error(`unknown deckId: ${deckId}`);
  const decks = listSavedDecks(profile, deck.leaderId);
  if (decks.length <= 1)
    throw new Error('cannot delete the last deck for a leader');
  profile.deckRoom.decks = profile.deckRoom.decks.filter(d => d.deckId !== deckId);
  if (profile.deckRoom.selectedDeckIdByLeader[deck.leaderId] === deckId) {
    const next = listSavedDecks(profile, deck.leaderId)[0];
    profile.deckRoom.selectedDeckIdByLeader[deck.leaderId] = next.deckId;
    if (deck.leaderId === profile.leaderId) syncProfileDeckMirror(profile);
  }
  return deck;
}
export function selectProfileLeader(profile, leaderId) {
  ensureDeckRoom(profile);
  requireUnlockedLeader(profile, leaderId);
  profile.leaderId = leaderId;
  ensureDeckRoom(profile);
  syncProfileDeckMirror(profile);
  return getSelectedSavedDeck(profile, leaderId);
}
export function setDeckDisplayMode(profile, mode) {
  ensureDeckRoom(profile);
  if (!DECK_DISPLAY_MODES.includes(mode))
    throw new Error(`unknown deck display mode: ${mode}`);
  profile.deckRoom.display.mode = mode;
  return mode;
}
export function deckRoomStatus(profile) {
  ensureDeckRoom(profile);
  return {
    slotsPerLeader: DECK_SLOTS_PER_LEADER,
    decks: clone(profile.deckRoom.decks),
    selectedDeckIdByLeader: { ...profile.deckRoom.selectedDeckIdByLeader },
    display: { ...profile.deckRoom.display },
  };
}


// ---- Phase 06 回想の旅（スキップ攻略）プロフィール項目 ----
// 解放状態は countryProgress.clears から導出し、ここでは切符・取得状態・
// 統計だけを保持する（二重管理による不整合を避ける）。
export function emptySkipProgress(legacyCompensated = false) {
  return {
    tickets: 0,
    firstGrantClaimed: { toy: { normal: false, hard: false } },
    legacyCompensated,
    totalRuns: 0,
    history: { toy: {
      normal: { runs: 0, executions: 0, ticketsSpent: 0 },
      hard: { runs: 0, executions: 0, ticketsSpent: 0 },
    } },
    rewardStats: { coins: 0, fragments: 0, memory: 0, exp: 0,
      cardsN: 0, cardsR: 0, convertedFragments: 0 },
    executionSeq: 0,
  };
}
export function ensureSkipProgress(profile) {
  if (!profile || typeof profile !== 'object') return profile;
  if (!isPlainObjectLoose(profile.skip)) profile.skip = emptySkipProgress(false);
  const sk = profile.skip;
  const empty = emptySkipProgress(false);
  for (const k of Object.keys(empty))
    if (sk[k] === undefined) sk[k] = empty[k];
  if (isPlainObjectLoose(sk.firstGrantClaimed) &&
      !isPlainObjectLoose(sk.firstGrantClaimed.toy))
    sk.firstGrantClaimed.toy = { normal: false, hard: false };
  if (isPlainObjectLoose(sk.history) && !isPlainObjectLoose(sk.history.toy))
    sk.history.toy = clone(empty.history.toy);
  if (isPlainObjectLoose(sk.rewardStats))
    for (const k of Object.keys(empty.rewardStats))
      if (sk.rewardStats[k] === undefined) sk.rewardStats[k] = 0;
  return profile;
}
// 旧セーブ補填: クリア記録のある国・難易度ごとに初回分30枚を一度だけ付与。
// 2回目以降分は配布しない（周回数の推測配布をしない）。
export function applySkipLegacyCompensation(profile) {
  ensureSkipProgress(profile);
  if (profile.skip.legacyCompensated) return 0;
  let granted = 0;
  for (const [countryId, byDiff] of Object.entries(profile.countryProgress || {})) {
    for (const diff of ['normal', 'hard']) {
      if ((byDiff?.[diff]?.clears || 0) < 1) continue;
      profile.skip.firstGrantClaimed[countryId] ||= { normal: false, hard: false };
      if (profile.skip.firstGrantClaimed[countryId][diff]) continue;
      profile.skip.firstGrantClaimed[countryId][diff] = true;
      profile.skip.tickets += SKIP_CONFIG.ticketGrant.firstClear;
      granted += SKIP_CONFIG.ticketGrant.firstClear;
    }
  }
  profile.skip.legacyCompensated = true;
  return granted;
}

// ---- Phase 06.1 オート攻略プロフィール/ラン項目 ----
// 解放判定は回想の旅と共通（国・難易度別の手動クリア記録から導出）。
// オート/併用クリアは countryProgress.clears を増やさないため、解放の
// 根拠が手動クリアだけであることが構造上保証される。
export function autoUnlockStatus(profile, country = 'toy', difficulty = 'normal') {
  ensureProfileFields(profile);
  const def = COUNTRIES.find(c => c.countryId === country);
  const implemented = isPlayableCountryDifficulty(country, difficulty);
  const clears = profile.countryProgress?.[country]?.[difficulty]?.clears || 0;
  return {
    country, difficulty, implemented,
    unlocked: implemented && clears >= 1,
    manualClears: clears,
    reason: !def ? 'unknown-country'
      : !def.playable ? 'country-not-implemented'
      : !implemented ? 'difficulty-not-implemented'
      : clears < 1 ? 'manual-clear-required' : null,
  };
}
export function emptyAutoProgress() {
  return {
    settings: normalizeAutoSettings(),
    stats: {
      manualRuns: 0, autoRuns: 0, mixedRuns: 0,
      manualClears: 0, autoClears: 0, mixedClears: 0,
      manualDefeats: 0, autoDefeats: 0, mixedDefeats: 0,
      manualRetreats: 0, autoRetreats: 0, mixedRetreats: 0,
      manualBattles: 0, autoBattles: 0,
      manualBattleWins: 0, autoBattleWins: 0,
    },
    rewardStats: {
      coins: 0, fragments: 0, memory: 0, exp: 0,
      cardsN: 0, cardsR: 0, convertedFragments: 0,
    },
    history: {},
    // Phase 06.5: 前回出発条件（再挑戦・次回出発画面の初期設定）。
    // 冒険開始時に記録し、途中切替では変更しない。
    lastDeparture: null,
  };
}
// 前回出発条件の正規化（旧セーブは null 補完。不正値は null）
export function normalizeLastDeparture(d) {
  if (!isPlainObjectLoose(d)) return null;
  if (!['manual', 'auto'].includes(d.controlMode)) return null;
  if (typeof d.country !== 'string' || !d.country) return null;
  if (!['normal', 'hard'].includes(d.difficulty)) return null;
  if (typeof d.leaderId !== 'string' || !d.leaderId) return null;
  return {
    controlMode: d.controlMode,
    country: d.country,
    difficulty: d.difficulty,
    leaderId: d.leaderId,
    deckId: typeof d.deckId === 'string' && d.deckId ? d.deckId : null,
    settings: normalizeAutoSettings(d.settings || {}),
  };
}
export function recordLastDeparture(profile, departure) {
  const a = ensureAutoProgress(profile);
  a.lastDeparture = normalizeLastDeparture(departure);
  return a.lastDeparture;
}
export function lastDepartureOf(profile) {
  return normalizeLastDeparture(profile?.auto?.lastDeparture);
}
export function ensureAutoProgress(profile) {
  if (!profile || typeof profile !== 'object') return profile;
  if (!isPlainObjectLoose(profile.auto)) profile.auto = emptyAutoProgress();
  const a = profile.auto;
  a.settings = normalizeAutoSettings(a.settings || {});
  const empty = emptyAutoProgress();
  if (!isPlainObjectLoose(a.stats)) a.stats = empty.stats;
  for (const k of Object.keys(empty.stats))
    if (!Number.isInteger(a.stats[k]) || a.stats[k] < 0) a.stats[k] = 0;
  if (!isPlainObjectLoose(a.rewardStats)) a.rewardStats = empty.rewardStats;
  for (const k of Object.keys(empty.rewardStats))
    if (!Number.isInteger(a.rewardStats[k]) || a.rewardStats[k] < 0) a.rewardStats[k] = 0;
  if (!isPlainObjectLoose(a.history)) a.history = {};
  a.lastDeparture = normalizeLastDeparture(a.lastDeparture);
  return a;
}
// ランの操作履歴。mode=現在の操作方式、usedAuto=冒険全体、
// manualUsed=手動操作を行ったか、currentBattle=現戦闘、
// nodeControl=マス単位の解決方式。手動復帰でも履歴は消去しない。
export function emptyRunControl(mode = 'manual', settings = null) {
  const auto = mode === 'auto';
  return {
    mode: auto ? 'auto' : 'manual',
    startedAuto: auto,
    usedAuto: auto,
    manualUsed: !auto,
    autoNotified: auto,
    settings: normalizeAutoSettings(settings || {}),
    currentBattle: null,
    nodeControl: {},
    statsRecorded: false,
  };
}
export function ensureRunControl(run) {
  if (!run || typeof run !== 'object') return emptyRunControl();
  if (!isPlainObjectLoose(run.control)) run.control = emptyRunControl();
  const c = run.control;
  if (!['manual', 'auto'].includes(c.mode)) c.mode = 'manual';
  c.startedAuto = !!c.startedAuto;
  c.usedAuto = !!c.usedAuto || c.startedAuto || c.mode === 'auto';
  c.manualUsed = c.manualUsed === undefined ? !c.startedAuto : !!c.manualUsed;
  c.autoNotified = !!c.autoNotified || c.usedAuto;
  c.settings = normalizeAutoSettings(c.settings || {});
  if (c.currentBattle !== null && !isPlainObjectLoose(c.currentBattle))
    c.currentBattle = null;
  if (isPlainObjectLoose(c.currentBattle)) {
    c.currentBattle.usedAuto = !!c.currentBattle.usedAuto;
  }
  if (!isPlainObjectLoose(c.nodeControl)) c.nodeControl = {};
  c.statsRecorded = !!c.statsRecorded;
  return c;
}
export function runControlClass(run) {
  const c = ensureRunControl(run);
  if (!c.usedAuto) return 'manual';
  return c.startedAuto && !c.manualUsed ? 'auto' : 'mixed';
}
export function markRunManual(run) {
  const c = ensureRunControl(run);
  c.manualUsed = true;
  return c;
}
export function markRunAutoUsed(run, nodeId = null) {
  const c = ensureRunControl(run);
  c.usedAuto = true;
  c.autoNotified = true;
  if (c.currentBattle) c.currentBattle.usedAuto = true;
  if (nodeId) {
    const rec = c.nodeControl[nodeId] || { usedAuto: false, completedManual: false };
    rec.usedAuto = true;
    rec.completedManual = false;
    c.nodeControl[nodeId] = rec;
  }
  return c;
}
export function beginRunBattleControl(run, nodeId) {
  const c = ensureRunControl(run);
  c.currentBattle = { nodeId, usedAuto: c.mode === 'auto' };
  if (c.mode === 'auto') markRunAutoUsed(run, nodeId);
  return c.currentBattle;
}
export function battleControlClass(run, nodeId = null) {
  const c = ensureRunControl(run);
  const cur = c.currentBattle;
  if (cur && (!nodeId || cur.nodeId === nodeId))
    return cur.usedAuto ? 'auto' : 'manual';
  const rec = nodeId ? c.nodeControl[nodeId] : null;
  return rec?.usedAuto ? 'auto' : 'manual';
}
export function nodeResolvedManually(run, nodeId) {
  const c = ensureRunControl(run);
  return !c.nodeControl[nodeId]?.usedAuto;
}
function recordNodeControl(run, nodeId, usedAuto) {
  const c = ensureRunControl(run);
  const rec = c.nodeControl[nodeId] || { usedAuto: false, completedManual: false };
  rec.usedAuto = !!usedAuto;
  rec.completedManual = !usedAuto;
  c.nodeControl[nodeId] = rec;
  return rec;
}
function rewardSnapshot(profile, run) {
  return {
    coins: profile.coins, materials: profile.materials,
    memory: profile.memoryFragments,
    exp: profile.leaderProgress[run.leaderId]?.exp || 0,
  };
}
// オート使用冒険で得た基礎報酬を、スキップ統計とは別に集計する。
// 手動戦闘で得た分も冒険単位では併用として含まれる（戦闘単位の
// 制限判定とは別管理）。
function recordAutoRewardStats(profile, run, before, cardResults = []) {
  const c = ensureRunControl(run);
  if (!c.usedAuto) return;
  const a = ensureAutoProgress(profile);
  a.rewardStats.coins += Math.max(0, profile.coins - before.coins);
  a.rewardStats.fragments += Math.max(0, profile.materials - before.materials);
  a.rewardStats.memory += Math.max(0, profile.memoryFragments - before.memory);
  a.rewardStats.exp += Math.max(0,
    (profile.leaderProgress[run.leaderId]?.exp || 0) - before.exp);
  for (const r of cardResults) {
    const rarity = CARD_META[r.cardId]?.rarity;
    if (rarity === 'N') a.rewardStats.cardsN++;
    else if (rarity === 'R') a.rewardStats.cardsR++;
    if (r.converted) a.rewardStats.convertedFragments += r.materials || 0;
  }
}
// 帰還確定時に一度だけ分類統計を記録する（finishReturnから呼ぶ）。
export function recordRunControlStats(profile, run) {
  const c = ensureRunControl(run);
  if (c.statsRecorded) return null;
  const cls = runControlClass(run);
  const a = ensureAutoProgress(profile);
  const key = `${run.country || 'toy'}:${run.difficulty || 'normal'}`;
  const hist = a.history[key] || {
    manualRuns: 0, autoRuns: 0, mixedRuns: 0,
    manualClears: 0, autoClears: 0, mixedClears: 0,
  };
  a.stats[`${cls}Runs`]++;
  hist[`${cls}Runs`]++;
  if (run.returnReason === 'cleared') {
    a.stats[`${cls}Clears`]++; hist[`${cls}Clears`]++;
  } else if (run.returnReason === 'retreat') a.stats[`${cls}Retreats`]++;
  else a.stats[`${cls}Defeats`]++;
  a.history[key] = hist;
  c.statsRecorded = true;
  return cls;
}

export function createProfile() {
  const profile = {
    version: PROFILE_VERSION,
    unlockedCards: [...INITIAL_UNLOCKED_CARDS],
    ownedCardCounts: INITIAL_DECK.reduce((m, id) =>
      (m[id] = Math.max(m[id] || 0,
        INITIAL_DECK.filter(x => x === id).length), m), {}),
    unlockedLeaders: ['traveler'],
    unlockedLaws: [],
    flags: { midbossFirst: false, finalbossFirst: false, upperCountry: false },
    coins: 20,
    materials: 0, // 絵本の欠片（既存materialsと互換）
    memoryFragments: 0,
    cardLevels: {},
    leaderProgress: { traveler: { exp: 0 }, 'doll-girl': { exp: 0 }, 'magic-girl': { exp: 0 }, roselia: { exp: 0 } },
    countryProgress: { toy: emptyCountryStats(), magic: emptyCountryStats(), moonshadow: emptyCountryStats() },
    difficultyProgress: emptyDifficultyProgress(), // Phase 39
    constellation: { toy: emptyCountryConstellation(), magic: emptyCountryConstellation(), moonshadow: emptyCountryConstellation() },
    library: emptyLibraryProgress(),
    claimedRewards: [],
    unlockedOutfits: ['traveler-default', 'doll-girl-default', 'doll-girl-maid', 'magic-girl-default', 'roselia-default'],
    selectedOutfit: { traveler: 'traveler-default', 'doll-girl': 'doll-girl-default', 'magic-girl': 'magic-girl-default', roselia: 'roselia-default' },
    restRoom: emptyRestRoomProgress(),
    ticketOffice: emptyTicketOfficeProgress(),
    ticketPost: emptyTicketPostProgress(),
    legacyUnknown: false,
    skip: emptySkipProgress(true), // 新規は補填対象なし
    auto: emptyAutoProgress(),
    beta02DeckMigration: true, // 新規は初期25枚に補完分を含む（二重取得防止）
    deck: [...INITIAL_DECK],
    leaderId: 'traveler',
    lawId: null,
    lawGuideShown: {},
    lawGuidePending: null,
    tutorial: emptyTutorial('undecided'), // Phase 09.1 新規は案内選択から
  };
  syncLibraryCollection(profile);
  ensureDeckRoom(profile);
  ensureTicketOffice(profile);
  ensureTicketPost(profile); // ピンクの切符 初期配布（新規・一度だけ）
  return profile;
}
// 旧形式オブジェクト（テスト・旧UI）が渡されても新規項目を初期値で補う
export function ensureProfileFields(profile) {
  ensureTutorial(profile); // Phase 09.1（進行済み旧セーブは legacy で強制しない）
  ensureAffection(profile);
  if (!profile.lawGuideShown || typeof profile.lawGuideShown !== 'object' ||
      Array.isArray(profile.lawGuideShown)) profile.lawGuideShown = {};
  if (profile.lawGuidePending === undefined) profile.lawGuidePending = null;
  if (profile.memoryFragments === undefined) profile.memoryFragments = 0;
  if (!profile.cardLevels) profile.cardLevels = {};
  if (!profile.leaderProgress) profile.leaderProgress = {};
  for (const id of PLAYER_LEADER_IDS)
    if (!profile.leaderProgress[id]) profile.leaderProgress[id] = { exp: 0 };
  if (!profile.countryProgress) profile.countryProgress = { toy: emptyCountryStats() };
  if (!profile.countryProgress.toy) profile.countryProgress.toy = emptyCountryStats();
  // Phase 26: 旧セーブへ魔法の国進捗を初期値で補完（履歴は捏造しない）
  if (!profile.countryProgress.magic)
    profile.countryProgress.magic = emptyCountryStats();
  // Phase 48: 旧セーブへ月影の国進捗を初期値で補完（履歴は捏造しない）
  if (!profile.countryProgress.moonshadow)
    profile.countryProgress.moonshadow = emptyCountryStats();
  // Phase 39: Expert/Lunatic統計と難易度出現・解放・選択状態を補完
  for (const cid of ['toy', 'magic', 'moonshadow'])
    for (const diff of DIFFICULTY_IDS)
      if (!profile.countryProgress[cid][diff])
        profile.countryProgress[cid][diff] = emptyDiffStats();
  ensureDifficultyProgress(profile);
  if (!profile.claimedRewards) profile.claimedRewards = [];
  if (!profile.unlockedOutfits)
    profile.unlockedOutfits = ['traveler-default', 'doll-girl-default', 'doll-girl-maid'];
  if (!profile.unlockedOutfits.includes('magic-girl-default'))
    profile.unlockedOutfits.push('magic-girl-default');
  if (!profile.unlockedOutfits.includes('roselia-default'))
    profile.unlockedOutfits.push('roselia-default');
  if (!profile.selectedOutfit)
    profile.selectedOutfit = { traveler: 'traveler-default', 'doll-girl': 'doll-girl-default' };
  if (!profile.selectedOutfit['magic-girl'])
    profile.selectedOutfit['magic-girl'] = 'magic-girl-default';
  if (!profile.selectedOutfit.roselia)
    profile.selectedOutfit.roselia = 'roselia-default';
  // 好感度衣装（Rank50/100）: 到達済みなら解放を反映（旧セーブ移行含む）
  syncBondRewardOutfits(profile);
  // Phase 44 難易度クリア報酬衣装: クリア済みなら解放を反映（旧セーブ移行含む）
  syncDifficultyRewardOutfits(profile);
  if (profile.legacyUnknown === undefined) profile.legacyUnknown = false;
  if (!profile.constellation) profile.constellation = { toy: emptyCountryConstellation(), magic: emptyCountryConstellation(), moonshadow: emptyCountryConstellation() };
  for (const countryId of Object.keys(CONSTELLATION_DEFS)) {
    if (!profile.constellation[countryId])
      profile.constellation[countryId] = emptyCountryConstellation();
    for (const diff of ['normal', 'hard']) {
      const prog = profile.constellation[countryId][diff];
      if (!prog) profile.constellation[countryId][diff] = emptyConstellationProgress();
      else {
        if (!prog.stars) prog.stars = {};
        if (!prog.counts) prog.counts = {};
        if (!prog.milestones) prog.milestones = { half: false, full: false };
        if (!prog.rewardsClaimed) prog.rewardsClaimed = {};
      }
    }
  }
  if (!profile.library) profile.library = emptyLibraryProgress();
  const lib = profile.library;
  if (!Array.isArray(lib.encounteredEnemies)) lib.encounteredEnemies = [];
  if (!Array.isArray(lib.experiencedEvents)) lib.experiencedEvents = [];
  if (!lib.countries) lib.countries = {};
  for (const book of LIBRARY_BOOKS.filter(b => b.faction)) {
    if (!lib.countries[book.bookId])
      lib.countries[book.bookId] = { achieved: {}, claimed: {}, achievedAt: {} };
    const c = lib.countries[book.bookId];
    if (!c.achieved) c.achieved = {};
    if (!c.claimed) c.claimed = {};
    if (!c.achievedAt) c.achievedAt = {};
  }
  if (!lib.total) lib.total = { achieved: {}, claimed: {}, achievedAt: {} };
  if (!lib.total.achieved) lib.total.achieved = {};
  if (!lib.total.claimed) lib.total.claimed = {};
  if (!lib.total.achievedAt) lib.total.achievedAt = {};
  if (!Array.isArray(lib.unlockedCosmetics)) lib.unlockedCosmetics = [];
  if (!Array.isArray(lib.pendingCompleteFx)) lib.pendingCompleteFx = [];
  ensureSkipProgress(profile);
  ensureAutoProgress(profile);
  ensureOwnedCardCounts(profile);
  // 既存の入手済みカード・初回フラグを収集実績へ反映する（捏造はしない）
  syncLibraryCollection(profile);
  // Phase 26: 魔法Normalクリア記録がある旧/DEVセーブはリーダー・法則解放を同期
  if ((profile.countryProgress?.magic?.normal?.clears || 0) >= 1) {
    if (Array.isArray(profile.unlockedLeaders) &&
        !profile.unlockedLeaders.includes('magic-girl'))
      profile.unlockedLeaders.push('magic-girl');
    if (Array.isArray(profile.unlockedLaws) &&
        !profile.unlockedLaws.includes(MAGIC_LAW_ID))
      profile.unlockedLaws.push(MAGIC_LAW_ID);
  }
  // Phase 48: 月影Normalクリア記録がある旧/DEVセーブはロゼリア解放を同期
  if ((profile.countryProgress?.moonshadow?.normal?.clears || 0) >= 1 &&
      Array.isArray(profile.unlockedLeaders) &&
      !profile.unlockedLeaders.includes('roselia'))
    profile.unlockedLeaders.push('roselia');
  ensureDeckRoom(profile);
  ensureRestRoom(profile);
  ensureTicketOffice(profile);
  ensureTicketPost(profile);
  return profile;
}
// Phase 26 旧セーブ補完（新規項目のみ。破損・改変項目は修復せず検証で拒否）
export function ensurePhase26Fields(profile) {
  if (!isPlainObject(profile)) return profile;
  // Phase 39: 旧セーブへExpert/Lunatic統計・難易度状態を初期値補完
  // （クリア履歴は捏造しない。出現・解放は既存クリア記録から導出）
  if (isPlainObject(profile.countryProgress))
    for (const cid of ['toy', 'magic', 'moonshadow'])
      if (isPlainObject(profile.countryProgress[cid]))
        for (const diff of DIFFICULTY_IDS)
          if (!profile.countryProgress[cid][diff])
            profile.countryProgress[cid][diff] = emptyDiffStats();
  ensureDifficultyProgress(profile);
  if (isPlainObject(profile.leaderProgress) &&
      !profile.leaderProgress['magic-girl'])
    profile.leaderProgress['magic-girl'] = { exp: 0 };
  if (isPlainObject(profile.countryProgress) &&
      !profile.countryProgress.magic)
    profile.countryProgress.magic = emptyCountryStats();
  if (isPlainObject(profile.countryProgress) &&
      !profile.countryProgress.moonshadow)
    profile.countryProgress.moonshadow = emptyCountryStats();
  if (isPlainObject(profile.constellation) && !profile.constellation.magic)
    profile.constellation.magic = emptyCountryConstellation();
  if (isPlainObject(profile.constellation) &&
      !profile.constellation.moonshadow)
    profile.constellation.moonshadow = emptyCountryConstellation();
  if (isPlainObject(profile.leaderProgress) &&
      !profile.leaderProgress.roselia)
    profile.leaderProgress.roselia = { exp: 0 };
  if (Array.isArray(profile.unlockedOutfits) &&
      !profile.unlockedOutfits.includes('magic-girl-default'))
    profile.unlockedOutfits.push('magic-girl-default');
  if (Array.isArray(profile.unlockedOutfits) &&
      !profile.unlockedOutfits.includes('roselia-default'))
    profile.unlockedOutfits.push('roselia-default');
  if (isPlainObject(profile.selectedOutfit) &&
      !profile.selectedOutfit['magic-girl'])
    profile.selectedOutfit['magic-girl'] = 'magic-girl-default';
  if (isPlainObject(profile.selectedOutfit) &&
      !profile.selectedOutfit.roselia)
    profile.selectedOutfit.roselia = 'roselia-default';
  if ((profile.countryProgress?.magic?.normal?.clears || 0) >= 1) {
    if (Array.isArray(profile.unlockedLeaders) &&
        !profile.unlockedLeaders.includes('magic-girl'))
      profile.unlockedLeaders.push('magic-girl');
    if (Array.isArray(profile.unlockedLaws) &&
        !profile.unlockedLaws.includes(MAGIC_LAW_ID))
      profile.unlockedLaws.push(MAGIC_LAW_ID);
  }
  return profile;
}
export function countryStats(profile, country = 'toy', difficulty = 'normal') {
  ensureProfileFields(profile);
  if (!profile.countryProgress[country]) profile.countryProgress[country] = emptyCountryStats();
  return profile.countryProgress[country][difficulty];
}
export function cardLevelOf(profile, cardId) {
  return profile.cardLevels?.[cardId] ?? 1;
}
export function leaderExpOf(profile, leaderId) {
  return profile.leaderProgress?.[leaderId]?.exp ?? 0;
}
export function leaderLevelOf(profile, leaderId) {
  return leaderLevelFromExp(leaderExpOf(profile, leaderId));
}
export function constellationProgress(profile, country = 'toy', difficulty = 'normal') {
  ensureProfileFields(profile);
  if (!profile.constellation[country])
    profile.constellation[country] = emptyCountryConstellation();
  return profile.constellation[country][difficulty];
}
export function constellationStatus(profile, country = 'toy', difficulty = 'normal') {
  const def = constellationDef(country);
  if (!def) throw new Error(`unknown constellation country: ${country}`);
  const prog = constellationProgress(profile, country, difficulty);
  const total = def.collectiblePositionIds.length;
  const collected = def.collectiblePositionIds.filter(id => prog.stars[id]);
  return {
    country, difficulty, name: def.name,
    collected, count: collected.length, total,
    counts: { ...(prog.counts || {}) },
    rate: total ? collected.length / total : 0,
    milestones: { ...prog.milestones },
    rewards: CONSTELLATION_REWARDS
      .filter(r => !r.difficulty || r.difficulty === difficulty)
      .map(r => ({ ...r, achieved: collected.length / total >= r.rate,
                   claimed: !!prog.rewardsClaimed[r.id] })),
  };
}
// 星の攻略を恒久記録する。旧形式ラン（星座マップ以前）は記録しない
// （過去の攻略履歴を捏造しない）。戻り値はUIの点灯・完成演出用。
export function recordConstellationStar(profile, run, node) {
  if (!run?.map || run.map.kind !== 'constellation') return null;
  const country = run.country || 'toy';
  const difficulty = run.difficulty || 'normal';
  const def = constellationDef(country);
  if (!def || !def.collectiblePositionIds.includes(node.positionId)) return null;
  const before = constellationStatus(profile, country, difficulty);
  const prog = constellationProgress(profile, country, difficulty);
  const newly = !prog.stars[node.positionId];
  if (newly) prog.stars[node.positionId] = true;
  if (!prog.counts) prog.counts = {};
  prog.counts[node.positionId] = (prog.counts[node.positionId] || 0) + 1;
  const after = constellationStatus(profile, country, difficulty);
  const milestonesReached = [];
  if (after.rate >= 0.5 && !prog.milestones.half) {
    prog.milestones.half = true; milestonesReached.push('half');
  }
  if (after.rate >= 1 && !prog.milestones.full) {
    prog.milestones.full = true; milestonesReached.push('full');
  }
  // 段階報酬は達成フラグのみ（報酬量・名称は未確定のため付与しない）。
  // rewardsClaimed は将来の付与時の二重取得防止用に構造だけ用意する。
  return {
    positionId: node.positionId, newly,
    count: after.count, total: after.total, rate: after.rate,
    milestonesReached,
    completedNow: milestonesReached.includes('full'),
    halfNow: milestonesReached.includes('half'),
    before: before.count,
  };
}

// ---------------------------------------------------------------- 記憶書庫
// 収集達成の同期。入手済みユニークカードIDから達成フラグを立て、
// 制作済みの完全収集版表紙だけを実際に解放する。未制作報酬は
// 権利・データ枠のみで、素材・称号は付与しない（二重取得は claimed で防止）。
export function syncLibraryCollection(profile) {
  if (!profile.library) profile.library = emptyLibraryProgress();
  const lib = profile.library;
  const unlocked = profile.unlockedCards || [];
  const newlyAchieved = [];
  for (const book of LIBRARY_BOOKS.filter(b => b.faction)) {
    if (!lib.countries[book.bookId])
      lib.countries[book.bookId] = { achieved: {}, claimed: {}, achievedAt: {} };
    const slot = lib.countries[book.bookId];
    const st = collectionStatusFor(book.bookId, unlocked);
    for (const def of COUNTRY_COLLECTION_REWARDS) {
      if (st.rate >= def.rate && !slot.achieved[def.rewardId]) {
        slot.achieved[def.rewardId] = true;
        slot.achievedAt[def.rewardId] = { count: st.count, total: st.total };
        newlyAchieved.push(`${book.bookId}:${def.rewardId}`);
        if (def.rate >= 1 && book.completeCoverAssetId) {
          const cosmetic = `${book.bookId}:complete-cover`;
          if (!lib.unlockedCosmetics.includes(cosmetic)) {
            lib.unlockedCosmetics.push(cosmetic);
            if (!lib.pendingCompleteFx.includes(book.bookId))
              lib.pendingCompleteFx.push(book.bookId);
          }
        }
      }
    }
  }
  if (!lib.total) lib.total = { achieved: {}, claimed: {}, achievedAt: {} };
  const totalSt = totalCollectionStatus(unlocked);
  for (const def of TOTAL_COLLECTION_REWARDS) {
    if (totalSt.count >= def.count && !lib.total.achieved[def.rewardId]) {
      lib.total.achieved[def.rewardId] = true;
      lib.total.achievedAt[def.rewardId] =
        { count: totalSt.count, total: totalSt.total };
      newlyAchieved.push(`total:${def.rewardId}`);
    }
  }
  // 初回フラグから確実に分かる遭遇のみ補完する（未記録の履歴は捏造しない）
  if (profile.flags?.midbossFirst &&
      !lib.encounteredEnemies.includes('plush-guardian'))
    lib.encounteredEnemies.push('plush-guardian');
  if (profile.flags?.finalbossFirst &&
      !lib.encounteredEnemies.includes('forgotten-doll-girl'))
    lib.encounteredEnemies.push('forgotten-doll-girl');
  return { newlyAchieved };
}
export function libraryStatus(profile) {
  ensureProfileFields(profile);
  const lib = profile.library;
  const books = LIBRARY_BOOKS.map(book => {
    const st = book.faction
      ? collectionStatusFor(book.bookId, profile.unlockedCards)
      : { count: 0, total: 0, rate: 0, collectedIds: [], targetIds: [] };
    const slot = lib.countries[book.bookId] || { achieved: {}, claimed: {} };
    return {
      ...book, ...st,
      // Phase 37: 国解放に連動する絵本は解放状態から locked を導出する
      // （保存フラグは持たない。既存クリア者は移行なしで開ける）。
      locked: book.unlockCountryId
        ? !isCountryUnlocked(profile, book.unlockCountryId)
        : !!book.locked,
      complete: st.total > 0 && st.count >= st.total,
      completeCoverUnlocked: lib.unlockedCosmetics
        .includes(`${book.bookId}:complete-cover`),
      rewards: book.faction ? COUNTRY_COLLECTION_REWARDS.map(def => ({
        ...def, achieved: !!slot.achieved[def.rewardId],
        claimed: !!slot.claimed[def.rewardId] })) : [],
    };
  });
  const totalSt = totalCollectionStatus(profile.unlockedCards);
  return {
    books,
    total: {
      ...totalSt,
      rewards: TOTAL_COLLECTION_REWARDS.map(def => ({
        ...def, achieved: !!lib.total.achieved[def.rewardId],
        claimed: !!lib.total.claimed[def.rewardId] })),
    },
    encounteredEnemies: [...lib.encounteredEnemies],
    experiencedEvents: [...lib.experiencedEvents],
    unlockedCosmetics: [...lib.unlockedCosmetics],
    pendingCompleteFx: [...lib.pendingCompleteFx],
  };
}
// 収集報酬の受領。未制作報酬は権利の記録のみで素材・称号は付与しない。
export function claimLibraryReward(profile, scope, rewardId) {
  ensureProfileFields(profile);
  const lib = profile.library;
  let slot, def;
  if (scope === 'total') {
    slot = lib.total;
    def = TOTAL_COLLECTION_REWARDS.find(r => r.rewardId === rewardId);
  } else {
    const book = LIBRARY_BOOKS.find(b => b.bookId === scope && b.faction);
    if (!book) throw new Error(`unknown library book: ${scope}`);
    slot = lib.countries[scope];
    def = COUNTRY_COLLECTION_REWARDS.find(r => r.rewardId === rewardId);
  }
  if (!def) throw new Error(`unknown collection reward: ${scope}:${rewardId}`);
  if (!slot.achieved[rewardId])
    throw new Error(`collection reward not achieved: ${scope}:${rewardId}`);
  if (slot.claimed[rewardId])
    throw new Error(`collection reward already claimed: ${scope}:${rewardId}`);
  slot.claimed[rewardId] = true;
  const grants = [...(def.grants || [])];
  const cardResults = grants.filter(g => g?.cardId)
    .flatMap(g => grantCards(profile,
      Array.from({ length: g.count || 1 }, () => g.cardId)));
  return { scope, rewardId, name: def.name, status: def.status,
           grants, cardResults };
}
export function recordLibraryEncounter(profile, enemyId) {
  if (!enemyId || !hasId(ENEMY_MAP, enemyId)) return false;
  if (!profile.library) profile.library = emptyLibraryProgress();
  if (profile.library.encounteredEnemies.includes(enemyId)) return false;
  profile.library.encounteredEnemies.push(enemyId);
  return true;
}
export function recordLibraryEvent(profile, eventId) {
  if (!eventId || !hasId(EVENT_MAP, eventId)) return false;
  if (!profile.library) profile.library = emptyLibraryProgress();
  if (profile.library.experiencedEvents.includes(eventId)) return false;
  profile.library.experiencedEvents.push(eventId);
  return true;
}

// ---------------------------------------------------------------- マップ生成
// Phase 03.2: 新規出発は星座型マップ（到着駅＋6段階・15地点・49ルート）。
// 進行中の旧形式ランは従来マップ（legacy）で完了できるよう生成・検証を残す。
const LAYER_TYPES = [
  ['battle', 'event', 'elite'],          // 第1層
  ['chest', 'rest', 'event'],            // 第2層
  ['midboss'],                           // 第3層
  ['rest', 'battle', 'elite', 'event'],  // 第4層
  ['rest', 'chest', 'event'],            // 第5層
  ['finalboss'],                         // 第6層
];
const REQUIRED_TYPES = [
  ['battle', 'event', 'elite'],
  ['chest', 'rest'],
  ['midboss'],
  ['rest'],
  ['rest', 'chest'],
  ['finalboss'],
];
const NODE_KIND = { battle: 'normal', elite: 'elite', midboss: 'midboss', finalboss: 'finalboss' };

function buildLegacyMapOnce(rng, seed) {
  const layerTypeLists = [
    shuffled(rng, ['battle', 'event', 'elite']),
    shuffled(rng, ['chest', 'rest', rng.choice(['event', 'rest', 'chest'])]),
    ['midboss'],
    shuffled(rng, ['rest', 'battle', 'elite', 'event']),
    shuffled(rng, ['rest', 'chest', rng.choice(['event', 'rest', 'chest'])]),
    ['finalboss'],
  ];
  const layers = layerTypeLists.map((types, li) =>
    types.map((type, i) => {
      const node = { id: `L${li + 1}-${i}`, layer: li + 1, type, links: [] };
      if (type === 'battle') node.enemyId = rng.choice(NORMAL_ENEMY_IDS);
      else if (type === 'elite') node.enemyId = rng.choice(ELITE_ENEMY_IDS);
      else if (type === 'midboss') node.enemyId = MIDBOSS_ENEMY_ID;
      else if (type === 'finalboss') node.enemyId = FINALBOSS_ENEMY_ID;
      else if (type === 'event') node.eventId = rng.choice(EVENT_IDS);
      return node;
    }));

  const connect = (from, to, { forceRest = false, all = false } = {}) => {
    const restNode = to.find((n) => n.type === 'rest');
    for (const a of from) {
      const links = new Set();
      if (all) to.forEach((b) => links.add(b.id));
      else {
        // 休憩アクセス保証: 前層の全ノードから休憩ノードへ到達できるようにする
        if (forceRest && restNode) links.add(restNode.id);
        for (const b of to) if (rng.random() < 0.5) links.add(b.id);
        if (links.size === 0) links.add(rng.choice(to).id);
      }
      a.links = [...links];
    }
    // 次層の全ノードに少なくとも1つの流入を保証（到達可能性）
    for (const b of to) {
      if (!from.some((a) => a.links.includes(b.id))) {
        rng.choice(from).links.push(b.id);
      }
    }
    const order = new Map(to.map((n, i) => [n.id, i]));
    for (const a of from) a.links = [...new Set(a.links)].sort((x, y) => order.get(x) - order.get(y));
  };

  connect(layers[0], layers[1], { forceRest: true });
  connect(layers[1], layers[2], { all: true });
  connect(layers[2], layers[3], { all: true });
  connect(layers[3], layers[4], { forceRest: true });
  connect(layers[4], layers[5], { all: true });
  return { seed, layers };
}

export function generateLegacyMap(seed) {
  if (seed == null) throw new Error('generateLegacyMap: seed is required');
  // 検証を通るまで決定的に再試行する（同一シード→同一マップ）
  for (let attempt = 0; attempt < 1000; attempt++) {
    const rng = attempt === 0
      ? new PythonRandom(seed)
      : new PythonRandom(`${seed}#retry${attempt}`);
    const map = buildLegacyMapOnce(rng, seed);
    map.kind = 'legacy';
    if (validateLegacyMap(map).ok) return map;
  }
  throw new Error(`generateLegacyMap: could not generate a valid map for seed ${seed}`);
}

export function validateLegacyMap(map) {
  const errors = [];
  const fail = (msg) => errors.push(msg);
  if (!map || !Array.isArray(map.layers) || map.layers.length !== 6) {
    return { ok: false, errors: ['map.layers must be an array of 6 layers'], hasAvoidBattlePath: false, restAccess: false, restAccessDetail: { beforeMidboss: false, beforeFinalboss: false } };
  }
  const nodes = new Map();
  map.layers.forEach((layer, li) => {
    if (!Array.isArray(layer) || layer.length === 0) { fail(`layer ${li + 1} is empty`); return; }
    for (const node of layer) {
      if (!node || typeof node.id !== 'string') { fail(`layer ${li + 1}: node without id`); continue; }
      if (nodes.has(node.id)) fail(`duplicate node id: ${node.id}`);
      nodes.set(node.id, node);
      if (node.layer !== li + 1) fail(`${node.id}: layer must be ${li + 1}`);
      if (!LAYER_TYPES[li].includes(node.type)) fail(`${node.id}: type ${node.type} not allowed in layer ${li + 1}`);
      if (NODE_KIND[node.type]) {
        const enemy = ENEMY_MAP[node.enemyId];
        if (!enemy) fail(`${node.id}: unknown enemyId ${node.enemyId}`);
        else if (enemy.kind !== NODE_KIND[node.type]) fail(`${node.id}: enemy kind ${enemy.kind} does not match type ${node.type}`);
      }
      if (node.type === 'event' && !hasId(EVENT_MAP, node.eventId)) fail(`${node.id}: unknown eventId ${node.eventId}`);
      if (!Array.isArray(node.links)) fail(`${node.id}: links must be an array`);
    }
    for (const required of REQUIRED_TYPES[li]) {
      if (!layer.some((n) => n && n.type === required)) fail(`layer ${li + 1}: missing required type ${required}`);
    }
    if ((li === 2 || li === 5) && layer.length !== 1) fail(`layer ${li + 1}: boss layer must have exactly 1 node`);
  });
  // リンクは次層のノードのみを指す
  map.layers.forEach((layer, li) => {
    for (const node of layer) {
      if (!Array.isArray(node.links)) continue;
      if (new Set(node.links).size !== node.links.length) fail(`${node.id}: duplicate links`);
      for (const linkId of node.links) {
        const target = nodes.get(linkId);
        if (!target) fail(`${node.id}: link to unknown node ${linkId}`);
        else if (target.layer !== li + 2) fail(`${node.id}: link ${linkId} is not in the next layer`);
      }
      if (li < 5 && node.links.length === 0) fail(`${node.id}: no outgoing links (dead end)`);
      if (li === 5 && node.links.length !== 0) fail(`${node.id}: final layer must not have links`);
    }
  });

  const reachableFrom = (startIds, avoid = () => false) => {
    const seen = new Set();
    const queue = startIds.filter((id) => nodes.has(id) && !avoid(nodes.get(id)));
    while (queue.length) {
      const id = queue.shift();
      if (seen.has(id)) continue;
      seen.add(id);
      for (const next of nodes.get(id).links || []) {
        if (nodes.has(next) && !avoid(nodes.get(next)) && !seen.has(next)) queue.push(next);
      }
    }
    return seen;
  };
  const startIds = (map.layers[0] || []).map((n) => n.id);
  const finalNode = (map.layers[5] || [])[0];
  const reachable = reachableFrom(startIds);
  for (const id of nodes.keys()) {
    if (!reachable.has(id)) fail(`${id}: not reachable from layer 1`);
    if (finalNode && !reachableFrom([id]).has(finalNode.id)) fail(`${id}: cannot reach the final boss`);
  }
  // 全ルートが両ボス必須（中ボスを避けて最終ボスへ到達できない）
  if (finalNode && reachableFrom(startIds, (n) => n.type === 'midboss').has(finalNode.id)) {
    fail('a route reaches the final boss without the midboss');
  }
  const hasAvoidBattlePath = !!finalNode &&
    reachableFrom(startIds, (n) => n.type === 'battle' || n.type === 'elite').has(finalNode.id);
  if (!hasAvoidBattlePath) fail('no route avoids normal/elite battles');
  // 休憩アクセス保証（中ボス前・最終ボス前）
  const canReachRest = (fromLayer, restLayer) =>
    (map.layers[fromLayer] || []).every((node) => {
      const seen = reachableFrom([node.id]);
      return (map.layers[restLayer] || []).some((n) => n.type === 'rest' && seen.has(n.id));
    });
  const restAccessDetail = {
    beforeMidboss: canReachRest(0, 1),
    beforeFinalboss: canReachRest(3, 4),
  };
  const restAccess = restAccessDetail.beforeMidboss && restAccessDetail.beforeFinalboss;
  if (!restAccessDetail.beforeMidboss) fail('some layer-1 node cannot reach a rest node before the midboss');
  if (!restAccessDetail.beforeFinalboss) fail('some layer-4 node cannot reach a rest node before the final boss');

  return { ok: errors.length === 0, errors, hasAvoidBattlePath, restAccess, restAccessDetail };
}


// ---- 星座型マップ（Phase 03.2） ----
// 構造（位置・接続・両ボス）は固定。ランダム12地点のマス内容だけを生成する。
export function enumerateRoutes(map) {
  const nodes = new Map();
  if (map?.arrival) nodes.set(map.arrival.id, map.arrival);
  for (const layer of map?.layers || []) for (const n of layer) nodes.set(n.id, n);
  const start = map?.arrival || (map?.layers?.[0] || [])[0];
  if (!start) return [];
  const routes = [];
  const walk = (node, path) => {
    if (!node.links?.length) { routes.push([...path]); return; }
    for (const id of node.links) {
      const next = nodes.get(id);
      if (next) walk(next, [...path, next]);
    }
  };
  // 到着駅がある場合は到着駅を除いた攻略ルート（6マス）を返す
  if (map.arrival) {
    for (const id of map.arrival.links) {
      const first = nodes.get(id);
      if (first) walk(first, [first]);
    }
  } else {
    for (const first of map.layers[0]) walk(first, [first]);
  }
  return routes;
}

function constellationTypeConstraintsOk(typesByPosition, def) {
  // typesByPosition: positionId -> type（ランダム12地点のみ）
  const counts = {};
  for (const t of Object.values(typesByPosition)) counts[t] = (counts[t] || 0) + 1;
  for (const [type, min] of Object.entries(MAP_GENERATION_CONFIG.minimums))
    if ((counts[type] || 0) < min) return false;
  const typeOf = id => typesByPosition[id] ||
    (id === 'midboss' ? 'midboss' : id === 'finalboss' ? 'finalboss' : 'arrival');
  // すべて同じ種類になる分岐の防止（段階の3地点・各地点の接続先）
  for (const layer of [1, 2, 4, 5]) {
    const triple = def.positions.filter(p => p.layer === layer).map(p => typeOf(p.positionId));
    if (new Set(triple).size === 1) return false;
  }
  for (const pos of def.positions) {
    if (pos.links.length >= 2) {
      const next = pos.links.map(typeOf);
      if (new Set(next).size === 1) return false;
    }
  }
  // ルート条件（構造は固定なので型だけで判定できる）
  const fakeMap = {
    arrival: { id: 'arrival', links: def.positions[0].links },
    layers: [1, 2, 3, 4, 5, 6].map(layer =>
      def.positions.filter(p => p.layer === layer)
        .map(p => ({ id: p.positionId, type: typeOf(p.positionId), links: p.links }))),
  };
  const routes = enumerateRoutes(fakeMap);
  // 強敵を避けて最終ボスまで到達できるルート
  const safeRoutes = routes.filter(r => r.every(n => n.type !== 'elite'));
  if (!safeRoutes.length) return false;
  // 中ボス後に休憩を選択できるルート
  if (!routes.some(r => r.some(n => (n.id.startsWith('s4-') || n.id.startsWith('s5-')) && n.type === 'rest')))
    return false;
  // 安全重視（強敵回避）と報酬重視（強敵または宝箱を含む）の異なるルート
  const rewardRoutes = routes.filter(r => r.some(n => n.type === 'elite' || n.type === 'chest'));
  const key = r => r.map(n => n.id).join('>');
  if (!rewardRoutes.some(r => !safeRoutes.some(s2 => key(s2) === key(r)))) return false;
  return true;
}

// Phase 26 魔法の国マップ: Phase 24ルート仕様 3-3-1-3-1 を
// 既存星座マップ形式（到着駅＋階層）へ写像する。マス位置と敵はランダム、
// 隣接階層は全接続で強敵回避・中ボス前/最終ボス前休憩を保証する。
const ROUTE_33131_DEFS = {
  magic: { layers: MAGIC_ROUTE_LAYERS,
    first: MAGIC_ROUTE_FIRST_LAYER_ENEMIES,
    second: MAGIC_ROUTE_SECOND_LAYER_ENEMIES,
    elite: MAGIC_ROUTE_ELITE_ENEMIES,
    midboss: MAGIC_ROUTE_MIDBOSS_ID, finalboss: MAGIC_ROUTE_FINALBOSS_ID },
  moonshadow: { layers: MOONSHADOW_ROUTE_LAYERS,
    first: MOONSHADOW_ROUTE_FIRST_LAYER_ENEMIES,
    second: MOONSHADOW_ROUTE_SECOND_LAYER_ENEMIES,
    elite: MOONSHADOW_ROUTE_ELITE_ENEMIES,
    midboss: MOONSHADOW_ROUTE_MIDBOSS_ID,
    finalboss: MOONSHADOW_ROUTE_FINALBOSS_ID },
};
function generateMagicMap(seed, def, rng, country = 'magic') {
  const routeDef = ROUTE_33131_DEFS[country];
  const firstEnemies = rng.shuffle([...routeDef.first]);
  const secondEnemy = rng.choice(routeDef.second);
  const typesByLayer = {};
  for (const layerDef of routeDef.layers)
    typesByLayer[layerDef.layer] = rng.shuffle([...layerDef.types]);
  const battleIndex = { 1: 0 };
  const makeNode = pos => {
    const layerDef = routeDef.layers.find(l => l.layer === pos.layer);
    const slotIndex = pos.slot === 'left' ? 0 : pos.slot === 'center' ? 1 : 2;
    const type = pos.layer === 0 ? 'arrival'
      : pos.positionId === 'midboss' ? 'midboss'
      : pos.positionId === 'finalboss' ? 'finalboss'
      : typesByLayer[pos.layer][slotIndex];
    const node = {
      id: pos.positionId, positionId: pos.positionId,
      layer: pos.layer, slot: pos.slot, x: pos.x, y: pos.y,
      type, links: [...pos.links], country,
      themeId: layerDef?.themeId || null,
      backgroundName: layerDef?.backgroundName || null,
    };
    if (type === 'battle' && pos.layer === 1)
      node.enemyId = firstEnemies[battleIndex[1]++];
    else if (type === 'battle') node.enemyId = secondEnemy;
    else if (type === 'elite')
      node.enemyId = rng.choice(routeDef.elite);
    else if (type === 'midboss') node.enemyId = routeDef.midboss;
    else if (type === 'finalboss') node.enemyId = routeDef.finalboss;
    // 正式イベントは未確定のため既存イベント基盤を仮流用する
    else if (type === 'event') node.eventId = rng.choice(EVENT_IDS);
    return node;
  };
  const arrival = makeNode(def.positions[0]);
  const layers = [1, 2, 3, 4, 5].map(layer =>
    def.positions.filter(p => p.layer === layer).map(makeNode));
  const map = {
    kind: 'constellation', country, seed,
    constellation: def.name, arrival, layers,
    structure: '3-3-1-3-1', stepsPerRun: 5,
    generation: { attempts: 1, usedFallback: false },
  };
  const check = validateConstellationMap(map);
  if (!check.ok) throw new Error(`generateMap: invalid map: ${check.errors.join('; ')}`);
  return map;
}

export function generateMap(seed, country = 'toy', config = MAP_GENERATION_CONFIG) {
  if (seed == null) throw new Error('generateMap: seed is required');
  const def = constellationDef(country);
  if (!def) throw new Error(`generateMap: no constellation for country ${country}`);
  const rng = new PythonRandom(`${seed}:constellation:${country}`);
  if (country === 'magic' || country === 'moonshadow')
    return generateMagicMap(seed, def, rng, country);
  const randomPositions = def.positions.filter(p => [1, 2, 4, 5].includes(p.layer));
  let types = null;
  let attempts = 0;
  for (; attempts < config.maxAttempts; attempts++) {
    const candidate = {};
    for (const pos of randomPositions)
      candidate[pos.positionId] = weightedPick(rng, config.weights);
    if (constellationTypeConstraintsOk(candidate, def)) { types = candidate; break; }
  }
  let usedFallback = false;
  if (!types) {
    usedFallback = true;
    types = Object.fromEntries(randomPositions.map((pos, i) =>
      [pos.positionId, config.fallbackTypes[i]]));
    if (!constellationTypeConstraintsOk(types, def))
      throw new Error('generateMap: fallbackTypes do not satisfy the constraints');
  }
  const makeNode = pos => {
    const type = pos.layer === 0 ? 'arrival'
      : pos.positionId === 'midboss' ? 'midboss'
      : pos.positionId === 'finalboss' ? 'finalboss'
      : types[pos.positionId];
    const node = {
      id: pos.positionId, positionId: pos.positionId,
      layer: pos.layer, slot: pos.slot, x: pos.x, y: pos.y,
      type, links: [...pos.links],
    };
    if (type === 'battle') node.enemyId = rng.choice(NORMAL_ENEMY_IDS);
    else if (type === 'elite') node.enemyId = rng.choice(ELITE_ENEMY_IDS);
    else if (type === 'midboss') node.enemyId = MIDBOSS_ENEMY_ID;
    else if (type === 'finalboss') node.enemyId = FINALBOSS_ENEMY_ID;
    else if (type === 'event') node.eventId = rng.choice(EVENT_IDS);
    return node;
  };
  const arrival = makeNode(def.positions[0]);
  const layers = [1, 2, 3, 4, 5, 6].map(layer =>
    def.positions.filter(p => p.layer === layer).map(makeNode));
  const map = {
    kind: 'constellation', country, seed,
    constellation: def.name, arrival, layers,
    generation: { attempts: attempts + (usedFallback ? 0 : 1), usedFallback },
  };
  const check = validateConstellationMap(map);
  if (!check.ok) throw new Error(`generateMap: invalid map: ${check.errors.join('; ')}`);
  return map;
}

// Phase 40: Hardは既存星座の最終ボス地点だけを使う直接対決1戦。
// arrival→finalboss の1ルートとし、通常ルートの地点・接続・報酬経路は
// 変更しない。マップはseedから決定的に再生成でき、改変検証も通常ランと同じ。
export function generateBossMap(seed, country = 'toy', difficulty = 'hard') {
  if (seed == null) throw new Error('generateBossMap: seed is required');
  if (!isPlayableCountryDifficulty(country, difficulty) || difficulty === 'normal')
    throw new Error(`generateBossMap: boss difficulty not playable: ${country}/${difficulty}`);
  const def = constellationDef(country);
  if (!def) throw new Error(`generateBossMap: no constellation for country ${country}`);
  const arrivalPos = def.positions.find(p => p.layer === 0);
  const bossPos = def.positions.find(p => p.positionId === 'finalboss');
  if (!arrivalPos || !bossPos)
    throw new Error(`generateBossMap: final boss position missing for ${country}`);
  const arrival = {
    id: arrivalPos.positionId, positionId: arrivalPos.positionId,
    layer: arrivalPos.layer, slot: arrivalPos.slot,
    x: arrivalPos.x, y: arrivalPos.y, type: 'arrival',
    links: ['finalboss'],
  };
  const boss = {
    id: bossPos.positionId, positionId: bossPos.positionId,
    layer: bossPos.layer, slot: bossPos.slot, x: bossPos.x, y: bossPos.y,
    type: 'finalboss', links: [], enemyId: FINALBOSS_ENEMY_ID,
  };
  const map = {
    kind: 'constellation', mode: 'boss', country, difficulty, seed,
    constellation: def.name, arrival, layers: [[boss]],
    generation: { attempts: 0, usedFallback: false },
  };
  const check = validateConstellationMap(map);
  if (!check.ok) throw new Error(`generateBossMap: invalid map: ${check.errors.join('; ')}`);
  return map;
}
export const isToyHardRun = run =>
  run?.country === 'toy' && run?.difficulty === 'hard';

export function validateConstellationMap(map) {
  const errors = [];
  const fail = msg => errors.push(msg);
  const def = constellationDef(map?.country || 'toy');
  if (!def) return { ok: false, errors: ['unknown constellation country'], routeCount: 0 };
  if (!map || map.kind !== 'constellation') fail('map.kind must be constellation');
  if (map?.mode === 'boss') {
    // Phase 40 Hard直接対決: arrival→finalboss の1戦だけを許可する。
    if (!isPlayableCountryDifficulty(map.country, map.difficulty) ||
        map.difficulty === 'normal')
      fail('boss map country/difficulty is not playable');
    if (map.constellation !== def.name) fail('boss map constellation mismatch');
    const arrivalPos = def.positions.find(p => p.layer === 0);
    const bossPos = def.positions.find(p => p.positionId === 'finalboss');
    const boss = Array.isArray(map.layers) && map.layers.length === 1 &&
      Array.isArray(map.layers[0]) && map.layers[0].length === 1
      ? map.layers[0][0] : null;
    if (!boss) fail('boss map must have exactly one final boss node');
    const checkPos = (node, pos, type) => {
      if (!node || !pos) return;
      if (node.id !== pos.positionId || node.positionId !== pos.positionId)
        fail(`${type} node id/positionId mismatch`);
      if (node.layer !== pos.layer || node.slot !== pos.slot ||
          node.x !== pos.x || node.y !== pos.y)
        fail(`${type} node position mismatch`);
      if (node.type !== type) fail(`${type} node type mismatch`);
    };
    checkPos(map.arrival, arrivalPos, 'arrival');
    checkPos(boss, bossPos, 'finalboss');
    if (JSON.stringify(map.arrival?.links) !== JSON.stringify(['finalboss']))
      fail('boss map arrival must link only to finalboss');
    if (JSON.stringify(boss?.links) !== JSON.stringify([]))
      fail('boss map finalboss must have no outgoing links');
    if (boss?.enemyId !== FINALBOSS_ENEMY_ID)
      fail('boss map enemyId must be the toy final boss');
    const routes = boss ? enumerateRoutes(map) : [];
    if (routes.length !== 1 || routes[0]?.length !== 1 ||
        routes[0][0]?.type !== 'finalboss')
      fail('boss map route must be one final boss battle');
    return { ok: errors.length === 0, errors, routeCount: routes.length,
      hasAvoidBattlePath: false, hasEliteAvoidRoute: false, restAccess: false };
  }
  const expectedLayers = def.structure || [3, 3, 1, 3, 3, 1];
  if (!Array.isArray(map?.layers) ||
      map.layers.length !== expectedLayers.length) {
    return { ok: false,
      errors: [`map.layers must be ${expectedLayers.length} layers`],
      routeCount: 0 };
  }
  map.layers.forEach((layer, i) => {
    if (!Array.isArray(layer) || layer.length !== expectedLayers[i])
      fail(`layer ${i + 1} must have ${expectedLayers[i]} nodes`);
  });
  const all = [map.arrival, ...map.layers.flat()];
  if (all.length !== def.positions.length)
    fail(`total locations must be ${def.positions.length} (got ${all.length})`);
  const byPosition = new Map(def.positions.map(p => [p.positionId, p]));
  const seen = new Set();
  for (const node of all) {
    if (!node || typeof node.id !== 'string') { fail('node without id'); continue; }
    if (seen.has(node.id)) fail(`duplicate node id: ${node.id}`);
    seen.add(node.id);
    const pos = byPosition.get(node.positionId);
    if (!pos) { fail(`${node.id}: unknown positionId ${node.positionId}`); continue; }
    if (node.id !== pos.positionId) fail(`${node.id}: id must equal positionId`);
    if (node.layer !== pos.layer) fail(`${node.id}: layer must be ${pos.layer}`);
    if (node.x !== pos.x || node.y !== pos.y) fail(`${node.id}: position does not match the constellation`);
    if (JSON.stringify(node.links) !== JSON.stringify(pos.links))
      fail(`${node.id}: links do not match the fixed route structure`);
    if (pos.layer === 0 && node.type !== 'arrival') fail('arrival node type must be arrival');
    if (pos.positionId === 'midboss' && node.type !== 'midboss') fail('midboss position must be midboss');
    if (pos.positionId === 'finalboss' && node.type !== 'finalboss') fail('finalboss position must be finalboss');
    const randomLayers = ['magic', 'moonshadow'].includes(map.country) ? [1, 2, 4] : [1, 2, 4, 5];
    if (randomLayers.includes(pos.layer) && !RANDOM_NODE_TYPES.includes(node.type))
      fail(`${node.id}: type ${node.type} is not a random node type`);
    if (NODE_KIND[node.type]) {
      const enemy = ENEMY_MAP[node.enemyId];
      if (!enemy) fail(`${node.id}: unknown enemyId ${node.enemyId}`);
      else if (enemy.kind !== NODE_KIND[node.type])
        fail(`${node.id}: enemy kind ${enemy.kind} does not match type ${node.type}`);
    }
    if (node.type === 'event' && !hasId(EVENT_MAP, node.eventId))
      fail(`${node.id}: unknown eventId ${node.eventId}`);
  }
  for (const id of byPosition.keys()) if (!seen.has(id)) fail(`missing position: ${id}`);
  const routes = enumerateRoutes(map);
  if (map.country === 'magic' || map.country === 'moonshadow') {
    // Phase 26/48 3-3-1-3-1ルート生成条件（魔法・月影共通）
    const routeDef = ROUTE_33131_DEFS[map.country];
    for (const layerDef of routeDef.layers) {
      const layer = map.layers[layerDef.layer - 1] || [];
      const got = layer.map(n => n.type).sort().join(',');
      const want = [...layerDef.types].sort().join(',');
      if (got !== want) fail(`${map.country} layer ${layerDef.layer} types mismatch`);
      for (const node of layer) {
        if (node.themeId !== layerDef.themeId)
          fail(`${node.id}: themeId mismatch`);
        const enemy = node.enemyId ? ENEMY_MAP[node.enemyId] : null;
        if (enemy && enemy.countryId !== map.country)
          fail(`${node.id}: enemy is not a ${map.country} enemy`);
      }
    }
    const l1 = (map.layers[0] || []).filter(n => n.type === 'battle');
    if (l1.some(n => !routeDef.first.includes(n.enemyId)))
      fail(`${map.country} layer1 enemies must be the priority pair`);
    if (new Set(l1.map(n => n.enemyId)).size !== 2)
      fail(`${map.country} layer1 normal enemies must be distinct`);
    const l2 = (map.layers[1] || []).find(n => n.type === 'battle');
    if (!routeDef.second.includes(l2?.enemyId))
      fail(`${map.country} layer2 normal enemy mismatch`);
    if (routes.length !== 27)
      fail(`${map.country} route count must be 27 (got ${routes.length})`);
    for (const route of routes) {
      if (route.length !== 5) fail(`every ${map.country} route must have 5 nodes`);
      if (route[2]?.enemyId !== routeDef.midboss)
        fail(`${map.country} midboss must be fixed`);
      if (route[4]?.enemyId !== routeDef.finalboss)
        fail(`${map.country} final boss must be fixed`);
      const normals = route.filter(n => n.type === 'battle')
        .map(n => n.enemyId);
      for (let i = 1; i < normals.length; i++)
        if (normals[i] === normals[i - 1])
          fail('same normal enemy appears consecutively');
    }
    if (!routes.some(r => r.every(n => n.type !== 'elite')))
      fail(`no ${map.country} route avoids elite battles`);
    if (!routes.some(r => r[1]?.type === 'rest'))
      fail(`no rest choice before ${map.country} midboss`);
    if (!routes.some(r => r[3]?.type === 'rest'))
      fail(`no rest choice before ${map.country} final boss`);
    return { ok: errors.length === 0, errors, routeCount: routes.length,
      hasAvoidBattlePath: false,
      hasEliteAvoidRoute: routes.some(r => r.every(n => n.type !== 'elite')),
      restAccess: true };
  }
  // 生成制約（最低出現・安全ルート・分岐・休憩・安全/報酬ルート）
  const types = Object.fromEntries(map.layers.flat()
    .filter(n => [1, 2, 4, 5].includes(n.layer)).map(n => [n.positionId, n.type]));
  if (Object.keys(types).length === 12 && !constellationTypeConstraintsOk(types, def))
    fail('node type constraints are not satisfied');
  // ルート構造: 49通り・全ルート6マス・両ボス必須・全地点到達可能
  if (routes.length !== 49) fail(`route count must be 49 (got ${routes.length})`);
  for (const route of routes) {
    if (route.length !== 6) fail('every route must have 6 nodes');
    if (route[2]?.type !== 'midboss') fail('every route must pass the midboss at step 3');
    if (route[5]?.type !== 'finalboss') fail('every route must end at the final boss');
  }
  const onSomeRoute = new Set(routes.flatMap(r => r.map(n => n.id)));
  for (const id of def.collectiblePositionIds)
    if (!onSomeRoute.has(id)) fail(`${id}: not on any route (unreachable)`);
  const hasEliteAvoidRoute = routes.some(r => r.every(n => n.type !== 'elite'));
  if (!hasEliteAvoidRoute) fail('no route avoids elite battles');
  return {
    ok: errors.length === 0, errors, routeCount: routes.length,
    hasAvoidBattlePath: routes.some(r =>
      r.every(n => n.type !== 'battle' && n.type !== 'elite')),
    hasEliteAvoidRoute,
    restAccess: routes.some(r =>
      r.some(n => (n.id.startsWith('s4-') || n.id.startsWith('s5-')) && n.type === 'rest')),
  };
}

export function validateMap(map) {
  if (map?.kind === 'constellation') return validateConstellationMap(map);
  return validateLegacyMap(map);
}

// 簡易経路方策（バランス評価・補助用）。prefer: 'avoid' | 'battle'
export function planRoute(map, { prefer = 'avoid' } = {}) {
  // 全ルートを評価して方策スコア最大のルートを選ぶ（貪欲で強敵に詰まらない）
  const score = prefer === 'battle'
    ? { elite: 10, battle: 5, chest: 3, event: 1, rest: 0, midboss: 0, finalboss: 0 }
    : { elite: -100, battle: -10, chest: 2, event: 3, rest: 4, midboss: 0, finalboss: 0 };
  const routes = enumerateRoutes(map);
  if (!routes.length) return [];
  let best = routes[0], bestScore = -Infinity;
  for (const route of routes) {
    const total = route.reduce((sum, n) => sum + (score[n.type] ?? 0), 0);
    if (total > bestScore) { bestScore = total; best = route; }
  }
  return best;
}
export const simulateRunPolicy = (map, policy = 'avoid') =>
  planRoute(map, { prefer: policy }).map((n) => n.id);

// ---------------------------------------------------------------- ラン作成・進行
export function createRun(profile, { seed, leaderId, lawId, country = 'toy', difficulty = 'normal', controlMode = 'manual', autoSettings = null } = {}) {
  ensureProfileFields(profile);
  if (!isPlayableCountryDifficulty(country, difficulty))
    throw new Error(`country/difficulty not playable: ${country}/${difficulty}（未実装の国・難易度は出発不可）`);
  if (!difficultyStatus(profile, country, difficulty)?.canDepart)
    throw new Error(`difficulty not unlocked: ${country}/${difficulty}（前難易度の初回クリアが必要）`);
  if (!isCountryUnlocked(profile, country))
    throw new Error(`country not unlocked: ${country}（おもちゃの国Normalクリアで解放）`);
  if (!isRouteUnlocked(profile, country))
    throw new Error(`route not unlocked: ${country}（切符売り場で路線解放が必要）`);
  if (controlMode === 'auto') {
    const unlock = autoUnlockStatus(profile, country, difficulty);
    if (!unlock.unlocked)
      throw new Error(`auto play is locked: ${country}/${difficulty}（手動1回クリアで解放）`);
  } else if (controlMode !== 'manual') {
    throw new Error(`unknown controlMode: ${controlMode}`);
  }
  const chosenLeader = leaderId ?? profile.leaderId ?? 'traveler';
  if (!hasId(PLAYER_LEADERS, chosenLeader)) throw new Error(`unknown leaderId: ${chosenLeader}`);
  if (!profile.unlockedLeaders.includes(chosenLeader)) {
    throw new Error(`leader not unlocked: ${chosenLeader}`);
  }
  // 出発デッキは選択リーダーの選択中保存デッキ。互換ミラーとの不一致は改変として拒否する
  const selectedDeck = getSelectedSavedDeck(profile, chosenLeader);
  // Phase 06.3: 法則は使用保存デッキの装備を出発時スナップショットとして参照。
  // 明示指定（テスト・デバッグ）時のみ上書きできる。
  const chosenLaw = lawId === undefined ? (selectedDeck?.lawId ?? null) : lawId;
  if (chosenLaw !== null) {
    if (!hasId(WORLD_LAWS, chosenLaw)) throw new Error(`unknown lawId: ${chosenLaw}`);
    if (!profile.unlockedLaws.includes(chosenLaw)) throw new Error(`law not unlocked: ${chosenLaw}`);
  }
  if (!selectedDeck)
    throw new Error(`invalid profile deck: no saved deck for ${chosenLeader}`);
  const departureDeck = expandDeckCards(selectedDeck.cards);
  if (chosenLeader === profile.leaderId &&
      !sameDeckCounts(profile.deck, departureDeck))
    throw new Error('invalid profile deck: deck mirror does not match selected saved deck');
  const deckCheck = validateDeckEdit(profile, departureDeck);
  if (!deckCheck.ok) throw new Error(`invalid profile deck: ${deckCheck.errors.join('; ')}`);
  const runSeed = seed ?? Math.floor(Math.random() * 1_000_000_000);
  // 出発時スナップショット: ラン中はこのLvで固定（新規解放カードはLv1）
  const leaderExp = leaderExpOf(profile, chosenLeader);
  const leaderLevel = leaderLevelFromExp(leaderExp);
  const growthSnapshot = {
    cardLevels: Object.fromEntries(Object.entries(profile.cardLevels)
      .filter(([id, lv]) => profile.unlockedCards.includes(id) && lv > 1)),
    leaderId: chosenLeader, leaderLevel, leaderExp,
    deckId: selectedDeck.deckId, deckName: selectedDeck.name,
    lawId: chosenLaw,
  };
  const baseMaxHp = resolveLeader(chosenLeader, leaderLevel).maxHp;
  // Phase 06.5: 開始時の攻略条件を記録（途中切替では変更しない。
  // 再挑戦・次回出発画面の初期設定として復元する）
  recordLastDeparture(profile, {
    controlMode, country, difficulty, leaderId: chosenLeader,
    deckId: selectedDeck.deckId,
    settings: autoSettings || profile.auto?.settings,
  });
  return {
    version: RUN_VERSION,
    seed: runSeed,
    country,
    difficulty,
    growthSnapshot,
    map: difficulty === 'normal'
      ? generateMap(runSeed, country)
      : generateBossMap(runSeed, country, difficulty),
    position: null,
    visited: [],
    settled: {},
    hp: baseMaxHp,
    maxHp: baseMaxHp,
    baseMaxHp,
    deck: [...departureDeck],
    leaderId: chosenLeader,
    lawId: chosenLaw,
    blessings: [],
    curses: [],
    tempBuffs: {},
    status: 'active',
    returnReason: null,
    history: [],
    rewardsLog: [],
    giftLog: [], // Phase 06.5 獲得贈り物（終了画面表示用）
    affectionLog: [], // Phase 06.5 好感度獲得（終了画面表示用）
    coinsEarned: 0,
    materialsEarned: 0,
    eventStates: {},
    pendingExchanges: [],
    prepNodeId: null,
    earned: { coins: 0, fragments: 0, memory: 0, exp: 0 },
    control: emptyRunControl(controlMode, autoSettings || profile.auto?.settings),
    returnFinished: false,
  };
}

export function getNode(run, nodeId) {
  if (run.map.arrival && nodeId === run.map.arrival.id) return run.map.arrival;
  const node = run.map.layers.flat().find((n) => n.id === nodeId);
  if (!node) throw new Error(`unknown nodeId: ${nodeId}`);
  return node;
}

function resolveNode(run, nodeOrId) {
  return typeof nodeOrId === 'string' ? getNode(run, nodeOrId) : getNode(run, nodeOrId.id);
}

export function availableNodes(run) {
  if (run.status !== 'active') return [];
  const candidates = run.position === null
    ? run.map.layers[0]
    : getNode(run, run.position).links.map((id) => getNode(run, id));
  return candidates.filter((n) => !run.visited.includes(n.id) && !run.settled[n.id]);
}

// マップ情報の公開範囲（Phase 03.2）:
// 星座全体・接続・マス種類・ボス情報は開始時から公開。通常敵・強敵の
// 名称と能力は隣接時（選択可能／現在地／攻略済み）、イベント詳細は到着時
// （攻略済み）、宝箱の中身は開封時（攻略済み）にのみ公開する。
export function nodePublicInfo(run, nodeOrId) {
  const node = resolveNode(run, nodeOrId);
  const adjacent = run.position === node.id || run.visited.includes(node.id) ||
    availableNodes(run).some(n => n.id === node.id);
  const settled = !!run.settled[node.id];
  const info = {
    nodeId: node.id, positionId: node.positionId || null,
    layer: node.layer, type: node.type, links: [...(node.links || [])],
    adjacent, settled,
    enemy: null, event: null, chestContents: null,
  };
  if (NODE_KIND[node.type]) {
    const enemy = getEnemy(node.enemyId);
    const boss = node.type === 'midboss' || node.type === 'finalboss';
    if (boss || adjacent) {
      const hardBoss = isToyHardRun(run) && node.type === 'finalboss';
      const pub = hardBoss ? TOY_HARD_BOSS_PUBLIC_INFO
        : BOSS_PUBLIC_INFO[node.enemyId] || {};
      info.enemy = {
        enemyId: enemy.enemyId,
        name: hardBoss ? TOY_HARD_BOSS.name : enemy.name,
        kind: enemy.kind,
        maxHp: hardBoss ? TOY_HARD_BOSS.maxHp : enemy.maxHp,
        awakenedName: hardBoss ? TOY_HARD_BOSS.awakenedName : null,
        awakenedMaxHp: hardBoss ? TOY_HARD_BOSS.awakenedMaxHp : null,
        appearance: hardBoss ? { ...TOY_HARD_BOSS.appearance } : null,
        tactics: pub.tactics || enemy.text || null,
        abilities: pub.abilities?.length ? pub.abilities
          : ['敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚する（1ターン最大1回。除外は破壊扱いにしない）'], 
        publicCards: boss ? (pub.publicCards || []) : [],
        hints: boss ? (pub.hints || []) : [],
      };
    }
  }
  if (node.type === 'event' && settled) {
    const event = EVENT_MAP[node.eventId];
    info.event = { eventId: event.eventId, name: event.name };
  }
  if (node.type === 'chest' && settled)
    info.chestContents = [...(run.settled[node.id].rewards || [])];
  return info;
}

function assertNodePlayable(run, node, types) {
  if (run.status !== 'active') throw new Error(`run is not active (status: ${run.status})`);
  if (!types.includes(node.type)) {
    throw new Error(`node ${node.id} is ${node.type}, expected ${types.join('/')}`);
  }
  if (run.settled[node.id]) throw new Error(`node ${node.id} is already settled`);
  const available = availableNodes(run).some((n) => n.id === node.id);
  if (!available && run.position !== node.id) {
    throw new Error(`node ${node.id} is not currently available`);
  }
}

function settleNode(run, node, record) {
  run.settled[node.id] = record;
  if (!run.visited.includes(node.id)) run.visited.push(node.id);
  run.position = node.id;
}

// ---------------------------------------------------------------- 報酬抽選
// Phase 27: 魔法の国報酬はおもちゃの国準拠で枚数・金貨・素材・EXP等は同数、
// カードは魔法の国カードのみ（無属性・おもちゃ混入なし）。
// UR枠は mgc_ur01（toy_u07相当）、中ボス固定 mgc_sr01 と限定11種・生成専用は
// 通常抽選に含めない。
const REWARD_POOL = [...CARD_POOL, ...MAGIC_REWARD_POOL, ...MOONSHADOW_REWARD_POOL];
function drawOneCard(table, rng, factionOverride = null, excluded = [],
                     country = 'toy') {
  // 1) レア度を先に決定
  const rarity = weightedPick(rng, table.rarity);
  // 2) 同レア度の有効所属に限って所属の重みを正規化（例: URは無属性プールが空なので国固有のみ）
  const factionWeights = factionOverride
    ? { [factionOverride]: 1 }
    : { ...table.faction };
  if (!factionOverride && (country === 'magic' || country === 'moonshadow')) {
    // Phase 27/48: 魔法・月影は所属比によらずその国のカードのみ
    // （月影報酬は既存国準拠の暫定。限定6種は含めない）
    for (const f of Object.keys(factionWeights)) delete factionWeights[f];
    factionWeights[country] = 100;
  } else if (!factionOverride && country !== 'toy' &&
      factionWeights.toy !== undefined) {
    factionWeights[country] = factionWeights.toy;
    delete factionWeights.toy;
  }
  for (const faction of Object.keys(factionWeights)) {
    const pool = REWARD_POOL.filter((c) => c.rarity === rarity && c.faction === faction && !excluded.includes(c.cardId));
    if (pool.length === 0) delete factionWeights[faction];
  }
  if (Object.keys(factionWeights).length === 0) {
    throw new Error(`reward pool is empty for rarity ${rarity}`);
  }
  const faction = weightedPick(rng, factionWeights);
  const pool = REWARD_POOL.filter((c) => c.rarity === rarity && c.faction === faction && !excluded.includes(c.cardId));
  const index = typeof rng.randbelow === 'function'
    ? rng.randbelow(pool.length)
    : Math.floor(rng.random() * pool.length);
  return pool[index].cardId;
}

// kind: 'normal' | 'elite' | 'midboss' | 'finalboss' | 'chest'（'battle'はnormal扱い）
// opts: { extra: 追加枚数, faction: 所属固定, country: 冒険中の国 }
export function drawRewards(kind, rng, opts = {}) {
  const base = kind === 'chest' ? CHEST_TABLE : REWARD_TABLE[kind === 'battle' ? 'normal' : kind];
  if (!base) throw new Error(`unknown reward kind: ${kind}`);
  // Phase 06.1: オートは最初から専用テーブル（N/Rのみ・限定除外）。
  // 枚数・所属比は通常テーブルと同一で、金貨・素材・EXPも同量。
  const table = opts.auto
    ? { ...base, rarity: AUTO_CONFIG.rewardRarity[kind === 'battle' ? 'normal' : kind] }
    : base;
  if (!table.rarity) throw new Error(`unknown auto reward kind: ${kind}`);
  const random = normalizeRng(rng);
  const count = table.count + (opts.extra || 0);
  const excluded = opts.auto ? AUTO_CONFIG.excludedCardIds : [];
  return Array.from({ length: count },
    () => drawOneCard(table, random, opts.faction || null, excluded,
      opts.country || 'toy'));
}

export function grantCards(profile, cardIds) {
  if (!Array.isArray(cardIds)) throw new Error('grantCards: cardIds must be an array');
  for (const cardId of cardIds) {
    if (TOKEN_IDS.includes(cardId)) throw new Error(`token cannot be granted: ${cardId}`);
    if (!hasId(CARD_META, cardId)) throw new Error(`unknown cardId: ${cardId}`);
  }
  ensureOwnedCardCounts(profile);
  const results = cardIds.map((cardId) => {
    const ownedBefore = profile.ownedCardCounts[cardId] || 0;
    if (ownedBefore >= CARD_OWNED_MAX) {
      const materials = DUPLICATE_MATERIALS[CARD_META[cardId].rarity];
      profile.materials += materials;
      return { cardId, isNew: false, materials, ownedBefore,
               ownedAfter: ownedBefore, converted: true, kind: 'converted',
               copyNumber: null };
    }
    const ownedAfter = ownedBefore + 1;
    profile.ownedCardCounts[cardId] = ownedAfter;
    if (!profile.unlockedCards.includes(cardId))
      profile.unlockedCards.push(cardId);
    return { cardId, isNew: ownedBefore === 0, materials: 0, ownedBefore,
             ownedAfter, converted: false,
             kind: ownedAfter === 1 ? 'new'
               : ownedAfter === 2 ? 'second' : 'third',
             copyNumber: ownedAfter };
  });
  // 入手のたびに書庫の収集達成を同期する（2枚目以降では種類数は変わらない）
  syncLibraryCollection(profile);
  return results;
}
// 入手のたびに書庫の収集達成を同期する（重複入手では種類数は変わらない）


function grantAndLog(profile, run, cardIds, source) {
  const results = grantCards(profile, cardIds);
  for (const r of results) {
    run.materialsEarned += r.materials;
    if (run.earned) run.earned.fragments += r.materials;
    run.rewardsLog.push({ source, ...r });
  }
  return results;
}

function gainCoins(profile, run, amount) {
  profile.coins += amount;
  if (amount > 0) { run.coinsEarned += amount; if (run.earned) run.earned.coins += amount; }
}
// 資源・経験値の付与（確定時に1回だけ。settled/claimedで二重防止）
function gainFragments(profile, run, amount) {
  if (!amount) return 0;
  profile.materials += amount;
  if (run) { run.materialsEarned += amount; if (run.earned) run.earned.fragments += amount; }
  return amount;
}
function gainMemory(profile, run, amount) {
  if (!amount) return 0;
  ensureProfileFields(profile);
  profile.memoryFragments += amount;
  if (run?.earned) run.earned.memory += amount;
  return amount;
}
export function grantLeaderExp(profile, run, leaderId, amount, source = '') {
  ensureProfileFields(profile);
  if (!PLAYER_LEADER_IDS.includes(leaderId)) throw new Error(`unknown leaderId: ${leaderId}`);
  if (!Number.isInteger(amount) || amount < 0) throw new Error(`exp amount invalid: ${amount}`);
  const before = leaderExpOf(profile, leaderId);
  const beforeLevel = leaderLevelFromExp(before);
  const after = Math.min(LEADER_MAX_EXP, before + amount);
  profile.leaderProgress[leaderId].exp = after;
  const gained = after - before;
  if (run?.earned && gained) run.earned.exp += gained;
  const afterLevel = leaderLevelFromExp(after);
  // 成長段階（Lv10/20/30）到達後の会話をキューへ積む
  if (LEVEL_MILESTONES.some(lv => beforeLevel < lv && lv <= afterLevel))
    queueConversation(profile, 'level-milestone', leaderId);
  return { leaderId, source, amount: gained, requested: amount,
           beforeLevel, afterLevel, exp: after };
}
function conditionSatisfied(profile, cond) {
  if (cond.type === 'countryClears')
    return countryStats(profile, cond.country, cond.difficulty).clears >= cond.count;
  if (cond.type === 'eliteWins') {
    const total = Object.values(profile.countryProgress)
      .reduce((sum, c) => sum + (c.normal?.eliteWins || 0) + (c.hard?.eliteWins || 0), 0);
    return total >= cond.count;
  }
  return false;
}
export function conditionRewardStatus(profile) {
  ensureProfileFields(profile);
  return CONDITION_REWARDS.map(def => ({
    ...def,
    claimed: profile.claimedRewards.includes(def.id),
    satisfied: conditionSatisfied(profile, def.condition),
  }));
}
function checkConditionRewards(profile, run) {
  ensureProfileFields(profile);
  const granted = [];
  for (const def of CONDITION_REWARDS) {
    if (profile.claimedRewards.includes(def.id)) continue;
    if (!conditionSatisfied(profile, def.condition)) continue;
    profile.claimedRewards.push(def.id);
    const entry = { id: def.id, name: def.name, description: def.description };
    if (def.reward.cardId) {
      const [r] = grantAndLog(profile, run, [def.reward.cardId], `condition:${def.id}`);
      entry.cardId = def.reward.cardId; entry.isNew = r.isNew; entry.materials = r.materials;
      entry.kind = r.kind; entry.ownedBefore = r.ownedBefore; entry.ownedAfter = r.ownedAfter; entry.converted = r.converted;
    }
    if (def.reward.fragments) entry.fragments = gainFragments(profile, run, def.reward.fragments);
    if (def.reward.memory) entry.memory = gainMemory(profile, run, def.reward.memory);
    granted.push(entry);
  }
  return granted;
}
function makeExchangeOffers(run, node, cardIds) {
  if (!['elite', 'midboss', 'chest'].includes(node.type)) return [];
  const offers = cardIds.map((cardId, i) => ({
    id: `${node.id}:${i}`, nodeId: node.id, sourceType: node.type,
    cardId, used: false, skipped: false, replacedCardId: null,
  }));
  run.pendingExchanges.push(...offers);
  return offers;
}
export function pendingExchangeOffers(run) {
  return (run.pendingExchanges || []).filter(o => !o.used && !o.skipped);
}

// Phase 06.6: 冒険中デッキ変更を出発時の保存デッキへ反映する。
// 対象は growthSnapshot.deckId のデッキのみ（旧ランは選択中デッキへ
// フォールバック）。デッキ名・世界法則・代表カード・他デッキは不変。
// 冒険中限定の強化・祝福・呪いは run 側のみで引き継がない。
export function syncRunDeckToSavedDeck(profile, run, nextDeck) {
  ensureDeckRoom(profile);
  const deckId = run.growthSnapshot?.deckId;
  let deck = deckId ? getSavedDeck(profile, deckId) : null;
  if (!deck) deck = getSelectedSavedDeck(profile, run.leaderId);
  if (!deck || deck.leaderId !== run.leaderId) return null;
  deck.cards = deckCardCounts(nextDeck);
  if (profile.deckRoom.selectedDeckIdByLeader[profile.leaderId] === deck.deckId &&
      deck.leaderId === profile.leaderId)
    profile.deck = expandDeckCards(deck.cards);
  return deck;
}
// 即時交換: 1報酬枠につき1枚まで。スキップ可。素材取得は交換有無で変わらない。
export function applyExchange(profile, run, offerId, deckIndex = null) {
  ensureProfileFields(profile);
  if (run.status !== 'active') throw new Error(`run is not active (status: ${run.status})`);
  const offer = (run.pendingExchanges || []).find(o => o.id === offerId);
  if (!offer) throw new Error(`unknown exchange offer: ${offerId}`);
  if (offer.used || offer.skipped) throw new Error(`exchange offer already resolved: ${offerId}`);
  if (deckIndex === null) {
    offer.skipped = true;
    run.history.push({ type: 'exchange', nodeId: offer.nodeId, cardId: offer.cardId, skipped: true });
    return { offer: clone(offer), deck: [...run.deck] };
  }
  if (!Number.isInteger(deckIndex) || deckIndex < 0 || deckIndex >= run.deck.length)
    throw new Error(`deckIndex out of range: ${deckIndex}`);
  const nextDeck = [...run.deck];
  const replaced = nextDeck[deckIndex];
  nextDeck[deckIndex] = offer.cardId;
  const check = validateDeckEdit(profile, nextDeck, run.deck.length);
  if (!check.ok) throw new Error(`invalid deck after exchange: ${check.errors.join('; ')}`);
  run.deck = nextDeck;
  syncRunDeckToSavedDeck(profile, run, nextDeck);
  offer.used = true;
  offer.replacedCardId = replaced;
  run.history.push({ type: 'exchange', nodeId: offer.nodeId, cardId: offer.cardId, replacedCardId: replaced });
  return { offer: clone(offer), deck: [...run.deck] };
}
// Phase 05.4: カード獲得時の自由デッキ編集で即時交換枠を確定する。
// 報酬カード自体は獲得時点でプロフィールへ付与済み。編集確定と枠消費を
// 同時に行い、キャンセル・再読込では枠が未消費のまま残る（二重取得なし）。
export function applyExchangeDeckEdit(profile, run, offerId, newDeck) {
  ensureProfileFields(profile);
  if (run.status !== 'active') throw new Error(`run is not active (status: ${run.status})`);
  const offer = (run.pendingExchanges || []).find(o => o.id === offerId);
  if (!offer) throw new Error(`unknown exchange offer: ${offerId}`);
  if (offer.used || offer.skipped) throw new Error(`exchange offer already resolved: ${offerId}`);
  const check = validateDeckEdit(profile, newDeck, run.deck.length);
  if (!check.ok) throw new Error(`invalid deck after exchange edit: ${check.errors.join('; ')}`);
  run.deck = [...newDeck];
  syncRunDeckToSavedDeck(profile, run, run.deck);
  offer.used = true;
  offer.replacedCardId = null;
  offer.deckEdited = true;
  run.history.push({ type: 'exchange', nodeId: offer.nodeId,
    cardId: offer.cardId, deckEdited: true });
  return { offer: clone(offer), deck: [...run.deck] };
}
// ボス直前準備（追加マスではない。回復・報酬なし。戻る操作でシード/HPは不変）
export function openBossPrep(run, nodeId) {
  const node = resolveNode(run, nodeId);
  assertNodePlayable(run, node, ['midboss', 'finalboss']);
  run.prepNodeId = node.id;
  return node;
}
export function closeBossPrep(run) {
  run.prepNodeId = null;
}
export function bossPrepDeckEdit(profile, run, newDeck) {
  if (!run.prepNodeId) throw new Error('boss prep is not open');
  const check = validateDeckEdit(profile, newDeck, run.deck.length);
  if (!check.ok) throw new Error(`invalid deck: ${check.errors.join('; ')}`);
  run.deck = [...newDeck];
  syncRunDeckToSavedDeck(profile, run, run.deck);
  return { deck: [...run.deck] };
}
// カード恒久強化（駅のみ。ラン中・未解放・上限・素材不足は拒否し、失敗時は無変更）
export function upgradeCard(profile, cardId, run = null) {
  ensureProfileFields(profile);
  if (run && run.status === 'active') throw new Error('cannot upgrade cards during a run');
  if (TOKEN_IDS.includes(cardId)) throw new Error(`token cannot be upgraded: ${cardId}`);
  if (!hasId(CARD_META, cardId)) throw new Error(`unknown cardId: ${cardId}`);
  if (!profile.unlockedCards.includes(cardId)) throw new Error(`card not unlocked: ${cardId}`);
  const level = cardLevelOf(profile, cardId);
  if (level >= CARD_MAX_LEVEL) throw new Error(`card already at max level: ${cardId}`);
  const cost = cardUpgradeCost(cardId, level);
  if (profile.materials < cost)
    throw new Error(`not enough fragments: need ${cost}, have ${profile.materials}`);
  profile.materials -= cost;
  profile.cardLevels[cardId] = level + 1;
  return { cardId, fromLevel: level, toLevel: level + 1, cost,
           materials: profile.materials,
           before: resolveCard(cardId, level), after: resolveCard(cardId, level + 1) };
}
// 指定Lvまでの一括強化（Phase 03.3A 工房）。全条件を検証してから
// 素材消費とLv反映をまとめて行うため、途中まで消費されることはない。
// 費用は既存の各レベル費用（cardUpgradeCost）の合計で、テーブルは変更しない。
export function upgradeCardTo(profile, cardId, targetLevel, run = null) {
  ensureProfileFields(profile);
  if (run && run.status === 'active') throw new Error('cannot upgrade cards during a run');
  if (TOKEN_IDS.includes(cardId)) throw new Error(`token cannot be upgraded: ${cardId}`);
  if (!hasId(CARD_META, cardId)) throw new Error(`unknown cardId: ${cardId}`);
  if (!profile.unlockedCards.includes(cardId)) throw new Error(`card not unlocked: ${cardId}`);
  const level = cardLevelOf(profile, cardId);
  if (level >= CARD_MAX_LEVEL) throw new Error(`card already at max level: ${cardId}`);
  if (!Number.isInteger(targetLevel) || targetLevel <= level || targetLevel > CARD_MAX_LEVEL)
    throw new Error(`invalid target level: ${targetLevel} (current ${level}, max ${CARD_MAX_LEVEL})`);
  const stepCosts = [];
  let cost = 0;
  for (let lv = level; lv < targetLevel; lv++) {
    const c = cardUpgradeCost(cardId, lv);
    if (c === null) throw new Error(`no upgrade cost for ${cardId} Lv${lv}`);
    stepCosts.push(c); cost += c;
  }
  if (profile.materials < cost)
    throw new Error(`not enough fragments: need ${cost}, have ${profile.materials}`);
  const before = resolveCard(cardId, level);
  const after = resolveCard(cardId, targetLevel);
  profile.materials -= cost;
  profile.cardLevels[cardId] = targetLevel;
  return { cardId, fromLevel: level, toLevel: targetLevel, cost, stepCosts,
           materials: profile.materials, before, after };
}
// 記憶の欠片でEXP付与（未解放・最大Lv不可。過剰消費は必要分に切り上げる）
export function useMemoryFragments(profile, leaderId, count = null) {
  ensureProfileFields(profile);
  if (!PLAYER_LEADER_IDS.includes(leaderId)) throw new Error(`unknown leaderId: ${leaderId}`);
  if (!profile.unlockedLeaders.includes(leaderId)) throw new Error(`leader not unlocked: ${leaderId}`);
  const exp = leaderExpOf(profile, leaderId);
  if (exp >= LEADER_MAX_EXP) throw new Error(`leader already at max level: ${leaderId}`);
  const remaining = LEADER_MAX_EXP - exp;
  const maxUseful = Math.ceil(remaining / MEMORY_FRAGMENT_EXP);
  const want = count === null
    ? Math.min(maxUseful, Math.ceil((leaderExpProgress(exp).expToNext ?? remaining) / MEMORY_FRAGMENT_EXP))
    : count;
  if (!Number.isInteger(want) || want < 1) throw new Error(`count must be a positive integer: ${count}`);
  const consumed = Math.min(want, maxUseful);
  if (profile.memoryFragments < consumed)
    throw new Error(`not enough memory fragments: need ${consumed}, have ${profile.memoryFragments}`);
  profile.memoryFragments -= consumed;
  const granted = grantLeaderExp(profile, null, leaderId, consumed * MEMORY_FRAGMENT_EXP, 'memory-fragments');
  return { leaderId, consumed, memoryFragments: profile.memoryFragments, ...granted };
}
// Phase 44: 難易度クリア報酬衣装の解放同期。条件は衣装マスターの
// unlockCondition（difficulty-clear）で汎用判定し、国・難易度別の
// 完全手動クリア記録（countryProgress.clears。オート/併用では増えない）
// が1以上なら解放する。Phase 44以前にHardをクリア済みの旧セーブも
// 次回読み込みで反映され、既解放は剥奪しない。戻り値は新規解放ID一覧。
export function outfitUnlockConditionSatisfied(profile, outfit) {
  const cond = outfit?.unlockCondition;
  if (!cond || cond.type !== 'difficulty-clear') return false;
  return (profile?.countryProgress?.[cond.countryId]?.[cond.difficulty]
    ?.clears || 0) >= 1;
}
export function syncDifficultyRewardOutfits(profile) {
  const newly = [];
  if (!profile || !Array.isArray(profile.unlockedOutfits)) return newly;
  for (const outfit of OUTFITS) {
    if (!outfitUnlockConditionSatisfied(profile, outfit)) continue;
    if (!profile.unlockedOutfits.includes(outfit.outfitId)) {
      profile.unlockedOutfits.push(outfit.outfitId);
      newly.push(outfit.outfitId);
    }
  }
  return newly;
}
export function selectOutfit(profile, leaderId, outfitId, opts = {}) {
  ensureProfileFields(profile);
  const outfit = OUTFITS.find(o => o.outfitId === outfitId);
  if (!outfit) throw new Error(`unknown outfitId: ${outfitId}`);
  if (outfit.leaderId !== leaderId) throw new Error(`outfit ${outfitId} is not for ${leaderId}`);
  if (!profile.unlockedLeaders.includes(leaderId)) throw new Error(`leader not unlocked: ${leaderId}`);
  // Phase 45: 検証版のみ opts.allowLockedOutfitSelection で未解放衣装の
  // 着せ替え確認を許可する（解放済みにはしない）。通常版はopts空で拒否。
  if (!profile.unlockedOutfits.includes(outfitId) &&
      !opts.allowLockedOutfitSelection)
    throw new Error(`outfit not unlocked: ${outfitId}`);
  const changed = profile.selectedOutfit[leaderId] !== outfitId;
  profile.selectedOutfit[leaderId] = outfitId;
  if (changed) queueConversation(profile, 'outfit-change', leaderId);
  return { leaderId, outfitId, changed };
}

// ---------------------------------------------------------------- 戦闘完了
export function completeBattle(profile, run, nodeId, { winner, endHp } = {}) {
  ensureProfileFields(profile);
  const node = resolveNode(run, nodeId);
  assertNodePlayable(run, node, ['battle', 'elite', 'midboss', 'finalboss']);
  if (!['player', 'enemy', 'draw'].includes(winner)) {
    throw new Error(`winner must be 'player' | 'enemy' | 'draw' (got ${winner})`);
  }
  const kind = NODE_KIND[node.type];
  const control = ensureRunControl(run);
  const battleClass = battleControlClass(run, node.id);
  const manualBattle = battleClass === 'manual';
  const fullManualRun = !control.usedAuto;
  const rewardBefore = rewardSnapshot(profile, run);
  const finalHp = endHp ?? run.hp;
  if (!Number.isFinite(finalHp)) throw new Error(`endHp must be a number (got ${endHp})`);

  if (winner !== 'player') {
    // 敗北・引き分けは帰還。取得済み報酬は保持し、未討伐報酬は与えない。
    run.hp = Math.max(0, Math.min(run.maxHp, Math.trunc(finalHp)));
    run.status = 'returned';
    run.returnReason = winner === 'draw' ? 'draw' : 'defeat';
    for (const o of run.pendingExchanges || []) if (!o.used) o.skipped = true;
    run.prepNodeId = null;
    if (manualBattle) recordLibraryEncounter(profile, node.enemyId);
    recordNodeControl(run, node.id, !manualBattle);
    control.currentBattle = null;
    ensureAutoProgress(profile).stats[manualBattle ? 'manualBattles' : 'autoBattles']++;
    settleNode(run, node, { type: 'battle', winner, rewards: [], coins: 0, controlMode: battleClass });
    run.history.push({ nodeId: node.id, type: 'battle', enemyId: node.enemyId, winner, controlMode: battleClass });
    return { rewards: [], coins: 0, materials: 0, fragments: 0, memoryFragments: 0, exp: null, conditionRewards: [], exchangeOffers: [], fixedRewards: [], constellation: null, skipTickets: null, controlMode: battleClass, adventureClass: runControlClass(run), runStatus: run.status, hp: run.hp };
  }

  if (finalHp <= 0) throw new Error('endHp must be positive on victory');
  run.hp = Math.max(1, Math.min(run.maxHp, Math.trunc(finalHp)));
  // 祝福「ぬいぐるみの安心感」: 勝利時HP+3
  if (run.blessings.includes('plush-comfort')) {
    run.hp = Math.min(run.maxHp, run.hp + 3);
  }

  // Phase 41: Hard最終ボス報酬は当面Normal最終ボス報酬の2倍
  // （カード枚数・金貨・絵本/記憶の欠片・EXP。初回固定報酬・衣装は後回し。
  // 回想切符・贈り物抽選・好感度・条件達成報酬・呪い由来の追加分は既存の
  // 別系統として倍率対象外）。
  const rewardMultiplier = node.type === 'finalboss' &&
    (run.difficulty || 'normal') === 'hard' ? HARD_REWARD_MULTIPLIER : 1;
  const curseExtra = run.curses.includes('broken-windup') ? 1 : 0;
  const extra = curseExtra +
    REWARD_TABLE[kind].count * (rewardMultiplier - 1);
  const cardIds = drawRewards(kind, deriveRng(run, 'reward', node.id), { extra, auto: !manualBattle, country: run.country || 'toy' });
  const rewards = grantAndLog(profile, run, cardIds, `battle:${node.id}`);
  let materials = rewards.reduce((s, r) => s + r.materials, 0);
  // 呪い「破れたぬいぐるみ」: 各勝利で素材+10
  if (run.curses.includes('torn-plush')) {
    materials += gainFragments(profile, run, 10);
  }
  // 追加基礎報酬（絵本の欠片・記憶の欠片。重複変換・金貨とは別）
  const resource = BATTLE_RESOURCE_REWARDS[kind];
  const baseFragments = gainFragments(profile, run,
    resource.fragments * rewardMultiplier);
  materials += baseFragments;
  let memoryGained = gainMemory(profile, run,
    resource.memory * rewardMultiplier);
  // 金貨（呪い「終わらない片付け」で+3。呪い分は倍率対象外）
  const coins = REWARD_TABLE[kind].coins * rewardMultiplier +
    (run.curses.includes('endless-cleanup') ? 3 : 0);
  gainCoins(profile, run, coins);

  // 中ボス撃破報酬 toy_u08（Phase 04.2: 初回限定を廃止。撃破のたびに
  // 共通の獲得処理を通り、2・3枚目と所持上限変換も通常どおり処理する。
  // 二重付与は settled（同一ノードの再完了不可）で防止する。
  // flags.midbossFirst は「初回討伐済み」の記録として維持する）
  const fixedRewards = [];
  const runCountry = run.country || 'toy';
  const isDifficultyFirstClear = node.type === 'finalboss' && fullManualRun &&
    !countryStats(profile, runCountry, run.difficulty || 'normal').firstClear;
  // リーダー・法則・初回贈り物はNormal初回報酬。Hard初回で再付与しない。
  const isFirstClear = isDifficultyFirstClear &&
    (run.difficulty || 'normal') === 'normal';
  if (node.type === 'midboss' && manualBattle &&
      (runCountry === 'toy' || runCountry === 'magic')) {
    // Phase 27: 魔法中ボス固定報酬 mgc_sr01（toy_u08相当・撃破のたび）
    const fixedCardId = runCountry === 'magic'
      ? MAGIC_MIDBOSS_REWARD_CARD_ID : LIMITED_CARD_ID;
    const firstMidboss = runCountry === 'toy' ? !profile.flags.midbossFirst : false;
    if (runCountry === 'toy') profile.flags.midbossFirst = true;
    const [granted] = grantAndLog(profile, run, [fixedCardId], 'boss:midboss-reward');
    materials += granted.materials;
    fixedRewards.push({ type: 'card', cardId: fixedCardId, isNew: granted.isNew, materials: granted.materials, kind: granted.kind, ownedBefore: granted.ownedBefore, ownedAfter: granted.ownedAfter, converted: granted.converted, firstTime: firstMidboss, repeatable: true });
  }
  if (node.type === 'finalboss' && isFirstClear && runCountry === 'toy') {
    profile.flags.finalbossFirst = true;
    profile.flags.upperCountry = true;
    if (!profile.unlockedLeaders.includes(FINALBOSS_LEADER_ID)) {
      profile.unlockedLeaders.push(FINALBOSS_LEADER_ID);
      ensureDeckRoom(profile); // 解放リーダーの初期保存枠を用意する
    }
    if (!profile.unlockedLaws.includes(FINALBOSS_LAW_ID)) {
      profile.unlockedLaws.push(FINALBOSS_LAW_ID);
      // 初回解放案内は帰還後に一度だけ表示する。全デッキへ自動装備しない。
      if (!profile.lawGuideShown?.[FINALBOSS_LAW_ID])
        profile.lawGuidePending = FINALBOSS_LAW_ID;
    }
    queueConversation(profile, 'leader-unlocked', FINALBOSS_LEADER_ID);
    fixedRewards.push({ type: 'leader', leaderId: FINALBOSS_LEADER_ID });
    fixedRewards.push({ type: 'law', lawId: FINALBOSS_LAW_ID });
    fixedRewards.push({ type: 'flag', flag: 'upperCountry' });
  }
  if (node.type === 'finalboss' && isFirstClear && runCountry === 'magic') {
    // Phase 26: 魔法Normal初回完全手動クリアで魔法リーダーと
    // 世界法則「尽きない探求」を解放する。Phase 27で正式化した固定報酬
    // mgc_ur01（最終ボスUR枠抽選対象でもある）を付与する。
    if (!profile.unlockedLeaders.includes('magic-girl')) {
      profile.unlockedLeaders.push('magic-girl');
      ensureDeckRoom(profile);
    }
    const [lawId] = unlockLawForCountryClear(profile, 'magic',
      run.difficulty || 'normal');
    const [granted] = grantAndLog(profile, run,
      [MAGIC_BOSS_REWARD_CARD.cardId], 'boss:magic-finalboss-reward');
    materials += granted.materials;
    fixedRewards.push({ type: 'leader', leaderId: 'magic-girl' });
    if (lawId) fixedRewards.push({ type: 'law', lawId });
    fixedRewards.push({ type: 'card', cardId: MAGIC_BOSS_REWARD_CARD.cardId,
      isNew: granted.isNew, materials: granted.materials,
      kind: granted.kind, ownedBefore: granted.ownedBefore,
      ownedAfter: granted.ownedAfter, converted: granted.converted,
      firstTime: true, repeatable: false });
  }

  if (node.type === 'finalboss' && isFirstClear && runCountry === 'moonshadow') {
    // Phase 48: 月影Normal初回完全手動クリアでロゼリアを解放する。
    // 世界法則・固定報酬カードは未確定のため独断で作らない。
    if (!profile.unlockedLeaders.includes('roselia')) {
      profile.unlockedLeaders.push('roselia');
      ensureDeckRoom(profile);
    }
    fixedRewards.push({ type: 'leader', leaderId: 'roselia' });
  }

  // 統計・攻略ボーナス・経験値・条件達成報酬・即時交換候補
  const stats = countryStats(profile, run.country || 'toy', run.difficulty || 'normal');
  if (manualBattle) {
    stats.battlesWon += 1;
    if (node.type === 'elite') stats.eliteWins += 1;
    if (node.type === 'midboss') stats.midbossWins += 1;
  }
  const autoStats = ensureAutoProgress(profile).stats;
  autoStats[manualBattle ? 'manualBattles' : 'autoBattles']++;
  autoStats[manualBattle ? 'manualBattleWins' : 'autoBattleWins']++;
  let expAmount = resource.exp * rewardMultiplier;
  let skipTickets = null;
  if (node.type === 'finalboss') {
    // Phase 06/06.1 回想の切符: 冒険全体が完全手動の成功時のみ
    // 初回30枚、以降10枚。オート/併用では配布せず取得状態も進めない。
    // 判定は国・難易度別の取得フラグ（補填済み既存プレイヤーは以降分）。
    if (fullManualRun) {
      ensureSkipProgress(profile);
      const countryId = run.country || 'toy';
      const difficulty = run.difficulty || 'normal';
      profile.skip.firstGrantClaimed[countryId] ||= { normal: false, hard: false };
      const firstGrant = !profile.skip.firstGrantClaimed[countryId][difficulty];
      const amount = firstGrant
        ? SKIP_CONFIG.ticketGrant.firstClear
        : SKIP_CONFIG.ticketGrant.repeatClear;
      profile.skip.firstGrantClaimed[countryId][difficulty] = true;
      profile.skip.tickets += amount;
      skipTickets = { amount, firstGrant, balance: profile.skip.tickets };
      const wasFirstClear = !stats.firstClear;
      stats.clears += 1;
      stats.firstClear = true;
      // Phase 39: 初回クリアで次難易度が出現する場合は演出pendingを積む。
      // 演出実行は保存成功後（UI側）で、ここでは状態遷移のみ。
      if (wasFirstClear)
        recordDifficultyFirstClear(profile, countryId, difficulty,
          `difficulty-new:${countryId}:${difficulty}:${run.seed}`);
      // Phase 44: 難易度クリア報酬衣装（Hard=黒薔薇のドレス等）を
      // 初回完全手動クリアの固定報酬として解放・表示する。
      for (const outfitId of syncDifficultyRewardOutfits(profile))
        fixedRewards.push({ type: 'outfit', outfitId,
          name: OUTFITS.find(o => o.outfitId === outfitId)?.name });
    }
    materials += gainFragments(profile, run,
      CLEAR_BONUS.fragments * rewardMultiplier);
    memoryGained += gainMemory(profile, run,
      CLEAR_BONUS.memory * rewardMultiplier);
    expAmount += (CLEAR_BONUS.exp +
      (isDifficultyFirstClear ? FIRST_CLEAR_EXP_BONUS : 0)) *
      rewardMultiplier;
    run.status = 'cleared';
    run.returnReason = 'cleared';
    if (fullManualRun) queueConversation(profile, 'country-clear', run.leaderId);
    for (const o of run.pendingExchanges || []) if (!o.used) o.skipped = true;
  }
  const exp = grantLeaderExp(profile, run, run.leaderId, expAmount, `battle:${node.id}`);
  const exchangeOffers = manualBattle ? makeExchangeOffers(run, node, cardIds) : [];
  const conditionRewards = manualBattle ? checkConditionRewards(profile, run) : [];
  materials += conditionRewards.reduce((sum, r) => sum + (r.fragments || 0) + (r.materials || 0), 0);
  memoryGained += conditionRewards.reduce((sum, r) => sum + (r.memory || 0), 0);
  // Phase 06.3/06.5 好感度: 対象リーダー・手動戦闘のみ戦闘加算。
  // クリア加算は冒険終了確定時に完全手動+50、オート/混合+15。
  // 冒険開始だけでは獲得不可。回想の旅は対象外。
  // 判定は冒険全体（fullManualRun）のため、最後の一手だけ手動に
  // しても完全手動扱いにはならない。
  let affection = null;
  if (isAffectionTarget(run.leaderId)) {
    const A = AFFECTION_CONFIG.awards;
    let pts = 0;
    if (manualBattle)
      pts += { battle: A.battleNormal, elite: A.battleElite,
        midboss: A.battleMidboss }[node.type] || 0;
    if (node.type === 'finalboss')
      pts += fullManualRun ? A.clearManual : A.clearAutoOrMixed;
    if (pts) affection = addAffection(profile, run.leaderId, pts,
      node.type === 'finalboss' ? 'clear' : `battle:${node.type}`);
  }
  if (affection) {
    if (!Array.isArray(run.affectionLog)) run.affectionLog = [];
    run.affectionLog.push({ ...affection, nodeId: node.id,
      clear: node.type === 'finalboss' });
  }
  // Phase 06.5 贈り物追加抽選（複数当選可・専用乱数・加入前でも獲得可）。
  // 戦闘単位の完全手動判定（manualBattle）を使うため、途中切替で
  // 高レア制限は回避できない。オート解決はNのみ。
  const giftTable = { battle: 'battleNormal', elite: 'battleElite',
    finalboss: 'battleFinalboss' }[node.type];
  const giftRng = deriveRng(run, 'gift', node.id);
  const giftDrops = giftTable
    ? rollGiftDrops(profile, giftTable, manualBattle,
        () => giftRng.random()) : [];
  // 初回手動クリア特典: 忘れられた思い出100%×1（一度のみ・手動のみ）
  if (isFirstClear && runCountry === 'toy')
    giftDrops.push(grantGiftCommon(profile, FIRST_CLEAR_GIFT.giftId,
      FIRST_CLEAR_GIFT.count, 'first-clear'));
  const giftDrop = giftDrops[0] || null;
  if (giftDrops.length) {
    if (!Array.isArray(run.giftLog)) run.giftLog = [];
    run.giftLog.push(...giftDrops.map(d => ({ ...d, nodeId: node.id })));
  }
  for (const d of giftDrops) fixedRewards.push({ type: 'gift', ...d });
  if (affection) fixedRewards.push({ type: 'affection', ...affection });
  run.prepNodeId = null;
  if (manualBattle) recordLibraryEncounter(profile, node.enemyId);
  const constellation = manualBattle ? recordConstellationStar(profile, run, node) : null;
  recordNodeControl(run, node.id, !manualBattle);
  control.currentBattle = null;
  if (!manualBattle) recordAutoRewardStats(profile, run, rewardBefore, rewards);
  settleNode(run, node, { type: 'battle', winner, rewards: cardIds, coins, fixedRewards: clone(fixedRewards), controlMode: battleClass });
  run.history.push({ nodeId: node.id, type: 'battle', enemyId: node.enemyId, winner, coins, rewards: cardIds, controlMode: battleClass });
  return { rewards, coins, materials, fragments: materials, baseFragments,
           memoryFragments: memoryGained, exp, conditionRewards,
           exchangeOffers: clone(exchangeOffers), fixedRewards, constellation, skipTickets,
           affection, giftDrop, giftDrops,
           controlMode: battleClass, adventureClass: runControlClass(run),
           autoRestricted: !manualBattle,
           runStatus: run.status, hp: run.hp };
}

// ---------------------------------------------------------------- 宝箱
export function openChest(profile, run, nodeId) {
  ensureProfileFields(profile);
  const node = resolveNode(run, nodeId);
  assertNodePlayable(run, node, ['chest']);
  const control = ensureRunControl(run);
  const autoNode = control.mode === 'auto';
  if (autoNode) markRunAutoUsed(run, node.id);
  const rewardBefore = rewardSnapshot(profile, run);
  const cardIds = drawRewards('chest', deriveRng(run, 'chest', node.id), { auto: autoNode, country: run.country || 'toy' });
  const rewards = grantAndLog(profile, run, cardIds, `chest:${node.id}`);
  const baseFragments = gainFragments(profile, run, CHEST_RESOURCE_REWARD.fragments);
  const memoryGained = gainMemory(profile, run, CHEST_RESOURCE_REWARD.memory);
  const exchangeOffers = autoNode ? [] : makeExchangeOffers(run, node, cardIds);
  const materials = rewards.reduce((sum, r) => sum + r.materials, 0) + baseFragments;
  const constellation = autoNode ? null : recordConstellationStar(profile, run, node);
  const chestGiftRng = deriveRng(run, 'gift', node.id);
  const giftDrops = rollGiftDrops(profile, 'chest', !autoNode,
    () => chestGiftRng.random());
  const giftDrop = giftDrops[0] || null;
  if (giftDrops.length) {
    if (!Array.isArray(run.giftLog)) run.giftLog = [];
    run.giftLog.push(...giftDrops.map(d => ({ ...d, nodeId: node.id })));
  }
  recordNodeControl(run, node.id, autoNode);
  if (autoNode) recordAutoRewardStats(profile, run, rewardBefore, rewards);
  settleNode(run, node, { type: 'chest', rewards: cardIds, controlMode: autoNode ? 'auto' : 'manual' });
  run.history.push({ nodeId: node.id, type: 'chest', rewards: cardIds, controlMode: autoNode ? 'auto' : 'manual' });
  return { cardIds, rewards, materials, fragments: materials, baseFragments,
           memoryFragments: memoryGained, exchangeOffers: clone(exchangeOffers),
           constellation, giftDrop, giftDrops, controlMode: autoNode ? 'auto' : 'manual',
           adventureClass: runControlClass(run),
           runStatus: run.status, hp: run.hp };
}

// ---------------------------------------------------------------- イベント
// イベント状態はシード＋ノードIDから決定的に導出する（保存検証でも再生成して照合する）
function buildEventState(seed, node) {
  const country = node.country || 'toy';
  const rng = new PythonRandom(`${seed}:event:${node.id}`);
  const boxContents = shuffled(rng, ['card', 'blessing', 'curse']);
  return {
    nodeId: node.id,
    eventId: node.eventId,
    boxes: boxContents.map((contents, index) => ({
      index,
      contents,
      ...(contents === 'card' ? { cardId: drawRewards('chest', rng, { country })[0] } : {}),
    })),
    blessingCandidates: shuffled(rng, BLESSINGS.map((b) => b.id)),
    curseCandidates: shuffled(rng, CURSES.map((c) => c.id)),
    buffCandidates: shuffled(rng, TEMP_BUFFS.map((b) => b.id)),
    inviteCardId: drawRewards('chest', rng, { faction: country, country })[0],
    teaOutcome: rng.random() < 0.5 ? 'blessing' : 'curse',
  };
}

export function getEventState(run, nodeOrId) {
  const node = resolveNode(run, nodeOrId);
  if (node.type !== 'event') throw new Error(`node ${node.id} is not an event node`);
  if (run.eventStates[node.id]) return run.eventStates[node.id];
  // ノード確定時にシードから事前生成して固定（再読み込みでリロールなし）
  const state = buildEventState(run.seed, node);
  run.eventStates[node.id] = state;
  return state;
}

function addBlessing(run, blessingId) {
  if (!run.blessings.includes(blessingId)) run.blessings.push(blessingId);
}

function addCurse(run, curseId) {
  if (run.curses.includes(curseId)) return;
  run.curses.push(curseId);
  if (curseId === 'torn-plush') {
    // ラン中最大HP-5（下限1、現在HPは新上限以下に丸める）
    run.maxHp = Math.max(1, run.maxHp - 5);
    run.hp = Math.min(run.hp, run.maxHp);
  }
}

export function applyEventChoice(profile, run, nodeId, choiceId, opts = {}) {
  ensureProfileFields(profile);
  const node = resolveNode(run, nodeId);
  assertNodePlayable(run, node, ['event']);
  const event = EVENT_MAP[node.eventId];
  if (!event.choices.some((c) => c.id === choiceId)) {
    throw new Error(`unknown choice ${choiceId} for event ${node.eventId}`);
  }
  const state = getEventState(run, node);
  const control = ensureRunControl(run);
  const autoNode = control.mode === 'auto';
  const rewardBefore = rewardSnapshot(profile, run);

  // 副作用の前に検証する（費用不足・不正な対象はノードを消費せず拒否）
  const paidHeal = choiceId === 'heal' && (node.eventId === 'repair-shop' || node.eventId === 'toy-train-stop');
  if (paidHeal && profile.coins < 5) {
    throw new Error(`not enough coins: need 5, have ${profile.coins}`);
  }
  let buffId = null;
  if (choiceId === 'buff') {
    if (opts.buffId != null) {
      if (!hasId(TEMP_BUFF_MAP, opts.buffId)) throw new Error(`unknown buffId: ${opts.buffId}`);
      if (run.tempBuffs[opts.buffId]) throw new Error(`temp buff already owned: ${opts.buffId}`);
      buffId = opts.buffId;
    } else {
      buffId = state.buffCandidates.find((id) => !run.tempBuffs[id]) || null;
    }
    if (buffId && opts.targetCardId != null) {
      const meta = hasId(CARD_META, opts.targetCardId) ? CARD_META[opts.targetCardId] : null;
      if (!meta || !run.deck.includes(opts.targetCardId)) {
        throw new Error(`temp buff target must be a card in the run deck: ${opts.targetCardId}`);
      }
      if (TEMP_BUFF_MAP[buffId].targetKind === 'unit' && meta.kind !== 'unit') {
        throw new Error(`temp buff ${buffId} requires a unit card target: ${opts.targetCardId}`);
      }
    }
  }

  const coinsBefore = profile.coins;
  const hpBefore = run.hp;
  const result = {
    ok: true, nodeId: node.id, eventId: node.eventId, choiceId,
    message: '', coinsDelta: 0, hpDelta: 0,
    blessingId: null, curseId: null, tempBuff: null,
    rewards: [], alternative: null, runStatus: run.status,
  };
  const heal = (amount) => { run.hp = Math.min(run.maxHp, run.hp + amount); };
  const gainBlessing = () => {
    const id = state.blessingCandidates.find((b) => !run.blessings.includes(b));
    if (!id) { // 候補なしは代替金貨
      gainCoins(profile, run, ALTERNATIVE_COINS);
      result.alternative = 'coins';
      result.message = `得られる祝福がなかったため、金貨${ALTERNATIVE_COINS}を得た。`;
      return;
    }
    addBlessing(run, id);
    result.blessingId = id;
    result.message = `祝福「${BLESSING_MAP[id].name}」を得た。`;
  };
  const gainCurse = ({ alternativeCoins = ALTERNATIVE_COINS } = {}) => {
    const id = state.curseCandidates.find((c) => !run.curses.includes(c));
    if (!id) {
      if (alternativeCoins > 0) {
        gainCoins(profile, run, alternativeCoins);
        result.alternative = 'coins';
        result.message = `受ける呪いがなかったため、金貨${alternativeCoins}を得た。`;
      }
      return;
    }
    addCurse(run, id);
    result.curseId = id;
    result.message = `呪い「${CURSE_MAP[id].name}」を受けた。`;
  };
  const gainBuff = () => {
    if (!buffId || opts.targetCardId == null) {
      // 候補なし・対象なしは代替金貨（強化は消費しない）
      gainCoins(profile, run, ALTERNATIVE_COINS);
      result.alternative = 'coins';
      result.message = `一時強化の対象がなかったため、金貨${ALTERNATIVE_COINS}を得た。`;
      return;
    }
    run.tempBuffs[buffId] = opts.targetCardId;
    result.tempBuff = { buffId, targetCardId: opts.targetCardId };
    result.message = `一時強化「${TEMP_BUFF_MAP[buffId].name}」を対象カードに付与した。`;
  };

  if (autoNode) markRunAutoUsed(run, node.id);
  // オート解決では事前生成カード（SR含む可能性）を使わず、専用テーブルで
  // 別シード抽選する。判断側は箱の中身を参照しない。
  const eventCardId = (manualCardId, faction = null) => autoNode
    ? drawRewards('chest', deriveRng(run, 'auto-event-card', node.id),
        { auto: true, faction, country: run.country || 'toy' })[0]
    : manualCardId;
  switch (`${node.eventId}:${choiceId}`) {
    case 'repair-shop:heal':
    case 'toy-train-stop:heal':
      profile.coins -= 5;
      heal(5);
      result.message = '金貨5を払ってHPを5回復した。';
      break;
    case 'repair-shop:buff':
    case 'doll-tea-party:buff':
      gainBuff();
      break;
    case 'repair-shop:leave':
    case 'surprise-box:leave':
    case 'forgotten-plush:watch':
    case 'toy-train-stop:leave':
    case 'doll-tea-party:leave':
      result.message = '何もせずに先へ進んだ。';
      break;
    case 'surprise-box:box0':
    case 'surprise-box:box1':
    case 'surprise-box:box2': {
      const box = state.boxes[Number(choiceId.slice(3))];
      if (box.contents === 'card') {
        result.rewards = grantAndLog(profile, run, [eventCardId(box.cardId)], `event:${node.id}`);
        result.message = '箱から報酬カードが出てきた。';
      } else if (box.contents === 'blessing') gainBlessing();
      else gainCurse();
      break;
    }
    case 'forgotten-plush:play':
      gainBlessing();
      break;
    case 'forgotten-plush:invite':
      result.rewards = grantAndLog(profile, run, [eventCardId(state.inviteCardId, run.country || 'toy')], `event:${node.id}`);
      result.message = run.country === 'magic'
        ? '仲間を連れてきた。魔法の国のカードを得た。'
        : run.country === 'moonshadow'
          ? '月明かりに導かれた。月影の国のカードを得た（仮）。'
          : 'ぬいぐるみが仲間を連れてきた。おもちゃの国のカードを得た。';
      break;
    case 'toy-train-stop:cargo':
      gainCoins(profile, run, 10);
      gainCurse({ alternativeCoins: 0 });
      result.message = result.curseId
        ? `危険な貨物を引き受け、金貨10と呪い「${CURSE_MAP[result.curseId].name}」を得た。`
        : '危険な貨物を引き受け、金貨10を得た。';
      break;
    case 'doll-tea-party:heal':
      heal(4);
      result.message = 'お茶をいただいてHPを4回復した。';
      break;
    case 'doll-tea-party:random':
      if (state.teaOutcome === 'blessing') gainBlessing();
      else gainCurse();
      break;
    default:
      throw new Error(`unhandled event choice: ${node.eventId}:${choiceId}`);
  }

  // 指定イベントの成功/対象選択時のみ資源・EXPを付与（代替金貨時は付与しない）
  let rewardKey = `${node.eventId}:${choiceId}`;
  if (node.eventId === 'surprise-box' && choiceId.startsWith('box'))
    rewardKey = `surprise-box:${state.boxes[Number(choiceId.slice(3))].contents}`;
  if (node.eventId === 'doll-tea-party' && choiceId === 'random')
    rewardKey = `doll-tea-party:random-${state.teaOutcome}`;
  const eventReward = EVENT_RESOURCE_REWARDS[rewardKey];
  result.fragments = 0; result.memoryFragments = 0; result.exp = null;
  if (eventReward && !result.alternative) {
    result.fragments = gainFragments(profile, run, eventReward.fragments);
    result.memoryFragments = gainMemory(profile, run, eventReward.memory);
    if (eventReward.exp)
      result.exp = grantLeaderExp(profile, run, run.leaderId, eventReward.exp, `event:${node.id}`);
    if (result.fragments || result.memoryFragments || result.exp?.amount)
      result.message += `（絵本の欠片+${result.fragments}` +
        (result.memoryFragments ? `・記憶の欠片+${result.memoryFragments}` : '') +
        (result.exp?.amount ? `・EXP+${result.exp.amount}` : '') + '）';
  }
  // Phase 06.5 対象イベント達成時のみ追加抽選（離れる/見守るは対象外）。
  // オート解決はNのみ（赤いリボンのみ当選可能）。
  const eventAchieved = !['leave', 'watch'].includes(choiceId);
  const eventGiftRng = deriveRng(run, 'gift', node.id);
  result.giftDrops = eventAchieved
    ? rollGiftDrops(profile, 'event', !autoNode,
        () => eventGiftRng.random()) : [];
  result.giftDrop = result.giftDrops[0] || null;
  if (result.giftDrops.length) {
    if (!Array.isArray(run.giftLog)) run.giftLog = [];
    run.giftLog.push(...result.giftDrops.map(d => ({ ...d, nodeId: node.id })));
    result.message += '（贈り物を入手）';
  }
  result.constellation = autoNode ? null : recordConstellationStar(profile, run, node);
  result.coinsDelta = profile.coins - coinsBefore;
  result.hpDelta = run.hp - hpBefore;
  result.runStatus = run.status;
  result.controlMode = autoNode ? 'auto' : 'manual';
  result.adventureClass = runControlClass(run);
  if (!autoNode) recordLibraryEvent(profile, node.eventId);
  recordNodeControl(run, node.id, autoNode);
  if (autoNode) recordAutoRewardStats(profile, run, rewardBefore, result.rewards);
  settleNode(run, node, { type: 'event', eventId: node.eventId, choiceId, controlMode: result.controlMode });
  run.history.push({ nodeId: node.id, type: 'event', eventId: node.eventId, choiceId, controlMode: result.controlMode });
  return result;
}

// ---------------------------------------------------------------- 休憩・デッキ編集
export function validateDeckEdit(profile, deck, deckSize = PLAYER_DECK_SIZE) {
  if (profile && !isPlainObjectLoose(profile.ownedCardCounts))
    ensureOwnedCardCounts(profile);
  const errors = [];
  if (!Array.isArray(deck)) return { ok: false, errors: ['deck must be an array'] };
  if (deck.length !== deckSize)
    errors.push(`deck must have ${deckSize} cards (got ${deck.length})`);
  const counts = {};
  for (const cardId of deck) {
    if (TOKEN_IDS.includes(cardId)) { errors.push(`token cannot be in deck: ${cardId}`); continue; }
    if (!hasId(CARD_META, cardId)) { errors.push(`unknown cardId: ${cardId}`); continue; }
    if (!profile.unlockedCards?.includes(cardId)) errors.push(`card not unlocked: ${cardId}`);
    counts[cardId] = (counts[cardId] || 0) + 1;
    if (counts[cardId] === 4) errors.push(`more than 3 copies of ${cardId}`);
    if (counts[cardId] === ownedCountOf(profile, cardId) + 1 &&
        profile.unlockedCards?.includes(cardId))
      errors.push(`deck copies exceed owned count for ${cardId}: ` +
        `${counts[cardId]} > owned ${ownedCountOf(profile, cardId)}`);
  }
  return { ok: errors.length === 0, errors };
}

export function restChoice(profile, run, nodeId, choice, newDeck) {
  const node = resolveNode(run, nodeId);
  assertNodePlayable(run, node, ['rest']);
  if (choice === 'heal') {
    const control = ensureRunControl(run);
    const autoNode = control.mode === 'auto';
    if (autoNode) markRunAutoUsed(run, node.id);
    const amount = Math.ceil(run.maxHp * 0.3);
    const before = run.hp;
    run.hp = Math.min(run.maxHp, run.hp + amount);
    const constellation = autoNode ? null : recordConstellationStar(profile, run, node);
    recordNodeControl(run, node.id, autoNode);
    settleNode(run, node, { type: 'rest', choice, controlMode: autoNode ? 'auto' : 'manual' });
    run.history.push({ nodeId: node.id, type: 'rest', choice, controlMode: autoNode ? 'auto' : 'manual' });
    return { choice, healed: run.hp - before, hp: run.hp, deck: [...run.deck], constellation, controlMode: autoNode ? 'auto' : 'manual', adventureClass: runControlClass(run), runStatus: run.status };
  }
  // Phase 05.4: 休憩マスのデッキ変更は廃止（HP回復専用）。
  // 過去セーブの settled 記録 choice:'edit' の検証は互換のため残す。
  throw new Error(`rest choice must be 'heal' (got ${choice})`);
}

// ---------------------------------------------------------------- 撤退・帰還
export function retreat(run) {
  if (run.status !== 'active') throw new Error(`run is not active (status: ${run.status})`);
  for (const o of run.pendingExchanges || []) if (!o.used) o.skipped = true;
  run.prepNodeId = null;
  run.status = 'returned';
  run.returnReason = 'retreat';
  run.history.push({ type: 'retreat' });
  return run;
}

export function finishReturn(profile, run) {
  if (run.status === 'active') throw new Error('run is still active; cannot finish return');
  if (run.returnFinished) return { profile, run };
  // ラン効果を消去しHP全回復。取得済み報酬・解放はプロフィールに保持される。
  run.blessings = [];
  run.curses = [];
  run.tempBuffs = {};
  for (const o of run.pendingExchanges || []) if (!o.used) o.skipped = true;
  run.prepNodeId = null;
  run.maxHp = run.baseMaxHp;
  run.hp = run.maxHp;
  // Phase 06.6: 冒険中デッキ変更は確定時点で保存デッキへ反映済み。
  // 帰還時は祝福・呪い等のラン効果のみ消去する（デッキは引き継ぐ）
  ensureDeckRoom(profile);
  // 帰還後の状況別会話（攻略／敗北・撤退）をキューへ積む
  queueConversation(profile,
    run.returnReason === 'cleared' ? 'return-clear' : 'return-defeat',
    run.leaderId);
  // Phase 03.3E: 交換所の更新商品は冒険帰還時のみ入れ替える
  refreshShopOnReturn(profile);
  syncMemorialTickets(profile);
  recordRunControlStats(profile, run);
  run.returnFinished = true;
  return { profile, run };
}

// ---------------------------------------------------------------- 戦闘config
export function buildBattleConfig(profile, run, nodeOrId, battleSeed) {
  const node = resolveNode(run, nodeOrId);
  if (!NODE_KIND[node.type]) throw new Error(`node ${node.id} is not a battle node`);
  const enemy = getEnemy(node.enemyId);
  const snapshot = run.growthSnapshot || { cardLevels: {}, leaderLevel: 1 };
  const playerLeader = resolveLeader(run.leaderId, snapshot.leaderLevel ?? 1);
  const hardBoss = isToyHardRun(run) && node.type === 'finalboss';
  const enemyDeck = hardBoss ? TOY_HARD_BOSS.deck : enemy.deck;
  const enemyDeckLevels = hardBoss ? TOY_HARD_BOSS.deckLevels
    : enemy.deckLevels ?? enemy.deck.map(() => 1);
  const enemyMaxHp = hardBoss ? TOY_HARD_BOSS.maxHp : enemy.maxHp;
  const enemyLeader = {
    leaderId: enemy.leaderId,
    name: hardBoss ? TOY_HARD_BOSS.name : enemy.name,
    maxHp: enemyMaxHp,
    // Phase 54: 敵固有パッシブ（ロゼリア「昼夜の境界」）を優先し、
    // 無い血晶敵は従来の説明用パッシブを使う。覚醒後能力も保持する。
    passive: enemy.leaderPassive ? { ...enemy.leaderPassive }
      : enemy.bloodCrystal ? {
        name: '血晶の契約', trigger: 'passive', target: 'none',
        condition: null, effect: 'bloodCrystal', value: 1,
        text: '血晶ゲージを持つ。自傷・吸血が発生するたび血晶+1（1ターンの獲得上限3）',
      } : null,
    ...(enemy.awakenedLeaderPassive
      ? { awakenedPassive: { ...enemy.awakenedLeaderPassive } } : {}),
    ...(enemy.formName ? { formName: enemy.formName } : {}),
    active: enemy.leaderSkill ? { ...enemy.leaderSkill } : null,
    ...(enemy.awakenedLeaderSkill
      ? { awakenedActive: { ...enemy.awakenedLeaderSkill } } : {}),
    enemyKind: enemy.kind,
    ...(enemy.countryId ? { countryId: enemy.countryId } : {}),
    ...(enemy.bloodCrystal ? { bloodCrystal: { ...enemy.bloodCrystal } } : {}),
  };
  return {
    seed: battleSeed ?? hashSeedString(`${run.seed}:battle:${node.id}`),
    decks: [[...run.deck], [...enemyDeck]],
    deckSizes: [run.deck.length, enemyDeck.length], // 旧ラン20枚継続・敵枚数独立（Hard25枚）
    leaders: [playerLeader, enemyLeader],
    maxHp: [run.baseMaxHp ?? run.maxHp, enemyMaxHp], // 破れたぬいぐるみ-5はエンジン側で適用（二重防止）
    startHp: [run.hp, enemyMaxHp],
    firstPlayer: 0,
    boss: hardBoss ? {
      kind: 'final', side: 1,
      reviveTurns: [...TOY_HARD_BOSS.reviveTurns],
      reviveMaxCost: TOY_HARD_BOSS.reviveMaxCost,
      reviveMaxCount: TOY_HARD_BOSS.reviveMaxCount,
      awakeningThresholdHp: TOY_HARD_BOSS.awakeningThresholdHp,
      awakenedMaxHp: TOY_HARD_BOSS.awakenedMaxHp,
      awakeningName: TOY_HARD_BOSS.awakenedName,
      awakeningSummonCount: TOY_HARD_BOSS.awakeningSummonCount,
      awakeningBuffAtk: TOY_HARD_BOSS.awakeningBuffAtk,
      awakeningBuffHp: TOY_HARD_BOSS.awakeningBuffHp,
    } : enemy.boss,
    enemyAppearance: hardBoss ? { ...TOY_HARD_BOSS.appearance } : null,
    enemyAbility: enemy.ability
      ? { abilityId: enemy.ability.abilityId, side: 1 } : null,
    enemyAwakening: enemy.awakening
      ? { awakeningId: enemy.awakening.awakeningId, side: 1 } : null,
    enemyCircle: enemy.initialCircle
      ? { circleId: enemy.initialCircle, side: 1, level: 1 } : null,
    fusionSide: enemy.countryId === 'toy' ? 1 : null, // 人形合成はおもちゃ敵専用
    dayNight: run.country === 'moonshadow' ||
      run.deck.some(id => id.startsWith('moon_')) ||
      run.leaderId === 'roselia',
    cardLevels: [clone(snapshot.cardLevels || {}), {}],
    // Phase 04.1: 個体レベル。プレイヤーは出発時スナップショット、敵は敵マスター配分
    deckLevels: [
      run.deck.map(id => snapshot.cardLevels?.[id] ?? 1),
      [...enemyDeckLevels],
    ],
    leaderLevel: snapshot.leaderLevel ?? 1,
    country: run.country || 'toy',
    difficulty: run.difficulty || 'normal',
    law: run.lawId,
    lawDef: run.lawId ? clone(WORLD_LAWS[run.lawId]) : null,
    enemyId: enemy.enemyId,
    aiStyle: enemy.aiStyle,
    nodeId: node.id,
    runEffects: {
      blessings: [...run.blessings],
      curses: [...run.curses],
      tempBuffs: { ...run.tempBuffs },
    },
  };
}

// ---------------------------------------------------------------- 保存・復元
// 保存データ検証: 型だけでなく、通常プレイで到達し得る状態の不変条件
// （初回固定報酬フラグ⇔解放の一致、訪問経路、HP/呪いの整合、イベント状態の
// シード再生成一致）まで照合し、改変・破損セーブによる二重獲得/リロールを防ぐ。
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isUniqueArray = (v) => Array.isArray(v) && new Set(v).size === v.length;
function deepEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keysA = Object.keys(a);
  if (keysA.length !== Object.keys(b).length) return false;
  return keysA.every((k) => Object.hasOwn(b, k) && deepEqual(a[k], b[k]));
}

function validateProfileData(p, opts = {}) {
  const fail = (msg) => { throw new Error(`invalid profile: ${msg}`); };
  if (!isPlainObject(p)) fail('not an object');
  if (p.version !== PROFILE_VERSION) fail(`version must be ${PROFILE_VERSION}`);
  if (!isUniqueArray(p.unlockedCards)) fail('unlockedCards must be an array of unique cardIds');
  for (const id of p.unlockedCards) if (!hasId(CARD_META, id)) fail(`unknown unlocked card: ${id}`);
  if (!INITIAL_UNLOCKED_CARDS.every((id) => p.unlockedCards.includes(id))) {
    fail('unlockedCards is missing initially unlocked cards');
  }
  if (!isPlainObject(p.ownedCardCounts))
    fail('ownedCardCounts must be an object of cardId -> 1..3');
  for (const [id, n] of Object.entries(p.ownedCardCounts)) {
    if (!hasId(CARD_META, id)) fail(`ownedCardCounts has unknown card: ${id}`);
    if (TOKEN_IDS.includes(id)) fail(`ownedCardCounts has token: ${id}`);
    if (!Number.isInteger(n) || n < 1 || n > CARD_OWNED_MAX)
      fail(`ownedCardCounts.${id} must be an integer 1..${CARD_OWNED_MAX}: ${n}`);
    if (!p.unlockedCards.includes(id))
      fail(`ownedCardCounts card is not unlocked: ${id}`);
  }
  for (const id of p.unlockedCards)
    if (!Object.hasOwn(p.ownedCardCounts, id))
      fail(`unlocked card has no owned count: ${id}`);
  for (const id of INITIAL_UNLOCKED_CARDS) {
    const need = INITIAL_DECK.filter(x => x === id).length;
    if ((p.ownedCardCounts[id] || 0) < Math.max(1, need))
      fail(`ownedCardCounts.${id} below initial deck copies: ${p.ownedCardCounts[id]}`);
  }
  if (!isUniqueArray(p.unlockedLeaders) || p.unlockedLeaders.some((id) => !hasId(PLAYER_LEADERS, id))) {
    fail('unlockedLeaders must be an array of unique known leaders');
  }
  if (!p.unlockedLeaders.includes('traveler')) fail('unlockedLeaders is missing traveler');
  if (!isUniqueArray(p.unlockedLaws) || p.unlockedLaws.some((id) => !hasId(WORLD_LAWS, id))) {
    fail('unlockedLaws must be an array of unique known laws');
  }
  if (!isPlainObject(p.flags) ||
      ['midbossFirst', 'finalbossFirst', 'upperCountry'].some((k) => typeof p.flags[k] !== 'boolean')) {
    fail('flags must be booleans');
  }
  // 中ボス初回討伐フラグと toy_u08 解放は同時に付く（片方だけのセーブは改変・破損）
  if (p.flags.midbossFirst !== p.unlockedCards.includes(LIMITED_CARD_ID)) {
    fail('flags.midbossFirst does not match the limited card unlock');
  }
  if (p.flags.finalbossFirst !== p.unlockedLeaders.includes(FINALBOSS_LEADER_ID) ||
      p.flags.finalbossFirst !== p.unlockedLaws.includes(FINALBOSS_LAW_ID) ||
      p.flags.finalbossFirst !== p.flags.upperCountry) {
    fail('flags.finalbossFirst does not match leader/law/upperCountry unlocks');
  }
  validateTutorialData(p, fail); // Phase 09.1
  validateAffectionData(p, fail);
  validateStoryProgress(p, fail, new Set(STORY_CGS.map(c => c.cgId)));
  if (p.beta02DeckMigration !== true) fail('beta02DeckMigration must be true');
  if (!isNonNegInt(p.coins)) fail('coins must be a non-negative integer');
  if (!isNonNegInt(p.materials)) fail('materials must be a non-negative integer');
  const deckCheck = validateDeckEdit(p, p.deck);
  if (!deckCheck.ok) fail(`deck: ${deckCheck.errors.join('; ')}`);
  if (!p.unlockedLeaders.includes(p.leaderId)) fail('leaderId is not unlocked');
  if (p.lawId !== null && !p.unlockedLaws.includes(p.lawId)) fail('lawId is not unlocked');
  if (p.lawGuideShown !== undefined) {
    if (!isPlainObject(p.lawGuideShown)) fail('lawGuideShown must be an object');
    for (const [id, v] of Object.entries(p.lawGuideShown))
      if (!hasId(WORLD_LAWS, id) || typeof v !== 'boolean')
        fail(`lawGuideShown invalid: ${id}`);
  }
  if (p.lawGuidePending !== undefined && p.lawGuidePending !== null &&
      (!hasId(WORLD_LAWS, p.lawGuidePending) ||
       !p.unlockedLaws.includes(p.lawGuidePending)))
    fail('lawGuidePending invalid/not unlocked');
  // Phase 03.3C デッキ編成室: 複数保存デッキ・選択・表示設定
  if (!isPlainObject(p.deckRoom)) fail('deckRoom is required');
  const room = p.deckRoom;
  if (!Array.isArray(room.decks)) fail('deckRoom.decks must be an array');
  if (!isPlainObject(room.selectedDeckIdByLeader))
    fail('deckRoom.selectedDeckIdByLeader is required');
  if (!isPlainObject(room.display) || !DECK_DISPLAY_MODES.includes(room.display.mode))
    fail('deckRoom.display.mode invalid');
  const deckIds = new Set();
  const decksByLeader = {};
  for (const deck of room.decks) {
    if (!isPlainObject(deck)) fail('deckRoom deck must be an object');
    if (typeof deck.deckId !== 'string' || !deck.deckId || deckIds.has(deck.deckId))
      fail(`deckRoom deckId invalid/duplicate: ${deck.deckId}`);
    deckIds.add(deck.deckId);
    if (!hasId(PLAYER_LEADERS, deck.leaderId))
      fail(`deckRoom deck has unknown leaderId: ${deck.leaderId}`);
    if (!p.unlockedLeaders.includes(deck.leaderId))
      fail(`deckRoom deck for locked leader: ${deck.leaderId}`);
    try { normalizeDeckName(deck.name); }
    catch (e) { fail(`deckRoom deck name invalid: ${e.message}`); }
    if (deck.name !== deck.name.trim()) fail('deckRoom deck name must be trimmed');
    if (!isPlainObject(deck.cards)) fail('deckRoom deck cards must be an object');
    if (deck.coverCardId !== undefined) {
      try { validateCoverCardId(deck.cards, deck.coverCardId); }
      catch (e) { fail(`deckRoom deck coverCardId invalid: ${e.message}`); }
      if (deck.coverCardId === null) fail('deckRoom deck coverCardId must not be null');
    }
    if (deck.lawId !== undefined && deck.lawId !== null &&
        (!hasId(WORLD_LAWS, deck.lawId) || !p.unlockedLaws.includes(deck.lawId)))
      fail(`deckRoom deck lawId invalid/not unlocked: ${deck.lawId}`);
    const savedCheck = validateSavedDeckCards(p, deck.cards);
    if (!savedCheck.ok)
      fail(`deckRoom deck ${deck.deckId}: ${savedCheck.errors.join('; ')}`);
    (decksByLeader[deck.leaderId] ||= []).push(deck);
  }
  for (const leaderId of PLAYER_LEADER_IDS) {
    const decks = decksByLeader[leaderId] || [];
    if (decks.length > DECK_SLOTS_PER_LEADER)
      fail(`deckRoom too many decks for ${leaderId}`);
    const selectedId = room.selectedDeckIdByLeader[leaderId];
    if (p.unlockedLeaders.includes(leaderId)) {
      if (!decks.length) fail(`deckRoom has no deck for unlocked leader: ${leaderId}`);
      if (!decks.some(d => d.deckId === selectedId))
        fail(`deckRoom selected deck invalid for ${leaderId}`);
    } else if (selectedId !== undefined) {
      fail(`deckRoom selected deck for locked leader: ${leaderId}`);
    }
  }
  if (Object.keys(room.selectedDeckIdByLeader).some(id => !hasId(PLAYER_LEADERS, id)))
    fail('deckRoom selectedDeckIdByLeader has unknown leader');
  const selectedCurrent = (decksByLeader[p.leaderId] || [])
    .find(d => d.deckId === room.selectedDeckIdByLeader[p.leaderId]);
  if (!selectedCurrent || !sameDeckCounts(p.deck, selectedCurrent.cards))
    fail('deck mirror does not match selected saved deck');
  // Phase 03: 育成・資源・統計・衣装
  if (!isNonNegInt(p.memoryFragments)) fail('memoryFragments must be a non-negative integer');
  if (!isPlainObject(p.cardLevels)) fail('cardLevels must be an object');
  for (const [id, lv] of Object.entries(p.cardLevels)) {
    if (!hasId(CARD_META, id)) fail(`cardLevels has unknown/token card: ${id}`);
    if (!p.unlockedCards.includes(id)) fail(`cardLevels has locked card: ${id}`);
    if (!Number.isInteger(lv) || lv < 1 || lv > CARD_MAX_LEVEL) fail(`cardLevels.${id} out of range`);
  }
  if (!isPlainObject(p.leaderProgress)) fail('leaderProgress must be an object');
  for (const id of PLAYER_LEADER_IDS) {
    const prog = p.leaderProgress[id];
    if (!isPlainObject(prog) || !Number.isInteger(prog.exp) || prog.exp < 0 || prog.exp > LEADER_MAX_EXP)
      fail(`leaderProgress.${id}.exp out of range`);
    if (!p.unlockedLeaders.includes(id) && prog.exp !== 0)
      fail(`leaderProgress.${id} has exp while locked`);
  }
  if (Object.keys(p.leaderProgress).some((id) => !PLAYER_LEADER_IDS.includes(id)))
    fail('leaderProgress has unknown leader');
  if (!isPlainObject(p.countryProgress) || !isPlainObject(p.countryProgress.toy) ||
      !isPlainObject(p.countryProgress.magic) ||
      !isPlainObject(p.countryProgress.moonshadow))
    fail('countryProgress.toy/magic/moonshadow is required');
  if (Object.keys(p.countryProgress).some((id) =>
      !['toy', 'magic', 'moonshadow'].includes(id)))
    fail('countryProgress has unimplemented country');
  for (const countryId of ['toy', 'magic', 'moonshadow']) {
    for (const diff of DIFFICULTY_IDS) {
      const st = p.countryProgress[countryId][diff];
      if (!isPlainObject(st)) fail(`countryProgress.${countryId}.${diff} is required`);
      for (const k of ['clears', 'eliteWins', 'midbossWins', 'battlesWon'])
        if (!isNonNegInt(st[k])) fail(`countryProgress.${countryId}.${diff}.${k} invalid`);
      if (typeof st.firstClear !== 'boolean') fail(`countryProgress.${countryId}.${diff}.firstClear must be boolean`);
      if (st.clears > 0 && !st.firstClear) fail(`countryProgress.${countryId}.${diff} clears without firstClear`);
      if (st.firstClear && st.clears < 1) fail(`countryProgress.${countryId}.${diff} firstClear without clears`);
    }
    // 未実装（準備中）難易度の統計は通常プレイで得られない。
    // playable化した難易度はこの判定から自動で外れる。
    for (const def of DIFFICULTIES) {
      if (isPlayableCountryDifficulty(countryId, def.difficultyId)) continue;
      const st = p.countryProgress[countryId][def.difficultyId];
      if (st.clears || st.firstClear || st.eliteWins ||
          st.midbossWins || st.battlesWon)
        fail(`${def.difficultyId} progress cannot exist before it is implemented`);
    }
  }
  // Phase 39 難易度出現・解放・選択状態の整合検証
  if (!isPlainObject(p.difficultyProgress))
    fail('difficultyProgress is required');
  if (Object.keys(p.difficultyProgress).some(id =>
      !['toy', 'magic', 'moonshadow'].includes(id)))
    fail('difficultyProgress has unimplemented country');
  for (const countryId of ['toy', 'magic', 'moonshadow']) {
    const st = p.difficultyProgress[countryId];
    if (!isPlainObject(st)) fail(`difficultyProgress.${countryId} is required`);
    if (!DIFFICULTY_IDS.includes(st.selected))
      fail(`difficultyProgress.${countryId}.selected invalid`);
    if (!Number.isInteger(st.windowStart) || st.windowStart < 0 || st.windowStart > 2)
      fail(`difficultyProgress.${countryId}.windowStart invalid`);
    if (!isPlainObject(st.appeared) || !isPlainObject(st.unlocked))
      fail(`difficultyProgress.${countryId}.appeared/unlocked is required`);
    for (const def of DIFFICULTIES) {
      const id = def.difficultyId;
      if (typeof st.appeared[id] !== 'boolean' ||
          typeof st.unlocked[id] !== 'boolean')
        fail(`difficultyProgress.${countryId}.${id} must be boolean`);
      // 出現・解放はクリア記録から導出される状態と一致すること
      const shouldAppear = !def.appearsAfter ||
        p.countryProgress[countryId][def.appearsAfter].clears >= 1;
      if (st.appeared[id] !== shouldAppear)
        fail(`difficultyProgress.${countryId}.${id}.appeared inconsistent`);
      const idx = DIFFICULTY_IDS.indexOf(id);
      const shouldUnlock = idx === 0 ||
        p.countryProgress[countryId][DIFFICULTY_IDS[idx - 1]].clears >= 1;
      if (st.unlocked[id] !== shouldUnlock)
        fail(`difficultyProgress.${countryId}.${id}.unlocked inconsistent`);
    }
    if (!st.appeared[st.selected])
      fail(`difficultyProgress.${countryId}.selected is not appeared`);
    if (!Array.isArray(st.seenNew) ||
        st.seenNew.some(id => !DIFFICULTY_IDS.includes(id)) ||
        new Set(st.seenNew).size !== st.seenNew.length)
      fail(`difficultyProgress.${countryId}.seenNew invalid`);
    if (st.pendingNew !== null) {
      if (!isPlainObject(st.pendingNew) ||
          !DIFFICULTY_IDS.includes(st.pendingNew.difficultyId) ||
          typeof st.pendingNew.processId !== 'string' ||
          !st.pendingNew.processId)
        fail(`difficultyProgress.${countryId}.pendingNew invalid`);
      if (!st.appeared[st.pendingNew.difficultyId] ||
          st.seenNew.includes(st.pendingNew.difficultyId))
        fail(`difficultyProgress.${countryId}.pendingNew inconsistent`);
    }
  }
  if (p.countryProgress.toy.normal.firstClear !== p.flags.finalbossFirst)
    fail('normal firstClear does not match flags.finalbossFirst');
  // Phase 40: Hardクリアは完全手動最終ボス勝利でのみ増えるため、
  // Normalクリア・手動勝利数・回想初回付与が必ず伴う（捏造防止）。
  {
    const hard = p.countryProgress.toy.hard;
    if (hard.clears > 0 &&
        (p.countryProgress.toy.normal.clears < 1 ||
         hard.battlesWon < hard.clears ||
         p.skip?.firstGrantClaimed?.toy?.hard !== true))
      fail('toy hard clears are inconsistent with manual clear records');
  }
  // Phase 26: 魔法の国はおもちゃNormalクリア後解放。解放前の魔法進捗・
  // 魔法リーダー/法則解放は通常プレイで到達し得ない。
  {
    const toyCleared = p.countryProgress.toy.normal.clears >= 1;
    const mg = p.countryProgress.magic.normal;
    if (!toyCleared && (mg.clears || mg.firstClear || mg.eliteWins ||
        mg.midbossWins || mg.battlesWon))
      fail('magic progress exists before toy Normal clear unlock');
    if (mg.firstClear !== p.unlockedLeaders.includes('magic-girl') ||
        mg.firstClear !== p.unlockedLaws.includes(MAGIC_LAW_ID))
      fail('magic firstClear does not match leader/law unlocks');
  }
  // Phase 48: 月影の国は暫定で魔法Normalクリア後解放。解放前の進捗・
  // ロゼリア解放は通常プレイで到達し得ない（世界法則は未確定）。
  {
    const magicCleared = p.countryProgress.magic.normal.clears >= 1;
    const mo = p.countryProgress.moonshadow.normal;
    if (!magicCleared && (mo.clears || mo.firstClear || mo.eliteWins ||
        mo.midbossWins || mo.battlesWon))
      fail('moonshadow progress exists before magic Normal clear unlock');
    if (mo.firstClear !== p.unlockedLeaders.includes('roselia'))
      fail('moonshadow firstClear does not match leader unlock');
  }
  // Phase 06 回想の旅: 切符・取得状態・履歴・統計の整合検証
  if (!isPlainObject(p.skip)) fail('skip is required');
  {
    const sk = p.skip;
    const knownCountries = COUNTRIES.map(c => c.countryId);
    if (!isNonNegInt(sk.tickets)) fail('skip.tickets invalid');
    if (sk.legacyCompensated !== true)
      fail('skip.legacyCompensated must be true in current profile');
    if (!isPlainObject(sk.firstGrantClaimed))
      fail('skip.firstGrantClaimed is required');
    for (const [countryId, byDiff] of Object.entries(sk.firstGrantClaimed)) {
      if (!knownCountries.includes(countryId))
        fail(`skip.firstGrantClaimed has unknown country: ${countryId}`);
      if (!isPlainObject(byDiff)) fail('skip.firstGrantClaimed entry invalid');
      for (const [diff, claimed] of Object.entries(byDiff)) {
        if (!['normal', 'hard'].includes(diff))
          fail(`skip.firstGrantClaimed has unknown difficulty: ${diff}`);
        if (typeof claimed !== 'boolean')
          fail('skip.firstGrantClaimed must be boolean');
        if (claimed &&
            (p.countryProgress[countryId]?.[diff]?.clears || 0) < 1)
          fail('skip first grant claimed without clear record');
      }
    }
    if (!isPlainObject(sk.history)) fail('skip.history is required');
    let histRuns = 0, histExecutions = 0;
    for (const [countryId, byDiff] of Object.entries(sk.history)) {
      if (!knownCountries.includes(countryId))
        fail(`skip.history has unknown country: ${countryId}`);
      if (!isPlainObject(byDiff)) fail('skip.history entry invalid');
      for (const [diff, h] of Object.entries(byDiff)) {
        if (!['normal', 'hard'].includes(diff))
          fail(`skip.history has unknown difficulty: ${diff}`);
        if (!isPlainObject(h)) fail('skip.history record invalid');
        for (const k of ['runs', 'executions', 'ticketsSpent'])
          if (!isNonNegInt(h[k])) fail(`skip.history.${k} invalid`);
        if (h.executions > h.runs) fail('skip.history executions exceed runs');
        const cost = SKIP_CONFIG.difficulties[diff].ticketCostPerRun;
        if (h.ticketsSpent !== h.runs * cost)
          fail('skip.history ticketsSpent does not match runs');
        if (h.runs > 0 &&
            (p.countryProgress[countryId]?.[diff]?.clears || 0) < 1)
          fail('skip history without clear record');
        histRuns += h.runs; histExecutions += h.executions;
      }
    }
    if (!isNonNegInt(sk.totalRuns) || sk.totalRuns !== histRuns)
      fail('skip.totalRuns does not match history');
    if (!isNonNegInt(sk.executionSeq) || sk.executionSeq !== histExecutions)
      fail('skip.executionSeq does not match history');
    if (!isPlainObject(sk.rewardStats)) fail('skip.rewardStats is required');
    for (const k of ['coins', 'fragments', 'memory', 'exp',
                     'cardsN', 'cardsR', 'convertedFragments'])
      if (!isNonNegInt(sk.rewardStats[k])) fail(`skip.rewardStats.${k} invalid`);
    if (sk.rewardStats.cardsN + sk.rewardStats.cardsR > sk.totalRuns)
      fail('skip.rewardStats cards exceed totalRuns');
  }
  // Phase 06.1 オート攻略: 設定・分類統計・履歴の整合検証
  if (!isPlainObject(p.auto)) fail('auto is required');
  {
    const a = p.auto;
    if (!deepEqual(a.settings, normalizeAutoSettings(a.settings || {})))
      fail('auto.settings invalid');
    if (!isPlainObject(a.stats) || !isPlainObject(a.rewardStats) ||
        !isPlainObject(a.history)) fail('auto stats/history invalid');
    const empty = emptyAutoProgress();
    for (const k of Object.keys(empty.stats))
      if (!isNonNegInt(a.stats[k])) fail(`auto.stats.${k} invalid`);
    for (const k of Object.keys(empty.rewardStats))
      if (!isNonNegInt(a.rewardStats[k])) fail(`auto.rewardStats.${k} invalid`);
    let histRuns = 0, histClears = 0;
    for (const [key, h] of Object.entries(a.history)) {
      const m = /^([a-z0-9-]+):(normal|hard)$/.exec(key);
      if (!m || !COUNTRIES.some(c => c.countryId === m[1]))
        fail(`auto.history key invalid: ${key}`);
      if (!isPlainObject(h)) fail('auto.history record invalid');
      for (const k of ['manualRuns','autoRuns','mixedRuns',
                       'manualClears','autoClears','mixedClears'])
        if (!isNonNegInt(h[k])) fail(`auto.history.${k} invalid`);
      if (h.manualClears > h.manualRuns || h.autoClears > h.autoRuns ||
          h.mixedClears > h.mixedRuns)
        fail('auto.history clears exceed runs');
      if ((h.autoRuns + h.mixedRuns > 0) &&
          (p.countryProgress[m[1]]?.[m[2]]?.clears || 0) < 1)
        fail('auto history without manual clear unlock');
      histRuns += h.manualRuns + h.autoRuns + h.mixedRuns;
      histClears += h.manualClears + h.autoClears + h.mixedClears;
    }
    const totalRuns = a.stats.manualRuns + a.stats.autoRuns + a.stats.mixedRuns;
    const totalClears = a.stats.manualClears + a.stats.autoClears + a.stats.mixedClears;
    if (totalRuns !== histRuns) fail('auto.stats runs do not match history');
    if (totalClears !== histClears) fail('auto.stats clears do not match history');
    for (const cls of ['manual','auto','mixed']) {
      if (a.stats[`${cls}Clears`] + a.stats[`${cls}Defeats`] +
          a.stats[`${cls}Retreats`] !== a.stats[`${cls}Runs`])
        fail(`auto.stats ${cls} outcomes do not match runs`);
    }
    if (a.stats.manualBattleWins > a.stats.manualBattles ||
        a.stats.autoBattleWins > a.stats.autoBattles)
      fail('auto.stats battle wins exceed battles');
    // オート使用実績は手動クリアによる解放なしには存在し得ない
    const autoUsed = a.stats.autoRuns + a.stats.mixedRuns + a.stats.autoBattles;
    if (autoUsed > 0 && p.countryProgress.toy.normal.clears < 1)
      fail('auto stats exist without manual clear unlock');
    // Phase 06.5 前回出発条件（null=旧セーブ補完）
    if (a.lastDeparture !== null && a.lastDeparture !== undefined) {
      const d = a.lastDeparture;
      if (!deepEqual(d, normalizeLastDeparture(d)))
        fail('auto.lastDeparture invalid');
      if (!COUNTRIES.some(c => c.countryId === d.country))
        fail('auto.lastDeparture country invalid');
      if (!hasId(PLAYER_LEADERS, d.leaderId))
        fail('auto.lastDeparture leader invalid');
      if (d.controlMode === 'auto' &&
          (p.countryProgress?.[d.country]?.[d.difficulty]?.clears || 0) < 1)
        fail('auto.lastDeparture auto without manual clear unlock');
    }
  }
  if (!isUniqueArray(p.claimedRewards)) fail('claimedRewards must be an array of unique ids');
  for (const id of p.claimedRewards) {
    const def = CONDITION_REWARDS.find((d) => d.id === id);
    if (!def) fail(`unknown claimed reward: ${id}`);
    if (!conditionSatisfied(p, def.condition)) fail(`claimed reward condition not satisfied: ${id}`);
  }
  if (!isUniqueArray(p.unlockedOutfits)) fail('unlockedOutfits must be an array of unique ids');
  for (const id of p.unlockedOutfits) {
    const outfit = OUTFITS.find((o) => o.outfitId === id);
    if (!outfit) fail(`unknown outfit: ${id}`);
    if (!outfit.unlockedByDefault) {
      // 好感度衣装は該当Rank到達、難易度報酬衣装は該当クリア記録が
      // ある場合のみ解放済みとして認める（改変対策）。入手方法未決定
      // （unlockPending）の衣装は通常プレイでは解放され得ない。
      const rank = outfit.bondRank
        ? affectionRank(p.affection?.[outfit.leaderId]?.totalPoints || 0).rank
        : 0;
      const bondOk = !!outfit.bondRank && rank >= outfit.bondRank;
      if (!bondOk && !outfitUnlockConditionSatisfied(p, outfit))
        fail(`outfit cannot be unlocked yet: ${id}`);
    }
  }
  for (const outfit of OUTFITS)
    if (outfit.unlockedByDefault && !p.unlockedOutfits.includes(outfit.outfitId))
      fail(`default outfit must be unlocked: ${outfit.outfitId}`);
  if (!isPlainObject(p.selectedOutfit)) fail('selectedOutfit must be an object');
  for (const id of PLAYER_LEADER_IDS) {
    const outfit = OUTFITS.find((o) => o.outfitId === p.selectedOutfit[id]);
    // Phase 45: 検証版opts時のみ未解放衣装の選択状態を認める。
    // unlockedOutfits側の厳格検証（未決定・Expert等の解放偽装拒否）は不変。
    if (!outfit || outfit.leaderId !== id ||
        (!p.unlockedOutfits.includes(outfit.outfitId) &&
         !opts.allowLockedOutfitSelection))
      fail(`selectedOutfit.${id} invalid`);
  }
  if (typeof p.legacyUnknown !== 'boolean') fail('legacyUnknown must be a boolean');
  // Phase 03.3D 旅人の休憩室（会話閲覧記録・状況別会話キュー）
  if (!isPlainObject(p.restRoom) || !isPlainObject(p.restRoom.conversation))
    fail('restRoom.conversation is required');
  const conv = p.restRoom.conversation;
  if (!isUniqueArray(conv.seen) ||
      conv.seen.some(id => !hasId(CONVERSATION_MAP, id)))
    fail('restRoom.conversation.seen must be unique known lineIds');
  if (conv.lastLineId !== null && !hasId(CONVERSATION_MAP, conv.lastLineId))
    fail('restRoom.conversation.lastLineId invalid');
  if (conv.lastLineId !== null && !conv.seen.includes(conv.lastLineId))
    fail('restRoom.conversation.lastLineId not in seen');
  if (!Array.isArray(conv.pending)) fail('restRoom.conversation.pending invalid');
  const pendingKeys = new Set();
  for (const entry of conv.pending) {
    if (!isPlainObject(entry) ||
        !CONVERSATION_TRIGGERS.includes(entry.trigger) ||
        entry.trigger === 'normal' ||
        !PLAYER_LEADER_IDS.includes(entry.leaderId))
      fail('restRoom.conversation.pending entry invalid');
    const key = `${entry.trigger}:${entry.leaderId}`;
    if (pendingKeys.has(key))
      fail('restRoom.conversation.pending duplicate');
    pendingKeys.add(key);
    // 未解放リーダーの解放会話等、到達し得ないキューは改変として拒否
    if (!p.unlockedLeaders.includes(entry.leaderId))
      fail('restRoom.conversation.pending for locked leader');
  }
  // Phase 03.2 星座恒久収集（国・難易度・位置ID。Hard記録は未実装のため存在不可）
  if (!isPlainObject(p.constellation)) fail('constellation is required');
  if (Object.keys(p.constellation).some(id => !hasId(CONSTELLATION_DEFS, id)))
    fail('constellation has unimplemented country');
  for (const [countryId, def] of Object.entries(CONSTELLATION_DEFS)) {
    const byDiff = p.constellation[countryId];
    if (!isPlainObject(byDiff)) fail(`constellation.${countryId} is required`);
    for (const diff of ['normal', 'hard']) {
      const prog = byDiff[diff];
      if (!isPlainObject(prog) || !isPlainObject(prog.stars) ||
          !isPlainObject(prog.milestones) || !isPlainObject(prog.rewardsClaimed))
        fail(`constellation.${countryId}.${diff} is invalid`);
      for (const [positionId, v] of Object.entries(prog.stars)) {
        if (!def.collectiblePositionIds.includes(positionId))
          fail(`constellation star is not collectible: ${positionId}`);
        if (v !== true) fail(`constellation star value must be true: ${positionId}`);
      }
      const count = Object.keys(prog.stars).length;
      const total = def.collectiblePositionIds.length;
      if (typeof prog.milestones.half !== 'boolean' ||
          typeof prog.milestones.full !== 'boolean')
        fail(`constellation.${countryId}.${diff}.milestones must be booleans`);
      // 達成フラグは収集数と一致すること（改変による先行達成を拒否）
      if (prog.milestones.half !== (count / total >= 0.5))
        fail(`constellation.${countryId}.${diff}.milestones.half inconsistent`);
      if (prog.milestones.full !== (count >= total))
        fail(`constellation.${countryId}.${diff}.milestones.full inconsistent`);
      for (const [rewardId, v] of Object.entries(prog.rewardsClaimed)) {
        const reward = CONSTELLATION_REWARDS.find(r => r.id === rewardId);
        if (!reward || (reward.difficulty && reward.difficulty !== diff) || v !== true)
          fail(`constellation reward claim invalid: ${rewardId}`);
        if (count / total < reward.rate)
          fail(`constellation reward claimed before achievement: ${rewardId}`);
      }
      if (!isPlainObject(prog.counts))
        fail(`constellation.${countryId}.${diff}.counts is required`);
      for (const [positionId, v] of Object.entries(prog.counts)) {
        if (!def.collectiblePositionIds.includes(positionId))
          fail(`constellation count is not collectible: ${positionId}`);
        if (!Number.isInteger(v) || v < 1)
          fail(`constellation count invalid: ${positionId}`);
        if (!prog.stars[positionId])
          fail(`constellation count without star: ${positionId}`);
      }
      if (diff === 'hard' && count > 0) {
        // Phase 40: Hardは最終ボス1戦のみのため、点灯できるのは
        // おもちゃの国 finalboss 星だけ。魔法Hard・他地点は捏造として拒否。
        const hardStars = Object.keys(prog.stars);
        if (countryId !== 'toy' || hardStars.some(id => id !== 'finalboss') ||
            (prog.counts.finalboss || 0) >
              p.countryProgress.toy.hard.battlesWon)
          fail('hard constellation progress is inconsistent with Hard boss battle');
      }
    }
  }
  // Phase 03.3B 時空の記憶書庫（収集達成・受領・解放外見・遭遇/イベント記録）
  if (!isPlainObject(p.library)) fail('library is required');
  const lib = p.library;
  if (!isUniqueArray(lib.encounteredEnemies) ||
      lib.encounteredEnemies.some(id => !hasId(ENEMY_MAP, id)))
    fail('library.encounteredEnemies must be unique known enemyIds');
  if (!isUniqueArray(lib.experiencedEvents) ||
      lib.experiencedEvents.some(id => !hasId(EVENT_MAP, id)))
    fail('library.experiencedEvents must be unique known eventIds');
  if (p.flags.midbossFirst && !lib.encounteredEnemies.includes('plush-guardian'))
    fail('library encounter missing for midboss first clear');
  if (p.flags.finalbossFirst &&
      !lib.encounteredEnemies.includes('forgotten-doll-girl'))
    fail('library encounter missing for finalboss first clear');
  const checkRewardSlot = (slot, defs, current, label) => {
    if (!isPlainObject(slot) || !isPlainObject(slot.achieved) ||
        !isPlainObject(slot.claimed) || !isPlainObject(slot.achievedAt))
      fail(`library.${label} is invalid`);
    for (const [rewardId, v] of Object.entries(slot.achieved)) {
      const def = defs.find(r => r.rewardId === rewardId);
      if (!def || v !== true) fail(`library.${label} achieved invalid: ${rewardId}`);
      // 達成は現在の収集、または達成時点の記録（将来カード追加後も取り消さない）
      // のどちらかで裏付けられること。記録なしの先行達成は改変として拒否する。
      const at = slot.achievedAt[rewardId];
      const nowOk = def.rate !== undefined
        ? current.rate >= def.rate : current.count >= def.count;
      const atOk = isPlainObject(at) && isNonNegInt(at.count) &&
        Number.isInteger(at.total) && at.total > 0 &&
        (def.rate !== undefined
          ? at.count / at.total >= def.rate : at.count >= def.count);
      if (!nowOk && !atOk)
        fail(`library.${label} achieved before collection: ${rewardId}`);
    }
    for (const [rewardId, v] of Object.entries(slot.claimed)) {
      if (!defs.some(r => r.rewardId === rewardId) || v !== true ||
          !slot.achieved[rewardId])
        fail(`library.${label} claimed invalid: ${rewardId}`);
    }
    for (const rewardId of Object.keys(slot.achievedAt))
      if (!slot.achieved[rewardId])
        fail(`library.${label} achievedAt without achievement: ${rewardId}`);
  };
  if (!isPlainObject(lib.countries)) fail('library.countries is required');
  for (const book of LIBRARY_BOOKS.filter(b => b.faction)) {
    checkRewardSlot(lib.countries[book.bookId], COUNTRY_COLLECTION_REWARDS,
      collectionStatusFor(book.bookId, p.unlockedCards), `countries.${book.bookId}`);
  }
  if (Object.keys(lib.countries).some(id =>
      !LIBRARY_BOOKS.some(b => b.bookId === id && b.faction)))
    fail('library.countries has unknown book');
  checkRewardSlot(lib.total, TOTAL_COLLECTION_REWARDS,
    totalCollectionStatus(p.unlockedCards), 'total');
  if (!isUniqueArray(lib.unlockedCosmetics))
    fail('library.unlockedCosmetics must be unique ids');
  for (const cosmetic of lib.unlockedCosmetics) {
    const book = LIBRARY_BOOKS.find(b =>
      cosmetic === `${b.bookId}:complete-cover` && b.completeCoverAssetId);
    if (!book) fail(`library cosmetic cannot be unlocked yet: ${cosmetic}`);
    if (!lib.countries[book.bookId].achieved['country-100'])
      fail(`library cosmetic without complete collection: ${cosmetic}`);
  }
  // 完全収集済みなら制作済み表紙は解放済みであること（同期漏れ・改変の拒否）
  for (const book of LIBRARY_BOOKS.filter(b => b.completeCoverAssetId)) {
    if (lib.countries[book.bookId].achieved['country-100'] &&
        !lib.unlockedCosmetics.includes(`${book.bookId}:complete-cover`))
      fail(`library complete cover not unlocked: ${book.bookId}`);
  }
  if (!isUniqueArray(lib.pendingCompleteFx) ||
      lib.pendingCompleteFx.some(id =>
        !lib.unlockedCosmetics.includes(`${id}:complete-cover`)))
    fail('library.pendingCompleteFx invalid');
  // Phase 03.3E 切符売り場・交換所・召喚（不正値・不整合の拒否）
  if (!isPlainObject(p.ticketOffice)) fail('ticketOffice is required');
  const to = p.ticketOffice;
  if (!isPlainObject(to.routes) || !isUniqueArray(to.routes.unlocked) ||
      !isUniqueArray(to.routes.purchased))
    fail('ticketOffice.routes invalid');
  if (!to.routes.unlocked.includes('toy'))
    fail('ticketOffice.routes is missing the free toy route');
  for (const countryId of to.routes.unlocked) {
    const route = ROUTES.find(r => r.countryId === countryId);
    if (!route) fail(`ticketOffice route unknown: ${countryId}`);
    if (!route.implemented)
      fail(`ticketOffice route cannot be unlocked yet: ${countryId}`);
    if (!route.freeUnlock && !to.routes.purchased.includes(countryId))
      fail(`ticketOffice route unlocked without purchase: ${countryId}`);
    if (!ticketConditionSatisfied(p, route.condition))
      fail(`ticketOffice route condition not satisfied: ${countryId}`);
  }
  for (const countryId of to.routes.purchased)
    if (!to.routes.unlocked.includes(countryId))
      fail(`ticketOffice purchased route not unlocked: ${countryId}`);
  if (!isPlainObject(to.tickets) || !isNonNegInt(to.tickets.summon))
    fail('ticketOffice.tickets.summon invalid');
  if (!isPlainObject(to.tickets.special) ||
      Object.keys(to.tickets.special).some(id => !SPECIAL_TICKET_IDS.includes(id)))
    fail('ticketOffice.tickets.special invalid');
  for (const def of SPECIAL_TICKETS) {
    const count = to.tickets.special[def.ticketId];
    if (!isNonNegInt(count)) fail(`special ticket count invalid: ${def.ticketId}`);
    if (!def.implemented && count > 0)
      fail(`special ticket cannot be owned yet: ${def.ticketId}`);
  }
  // Phase 09 切符ポスト進捗（初期配布・確定済み処理ID・クエスト統計）
  validateTicketPostData(p, fail);
  if (!isUniqueArray(to.tickets.consumedDepartures) ||
      to.tickets.consumedDepartures.some(id => typeof id !== 'string' || !id))
    fail('ticketOffice.tickets.consumedDepartures invalid');
  if (to.tickets.consumedDepartures.length &&
      !SPECIAL_TICKETS.some(t => t.implemented))
    fail('special ticket consumption cannot exist before implementation');
  // Phase 15 天井ポイント（旧セーブは ensure で0補完済み。0..1000・既知バナーのみ）
  if (to.ceilingPoints !== undefined &&
      (!isPlainObject(to.ceilingPoints) ||
       Object.keys(to.ceilingPoints).some(id => !SUMMON_BANNER_IDS.includes(id)) ||
       Object.values(to.ceilingPoints).some(v =>
         !isNonNegInt(v) || v > TICKET_OFFICE_CONFIG.ceilingPointsMax)))
    fail('ticketOffice.ceilingPoints invalid');
  if (!isPlainObject(to.exchangePoints) ||
      Object.keys(to.exchangePoints).some(id => !SUMMON_BANNER_IDS.includes(id)) ||
      Object.values(to.exchangePoints).some(v => !isNonNegInt(v)))
    fail('ticketOffice.exchangePoints invalid');
  if (!isPlainObject(to.shop) || !isNonNegInt(to.shop.refreshCount) ||
      !Array.isArray(to.shop.rotating) ||
      !isUniqueArray(to.shop.limitedPurchased))
    fail('ticketOffice.shop invalid');
  // 更新商品は refreshCount から再生成した内容と一致すること
  // （開き直し・改変によるリロール防止。購入済みフラグのみ可変）
  const expectedRotating = generateRotatingProducts(to.shop.refreshCount);
  if (to.shop.rotating.length !== expectedRotating.length)
    fail('ticketOffice.shop.rotating length mismatch');
  to.shop.rotating.forEach((entry, i) => {
    const exp = expectedRotating[i];
    if (!isPlainObject(entry) || entry.slot !== exp.slot ||
        entry.productId !== exp.productId ||
        entry.templateId !== exp.templateId ||
        entry.cardId !== exp.cardId ||
        typeof entry.purchased !== 'boolean')
      fail(`ticketOffice.shop.rotating[${i}] does not match regeneration`);
  });
  for (const productId of to.shop.limitedPurchased) {
    const product = SHOP_LIMITED_PRODUCTS.find(x => x.productId === productId);
    if (!product || product.implemented === false)
      fail(`limited shop purchase invalid: ${productId}`);
    if (!ticketConditionSatisfied(p, product.condition))
      fail(`limited shop purchase without condition: ${productId}`);
  }
  if (!isPlainObject(to.summon) || !isPlainObject(to.summon.banners) ||
      Object.keys(to.summon.banners).some(id => !SUMMON_BANNER_IDS.includes(id)))
    fail('ticketOffice.summon invalid');
  for (const banner of SUMMON_BANNERS) {
    const state = to.summon.banners[banner.bannerId];
    if (!isPlainObject(state) || !isNonNegInt(state.totalCount) ||
        !isNonNegInt(state.pityCounter) || !Array.isArray(state.history))
      fail(`summon banner state invalid: ${banner.bannerId}`);
    const pityThreshold = banner.pity === undefined
      ? TICKET_OFFICE_CONFIG.pityThreshold : banner.pity;
    const pointsPerSummon = banner.exchangePointsPerSummon === undefined
      ? TICKET_OFFICE_CONFIG.exchangePointsPerSummon
      : banner.exchangePointsPerSummon;
    if (pityThreshold === null ? state.pityCounter !== 0
        : state.pityCounter >= pityThreshold)
      fail(`summon pity counter out of range: ${banner.bannerId}`);
    if (!banner.active && state.totalCount > 0)
      fail(`summon banner not active but has history: ${banner.bannerId}`);
    if (banner.unlockCondition === 'magic-country-release' &&
        state.totalCount > 0 && p.countryProgress.toy.normal.clears < 1)
      fail('magic limited summon history before country unlock');
    if (banner.unlockCondition === 'moonshadow-country-release' &&
        state.totalCount > 0 && p.countryProgress.magic.normal.clears < 1)
      fail('moonshadow limited summon history before country unlock');
    const poolIds = new Set(summonPoolCards(banner).map(c => c.cardId));
    let historyTotal = 0;
    for (const entry of state.history) {
      if (!isPlainObject(entry) || !Number.isInteger(entry.count) ||
          entry.count < 1 || entry.count > 100 ||
          !Array.isArray(entry.cardIds) || entry.cardIds.length !== entry.count ||
          !Array.isArray(entry.rarities) || entry.rarities.length !== entry.count ||
          entry.pointsGained !== entry.count * pointsPerSummon ||
          (entry.ceilingPointsGained !== undefined &&
            (!isNonNegInt(entry.ceilingPointsGained) ||
             entry.ceilingPointsGained > entry.count)) ||
          (entry.processId !== undefined &&
            (typeof entry.processId !== 'string' || !entry.processId)))
        fail(`summon history entry invalid: ${banner.bannerId}`);
      entry.cardIds.forEach((cardId, i) => {
        if (!poolIds.has(cardId))
          fail(`summon history card not in pool: ${cardId}`);
        if (entry.rarities[i] !== CARD_META[cardId].rarity)
          fail(`summon history rarity mismatch: ${cardId}`);
      });
      historyTotal += entry.count;
    }
    if (historyTotal !== state.totalCount)
      fail(`summon totalCount does not match history: ${banner.bannerId}`);
    if ((to.exchangePoints[banner.bannerId] || 0) >
        state.totalCount * pointsPerSummon)
      fail(`exchange points exceed summon total: ${banner.bannerId}`);
  }
  if (to.summon.pending !== null) {
    const pending = to.summon.pending;
    const banner = summonBannerDef(pending?.bannerId);
    const pendingPointsPerSummon = banner?.exchangePointsPerSummon === undefined
      ? TICKET_OFFICE_CONFIG.exchangePointsPerSummon
      : banner.exchangePointsPerSummon;
    if (!isPlainObject(pending) || !banner || !banner.active ||
        !Number.isInteger(pending.count) || pending.count < 1 ||
        pending.count > 100 ||
        !Array.isArray(pending.results) ||
        pending.results.length !== pending.count ||
        pending.pointsGained !== pending.count * pendingPointsPerSummon ||
        (pending.ceilingPointsGained !== undefined &&
          (!isNonNegInt(pending.ceilingPointsGained) ||
           pending.ceilingPointsGained > pending.count)) ||
        (pending.processId !== undefined &&
          (typeof pending.processId !== 'string' || !pending.processId)))
      fail('ticketOffice.summon.pending invalid');
    const poolIds = new Set(summonPoolCards(banner).map(c => c.cardId));
    let highest = 'N';
    for (const r of pending.results) {
      if (!isPlainObject(r) || !poolIds.has(r.cardId) ||
          r.rarity !== CARD_META[r.cardId].rarity ||
          typeof r.isNew !== 'boolean' ||
          !['new', 'second', 'third', 'converted'].includes(r.kind) ||
          r.converted !== (r.kind === 'converted') ||
          r.isNew !== (r.kind === 'new') ||
          r.materials !== (r.converted ? DUPLICATE_MATERIALS[r.rarity] : 0) ||
          (r.ownedAfter !== null &&
            (!Number.isInteger(r.ownedAfter) || r.ownedAfter < 1 ||
             r.ownedAfter > CARD_OWNED_MAX ||
             r.ownedAfter > (p.ownedCardCounts[r.cardId] || 0))) ||
          !p.unlockedCards.includes(r.cardId))
        fail(`summon pending result invalid: ${r?.cardId}`);
      if (RARITY_ORDER.indexOf(r.rarity) > RARITY_ORDER.indexOf(highest))
        highest = r.rarity;
    }
    if (pending.highestRarity !== highest)
      fail('summon pending highestRarity mismatch');
  }
  if (!isPlainObject(to.memorial) || !isUniqueArray(to.memorial.obtained) ||
      to.memorial.obtained.some(id => !MEMORIAL_TICKET_IDS.includes(id)))
    fail('ticketOffice.memorial invalid');
  for (const memorialId of to.memorial.obtained) {
    const def = MEMORIAL_TICKETS.find(m => m.memorialId === memorialId);
    if (!ticketConditionSatisfied(p, def.condition))
      fail(`memorial ticket obtained without condition: ${memorialId}`);
  }
  if (!isUniqueArray(to.limitedCardsObtained) ||
      to.limitedCardsObtained.some(id =>
        CARD_META[id]?.acquisition !== 'limited-gacha' ||
        !p.unlockedCards.includes(id)))
    fail('ticketOffice.limitedCardsObtained invalid');
}

function validateRunData(r) {
  const fail = (msg) => { throw new Error(`invalid run: ${msg}`); };
  if (!isPlainObject(r)) fail('not an object');
  if (r.version !== RUN_VERSION) fail(`version must be ${RUN_VERSION}`);
  if (!((typeof r.seed === 'number' && Number.isFinite(r.seed)) ||
        (typeof r.seed === 'string' && r.seed.length > 0))) {
    fail('seed must be a finite number or a non-empty string');
  }
  if (!['toy', 'magic', 'moonshadow'].includes(r.country)) fail(`unknown country: ${r.country}`);
  if (!isPlayableCountryDifficulty(r.country, r.difficulty))
    fail(`difficulty not playable: ${r.country}/${r.difficulty}`);
  if (!isPlainObject(r.growthSnapshot)) fail('growthSnapshot is required');
  if (!isPlainObject(r.growthSnapshot.cardLevels)) fail('growthSnapshot.cardLevels must be an object');
  for (const [id, lv] of Object.entries(r.growthSnapshot.cardLevels)) {
    if (!hasId(CARD_META, id)) fail(`growthSnapshot has unknown/token card: ${id}`);
    if (!Number.isInteger(lv) || lv < 1 || lv > CARD_MAX_LEVEL)
      fail(`growthSnapshot.cardLevels.${id} out of range`);
  }
  if (r.growthSnapshot.leaderId !== r.leaderId) fail('growthSnapshot.leaderId mismatch');
  if (!Number.isInteger(r.growthSnapshot.leaderExp) ||
      r.growthSnapshot.leaderExp < 0 || r.growthSnapshot.leaderExp > LEADER_MAX_EXP)
    fail('growthSnapshot.leaderExp out of range');
  if (r.growthSnapshot.leaderLevel !== leaderLevelFromExp(r.growthSnapshot.leaderExp))
    fail('growthSnapshot.leaderLevel inconsistent with leaderExp');
  if (r.growthSnapshot.deckId !== undefined &&
      (typeof r.growthSnapshot.deckId !== 'string' || !r.growthSnapshot.deckId))
    fail('growthSnapshot.deckId invalid');
  if (r.growthSnapshot.deckName !== undefined &&
      (typeof r.growthSnapshot.deckName !== 'string' || !r.growthSnapshot.deckName))
    fail('growthSnapshot.deckName invalid');
  const mapCheck = validateMap(r.map);
  if (!mapCheck.ok) fail(`map: ${mapCheck.errors.join('; ')}`);
  // マップはシードから再生成した内容と一致すること（再読み込み再抽選・改変防止）
  const regenerated = r.map.kind === 'constellation'
    ? (r.difficulty === 'normal'
        ? generateMap(r.seed, r.country || 'toy')
        : generateBossMap(r.seed, r.country || 'toy', r.difficulty))
    : generateLegacyMap(r.seed);
  if (!deepEqual(r.map, regenerated))
    fail('map does not match the seed-derived map');
  const nodes = new Map(r.map.layers.flat().map((n) => [n.id, n]));
  const nodeIds = new Set(nodes.keys());

  // 進行状態: visited/settled/position がリンクで辿れる一本道であること
  if (!isUniqueArray(r.visited) || r.visited.some((id) => !nodeIds.has(id))) {
    fail('visited must be an array of unique known nodes');
  }
  if (!isPlainObject(r.settled) || Object.keys(r.settled).some((id) => !nodeIds.has(id))) {
    fail('settled must be an object keyed by known nodes');
  }
  if (r.visited.length !== Object.keys(r.settled).length ||
      r.visited.some((id) => !Object.hasOwn(r.settled, id))) {
    fail('visited and settled do not match');
  }
  const expectedPosition = r.visited.length ? r.visited[r.visited.length - 1] : null;
  if (r.position !== expectedPosition) fail('position does not match the last visited node');
  r.visited.forEach((id, i) => {
    const node = nodes.get(id);
    if (i === 0) {
      if (r.difficulty === 'normal' && node.layer !== 1)
        fail('first visited node must be in layer 1');
      if (r.difficulty !== 'normal' && node.type !== 'finalboss')
        fail('boss difficulty first visited node must be finalboss');
    } else if (!nodes.get(r.visited[i - 1]).links.includes(id)) {
      fail(`visited path is not linked: ${r.visited[i - 1]} -> ${id}`);
    }
    const record = r.settled[id];
    if (!isPlainObject(record)) fail(`settled record for ${id} is not an object`);
    const expectedType = NODE_KIND[node.type] ? 'battle' : node.type;
    if (record.type !== expectedType) fail(`settled record type mismatch for ${id}`);
    if (expectedType === 'battle' && !['player', 'enemy', 'draw'].includes(record.winner)) {
      fail(`settled battle winner invalid for ${id}`);
    }
    if (expectedType === 'event' &&
        (record.eventId !== node.eventId ||
         !hasId(EVENT_MAP, node.eventId) ||
         !EVENT_MAP[node.eventId].choices.some((c) => c.id === record.choiceId))) {
      fail(`settled event record invalid for ${id}`);
    }
    if (expectedType === 'rest' && !['heal', 'edit'].includes(record.choice)) {
      fail(`settled rest record invalid for ${id}`);
    }
    if ((expectedType === 'battle' || expectedType === 'chest') &&
        (!Array.isArray(record.rewards) || record.rewards.some((id2) => !hasId(CARD_META, id2)))) {
      fail(`settled rewards invalid for ${id}`);
    }
    if (!['manual', 'auto'].includes(record.controlMode))
      fail(`settled controlMode invalid for ${id}`);
    if (record.controlMode === 'auto' && Array.isArray(record.rewards) &&
        record.rewards.some((id2) => !['N', 'R'].includes(CARD_META[id2]?.rarity) ||
          AUTO_CONFIG.excludedCardIds.includes(id2)))
      fail(`auto settled rewards contain restricted card for ${id}`);
    // Phase 06.7: オート解決時の固定報酬は種別・レア度・獲得条件で検証する。
    // 許可: 許可対象N贈り物（抽選テーブル内）、クリア好感度+15。
    // 禁止: 高レア/限定カード、リーダー・法則・初回報酬、SR贈り物等。
    if (record.fixedRewards !== undefined && !Array.isArray(record.fixedRewards))
      fail(`settled fixedRewards invalid for ${id}`);
    const adventureUsedAuto = !!(r.control?.usedAuto || r.control?.startedAuto) ||
      Object.values(r.settled).some(rec => rec?.controlMode === 'auto');
    for (const fr of record.fixedRewards || []) {
      if (!isPlainObject(fr) || typeof fr.type !== 'string')
        fail(`settled fixedReward invalid for ${id}`);
      if (fr.type === 'gift') {
        const gift = GIFT_MAP[fr.giftId];
        if (!gift || !Number.isInteger(fr.count) || fr.count < 1 || fr.count > 10)
          fail(`settled gift reward invalid for ${id}`);
        if (record.controlMode === 'auto') {
          const tableKey = { battle: 'battleNormal', elite: 'battleElite',
            finalboss: 'battleFinalboss' }[node.type];
          const allowed = (GIFT_DROP_TABLE[tableKey] || [])
            .some(e => e.giftId === fr.giftId && gift.rarity === 'N');
          if (!allowed)
            fail(`auto settled gift reward not allowed for ${id}: ${fr.giftId}`);
        }
        if (fr.source === 'first-clear' && adventureUsedAuto)
          fail(`first-clear gift requires full manual run for ${id}`);
      } else if (fr.type === 'affection') {
        if (!Number.isInteger(fr.points) || fr.points < 1)
          fail(`settled affection reward invalid for ${id}`);
        if (record.controlMode === 'auto' &&
            !(node.type === 'finalboss' &&
              fr.points === AFFECTION_CONFIG.awards.clearAutoOrMixed &&
              fr.source === 'clear'))
          fail(`auto settled affection reward not allowed for ${id}`);
        if (node.type === 'finalboss' && adventureUsedAuto &&
            fr.points > AFFECTION_CONFIG.awards.clearAutoOrMixed)
          fail(`clear affection exceeds auto/mixed award for ${id}`);
      } else if (record.controlMode === 'auto') {
        fail(`auto settled battle has restricted fixed reward for ${id}: ${fr.type}`);
      } else if (adventureUsedAuto &&
          ['leader', 'law', 'flag'].includes(fr.type)) {
        // 冒険全体判定: 初回報酬は完全手動のみ（ボスのみ手動でも不可）
        fail(`first-clear fixed reward requires full manual run for ${id}: ${fr.type}`);
      }
    }
  });

  if (!hasId(PLAYER_LEADERS, r.leaderId)) fail(`unknown leaderId: ${r.leaderId}`);
  if (r.lawId !== null && !hasId(WORLD_LAWS, r.lawId)) fail(`unknown lawId: ${r.lawId}`);
  if (!Array.isArray(r.blessings) || r.blessings.some((id) => !hasId(BLESSING_MAP, id)) ||
      new Set(r.blessings).size !== r.blessings.length) fail('blessings invalid');
  if (!Array.isArray(r.curses) || r.curses.some((id) => !hasId(CURSE_MAP, id)) ||
      new Set(r.curses).size !== r.curses.length) fail('curses invalid');

  // HP: 整数で、基礎最大HPはリーダー由来、最大HPは破れたぬいぐるみ分だけ減る
  if (!Number.isInteger(r.hp) || !Number.isInteger(r.maxHp) || !Number.isInteger(r.baseMaxHp)) {
    fail('hp/maxHp/baseMaxHp must be integers');
  }
  if (r.baseMaxHp !== resolveLeader(r.leaderId, r.growthSnapshot.leaderLevel).maxHp)
    fail('baseMaxHp does not match the leader snapshot level');
  const expectedMaxHp = Math.max(1, r.baseMaxHp - (r.curses.includes('torn-plush') ? 5 : 0));
  if (r.maxHp !== expectedMaxHp) fail('maxHp does not match baseMaxHp and curses');
  if (!(r.hp >= 0 && r.hp <= r.maxHp)) fail('hp out of range');

  if (!Array.isArray(r.deck) ||
      ![LEGACY_PLAYER_DECK_SIZE, PLAYER_DECK_SIZE].includes(r.deck.length))
    fail(`deck must have ${LEGACY_PLAYER_DECK_SIZE} (legacy) or ${PLAYER_DECK_SIZE} cards`);
  const counts = {};
  for (const id of r.deck) {
    if (!hasId(CARD_META, id)) fail(`unknown deck card: ${id}`);
    counts[id] = (counts[id] || 0) + 1;
    if (counts[id] > 3) fail(`more than 3 copies of ${id}`);
  }
  // 一時強化はカードID単位でラン終了まで保持する。デッキから外した間は
  // 効果なし、再採用で再び有効（Phase 03.1検収P0）。未知・トークン対象は拒否。
  if (!isPlainObject(r.tempBuffs) ||
      Object.entries(r.tempBuffs).some(([id, target]) =>
        !hasId(TEMP_BUFF_MAP, id) || !hasId(CARD_META, target) ||
        TOKEN_IDS.includes(target) ||
        (TEMP_BUFF_MAP[id].targetKind === 'unit' && CARD_META[target].kind !== 'unit'))) {
    fail('tempBuffs invalid');
  }

  // 終端状態と帰還理由の整合
  if (!['active', 'cleared', 'returned'].includes(r.status)) fail(`unknown status: ${r.status}`);
  if (typeof r.returnFinished !== 'boolean') fail('returnFinished must be a boolean');
  const lastNode = r.visited.length ? nodes.get(r.visited[r.visited.length - 1]) : null;
  const lastRecord = lastNode ? r.settled[lastNode.id] : null;
  const lostBattle = Object.entries(r.settled)
    .some(([, rec]) => rec.type === 'battle' && rec.winner !== 'player');
  if (r.status === 'active') {
    if (r.returnReason !== null) fail('active run must have returnReason null');
    if (r.returnFinished) fail('active run cannot have returnFinished');
    if (r.hp < 1) fail('active run hp must be positive');
    if (lostBattle) fail('active run cannot contain a lost battle');
    if (lastNode && lastNode.type === 'finalboss') fail('active run cannot have settled the final boss');
  } else if (r.status === 'cleared') {
    if (r.returnReason !== 'cleared') fail('cleared run must have returnReason cleared');
    if (!lastNode || lastNode.type !== 'finalboss' || lastRecord.winner !== 'player') {
      fail('cleared run must end with a final boss victory');
    }
    if (r.hp < 1) fail('cleared run hp must be positive');
  } else {
    if (!['defeat', 'draw', 'retreat'].includes(r.returnReason)) {
      fail(`returned run has invalid returnReason: ${r.returnReason}`);
    }
    if (r.returnReason === 'defeat' &&
        (!lastRecord || lastRecord.type !== 'battle' || lastRecord.winner !== 'enemy')) {
      fail('defeat return must end with a lost battle');
    }
    if (r.returnReason === 'draw' &&
        (!lastRecord || lastRecord.type !== 'battle' || lastRecord.winner !== 'draw')) {
      fail('draw return must end with a drawn battle');
    }
    if (r.returnReason === 'retreat' && lostBattle) fail('retreat run cannot contain a lost battle');
    if (lastNode && lastNode.type === 'finalboss' && lastRecord.winner === 'player') {
      fail('returned run cannot contain a final boss victory');
    }
  }
  if (r.returnFinished) {
    // finishReturn 後はラン効果が消え、HPは全回復している
    if (r.blessings.length || r.curses.length || Object.keys(r.tempBuffs).length) {
      fail('returnFinished run must have no run effects');
    }
    if (r.hp !== r.maxHp || r.maxHp !== r.baseMaxHp) fail('returnFinished run must be fully healed');
  }

  if (!Array.isArray(r.history) || r.history.some((h) =>
        !isPlainObject(h) ||
        !['battle', 'chest', 'event', 'rest', 'retreat', 'exchange'].includes(h.type) ||
        (h.nodeId !== undefined && !nodeIds.has(h.nodeId)))) {
    fail('history invalid');
  }
  if (!Array.isArray(r.rewardsLog) || r.rewardsLog.some((entry) =>
        !isPlainObject(entry) || typeof entry.source !== 'string' ||
        !hasId(CARD_META, entry.cardId) || typeof entry.isNew !== 'boolean' ||
        !isNonNegInt(entry.materials) ||
        (entry.kind !== undefined &&
          !['new', 'second', 'third', 'converted'].includes(entry.kind)) ||
        (entry.ownedAfter !== undefined && entry.ownedAfter !== null &&
          (!Number.isInteger(entry.ownedAfter) || entry.ownedAfter < 1 ||
           entry.ownedAfter > CARD_OWNED_MAX)) ||
        (entry.converted !== undefined &&
          entry.converted !== (entry.kind === 'converted')))) {
    fail('rewardsLog invalid');
  }
  // Phase 06.5 贈り物・好感度ログ（旧ランは未定義可）
  for (const k of ['giftLog', 'affectionLog'])
    if (r[k] !== undefined &&
        (!Array.isArray(r[k]) || r[k].some(e => !isPlainObject(e))))
      fail(`${k} invalid`);
  if (!isNonNegInt(r.coinsEarned) || !isNonNegInt(r.materialsEarned)) fail('earned counters invalid');

  if (!isPlainObject(r.earned) ||
      ['coins', 'fragments', 'memory', 'exp'].some((k) => !isNonNegInt(r.earned[k])))
    fail('earned counters invalid');
  if (r.earned.coins !== r.coinsEarned || r.earned.fragments !== r.materialsEarned)
    fail('earned counters do not mirror coinsEarned/materialsEarned');
  if (!Array.isArray(r.pendingExchanges)) fail('pendingExchanges must be an array');
  const offerIds = new Set();
  for (const o of r.pendingExchanges) {
    if (!isPlainObject(o) || typeof o.id !== 'string' || offerIds.has(o.id))
      fail('pendingExchanges has invalid/duplicate id');
    offerIds.add(o.id);
    const node = nodes.get(o.nodeId);
    if (!node || !['elite', 'midboss', 'chest'].includes(node.type))
      fail(`exchange offer node invalid: ${o.nodeId}`);
    if (!r.visited.includes(o.nodeId)) fail(`exchange offer node not visited: ${o.nodeId}`);
    if (!hasId(CARD_META, o.cardId)) fail(`exchange offer card invalid: ${o.cardId}`);
    if (typeof o.used !== 'boolean' || typeof o.skipped !== 'boolean' || (o.used && o.skipped))
      fail('exchange offer used/skipped invalid');
    if (o.replacedCardId !== null && !hasId(CARD_META, o.replacedCardId))
      fail('exchange offer replacedCardId invalid');
    // Phase 05.4: 自由編集で確定した枠は deckEdited=true・replacedCardId=null
    if (o.deckEdited !== undefined && typeof o.deckEdited !== 'boolean')
      fail('exchange offer deckEdited invalid');
    if (o.deckEdited && (!o.used || o.replacedCardId !== null))
      fail('exchange offer deckEdited mismatch');
    if (o.used !== (o.replacedCardId !== null || o.deckEdited === true))
      fail('exchange offer used/replaced mismatch');
  }
  if (r.status !== 'active' && r.pendingExchanges.some((o) => !o.used && !o.skipped))
    fail('finished run cannot have pending exchange offers');
  if (r.prepNodeId !== null) {
    const node = nodes.get(r.prepNodeId);
    if (!node || !['midboss', 'finalboss'].includes(node.type))
      fail(`prepNodeId is not a boss node: ${r.prepNodeId}`);
    if (r.status !== 'active' || r.settled[r.prepNodeId]) fail('prepNodeId node is not playable');
    const from = r.position ? nodes.get(r.position).links
      : (r.map.arrival?.links || r.map.layers[0].map(n => n.id));
    if (!from.includes(r.prepNodeId)) fail('prepNodeId is not currently available');
  }

  // Phase 06.1 操作履歴: 冒険全体/戦闘単位/マス単位の整合
  if (!isPlainObject(r.control)) fail('control is required');
  {
    const c = r.control;
    if (!['manual', 'auto'].includes(c.mode)) fail('control.mode invalid');
    for (const k of ['startedAuto','usedAuto','manualUsed','autoNotified','statsRecorded'])
      if (typeof c[k] !== 'boolean') fail(`control.${k} must be boolean`);
    if (!deepEqual(c.settings, normalizeAutoSettings(c.settings || {})))
      fail('control.settings invalid');
    if (c.startedAuto && !c.usedAuto) fail('control startedAuto without usedAuto');
    if (c.mode === 'auto' && !c.usedAuto) fail('control mode auto without usedAuto');
    if (!c.usedAuto && (c.mode !== 'manual' || !c.manualUsed))
      fail('control full-manual state inconsistent');
    if (c.statsRecorded && !r.returnFinished)
      fail('control statsRecorded before return finished');
    if (r.returnFinished && !c.statsRecorded)
      fail('control stats not recorded after return finished');
    if (!isPlainObject(c.nodeControl)) fail('control.nodeControl invalid');
    for (const [nodeId, rec] of Object.entries(c.nodeControl)) {
      if (!nodeIds.has(nodeId)) fail(`control.nodeControl unknown node: ${nodeId}`);
      if (!isPlainObject(rec) || typeof rec.usedAuto !== 'boolean' ||
          typeof rec.completedManual !== 'boolean' ||
          rec.completedManual === rec.usedAuto)
        fail(`control.nodeControl record invalid for ${nodeId}`);
      if (rec.usedAuto && !c.usedAuto)
        fail('control node auto without adventure auto history');
    }
    for (const [nodeId, record] of Object.entries(r.settled)) {
      const rec = c.nodeControl[nodeId];
      if (!rec) fail(`control.nodeControl missing settled node: ${nodeId}`);
      if (rec.usedAuto !== (record.controlMode === 'auto'))
        fail(`control.nodeControl mismatch for ${nodeId}`);
    }
    if (c.currentBattle !== null) {
      const cur = c.currentBattle;
      if (!isPlainObject(cur) || !nodeIds.has(cur.nodeId) ||
          typeof cur.usedAuto !== 'boolean')
        fail('control.currentBattle invalid');
      const node = nodes.get(cur.nodeId);
      if (!NODE_KIND[node.type]) fail('control.currentBattle is not a battle node');
      if (r.settled[cur.nodeId]) fail('control.currentBattle already settled');
      if (r.status !== 'active') fail('control.currentBattle on finished run');
      if (cur.usedAuto && !c.usedAuto)
        fail('control current battle auto without adventure history');
    }
    for (const o of r.pendingExchanges)
      if (c.nodeControl[o.nodeId]?.usedAuto)
        fail('exchange offer exists for auto-resolved node');
  }

  // イベント状態はシードから再生成した内容と一致すること（箱・候補のリロール防止）
  if (!isPlainObject(r.eventStates)) fail('eventStates invalid');
  for (const [nodeId, state] of Object.entries(r.eventStates)) {
    const node = nodes.get(nodeId);
    if (!node || node.type !== 'event') fail(`eventStates key is not an event node: ${nodeId}`);
    if (!deepEqual(state, buildEventState(r.seed, node))) {
      fail(`eventStates for ${nodeId} does not match the seed-derived state`);
    }
  }
}

// 旧Phase02プロフィール移行: 既存解放・素材・金貨・デッキ・初回フラグを保持し、
// 新規項目は初期値。未記録の周回数・強敵討伐数は捏造せず legacyUnknown で明示する。
// Beta 0.2移行: 25枚構築に必要な初期カード5枚分を一度だけ補完し、
// 既存20枚デッキ（保存デッキ含む）へ不足分を追加して25枚にする。
// 既存編成は削除せず、進行中ランのデッキは旧20枚のまま継続する。
// beta02DeckMigration フラグで二重取得を防ぐ。移行失敗時は例外となり
// 元データは呼び出し側で保持される（ここでは入力を変更しない）。
export function applyBeta02Migration(p) {
  if (p.beta02DeckMigration === true) return p;
  ensureOwnedCardCounts(p);
  // 既に所持している分は再付与しない（素材変換による二重取得防止）。
  // 25枚編成に必要な初期所持枚数までだけ補完する。
  const need = {};
  for (const id of BETA02_MIGRATION_GRANT) need[id] = (need[id] || 0) + 1;
  const grant = [];
  for (const [id, n] of Object.entries(need))
    for (let i = p.ownedCardCounts[id] || 0; i < n; i++) grant.push(id);
  if (grant.length) grantCards(p, grant);
  if (Array.isArray(p.deck) && p.deck.length === LEGACY_PLAYER_DECK_SIZE)
    p.deck = [...p.deck, ...BETA02_MIGRATION_GRANT];
  ensureDeckRoom(p);
  for (const deck of p.deckRoom?.decks || []) {
    const total = Object.values(deck.cards || {}).reduce((a, n) => a + n, 0);
    if (total === LEGACY_PLAYER_DECK_SIZE)
      for (const id of BETA02_MIGRATION_GRANT)
        deck.cards[id] = (deck.cards[id] || 0) + 1;
  }
  p.beta02DeckMigration = true;
  syncProfileDeckMirror(p);
  return p;
}
export function migrateProfileData(data, opts = {}) {
  if (!isPlainObject(data)) throw new Error('invalid profile: not an object');
  if (data.version === PROFILE_VERSION) {
    const p = clone(data); ensureAffection(p); ensureTutorial(p);
    // Phase 09: 旧セーブの special.pink / ticketPost を初期値補完＋初期配布
    ensureTicketOffice(p); ensureTicketPost(p); ensureTutorial(p);
    ensurePhase26Fields(p); validateProfileData(p, opts); return p;
  }
  if (data.version === PHASE06_PROFILE_VERSION) {
    // Phase 06.1: オート項目を初期値で追加（過去のオート実績は捏造しない）
    const p = clone(data);
    p.version = PROFILE_VERSION;
    ensureAutoProgress(p);
    ensureAffection(p);
    ensureTicketOffice(p); ensureTicketPost(p); ensureTutorial(p);
    ensurePhase26Fields(p); validateProfileData(p, opts);
    return p;
  }
  if (data.version === BETA02_PROFILE_VERSION) {
    // Phase 06: skip項目追加＋既存クリア記録への初回30枚補填（1回のみ）
    const p = clone(data);
    p.version = PROFILE_VERSION;
    ensureSkipProgress(p);
    applySkipLegacyCompensation(p);
    ensureAutoProgress(p);
    ensureAffection(p);
    ensureTicketOffice(p); ensureTicketPost(p); ensureTutorial(p);
    ensurePhase26Fields(p); validateProfileData(p, opts);
    return p;
  }
  if (data.version === BETA01_PROFILE_VERSION) {
    const p = clone(data);
    p.version = PROFILE_VERSION;
    ensureDeckRoom(p); ensureRestRoom(p); ensureTicketOffice(p);
    ensureOwnedCardCounts(p);
    applyBeta02Migration(p);
    ensureSkipProgress(p);
    applySkipLegacyCompensation(p);
    ensureAutoProgress(p);
    ensureAffection(p);
    ensureTicketOffice(p); ensureTicketPost(p); ensureTutorial(p);
    ensurePhase26Fields(p); validateProfileData(p, opts);
    return p;
  }
  if ([PHASE033E_PROFILE_VERSION, PREV_PROFILE_VERSION, PHASE033C_PROFILE_VERSION,
       PHASE033B_PROFILE_VERSION,
       PHASE032_PROFILE_VERSION, PHASE03_PROFILE_VERSION]
      .includes(data.version)) {
    // Phase 03.3C以前 → 03.3D: 書庫収集は既存の入手カードから同期し、
    // 遭遇記録は初回フラグから分かる分だけ補完する（履歴を捏造しない）。
    // Phase 03形式は星座収集も未記録のため空で開始する。
    // 休憩室の会話記録は空で開始し、仮衣装（メイド衣装）の解放を補う。
    // 育成・解放・衣装選択・カード・金貨・デッキ・星座収集は保持する。
    const p = clone(data);
    p.version = PROFILE_VERSION;
    if (!p.constellation) p.constellation = { toy: emptyCountryConstellation() };
    for (const byDiff of Object.values(p.constellation))
      for (const prog of Object.values(byDiff))
        if (prog && !prog.counts) prog.counts = {};
    if (!p.library) p.library = emptyLibraryProgress();
    syncLibraryCollection(p);
    ensureDeckRoom(p);
    ensureRestRoom(p);
    // Phase 03.3E: 切符売り場は空で開始する（路線はおもちゃの国のみ無料解放。
    // 記念切符は既存の攻略履歴から判定できる分だけ同期する）。
    ensureTicketOffice(p);
    // Phase 03.3I: 解放フラグ→所持枚数。解放済み1枚＋保存/初期デッキ
    // 編成枚数までを所持として移行する（獲得履歴は生成しない）。
    ensureOwnedCardCounts(p);
    normalizeLegacyGrantResults(p);
    applyBeta02Migration(p);
    ensureSkipProgress(p);
    applySkipLegacyCompensation(p);
    ensureAutoProgress(p);
    ensureAffection(p);
    ensureTicketOffice(p); ensureTicketPost(p); ensureTutorial(p);
    ensurePhase26Fields(p); validateProfileData(p, opts);
    return p;
  }
  if (data.version !== LEGACY_PROFILE_VERSION)
    throw new Error(`invalid profile: unsupported version ${data.version}`);
  const p = clone(data);
  p.version = PROFILE_VERSION;
  p.constellation = { toy: emptyCountryConstellation() };
  p.library = emptyLibraryProgress();
  p.memoryFragments = 0;
  p.cardLevels = {};
  p.leaderProgress = { traveler: { exp: 0 }, 'doll-girl': { exp: 0 } };
  p.countryProgress = { toy: emptyCountryStats() };
  if (p.flags?.finalbossFirst) {
    p.countryProgress.toy.normal.clears = 1; // 初回フラグから判断できる最低限のみ
    p.countryProgress.toy.normal.firstClear = true;
  }
  p.claimedRewards = [];
  p.unlockedOutfits = ['traveler-default', 'doll-girl-default', 'doll-girl-maid'];
  p.selectedOutfit = { traveler: 'traveler-default', 'doll-girl': 'doll-girl-default' };
  p.restRoom = emptyRestRoomProgress();
  p.ticketOffice = emptyTicketOfficeProgress();
  p.legacyUnknown = true;
  syncLibraryCollection(p);
  ensureDeckRoom(p);
  ensureRestRoom(p);
  ensureTicketOffice(p);
  ensureOwnedCardCounts(p);
  normalizeLegacyGrantResults(p);
  applyBeta02Migration(p);
  ensureSkipProgress(p);
  applySkipLegacyCompensation(p);
  ensureAutoProgress(p);
  ensureAffection(p);
    ensureTicketOffice(p); ensureTicketPost(p); ensureTutorial(p);
    ensurePhase26Fields(p); validateProfileData(p, opts);
  return p;
}
// 旧形式の召喚pending結果（重複=即変換）へ kind 等を補う。所持枚数の
// 履歴は不明なため ownedBefore/After は null とし、捏造しない。
function normalizeLegacyGrantResults(p) {
  const pending = p.ticketOffice?.summon?.pending;
  if (!pending?.results) return;
  for (const r of pending.results) {
    if (r.kind) continue;
    r.kind = r.isNew ? 'new' : 'converted';
    r.converted = r.kind === 'converted';
    r.ownedBefore = null;
    r.ownedAfter = r.isNew ? 1 : null;
    r.copyNumber = r.isNew ? 1 : null;
  }
}
function migrateRunControl(r) {
  // 旧ランは手動冒険として移行する（オート履歴を捏造しない）。
  // 確定済みマスは手動解決として記録し、帰還済みは統計記録済み扱いにする。
  if (!isPlainObject(r.control)) r.control = emptyRunControl();
  for (const [nodeId, record] of Object.entries(r.settled || {})) {
    if (!record.controlMode) record.controlMode = 'manual';
    if (!r.control.nodeControl[nodeId])
      r.control.nodeControl[nodeId] = {
        usedAuto: record.controlMode === 'auto',
        completedManual: record.controlMode !== 'auto',
      };
  }
  if (r.returnFinished) r.control.statsRecorded = true;
  return r;
}
export function migrateRunData(data) {
  if (!isPlainObject(data)) throw new Error('invalid run: not an object');
  if (data.version === RUN_VERSION) { validateRunData(data); return clone(data); }
  if (data.version === PHASE06_RUN_VERSION) {
    const r = clone(data);
    r.version = RUN_VERSION;
    migrateRunControl(r);
    validateRunData(r);
    return r;
  }
  if (data.version === PREV_RUN_VERSION) {
    // Phase 03 → 03.2: 進行中ランは従来マップのまま完了できる。
    // マップ種別が無い旧データは legacy として明示する（新規出発から星座マップ）。
    const r = clone(data);
    r.version = RUN_VERSION;
    if (!r.map.kind) r.map.kind = 'legacy';
    migrateRunControl(r);
    validateRunData(r);
    return r;
  }
  if (data.version !== LEGACY_RUN_VERSION)
    throw new Error(`invalid run: unsupported version ${data.version}`);
  const r = clone(data);
  r.version = RUN_VERSION;
  r.difficulty = 'normal';
  // 旧ランは旧ルール（全Lv1）のまま継続する
  r.growthSnapshot = { cardLevels: {}, leaderId: r.leaderId, leaderLevel: 1, leaderExp: 0 };
  r.pendingExchanges = [];
  r.prepNodeId = null;
  if (r.map && !r.map.kind) r.map.kind = 'legacy';
  r.earned = { coins: r.coinsEarned || 0, fragments: r.materialsEarned || 0, memory: 0, exp: 0 };
  migrateRunControl(r);
  validateRunData(r);
  return r;
}
// プロフィールとランの照合（スナップショット改変・未解放デッキ等の拒否）
export function validateProfileRun(profile, run, opts = {}) {
  const fail = (msg) => { throw new Error(`invalid profile/run: ${msg}`); };
  validateProfileData(profile, opts);
  validateRunData(run);
  if (!profile.unlockedLeaders.includes(run.leaderId)) fail('run leader is not unlocked');
  if (run.lawId !== null && !profile.unlockedLaws.includes(run.lawId)) fail('run law is not unlocked');
  for (const id of run.deck)
    if (!profile.unlockedCards.includes(id)) fail(`run deck has locked card: ${id}`);
  for (const [id, n] of Object.entries(deckCardCounts(run.deck)))
    if (n > ownedCountOf(profile, id))
      fail(`run deck copies exceed owned count for ${id}: ${n} > owned ${ownedCountOf(profile, id)}`);
  for (const [id, lv] of Object.entries(run.growthSnapshot.cardLevels)) {
    if (!profile.unlockedCards.includes(id)) fail(`snapshot card is locked: ${id}`);
    if (lv > cardLevelOf(profile, id)) fail(`snapshot level exceeds profile level: ${id}`);
  }
  if (run.growthSnapshot.leaderExp > leaderExpOf(profile, run.leaderId))
    fail('snapshot leader exp exceeds profile exp');
  for (const target of Object.values(run.tempBuffs))
    if (!profile.unlockedCards.includes(target)) fail(`temp buff target is locked: ${target}`);
  for (const o of run.pendingExchanges)
    if (!profile.unlockedCards.includes(o.cardId)) fail(`exchange offer card is locked: ${o.cardId}`);
  if (run.control?.usedAuto &&
      !autoUnlockStatus(profile, run.country || 'toy', run.difficulty || 'normal').unlocked)
    fail('run used auto play without manual clear unlock');
  return true;
}

export function serializeProfile(profile, opts = {}) {
  // 書庫収集は保存直前に同期する（入力は変更しない）。達成・遭遇の
  // 同期漏れを改変と誤判定しないための措置で、読込側の検証は厳格なまま。
  let data = clone(profile);
  if (isPlainObject(data) && data.version !== PROFILE_VERSION)
    data = migrateProfileData(data, opts);
  if (isPlainObject(data?.library)) syncLibraryCollection(data);
  if (isPlainObject(data)) { ensurePhase26Fields(data); ensureDeckRoom(data); ensureRestRoom(data); ensureTicketOffice(data); ensureTicketPost(data); ensureOwnedCardCounts(data); ensureSkipProgress(data); ensureAutoProgress(data); ensureTutorial(data); }
  validateProfileData(data, opts);
  return JSON.stringify(data);
}

export function deserializeProfile(json, opts = {}) {
  let data;
  try { data = typeof json === 'string' ? JSON.parse(json) : json; }
  catch { throw new Error('invalid profile: not JSON'); }
  return migrateProfileData(data, opts);
}

export function serializeRun(run) {
  const data = clone(run);
  if (isPlainObject(data) && data.version === RUN_VERSION) migrateRunControl(data);
  validateRunData(data);
  return JSON.stringify(data);
}

export function deserializeRun(json) {
  let data;
  try { data = typeof json === 'string' ? JSON.parse(json) : json; }
  catch { throw new Error('invalid run: not JSON'); }
  return migrateRunData(data);
}

// ---------------------------------------------------------------- Phase 03.1検収: 一体型チェックポイント
// profile と run は同時に確定する。旧2キーは読取互換・復旧用に残し、新キーを優先。
// 最新版のプロフィール拡張（deckRoom/restRoom/ticketOffice等）は serializeProfile の
// 同期・検証を経由するため、そのまま一体型キーに含まれる。
export const CHECKPOINT_KEY = 'storybook-phase03-checkpoint';
export const OLD_PROFILE_KEY = 'storybook-phase02-profile';
export const OLD_RUN_KEY = 'storybook-phase02-run';
// Closed Beta 0.1: 保存形式は固定キー＋スキーマ版で管理する。ゲーム版表示が
// 変わってもキーは変えず、旧形式 {profile, run} は schemaVersion 1 として移行する。
export const SAVE_SCHEMA_VERSION = 2;
export const GAME_VERSION = 'closed-beta-0.2';
export const GAME_VERSION_LABEL = 'Closed Beta 0.2';
export const SAVE_BACKUP_KEY = 'storybook-beta-save-backup';

function validateBattleCheckpoint(battle, run) {
  if (battle === null || battle === undefined) return null;
  const fail = m => { throw new Error(`invalid checkpoint battle: ${m}`); };
  if (!isPlainObject(battle)) fail('not an object');
  if (typeof battle.nodeId !== 'string' || !battle.nodeId) fail('nodeId is required');
  if (!isPlainObject(battle.state)) fail('state is required');
  if (!run) fail('battle checkpoint requires an active run');
  const node = run.map?.layers?.flat?.().find(n => n.id === battle.nodeId);
  if (!node) fail(`unknown node: ${battle.nodeId}`);
  if (!NODE_KIND[node.type]) fail(`node is not a battle node: ${battle.nodeId}`);
  if (run.settled?.[battle.nodeId]) fail('battle node is already settled');
  return clone(battle);
}

export function serializeCheckpoint(profile, run = null, battle = null, meta = {}, opts = {}) {
  // serializeProfile が同期済みコピーを検証して返す。run との照合も保存前に行い、
  // 検証失敗時は既存チェックポイントに一切触らない。
  const p = JSON.parse(serializeProfile(profile, opts));
  const normalizedRun = run === null ? null : clone(run);
  if (normalizedRun?.version === RUN_VERSION) migrateRunControl(normalizedRun);
  if (normalizedRun !== null) validateProfileRun(p, normalizedRun, opts);
  const b = validateBattleCheckpoint(battle, normalizedRun);
  return JSON.stringify({
    schema: 'storybook-checkpoint',
    schemaVersion: SAVE_SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    savedAt: meta.savedAt || new Date().toISOString(),
    playSeconds: Number.isFinite(meta.playSeconds) ? Math.max(0, Math.floor(meta.playSeconds)) : 0,
    profile: p, run: normalizedRun, battle: b,
  });
}
export function deserializeCheckpoint(json, opts = {}) {
  let data;
  try { data = typeof json === 'string' ? JSON.parse(json) : json; }
  catch { throw new Error('invalid checkpoint: not JSON'); }
  if (!isPlainObject(data)) throw new Error('invalid checkpoint: not an object');
  const schemaVersion = data.schemaVersion ?? 1;
  if (!Number.isInteger(schemaVersion) || schemaVersion < 1)
    throw new Error('invalid checkpoint: bad schemaVersion');
  if (schemaVersion > SAVE_SCHEMA_VERSION)
    throw new Error(`invalid checkpoint: unsupported schemaVersion ${schemaVersion} (data is preserved)`);
  const rawProfile = Object.hasOwn(data, 'profile') ? data.profile : data;
  const p = deserializeProfile(rawProfile, opts);
  const r = data.run === null || data.run === undefined ? null : deserializeRun(data.run);
  if (r !== null && rawProfile?.version !== PROFILE_VERSION)
    ensureOwnedCardCounts(p, [r.deck]); // 移行時のみ進行中デッキ分を所持へ
  if (r !== null) validateProfileRun(p, r, opts);
  const battle = validateBattleCheckpoint(data.battle ?? null, r);
  return { profile: p, run: r, battle,
    schemaVersion, gameVersion: data.gameVersion ?? null,
    savedAt: typeof data.savedAt === 'string' ? data.savedAt : null,
    playSeconds: Number.isFinite(data.playSeconds) ? data.playSeconds : 0 };
}
export function writeCheckpoint(storage, profile, run = null, battle = null, meta = {}, opts = {}) {
  const raw = serializeCheckpoint(profile, run, battle, meta, opts);
  storage.setItem(CHECKPOINT_KEY, raw);
  return raw;
}
export function readCheckpoint(storage, opts = {}) {
  const current = storage.getItem(CHECKPOINT_KEY);
  if (current !== null) {
    // 新キーが壊れていても古いスナップショットへ暗黙に巻き戻さない。
    return deserializeCheckpoint(current, opts);
  }
  const oldProfile = storage.getItem(OLD_PROFILE_KEY);
  const oldRun = storage.getItem(OLD_RUN_KEY);
  if (oldProfile === null && oldRun === null) return { profile: null, run: null, battle: null, savedAt: null, playSeconds: 0 };
  if (oldProfile === null) throw new Error('invalid checkpoint: profile is missing');
  const p = deserializeProfile(oldProfile, opts);
  if (oldRun === null) return { profile: p, run: null, battle: null, savedAt: null, playSeconds: 0 };
  try {
    const r = deserializeRun(oldRun);
    ensureOwnedCardCounts(p, [r.deck]);
    validateProfileRun(p, r, opts);
    return { profile: p, run: r, battle: null, savedAt: null, playSeconds: 0 };
  } catch (e) {
    // 旧形式でランだけ破損した場合、正当な恒久進捗は保持し、復旧候補原本も残す。
    return { profile: p, run: null, battle: null, savedAt: null, playSeconds: 0, warning: `旧ランを復元できません：${e.message}` };
  }
}
export function prepareResume(profile, run = null, battle = null, opts = {}) {
  // 呼び出し側のオブジェクトを変更せず、JSON取込・自動復元で同じ復帰条件を使う。
  const s = deserializeCheckpoint(serializeCheckpoint(profile, run, battle, {}, opts), opts);
  if (!s.run) return { ...s, battle: null, screen: 'station', returned: false };
  if (s.run.status !== 'active') {
    finishReturn(s.profile, s.run);
    return { profile: s.profile, run: null, battle: null, screen: 'station', returned: true };
  }
  const screen = s.battle ? 'battle'
    : pendingExchangeOffers(s.run).length ? 'exchange'
    : s.run.prepNodeId ? 'bossprep' : 'map';
  return { ...s, screen, returned: false };
}
