// Phase 05.4: 冒険中デッキ編集（カード獲得時自由編集・ボス前C案・休憩回復専用）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createProfile, createRun, completeBattle, openChest, availableNodes,
  applyExchange, applyExchangeDeckEdit, pendingExchangeOffers,
  openBossPrep, bossPrepDeckEdit, restChoice, grantCards, applyEventChoice,
  serializeCheckpoint, deserializeCheckpoint, validateProfileRun,
  buildBattleConfig, retreat, finishReturn, getSavedDeck,
  listSavedDecks,
} from '../src/run/run.js';
import { CARDS } from '../src/data/cards.js';
import {
  ownedCardEntries, canAddToDeck, deckWarnings,
} from '../src/ui/deck-room.js';

const collectible = CARDS.filter(c => !c.token);
const nodeOf = (run, type) => run.map.layers.flat().find(n => n.type === type);
function goTo(run, node) {
  if (node.layer <= 1) { run.position = null; run.visited = []; return; }
  const prev = run.map.layers[node.layer - 2]
    .find(n => n.links.includes(node.id)) || run.map.layers[node.layer - 2][0];
  run.position = prev.id;
  if (!run.visited.includes(prev.id)) run.visited.push(prev.id);
}
function eliteOffer(seed = 8) {
  const profile = createProfile();
  const run = createRun(profile, { seed });
  const elite = nodeOf(run, 'elite');
  goTo(run, elite);
  completeBattle(profile, run, elite.id,
    { winner: 'player', endHp: run.hp });
  const offer = pendingExchangeOffers(run)[0];
  assert.ok(offer, 'elite reward offer');
  return { profile, run, offer };
}

test('報酬編集: 自由編集でき、出発時の保存デッキにも反映される（06.6）', () => {
  const { profile, run, offer } = eliteOffer();
  const savedBefore = JSON.stringify(listSavedDecks(profile, run.leaderId));
  const profileDeckBefore = [...profile.deck];
  // 獲得カードを入れ、さらに別の1枚も入れ替える（従来の1枚交換より広い）
  grantCards(profile, ['toy_u01']);
  const next = [...run.deck];
  const i1 = next.findIndex(id => id !== offer.cardId);
  next[i1] = offer.cardId;
  const i2 = next.findIndex((id, i) => i !== i1 && id !== 'toy_u01');
  next[i2] = 'toy_u01';
  const ownedBefore = { ...profile.ownedCardCounts };
  const result = applyExchangeDeckEdit(profile, run, offer.id, next);
  assert.deepEqual(run.deck, next);
  assert.deepEqual(result.deck, next);
  assert.equal(pendingExchangeOffers(run)
    .some(o => o.id === offer.id), false);
  // 所持枚数は編集で増殖しない
  assert.deepEqual(profile.ownedCardCounts, ownedBefore);
  // 出発時の保存デッキ・プロフィールデッキへ反映（次回攻略へ引継ぎ）
  assert.notEqual(JSON.stringify(listSavedDecks(profile, run.leaderId)),
    savedBefore);
  const saved = listSavedDecks(profile, run.leaderId)
    .find(d => d.deckId === run.growthSnapshot.deckId);
  const counts = {}; for (const id of next) counts[id] = (counts[id] || 0) + 1;
  assert.deepEqual(saved.cards, counts);
  assert.deepEqual([...profile.deck].sort(), [...next].sort());
  assert.notDeepEqual(profile.deck, profileDeckBefore);
  // 枠の再利用は拒否（二重確定なし）
  assert.throws(() => applyExchangeDeckEdit(profile, run, offer.id, next),
    /already resolved/);
  assert.throws(() => applyExchange(profile, run, offer.id, null),
    /already resolved/);
});

