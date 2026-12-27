// Phase 55 リーダー「血の女王ロザリア」確定能力＋吸血新仕様
// 使用時の名前は血の女王ロザリア、敵ボス名はロゼリア・ヴァルクレアのまま。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Battle } from '../src/engine/engine.js';
import { ROSELIA_LEADER, ROSELIA_ACTIVES } from '../src/data/cards.js';
import { resolveLeader, leaderGrowthTable } from '../src/data/growth.js';
import { PLAYER_LEADERS } from '../src/data/run-masters.js';
import { ENEMY_MAP } from '../src/data/enemies.js';
import { createProfile } from '../src/run/run.js';
import { buildCustomBattleState, unlockRoseliaForDev,
  createDevProfile } from '../src/dev/dev-core.js';
import { scoreAction, buildSimState, simLegalActions, simApply,
  chooseAction } from '../src/ai/rule-agent.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/ui/app.js', 'utf8');
const DECK = Array(25).fill('moon_n01');

function battle({ hand = [], board = [], enemyBoard = [], moon = {},
  leaderLevel = 1 } = {}) {
  const profile = createProfile();
  if (!profile.unlockedLeaders.includes('roselia'))
    profile.unlockedLeaders.push('roselia');
  const state = buildCustomBattleState(profile, 'roselia-final-boss', {
    leaderId: 'roselia', leaderLevel,
    player: { hand, deck: DECK.slice(0, 20), board, graveyard: [],
      destroyed: 0 },
    enemy: { hand: [], deck: DECK.slice(0, 20), board: enemyBoard,
      graveyard: [], destroyed: 0 },
    moon, seed: 7,
  });
  const b = Battle.deserialize(state);
  b.current = 0; b.mana = [8, 8]; b.maxMana = [8, 8];
  b.ownTurns = [8, 8]; b.playerTurns = 16;
  b.skillUsed = [false, false];
  b.turnStats = [{ summons: 0, spells: 0 }, { summons: 0, spells: 0 }];
  return b;
}
const skill = (b, skillId, targetUid) => b.legalActions(0).find(a =>
  a.type === 'leaderSkill' && a.skillId === skillId &&
  (targetUid === undefined || a.target?.uid === targetUid));
const play = (b, cardId) => {
  const handIndex = b.hand[0].indexOf(cardId);
  assert.notEqual(handIndex, -1, `${cardId} in hand`);
  const acts = b.legalActions(0)
    .filter(a => a.type === 'play' && a.handIndex === handIndex);
  assert.ok(acts.length, `${cardId} playable`);
  b.apply(acts[0]);
};

test('phase55: 名前・HP30・成長・ボス名維持', () => {
  assert.equal(ROSELIA_LEADER.name, '血の女王ロザリア');
  assert.equal(ROSELIA_LEADER.maxHp, 30);
  assert.equal(PLAYER_LEADERS.roselia.name, '血の女王ロザリア');
  assert.equal(PLAYER_LEADERS.roselia.maxHp, 30);
  assert.equal(ENEMY_MAP['roselia-final-boss'].name,
    'ロゼリア・ヴァルクレア');
  const lv1 = resolveLeader('roselia', 1);
  assert.equal(lv1.name, '血の女王ロザリア');
  assert.equal(lv1.maxHp, 30);
  assert.deepEqual(lv1.bloodCrystal,
    { initial: 1, max: 5, gainPerTurnCap: 3 });
  assert.equal(lv1.passive.name, '二つの血統');
  assert.deepEqual(lv1.actives.map(a => a.skillId),
    ['blood-price', 'day-night-boundary', 'crimson-blessing',
     'blood-crystal-release']);
  assert.deepEqual(ROSELIA_ACTIVES.map(a => a.bloodCrystalCost),
    [1, 1, 2, 'all']);
  const lv30 = resolveLeader('roselia', 30);
  assert.equal(lv30.maxHp, 36); // Lv5/15/25で+2ずつ
  assert.deepEqual(lv30.bloodCrystal,
    { initial: 1, max: 5, gainPerTurnCap: 3 });
  assert.equal(leaderGrowthTable('roselia').length, 30);
  // 通常版の加入条件は維持（新規プロフィールでは未解放）
  assert.ok(!createProfile().unlockedLeaders.includes('roselia'));
});

