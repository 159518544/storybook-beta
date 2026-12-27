// Phase 03.3B 時空の記憶書庫: 収集システム・報酬管理・セーブ移行・素材・UI定義
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  LIBRARY_BOOKS, LIBRARY_CHAPTERS, LIBRARY_PEOPLE, LIBRARY_STORIES,
  collectionTargetCards, collectionStatusFor, totalCollectionStatus,
  COUNTRY_COLLECTION_REWARDS, TOTAL_COLLECTION_REWARDS, cardObtainMethod,
} from '../src/data/library.js';
import { COLLECTIBLE_CARDS, CARD_MAP } from '../src/data/cards.js';
import {
  createProfile, grantCards, libraryStatus, claimLibraryReward,
  recordLibraryEncounter, recordLibraryEvent, serializeProfile,
  deserializeProfile, constellationStatus, recordConstellationStar,
  PROFILE_VERSION, PREV_PROFILE_VERSION,
} from '../src/run/run.js';
import { LIBRARY_ASSETS, libraryFile, assetFile, ASSET_MANIFEST_VERSION }
  from '../src/data/assets.js';
import { LIBRARY_DEFS, visibleBooks, spreadPage, personRevealed }
  from '../src/ui/library.js';

const sha = f => createHash('sha256')
  .update(readFileSync(new URL(`../${f}`, import.meta.url))).digest('hex');
const toyIds = collectionTargetCards('toy').map(c => c.cardId);
// 限定カードtoy_u08は中ボス初回フラグと整合させる（既存検証仕様）
const completeToy = p => {
  p.flags.midbossFirst = true;
  recordLibraryEncounter(p, 'plush-guardian');
  grantCards(p, toyIds);
};
const neutralIds = collectionTargetCards('neutral').map(c => c.cardId);

test('絵本は旅人・おもちゃの国・魔法の国・未解放の4冊で5章構成（Phase 37で魔法解放連動）', () => {
  assert.deepEqual(LIBRARY_BOOKS.map(b => b.bookId),
    ['neutral', 'toy', 'magic', 'moonshadow', 'locked']); // Phase48
  assert.deepEqual(LIBRARY_CHAPTERS.map(c => c.name),
    ['世界の記憶', '魔法のカード', '国の住人', '星の足跡', '忘れられた物語']);
  // Phase 37: 魔法絵本は国解放に連動（定義は未ロック、判定はlibraryStatus）
  const magic = LIBRARY_BOOKS.find(b => b.bookId === 'magic');
  assert.equal(magic.locked, false);
  assert.equal(magic.unlockCountryId, 'magic');
  assert.equal(magic.coverAssetId, 'book.magic');
  assert.doesNotMatch(magic.description, /未公開/);
  const locked = LIBRARY_BOOKS.find(b => b.bookId === 'locked');
  assert.equal(locked.locked, true);
  assert.match(locked.description, /未公開/);
  assert.equal(LIBRARY_STORIES.length, 0); // 正式文章は未制作（捏造しない）
});

test('国別分類: 無属性36種・おもちゃ33種・魔法38種（Phase10限定7＋Phase12限定12＋Phase17魔法38含む）、トークンと未実装は対象外', () => {
  assert.equal(neutralIds.length, 36);
  assert.equal(toyIds.length, 33);
  const magicIds = collectionTargetCards('magic').map(c => c.cardId);
  assert.equal(magicIds.length, 46);
  assert.equal(COLLECTIBLE_CARDS.length, 151);
  for (const id of [...neutralIds, ...toyIds, ...magicIds]) {
    assert.ok(CARD_MAP[id], id);
    assert.notEqual(CARD_MAP[id].faction, 'token');
    assert.equal(CARD_MAP[id].token, false, id);
  }
  assert.ok(!toyIds.includes('toy_t01') && !toyIds.includes('toy_t02'));
  assert.ok(!magicIds.includes('mgc_t01'));
  assert.deepEqual(collectionTargetCards('locked'), []);
});

