// Phase 56 検証版でプレイヤーキャラ「血の女王ロザリア」を
// 解放ボタンなし・初期状態から通常導線で操作できること。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProfile, selectProfileLeader, getSelectedSavedDeck,
  listSavedDecks, countryUnlockStatus, createRun } from '../src/run/run.js';
import { createDevProfile, ensureRoseliaPlayableForDev,
  devCheckpointRoundTrip, DEV_ROSELIA_DECK_NAME } from '../src/dev/dev-core.js';
import { MOONSHADOW_CARDS, MOONSHADOW_LIMITED_CARDS }
  from '../src/data/cards.js';

const root = new URL('..', import.meta.url).pathname;
const deckTotal = deck => Object.values(deck.cards)
  .reduce((a, b) => a + b, 0);

test('phase56: 検証新規プロフィールは初期状態でロザリア選択・出発可能', () => {
  const p = createDevProfile('new');
  assert.ok(p.unlockedLeaders.includes('roselia'));
  for (const c of [...MOONSHADOW_CARDS, ...MOONSHADOW_LIMITED_CARDS]) {
    assert.ok(p.unlockedCards.includes(c.cardId), c.cardId);
    assert.equal(p.ownedCardCounts[c.cardId], 3, c.cardId);
  }
  assert.equal(listSavedDecks(p, 'roselia').length, 1);
  const deck = getSelectedSavedDeck(p, 'roselia');
  assert.equal(deck.name, DEV_ROSELIA_DECK_NAME);
  assert.equal(deckTotal(deck), 25);
  assert.ok(Object.keys(deck.cards).every(id => id.startsWith('moon_')));
  // 通常導線: リーダー切替→月影の国Normal出発
  selectProfileLeader(p, 'roselia');
  assert.equal(p.leaderId, 'roselia');
  assert.equal(countryUnlockStatus(p, 'moonshadow').unlocked, true);
  const run = createRun(p, { seed: 5601, leaderId: 'roselia',
    country: 'moonshadow', difficulty: 'normal' });
  assert.equal(run.leaderId, 'roselia');
  assert.equal(run.country, 'moonshadow');
  assert.equal(run.deck.length, 25);
  assert.ok(run.deck.every(id => id.startsWith('moon_')));
  devCheckpointRoundTrip(p);
});

test('phase56: 既存検証セーブへの自動用意は冪等（欠片・デッキ重複なし）', () => {
  const p = createProfile(); // 解放前の既存検証セーブ相当
  assert.ok(!p.unlockedLeaders.includes('roselia'));
  ensureRoseliaPlayableForDev(p);
  const materials = p.materials;
  const deckCount = listSavedDecks(p, 'roselia').length;
  ensureRoseliaPlayableForDev(p);
  ensureRoseliaPlayableForDev(p);
  assert.equal(p.materials, materials);
  assert.equal(listSavedDecks(p, 'roselia').length, deckCount);
  assert.equal(listSavedDecks(p, 'roselia')
    .filter(d => d.name === DEV_ROSELIA_DECK_NAME).length, 1);
  devCheckpointRoundTrip(p);
});

test('phase56: 通常版の加入条件は維持し検証ロジックを含まない', () => {
  const p = createProfile();
  assert.ok(!p.unlockedLeaders.includes('roselia'));
  assert.equal(countryUnlockStatus(p, 'moonshadow').unlocked, false);
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(!app.includes('ensureRoseliaPlayableForDev'));
  const panel = readFileSync(root + 'src/dev/dev-panel.js', 'utf8');
  assert.ok(panel.includes('ensureRoseliaPlayableForDev(profile())'));
  assert.ok(panel.includes('通常導線'));
});
