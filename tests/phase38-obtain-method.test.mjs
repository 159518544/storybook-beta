// Phase 38 入手方法文言・入手経路メタデータ整合
// Phase 37で魔法絵本が開けるようになったが cardObtainMethod が旧い
// 「未確定・候補」文言のままだった表示不整合の修正と回帰防止。
// 報酬プール・抽選・セーブ形式・カード性能は変更しない。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CARD_MAP, COLLECTIBLE_CARDS, DRAW_POOL_CARDS } from '../src/data/cards.js';
import { cardObtainMethod, collectionTargetCards } from '../src/data/library.js';
import {
  CARD_META, CARD_POOL, MAGIC_REWARD_POOL, MAGIC_LIMITED_GACHA_CARDS,
} from '../src/data/run-masters.js';
import { COUNTRIES } from '../src/data/growth.js';
import { AUTO_CONFIG } from '../src/data/auto-masters.js';
import { SKIP_CONFIG } from '../src/data/skip-masters.js';
import {
  createProfile, grantCards, drawRewards, cardObtainRoutes,
  serializeProfile, deserializeProfile,
} from '../src/run/run.js';
import { autoDeckCandidates } from '../src/run/deck-builder.js';
import { PythonRandom } from '../src/engine/rng.js';

test('phase38: 魔法カードの入手方法が現行仕様（Phase 27確定）どおり', () => {
  assert.equal(cardObtainMethod(CARD_MAP.mgc_sr01),
    '魔法の国中ボス討伐報酬（撃破のたびに獲得、所持上限3枚）');
  assert.equal(cardObtainMethod(CARD_MAP.mgc_ur01),
    '魔法の国最終ボス討伐報酬（初回完全手動クリア固定）・魔法の国報酬抽選のUR枠');
  // 通常ドロップ（N/R/SR/URとも同水準の文言）
  for (const id of ['mgc_n01', 'mgc_r01', 'mgc_sr02', 'mgc_ur06', 'mgc_sr13'])
    assert.equal(cardObtainMethod(CARD_MAP[id]),
      '魔法の国の報酬抽選・宝箱・イベント（通常召喚の対象外）', id);
  // 限定11種は従来文言が正しい
  assert.equal(MAGIC_LIMITED_GACHA_CARDS.length, 11);
  for (const c of MAGIC_LIMITED_GACHA_CARDS)
    assert.equal(cardObtainMethod(CARD_MAP[c.cardId]),
      '魔法の国限定召喚（限定カード）', c.cardId);
  // おもちゃ・無属性も国マスターから同形式で生成される
  assert.equal(cardObtainMethod(CARD_MAP.toy_u08),
    'おもちゃの国中ボス討伐報酬（撃破のたびに獲得、所持上限3枚）');
  assert.equal(cardObtainMethod(CARD_MAP.toy_u01),
    'おもちゃの国の報酬抽選・宝箱・イベント（通常召喚の対象外）');
  assert.equal(cardObtainMethod(CARD_MAP.toy_s10),
    'おもちゃの国限定召喚（限定カード）');
  assert.equal(cardObtainMethod(CARD_MAP.neu_l01),
    '無属性限定召喚（限定カード）');
});

test('phase38: 全収集115種の入手方法に旧い未確定・候補文言がない', () => {
  assert.equal(COLLECTIBLE_CARDS.length, 151);
  for (const card of COLLECTIBLE_CARDS) {
    const text = cardObtainMethod(card);
    assert.ok(text && text !== '未公開', card.cardId);
    assert.ok(!/未確定|候補|入手表/.test(text), `${card.cardId}: ${text}`);
  }
  assert.equal(collectionTargetCards('magic').length, 46);
});

test('phase38: 入手経路メタデータがカードマスターとラン層マスターで一致', () => {
  for (const card of COLLECTIBLE_CARDS) {
    const meta = CARD_META[card.cardId];
    assert.ok(meta, card.cardId);
    assert.equal(meta.acquisition, card.acquisition, card.cardId);
    assert.equal(meta.bossRewardKind ?? null,
      card.bossRewardKind ?? null, card.cardId);
    assert.equal(meta.faction, card.faction, card.cardId);
    assert.equal(meta.rarity, card.rarity, card.cardId);
  }
  // ボス報酬は中ボス2種（toy_u08・mgc_sr01）と最終ボス1種（mgc_ur01）のみ
  const boss = COLLECTIBLE_CARDS.filter(c => c.bossReward)
    .map(c => [c.cardId, c.bossRewardKind]);
  assert.deepEqual(boss.sort(), [
    ['mgc_sr01', 'midboss'], ['mgc_ur01', 'finalboss'],
    ['toy_u08', 'midboss']].sort());
  assert.equal(CARD_MAP.mgc_sr01.acquisition, 'boss-reward');
  assert.equal(CARD_META.mgc_sr01.acquisition, 'boss-reward');
});

