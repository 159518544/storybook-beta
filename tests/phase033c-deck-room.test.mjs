// Phase 03.3C デッキ編成室: 複数保存デッキ・移行・検証・分析・素材・UI定義
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  createProfile, createRun, grantCards, serializeProfile, deserializeProfile,
  serializeRun, deserializeRun, retreat, finishReturn, restChoice,
  listSavedDecks, getSavedDeck, getSelectedSavedDeck, createSavedDeck,
  duplicateSavedDeck, renameSavedDeck, saveSavedDeck, selectSavedDeck,
  deleteSavedDeck, selectProfileLeader, setDeckDisplayMode, deckRoomStatus,
  validateSavedDeckCards, expandDeckCards, deckCardCounts,
  DECK_SLOTS_PER_LEADER, PROFILE_VERSION, PREV_PROFILE_VERSION,
  recordLibraryEncounter,
} from '../src/run/run.js';
import { DECK_ROOM_ASSETS, deckRoomFile, assetFile, ASSET_MANIFEST_VERSION }
  from '../src/data/assets.js';
import {
  DECK_ROOM_DEFS, ownedCardEntries, filterOwnedCards, sortOwnedCards,
  canAddToDeck, addToDeckCounts, removeFromDeckCounts, deckWarnings,
  analyzeDeck, leaderRelatedCards, cardRelationTags,
} from '../src/ui/deck-room.js';
import { resolveCard } from '../src/data/growth.js';

const sha = f => createHash('sha256')
  .update(readFileSync(new URL(`../${f}`, import.meta.url))).digest('hex');
const unlockDoll = p => {
  p.unlockedLeaders.push('doll-girl');
  p.unlockedLaws.push('endless-play');
  p.flags.finalbossFirst = true;
  p.flags.upperCountry = true;
  recordLibraryEncounter(p, 'forgotten-doll-girl');
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  // 解放直後の初期枠作成（completeBattle経由と同等）
  selectProfileLeader(p, 'traveler');
};

test('初期状態: 旅人の初期デッキが1枠目に保存され選択中・ミラー一致', () => {
  const p = createProfile();
  const decks = listSavedDecks(p, 'traveler');
  assert.equal(decks.length, 1);
  assert.equal(decks[0].name, 'デッキ1');
  assert.equal(getSelectedSavedDeck(p, 'traveler').deckId, decks[0].deckId);
  assert.deepEqual(deckCardCounts(p.deck), decks[0].cards);
  assert.equal(p.deck.length, 25);
  assert.equal(p.deckRoom.display.mode, 'list');
  assert.equal(DECK_SLOTS_PER_LEADER, 9); // Phase 05.3: 3枠→9枠
  // 未解放リーダーの枠は先行作成しない
  assert.equal(listSavedDecks(p, 'doll-girl').length, 0);
});

test('作成・複製・名前変更・削除・選択と9枠上限', () => {
  const p = createProfile();
  grantCards(p, ['neu_u08', 'neu_u09', 'neu_s06']);
  const counts = { ...getSelectedSavedDeck(p).cards };
  delete counts.neu_s05;
  counts.neu_u08 = 1;
  const second = createSavedDeck(p, 'traveler', { name: '魔法使い入り', cards: counts });
  assert.equal(listSavedDecks(p, 'traveler').length, 2);
  const copy = duplicateSavedDeck(p, second.deckId);
  assert.equal(copy.name, '魔法使い入りのコピー');
  assert.deepEqual(copy.cards, second.cards);
  assert.equal(listSavedDecks(p, 'traveler').length, 3);
  // Phase 05.3: 9枠まで作成でき、10枠目で上限エラー
  for (let i = 0; i < 6; i++)
    createSavedDeck(p, 'traveler', { name: `追加${i}`, cards: counts });
  assert.equal(listSavedDecks(p, 'traveler').length, 9);
  assert.throws(() => createSavedDeck(p, 'traveler', { cards: counts }), /slots full/);
  assert.throws(() => duplicateSavedDeck(p, second.deckId), /slots full/);
  for (const d of listSavedDecks(p, 'traveler')
    .filter(d => d.name.startsWith('追加')))
    deleteSavedDeck(p, d.deckId);
  renameSavedDeck(p, copy.deckId, '予備デッキ');
  assert.equal(getSavedDeck(p, copy.deckId).name, '予備デッキ');
  assert.throws(() => renameSavedDeck(p, copy.deckId, '  '), /empty/);
  assert.throws(() => renameSavedDeck(p, copy.deckId, 'あ'.repeat(25)), /too long/);
  selectSavedDeck(p, second.deckId);
  assert.deepEqual(deckCardCounts(p.deck), second.cards); // ミラー同期
  deleteSavedDeck(p, second.deckId); // 選択中削除→別デッキが選択される
  assert.equal(listSavedDecks(p, 'traveler').length, 2);
  assert.notEqual(getSelectedSavedDeck(p).deckId, second.deckId);
  assert.deepEqual(deckCardCounts(p.deck), getSelectedSavedDeck(p).cards);
  deleteSavedDeck(p, copy.deckId);
  assert.throws(() => deleteSavedDeck(p, getSelectedSavedDeck(p).deckId),
    /last deck/); // 最後の1枠は削除不可（出発不能防止）
});