test('収集数はユニークカードID数と一致し重複入手で変わらない', () => {
  const p = createProfile();
  let st = libraryStatus(p);
  assert.equal(st.books[0].count, 16); // Beta0.2初期解放16種
  assert.equal(st.books[0].total, 36);
  assert.equal(st.books[1].count, 0);
  assert.equal(st.books[2].count, 0); // 魔法の国（新規プロファイルは未解放）
  assert.equal(st.books[2].locked, true);
  assert.equal(st.books[2].total, 46);
  assert.equal(st.total.count, 16);
  assert.equal(st.total.total, 151);
  grantCards(p, ['toy_u01', 'toy_u01', 'toy_u02']);
  st = libraryStatus(p);
  assert.equal(st.books[1].count, 2); // 重複は別数えしない
  assert.equal(st.total.count, 18);
  grantCards(p, ['toy_u01']);
  assert.equal(libraryStatus(p).total.count, 18);
  // 育成Lvは収集数に影響しない
  p.cardLevels.toy_u01 = 5;
  assert.equal(libraryStatus(p).books[1].count, 2);
});

test('国別報酬25/50/75/100%と累計5/10/20/30/50/100の達成判定', () => {
  assert.deepEqual(COUNTRY_COLLECTION_REWARDS.map(r => r.rate),
    [0.25, 0.5, 0.75, 1]);
  assert.deepEqual(TOTAL_COLLECTION_REWARDS.map(r => r.count),
    [5, 10, 20, 30, 50, 100]);
  const p = createProfile();
  let toy = libraryStatus(p).books[1];
  assert.ok(toy.rewards.every(r => !r.achieved));
  grantCards(p, toyIds.slice(0, 9)); // 9/33 = 27%
  toy = libraryStatus(p).books[1];
  assert.equal(toy.rewards[0].achieved, true);
  assert.equal(toy.rewards[1].achieved, false);
  const total = libraryStatus(p).total;
  assert.equal(total.rewards.find(r => r.rewardId === 'total-10').achieved, true);
  assert.equal(total.rewards.find(r => r.rewardId === 'total-30').achieved, false);
});

test('完全収集で完全版表紙が解放され演出キューへ入る', () => {
  const p = createProfile();
  completeToy(p);
  const st = libraryStatus(p);
  assert.equal(st.books[1].count, 33);
  assert.equal(st.books[1].completeCoverUnlocked, true);
  assert.ok(st.unlockedCosmetics.includes('toy:complete-cover'));
  assert.deepEqual(st.pendingCompleteFx, ['toy']);
  // 再同期で演出が二重に積まれない
  grantCards(p, ['toy_u01']);
  assert.deepEqual(libraryStatus(p).pendingCompleteFx, ['toy']);
  // 保存・復元で達成と解放が保持される
  const q = deserializeProfile(serializeProfile(p));
  assert.equal(libraryStatus(q).books[1].completeCoverUnlocked, true);
  assert.deepEqual(q.library.pendingCompleteFx, ['toy']);
});

test('報酬受領は権利記録のみで二重取得できない', () => {
  const p = createProfile();
  const coinsBefore = p.coins, matsBefore = p.materials;
  const r = claimLibraryReward(p, 'total', 'total-5');
  assert.equal(r.status, 'undecided');
  assert.deepEqual(r.grants, []); // 未確定報酬は素材を付与しない
  assert.equal(p.coins, coinsBefore);
  assert.equal(p.materials, matsBefore);
  assert.throws(() => claimLibraryReward(p, 'total', 'total-5'),
    /already claimed/);
  assert.throws(() => claimLibraryReward(p, 'total', 'total-100'),
    /not achieved/);
  assert.throws(() => claimLibraryReward(p, 'toy', 'country-100'),
    /not achieved/);
  assert.throws(() => claimLibraryReward(p, 'locked', 'country-100'));
  const q = deserializeProfile(serializeProfile(p));
  assert.equal(libraryStatus(q).total.rewards[0].claimed, true);
});

test('100%報酬受領で表紙以外の未制作外見は付与されない', () => {
  const p = createProfile();
  completeToy(p);
  const r = claimLibraryReward(p, 'toy', 'country-100');
  assert.equal(r.status, 'cover-only');
  assert.deepEqual(p.library.unlockedCosmetics, ['toy:complete-cover']);
});

test('将来カード追加後も獲得済み表紙・達成を取り消さない', () => {
  const p = createProfile();
  completeToy(p);
  claimLibraryReward(p, 'toy', 'country-100');
  // 達成時点の記録（33/33）で裏付けられるため、現在率が下がる想定でも
  // 検証を通る。ここでは達成時記録の存在と検証通過を確認する。
  assert.deepEqual(p.library.countries.toy.achievedAt['country-100'],
    { count: 33, total: 33 });
  const q = deserializeProfile(serializeProfile(p));
  assert.equal(libraryStatus(q).books[1].completeCoverUnlocked, true);
});

