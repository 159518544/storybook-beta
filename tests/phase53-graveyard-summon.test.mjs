// Phase 53 墓地召喚時の召喚時（登場時）効果の確認・固定
// 白夜と紅月の守護姫（moon_gur01）昼の墓地召喚は生成コピー召喚であり、
// 仕様どおり登場時効果は発動しない。再召喚（おもちゃの修理・
// 人形の少女スキル・ボス再召喚）では登場時効果が発動する現行仕様を
// 対照として固定し、経路ごとの扱いを取り違えないようにする。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Battle } from '../src/engine/engine.js';
import { createProfile } from '../src/run/run.js';
import { buildCustomBattleState } from '../src/dev/dev-core.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/ui/app.js', 'utf8');
const DECK = Array(25).fill('moon_n01');
function battle({ hand = [], board = [], enemyBoard = [], graveyard = [],
  moon = {}, leaderId = 'roselia',
  enemyId = 'roselia-final-boss' } = {}) {
  const profile = createProfile();
  for (const id of ['roselia', 'doll-girl'])
    if (!profile.unlockedLeaders.includes(id))
      profile.unlockedLeaders.push(id);
  const state = buildCustomBattleState(profile, enemyId, {
    leaderId,
    player: { hand, deck: DECK.slice(0, 20), board, graveyard,
      destroyed: 0 },
    enemy: { hand: [], deck: DECK.slice(0, 20), board: enemyBoard,
      graveyard: [], destroyed: 0 },
    moon, seed: 7,
  });
  const b = Battle.deserialize(state);
  b.mana[0] = 8; b.maxMana[0] = 8;
  b.ownTurns[0] = Math.max(b.ownTurns[0], b.maxMana[0]);
  b.playerTurns = b.ownTurns[0] + b.ownTurns[1];
  return b;
}
function play(b, cardId, target = undefined) {
  const handIndex = b.hand[0].indexOf(cardId);
  assert.notEqual(handIndex, -1, `${cardId} in hand`);
  const acts = b.legalActions(0)
    .filter(a => a.type === 'play' && a.handIndex === handIndex);
  assert.ok(acts.length, `${cardId} playable`);
  const act = target === undefined ? acts[0]
    : acts.find(a => JSON.stringify(a.target) ===
        JSON.stringify(target));
  assert.ok(act, `${cardId} target ${JSON.stringify(target)}`);
  b.apply(act);
}

test('phase53: 守護姫・昼の墓地召喚では登場時効果が発動しない', () => {
  // 血に飢えた眷属（登場時：自傷2）だけが墓地にある場合
  const b = battle({ hand: ['moon_gur01'], graveyard: ['moon_n04'] });
  const hpBefore = b.hp[0];
  play(b, 'moon_gur01');
  const summoned = b.board[0].filter(u => u.cardId === 'moon_n04');
  assert.equal(summoned.length, 2, '重複選択で2体召喚される');
  assert.equal(b.hp[0], hpBefore, '自傷は発生しない');
  assert.deepEqual(b.moon.selfHarmCount, [0, 0]);
  assert.deepEqual(b.moon.selfHarmDamage, [0, 0]);
  assert.ok(summoned.every(u => u.generated && !u.deckOrigin));
  assert.ok(summoned.every(u =>
    u.hp === u.maxHp && b.effectiveKeywords(0, u).includes('guard')),
    '+0/+2と防壁は付与される');
  assert.deepEqual(b.graveyard[0], ['moon_n04'], '墓地は消費しない');
  Battle.deserialize(b.serialize());

  // 夜に怯える街の少女（登場時：昼ならリーダー1回復）
  const b2 = battle({ hand: ['moon_gur01'], graveyard: ['moon_n01'] });
  b2.hp[0] -= 5;
  play(b2, 'moon_gur01');
  assert.equal(b2.hp[0], b2.maxHp[0] - 5, '回復は発生しない');

  // 血晶の管理人（登場時：血晶+1）
  const b3 = battle({ hand: ['moon_gur01'], graveyard: ['moon_r04'] });
  const crystalBefore = b3.moon.bloodCrystal[0];
  play(b3, 'moon_gur01');
  assert.equal(b3.board[0].filter(u => u.cardId === 'moon_r04').length, 2);
  assert.equal(b3.moon.bloodCrystal[0], crystalBefore,
    '血晶は増えない');

  // 月影を操る魔女（登場時：昼夜切替）
  const b4 = battle({ hand: ['moon_gur01'], graveyard: ['moon_sr03'] });
  assert.equal(b4.moon.phase, 'day');
  play(b4, 'moon_gur01');
  assert.equal(b4.board[0].filter(u => u.cardId === 'moon_sr03').length, 2);
  assert.equal(b4.moon.phase, 'day', '昼夜切替は発生しない');
  assert.equal(b4.hand[0].length, 0, '切替ドローも発生しない');
});

