// Phase 06.3 好感度・キャラクター交流システム（独立モジュール）。
// リーダーLvと独立。低下なし・戦闘性能影響なし・乱数/抽選に影響しない。
// 旧セーブは不足項目の補完のみで、過去実績から好感度を自動生成しない。
import {
  AFFECTION_CONFIG, AFFECTION_CHARACTERS, GIFTS, GIFT_MAP,
  GIFT_PREFERENCES, GIFT_DROP_TABLE, BOND_REWARD_SLOTS,
  SPECIAL_CONVERSATIONS, OUTINGS, CHARACTER_STORIES,
} from '../data/affection-masters.js';

const has = (obj, id) => Object.prototype.hasOwnProperty.call(obj || {}, id);

export function emptyAffectionProgress() {
  return { totalPoints: 0, guideShown: false };
}
export function ensureAffection(profile) {
  if (!profile.affection || typeof profile.affection !== 'object' ||
      Array.isArray(profile.affection)) profile.affection = {};
  for (const id of Object.keys(AFFECTION_CHARACTERS))
    if (!profile.affection[id] || typeof profile.affection[id] !== 'object')
      profile.affection[id] = emptyAffectionProgress();
  if (!profile.giftInventory || typeof profile.giftInventory !== 'object' ||
      Array.isArray(profile.giftInventory)) profile.giftInventory = {};
  if (!profile.bondRewards || typeof profile.bondRewards !== 'object' ||
      Array.isArray(profile.bondRewards)) profile.bondRewards = {};
  if (!profile.affectionEvents || typeof profile.affectionEvents !== 'object' ||
      Array.isArray(profile.affectionEvents)) profile.affectionEvents = {};
  for (const id of Object.keys(AFFECTION_CHARACTERS)) {
    if (!profile.bondRewards[id] || typeof profile.bondRewards[id] !== 'object')
      profile.bondRewards[id] = {};
    const ev = profile.affectionEvents[id] ||
      (profile.affectionEvents[id] = {});
    for (const k of ['conversations', 'stories', 'outings'])
      if (!ev[k] || typeof ev[k] !== 'object') ev[k] = {};
  }
  if (!profile.storyProgress || typeof profile.storyProgress !== 'object' ||
      Array.isArray(profile.storyProgress)) profile.storyProgress = {};
  for (const id of Object.keys(AFFECTION_CHARACTERS)) {
    const sp = profile.storyProgress[id] ||
      (profile.storyProgress[id] = {});
    if (!sp.cgUnlocked || typeof sp.cgUnlocked !== 'object')
      sp.cgUnlocked = {};
    if (sp.resume !== null && typeof sp.resume !== 'object')
      sp.resume = null;
    if (sp.resume === undefined) sp.resume = null;
  }
  // 到達済みRankの衣装報酬を静かに反映（旧セーブ移行・二重通知なし）
  syncBondRewardOutfits(profile);
  return profile.affection;
}
export const isAffectionTarget = (characterId) =>
  has(AFFECTION_CHARACTERS, characterId);
