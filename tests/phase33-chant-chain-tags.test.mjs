// Phase 33 詠唱・魔力連鎖タグ追加
// タグはカードマスターの効果種別・条件・プロパティから自動判定する。
// 個別カードへの手動付与はしない（deck-synergy.js が正本）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CARDS, COLLECTIBLE_CARDS, CARD_MAP } from '../src/data/cards.js';
import {
  SYNERGY_TAGS, SYNERGY_TAG_LABELS, synergyTagsOf, synergyTagsOfCard,
  synergyRolesOf,
} from '../src/data/deck-synergy.js';
import { resolveCard } from '../src/data/growth.js';
import { ownedCardEntries, filterOwnedCards } from '../src/ui/deck-room.js';
import { filterWorkshopCards } from '../src/ui/workshop.js';

const tagged = tag => COLLECTIBLE_CARDS
  .filter(c => synergyTagsOf(c).includes(tag)).map(c => c.cardId);

const CHANT_IDS = [
  'mgc_n04', 'mgc_n10', 'mgc_n11', 'mgc_n12', 'mgc_r01', 'mgc_r06',
  'mgc_r07', 'mgc_r10', 'mgc_r11', 'mgc_sr01', 'mgc_sr04', 'mgc_ur01',
  'mgc_ur06', 'mgc_sr11', 'mgc_sr07', 'mgc_sr10', 'mgc_ur04', 'mgc_ur05',
  'mgc_ur07',
];
const CHAIN_IDS = [
  'mgc_n02', 'mgc_n06', 'mgc_n07', 'mgc_r02', 'mgc_r04', 'mgc_r08',
  'mgc_sr02', 'mgc_sr04', 'mgc_ur01', 'mgc_sr08', 'mgc_sr09', 'mgc_ur04',
];

test('phase33: タグ一覧に詠唱・魔力連鎖が加わり既存タグは維持', () => {
  assert.deepEqual(SYNERGY_TAGS.map(t => t.label), [
    '人形', '召喚', '破壊', '変身', '合成', '墓地', '再召喚', 'ドロー',
    '回復', '防壁', '疾走', '強化', '詠唱', '魔力連鎖',
    '昼夜', '自傷', '吸血', '血晶', // Phase48
  ]);
  assert.equal(SYNERGY_TAG_LABELS.chant, '詠唱');
  assert.equal(SYNERGY_TAG_LABELS.chain, '魔力連鎖');
});

test('phase33: 詠唱タグは詠唱スペル本体＋詠唱干渉・参照効果の19種', () => {
  assert.deepEqual(tagged('chant'), CHANT_IDS);
  // 詠唱スペル本体（繰り返し詠唱・詠唱10含む）
  for (const id of ['mgc_n10', 'mgc_ur06', 'mgc_sr11', 'mgc_ur07'])
    assert.ok(synergyTagsOfCard(id).includes('chant'), id);
  // 短縮・全体短縮・延長・解除・即時発動・発動時誘発・詠唱中条件
  for (const id of ['mgc_r01', 'mgc_r06', 'mgc_sr01', 'mgc_r07', 'mgc_sr04',
    'mgc_ur01', 'mgc_ur05', 'mgc_sr07', 'mgc_n04'])
    assert.ok(synergyTagsOfCard(id).includes('chant'), id);
  // 効果文に「詠唱」を含む収集カードは漏れなく該当し、逆も成り立つ
  for (const c of COLLECTIBLE_CARDS)
    assert.equal(synergyTagsOf(c).includes('chant'),
      c.text.includes('詠唱'), c.cardId);
});

test('phase33: 魔力連鎖タグは連鎖参照・消費・増加の12種', () => {
  assert.deepEqual(tagged('chain'), CHAIN_IDS);
  for (const c of COLLECTIBLE_CARDS)
    assert.equal(synergyTagsOf(c).includes('chain'),
      c.text.includes('魔力連鎖'), c.cardId);
  // 魔力そのものの蓄積・消費（連鎖参照なし）は含めない
  for (const id of ['mgc_n08', 'mgc_sr12', 'mgc_n03'])
    assert.ok(!synergyTagsOfCard(id).includes('chain'), id);
  // chainThreshold:0 の無条件効果（魔導弾）は連鎖参照に含めない
  assert.ok(!synergyTagsOfCard('mgc_t07').includes('chain'));
});

