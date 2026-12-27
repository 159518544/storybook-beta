// Phase 03.3C デッキ編成室: 表示定義・編成操作・分析の純粋ヘルパ
// UI描画は app.js、保存デッキの永続化は run.js が担う。ここでは
// フィルター/並び替え/追加削除可否/分析計算/リーダー関連判定を
// テスト可能な純粋関数として分離する。AI評価・おすすめ・自動編成は行わない。
import { CARD_MAP, COLLECTIBLE_CARDS, CARD_FACTION_DEFS, CARD_FACTION_LABELS, cardFactionSearchText } from '../data/cards.js';
import { resolveCard } from '../data/growth.js';
import { PLAYER_DECK_SIZE } from '../data/run-masters.js';
import {
  SYNERGY_TAGS, SYNERGY_TAG_LABELS, synergyTagsOf, synergyRolesOf,
} from '../data/deck-synergy.js';
export { SYNERGY_TAGS, SYNERGY_TAG_LABELS };

// 背景1672x941基準の配置（%）。左右掲示板・中央窓・テーブルに合わせる。
export const DECK_ROOM_DEFS = {
  stage: { width: 1672, height: 941 },
  leftBoard: { left: 3.2, top: 10.5, width: 27.5, height: 58 },
  rightBoard: { left: 69.3, top: 10.5, width: 27.5, height: 58 },
  leaderWindow: { left: 36, top: 7, width: 28, height: 62 },
  storageBoxes: { left: 4, top: 70, width: 27, height: 19 },
  displayStand: { left: 39.5, top: 71, width: 21, height: 20 },
  strategyMeter: { left: 71, top: 68.5, width: 24, height: 22 },
};

export const FACTION_LABELS = CARD_FACTION_LABELS; // Phase 30: 所属国マスターから生成
export const KIND_LABELS = { unit: 'ユニット', spell: 'スペル' };
export const RARITY_ORDER = { N: 0, R: 1, SR: 2, UR: 3, TOKEN: 4 };
export const DECK_SORTS = [
  { id: 'cost', label: 'コスト順' },
  { id: 'name', label: '名前順' },
  { id: 'rarity', label: 'レア度順' },
  { id: 'level', label: 'Lv順' },
  { id: 'faction', label: '所属国順' },
];

export const deckTotalCount = (counts) =>
  Object.values(counts || {}).reduce((sum, n) => sum + n, 0);

// 所持カード一覧の行データ（現在Lvの実性能を参照する）
// levelOf: 冒険中は出発時スナップショットLvを渡す（省略時はプロフィールLv）
export function ownedCardEntries(profile, counts, levelOf = null) {
  const unlocked = new Set(profile.unlockedCards || []);
  return COLLECTIBLE_CARDS
    .filter(card => unlocked.has(card.cardId))
    .map(card => {
      const level = levelOf ? levelOf(card.cardId)
        : profile.cardLevels?.[card.cardId] ?? 1;
      return {
        cardId: card.cardId, level, inDeck: counts?.[card.cardId] || 0,
        owned: profile.ownedCardCounts?.[card.cardId] ?? 1,
        def: resolveCard(card.cardId, level),
        tags: synergyTagsOf(resolveCard(card.cardId, level)),
      };
    });
}

