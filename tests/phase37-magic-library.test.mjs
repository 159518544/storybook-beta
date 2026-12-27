// Phase 37 時空の記憶書庫・魔法の国絵本
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  LIBRARY_BOOKS, LIBRARY_PEOPLE, collectionTargetCards,
} from '../src/data/library.js';
import {
  createProfile, grantCards, libraryStatus, claimLibraryReward,
  serializeProfile, deserializeProfile, constellationStatus,
  recordConstellationStar,
} from '../src/run/run.js';
import { LIBRARY_ASSETS, libraryFile } from '../src/data/assets.js';
import { libraryStarDisplayPos } from '../src/ui/library.js';
import { MAGIC_CONSTELLATION_POSITIONS } from '../src/data/constellation.js';

const sha = f => createHash('sha256')
  .update(readFileSync(new URL(`../${f}`, import.meta.url))).digest('hex');
const magicIds = collectionTargetCards('magic').map(c => c.cardId);
const unlockMagic = p => {
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl')) p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play')) p.unlockedLaws.push('endless-play');
  return p;
};

test('魔法絵本は46種・国解放連動・未解放時はlocked', () => {
  assert.equal(magicIds.length, 46);
  const book = LIBRARY_BOOKS.find(b => b.bookId === 'magic');
  assert.equal(book.name, '魔法の国の絵本');
  assert.equal(book.unlockCountryId, 'magic');
  assert.equal(book.constellationAssetId, 'constellation.magic-library');
  const p = createProfile();
  let magic = libraryStatus(p).books.find(b => b.bookId === 'magic');
  assert.equal(magic.locked, true); // おもちゃNormal未クリア
  assert.equal(magic.total, 46);
  unlockMagic(p);
  magic = libraryStatus(p).books.find(b => b.bookId === 'magic');
  assert.equal(magic.locked, false); // 既存クリア者は移行なしで開ける
  // 他の絵本は不変
  const st = libraryStatus(p);
  assert.equal(st.books.find(b => b.bookId === 'neutral').locked, false);
  assert.equal(st.books.find(b => b.bookId === 'toy').locked, false);
  assert.equal(st.books.find(b => b.bookId === 'locked').locked, true);
  assert.equal(st.total.total, 151);
});

test('魔法収集数・完全収集・報酬連動（表紙未制作でも完全収集表示）', () => {
  const p = unlockMagic(createProfile());
  grantCards(p, magicIds.slice(0, 23)); // 50%
  let magic = libraryStatus(p).books.find(b => b.bookId === 'magic');
  assert.equal(magic.count, 23);
  assert.equal(magic.complete, false);
  assert.equal(magic.rewards[1].achieved, true);
  grantCards(p, magicIds);
  magic = libraryStatus(p).books.find(b => b.bookId === 'magic');
  assert.equal(magic.count, 46);
  assert.equal(magic.complete, true);
  assert.equal(magic.completeCoverUnlocked, false); // 完全版表紙は未制作
  assert.ok(magic.rewards.every(r => r.achieved));
  const r = claimLibraryReward(p, 'magic', 'country-100');
  assert.equal(r.status, 'cover-only');
  assert.throws(() => claimLibraryReward(p, 'magic', 'country-100'),
    /already claimed/);
  // 保存・復元で解放・収集・受領が保持される
  const q = deserializeProfile(serializeProfile(p));
  const mq = libraryStatus(q).books.find(b => b.bookId === 'magic');
  assert.equal(mq.locked, false);
  assert.equal(mq.count, 46);
  assert.equal(mq.rewards[3].claimed, true);
});

test('魔法の国の住人はリーダー＋敵8種、公開条件つき', () => {
  const people = LIBRARY_PEOPLE.filter(p => p.bookId === 'magic');
  assert.equal(people.length, 9);
  assert.equal(people[0].personId, 'magic-girl');
  assert.equal(people.filter(p => p.role === '最終ボス')[0].personId,
    'magic-final-boss');
});

test('星の足跡: 魔法ルート3-3-1-3-1の地点が表示座標へ拡大配置される', () => {
  assert.equal(MAGIC_CONSTELLATION_POSITIONS.length, 12); // 到着駅+11地点
  const layers = {};
  for (const pos of MAGIC_CONSTELLATION_POSITIONS)
    layers[pos.layer] = (layers[pos.layer] || 0) + 1;
  assert.deepEqual([layers[1], layers[2], layers[3], layers[4], layers[5]],
    [3, 3, 1, 3, 1]);
  for (const pos of MAGIC_CONSTELLATION_POSITIONS) {
    const d = libraryStarDisplayPos('magic', pos);
    assert.ok(d.x >= 4 && d.x <= 96 && d.y >= 6 && d.y <= 94, pos.positionId);
  }
  // 左右端はおもちゃ表示より外側へ広がる（拡大）
  const left = MAGIC_CONSTELLATION_POSITIONS.find(p => p.positionId === 'm1-left');
  assert.ok(libraryStarDisplayPos('magic', left).x <
            libraryStarDisplayPos('toy', left).x);
  // 星座収集は魔法でも記録・参照できる
  const p = unlockMagic(createProfile());
  const run = { map: { kind: 'constellation' }, country: 'magic',
    difficulty: 'normal' };
  recordConstellationStar(p, run, { positionId: 'm1-left' });
  const st = constellationStatus(p, 'magic', 'normal');
  assert.equal(st.count, 1);
  assert.equal(st.total, 11);
  assert.equal(st.name, '魔導書座');
});

test('素材: 星座・仮表紙がprovisional登録されSHA一致・原本保持', () => {
  for (const id of ['book.magic', 'constellation.magic-library']) {
    const asset = LIBRARY_ASSETS[id];
    assert.equal(asset.status, 'provisional', id);
    assert.equal(libraryFile(id), asset.file);
    assert.ok(existsSync(new URL(`../${asset.file}`, import.meta.url)), id);
    assert.equal(sha(asset.file), asset.sha256, id);
  }
  assert.equal(
    sha('assets/cards/reference/phase37_magic_constellation_source_20261225.png'),
    'f847f52361941c1bc0de75204122af35e6a6f68f3fe322f3098892fc56df70ca');
  const manifest = JSON.parse(readFileSync(
    new URL('../assets/asset_manifest.json', import.meta.url), 'utf8'));
  assert.equal(manifest.phase37_magic_library_20261225.status, 'provisional');
  assert.equal(manifest.phase37_magic_library_20261225.assets.length, 2);
});

test('UI文字列: 魔法絵本の星座拡大表示とPhase 37表示が存在する', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  for (const needle of ["BUILD_PHASE_LABEL = 'Phase 59'",
      'library-stars-silhouette', 'library-stars-routes',
      'library-stars-info', 'libraryStarDisplayPos',
      'book.constellationAssetId'])
    assert.ok(app.includes(needle), needle);
  const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');
  for (const needle of ['.library-stars-scene.wide',
      '.library-stars-silhouette.wide', '.library-stars-info-wide'])
    assert.ok(css.includes(needle), needle);
});