test('phase33: Lv10解決後もタグ判定は不変', () => {
  for (const tag of ['chant', 'chain']) {
    const at10 = COLLECTIBLE_CARDS
      .filter(c => synergyTagsOf(resolveCard(c.cardId, 10)).includes(tag))
      .map(c => c.cardId);
    assert.deepEqual(at10, tagged(tag), tag);
  }
});

test('phase33: 作る側／利用する側の判定', () => {
  // 詠唱: 本体=maker、干渉・参照=user
  assert.equal(synergyRolesOf(CARD_MAP.mgc_n10, 'chant').maker, true);
  assert.equal(synergyRolesOf(CARD_MAP.mgc_r01, 'chant').user, true);
  assert.equal(synergyRolesOf(CARD_MAP.mgc_r01, 'chant').maker, false);
  // 魔力連鎖: 連鎖追加=maker、連鎖参照=user
  assert.equal(synergyRolesOf(CARD_MAP.mgc_sr02, 'chain').maker, true);
  assert.equal(synergyRolesOf(CARD_MAP.mgc_n02, 'chain').user, true);
});

function fullProfile() {
  return {
    unlockedCards: COLLECTIBLE_CARDS.map(c => c.cardId),
    cardLevels: {}, ownedCardCounts: Object.fromEntries(
      COLLECTIBLE_CARDS.map(c => [c.cardId, 3])),
  };
}

test('phase33: 編成フィルター・キーワード検索で絞り込める', () => {
  const entries = ownedCardEntries(fullProfile(), {});
  const ids = list => list.map(e => e.cardId);
  assert.deepEqual(ids(filterOwnedCards(entries, { tag: 'chant' })),
    CHANT_IDS);
  assert.deepEqual(ids(filterOwnedCards(entries, { tag: 'chain' })),
    CHAIN_IDS);
  // 国フィルターとの併用（魔法＋詠唱）
  assert.deepEqual(
    ids(filterOwnedCards(entries, { faction: 'magic', tag: 'chant' })),
    CHANT_IDS);
  // キーワード検索でもタグ名で見つかる
  assert.deepEqual(ids(filterOwnedCards(entries, { query: '詠唱' })),
    CHANT_IDS);
  assert.deepEqual(ids(filterOwnedCards(entries, { query: '魔力連鎖' })),
    CHAIN_IDS);
});

test('phase33: 工房フィルター・検索でも絞り込める', () => {
  const ids = list => list.map(c => c.cardId).sort();
  assert.deepEqual(
    ids(filterWorkshopCards(COLLECTIBLE_CARDS, { tag: 'chant' })),
    [...CHANT_IDS].sort());
  assert.deepEqual(
    ids(filterWorkshopCards(COLLECTIBLE_CARDS, { tag: 'chain' })),
    [...CHAIN_IDS].sort());
  assert.deepEqual(
    ids(filterWorkshopCards(COLLECTIBLE_CARDS, { query: '魔力連鎖' })),
    [...CHAIN_IDS].sort());
  // 既存フィルターは不変
  assert.equal(filterWorkshopCards(COLLECTIBLE_CARDS, {}).length,
    COLLECTIBLE_CARDS.length);
});

test('phase33: 生成専用は収集一覧に出ないが判定自体は一貫', () => {
  // 禁書解放・世界改変の詠唱は詠唱タグ判定になる（収集対象外）
  assert.ok(synergyTagsOfCard('mgc_t05').includes('chant'));
  assert.ok(synergyTagsOfCard('mgc_t06').includes('chant'));
  assert.ok(!tagged('chant').includes('mgc_t05'));
  assert.equal(CARDS.filter(c => !c.collectible &&
    synergyTagsOf(c).includes('chain')).length, 0);
});

test('phase33: UI選択肢はタグマスターから生成されPhase 33表示', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(app.includes("mkSelect('deck-filter-tag'"));
  assert.ok(app.includes("mkSelect('workshop-filter-tag'"));
  // 選択肢は SYNERGY_TAGS から生成（個別直書きでない）
  assert.ok((app.match(/\.\.\.SYNERGY_TAGS\.map\(t => \[t\.id, t\.label\]\)/g)
    || []).length >= 2);
});
