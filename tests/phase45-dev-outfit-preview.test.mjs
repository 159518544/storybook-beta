// Phase 45 検証版で未解放衣装も着せ替え可能化
// 検証版opts時のみ未解放（入手方法未決定・Expert報酬含む）衣装を選択でき、
// 選択状態を保存・復元できる。解放済み扱いにはせず、通常版検証では拒否。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createProfile, ensureDifficultyProgress, ensureProfileFields,
  selectOutfit, serializeProfile, deserializeProfile,
  serializeCheckpoint, deserializeCheckpoint, writeCheckpoint,
  readCheckpoint, prepareResume,
} from '../src/run/run.js';
import { DEV_OUTFIT_PREVIEW_OPTS, devCheckpointRoundTrip }
  from '../src/dev/dev-core.js';

const root = new URL('..', import.meta.url).pathname;
const OPTS = DEV_OUTFIT_PREVIEW_OPTS;

function leadersUnlockedProfile() {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.countryProgress.magic.normal.clears = 1;
  p.countryProgress.magic.normal.firstClear = true;
  p.flags.finalbossFirst = true;
  p.flags.upperCountry = true;
  for (const id of ['doll-girl', 'magic-girl'])
    if (!p.unlockedLeaders.includes(id)) p.unlockedLeaders.push(id);
  for (const id of ['endless-play', 'endless-quest'])
    if (!p.unlockedLaws.includes(id)) p.unlockedLaws.push(id);
  p.tutorial = { ...p.tutorial, status: 'legacy', mode: 'skip',
    stage: 'done' };
  ensureDifficultyProgress(p);
  ensureProfileFields(p);
  return p;
}

test('phase45: 検証optsで未決定・Expert・魔法衣装を選択できる（解放はしない）', () => {
  const p = leadersUnlockedProfile();
  for (const [leaderId, outfitId] of [
    ['doll-girl', 'doll-girl-expert'],
    ['doll-girl', 'doll-girl-bunny'],
    ['magic-girl', 'magic-girl-witch'],
    ['magic-girl', 'magic-girl-swimsuit'],
  ]) {
    selectOutfit(p, leaderId, outfitId, OPTS);
    assert.equal(p.selectedOutfit[leaderId], outfitId);
    assert.ok(!p.unlockedOutfits.includes(outfitId),
      `${outfitId} は解放済みにしない`);
  }
});

test('phase45: optsなし（通常版）では未解放衣装を選択できない', () => {
  const p = leadersUnlockedProfile();
  assert.throws(() => selectOutfit(p, 'doll-girl', 'doll-girl-expert'),
    /not unlocked/);
  assert.throws(() => selectOutfit(p, 'magic-girl', 'magic-girl-witch'),
    /not unlocked/);
  assert.throws(
    () => selectOutfit(p, 'doll-girl', 'doll-girl-bunny', {}),
    /not unlocked/);
});

test('phase45: 未解放衣装の選択状態を検証optsで保存・復元できる', () => {
  const p = leadersUnlockedProfile();
  selectOutfit(p, 'doll-girl', 'doll-girl-expert', OPTS);
  selectOutfit(p, 'magic-girl', 'magic-girl-white-gold', OPTS);
  // プロフィール往復
  const restored = deserializeProfile(serializeProfile(p, OPTS), OPTS);
  assert.equal(restored.selectedOutfit['doll-girl'], 'doll-girl-expert');
  assert.equal(restored.selectedOutfit['magic-girl'],
    'magic-girl-white-gold');
  assert.ok(!restored.unlockedOutfits.includes('doll-girl-expert'));
  // チェックポイント往復・ストレージ往復・復帰準備
  const raw = serializeCheckpoint(p, null, null, {}, OPTS);
  const cp = deserializeCheckpoint(raw, OPTS);
  assert.equal(cp.profile.selectedOutfit['doll-girl'], 'doll-girl-expert');
  const store = new Map();
  const storage = {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: k => store.delete(k),
  };
  writeCheckpoint(storage, p, null, null, {}, OPTS);
  assert.equal(readCheckpoint(storage, OPTS)
    .profile.selectedOutfit['magic-girl'], 'magic-girl-white-gold');
  assert.equal(prepareResume(p, null, null, OPTS)
    .profile.selectedOutfit['doll-girl'], 'doll-girl-expert');
  // 検証版セーブ往復ヘルパー
  assert.equal(devCheckpointRoundTrip(p)
    .profile.selectedOutfit['doll-girl'], 'doll-girl-expert');
});

test('phase45: 通常版検証では未解放衣装選択セーブを拒否する', () => {
  const p = leadersUnlockedProfile();
  selectOutfit(p, 'doll-girl', 'doll-girl-bunny', OPTS);
  const raw = serializeCheckpoint(p, null, null, {}, OPTS);
  assert.throws(() => deserializeCheckpoint(raw), /invalid profile/);
  assert.throws(() => serializeProfile(p), /invalid profile/);
  assert.throws(() => prepareResume(p), /invalid profile/);
});

test('phase45: 検証optsでも解放済み偽装（unlockedOutfits改変）は拒否する', () => {
  for (const id of ['doll-girl-expert', 'doll-girl-bunny',
    'magic-girl-witch']) {
    const p = leadersUnlockedProfile();
    p.unlockedOutfits.push(id);
    assert.throws(() => serializeProfile(p, OPTS), /invalid profile/, id);
  }
  // 別リーダーの衣装選択は検証optsでも拒否
  const p = leadersUnlockedProfile();
  p.selectedOutfit['doll-girl'] = 'magic-girl-witch';
  assert.throws(() => serializeProfile(p, OPTS), /invalid profile/);
  assert.throws(
    () => selectOutfit(p, 'doll-girl', 'magic-girl-witch', OPTS),
    /not for/);
});

test('phase45: UIは検証版でのみ有効化され通常ビルドに有効化コードがない', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  // 有効化は __DEV_ONLY__ マーカー内のみ
  const devBlock = app.match(
    /\/\*__DEV_ONLY_START__\*\/([\s\S]*?)\/\*__DEV_ONLY_END__\*\//)[1];
  assert.ok(devBlock.includes('lockedOutfitPreview = true'));
  assert.ok(devBlock.includes('allowLockedOutfitSelection: true'));
  assert.ok(devBlock.includes('検証用・未解放'));
  const stripped = app.replace(
    /\/\*__DEV_ONLY_START__\*\/[\s\S]*?\/\*__DEV_ONLY_END__\*\//g, '');
  assert.ok(!stripped.includes('allowLockedOutfitSelection: true'));
  assert.ok(!stripped.includes('検証用・未解放'));
  assert.ok(!stripped.includes('storybook-dev11'));
});
