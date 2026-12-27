// Phase 03.3I カード所持枚数方式: 上限3枚・4枚目以降変換・編成上限・
// 移行・改変拒否・報酬保持・即時交換スキップ
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createProfile, createRun, availableNodes, completeBattle, openChest,
  grantCards, ownedCountOf, CARD_OWNED_MAX, validateDeckEdit,
  validateSavedDeckCards, saveSavedDeck, getSelectedSavedDeck,
  applyExchange, pendingExchangeOffers, retreat, finishReturn,
  serializeProfile, deserializeProfile, serializeCheckpoint,
  deserializeCheckpoint, performSummon, exchangeSummonPoints,
  libraryStatus, PROFILE_VERSION, PHASE033E_PROFILE_VERSION,
} from '../src/run/run.js';
import { ownedCardEntries, canAddToDeck } from '../src/ui/deck-room.js';

const findRun = (p, type) => {
  for (let seed = 1; seed < 200; seed++) {
    const run = createRun(p, { seed });
    const node = availableNodes(run).find(n => n.type === type);
    if (node) return { run, node };
  }
  throw new Error(`no ${type} node`);
};

test('初期所持: 初期デッキ編成枚数まで所持し初期デッキが合法', () => {
  const p = createProfile();
  assert.equal(p.version, PROFILE_VERSION);
  assert.equal(ownedCountOf(p, 'neu_u01'), 2); // 初期デッキ2枚
  assert.equal(ownedCountOf(p, 'neu_u04'), 1);
  assert.equal(validateDeckEdit(p, p.deck).ok, true);
});

test('一度に4枚獲得: 3枚所持＋1枚分のみ素材変換、区別表示用kind', () => {
  const p = createProfile();
  const results = grantCards(p, ['toy_u02', 'toy_u02', 'toy_u02', 'toy_u02']);
  assert.deepEqual(results.map(r => r.kind),
    ['new', 'second', 'third', 'converted']);
  assert.deepEqual(results.map(r => r.ownedAfter), [1, 2, 3, 3]);
  assert.equal(p.ownedCardCounts.toy_u02, 3);
  assert.equal(results[3].materials, 10); // N変換量
  assert.equal(p.materials, 10);
  // 5枚目も変換のみで所持は増えない
  const [fifth] = grantCards(p, ['toy_u02']);
  assert.equal(fifth.kind, 'converted');
  assert.equal(p.ownedCardCounts.toy_u02, 3);
  assert.equal(p.materials, 20);
});

test('所持1枚は2枚以上編成不可、2枚入手で2枚編成可（編成室ヘルパ含む）', () => {
  const p = createProfile();
  grantCards(p, ['toy_u01', 'toy_u03']);
  const counts = { ...getSelectedSavedDeck(p).cards };
  delete counts.neu_s04; delete counts.neu_s05;
  counts.toy_u01 = 2; counts.toy_u03 = 1;
  assert.equal(validateSavedDeckCards(p, counts).ok, false);
  assert.throws(() => saveSavedDeck(p, getSelectedSavedDeck(p).deckId,
    { cards: counts }), /exceed owned/);
  assert.equal(canAddToDeck(p, { toy_u01: 1 }, 'toy_u01').ok, false);
  grantCards(p, ['toy_u01']); // 2枚目
  assert.equal(validateSavedDeckCards(p, counts).ok, true);
  assert.equal(canAddToDeck(p, { toy_u01: 1 }, 'toy_u01').ok, true);
  const entry = ownedCardEntries(p, counts).find(e => e.cardId === 'toy_u01');
  assert.equal(entry.owned, 2);
  assert.equal(entry.inDeck, 2);
});

test('通常戦報酬は帰還後も保持され図鑑・編成室に反映される', () => {
  const p = createProfile();
  const { run, node } = findRun(p, 'battle');
  const result = completeBattle(p, run, node.id,
    { winner: 'player', endHp: 20 });
  const reward = result.rewards[0];
  assert.ok(reward.ownedAfter >= 1);
  assert.equal(ownedCountOf(p, reward.cardId), reward.ownedAfter);
  retreat(run); finishReturn(p, run);
  assert.equal(ownedCountOf(p, reward.cardId), reward.ownedAfter);
  const entries = ownedCardEntries(p, {});
  assert.ok(entries.some(e => e.cardId === reward.cardId &&
    e.owned === reward.ownedAfter));
  assert.ok(libraryStatus(p).total.count >= 12);
  const restored = deserializeProfile(serializeProfile(p));
  assert.deepEqual(restored.ownedCardCounts, p.ownedCardCounts);
});

test('即時交換スキップでも獲得カードは消失しない', () => {
  const p = createProfile();
  const { run, node } = findRun(p, 'elite');
  const result = completeBattle(p, run, node.id,
    { winner: 'player', endHp: 20 });
  const offers = pendingExchangeOffers(run);
  assert.ok(offers.length >= 1);
  const before = Object.fromEntries(result.rewards.map(r =>
    [r.cardId, ownedCountOf(p, r.cardId)]));
  for (const offer of offers) applyExchange(p, run, offer.id, null);
  for (const [cardId, n] of Object.entries(before))
    assert.equal(ownedCountOf(p, cardId), n);
  const restored = deserializeCheckpoint(serializeCheckpoint(p, run));
  assert.deepEqual(restored.profile.ownedCardCounts, p.ownedCardCounts);
});