test('保存検証: 25枚未満・同一4枚・未解放・トークン・未知は保存不可', () => {
  const p = createProfile();
  const base = { ...getSelectedSavedDeck(p).cards };
  const short = { ...base }; delete short.neu_s05;
  assert.equal(validateSavedDeckCards(p, short).ok, false);
  assert.throws(() => createSavedDeck(p, 'traveler', { cards: short }), /invalid deck/);
  const four = { ...base, neu_u01: 4 };
  delete four.neu_s04; // 合計25のまま同一4枚
  assert.equal(Object.values(four).reduce((a, b) => a + b, 0), 25);
  assert.equal(validateSavedDeckCards(p, four).ok, false);
  const locked = { ...base }; delete locked.neu_s05; locked.toy_u01 = 1;
  assert.equal(validateSavedDeckCards(p, locked).ok, false);
  const token = { ...base }; delete token.neu_s05; token.toy_t01 = 1;
  assert.equal(validateSavedDeckCards(p, token).ok, false);
  const unknown = { ...base }; delete unknown.neu_s05; unknown.nope = 1;
  assert.equal(validateSavedDeckCards(p, unknown).ok, false);
  const fractional = { ...base, neu_u01: 1.5 };
  assert.equal(validateSavedDeckCards(p, fractional).ok, false);
  // 編集中の一時状態（25枚未満）は純粋ヘルパでは許可され警告が出る
  assert.ok(deckWarnings(short).some(w => w.includes('あと1枚')));
});

test('リーダーごと独立保存: 解放後に初期枠、切替でデッキも切替・出発可能', () => {
  const p = createProfile();
  unlockDoll(p);
  assert.equal(listSavedDecks(p, 'doll-girl').length, 1);
  grantCards(p, ['toy_u01', 'toy_u03', 'toy_s01', 'toy_s01', 'toy_s02']); // toy_s01は2枚所持
  const dollCounts = { ...getSelectedSavedDeck(p, 'doll-girl').cards };
  delete dollCounts.neu_s04; delete dollCounts.neu_s05;
  dollCounts.toy_s01 = 2; dollCounts.toy_u01 = 1;
  saveSavedDeck(p, getSelectedSavedDeck(p, 'doll-girl').deckId,
    { name: '人形デッキ', cards: dollCounts });
  // 旅人のデッキは影響を受けない
  assert.equal(getSelectedSavedDeck(p, 'traveler').cards.toy_s01, undefined);
  selectProfileLeader(p, 'doll-girl');
  assert.deepEqual(deckCardCounts(p.deck), dollCounts);
  const run = createRun(p, { seed: 7 });
  assert.equal(run.leaderId, 'doll-girl');
  assert.deepEqual(deckCardCounts(run.deck), dollCounts);
  assert.equal(run.growthSnapshot.deckName, '人形デッキ');
  assert.equal(run.growthSnapshot.deckId,
    getSelectedSavedDeck(p, 'doll-girl').deckId);
  selectProfileLeader(p, 'traveler');
  assert.equal(getSelectedSavedDeck(p).name, 'デッキ1');
  // 未解放リーダーは編成・選択不可
  const q = createProfile();
  assert.throws(() => selectProfileLeader(q, 'doll-girl'), /not unlocked/);
  assert.throws(() => createSavedDeck(q, 'doll-girl', {}), /not unlocked/);
});

test('複数デッキに同一カードを入れても所持は消費・複製されない', () => {
  const p = createProfile();
  const before = [...p.unlockedCards];
  const copy = duplicateSavedDeck(p, getSelectedSavedDeck(p).deckId);
  selectSavedDeck(p, copy.deckId);
  assert.deepEqual(p.unlockedCards, before);
  const restored = deserializeProfile(serializeProfile(p));
  assert.deepEqual(restored.unlockedCards, before);
  assert.equal(listSavedDecks(restored, 'traveler').length, 2);
});