test('phase38: 報酬プール・抽選・オート・回想への影響なし', () => {
  assert.equal(CARD_POOL.length, 49);
  assert.equal(DRAW_POOL_CARDS.length, 49);
  assert.equal(MAGIC_REWARD_POOL.length, 34);
  const poolIds = MAGIC_REWARD_POOL.map(c => c.cardId);
  assert.ok(!poolIds.includes('mgc_sr01')); // 中ボス固定は抽選除外のまま
  assert.ok(poolIds.includes('mgc_ur01')); // UR枠対象のまま
  for (const c of MAGIC_LIMITED_GACHA_CARDS)
    assert.ok(!poolIds.includes(c.cardId), c.cardId);
  // オート・回想の除外リストも従来どおり
  for (const id of ['mgc_sr01', 'mgc_ur01']) {
    assert.ok(AUTO_CONFIG.excludedCardIds.includes(id), `auto ${id}`);
    assert.ok(SKIP_CONFIG.excludedCardIds.includes(id), `skip ${id}`);
  }
  // 同一シード抽選: 魔法の国は魔法カードのみ・中ボス固定は出ない
  for (let seed = 0; seed < 300; seed++) {
    for (const kind of ['normal', 'elite', 'midboss', 'finalboss', 'chest']) {
      const ids = drawRewards(kind, new PythonRandom(seed * 7 + kind.length),
        { country: 'magic' });
      for (const id of ids) {
        assert.equal(CARD_META[id].faction, 'magic', `${kind} ${id}`);
        assert.notEqual(id, 'mgc_sr01');
      }
    }
  }
});

test('phase38: 入手経路分類（cardObtainRoutes）がメタデータで汎用判定される', () => {
  assert.equal(cardObtainRoutes('mgc_sr01').kind, 'bossFirst');
  assert.equal(cardObtainRoutes('toy_u08').kind, 'bossFirst');
  const fin = cardObtainRoutes('mgc_ur01');
  assert.equal(fin.kind, 'bossFinal');
  assert.ok(fin.routes.includes('boss-first-reward'));
  assert.ok(fin.routes.includes('country-reward'));
  assert.equal(cardObtainRoutes('mgc_sr05').kind, 'summonLimited');
  assert.equal(cardObtainRoutes('mgc_n01').kind, 'country');
  assert.equal(cardObtainRoutes('neu_u01').kind, 'neutral');
  assert.equal(cardObtainRoutes('toy_t01').kind, 'token');
});

test('phase38: 国報酬説明（時空航路室）が現行仕様どおり', () => {
  const magic = COUNTRIES.find(c => c.countryId === 'magic');
  const toy = COUNTRIES.find(c => c.countryId === 'toy');
  assert.ok(magic.rewards.firstClear.some(
    s => s.includes('中ボス撃破ごと') && s.includes('魔導学院の主席研究官')));
  assert.ok(magic.rewards.firstClear.some(
    s => s.includes('最終ボスNormal初回') && s.includes('禁書を統べる少女')));
  assert.ok(toy.rewards.firstClear.some(
    s => s.includes('中ボス撃破ごと') && s.includes('ぬいぐるみの守護者')));
  assert.ok(![...magic.rewards.firstClear, ...toy.rewards.firstClear]
    .some(s => s.includes('中ボス初回')));
});

test('phase38: 所持後の自動構築候補・セーブ往復に影響なし', () => {
  const p = createProfile();
  grantCards(p, ['mgc_sr01', 'mgc_ur01', 'mgc_n01']);
  const cand = autoDeckCandidates(p).map(c => c.cardId);
  assert.ok(cand.includes('mgc_sr01'));
  assert.ok(cand.includes('mgc_ur01'));
  const restored = deserializeProfile(serializeProfile(p));
  assert.ok(restored.unlockedCards.includes('mgc_sr01'));
  assert.ok(restored.unlockedCards.includes('mgc_ur01'));
});

test('phase38: UI文字列にPhase 38表示があり旧文言が残っていない', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  const lib = readFileSync(new URL('../src/data/library.js', import.meta.url), 'utf8');
  assert.ok(!lib.includes('正式な入手表は未確定'));
  assert.ok(!lib.includes('候補・正式報酬は未確定'));
});