test('遭遇・イベント記録は既知IDのみ重複なく記録される', () => {
  const p = createProfile();
  assert.equal(recordLibraryEncounter(p, 'lost-paper-soldier'), true);
  assert.equal(recordLibraryEncounter(p, 'lost-paper-soldier'), false);
  assert.equal(recordLibraryEncounter(p, 'unknown-enemy'), false);
  assert.equal(recordLibraryEvent(p, 'repair-shop'), true);
  assert.equal(recordLibraryEvent(p, 'repair-shop'), false);
  assert.equal(recordLibraryEvent(p, 'unknown-event'), false);
  const q = deserializeProfile(serializeProfile(p));
  assert.deepEqual(q.library.encounteredEnemies, ['lost-paper-soldier']);
  assert.deepEqual(q.library.experiencedEvents, ['repair-shop']);
});

test('人物図鑑の公開条件はデータ管理（敵=遭遇時、リーダー=解放時）', () => {
  const byId = Object.fromEntries(LIBRARY_PEOPLE.map(p => [p.personId, p]));
  assert.equal(personRevealed(byId.traveler,
    { unlockedLeaders: ['traveler'], encounteredEnemies: [] }), true);
  assert.equal(personRevealed(byId['doll-girl'],
    { unlockedLeaders: ['traveler'], encounteredEnemies: [] }), false);
  assert.equal(personRevealed(byId['plush-gatekeeper'],
    { unlockedLeaders: [], encounteredEnemies: [] }), false);
  assert.equal(personRevealed(byId['plush-gatekeeper'],
    { unlockedLeaders: [], encounteredEnemies: ['plush-gatekeeper'] }), true);
  assert.equal(LIBRARY_PEOPLE.filter(p => p.bookId === 'toy').length, 8);
});

test('星の足跡: Normal/Hard分離、攻略回数を記録、Hard記録は拒否', () => {
  const p = createProfile();
  const fakeRun = { map: { kind: 'constellation' }, country: 'toy',
    difficulty: 'normal' };
  recordConstellationStar(p, fakeRun, { positionId: 's1-left' });
  recordConstellationStar(p, fakeRun, { positionId: 's1-left' });
  const normal = constellationStatus(p, 'toy', 'normal');
  const hard = constellationStatus(p, 'toy', 'hard');
  assert.equal(normal.count, 1);
  assert.equal(normal.counts['s1-left'], 2);
  assert.equal(hard.count, 0);
  const tampered = JSON.parse(serializeProfile(p));
  tampered.constellation.toy.hard.stars['s1-left'] = true;
  tampered.constellation.toy.hard.counts['s1-left'] = 1;
  assert.throws(() => deserializeProfile(JSON.stringify(tampered)),
    /hard constellation/);
});

test('旧セーブ（Phase 03.2形式）移行で既存入手が収集へ反映される', () => {
  const p = createProfile();
  grantCards(p, toyIds.slice(0, 9));
  const old = JSON.parse(serializeProfile(p));
  old.version = PREV_PROFILE_VERSION;
  delete old.library;
  for (const prog of Object.values(old.constellation.toy)) delete prog.counts;
  const migrated = deserializeProfile(JSON.stringify(old));
  assert.equal(migrated.version, PROFILE_VERSION);
  assert.equal(libraryStatus(migrated).books[1].count, 9);
  assert.equal(libraryStatus(migrated).books[1].rewards[0].achieved, true);
  // 遭遇履歴は捏造しない
  assert.deepEqual(migrated.library.encounteredEnemies, []);
});

test('改変セーブ（先行達成・未制作外見・未知報酬）は拒否される', () => {
  const base = () => JSON.parse(serializeProfile(createProfile()));
  const a = base();
  a.library.countries.toy.achieved['country-100'] = true;
  assert.throws(() => deserializeProfile(JSON.stringify(a)), /before collection/);
  const b = base();
  b.library.unlockedCosmetics = ['toy:card-back'];
  assert.throws(() => deserializeProfile(JSON.stringify(b)), /cannot be unlocked/);
  const c = base();
  c.library.total.claimed['total-100'] = true;
  assert.throws(() => deserializeProfile(JSON.stringify(c)), /claimed invalid/);
  const d = base();
  d.library.encounteredEnemies = ['unknown-enemy'];
  assert.throws(() => deserializeProfile(JSON.stringify(d)), /encounteredEnemies/);
  const e = base();
  delete e.library;
  assert.throws(() => deserializeProfile(JSON.stringify(e)), /library is required/);
});