test('報酬編集: 不正デッキは拒否され枠・報酬・デッキが保持される', () => {
  const { profile, run, offer } = eliteOffer();
  const deckBefore = [...run.deck];
  const ownedBefore = profile.ownedCardCounts[offer.cardId];
  const bad = [...run.deck];
  bad[0] = 'toy_u07'; // 未解放
  assert.throws(() => applyExchangeDeckEdit(profile, run, offer.id, bad),
    /invalid deck/);
  assert.deepEqual(run.deck, deckBefore);
  assert.ok(pendingExchangeOffers(run).some(o => o.id === offer.id));
  assert.equal(profile.ownedCardCounts[offer.cardId], ownedBefore);
  // 24枚も拒否
  assert.throws(() =>
    applyExchangeDeckEdit(profile, run, offer.id, run.deck.slice(0, 24)),
    /invalid deck/);
  // そのまま進む（スキップ）で報酬は保持される
  applyExchange(profile, run, offer.id, null);
  assert.equal(profile.ownedCardCounts[offer.cardId], ownedBefore);
  assert.ok(profile.unlockedCards.includes(offer.cardId));
});

test('報酬編集: 再読込後も枠は1回だけ確定でき、カードは増殖しない', () => {
  const { profile, run, offer } = eliteOffer();
  // 編集画面を開いたまま再読込した想定: チェックポイントは未確定状態
  const restored = deserializeCheckpoint(serializeCheckpoint(profile, run));
  assert.ok(pendingExchangeOffers(restored.run)
    .some(o => o.id === offer.id));
  const ownedBefore = restored.profile.ownedCardCounts[offer.cardId];
  const next = [...restored.run.deck];
  next[next.findIndex(id => id !== offer.cardId)] = offer.cardId;
  applyExchangeDeckEdit(restored.profile, restored.run, offer.id, next);
  const restored2 = deserializeCheckpoint(
    serializeCheckpoint(restored.profile, restored.run));
  assert.equal(pendingExchangeOffers(restored2.run)
    .some(o => o.id === offer.id), false);
  assert.equal(restored2.profile.ownedCardCounts[offer.cardId], ownedBefore);
  assert.deepEqual(restored2.run.deck, next);
  assert.ok(validateProfileRun(restored2.profile, restored2.run));
});

test('冒険中編集: 出発時Lvスナップショット維持・新規解放はLv1', () => {
  const profile = createProfile();
  profile.cardLevels.neu_u01 = 5;
  const run = createRun(profile, { seed: 21 });
  assert.equal(run.growthSnapshot.cardLevels.neu_u01, 5);
  // 冒険中に新規解放されたカードはスナップショットに無くLv1扱い
  grantCards(profile, ['toy_u02']);
  assert.equal(run.growthSnapshot.cardLevels.toy_u02, undefined);
  const levelOf = id => run.growthSnapshot.cardLevels?.[id] ?? 1;
  const entries = ownedCardEntries(profile, {}, levelOf);
  assert.equal(entries.find(e => e.cardId === 'neu_u01').level, 5);
  assert.equal(entries.find(e => e.cardId === 'toy_u02').level, 1);
  // プロフィール側Lvが変わっても戦闘configはスナップショットを使う
  profile.cardLevels.neu_u01 = 10;
  const battleNode = availableNodes(run).find(n => n.type === 'battle') ||
    nodeOf(run, 'battle');
  const cfg = buildBattleConfig(profile, run, battleNode);
  const idx = run.deck.indexOf('neu_u01');
  if (idx >= 0) assert.equal(cfg.deckLevels[0][idx], 5);
});

test('ボス前編集: C案確定で保存デッキへ反映・回復なし（06.6）', () => {
  const { profile, run } = eliteOffer();
  for (const o of pendingExchangeOffers(run))
    applyExchange(profile, run, o.id, null);
  const savedBefore = JSON.stringify(listSavedDecks(profile, run.leaderId));
  const mid = nodeOf(run, 'midboss');
  goTo(run, mid);
  run.hp = 12;
  openBossPrep(run, mid.id);
  grantCards(profile, ['toy_u03']);
  const next = [...run.deck];
  next[next.findIndex(id => id !== 'toy_u03')] = 'toy_u03';
  bossPrepDeckEdit(profile, run, next);
  assert.deepEqual(run.deck, next);
  assert.equal(run.hp, 12);
  assert.notEqual(JSON.stringify(listSavedDecks(profile, run.leaderId)),
    savedBefore);
});

