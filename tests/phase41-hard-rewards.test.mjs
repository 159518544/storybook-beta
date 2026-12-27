// Phase 41 Hard報酬2倍・ボスHP40/覚醒20・終演へのカウントダウン基礎コスト6
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Battle } from '../src/engine/engine.js';
import { CARD_MAP } from '../src/data/cards.js';
import { TOY_HARD_BOSS, TOY_HARD_BOSS_PUBLIC_INFO } from '../src/data/enemies.js';
import {
  resolveCard, BATTLE_RESOURCE_REWARDS, CLEAR_BONUS,
  FIRST_CLEAR_EXP_BONUS, HARD_REWARD_MULTIPLIER,
} from '../src/data/growth.js';
import { REWARD_TABLE } from '../src/data/run-masters.js';
import {
  createProfile, createRun, nodePublicInfo, buildBattleConfig,
  completeBattle, ensureDifficultyProgress,
  serializeProfile, deserializeProfile,
} from '../src/run/run.js';

const root = new URL('..', import.meta.url).pathname;

function normalClearedProfile() {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true;
  p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl'))
    p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play'))
    p.unlockedLaws.push('endless-play');
  ensureDifficultyProgress(p);
  return p;
}
function hardClear(seed, { first = true } = {}) {
  const profile = normalClearedProfile();
  if (!first) {
    profile.countryProgress.toy.hard.clears = 1;
    profile.countryProgress.toy.hard.firstClear = true;
    profile.skip.firstGrantClaimed.toy.hard = true;
    ensureDifficultyProgress(profile);
  }
  const run = createRun(profile, { seed, difficulty: 'hard' });
  const before = {
    coins: profile.coins, materials: profile.materials,
    memory: profile.memoryFragments,
  };
  const ret = completeBattle(profile, run, 'finalboss',
    { winner: 'player', endHp: 20 });
  return { profile, run, ret, before };
}

test('phase41: Hardボス通常HP40・覚醒HP20・覚醒条件HP16以下を維持', () => {
  assert.equal(TOY_HARD_BOSS.maxHp, 40);
  assert.equal(TOY_HARD_BOSS.awakenedMaxHp, 20);
  assert.equal(TOY_HARD_BOSS.awakeningThresholdHp, 16);
  const profile = normalClearedProfile();
  const run = createRun(profile, { seed: 41, difficulty: 'hard' });
  const info = nodePublicInfo(run, 'finalboss');
  assert.equal(info.enemy.maxHp, 40);
  assert.equal(info.enemy.awakenedMaxHp, 20);
  const text = TOY_HARD_BOSS_PUBLIC_INFO.abilities.join('\n');
  assert.match(text, /最大HP40/);
  assert.match(text, /HP16以下.*HP20/);
  assert.doesNotMatch(text, /仮値|HP40となり/);
  const battle = new Battle(buildBattleConfig(profile, run, 'finalboss'));
  battle.mulligan([]);
  assert.equal(battle.maxHp[1], 40);
  assert.equal(battle.hp[1], 40);
  battle.hp[1] = 17;
  battle._maybeReserveBossAwakening();
  assert.equal(battle.bossState.awakeningReserved, false);
  battle.hp[1] = 16;
  battle._maybeReserveBossAwakening();
  assert.equal(battle.bossState.awakeningReserved, true);
  battle.apply({ type: 'endTurn' });
  assert.equal(battle.bossState.awakeningUsed, true);
  assert.equal(battle.maxHp[1], 20);
  assert.equal(battle.hp[1], 20);
  const restored = Battle.deserialize(battle.serialize());
  assert.equal(restored.maxHp[1], 20);
  assert.equal(restored.hp[1], 20);
});

test('phase41: Phase 40戦闘途中セーブ（HP32/覚醒40）は保存configのまま復元できる', () => {
  const profile = normalClearedProfile();
  const run = createRun(profile, { seed: 411, difficulty: 'hard' });
  const battle = new Battle(buildBattleConfig(profile, run, 'finalboss'));
  battle.mulligan([]);
  const legacy = battle.serialize();
  legacy.config.leaders[1].maxHp = 32;
  legacy.config.boss.awakenedMaxHp = 40;
  if (legacy.boss) legacy.boss.awakenedMaxHp = 40;
  legacy.maxHp[1] = 32;
  legacy.hp[1] = 32;
  const restored = Battle.deserialize(legacy);
  assert.equal(restored.maxHp[1], 32);
  assert.equal(restored.hp[1], 32);
  assert.equal(restored.boss.awakenedMaxHp, 40);
});

