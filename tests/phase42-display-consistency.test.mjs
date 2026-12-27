// Phase 42 難易度追加に伴う国別・チュートリアル表示の整合修正（回帰）
// 表示文言と表示判定のみ。カード性能・戦闘・報酬・セーブ形式は不変。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createProfile, serializeProfile, deserializeProfile,
  difficultyStatus, difficultyDescription, hardStarCompletionText,
  tutorialTicketDifficulties, tutorialTicketState,
  constellationStatus, memorialTicketStatus,
  CHECKPOINT_KEY, OLD_PROFILE_KEY, OLD_RUN_KEY,
} from '../src/run/run.js';
import { COUNTRIES, DIFFICULTIES, OUTFITS } from '../src/data/growth.js';
import { MEMORIAL_TICKETS } from '../src/data/ticket-office.js';

const root = new URL('..', import.meta.url).pathname;

test('phase42: 難易度説明は国別ボス名で生成され未実装国は準備中を含む', () => {
  // おもちゃHard（実装済み）: 人形の少女・準備中なし
  const toyHard = difficultyDescription('toy', 'hard');
  assert.match(toyHard, /人形の少女/);
  assert.match(toyHard, /直接対決1戦/);
  assert.doesNotMatch(toyHard, /準備中|天才魔法少女|\{bossName\}/);
  // 魔法Hard（未実装）: 天才魔法少女・準備中・おもちゃのボス名なし
  const magicHard = difficultyDescription('magic', 'hard');
  assert.match(magicHard, /天才魔法少女/);
  assert.match(magicHard, /現在は準備中です/);
  assert.doesNotMatch(magicHard, /人形の少女|\{bossName\}/);
  // Expert/Lunatic: 両国とも国別ボス名＋準備中（1回だけ）
  for (const cid of ['toy', 'magic']) {
    const boss = COUNTRIES.find(c => c.countryId === cid).bossName;
    for (const did of ['expert', 'lunatic']) {
      const text = difficultyDescription(cid, did);
      assert.ok(text.includes(boss), `${cid}/${did}: ${text}`);
      assert.equal(text.split('現在は準備中です').length - 1, 1);
      assert.doesNotMatch(text, /\{bossName\}/);
    }
  }
  // Normalは既存文のまま（両国共通）
  for (const cid of ['toy', 'magic'])
    assert.equal(difficultyDescription(cid, 'normal'),
      '既存ルートを攻略する通常の冒険。');
  // difficultyStatus 経由でも国別に返る（UI表示経路）
  const p = createProfile();
  assert.match(difficultyStatus(p, 'magic', 'hard').description,
    /天才魔法少女/);
  assert.match(difficultyStatus(p, 'toy', 'hard').description,
    /人形の少女/);
  // マスター側に特定国ボス名の固定文が残っていない（将来の国追加対策）
  for (const d of DIFFICULTIES.slice(1)) {
    assert.ok(d.description.includes('{bossName}'), d.difficultyId);
    assert.doesNotMatch(d.description, /人形の少女|天才魔法少女/);
  }
});

test('phase42: 書庫Hard完成度は実装国=1星・未実装国=準備中', () => {
  const p = createProfile();
  const toyHard = constellationStatus(p, 'toy', 'hard');
  const magicHard = constellationStatus(p, 'magic', 'hard');
  assert.equal(hardStarCompletionText('toy', toyHard),
    'Hard完成度：0 / 1星（最終ボス直接対決）');
  assert.equal(hardStarCompletionText('toy', { count: 1, total: 14 }),
    'Hard完成度：1 / 1星（最終ボス直接対決）');
  const magicText = hardStarCompletionText('magic', magicHard);
  assert.match(magicText, /準備中/);
  assert.doesNotMatch(magicText, /Hard未実装/);
  // UI側に旧固定文が残っていない
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes('hardStarCompletionText(book.countryId, hard)'));
  assert.doesNotMatch(app, /Hard未実装/);
});

test('phase42: チュートリアル切符はNormal・Hardの2枚でNormalのみ選択中', () => {
  assert.deepEqual(tutorialTicketDifficulties().map(d => d.difficultyId),
    ['normal', 'hard']);
  const normal = tutorialTicketState('normal');
  assert.equal(normal.selected, true);
  assert.equal(normal.locked, false);
  assert.equal(normal.subText, '練習・切符消費なし');
  assert.equal(normal.notice, null);
  const hard = tutorialTicketState('hard');
  assert.equal(hard.selected, false);
  assert.equal(hard.locked, true);
  assert.equal(hard.notice, 'はじまりの島はNormal（練習）のみです。');
  // UI側: 全難易度を並べる旧生成・誤通知が残っていない
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes('tutorialTicketDifficulties()'));
  assert.doesNotMatch(app, /Hardは未実装のため選択できません/);
});

test('phase42: 同種の旧文言（Hard衣装・Hard記念切符）が整合している', () => {
  const outfit = OUTFITS.find(o => o.outfitId === 'doll-girl-hard');
  assert.doesNotMatch(outfit.unlockText + outfit.lockedReason, /Hard未実装/);
  assert.match(outfit.unlockText, /Hard初回完全手動クリアで解放/); // Phase 44で衣装制作済み
  assert.equal(outfit.unlockedByDefault, false); // 解放状態は不変
  const memorial = MEMORIAL_TICKETS
    .find(m => m.memorialId === 'memorial-toy-hard');
  assert.doesNotMatch(memorial.conditionText + memorial.text, /未実装/);
  // 条件自体は従来どおり（Hard初回クリアで取得可能）
  const p = createProfile();
  p.countryProgress.toy.hard.clears = 1;
  p.countryProgress.toy.hard.firstClear = true;
  const status = memorialTicketStatus(p)
    .find(m => m.memorialId === 'memorial-toy-hard');
  assert.equal(status.conditionSatisfied, true);
});

test('phase42: セーブ互換（キー・形式・ID不変、旧セーブ往復）', () => {
  assert.equal(CHECKPOINT_KEY, 'storybook-phase03-checkpoint');
  assert.equal(OLD_PROFILE_KEY, 'storybook-phase02-profile');
  assert.equal(OLD_RUN_KEY, 'storybook-phase02-run');
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes("const prefix = 'storybook-dev11:';"));
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl'))
    p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play'))
    p.unlockedLaws.push('endless-play');
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(restored.countryProgress.toy.normal.clears, 1);
  assert.match(difficultyStatus(restored, 'magic', 'hard').description,
    /天才魔法少女.*準備中|準備中/);
});