test('休憩マス: 回復量不変・デッキ変更不可・旧settled記録は互換', () => {
  const profile = createProfile();
  const run = createRun(profile, { seed: 33 });
  // 正規ルートで休憩マスまで進む（visited/settled整合を保つ）
  let rest = availableNodes(run).find(n => n.type === 'rest');
  for (let step = 0; step < 6 && !rest; step++) {
    const node = availableNodes(run)
      .find(n => ['event', 'chest', 'battle'].includes(n.type)) ||
      availableNodes(run)[0];
    if (node.type === 'event') {
      const state = run.eventStates[node.id];
      const choice = state?.choices?.find(c => !c.disabled) ||
        { id: 'leave' };
      applyEventChoice(profile, run, node.id, choice.id);
    } else if (node.type === 'chest') {
      openChest(profile, run, node.id);
      for (const o of pendingExchangeOffers(run))
        applyExchange(profile, run, o.id, null);
    } else {
      completeBattle(profile, run, node.id,
        { winner: 'player', endHp: Math.max(1, run.hp) });
      for (const o of pendingExchangeOffers(run))
        applyExchange(profile, run, o.id, null);
    }
    rest = availableNodes(run).find(n => n.type === 'rest');
  }
  assert.ok(rest, 'rest node reachable');
  run.hp = 10;
  assert.throws(() => restChoice(profile, run, rest.id, 'edit', run.deck),
    /rest choice must be 'heal'/);
  assert.equal(run.settled[rest.id], undefined);
  const result = restChoice(profile, run, rest.id, 'heal');
  assert.equal(result.healed, Math.ceil(run.maxHp * 0.3));
  // 旧版で休憩編集済みのsettled記録を持つセーブも復元できる
  const legacy = deserializeCheckpoint(serializeCheckpoint(profile, run));
  legacy.run.settled[rest.id] = { type: 'rest', choice: 'edit' };
  const restored = deserializeCheckpoint(
    serializeCheckpoint(legacy.profile, legacy.run));
  assert.equal(restored.run.settled[rest.id].choice, 'edit');
});

test('帰還後: 冒険中編集は保存デッキへ反映され次回へ引き継がれる（06.6）', () => {
  const { profile, run, offer } = eliteOffer();
  const savedId = listSavedDecks(profile, run.leaderId)[0].deckId;
  const savedBefore = JSON.stringify(getSavedDeck(profile, savedId));
  const next = [...run.deck];
  next[next.findIndex(id => id !== offer.cardId)] = offer.cardId;
  applyExchangeDeckEdit(profile, run, offer.id, next);
  for (const o of pendingExchangeOffers(run))
    applyExchange(profile, run, o.id, null);
  retreat(run);
  finishReturn(profile, run);
  assert.notEqual(JSON.stringify(getSavedDeck(profile, savedId)), savedBefore);
  const counts = {}; for (const id of next) counts[id] = (counts[id] || 0) + 1;
  assert.deepEqual(getSavedDeck(profile, savedId).cards, counts);
});

test('編成ヘルパ: 冒険中デッキサイズと所持制限', () => {
  const profile = createProfile();
  const counts = {};
  for (const id of profile.deck) counts[id] = (counts[id] || 0) + 1;
  assert.equal(deckWarnings(counts, 25).length, 0);
  assert.ok(deckWarnings(counts, 26).length > 0);
  const someId = Object.keys(counts)[0];
  assert.equal(canAddToDeck(profile, counts, someId, 25).ok, false);
});

test('UI文字列: 冒険中編集・そのまま進む・休憩回復専用が存在し工房導線がない', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url),
    'utf8');
  assert.ok(app.includes('exchange-edit-deck'));
  assert.ok(app.includes('デッキを編集する'));
  assert.ok(app.includes('そのまま進む（交換しない）'));
  assert.ok(app.includes('冒険中デッキ編集'));
  assert.ok(app.includes('確定して冒険へ戻る'));
  assert.ok(!app.includes('rest-edit'));
  assert.ok(!app.includes('回復かデッキ編集'));
  // 冒険中モードでは工房ボタンを出さない分岐がある
  assert.ok(app.includes('冒険中は工房移動・恒久強化不可'));
});
