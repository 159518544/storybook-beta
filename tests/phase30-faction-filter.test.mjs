// Phase 30 検索フィルターに魔法の国を追加
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  COLLECTIBLE_CARDS, CARD_FACTION_DEFS, factionFilterOptions,
} from '../src/data/cards.js';
import {
  FACTION_LABELS, filterOwnedCards, analyzeDeck,
} from '../src/ui/deck-room.js';
import { filterWorkshopCards } from '../src/ui/workshop.js';

const app = readFileSync('src/ui/app.js', 'utf8');

test('phase30: 国選択肢は所属国マスターから生成され魔法を含む', () => {
  assert.deepEqual(factionFilterOptions('全国'),
    [['all', '全国'], ['neutral', '無属性'], ['toy', 'おもちゃ'], ['magic', '魔法'], ['moonshadow', '月影']]); // Phase48
  assert.deepEqual(factionFilterOptions('国')[0], ['all', '国']);
  assert.equal(FACTION_LABELS.magic, '魔法');
  // 全収集カードの faction がマスターに存在する（新国追加時の漏れ検出）
  const ids = new Set(CARD_FACTION_DEFS.map(f => f.id));
  for (const c of COLLECTIBLE_CARDS) assert.ok(ids.has(c.faction), c.cardId);
  // 編成・工房とも共通生成を使い、固定リストが残っていない
  assert.equal((app.match(/factionFilterOptions\(/g) || []).length, 2);
  assert.ok(!app.includes("['toy', 'おもちゃ']]"));
});

const entry = c => ({
  cardId: c.cardId, level: 1, inDeck: 0, owned: 3, def: c, tags: [],
});

test('phase30: 編成フィルターで魔法カードのみ絞り込める', () => {
  const entries = COLLECTIBLE_CARDS.map(entry);
  const magic = filterOwnedCards(entries, { faction: 'magic' });
  assert.equal(magic.length, 46);
  assert.ok(magic.every(e => e.def.faction === 'magic'));
  assert.equal(filterOwnedCards(entries, { faction: 'toy' }).length, 33);
  assert.equal(filterOwnedCards(entries, { faction: 'neutral' }).length, 36);
  assert.equal(filterOwnedCards(entries, { faction: 'all' }).length, 151);
});

test('phase30: 工房フィルターで魔法カードのみ絞り込める', () => {
  const magic = filterWorkshopCards(COLLECTIBLE_CARDS, { faction: 'magic' });
  assert.equal(magic.length, 46);
  assert.ok(magic.every(c => c.faction === 'magic'));
});

test('phase30: キーワード「魔法」「魔法の国」で魔法カードが見つかる', () => {
  const entries = COLLECTIBLE_CARDS.map(entry);
  for (const q of ['魔法', '魔法の国']) {
    const hits = filterOwnedCards(entries, { query: q });
    assert.ok(hits.filter(e => e.def.faction === 'magic').length >= 38, q);
    const ws = filterWorkshopCards(COLLECTIBLE_CARDS, { query: q });
    assert.ok(ws.filter(c => c.faction === 'magic').length >= 38, q);
  }
  // おもちゃ・無属性のキーワード検索も維持
  assert.ok(filterOwnedCards(entries, { query: 'おもちゃ' })
    .filter(e => e.def.faction === 'toy').length >= 33);
});

test('phase30: デッキ分析の国別集計に魔法が含まれる', () => {
  const profile = { unlockedCards: [], ownedCardCounts: {}, cardLevels: {} };
  const magicIds = COLLECTIBLE_CARDS.filter(c => c.faction === 'magic')
    .slice(0, 5).map(c => c.cardId);
  const counts = Object.fromEntries(magicIds.map(id => [id, 1]));
  const a = analyzeDeck(profile, counts);
  assert.equal(a.byFaction.magic, 5);
  assert.equal(a.byFaction.neutral, 0);
  assert.equal(a.byFaction.toy, 0);
});

test('phase30: 版表示', () => {
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
});