test('宝箱・召喚・交換ポイントも共通獲得処理（上限変換含む）', () => {
  const p = createProfile();
  p.coins = 1000;
  // 召喚プール（無属性）を上限まで所持させ、召喚結果が全て変換になる
  for (const id of Object.keys(p.ownedCardCounts))
    while (p.ownedCardCounts[id] < CARD_OWNED_MAX) grantCards(p, [id]);
  // Beta0.2通常召喚プール（無属性24種）を全て上限まで所持させる
  for (const id of ['neu_u08','neu_u09','neu_s06','neu_u10','neu_u11','neu_u12',
                    'neu_u13','neu_s07','neu_s08','neu_s09','neu_s10','neu_s11'])
    while ((p.ownedCardCounts[id] || 0) < CARD_OWNED_MAX) grantCards(p, [id]);
  p.ticketOffice.tickets.summon = 10;
  const materialsBefore = p.materials;
  const r = performSummon(p, 'normal', 10, 42);
  assert.ok(r.results.every(x => x.kind === 'converted' && x.materials > 0));
  assert.equal(p.materials,
    materialsBefore + r.results.reduce((s, x) => s + x.materials, 0));
  p.ticketOffice.exchangePoints.normal = 100;
  const ex = exchangeSummonPoints(p, 'normal', 'neu_u09');
  assert.equal(ex.kind, 'converted');
  assert.equal(ex.materials, 100);
  // 宝箱経路も同じ grantCards を通る（rewardsLog に kind が残る）
  const p2 = createProfile();
  const { run, node } = (() => {
    for (let seed = 1; seed < 500; seed++) {
      const run = createRun(p2, { seed });
      const chest = run.map.layers.flat().find(n => n.type === 'chest');
      // 宝箱へ直接進める状態にするため現在地を手前に置く
      if (chest && chest.layer === 2) {
        const prev = run.map.layers[0].find(n => n.links.includes(chest.id));
        if (prev) { run.position = prev.id; run.visited = [prev.id];
          run.settled = { [prev.id]: { type: prev.type } }; return { run, node: chest }; }
      }
    }
    throw new Error('no chest');
  })();
  const chestResult = openChest(p2, run, node.id);
  assert.ok(chestResult.rewards[0].kind);
  assert.equal(ownedCountOf(p2, chestResult.rewards[0].cardId),
    chestResult.rewards[0].ownedAfter);
});

test('旧セーブ移行: 解放1枚＋保存デッキ編成枚数まで、二重付与なし', () => {
  const p = createProfile();
  grantCards(p, ['toy_u01', 'toy_u01', 'toy_u03']);
  const counts = { ...getSelectedSavedDeck(p).cards };
  delete counts.neu_s04; delete counts.neu_s05;
  counts.toy_u01 = 2; counts.toy_u03 = 1;
  saveSavedDeck(p, getSelectedSavedDeck(p).deckId, { cards: counts });
  const old = JSON.parse(serializeProfile(p));
  old.version = PHASE033E_PROFILE_VERSION;
  delete old.ownedCardCounts;
  const materials = old.materials;
  const migrated = deserializeProfile(JSON.stringify(old));
  assert.equal(migrated.version, PROFILE_VERSION);
  assert.equal(migrated.ownedCardCounts.toy_u01, 2); // 保存デッキ2枚分
  assert.equal(migrated.ownedCardCounts.toy_u03, 1); // 解放済み最低1枚
  assert.equal(migrated.ownedCardCounts.neu_u01, 2); // 初期デッキ2枚分
  assert.equal(migrated.materials, materials); // 素材は増えない
  assert.equal(validateDeckEdit(migrated, migrated.deck).ok, true);
  // 再読み込み（移行済み）で枚数が増えない
  const again = deserializeProfile(serializeProfile(migrated));
  assert.deepEqual(again.ownedCardCounts, migrated.ownedCardCounts);
  assert.equal(again.materials, materials);
});

test('改変セーブ拒否: 所持4枚・負数・非整数・未知ID・トークン・不整合・編成超過', () => {
  const base = () => JSON.parse(serializeProfile(createProfile()));
  const cases = [
    x => { x.ownedCardCounts.neu_u01 = 4; },
    x => { x.ownedCardCounts.neu_u01 = -1; },
    x => { x.ownedCardCounts.neu_u01 = 0; },
    x => { x.ownedCardCounts.neu_u01 = 1.5; },
    x => { x.ownedCardCounts.nope = 1; },
    x => { x.ownedCardCounts.toy_t01 = 1; x.unlockedCards.push('toy_t01'); },
    x => { x.ownedCardCounts.toy_u01 = 1; }, // 解放リストに無い
    x => { delete x.ownedCardCounts.neu_u01; },
    x => { delete x.ownedCardCounts; },
    x => { x.ownedCardCounts.neu_u04 = 1; x.deck = x.deck.map(
      id => id === 'neu_u05' ? 'neu_u04' : id); }, // 編成2 > 所持1
  ];
  for (const mutate of cases) {
    const data = base(); mutate(data);
    assert.throws(() => deserializeProfile(JSON.stringify(data)),
      /invalid profile/);
  }
});

test('UI文字列: 所持枚数・獲得区別表示が存在する', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  for (const text of ['2枚目を獲得', '3枚目を獲得', '所持上限（3枚）',
                      '所持×', '編成×', '交換しなくても所持カードとして保存'])
    assert.ok(app.includes(text), text);
});