test('phase53: 対照・手札から召喚した場合は登場時効果が発動する', () => {
  const b = battle({ hand: ['moon_n04'] });
  const hpBefore = b.hp[0];
  play(b, 'moon_n04');
  assert.equal(b.hp[0], hpBefore - 2, '手札召喚では自傷2が発生する');
  assert.deepEqual(b.moon.selfHarmCount, [1, 0]);
});

test('phase53: 対照・再召喚（おもちゃの修理）では登場時効果が発動する', () => {
  // 人形工房の見習い（登場時：小型人形カード1枚を手札に追加、コスト2）
  const b = battle({ hand: ['toy_s02'], graveyard: ['toy_u11'],
    leaderId: 'traveler', enemyId: 'lost-paper-soldier' });
  const graveUid = b.graveyardInstances[0][0].uid;
  play(b, 'toy_s02', { graveyardUid: graveUid });
  assert.ok(b.board[0].some(u => u.cardId === 'toy_u11'));
  assert.ok(b.hand[0].includes('toy_t01'),
    '再召喚では登場時効果（手札追加）が発動する');
  assert.deepEqual(b.graveyard[0], ['toy_s02'],
    '墓地個体は消費され、修理スペル自身が墓地へ入る');
});

test('phase53: 対照・人形の少女スキル再召喚でも登場時効果が発動する', () => {
  const b = battle({ hand: [], board: ['neu_u01'],
    graveyard: ['toy_u04'], leaderId: 'doll-girl',
    enemyId: 'lost-paper-soldier' });
  b.gauge[0] = 5;
  const skill = b.legalActions(0).find(a => a.type === 'leaderSkill');
  assert.ok(skill, '再召喚スキルが合法手にある');
  const atkBefore = b.board[0][0].atk;
  b.apply(skill);
  assert.ok(b.board[0].some(u => u.cardId === 'toy_u04'));
  assert.equal(b.board[0].find(u => u.cardId === 'neu_u01').atk,
    atkBefore + 1, '鼓笛隊の人形の登場時効果（他味方+1）が発動する');
});

test('phase53: 生成・コピー召喚では登場時効果が発動しない', () => {
  // 双星の旅人: 本体の登場時で追加個体1体（追加個体は再発動しない）
  const b = battle({ hand: ['neu_l04'], leaderId: 'traveler',
    enemyId: 'lost-paper-soldier' });
  play(b, 'neu_l04');
  assert.equal(b.board[0].filter(u => u.cardId === 'neu_l04').length, 2,
    '無限増殖せず合計2体');

  // 仮面舞踏会の女主人・昼: ターン終了時に王都の使用人を生成コピー召喚
  const b2 = battle({ hand: ['moon_sr01'] });
  play(b2, 'moon_sr01');
  b2.apply({ type: 'endTurn' });
  assert.equal(b2.board[0].filter(u => u.cardId === 'moon_n05').length, 1);
  assert.match(app, /BUILD_PHASE_LABEL = 'Phase 59'/);
  assert.match(app, /生成・コピー召喚では不発/);
});