test('表示設定の保存・復元と不正モード拒否', () => {
  const p = createProfile();
  setDeckDisplayMode(p, 'illustration');
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(restored.deckRoom.display.mode, 'illustration');
  assert.equal(deckRoomStatus(restored).display.mode, 'illustration');
  assert.throws(() => setDeckDisplayMode(p, 'grid'), /unknown/);
});

test('旧セーブ（Phase 03.3B形式）移行で共有デッキが初期枠へ移る', () => {
  const p = createProfile();
  grantCards(p, ['neu_u08']);
  const counts = { ...getSelectedSavedDeck(p).cards };
  delete counts.neu_s05; counts.neu_u08 = 1;
  saveSavedDeck(p, getSelectedSavedDeck(p).deckId, { cards: counts });
  p.cardLevels.neu_u01 = 3;
  p.coins = 123;
  const old = JSON.parse(serializeProfile(p));
  old.version = PREV_PROFILE_VERSION;
  delete old.deckRoom; // 03.3B形式には保存デッキが無い
  const migrated = deserializeProfile(JSON.stringify(old));
  assert.equal(migrated.version, PROFILE_VERSION);
  assert.deepEqual(getSelectedSavedDeck(migrated).cards, counts);
  assert.deepEqual(deckCardCounts(migrated.deck), counts);
  assert.equal(migrated.cardLevels.neu_u01, 3); // Lv維持
  assert.equal(migrated.coins, 123);
  // 解放済みリーダーが複数いる旧セーブでも全員出発可能
  const p2 = createProfile();
  unlockDoll(p2);
  const old2 = JSON.parse(serializeProfile(p2));
  old2.version = PREV_PROFILE_VERSION;
  delete old2.deckRoom;
  const migrated2 = deserializeProfile(JSON.stringify(old2));
  assert.equal(listSavedDecks(migrated2, 'traveler').length, 1);
  assert.equal(listSavedDecks(migrated2, 'doll-girl').length, 1);
  selectProfileLeader(migrated2, 'doll-girl');
  assert.equal(createRun(migrated2, { seed: 3 }).deck.length, 25);
});

test('改変セーブ拒否: 不正ID・枚数・未解放・枠超過・選択不整合・ミラー不一致', () => {
  const base = () => JSON.parse(serializeProfile(createProfile()));
  const cases = [
    x => { delete x.deckRoom; },
    x => { x.deckRoom.decks[0].cards.nope = 1; },
    x => { x.deckRoom.decks[0].cards.neu_u01 = 4; },
    x => { x.deckRoom.decks[0].cards.neu_u01 = 1; }, // 合計19
    x => { delete x.deckRoom.decks[0].cards.neu_s05;
           x.deckRoom.decks[0].cards.toy_u01 = 1; }, // 未解放
    x => { delete x.deckRoom.decks[0].cards.neu_s05;
           x.deckRoom.decks[0].cards.toy_t01 = 1; }, // トークン
    x => { x.deckRoom.decks[0].name = ''; },
    x => { x.deckRoom.decks[0].leaderId = 'doll-girl'; }, // 未解放リーダー
    x => { x.deckRoom.selectedDeckIdByLeader.traveler = 'deck-nope'; },
    x => { x.deckRoom.display.mode = 'grid'; },
    x => { x.deck[0] = 'neu_u08'; }, // ミラー不一致（未解放でもある）
    x => { const d = structuredClone(x.deckRoom.decks[0]);
           for (let i = 2; i <= 10; i++) {
             const c = structuredClone(d); c.deckId = `deck-traveler-${i}`;
             x.deckRoom.decks.push(c);
           } }, // 10枠（Phase 05.3上限9超過）
    x => { x.deckRoom.decks.push(structuredClone(x.deckRoom.decks[0])); }, // ID重複
  ];
  for (const mutate of cases) {
    const data = base();
    mutate(data);
    assert.throws(() => deserializeProfile(JSON.stringify(data)), /invalid profile/);
  }
});