test('phase55: 二つの血統（昼+0/+1・夜+1/+0・再発動なし）', () => {
  const day = battle({ hand: ['moon_n02', 'moon_n02'],
    moon: { phase: 'day', bloodCrystal: [1, 1] } });
  play(day, 'moon_n02'); // 2/2 → 昼で2/3
  assert.equal(day.board[0][0].atk, 2);
  assert.equal(day.board[0][0].hp, 3);
  assert.equal(day.board[0][0].maxHp, 3);
  // 途中で夜へ切り替えても2体目には再発動しない
  day.apply(skill(day, 'day-night-boundary'));
  assert.equal(day.moon.phase, 'night');
  play(day, 'moon_n02');
  assert.equal(day.board[0][1].atk, 2);
  assert.equal(day.board[0][1].hp, 2);

  const night = battle({ hand: ['moon_n02'],
    moon: { phase: 'night', bloodCrystal: [1, 1] } });
  play(night, 'moon_n02'); // 夜で3/2
  assert.equal(night.board[0][0].atk, 3);
  assert.equal(night.board[0][0].hp, 2);
});

test('phase55: 4スキルとA案制限（毎ターン1つ）', () => {
  const b = battle({ hand: ['moon_n01'], board: ['moon_n02'],
    enemyBoard: ['moon_n06'],
    moon: { phase: 'day', bloodCrystal: [3, 1] } });
  const ids = [...new Set(b.legalActions(0)
    .filter(a => a.type === 'leaderSkill').map(a => a.skillId))];
  assert.deepEqual(ids.sort(),
    ['blood-crystal-release', 'blood-price', 'crimson-blessing',
     'day-night-boundary']);
  // ③紅月の祝福: +1/+1・吸血付与、血晶3→1
  const ally = b.board[0][0];
  b.apply(skill(b, 'crimson-blessing', ally.uid));
  assert.equal(ally.atk, 3); assert.equal(ally.hp, 3);
  assert.ok(b.effectiveKeywords(0, ally).includes('lifesteal'));
  assert.equal(b.moon.bloodCrystal[0], 1);
  // A案: 同ターン2つ目は合法手にない
  assert.equal(b.legalActions(0)
    .filter(a => a.type === 'leaderSkill').length, 0);

  // ①血の代償: 血晶1消費→自傷1で血晶+1（差引0）・1ドロー
  const b2 = battle({ hand: [], moon: { phase: 'day',
    bloodCrystal: [1, 1] } });
  const handBefore = b2.hand[0].length, hpBefore = b2.hp[0];
  b2.apply(skill(b2, 'blood-price'));
  assert.equal(b2.hp[0], hpBefore - 1);
  assert.equal(b2.hand[0].length, handBefore + 1);
  assert.equal(b2.moon.bloodCrystal[0], 1);
  assert.equal(b2.moon.selfHarmCount[0], 1);

  // ②昼夜の境界
  const b3 = battle({ moon: { phase: 'day', bloodCrystal: [2, 1] } });
  b3.apply(skill(b3, 'day-night-boundary'));
  assert.equal(b3.moon.phase, 'night');
  assert.equal(b3.moon.bloodCrystal[0], 1);

  // ④血晶の解放: 全消費して同数ダメージ
  const b4 = battle({ enemyBoard: ['moon_n06'],
    moon: { phase: 'night', bloodCrystal: [4, 1] } });
  const foe = b4.board[1][0]; // 2/4
  b4.apply(skill(b4, 'blood-crystal-release', foe.uid));
  assert.equal(b4.moon.bloodCrystal[0], 0);
  assert.equal(b4.board[1].length, 0, '4ダメージで破壊');
});

