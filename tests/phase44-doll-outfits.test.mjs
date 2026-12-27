// Phase 44 着せ替え追加: 人形の少女7種（Hard報酬=黒薔薇、Expert報酬=桜振袖、
// 他5種は入手方法未決定）＋天才魔法少女8種（全て入手方法未決定で当面入手不可）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { OUTFITS } from '../src/data/growth.js';
import { outfitAssetFile } from '../src/data/assets.js';
import {
  createProfile, createRun, completeBattle, ensureDifficultyProgress,
  ensureProfileFields, selectOutfit, syncDifficultyRewardOutfits,
  serializeProfile, deserializeProfile,
} from '../src/run/run.js';
import { createDevProfile, setUnlocks, devCheckpointRoundTrip }
  from '../src/dev/dev-core.js';

const root = new URL('..', import.meta.url).pathname;
const NEW_IDS = ['doll-girl-marine-light', 'doll-girl-hard',
  'doll-girl-bunny', 'doll-girl-expert', 'doll-girl-maid-rose',
  'doll-girl-pajama', 'doll-girl-marine-navy'];
const PENDING_IDS = NEW_IDS.filter(id =>
  !['doll-girl-hard', 'doll-girl-expert'].includes(id));

function normalClearedProfile() {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true;
  p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl'))
    p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play'))
    p.unlockedLaws.push('endless-play');
  ensureDifficultyProgress(p);
  return p;
}
function hardClearedProfile() {
  const p = normalClearedProfile();
  p.countryProgress.toy.hard.clears = 1;
  p.countryProgress.toy.hard.firstClear = true;
  p.countryProgress.toy.hard.battlesWon = 1;
  p.skip.firstGrantClaimed.toy.hard = true;
  ensureDifficultyProgress(p);
  return p;
}

test('phase44: 着せ替え7種が衣装マスターと素材に登録されている', () => {
  const manifest = JSON.parse(
    readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const entry = manifest.phase44_doll_outfits_20261226;
  assert.ok(entry, 'manifest entry');
  assert.equal(entry.assets.length, 7);
  for (const id of NEW_IDS) {
    const outfit = OUTFITS.find(o => o.outfitId === id);
    assert.ok(outfit, id);
    assert.equal(outfit.leaderId, 'doll-girl');
    assert.equal(outfit.provisional, true);
    assert.match(outfit.name, /仮/); // 仮名
    assert.equal(outfit.unlockedByDefault, false);
    const file = outfitAssetFile(id);
    assert.ok(file && existsSync(root + file), `${id} file`);
    const rec = entry.assets.find(a => a.outfitId === id);
    assert.ok(rec, `${id} manifest`);
    assert.equal(rec.file, file);
    const sha = createHash('sha256')
      .update(readFileSync(root + file)).digest('hex');
    assert.equal(sha, rec.sha256, `${id} sha256`);
    assert.ok(existsSync(root + rec.reference), `${id} 原本保持`);
  }
  // 指定割り当て: シート1中央=Hard報酬、シート2左=Expert報酬
  const hard = OUTFITS.find(o => o.outfitId === 'doll-girl-hard');
  assert.deepEqual(hard.unlockCondition,
    { type: 'difficulty-clear', countryId: 'toy', difficulty: 'hard' });
  const expert = OUTFITS.find(o => o.outfitId === 'doll-girl-expert');
  assert.deepEqual(expert.unlockCondition,
    { type: 'difficulty-clear', countryId: 'toy', difficulty: 'expert' });
  assert.match(expert.unlockText, /Expert.*準備中/);
  for (const id of PENDING_IDS) {
    const outfit = OUTFITS.find(o => o.outfitId === id);
    assert.equal(outfit.unlockPending, true, id);
    assert.match(outfit.unlockText, /入手方法は未決定/);
  }
});

test('phase44: 初期状態では7種とも未解放で着替え不可', () => {
  const p = normalClearedProfile();
  ensureProfileFields(p);
  for (const id of NEW_IDS) {
    assert.ok(!p.unlockedOutfits.includes(id), id);
    assert.throws(() => selectOutfit(p, 'doll-girl', id), /not unlocked/);
  }
});

test('phase44: Hard初回完全手動クリアで黒薔薇のドレスを固定報酬として解放', () => {
  const profile = normalClearedProfile();
  const run = createRun(profile, { seed: 44, difficulty: 'hard' });
  const ret = completeBattle(profile, run, 'finalboss',
    { winner: 'player', endHp: 20 });
  assert.ok(profile.unlockedOutfits.includes('doll-girl-hard'));
  assert.ok(ret.fixedRewards.some(f =>
    f.type === 'outfit' && f.outfitId === 'doll-girl-hard'));
  // Expert・未決定5種は解放されない
  for (const id of NEW_IDS.filter(x => x !== 'doll-girl-hard'))
    assert.ok(!profile.unlockedOutfits.includes(id), id);
  // 着替え可能でセーブ往復でも保持される
  selectOutfit(profile, 'doll-girl', 'doll-girl-hard');
  const restored = deserializeProfile(serializeProfile(profile));
  assert.ok(restored.unlockedOutfits.includes('doll-girl-hard'));
  assert.equal(restored.selectedOutfit['doll-girl'], 'doll-girl-hard');
  // 再クリアでは二重付与しない
  const run2 = createRun(profile, { seed: 45, difficulty: 'hard' });
  const ret2 = completeBattle(profile, run2, 'finalboss',
    { winner: 'player', endHp: 20 });
  assert.ok(!ret2.fixedRewards.some(f => f.type === 'outfit'));
  assert.equal(profile.unlockedOutfits
    .filter(id => id === 'doll-girl-hard').length, 1);
});

test('phase44: Phase 44以前のHardクリア済み旧セーブは読み込みで解放される', () => {
  const p = hardClearedProfile();
  assert.ok(!p.unlockedOutfits.includes('doll-girl-hard'));
  assert.deepEqual(syncDifficultyRewardOutfits(p), ['doll-girl-hard']);
  assert.deepEqual(syncDifficultyRewardOutfits(p), []); // 冪等
  const restored = deserializeProfile(serializeProfile(p));
  assert.ok(restored.unlockedOutfits.includes('doll-girl-hard'));
});

test('phase44: Expert・未決定衣装の解放済み改変セーブは拒否される', () => {
  for (const id of ['doll-girl-expert', ...PENDING_IDS]) {
    const p = hardClearedProfile();
    ensureProfileFields(p);
    p.unlockedOutfits.push(id);
    assert.throws(() => deserializeProfile(serializeProfile(p)),
      /invalid profile/, id);
  }
  // Hard衣装もクリア記録なしでは拒否
  const q = normalClearedProfile();
  q.unlockedOutfits.push('doll-girl-hard');
  assert.throws(() => deserializeProfile(serializeProfile(q)),
    /invalid profile/);
});

test('phase44: 検証版の全解放はHard衣装を含みExpert・未決定を含まない', () => {
  const p = createDevProfile('rich');
  setUnlocks(p, { laws: 'all', outfits: 'all', stories: 'all' });
  assert.ok(p.unlockedOutfits.includes('doll-girl-hard'));
  assert.ok(!p.unlockedOutfits.includes('doll-girl-expert'));
  for (const id of PENDING_IDS)
    assert.ok(!p.unlockedOutfits.includes(id), id);
  devCheckpointRoundTrip(p); // セーブ検証を通る
});

test('phase44: UI表示（Phase 44・報酬衣装表示）', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(app.includes('reward-outfit-portrait'));
  assert.ok(app.includes('衣装解放'));
});

