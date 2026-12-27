// Phase 27 魔法の国報酬（おもちゃ準拠・同数・魔法カードのみ）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createProfile, createRun, availableNodes, completeBattle, openChest,
  drawRewards, ensureProfileFields, restChoice, applyEventChoice, serializeProfile, deserializeProfile,
} from '../src/run/run.js';
import { executeSkip, SKIP_CONFIG } from '../src/run/skip.js';
import { PythonRandom } from '../src/engine/rng.js';
import {
  CARD_META, REWARD_TABLE, CHEST_TABLE, MAGIC_REWARD_POOL,
  MAGIC_MIDBOSS_REWARD_CARD_ID,
} from '../src/data/run-masters.js';
import { AUTO_CONFIG } from '../src/data/auto-masters.js';

const LIMITED = new Set(['mgc_sr05','mgc_sr06','mgc_sr07','mgc_sr08','mgc_sr09',
  'mgc_sr10','mgc_ur02','mgc_ur03','mgc_ur04','mgc_ur05']);
const GENERATED = new Set(['mgc_t01','mgc_t02','mgc_t03','mgc_t04','mgc_t05','mgc_t06']);

function toyClearedProfile() {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl')) p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play')) p.unlockedLaws.push('endless-play');
  ensureProfileFields(p);
  return p;
}

test('phase27: 報酬枚数・金貨はおもちゃ準拠テーブルと同数', () => {
  // 同一テーブルを両国で使うため、枚数・金貨・レア度率は構造的に一致する
  assert.deepEqual(
    Object.fromEntries(Object.entries(REWARD_TABLE)
      .map(([k, v]) => [k, [v.count, v.coins]])),
    { normal: [1, 6], elite: [2, 10], midboss: [2, 15], finalboss: [3, 20] });
  assert.equal(CHEST_TABLE.count, 1);
  for (const kind of ['normal', 'elite', 'midboss', 'finalboss', 'chest']) {
    const toy = drawRewards(kind, new PythonRandom(1), { country: 'toy' });
    const magic = drawRewards(kind, new PythonRandom(1), { country: 'magic' });
    assert.equal(magic.length, toy.length, kind);
    const autoMagic = drawRewards(kind, new PythonRandom(1),
      { country: 'magic', auto: true });
    assert.equal(autoMagic.length, toy.length, `auto ${kind}`);
  }
});

test('phase27: 魔法報酬は魔法カードのみ（無属性・おもちゃ・限定・生成・中ボス固定混入なし）', () => {
  const seen = new Set();
  for (let seed = 0; seed < 2000; seed++) {
    for (const kind of ['normal', 'elite', 'midboss', 'finalboss', 'chest']) {
      for (const auto of [false, true]) {
        const ids = drawRewards(kind, new PythonRandom(seed * 13 + kind.length),
          { country: 'magic', auto });
        for (const id of ids) {
          seen.add(id);
          assert.equal(CARD_META[id].faction, 'magic', `${kind} ${id}`);
          assert.ok(!LIMITED.has(id), `limited ${id}`);
          assert.ok(!GENERATED.has(id), `generated ${id}`);
          assert.notEqual(id, MAGIC_MIDBOSS_REWARD_CARD_ID);
          if (auto) assert.ok(['N', 'R'].includes(CARD_META[id].rarity));
        }
      }
    }
  }
  // UR枠は mgc_ur01 が出る（SRフォールバック廃止）
  assert.ok(seen.has('mgc_ur01'), 'UR slot must yield mgc_ur01');
  assert.equal(MAGIC_REWARD_POOL.length, 34);
  assert.ok(MAGIC_REWARD_POOL.every(c => c.faction === 'magic'));
  // おもちゃ側は従来どおり無属性＋おもちゃ
  const toySeen = new Set();
  for (let seed = 0; seed < 500; seed++)
    for (const id of drawRewards('normal', new PythonRandom(seed), { country: 'toy' }))
      toySeen.add(CARD_META[id].faction);
  assert.ok(toySeen.has('neutral') && toySeen.has('toy'));
  assert.ok(!toySeen.has('magic'));
});