test('冒険中デッキ: 未確定の直接変更は帰還で保存デッキへ反映しない（06.6）', () => {
  const p = createProfile();
  const savedBefore = structuredClone(getSelectedSavedDeck(p).cards);
  const run = createRun(p, { seed: 11 });
  // 確定APIを通さない直接変更（キャンセル相当）は保存デッキへ反映しない
  run.deck[0] = 'neu_u02';
  run.deck[1] = 'neu_u02';
  retreat(run);
  finishReturn(p, run);
  assert.deepEqual(getSelectedSavedDeck(p).cards, savedBefore);
  assert.deepEqual(deckCardCounts(p.deck), savedBefore);
  // 出発スナップショットは再読込後も保持される
  const run2 = createRun(p, { seed: 12 });
  const restored = deserializeRun(serializeRun(run2));
  assert.equal(restored.growthSnapshot.deckId, getSelectedSavedDeck(p).deckId);
  assert.deepEqual(restored.deck, run2.deck);
});

test('編成操作ヘルパ: 追加/削除・上限・未解放・トークン拒否', () => {
  const p = createProfile();
  let counts = { ...getSelectedSavedDeck(p).cards };
  counts = removeFromDeckCounts(counts, 'neu_s05');
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), 24);
  assert.equal(canAddToDeck(p, counts, 'neu_s05').ok, true);
  counts = addToDeckCounts(p, counts, 'neu_s05');
  assert.equal(canAddToDeck(p, counts, 'neu_u01').ok, false); // 25枚上限
  const room = { neu_u01: 3, neu_s05: 1 };
  assert.equal(canAddToDeck(p, room, 'neu_u01').ok, false); // 同一3枚
  assert.equal(canAddToDeck(p, room, 'toy_u01').ok, false); // 未解放
  assert.equal(canAddToDeck(p, room, 'toy_t01').ok, false); // トークン
  assert.equal(addToDeckCounts(p, room, 'toy_t01'), null);
  assert.equal(removeFromDeckCounts(room, 'toy_u01'), null);
});

test('検索・フィルター・並び替え（現在Lv参照）', () => {
  const p = createProfile();
  grantCards(p, ['toy_u01', 'toy_u04', 'neu_u08']);
  p.cardLevels.neu_u01 = 5;
  const entries = ownedCardEntries(p, getSelectedSavedDeck(p).cards);
  assert.equal(entries.find(e => e.cardId === 'neu_u01').level, 5);
  assert.equal(entries.find(e => e.cardId === 'neu_u01').inDeck, 2);
  assert.ok(filterOwnedCards(entries, { query: '紙片' })
    .some(e => e.cardId === 'neu_u01'));
  assert.ok(filterOwnedCards(entries, { faction: 'toy' })
    .every(e => e.def.faction === 'toy'));
  assert.ok(filterOwnedCards(entries, { kind: 'spell' })
    .every(e => e.def.kind === 'spell'));
  assert.ok(filterOwnedCards(entries, { rarity: 'R' })
    .every(e => e.def.rarity === 'R'));
  const byCost = sortOwnedCards(entries, 'cost');
  for (let i = 1; i < byCost.length; i++)
    assert.ok(byCost[i - 1].def.cost <= byCost[i].def.cost);
  const byLevel = sortOwnedCards(entries, 'level');
  assert.equal(byLevel[0].cardId, 'neu_u01');
  const byRarity = sortOwnedCards(entries, 'rarity');
  assert.equal(byRarity[0].def.rarity, 'R');
});

test('分析: マナ分布・平均・比率・所属国・レア度が実データと一致', () => {
  const p = createProfile();
  grantCards(p, ['toy_u01', 'toy_s01']);
  const counts = { neu_u01: 2, neu_u06: 2, neu_s01: 2, neu_s05: 1,
    toy_u01: 3, toy_s01: 2, neu_u07: 2, neu_u04: 1, neu_u02: 2,
    neu_s03: 2, neu_s04: 1 };
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), 20);
  const a = analyzeDeck(p, counts);
  assert.equal(a.total, 20);
  assert.equal(a.manaCurve.reduce((s, b) => s + b.count, 0), 20);
  const expectedCost = Object.entries(counts)
    .reduce((s, [id, n]) => s + resolveCard(id, 1).cost * n, 0);
  assert.equal(a.costSum, expectedCost);
  assert.ok(Math.abs(a.averageCost - expectedCost / 20) < 1e-9);
  assert.equal(a.units + a.spells, 20);
  assert.ok(Math.abs(a.unitRatio + a.spellRatio - 1) < 1e-9);
  assert.equal(a.byFaction.neutral + a.byFaction.toy, 20);
  assert.equal(a.byFaction.toy, 5);
  assert.equal(Object.values(a.byRarity).reduce((s, n) => s + n, 0), 20);
  // Lv上昇でコストが変わるカードは現在Lvで集計される
  const grown = analyzeDeck(
    { ...p, cardLevels: { neu_u09: 10 } }, { neu_u09: 3 });
  assert.equal(grown.costSum, resolveCard('neu_u09', 10).cost * 3);
});

