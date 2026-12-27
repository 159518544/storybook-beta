// Phase 58 仮面部隊の使用人への疾走付与確認
// 該当名のカードは存在せず、近いカードは王都の使用人（moon_n05）・
// 仮面舞踏会の女主人（moon_sr01）・仮面の伯爵（moon_r05）。
// ロザリアのスキルで夜にしてから場に出しても疾走は付かず、
// 夜形態の吸血による召喚ターン敵フォロワー攻撃（仕様）が働くことを固定する。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Battle } from '../src/engine/engine.js';
import { CARD_MAP } from '../src/data/cards.js';
import { createProfile } from '../src/run/run.js';
import { buildCustomBattleState } from '../src/dev/dev-core.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/ui/app.js', 'utf8');
const DECK = Array(25).fill('moon_n01');

function battle({ hand = [], board = [], enemyBoard = ['moon_n06'],
  moon = { phase: 'day', bloodCrystal: [3, 1] } } = {}) {
  const profile = createProfile();
  if (!profile.unlockedLeaders.includes('roselia'))
    profile.unlockedLeaders.push('roselia');
  const state = buildCustomBattleState(profile, 'roselia-final-boss', {
    leaderId: 'roselia', leaderLevel: 1,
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
const skill = (b, skillId) => b.legalActions(0).find(a =>
  a.type === 'leaderSkill' && a.skillId === skillId);
const play = (b, cardId) => {
  const handIndex = b.hand[0].indexOf(cardId);
  assert.notEqual(handIndex, -1, `${cardId} in hand`);
  const acts = b.legalActions(0)
    .filter(a => a.type === 'play' && a.handIndex === handIndex);
  assert.ok(acts.length, `${cardId} playable`);
  b.apply(acts[0]);
};

test('phase58: 該当名なし・近いカードの本来仕様', () => {
  const names = Object.values(CARD_MAP).map(c => c.name);
  assert.ok(!names.includes('仮面部隊の使用人'));
  // 王都の使用人・仮面舞踏会の女主人: 夜は吸血（疾走なし）
  assert.deepEqual(CARD_MAP.moon_n05.dualForm.night.keywords,
    ['lifesteal']);
  assert.deepEqual(CARD_MAP.moon_sr01.dualForm.night.keywords,
    ['lifesteal']);
  // 仮面の伯爵: 夜もキーワードなし
  assert.deepEqual(CARD_MAP.moon_r05.dualForm.night.keywords, []);
  // 夜に疾走を持つのは紅月の狩人（条件キーワード・仕様どおり）
  assert.deepEqual(CARD_MAP.moon_r03.conditionalKeywords,
    [{ keyword: 'rush', phase: 'night' }]);
});

test('phase58: スキルで夜→召喚でも疾走は付かない（吸血のみ）', () => {
  for (const cardId of ['moon_n05', 'moon_sr01']) {
    const b = battle({ hand: [cardId] });
    const turnsBefore = b.playerTurns;
    b.apply(skill(b, 'day-night-boundary'));
    assert.equal(b.moon.phase, 'night');
    // スキル使用でターン経過・召喚判定は進まない
    assert.equal(b.playerTurns, turnsBefore);
    assert.equal(b.current, 0);
    assert.deepEqual(b.moon.twoBloodlinesUsedTurn, [-1, -1]);
    assert.deepEqual(b.moon.moonRuleUsedTurn, [-1, -1],
      'ボス用「月下の支配」はリーダー使用時に発動しない');
    assert.equal(b.moon.roundsUntilSwitch, 2,
      '任意切替で自然切替カウンタは2に戻る');
    play(b, cardId);
    const u = b.board[0].at(-1);
    assert.equal(u.cardId, cardId);
    assert.deepEqual(b.effectiveKeywords(0, u), ['lifesteal'],
      `${cardId} は吸血のみで疾走なし`);
    assert.deepEqual(u.grantedKeywords, [], '付与キーワードなし');
    // 二つの血統は夜+1/+0のみ
    assert.equal(u.atk, CARD_MAP[cardId].dualForm.night.atk + 1);
    assert.equal(u.hp, CARD_MAP[cardId].dualForm.night.hp);
    assert.equal(b.moon.twoBloodlinesUsedTurn[0], b.playerTurns);
    assert.deepEqual(b.moon.moonRuleUsedTurn, [-1, -1]);
    // 吸血新仕様: 召喚ターンに敵フォロワー可・敵リーダー不可
    assert.equal(u.summonedTurn, b.playerTurns);
    assert.ok(b.canAttack(u, 0));
    assert.ok(!b.canAttackLeader(u, 0));
    const attacks = b.legalActions(0).filter(a => a.type === 'attack');
    assert.ok(attacks.some(a => a.target.kind === 'unit'));
    assert.ok(!attacks.some(a => a.target.kind === 'leader'));
    // ログ用イベントにも疾走付与（moonRule）は含まれない
    assert.ok(!b.publicEvents.some(e =>
      e.type === 'leader_passive_trigger' && e.passive === 'moonRule'));
    assert.ok(b.publicEvents.some(e =>
      e.type === 'leader_passive_trigger' &&
      e.passive === 'twoBloodlines' && e.amountAtk === 1));
  }
});

test('phase58: 仮面の伯爵は夜でも召喚ターン攻撃不可', () => {
  const b = battle({ hand: ['moon_r05'] });
  b.apply(skill(b, 'day-night-boundary'));
  play(b, 'moon_r05');
  const u = b.board[0].at(-1);
  assert.deepEqual(b.effectiveKeywords(0, u), []);
  assert.ok(!b.canAttack(u, 0));
  assert.equal(b.legalActions(0)
    .filter(a => a.type === 'attack').length, 0);
});

test('phase58: 昼に召喚→スキルで夜にしても疾走は付かない', () => {
  const b = battle({ hand: ['moon_n05'] });
  play(b, 'moon_n05'); // 昼 2/3、二つの血統で+0/+1
  const u = b.board[0][0];
  assert.deepEqual(b.effectiveKeywords(0, u), []);
  assert.ok(!b.canAttack(u, 0), '昼は召喚酔い');
  b.apply(skill(b, 'day-night-boundary'));
  assert.equal(b.moon.phase, 'night');
  assert.deepEqual(b.effectiveKeywords(0, u), ['lifesteal']);
  assert.deepEqual(u.grantedKeywords, []);
  // 夜形態の吸血により敵フォロワーへは攻撃できる（仕様）
  assert.ok(b.canAttack(u, 0));
  assert.ok(!b.canAttackLeader(u, 0));
});

test('phase58: 2体目・次ターンでも月下の支配は混入しない', () => {
  const b = battle({ hand: ['moon_n05', 'moon_n05'] });
  b.apply(skill(b, 'day-night-boundary'));
  play(b, 'moon_n05');
  play(b, 'moon_n05');
  assert.equal(b.board[0].length, 2);
  for (const u of b.board[0]) {
    assert.deepEqual(b.effectiveKeywords(0, u), ['lifesteal']);
    assert.deepEqual(u.grantedKeywords, []);
  }
  // 2体目には二つの血統も再発動しない（夜+1/+0は1体目のみ）
  assert.equal(b.board[0][0].atk, 4);
  assert.equal(b.board[0][1].atk, 3);
  // セーブ往復でも疾走は生えない
  const restored = Battle.deserialize(
    JSON.parse(JSON.stringify(b.serialize())));
  for (const u of restored.board[0])
    assert.deepEqual(restored.effectiveKeywords(0, u), ['lifesteal']);
});

test('phase58: 表示改善（詳細注記・二つの血統ログ・Phase表示）', () => {
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(app.includes('detail-lifesteal-note'));
  assert.ok(app.includes('疾走ではありません'));
  assert.ok(app.includes("ev.passive === 'twoBloodlines'"));
  assert.ok(app.includes('パッシブ「二つの血統」'));
});