const MAGIC_IDS = ['magic-girl-alchemist', 'magic-girl-green-dress',
  'magic-girl-witch', 'magic-girl-beret', 'magic-girl-white-gold',
  'magic-girl-swimsuit', 'magic-girl-bunny-tailcoat', 'magic-girl-apron'];

test('phase44: 天才魔法少女着せ替え8種が登録され当面入手不可', () => {
  const manifest = JSON.parse(
    readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const entry = manifest.phase44_magic_outfits_20261226;
  assert.ok(entry, 'manifest entry');
  assert.equal(entry.assets.length, 8); // シート2左（実装済み）は除外
  const p = hardClearedProfile();
  p.countryProgress.magic.normal.clears = 1;
  p.countryProgress.magic.normal.firstClear = true;
  p.unlockedLeaders.push('magic-girl');
  p.unlockedLaws.push('endless-quest');
  ensureProfileFields(p);
  for (const id of MAGIC_IDS) {
    const outfit = OUTFITS.find(o => o.outfitId === id);
    assert.ok(outfit, id);
    assert.equal(outfit.leaderId, 'magic-girl');
    assert.equal(outfit.provisional, true);
    assert.match(outfit.name, /仮/);
    assert.equal(outfit.unlockPending, true);
    assert.match(outfit.unlockText, /入手方法は未決定/);
    const file = outfitAssetFile(id);
    assert.ok(file && existsSync(root + file), `${id} file`);
    const rec = entry.assets.find(a => a.outfitId === id);
    assert.ok(rec && rec.file === file, `${id} manifest`);
    assert.equal(createHash('sha256').update(readFileSync(root + file))
      .digest('hex'), rec.sha256, `${id} sha256`);
    assert.ok(existsSync(root + rec.reference), `${id} 原本保持`);
    // 未解放で着替え不可、解放済み改変セーブは拒否
    assert.ok(!p.unlockedOutfits.includes(id), id);
    assert.throws(() => selectOutfit(p, 'magic-girl', id), /not unlocked/);
    const bad = structuredClone(p);
    bad.unlockedOutfits.push(id);
    assert.throws(() => deserializeProfile(serializeProfile(bad)),
      /invalid profile/, id);
  }
  // 検証版の全解放にも含まれない（セーブ検証を通すため）
  const dev = createDevProfile('rich');
  setUnlocks(dev, { outfits: 'all' });
  for (const id of MAGIC_IDS)
    assert.ok(!dev.unlockedOutfits.includes(id), id);
  devCheckpointRoundTrip(dev);
});