export function affectionUnlocked(profile, characterId) {
  const def = AFFECTION_CHARACTERS[characterId];
  return !!def && (profile.unlockedLeaders || []).includes(def.unlockLeaderId);
}
// Rank帯の必要ptと累計
export function pointsForRank(rank) {
  const band = AFFECTION_CONFIG.pointsPerRank
    .find(b => rank >= b.from && rank <= b.to);
  return band ? band.points : null;
}
export function cumulativePointsForRank(rank) {
  let total = 0;
  for (let r = 1; r < rank; r++) total += pointsForRank(r) || 0;
  return total;
}
export function affectionRank(totalPoints) {
  const max = AFFECTION_CONFIG.maxRank;
  let rank = 1, rest = Math.max(0, Math.floor(totalPoints || 0));
  while (rank < max) {
    const need = pointsForRank(rank);
    if (rest < need) break;
    rest -= need; rank++;
  }
  return { rank, pointsInRank: rank >= max ? rest : rest,
    pointsToNext: rank >= max ? 0 : pointsForRank(rank) - rest,
    requiredForNext: rank >= max ? 0 : pointsForRank(rank),
    isMax: rank >= max, totalPoints: Math.max(0, Math.floor(totalPoints || 0)) };
}
// 衣装報酬の解放同期（Phase 06.5）。
// 現在Rankが報酬枠に到達していれば bondRewards を解放済みにし、
// 衣装IDを unlockedOutfits へ一度だけ追加する。既にRank到達済みの
// 旧セーブ（状態が 'unimplemented' のまま）も次回読み込みで反映され、
// 通知は出さない（二重通知・二重付与防止）。戻り値は今回新たに
// 解放した衣装ID一覧。
export function syncBondRewardOutfits(profile) {
  const newly = [];
  if (!profile || typeof profile !== 'object') return newly;
  if (!profile.affection || !profile.bondRewards) return newly;
  for (const characterId of Object.keys(AFFECTION_CHARACTERS)) {
    const prog = profile.affection[characterId];
    if (!prog) continue;
    const { rank } = affectionRank(prog.totalPoints);
    if (!profile.bondRewards[characterId])
      profile.bondRewards[characterId] = {};
    for (const slot of BOND_REWARD_SLOTS) {
      if (slot.type !== 'outfit' || !slot.contentId) continue;
      if (rank < slot.rank) continue;
      // Phase 06.6: 新規解放は該当話の読了が条件。既に解放済みの
      // 旧セーブ（unlockedOutfits入り）は剥奪しない。
      const already = Array.isArray(profile.unlockedOutfits) &&
        profile.unlockedOutfits.includes(slot.contentId);
      const storyRead = !slot.storyId ||
        !!profile.affectionEvents?.[characterId]?.stories?.[slot.storyId];
      if (!already && !storyRead) continue;
      const cur = profile.bondRewards[characterId][slot.rank];
      if (!cur || cur === 'locked' || cur === 'unimplemented')
        profile.bondRewards[characterId][slot.rank] = 'unlocked';
      if (Array.isArray(profile.unlockedOutfits) &&
          !profile.unlockedOutfits.includes(slot.contentId)) {
        profile.unlockedOutfits.push(slot.contentId);
        newly.push(slot.contentId);
      }
    }
  }
  return newly;
}
// 表示名管理: 名付けイベント読了前は本名を表示しない。
export function characterDisplayName(profile, characterId) {
  const def = AFFECTION_CHARACTERS[characterId];
  if (!def) return characterId;
  const reveal = def.nameReveal;
  if (!reveal) return def.name;
  ensureAffection(profile);
  const read = !!profile.affectionEvents?.[characterId]
    ?.stories?.[reveal.storyId] ||
    !!profile.affectionEvents?.[characterId]?.stories?.['doll-naming'];
  const rank = affectionRank(
    profile.affection[characterId]?.totalPoints || 0).rank;
  return read && rank >= reveal.requiredRank
    ? reveal.revealedName : def.name;
}
export function affectionStatus(profile, characterId) {
  ensureAffection(profile);
  const prog = profile.affection[characterId] || emptyAffectionProgress();
  const st = affectionRank(prog.totalPoints);
  const nextReward = BOND_REWARD_SLOTS.find(s => s.rank > st.rank) || null;
  return { characterId, unlocked: affectionUnlocked(profile, characterId),
    guideShown: !!prog.guideShown, nextRewardRank: nextReward?.rank ?? null,
    ...st };
}
// 好感度加算。複数Rank同時上昇・最大超過なし（累計は記録し続ける）。
export function addAffection(profile, characterId, points, source = '') {
  ensureAffection(profile);
  if (!isAffectionTarget(characterId) || !affectionUnlocked(profile, characterId))
    return null;
  const amount = Math.max(0, Math.floor(points || 0));
  if (!amount) return null;
  const prog = profile.affection[characterId];
  const before = affectionRank(prog.totalPoints);
  prog.totalPoints += amount;
  const after = affectionRank(prog.totalPoints);
  const unlockedRewards = [];
  if (after.rank > before.rank) {
    for (const slot of BOND_REWARD_SLOTS)
      if (slot.rank > before.rank && slot.rank <= after.rank) {
        const cur = profile.bondRewards[characterId][slot.rank];
        if (!cur || cur === 'locked')
          profile.bondRewards[characterId][slot.rank] =
            slot.contentId ? 'unlocked' : 'unimplemented';
        unlockedRewards.push(slot.rank);
      }
  }
  const newlyUnlockedOutfits = syncBondRewardOutfits(profile);
  return { characterId, source, points: amount, newlyUnlockedOutfits,
    fromRank: before.rank, toRank: after.rank,
    rankUp: after.rank > before.rank, unlockedRewards,
    totalPoints: prog.totalPoints };
}
export function bondRewardStatus(profile, characterId) {
  ensureAffection(profile);
  const { rank } = affectionStatus(profile, characterId);
  return BOND_REWARD_SLOTS.map(slot => {
    const saved = profile.bondRewards[characterId][slot.rank];
    const storyId = slot.type === 'story' ? slot.contentId : slot.storyId;
    const read = storyId
      ? !!profile.affectionEvents?.[characterId]?.stories?.[storyId]
      : false;
    let state;
    if (saved === 'claimed') state = saved;
    else if (read) state = 'viewed';
    else if (rank < slot.rank) state = 'locked';
    else state = slot.contentId ? 'unlocked' : 'unimplemented';
    return { ...slot, state, storyRead: read };
  });
}
export function claimBondReward(profile, characterId, rank) {
  const slot = bondRewardStatus(profile, characterId).find(s => s.rank === rank);
  if (!slot) throw new Error(`unknown bond reward rank: ${rank}`);
  if (slot.state === 'locked') throw new Error('bond reward not reached');
  if (slot.state === 'unimplemented')
    throw new Error('bond reward content not implemented');
  if (slot.state === 'claimed' || slot.state === 'viewed')
    throw new Error('bond reward already claimed');
  profile.bondRewards[characterId][rank] = 'claimed';
  return slot;
}
// 贈り物
export function giftPointsFor(characterId, giftId) {
  const gift = GIFT_MAP[giftId];
  if (!gift) throw new Error(`unknown giftId: ${giftId}`);
  const pref = GIFT_PREFERENCES[characterId]?.[giftId] || 'normal';
  const mult = AFFECTION_CONFIG.preferenceMultipliers[pref] ?? 1;
  return { gift, preference: pref, multiplier: mult,
    points: Math.round(gift.basePoints * mult) };
}
export function grantGift(profile, giftId, count = 1, source = '') {
  ensureAffection(profile);
  if (!GIFT_MAP[giftId]) throw new Error(`unknown giftId: ${giftId}`);
  const n = Math.max(0, Math.floor(count));
  if (!n) return null;
  profile.giftInventory[giftId] = (profile.giftInventory[giftId] || 0) + n;
  return { giftId, count: n, ownedAfter: profile.giftInventory[giftId], source };
}
// 消費と好感度上昇を一体確定（不足時は一切変更しない）
export function sendGift(profile, characterId, giftId, count = 1) {
  ensureAffection(profile);
  if (!affectionUnlocked(profile, characterId))
    throw new Error('affection character not unlocked');
  const n = Math.floor(count);
  if (!Number.isInteger(n) || n < 1) throw new Error('gift count must be positive');
  const owned = profile.giftInventory[giftId] || 0;
  if (owned < n) throw new Error(`gift not enough: ${giftId} (${owned}/${n})`);
  const { points, preference, multiplier } = giftPointsFor(characterId, giftId);
  profile.giftInventory[giftId] = owned - n;
  if (profile.giftInventory[giftId] === 0) delete profile.giftInventory[giftId];
  const result = addAffection(profile, characterId, points * n, 'gift');
  return { giftId, count: n, pointsEach: points, pointsTotal: points * n,
    preference, multiplier, ownedAfter: profile.giftInventory[giftId] || 0,
    ...result };
}
// 共通アイテム獲得処理（冒険報酬・実績・個別ストーリー・お出かけ等で共用）。
// 人形の少女加入前でも獲得・保存できる（所持上限なし）。
export function grantGiftCommon(profile, giftId, count = 1, source = '') {
  return grantGift(profile, giftId, count, source);
}
// 入手抽選（Phase 06.5: 既存報酬と独立した追加抽選・複数当選可）。
// 専用乱数ストリームを呼び出し側で渡す。戦闘乱数・カード抽選に影響しない。
// manual=false（オート解決）はNのみ。回想の旅では呼び出さない。
export function rollGiftDrops(profile, tableKey, manual, rng) {
  const entries = GIFT_DROP_TABLE[tableKey];
  if (!entries?.length) return [];
  const drops = [];
  for (const e of entries) {
    const gift = GIFT_MAP[e.giftId];
    if (!gift) continue;
    if (!manual && gift.rarity !== 'N') continue; // オートはNのみ
    if (rng() < e.rate)
      drops.push(grantGiftCommon(profile, e.giftId, e.count || 1, tableKey));
  }
  return drops;
}
// 互換用（単一抽選として最初の当選だけを返す）
export function rollGiftDrop(profile, tableKey, manual, rng) {
  return rollGiftDrops(profile, tableKey, manual, rng)[0] || null;
}
// 交流イベント初回のみ加算（再閲覧で無限獲得しない）
export function completeAffectionEvent(profile, characterId, kind, eventId) {
  ensureAffection(profile);
  const defs = { conversations: SPECIAL_CONVERSATIONS,
    stories: CHARACTER_STORIES, outings: OUTINGS }[kind];
  if (!defs) throw new Error(`unknown affection event kind: ${kind}`);
  const key = { conversations: 'conversationId', stories: 'storyId',
    outings: 'outingId' }[kind];
  const def = defs.find(d => d[key] === eventId && d.characterId === characterId);
  if (!def) throw new Error(`unknown affection event: ${eventId}`);
  if (def.implemented === false)
    throw new Error('affection event content not implemented');
  const st = affectionStatus(profile, characterId);
  if (!st.unlocked) throw new Error('affection character not unlocked');
  if (st.rank < (def.requiredRank || 1))
    throw new Error('affection rank not enough');
  const seen = profile.affectionEvents[characterId][kind];
  if (seen[eventId]) return { firstTime: false, points: 0, eventId, kind };
  seen[eventId] = true;
  const awardKey = { conversations: 'specialConversationFirst',
    stories: 'storyFirst', outings: 'outingFirst' }[kind];
  const result = addAffection(profile, characterId,
    AFFECTION_CONFIG.awards[awardKey], kind);
  return { firstTime: true, points: AFFECTION_CONFIG.awards[awardKey],
    eventId, kind, ...result };
}
export function validateAffectionData(profile, fail) {
  if (profile.affection !== undefined) {
    if (!profile.affection || typeof profile.affection !== 'object' ||
        Array.isArray(profile.affection)) fail('affection must be an object');
    for (const [id, prog] of Object.entries(profile.affection)) {
      if (!isAffectionTarget(id)) fail(`affection unknown character: ${id}`);
      if (!prog || typeof prog !== 'object' ||
          !Number.isInteger(prog.totalPoints) || prog.totalPoints < 0)
        fail(`affection.${id}.totalPoints invalid`);
    }
  }
  if (profile.giftInventory !== undefined) {
    if (!profile.giftInventory || typeof profile.giftInventory !== 'object' ||
        Array.isArray(profile.giftInventory)) fail('giftInventory must be an object');
    for (const [id, n] of Object.entries(profile.giftInventory))
      if (!GIFT_MAP[id] || !Number.isInteger(n) || n < 1)
        fail(`giftInventory invalid: ${id}`);
  }
  if (profile.bondRewards !== undefined) {
    if (!profile.bondRewards || typeof profile.bondRewards !== 'object' ||
        Array.isArray(profile.bondRewards)) fail('bondRewards must be an object');
    const states = ['locked', 'unimplemented', 'unlocked', 'viewed', 'claimed'];
    for (const [id, rewards] of Object.entries(profile.bondRewards)) {
      if (!isAffectionTarget(id)) fail(`bondRewards unknown character: ${id}`);
      for (const [rank, state] of Object.entries(rewards || {}))
        if (!BOND_REWARD_SLOTS.some(s => s.rank === Number(rank)) ||
            !states.includes(state))
          fail(`bondRewards invalid: ${id}/${rank}`);
    }
  }
}
export function validateStoryProgress(profile, fail, knownCgIds) {
  if (profile.storyProgress === undefined) return;
  if (!profile.storyProgress || typeof profile.storyProgress !== 'object' ||
      Array.isArray(profile.storyProgress))
    fail('storyProgress must be an object');
  for (const [id, sp] of Object.entries(profile.storyProgress)) {
    if (!isAffectionTarget(id)) fail(`storyProgress unknown character: ${id}`);
    if (!sp || typeof sp !== 'object') fail(`storyProgress.${id} invalid`);
    if (sp.cgUnlocked !== undefined) {
      if (!sp.cgUnlocked || typeof sp.cgUnlocked !== 'object' ||
          Array.isArray(sp.cgUnlocked))
        fail(`storyProgress.${id}.cgUnlocked invalid`);
      for (const [cgId, v] of Object.entries(sp.cgUnlocked))
        if ((knownCgIds && !knownCgIds.has(cgId)) || v !== true)
          fail(`storyProgress cg invalid: ${cgId}`);
    }
    if (sp.resume !== undefined && sp.resume !== null) {
      const r = sp.resume;
      if (!r || typeof r !== 'object' ||
          !CHARACTER_STORIES.some(s => s.storyId === r.storyId &&
            s.characterId === id) ||
          !Number.isInteger(r.index) || r.index < 0)
        fail(`storyProgress.${id}.resume invalid`);
    }
  }
  // 読了フラグは既知ストーリー（旧 doll-naming 含む）のみ
  const stories = profile.affectionEvents?.['doll-girl']?.stories;
  if (stories && typeof stories === 'object')
    for (const [sid, v] of Object.entries(stories))
      if (v !== true || (sid !== 'doll-naming' &&
          !CHARACTER_STORIES.some(s => s.storyId === sid)))
        fail(`affectionEvents story invalid: ${sid}`);
}
// 交換所での贈り物購入（Phase 06.5 指定価格・回数制限なし・一括交換可）。
// 金貨不足時は一切変更しない。カード所持上限3枚とは別管理。
export function buyGift(profile, giftId, count = 1) {
  ensureAffection(profile);
  const gift = GIFT_MAP[giftId];
  if (!gift?.exchange) throw new Error(`gift not exchangeable: ${giftId}`);
  const n = Math.floor(count);
  if (!Number.isInteger(n) || n < 1)
    throw new Error('gift count must be positive');
  const { currency, price } = gift.exchange;
  const field = { coins: 'coins', fragments: 'materials',
    memory: 'memoryFragments' }[currency];
  const total = price * n;
  if (!field || (profile[field] || 0) < total)
    throw new Error(`not enough ${currency}: need ${total}`);
  profile[field] -= total;
  const granted = grantGiftCommon(profile, giftId, n, 'exchange');
  return { ...granted, currency, price, totalPrice: total,
    balance: profile[field] };
}
