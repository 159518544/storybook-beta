// Phase 06.6 個別ストーリー・イベントCG
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  createProfile, ensureProfileFields, serializeCheckpoint,
  deserializeCheckpoint, selectOutfit,
} from '../src/run/run.js';
import {
  addAffection, characterDisplayName, cumulativePointsForRank,
} from '../src/run/affection.js';
import {
  storyEpisodeStatus, canReadStory, completeStory, markStoryCgSeen,
  storyCgUnlocked, storyGalleryStatus, saveStoryResume,
  storyResumeOf,
} from '../src/run/story.js';
import { STORY_EPISODES, STORY_CGS } from '../src/data/story-masters.js';

const dollProfile = (rank = 1) => {
  const p = createProfile();
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.leaderId = 'doll-girl';
  ensureProfileFields(p);
  if (rank > 1) addAffection(p, 'doll-girl',
    cumulativePointsForRank(rank), 'test');
  return p;
};
const readThrough = (p, upto) => {
  for (let ep = 1; ep <= upto; ep++)
    completeStory(p, 'doll-girl', `doll-story-${ep}`);
};

test('構成: 全10話・Rank10ごと・CG5枚・素材実在', () => {
  assert.equal(STORY_EPISODES.length, 10);
  STORY_EPISODES.forEach((ep, i) => {
    assert.equal(ep.episode, i + 1);
    assert.equal(ep.requiredRank, (i + 1) * 10);
    assert.ok(ep.lines.length >= 15, ep.title);
    assert.ok(ep.lines.every(l => l.text && l.text.length > 0));
  });
  assert.deepEqual(STORY_EPISODES.map(e => e.title),
    ['窓の向こう側', 'ほどけたリボン', '私の名前', '届かなかった約束',
     '時計が鳴るまで', '動かなくなった友達', '明日も、ここで', '星の川',
     '私が見つけたもの', 'まだ白いページ']);
  assert.equal(STORY_CGS.length, 5);
  for (const cg of STORY_CGS)
    assert.ok(existsSync(new URL(`../${cg.file}`, import.meta.url)), cg.file);
  assert.ok(existsSync(new URL('../assets/story/bg_lounge.png',
    import.meta.url)));
  // CG行が該当話に存在する
  for (const cg of STORY_CGS) {
    const ep = STORY_EPISODES[cg.episode - 1];
    assert.equal(ep.cgId, cg.cgId);
    assert.ok(ep.lines.some(l => l.cg === cg.cgId), cg.cgId);
  }
});

test('解放順序: Rank到達＋前話読了、順番閲覧', () => {
  const p = dollProfile(100); // 高Rankでも第1話から
  let st = storyEpisodeStatus(p, 'doll-girl');
  assert.equal(st[0].state, 'unread');
  assert.equal(st[1].state, 'locked');
  assert.match(st[1].lockReason, /第1話/);
  assert.equal(canReadStory(p, 'doll-girl', 'doll-story-2'), false);
  assert.throws(() => completeStory(p, 'doll-girl', 'doll-story-2'),
    /not unlocked/);
  readThrough(p, 3);
  st = storyEpisodeStatus(p, 'doll-girl');
  assert.deepEqual(st.slice(0, 4).map(s => s.state),
    ['read', 'read', 'read', 'unread']);
  // Rank不足では解放されない
  const q = dollProfile(10);
  completeStory(q, 'doll-girl', 'doll-story-1');
  const stq = storyEpisodeStatus(q, 'doll-girl');
  assert.equal(stq[1].state, 'locked');
  assert.match(stq[1].lockReason, /Rank20/);
});