export function filterOwnedCards(entries, { query = '', faction = 'all',
  kind = 'all', rarity = 'all', cost = 'all', tag = 'all',
  ownedState = 'all', inDeckState = 'all', level = 'all' } = {}) {
  const q = query.trim().toLowerCase();
  const deckTotal = entries.reduce((sum, e) => sum + (e.inDeck || 0), 0);
  return entries.filter(entry => {
    const { def } = entry;
    if (faction !== 'all' && def.faction !== faction) return false;
    if (kind !== 'all' && def.kind !== kind) return false;
    if (rarity !== 'all' && def.rarity !== rarity) return false;
    if (cost !== 'all') {
      if (cost === '7+') { if (def.cost < 7) return false; }
      else if (def.cost !== Number(cost)) return false;
    }
    if (tag !== 'all' && !(entry.tags || synergyTagsOf(def)).includes(tag))
      return false;
    if (ownedState === 'full' && entry.owned < 3) return false;
    if (ownedState === 'partial' && entry.owned >= 3) return false;
    if (inDeckState === 'in' && !(entry.inDeck > 0)) return false;
    if (inDeckState === 'out' && entry.inDeck > 0) return false;
    if (inDeckState === 'addable' &&
        (entry.inDeck >= Math.min(3, entry.owned) ||
          deckTotal >= PLAYER_DECK_SIZE)) return false;
    if (level !== 'all') {
      if (level === '1' && entry.level !== 1) return false;
      else if (level === '2-4' && (entry.level < 2 || entry.level > 4))
        return false;
      else if (level === '5-9' && (entry.level < 5 || entry.level > 9))
        return false;
      else if (level === '10' && entry.level !== 10) return false;
    }
    if (q && !def.name.toLowerCase().includes(q) &&
        !entry.cardId.toLowerCase().includes(q) &&
        !cardFactionSearchText(def).toLowerCase().includes(q) &&
        !(def.text || '').toLowerCase().includes(q) &&
        !(entry.tags || []).some(t =>
          SYNERGY_TAG_LABELS[t]?.includes(query.trim()))) return false;
    return true;
  });
}

export function sortOwnedCards(entries, sortId = 'cost') {
  const byCostName = (a, b) => a.def.cost - b.def.cost ||
    a.def.name.localeCompare(b.def.name, 'ja');
  const sorted = [...entries];
  switch (sortId) {
    case 'name':
      sorted.sort((a, b) => a.def.name.localeCompare(b.def.name, 'ja') || byCostName(a, b));
      break;
    case 'rarity':
      sorted.sort((a, b) => RARITY_ORDER[b.def.rarity] - RARITY_ORDER[a.def.rarity] ||
        byCostName(a, b));
      break;
    case 'level':
      sorted.sort((a, b) => b.level - a.level || byCostName(a, b));
      break;
    case 'faction':
      sorted.sort((a, b) => a.def.faction.localeCompare(b.def.faction) || byCostName(a, b));
      break;
    default:
      sorted.sort(byCostName);
  }
  return sorted;
}

// 編成中カードの行データ（コスト→名前順で安定表示）
export function deckEntries(profile, counts, levelOf = null) {
  return Object.entries(counts || {})
    .filter(([, n]) => n > 0)
    .map(([cardId, count]) => {
      const level = levelOf ? levelOf(cardId)
        : profile.cardLevels?.[cardId] ?? 1;
      return { cardId, count, level, def: resolveCard(cardId, level) };
    })
    .sort((a, b) => a.def.cost - b.def.cost ||
      a.def.name.localeCompare(b.def.name, 'ja'));
}

// 追加可否（未解放・トークン・同一3枚・25枚上限を拒否）
export function canAddToDeck(profile, counts, cardId, deckSize = PLAYER_DECK_SIZE) {
  const card = CARD_MAP[cardId];
  if (!card) return { ok: false, reason: '未知のカードです' };
  if (card.token || !card.collectible)
    return { ok: false, reason: 'トークンは編成できません' };
  if (!profile.unlockedCards?.includes(cardId))
    return { ok: false, reason: '未解放のカードです' };
  if ((counts?.[cardId] || 0) >= 3)
    return { ok: false, reason: '同一カードは3枚までです' };
  const owned = profile.ownedCardCounts?.[cardId] ?? 1;
  if ((counts?.[cardId] || 0) >= owned)
    return { ok: false, reason: `所持${owned}枚までしか編成できません` };
  if (deckTotalCount(counts) >= deckSize)
    return { ok: false, reason: `デッキは${deckSize}枚までです` };
  return { ok: true, reason: '' };
}