test('書庫素材6点が正式素材として登録されSHA一致・原本保持', () => {
  assert.equal(ASSET_MANIFEST_VERSION, 'phase03-assets-3.9-finalboss-awakening');
  assert.equal(assetFile('bg.memory-library'),
    'assets/backgrounds/memory_library_v1.png');
  assert.equal(sha('assets/backgrounds/memory_library_v1.png'),
    'ba6c31145da35461691be29f33ade39d72ca79dd75f6cc7d76523464c3f04b1b');
  const ids = ['library.open-book', 'book.neutral', 'book.toy',
    'book.toy.complete', 'book.locked'];
  for (const id of ids) {
    const asset = LIBRARY_ASSETS[id];
    assert.equal(asset.status, 'approved', id);
    assert.equal(libraryFile(id), asset.file);
    assert.ok(existsSync(new URL(`../${asset.file}`, import.meta.url)), id);
    assert.equal(sha(asset.file), asset.sha256, id);
  }
  // 原本保持
  assert.equal(sha('assets/cards/reference/library_open_book_source_20261221.png'),
    '59da0afac0a4c8798790d60fdc413c728b385d87ebf39d3d376eb627c66d50b1');
  assert.equal(sha('assets/cards/reference/library_book_sheet_20261221.jpg'),
    '701b6e4a796276db430fd4c48f5bf21ae8b58130ab904cc3a4c94ea76bf76bb8');
  const manifest = JSON.parse(readFileSync(
    new URL('../assets/asset_manifest.json', import.meta.url), 'utf8'));
  assert.equal(manifest.memory_library_20261221.status, 'approved');
  assert.equal(manifest.memory_library_20261221.assets.length, 5);
});

test('絵本スライドと見開きページング（左右各4枚）', () => {
  const books = Array.from({ length: 7 }, (_, i) => ({ bookId: `b${i}` }));
  let view = visibleBooks(books, 0);
  assert.equal(view.visible.length, LIBRARY_DEFS.booksPerView);
  assert.equal(view.canNext, true);
  view = visibleBooks(books, 99);
  assert.equal(view.offset, 4);
  assert.equal(view.canNext, false);
  assert.equal(view.canPrev, true);
  const spread = spreadPage(neutralIds, 0);
  assert.equal(spread.left.length, 4);
  assert.equal(spread.right.length, 4);
  assert.equal(spread.pageCount, 5); // 36種・見開き8枚
  const last = spreadPage(neutralIds, 99);
  assert.equal(last.page, 4);
  assert.equal(last.left.length + last.right.length, 4);
});

test('入手方法表示: 中ボス撃破報酬と初期所持を区別する（Phase 04.2）', () => {
  assert.match(cardObtainMethod(CARD_MAP.toy_u08), /中ボス討伐報酬（撃破のたびに獲得/);
  assert.match(cardObtainMethod(CARD_MAP.neu_u01), /初期所持/);
  assert.match(cardObtainMethod(CARD_MAP.toy_u01), /報酬抽選/);
});

test('UI文字列: 初期画面・召喚・戻る操作・未入手シルエットが存在する', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  for (const needle of ['library-open-book', 'library-summon-fx',
      'library-books', 'library-back-station', 'library-back-select',
      'library-close', 'library-card-locked', 'library-complete-fx',
      '時空の記憶書庫', '絵本選択へ戻る', '絵本を閉じる'])
    assert.ok(app.includes(needle), needle);
  // 未入手カードにカードID・名称を出さない（シルエット分岐の確認）
  const lockedBranch = app.slice(app.indexOf('library-card-locked') - 400,
    app.indexOf('library-card-locked') + 400);
  assert.ok(!lockedBranch.includes('card.name'));
  assert.ok(!lockedBranch.includes('dataset.cardId'));
  const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');
  for (const needle of ['.library-stage', '.library-open-book:hover',
      '.library-book', '.library-reader', '.library-card-silhouette',
      '.library-complete-fx', 'prefers-reduced-motion'])
    assert.ok(css.includes(needle), needle);
});
