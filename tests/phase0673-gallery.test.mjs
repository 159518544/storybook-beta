// Phase 06.7.3 日常イベント廃止に伴うCGギャラリー整理
// 方針: 日常イベントおよび日常イベントCGは今後実装しない。
// ギャラリーは個別ストーリーCGのみ一覧表示し、キャラクター別管理は維持。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createProfile, ensureProfileFields, serializeProfile,
  deserializeProfile,
} from '../src/run/run.js';
import {
  addAffection, cumulativePointsForRank,
} from '../src/run/affection.js';
import {
  completeStory, storyGalleryStatus, storyEpisodeStatus,
} from '../src/run/story.js';
import { STORY_CGS } from '../src/data/story-masters.js';

const appJs = readFileSync(new URL('../src/ui/app.js', import.meta.url),
  'utf8');
const styleCss = readFileSync(new URL('../src/ui/style.css',
  import.meta.url), 'utf8');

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

test('ギャラリーUI: 日常イベントCGタブ・準備中表示が存在しない', () => {
  assert.ok(!appJs.includes('gallery-tab-'), 'タブ用testidが残っている');
  assert.ok(!appJs.includes("'日常イベントCG'"), '日常イベントCGラベルが残っている');
  assert.ok(!appJs.includes('日常イベントCGは今後追加されます'),
    '準備中相当の案内文が残っている');
  assert.ok(!appJs.includes("category === 'daily'"),
    '日常カテゴリ分岐が残っている');
  assert.ok(!styleCss.includes('.gallery-tabs'), 'タブ用CSSが残っている');
  // 個別ストーリーCG一覧の導線は維持
  assert.ok(appJs.includes('storyGalleryStatus(profile, galleryState.characterId)'));
  assert.ok(appJs.includes("galleryState = { characterId: 'doll-girl', viewCgId: null }"));
});

test('CGマスター: 個別ストーリーCGのみ・キャラクター別管理を維持', () => {
  assert.equal(STORY_CGS.length, 5);
  for (const cg of STORY_CGS) {
    assert.equal(cg.category, 'story', cg.cgId);
    assert.equal(cg.characterId, 'doll-girl', cg.cgId);
  }
  const gal = storyGalleryStatus(dollProfile(100), 'doll-girl');
  assert.equal(gal.length, 5);
  assert.ok(gal.every(c => c.category === 'story'));
  // 未登録キャラクターでは空（将来のリーダー追加時にデータ追加で対応）
  assert.deepEqual(storyGalleryStatus(dollProfile(100), 'traveler'), []);
});

test('セーブ互換: 旧セーブ往復でストーリー・CG解放状態を維持', () => {
  const p = dollProfile(100);
  for (let ep = 1; ep <= 10; ep++)
    completeStory(p, 'doll-girl', `doll-story-${ep}`);
  const restored = deserializeProfile(serializeProfile(p));
  ensureProfileFields(restored);
  assert.ok(storyGalleryStatus(restored, 'doll-girl')
    .every(c => c.unlocked));
  assert.ok(storyEpisodeStatus(restored, 'doll-girl')
    .every(s => s.state === 'read'));
});

test('セーブ互換: 日常CG関連の未知項目があっても読み込める', () => {
  // 旧版で日常CG関連項目が保存されていた場合を想定し、未知項目付き
  // セーブが拒否されず、個別ストーリー側の状態が壊れないことを確認する。
  const p = dollProfile(20);
  completeStory(p, 'doll-girl', 'doll-story-1');
  completeStory(p, 'doll-girl', 'doll-story-2');
  const json = JSON.parse(serializeProfile(p));
  json.dailyCgUnlocked = { 'daily-1': true };
  if (json.storyProgress?.['doll-girl'])
    json.storyProgress['doll-girl'].dailyCgUnlocked = { 'daily-1': true };
  const restored = deserializeProfile(JSON.stringify(json));
  ensureProfileFields(restored);
  const gal = storyGalleryStatus(restored, 'doll-girl');
  assert.equal(gal.length, 5);
  assert.equal(gal[0].unlocked, true);
});