test('読了: 初回+20・再閲覧重複なし・CG解放', () => {
  const p = dollProfile(20);
  const before = p.affection['doll-girl'].totalPoints;
  const r1 = completeStory(p, 'doll-girl', 'doll-story-1');
  assert.equal(r1.firstTime, true); assert.equal(r1.points, 20);
  assert.equal(p.affection['doll-girl'].totalPoints, before + 20);
  const r2 = completeStory(p, 'doll-girl', 'doll-story-2');
  assert.equal(r2.cgId, 'cg1-new-ribbon');
  assert.equal(r2.cgNewlyUnlocked, true);
  assert.ok(storyCgUnlocked(p, 'doll-girl', 'cg1-new-ribbon'));
  const again = completeStory(p, 'doll-girl', 'doll-story-2');
  assert.equal(again.firstTime, false); assert.equal(again.points, 0);
  assert.equal(p.affection['doll-girl'].totalPoints, before + 40);
  // ギャラリー状態
  const gal = storyGalleryStatus(p, 'doll-girl');
  assert.equal(gal[0].unlocked, true);
  assert.equal(gal[1].unlocked, false);
  // CG到達時点での解放（読了前）
  const q = dollProfile(40);
  readThrough(q, 3);
  assert.equal(markStoryCgSeen(q, 'doll-girl', 'cg2-waiting-girl'), true);
  assert.equal(markStoryCgSeen(q, 'doll-girl', 'cg2-waiting-girl'), false);
  assert.ok(storyCgUnlocked(q, 'doll-girl', 'cg2-waiting-girl'));
});

test('名前変更: 第3話読了でルディア表示', () => {
  const p = dollProfile(30);
  assert.equal(characterDisplayName(p, 'doll-girl'), '人形の少女');
  readThrough(p, 2);
  assert.equal(characterDisplayName(p, 'doll-girl'), '人形の少女');
  const r = completeStory(p, 'doll-girl', 'doll-story-3');
  assert.equal(r.nameRevealed, true);
  assert.equal(characterDisplayName(p, 'doll-girl'), 'ルディア');
});

test('衣装: Rank50/100＋該当話読了で解放', () => {
  const p = dollProfile(100);
  assert.ok(!p.unlockedOutfits.includes('doll-girl-bond50'));
  readThrough(p, 4);
  assert.ok(!p.unlockedOutfits.includes('doll-girl-bond50'));
  const r5 = completeStory(p, 'doll-girl', 'doll-story-5');
  assert.deepEqual(r5.newlyUnlockedOutfits, ['doll-girl-bond50']);
  selectOutfit(p, 'doll-girl', 'doll-girl-bond50');
  readThrough(p, 9);
  assert.ok(!p.unlockedOutfits.includes('doll-girl-bond100'));
  const r10 = completeStory(p, 'doll-girl', 'doll-story-10');
  assert.deepEqual(r10.newlyUnlockedOutfits, ['doll-girl-bond100']);
  selectOutfit(p, 'doll-girl', 'doll-girl-bond100');
  // 全CG解放
  assert.ok(storyGalleryStatus(p, 'doll-girl').every(c => c.unlocked));
});

test('セーブ: 読了・CG・中断位置の往復と改変拒否', () => {
  const p = dollProfile(20);
  completeStory(p, 'doll-girl', 'doll-story-1');
  saveStoryResume(p, 'doll-girl', 'doll-story-2', 7);
  const restored = deserializeCheckpoint(serializeCheckpoint(p, null, null));
  assert.equal(storyResumeOf(restored.profile, 'doll-girl',
    'doll-story-2'), 7);
  assert.equal(storyEpisodeStatus(restored.profile, 'doll-girl')[0].state,
    'read');
  // 未知CGの改変は拒否
  const q = dollProfile(20);
  q.storyProgress['doll-girl'].cgUnlocked['cg-unknown'] = true;
  assert.throws(
    () => deserializeCheckpoint(serializeCheckpoint(q, null, null)),
    /storyProgress cg invalid/);
  // 未知ストーリー読了フラグは拒否
  const r = dollProfile(20);
  r.affectionEvents['doll-girl'].stories['doll-story-99'] = true;
  assert.throws(
    () => deserializeCheckpoint(serializeCheckpoint(r, null, null)),
    /affectionEvents story invalid/);
});

test('UI構造: ノベル・アルバム・時計ギャラリー', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url),
    'utf8');
  for (const tid of ['novel', 'novel-stage', 'novel-text', 'novel-auto',
      'novel-log-toggle', 'novel-skip', 'novel-hide-ui', 'novel-close',
      'story-list', 'cg-gallery', 'station-clock-gallery'])
    assert.ok(app.includes(tid), tid);
  assert.match(app, /function startNovel\(storyId\)/);
  assert.match(app, /function novelEl\(\)/);
  assert.match(app, /function galleryEl\(\)/);
});