test('phase41: 終演へのカウントダウン基礎コスト6（Lv10で5）、ID不変', () => {
  assert.equal(CARD_MAP.toy_s11.cost, 6);
  assert.equal(resolveCard('toy_s11', 1).cost, 6);
  assert.equal(resolveCard('toy_s11', 5).cost, 6);
  assert.equal(resolveCard('toy_s11', 10).cost, 5);
  // Hardデッキ内のLv10個体も解決コスト5になる
  const profile = normalClearedProfile();
  const run = createRun(profile, { seed: 412, difficulty: 'hard' });
  const config = buildBattleConfig(profile, run, 'finalboss');
  const idx = config.decks[1].indexOf('toy_s11');
  assert.equal(config.deckLevels[1][idx], 10);
  assert.equal(resolveCard('toy_s11', config.deckLevels[1][idx]).cost, 5);
});

test('phase41: Hard初回クリア報酬はNormal最終ボス報酬の2倍', () => {
  const m = HARD_REWARD_MULTIPLIER;
  assert.equal(m, 2);
  const { profile, ret, before } = hardClear(413);
  assert.equal(ret.rewards.length, REWARD_TABLE.finalboss.count * m); // 6枚
  assert.equal(ret.coins, REWARD_TABLE.finalboss.coins * m); // 40
  assert.equal(profile.coins - before.coins, ret.coins);
  assert.equal(ret.baseFragments,
    BATTLE_RESOURCE_REWARDS.finalboss.fragments * m); // 60
  // 条件達成報酬（倍率対象外の別系統）を除くと基礎分は10
  const condMemory = ret.conditionRewards
    .reduce((sum, r) => sum + (r.memory || 0), 0);
  assert.equal(ret.memoryFragments - condMemory,
    (BATTLE_RESOURCE_REWARDS.finalboss.memory + CLEAR_BONUS.memory) * m); // 10
  assert.equal(profile.memoryFragments - before.memory, ret.memoryFragments);
  assert.equal(ret.exp.requested,
    (BATTLE_RESOURCE_REWARDS.finalboss.exp + CLEAR_BONUS.exp +
      FIRST_CLEAR_EXP_BONUS) * m); // 460
  // クリアボーナス欠片も2倍（重複変換分を除いた基礎分で確認）
  const converted = ret.rewards.reduce((s, r) => s + r.materials, 0);
  const condFragments = ret.conditionRewards
    .reduce((sum, r) => sum + (r.fragments || 0) + (r.materials || 0), 0);
  assert.equal(profile.materials - before.materials,
    ret.baseFragments + CLEAR_BONUS.fragments * m + converted + condFragments);
  // リーダー/法則の再付与なし。衣装はPhase 44でHard報酬として解放
  assert.equal(ret.fixedRewards.some(f =>
    ['leader', 'law', 'flag'].includes(f.type)), false);
  assert.ok(ret.fixedRewards.some(f =>
    f.type === 'outfit' && f.outfitId === 'doll-girl-hard'));
  // 回想切符は既存別系統（倍率対象外）
  assert.equal(ret.skipTickets.amount, 30);
  const restored = deserializeProfile(serializeProfile(profile));
  assert.equal(restored.countryProgress.toy.hard.clears, 1);
});

test('phase41: Hard再クリア報酬も2倍（初回EXPボーナスなし）', () => {
  const { ret } = hardClear(414, { first: false });
  assert.equal(ret.rewards.length, 6);
  assert.equal(ret.coins, 40);
  assert.equal(ret.baseFragments, 60);
  const condMemory = ret.conditionRewards
    .reduce((sum, r) => sum + (r.memory || 0), 0);
  assert.equal(ret.memoryFragments - condMemory, 10);
  assert.equal(ret.exp.requested,
    (BATTLE_RESOURCE_REWARDS.finalboss.exp + CLEAR_BONUS.exp) * 2); // 260
  assert.equal(ret.skipTickets.amount, 10);
});

test('phase41: UI表示（Phase 41・HP40/20・報酬2倍の説明）', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(app.includes('最大HP40。3・6・9・12ターン'));
  assert.ok(app.includes('次のターンにHP20となり'));
  assert.ok(!app.includes('最大HP32（仮値）'));
  const growth = readFileSync(root + 'src/data/growth.js', 'utf8');
  assert.ok(growth.includes('報酬はNormal最終ボス報酬の2倍'));
  assert.ok(growth.includes('HARD_REWARD_MULTIPLIER = 2'));
});