export function addToDeckCounts(profile, counts, cardId, deckSize = PLAYER_DECK_SIZE) {
  if (!canAddToDeck(profile, counts, cardId, deckSize).ok) return null;
  return { ...counts, [cardId]: (counts[cardId] || 0) + 1 };
}

export function removeFromDeckCounts(counts, cardId) {
  if (!(counts?.[cardId] > 0)) return null;
  const next = { ...counts, [cardId]: counts[cardId] - 1 };
  if (next[cardId] <= 0) delete next[cardId];
  return next;
}

export function deckWarnings(counts, deckSize = PLAYER_DECK_SIZE) {
  const total = deckTotalCount(counts);
  const warnings = [];
  if (total < deckSize) warnings.push(`あと${deckSize - total}枚必要です（確定には${deckSize}枚必要）`);
  if (total > deckSize) warnings.push(`${total - deckSize}枚超過しています`);
  for (const [cardId, n] of Object.entries(counts || {}))
    if (n > 3) warnings.push(`${CARD_MAP[cardId]?.name || cardId}が3枚を超えています`);
  return warnings;
}

// 基本分析: 現在Lvの実コストで集計する
export function analyzeDeck(profile, counts, levelOf = null) {
  const entries = deckEntries(profile, counts, levelOf);
  const total = deckTotalCount(counts);
  const manaCurve = Array.from({ length: 9 }, (_, cost) => ({
    cost, label: cost === 8 ? '8+' : String(cost), count: 0,
  }));
  const byFaction = Object.fromEntries(CARD_FACTION_DEFS.map(f => [f.id, 0]));
  const byRarity = { N: 0, R: 0, SR: 0, UR: 0 };
  let units = 0, spells = 0, costSum = 0, levelSum = 0;
  const byTag = Object.fromEntries(SYNERGY_TAGS.map(t => [t.id, 0]));
  const synergyPairs = Object.fromEntries(SYNERGY_TAGS.map(t =>
    [t.id, { tag: t.id, label: t.label, maker: 0, user: 0 }]));
  for (const entry of entries) {
    const bucket = Math.min(entry.def.cost, 8);
    manaCurve[bucket].count += entry.count;
    costSum += entry.def.cost * entry.count;
    if (entry.def.kind === 'unit') units += entry.count;
    else spells += entry.count;
    if (byFaction[entry.def.faction] !== undefined)
      byFaction[entry.def.faction] += entry.count;
    if (byRarity[entry.def.rarity] !== undefined)
      byRarity[entry.def.rarity] += entry.count;
    levelSum += entry.level * entry.count;
    for (const tag of synergyTagsOf(entry.def)) byTag[tag] += entry.count;
    for (const tag of SYNERGY_TAGS) {
      const roles = synergyRolesOf(entry.def, tag.id);
      if (roles.maker) synergyPairs[tag.id].maker += entry.count;
      if (roles.user) synergyPairs[tag.id].user += entry.count;
    }
  }
  const roles = {
    draw: byTag.draw, heal: byTag.heal, guard: byTag.guard,
    rush: byTag.rush, buff: byTag.buff, destroy: byTag.destroy,
    resurrect: byTag.resurrect, summon: byTag.summon,
  };
  const mainSynergies = Object.values(synergyPairs)
    .filter(x => x.maker + x.user > 0)
    .sort((a, b) => (b.maker + b.user) - (a.maker + a.user) ||
      a.tag.localeCompare(b.tag));
  return {
    total, manaCurve, costSum,
    averageCost: total ? costSum / total : 0,
    units, spells,
    unitRatio: total ? units / total : 0,
    spellRatio: total ? spells / total : 0,
    byFaction, byRarity, entries,
    averageLevel: total ? levelSum / total : 0,
    byTag, roles, synergyPairs, mainSynergies,
  };
}