test('リーダー関連分析: 効果タグに基づく関連カードのみ表示', () => {
  const p = createProfile();
  grantCards(p, ['toy_u03', 'toy_s01', 'toy_s02', 'toy_u06', 'toy_s03']);
  const counts = { toy_u03: 2, toy_s01: 2, toy_s02: 1, toy_s03: 1,
    toy_u06: 1, neu_u03: 2, neu_s05: 2, neu_s04: 2, neu_u09: 1,
    neu_u01: 2, neu_u06: 2, neu_s01: 2 };
  const doll = leaderRelatedCards(p, counts, 'doll-girl');
  const byTag = Object.fromEntries(doll.map(r => [r.tag, r]));
  assert.equal(byTag.token.copies, 4); // ぜんまい人形2＋おもちゃ箱2
  assert.equal(byTag.resurrect.copies, 2); // 修理1＋人形劇1
  assert.ok(byTag.death.copies >= 3); // 破壊時＋味方破壊参照
  const traveler = leaderRelatedCards(p, counts, 'traveler');
  const tByTag = Object.fromEntries(traveler.map(r => [r.tag, r]));
  assert.equal(tByTag.draw.copies, 4); // 案内人2＋次のページ2
  assert.equal(tByTag.heal.copies, 3); // しおり2＋星灯の騎士1
  assert.ok(cardRelationTags(resolveCard('toy_u07', 1)).includes('token'));
  assert.ok(cardRelationTags(resolveCard('toy_u07', 1)).includes('death'));
});

test('編成室素材4点が正式素材として登録されSHA一致・原本保持', () => {
  assert.equal(ASSET_MANIFEST_VERSION, 'phase03-assets-3.9-finalboss-awakening');
  assert.equal(assetFile('bg.deck-room'), 'assets/backgrounds/deck_room_v1.png');
  assert.equal(sha('assets/backgrounds/deck_room_v1.png'),
    '060de2cd4021b0d5ecda498cbeea9cf433454bf1ba20aeb9d9f8eacb879e621a');
  const ids = ['deck.display-stand', 'deck.storage-box', 'deck.strategy-meter'];
  for (const id of ids) {
    const asset = DECK_ROOM_ASSETS[id];
    assert.equal(asset.status, 'approved', id);
    assert.equal(deckRoomFile(id), asset.file);
    assert.ok(existsSync(new URL(`../${asset.file}`, import.meta.url)), id);
    assert.equal(sha(asset.file), asset.sha256, id);
  }
  assert.equal(sha('assets/cards/reference/deck_room_sheet_20261221.png'),
    'ecdcfbae90611426ffef6acd0ffaafe04f02e8a88760e95fd5e00f202524afc4');
  assert.equal(sha('assets/cards/reference/deck_room_layout_mock_20261221.png'),
    '68510d041ae7ead4abf988799fdb90ddcfe22fd765cb800ce294f0ca66e05125');
});

test('配置定義: 左右掲示板・中央窓・テーブル素材が重ならない', () => {
  const d = DECK_ROOM_DEFS;
  assert.equal(d.stage.width, 1672);
  assert.equal(d.stage.height, 941);
  const right = (r) => r.left + r.width;
  assert.ok(right(d.leftBoard) < d.leaderWindow.left);
  assert.ok(right(d.leaderWindow) < d.rightBoard.left);
  assert.ok(right(d.storageBoxes) < d.displayStand.left);
  assert.ok(right(d.displayStand) < d.strategyMeter.left);
  assert.ok(d.leftBoard.top + d.leftBoard.height <= d.storageBoxes.top + 2);
});

test('UI文字列: 編成室・保存・分析・未保存確認・ドラッグが存在する', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  for (const text of ['deck-room-stage', 'deck-owned-card', 'deck-current-list',
    'deck-slot', 'deck-slot-empty', 'deck-analysis', 'deck-analysis-toggle',
    'deck-save', 'deck-unsaved-save', 'deck-unsaved-discard',
    'deck-create-manual', 'deck-create-copy', 'deck-create-auto',
    'deck-create-theme', 'deck-menu-edit', 'deck-undo', 'deck-redo',
    'dragstart', '境界駅へ戻る', '編成を保存']) {
    assert.ok(app.includes(text), text);
  }
  const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.deck-stage'));
  assert.ok(css.includes('prefers-reduced-motion'));
});