test('phase55: 血晶不足・対象不在は合法手に含めない', () => {
  const poor = battle({ board: ['moon_n02'], enemyBoard: ['moon_n02'],
    moon: { phase: 'day', bloodCrystal: [1, 1] } });
  assert.ok(skill(poor, 'blood-price'));
  assert.ok(!skill(poor, 'crimson-blessing'), '血晶1では祝福不可');
  assert.ok(skill(poor, 'blood-crystal-release'));
  const empty = battle({ moon: { phase: 'day', bloodCrystal: [0, 1] } });
  assert.equal(empty.legalActions(0)
    .filter(a => a.type === 'leaderSkill').length, 0);
  const noTarget = battle({ moon: { phase: 'day',
    bloodCrystal: [5, 1] } });
  assert.ok(!skill(noTarget, 'crimson-blessing'));
  assert.ok(!skill(noTarget, 'blood-crystal-release'));
});

test('phase55: 吸血新仕様（召喚ターン敵フォロワー可・リーダー不可）', () => {
  // 夜の紅月のコウモリ（吸血）: 召喚ターンに敵フォロワー攻撃可
  const b = battle({ hand: ['moon_n03'], enemyBoard: ['moon_n06'],
    moon: { phase: 'night', bloodCrystal: [1, 1] } });
  b.hp[0] = 20;
  play(b, 'moon_n03'); // 1/1、二つの血統で夜+1/+0 → 2/1
  const bat = b.board[0][0];
  assert.equal(bat.atk, 2);
  const attacks = b.legalActions(0).filter(a => a.type === 'attack');
  assert.ok(attacks.some(a => a.target.kind === 'unit'));
  assert.ok(!attacks.some(a => a.target.kind === 'leader'),
    '吸血のみでは敵リーダー攻撃不可');
  b.apply(attacks.find(a => a.target.kind === 'unit'));
  assert.equal(b.hp[0], 22, '与えた2ダメージ分回復');
  assert.equal(b.moon.bloodCrystal[0], 2, '吸血で血晶+1');

  // 疾走＋吸血はリーダーも可（紅月の吸血姫・夜）
  const b2 = battle({ board: ['moon_ur01'],
    moon: { phase: 'night', bloodCrystal: [1, 1] } });
  const princess = b2.board[0][0];
  princess.summonedTurn = b2.playerTurns; // 召喚ターン扱い
  assert.ok(b2.canAttack(princess, 0));
  assert.ok(b2.canAttackLeader(princess, 0));
  assert.ok(b2.legalActions(0).some(a => a.type === 'attack' &&
    a.target.kind === 'leader'));

  // 通常フォロワーは召喚ターン攻撃不可のまま
  const b3 = battle({ hand: ['moon_n02'], enemyBoard: ['moon_n06'],
    moon: { phase: 'day', bloodCrystal: [1, 1] } });
  play(b3, 'moon_n02');
  assert.equal(b3.legalActions(0)
    .filter(a => a.type === 'attack').length, 0);

  // 紅月の祝福で付与した吸血でも即時攻撃できる（使用イメージ3/3→4/4）
  const b4 = battle({ hand: ['moon_n04'], enemyBoard: ['moon_n06'],
    moon: { phase: 'day', bloodCrystal: [3, 1] } });
  play(b4, 'moon_n04'); // 3/3、二つの血統で昼+0/+1 → 3/4、自傷2
  const thrall = b4.board[0][0];
  b4.apply(skill(b4, 'crimson-blessing', thrall.uid)); // 4/5・吸血
  assert.equal(thrall.atk, 4);
  const atk4 = b4.legalActions(0).filter(a => a.type === 'attack');
  assert.ok(atk4.some(a => a.target.kind === 'unit'));
  assert.ok(!atk4.some(a => a.target.kind === 'leader'));
});

