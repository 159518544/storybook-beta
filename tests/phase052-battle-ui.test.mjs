// Phase 05.2 戦闘画面UI領域分離＋リーダースキル取り違え回帰テスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBattle } from '../src/engine/engine.js';
import { LEADERS, DOLL_GIRL_LEADER, ENEMY_LEADERS, PLAYER_DECK, ENEMY_DECK }
  from '../src/data/cards.js';
import { resolveLeader } from '../src/data/growth.js';
import { PLAYER_LEADERS } from '../src/data/run-masters.js';
import { buildBattleConfig, createProfile, createRun, availableNodes } from '../src/run/run.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/ui/app.js', 'utf8');
const css = readFileSync(root + 'src/ui/style.css', 'utf8');

test('旅人スキルは全定義元で2マナ1ドロー（ボスの技能と混線しない）', () => {
  const sources = [
    LEADERS.find(l => l.leaderId === 'traveler'),
    PLAYER_LEADERS.traveler,
    resolveLeader('traveler', 1),
  ];
  for (const def of sources) {
    assert.equal(def.name, '絵本の旅人');
    assert.equal(def.maxHp, 30);
    assert.equal(def.active.name, 'ページをめくる');
    assert.equal(def.active.effect, 'draw');
    assert.equal(def.active.cost, 2);
    assert.equal(def.active.value, 1);
    assert.match(def.active.text, /2マナ：1枚引く/);
    assert.equal(def.passive.effect, 'healLeader');
    assert.equal(def.passive.value, 2);
  }
});

test('人形の少女スキルは全定義元で修理ゲージ再召喚', () => {
  const sources = [DOLL_GIRL_LEADER, PLAYER_LEADERS['doll-girl'],
    resolveLeader('doll-girl', 1)];
  for (const def of sources) {
    assert.equal(def.active.name, 'もう一度、一緒に');
    assert.ok(['resurrect', 'resummon'].includes(def.active.effect));
    assert.equal(def.active.cost, 0);
    assert.equal(def.active.gaugeCost, 5);
    assert.equal(def.active.maxCost, 3);
    assert.match(def.active.text, /修理ゲージ5消費/);
  }
});

test('敵7種は技能を持たず、味方技能が敵側へ漏れない', () => {
  assert.equal(ENEMY_LEADERS.length, 7);
  for (const enemy of ENEMY_LEADERS) {
    assert.equal(enemy.active, null, enemy.leaderId);
    assert.equal(enemy.passive, null, enemy.leaderId);
  }
  const boss = ENEMY_LEADERS.find(l => l.leaderId === 'forgotten-doll-girl');
  assert.equal(boss.maxHp, 32);
});

test('エンジン: 旅人技能はマナ2消費で1ドロー、1ターン1回', () => {
  const b = createBattle({ seed: 7,
    leaders: [resolveLeader('traveler', 1), ENEMY_LEADERS[0]] });
  b.apply({ type: 'mulligan', indices: [] });
  b.mana[0] = 8; b.maxMana[0] = 8;
  const handBefore = b.hand[0].length;
  assert.ok(b.legalActions(0).some(a => a.type === 'leaderSkill'));
  b.apply({ type: 'leaderSkill' });
  assert.equal(b.mana[0], 6);
  assert.equal(b.hand[0].length, handBefore + 1);
  assert.ok(!b.legalActions(0).some(a => a.type === 'leaderSkill'));
  const ev = b.publicEvents.find(e => e.type === 'leader_skill');
  assert.equal(ev.name, 'ページをめくる');
  assert.equal(ev.cost, 2);
});

test('エンジン: マナ不足では旅人技能は合法手にならない', () => {
  const b = createBattle({ seed: 7,
    leaders: [resolveLeader('traveler', 1), ENEMY_LEADERS[0]] });
  b.apply({ type: 'mulligan', indices: [] });
  b.mana[0] = 1;
  assert.ok(!b.legalActions(0).some(a => a.type === 'leaderSkill'));
});

test('エンジン: 人形の少女技能はゲージ消費で墓地再召喚、マナ消費なし', () => {
  const b = createBattle({ seed: 7,
    leaders: [resolveLeader('doll-girl', 1), ENEMY_LEADERS[6]] });
  b.apply({ type: 'mulligan', indices: [] });
  b.mana[0] = 3; b.maxMana[0] = 3; b.gauge[0] = 5;
  b.graveyard[0] = ['neu_u01'];
  b.graveyardInstances[0] = [{ uid: 9001, cardId: 'neu_u01', order: 1,
    level: 1, generated: false }];
  const skill = b.legalActions(0).find(a => a.type === 'leaderSkill');
  assert.ok(skill?.target?.graveyardUid === 9001);
  const boardBefore = b.board[0].length;
  b.apply(skill);
  assert.equal(b.mana[0], 3);
  assert.equal(b.gauge[0], 0);
  assert.equal(b.board[0].length, boardBefore + 1);
});

test('ラン戦闘config: 味方は選択リーダー、敵は技能なしで固定', () => {
  const profile = createProfile();
  profile.unlockedLeaders = ['traveler', 'doll-girl'];
  for (const leaderId of ['traveler', 'doll-girl']) {
    profile.leaderId = leaderId;
    const run = createRun(profile, { seed: 11, leaderId, deck: profile.deck });
    const node = availableNodes(run).find(n => ['battle', 'elite'].includes(n.type))
      || run.map.layers.flat().find(n => n.type === 'battle');
    const cfg = buildBattleConfig(profile, run, node, 123);
    assert.equal(cfg.leaders[0].leaderId, leaderId);
    assert.equal(cfg.leaders[0].active.name,
      leaderId === 'traveler' ? 'ページをめくる' : 'もう一度、一緒に');
    assert.equal(cfg.leaders[1].active, null);
    assert.notEqual(cfg.leaders[1].leaderId, leaderId);
  }
});

test('UI: 条件情報は常時表示せず戦闘情報ポップオーバーへ集約', () => {
  assert.match(app, /battle-info-toggle/);
  assert.match(app, /function battleInfoEl\(\)/);
  // 旧・常時表示ブロックの文言が残っていない
  assert.doesNotMatch(app, /5体まであと/);
  assert.doesNotMatch(app, /累計破壊 味方/);
  // 達成済み表現を共通ヘルパーで生成
  assert.match(app, /達成済み/);
  assert.match(app, /function conditionStatusText/);
  // 条件付きカード詳細に関連条件のみ
  assert.match(app, /detail-condition-status/);
});

test('UI: 左下欄は高さ固定でリーダー欄へ伸びない', () => {
  assert.match(css, /\.battle-left-info\{height:calc\(var\(--px\)\*100\)/);
  assert.match(css, /\.leader-skill-desc\{display:none;position:absolute/);
  assert.match(css, /\.leader-skill-wrap:hover \.leader-skill-desc/);
  assert.match(css, /\.battle-info-details\[open\] \.battle-info-pop/);
});

test('UI: 技能説明はポップオーバーで、title属性頼みでない', () => {
  assert.match(app, /leader-skill-desc/);
  assert.doesNotMatch(app, /skill\.title =/);
});