test('phase27: 中ボス固定mgc_sr01・最終ボス固定mgc_ur01・クリア通し報酬は魔法のみ', () => {
  const p = toyClearedProfile();
  const run = createRun(p, { seed: 2701, country: 'magic', leaderId: 'traveler' });
  const before = new Set(p.unlockedCards);
  let midbossFixed = null; let finalFixed = null; let coins = 0;
  let guard = 0;
  while (run.status === 'active' && guard++ < 20) {
    const nodes = availableNodes(run);
    const node = nodes.find(n => n.type === 'rest') ||
      nodes.find(n => n.type === 'chest') ||
      nodes.find(n => n.type === 'event') ||
      nodes.find(n => n.type === 'battle') || nodes[0];
    if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type)) {
      const ret = completeBattle(p, run, node.id, { winner: 'player', endHp: run.hp });
      coins += ret.coins;
      for (const r of ret.rewards)
        assert.equal(CARD_META[r.cardId].faction, 'magic', r.cardId);
      if (node.type === 'midboss') midbossFixed = ret.fixedRewards;
      if (node.type === 'finalboss') finalFixed = ret.fixedRewards;
    } else if (node.type === 'chest') {
      const ret = openChest(p, run, node.id);
      for (const r of ret.rewards)
        assert.equal(CARD_META[r.cardId].faction, 'magic', r.cardId);
    } else if (node.type === 'rest') restChoice(p, run, node.id, 'heal');
    else {
      try { applyEventChoice(p, run, node.id, 'leave'); }
      catch { applyEventChoice(p, run, node.id, 'watch'); }
    }
  }
  assert.equal(run.status, 'cleared');
  assert.ok(midbossFixed?.some(f => f.cardId === 'mgc_sr01' && f.repeatable));
  assert.ok(finalFixed?.some(f => f.cardId === 'mgc_ur01'));
  assert.ok(!finalFixed?.some(f => f.provisional));
  assert.ok(p.unlockedCards.includes('mgc_sr01'));
  assert.ok(p.unlockedCards.includes('mgc_ur01'));
  for (const id of p.unlockedCards)
    if (!before.has(id)) assert.equal(CARD_META[id].faction, 'magic', id);
  assert.ok(coins > 0);
  const restored = deserializeProfile(serializeProfile(p));
  assert.ok(restored.unlockedCards.includes('mgc_sr01'));
});

test('phase27: 回想の旅は同数・魔法カードのみ、オート除外リスト明示', () => {
  const p = toyClearedProfile();
  p.countryProgress.magic.normal.clears = 1;
  p.countryProgress.magic.normal.firstClear = true;
  ensureProfileFields(p);
  p.skip.tickets = 1000;
  const beforeCoins = p.coins;
  let cards = 0;
  for (let i = 0; i < 20; i++) {
    const ret = executeSkip(p, { countryId: 'magic', difficulty: 'normal',
      leaderId: 'traveler', runCount: 10 });
    assert.equal(ret.coins, SKIP_CONFIG.baseReward.coins * 10);
    assert.equal(ret.baseFragments, SKIP_CONFIG.baseReward.fragments * 10);
    assert.equal(ret.memory, SKIP_CONFIG.baseReward.memory * 10);
    for (const r of ret.cardResults || ret.cards || []) {
      cards++;
      assert.equal(CARD_META[r.cardId].faction, 'magic', r.cardId);
    }
  }
  assert.ok(p.coins > beforeCoins);
  for (const id of ['mgc_sr01', 'mgc_ur01', ...LIMITED]) {
    assert.ok(AUTO_CONFIG.excludedCardIds.includes(id), `auto excluded ${id}`);
    assert.ok(SKIP_CONFIG.excludedCardIds.includes(id), `skip excluded ${id}`);
  }
});

test('phase27: UI表示ラベル', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
});