test('phase55: セーブ往復・旧セーブ移行', () => {
  const b = battle({ hand: ['moon_n02'],
    moon: { phase: 'day', bloodCrystal: [2, 1] } });
  play(b, 'moon_n02');
  const restored = Battle.deserialize(
    JSON.parse(JSON.stringify(b.serialize())));
  assert.equal(restored.leaders[0].name, '血の女王ロザリア');
  assert.equal(restored.moon.twoBloodlinesUsedTurn[0], b.playerTurns);
  assert.equal(restored.board[0][0].hp, 3);

  // 旧セーブ（暫定スキル・旧名）から確定能力へ移行する
  const legacy = JSON.parse(JSON.stringify(b.serialize()));
  for (const leaders of [legacy.config.leaders, legacy.leaders]) {
    leaders[0].name = 'ロゼリア・ヴァルクレア';
    delete leaders[0].actives;
    leaders[0].passive = { name: '血晶の契約', effect: 'bloodCrystal' };
    leaders[0].active = { name: '月影の支配者',
      effect: 'toggleDayNightDraw', cost: 0, bloodCrystalCost: 3 };
  }
  delete legacy.moon.twoBloodlinesUsedTurn;
  const migrated = Battle.deserialize(legacy);
  assert.equal(migrated.leaders[0].name, '血の女王ロザリア');
  assert.equal(migrated.leaders[0].actives.length, 4);
  assert.equal(migrated.leaders[0].passive.effect,
    'roseliaTwoBloodlines');
  assert.deepEqual(migrated.moon.twoBloodlinesUsedTurn, [-1, -1]);
  assert.ok(migrated.legalActions(0)
    .some(a => a.type === 'leaderSkill' && a.skillId === 'blood-price'));
});

test('phase55: AIが4スキル・吸血合法手を扱える', () => {
  const b = battle({ hand: ['moon_n03'], board: ['moon_n02'],
    enemyBoard: ['moon_n06'],
    moon: { phase: 'night', bloodCrystal: [3, 1] } });
  const obs = b.observation(0);
  assert.equal(obs.leaderActives.length, 4);
  for (const a of b.legalActions(0).filter(x => x.type === 'leaderSkill'))
    assert.ok(Number.isFinite(scoreAction(obs, a, 'balanced')),
      a.skillId);
  const st = buildSimState(obs);
  const simSkills = simLegalActions(st)
    .filter(a => a.type === 'leaderSkill');
  assert.ok(simSkills.length >= 4);
  for (const a of simSkills) {
    const copy = structuredClone(st);
    simApply(copy, a);
    assert.equal(copy.skillUsed, true);
  }
  // simでも吸血召喚ターンはリーダー攻撃不可
  play(b, 'moon_n03');
  const obs2 = b.observation(0);
  const batObs = obs2.self.board.find(u => u.cardId === 'moon_n03');
  assert.equal(batObs.canAttack, true);
  assert.equal(batObs.canAttackLeader, false);
  const st2 = buildSimState(obs2);
  const simAttacks = simLegalActions(st2)
    .filter(a => a.type === 'attack' && a.uid === batObs.uid);
  assert.ok(simAttacks.some(a => a.target.kind === 'unit'));
  assert.ok(!simAttacks.some(a => a.target.kind === 'leader'));
  const chosen = chooseAction(b.observation(0), b.legalActions(0),
    'balanced');
  assert.ok(chosen);
});

test('phase55: 検証版で解放状態によらず使える・UI表示', () => {
  const dev = createDevProfile('new');
  // Phase 56: 検証版は初期状態から解放済み（解放ボタン不要）
  assert.ok(dev.unlockedLeaders.includes('roselia'));
  unlockRoseliaForDev(dev);
  assert.ok(dev.unlockedLeaders.includes('roselia'));
  assert.ok(dev.unlockedCards.includes('moon_ur01'));
  // 通常プロフィールには影響しない
  assert.ok(!createProfile().unlockedLeaders.includes('roselia'));
  // UI: スキル展開パネル・名前・吸血用語説明
  assert.ok(app.includes('roselia-skill-menu'));
  assert.ok(app.includes('血晶ゲージ'));
  assert.ok(app.includes('使用するスキルを選択してください'));
  assert.ok(app.includes('場に出したターンから敵フォロワーに攻撃できる'));
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
});