// カード効果・キーワードから関連タグを導出する（データ定義に基づく判定のみ）
export function cardRelationTags(def) {
  const tags = [...synergyTagsOf(def)];
  const effects = def.effects || [];
  if (effects.some(e => e.effect === 'summonToken')) tags.push('token');
  if (effects.some(e => e.effect === 'resurrect')) tags.push('resurrect');
  if (effects.some(e => e.trigger === 'onDeath' || e.trigger === 'onAllyDeath' ||
      e.effect === 'buffByDestroyed')) tags.push('death');
  if (effects.some(e => e.effect === 'draw')) tags.push('draw');
  if (effects.some(e => e.effect === 'healLeader')) tags.push('heal');
  if (effects.some(e => e.effect === 'buff' || e.effect === 'buffAtk')) tags.push('buff');
  if ((def.keywords || []).includes('guard')) tags.push('guard');
  return [...new Set(tags)];
}

// リーダー固有能力と関連する編成カード（根拠のない相性点数は出さない）
export const LEADER_RELATIONS = {
  traveler: [
    { tag: 'draw', label: 'ドロー', note: '技能「2マナで1ドロー」と合わせて手札を補充' },
    { tag: 'heal', label: 'リーダー回復', note: '開始時回復と合わせてHPを維持' },
  ],
  'doll-girl': [
    { tag: 'token', label: 'トークン生成', note: '小型人形を増やして修理ゲージを貯める' },
    { tag: 'resurrect', label: '再召喚', note: '修理ゲージの再召喚と合わせて墓地を活用' },
    { tag: 'death', label: '破壊時・破壊参照', note: 'ユニット破壊でゲージが貯まる能力と連動' },
  ],
};

export function leaderRelatedCards(profile, counts, leaderId) {
  const relations = LEADER_RELATIONS[leaderId] || [];
  const entries = deckEntries(profile, counts);
  return relations.map(relation => {
    const cards = entries
      .filter(entry => cardRelationTags(entry.def).includes(relation.tag))
      .map(entry => ({ cardId: entry.cardId, name: entry.def.name, count: entry.count }));
    return {
      ...relation, cards,
      copies: cards.reduce((sum, c) => sum + c.count, 0),
    };
  });
}

// ---- Phase 05.3 追加: 代表カード・平均Lv・undo/redo（純粋ヘルパ） ----
// 代表カード未設定（旧セーブ含む）時の自動選択:
// 採用枚数→コスト→cardId の順で決定的に選ぶ（レア度順ではない）。
export function autoCoverCardId(profile, counts) {
  const entries = deckEntries(profile, counts);
  if (!entries.length) return null;
  return [...entries].sort((a, b) =>
    b.count - a.count || b.def.cost - a.def.cost ||
    a.cardId.localeCompare(b.cardId))[0].cardId;
}
export function deckCoverCardId(profile, deck) {
  if (deck?.coverCardId && deck.cards?.[deck.coverCardId] > 0)
    return deck.coverCardId;
  return autoCoverCardId(profile, deck?.cards || {});
}
export function deckAverageLevel(profile, counts) {
  const total = deckTotalCount(counts);
  if (!total) return 0;
  return Object.entries(counts || {}).reduce((sum, [id, n]) =>
    sum + (profile.cardLevels?.[id] ?? 1) * n, 0) / total;
}

// undo/redo: counts のスナップショット履歴（不変に扱う）
export function createDeckHistory(counts = {}) {
  return { past: [], present: { ...counts }, future: [] };
}
export function pushDeckHistory(history, counts) {
  if (JSON.stringify(history.present) === JSON.stringify(counts))
    return history;
  return { past: [...history.past.slice(-49), history.present],
    present: { ...counts }, future: [] };
}
export function undoDeckHistory(history) {
  if (!history.past.length) return history;
  return { past: history.past.slice(0, -1),
    present: history.past[history.past.length - 1],
    future: [history.present, ...history.future] };
}
export function redoDeckHistory(history) {
  if (!history.future.length) return history;
  return { past: [...history.past, history.present],
    present: history.future[0], future: history.future.slice(1) };
}
