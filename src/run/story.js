// Phase 06.6 個別ストーリー進行管理（本文データと分離）。
// 解放条件: 好感度Rank到達＋前話読了（順番閲覧）。読了状態は
// affectionEvents.stories、CG解放・中断再開は storyProgress に保存する。
import { STORY_EPISODES, STORY_EPISODE_MAP, STORY_CGS, STORY_CG_MAP }
  from '../data/story-masters.js';
import {
  ensureAffection, affectionStatus, affectionUnlocked,
  completeAffectionEvent, syncBondRewardOutfits,
} from './affection.js';

export function storyRead(profile, characterId, storyId) {
  ensureAffection(profile);
  return !!profile.affectionEvents?.[characterId]?.stories?.[storyId];
}
// 全話の状態一覧（未解放・未読・読了済み）。未解放話の本文・CGは
// UI側で公開しない（ここではタイトルと条件のみ返す用途）。
export function storyEpisodeStatus(profile, characterId) {
  ensureAffection(profile);
  const rank = affectionStatus(profile, characterId).rank;
  const joined = affectionUnlocked(profile, characterId);
  return STORY_EPISODES
    .filter(e => e.characterId === characterId)
    .map((ep, i, arr) => {
      const read = storyRead(profile, characterId, ep.storyId);
      const prevRead = i === 0 ||
        storyRead(profile, characterId, arr[i - 1].storyId);
      const rankOk = rank >= ep.requiredRank;
      const unlocked = joined && rankOk && prevRead;
      return { storyId: ep.storyId, episode: ep.episode,
        title: ep.title, requiredRank: ep.requiredRank,
        cgId: ep.cgId, outfitReward: ep.outfitReward || null,
        read, rankOk, prevRead, unlocked,
        state: read ? 'read' : unlocked ? 'unread' : 'locked',
        lockReason: !joined ? '人形の少女の加入後に解放'
          : !rankOk ? `絆Rank${ep.requiredRank}到達で解放`
          : !prevRead ? `第${ep.episode - 1}話の読了で解放` : null };
    });
}
export function canReadStory(profile, characterId, storyId) {
  const st = storyEpisodeStatus(profile, characterId)
    .find(s => s.storyId === storyId);
  return !!st && (st.unlocked || st.read);
}
// CG到達時に解放（ギャラリーとアルバムでフラグ共有）
export function markStoryCgSeen(profile, characterId, cgId) {
  ensureAffection(profile);
  const cg = STORY_CG_MAP[cgId];
  if (!cg || cg.characterId !== characterId) return false;
  const box = profile.storyProgress[characterId].cgUnlocked;
  if (box[cgId]) return false;
  box[cgId] = true;
  return true;
}
export function storyCgUnlocked(profile, characterId, cgId) {
  ensureAffection(profile);
  if (profile.storyProgress[characterId].cgUnlocked[cgId]) return true;
  // 該当話読了済みならCGも解放済みとして扱う（旧状態の救済）
  const cg = STORY_CG_MAP[cgId];
  return !!cg && storyRead(profile, characterId,
    `doll-story-${cg.episode}`);
}
export function storyGalleryStatus(profile, characterId) {
  ensureAffection(profile);
  return STORY_CGS.filter(c => c.characterId === characterId).map(cg => ({
    ...cg, unlocked: storyCgUnlocked(profile, characterId, cg.cgId),
  }));
}
// 中断再開位置の保存・取得・消去
export function saveStoryResume(profile, characterId, storyId, index) {
  ensureAffection(profile);
  if (!STORY_EPISODE_MAP[storyId]) return;
  profile.storyProgress[characterId].resume =
    { storyId, index: Math.max(0, Math.floor(index) || 0) };
}
export function storyResumeOf(profile, characterId, storyId) {
  ensureAffection(profile);
  const r = profile.storyProgress[characterId].resume;
  return r && r.storyId === storyId ? r.index : 0;
}
export function clearStoryResume(profile, characterId) {
  ensureAffection(profile);
  profile.storyProgress[characterId].resume = null;
}
// 読了確定: 初回のみ好感度+20、CG解放、衣装解放同期、再開位置消去。
// 再閲覧では報酬・好感度を重複付与しない。
export function completeStory(profile, characterId, storyId) {
  ensureAffection(profile);
  const ep = STORY_EPISODE_MAP[storyId];
  if (!ep || ep.characterId !== characterId)
    throw new Error(`unknown story: ${storyId}`);
  if (!canReadStory(profile, characterId, storyId))
    throw new Error('story not unlocked');
  const alreadyRead = storyRead(profile, characterId, storyId);
  const outfitsBefore = new Set(profile.unlockedOutfits || []);
  let award = { firstTime: false, points: 0 };
  if (!alreadyRead)
    award = completeAffectionEvent(profile, characterId, 'stories', storyId);
  let cgNewly = false;
  if (ep.cgId) cgNewly = markStoryCgSeen(profile, characterId, ep.cgId);
  syncBondRewardOutfits(profile);
  const newlyUnlockedOutfits = (profile.unlockedOutfits || [])
    .filter(id => !outfitsBefore.has(id));
  clearStoryResume(profile, characterId);
  return { storyId, episode: ep.episode, title: ep.title,
    firstTime: award.firstTime, points: award.points || 0,
    fromRank: award.fromRank ?? null, toRank: award.toRank ?? null,
    rankUp: !!award.rankUp, cgId: ep.cgId, cgNewlyUnlocked: cgNewly,
    newlyUnlockedOutfits,
    nameRevealed: !!ep.nameRevealEpisode && award.firstTime };
}
