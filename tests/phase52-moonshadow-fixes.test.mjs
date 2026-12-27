// Phase 52 月影不具合修正（守護姫2体破壊UI・吸血姫の吸血付与表示）
// ＋おもちゃHardボス仕様照合（Phase 41決定値の維持）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Battle } from '../src/engine/engine.js';
import { TOY_HARD_BOSS } from '../src/data/enemies.js';
import { createProfile, createRun, buildBattleConfig,
  ensureDifficultyProgress } from '../src/run/run.js';
import { buildCustomBattleState } from '../src/dev/dev-core.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/ui/app.js', 'utf8');
const DECK = Array(25).fill('moon_n01');
function battle({ hand = [], board = [], enemyBoard = [], moon = {} } = {}) {
  const profile = createProfile();
  profile.unlockedLeaders.push('roselia');
  const state = buildCustomBattleState(profile, 'roselia-final-boss', {
    leaderId: 'roselia',
    player: { hand, deck: DECK.slice(0, 20), board, graveyard: [],
      destroyed: 0 },
    enemy: { hand: [], deck: DECK.slice(0, 20), board: enemyBoard,
      graveyard: [], destroyed: 0 },
    moon, seed: 7,
  });
  const b = Battle.deserialize(state);
  b.mana[0] = 8; b.maxMana[0] = 8;
  return b;
}

test('phase52: 守護姫・夜は最大2体選択の合法手があり2体破壊できる', () => {
  const b = battle({ hand: ['moon_gur01'],
    enemyBoard: ['moon_n01', 'moon_n02', 'moon_n03'],
    moon: { phase: 'night' } });
  const acts = b.legalActions(0).filter(a => a.type === 'play');
  // 0体・1体×3・2体×3 の全組み合わせが合法手にある
  assert.deepEqual(acts.map(a => a.target.targets.length).sort(),
    [0, 1, 1, 1, 2, 2, 2]);
  const targets = b.board[1].slice(0, 2)
    .map(u => ({ side: 1, uid: u.uid }));
  b.apply(acts.find(a =>
    JSON.stringify(a.target.targets) === JSON.stringify(targets)));
  assert.equal(b.board[1].length, 1, '2体破壊される');
  // UI回帰: 1体目クリックで即確定しないよう最長合法手を選ぶ
  assert.match(app, /Phase 52: 可変長対象/);
  assert.match(app,
    /sort\(\(x, y\) => y\.target\.targets\.length - x\.target\.targets\.length\)/);
});

test('phase52: 吸血姫・夜は自分以外の味方すべてに吸血を付与し回復する', () => {
  const b = battle({ hand: ['moon_ur01'],
    board: ['moon_n01', 'moon_n02'] });
  const act = b.legalActions(0)
    .find(a => a.type === 'play' && a.target?.dayNight === 'night');
  b.apply(act);
  assert.equal(b.moon.phase, 'night');
  for (const u of b.board[0])
    assert.ok(b.effectiveKeywords(0, u).includes('lifesteal'),
      `${u.cardId} に吸血`);
  // 味方フォロワーの攻撃で実際にリーダーが回復する
  const ally = b.board[0].find(u => u.cardId === 'moon_n01');
  ally.summonedTurn = 0; ally.attacked = false;
  b.hp[0] -= 5;
  const before = b.hp[0];
  const atk = b.legalActions(0).find(a => a.type === 'attack' &&
    a.uid === ally.uid && a.target.kind === 'leader');
  b.apply(atk);
  assert.equal(b.hp[0], before + ally.atk, '与えたダメージ分回復');
  // 昼に戻ると付与は消える（常時付与の再計算）
  b._setDayNight('day', 'test');
  const ally2 = b.board[0].find(u => u.cardId === 'moon_n02');
  assert.ok(!b.effectiveKeywords(0, ally2).includes('lifesteal'));
  // UI回帰: 盤面バッジ・詳細に吸血を表示する
  assert.match(app, /kw\.includes\('lifesteal'\)\) labels\.push\('吸血'\)/);
  assert.match(app, /'吸血': '🩸'/);
  assert.match(app, /detail-current-keywords/);
});

test('phase52: おもちゃHardボスはPhase 41決定値のまま', () => {
  assert.equal(TOY_HARD_BOSS.maxHp, 40);
  assert.equal(TOY_HARD_BOSS.awakenedMaxHp, 20);
  assert.equal(TOY_HARD_BOSS.awakeningThresholdHp, 16);
  assert.deepEqual(TOY_HARD_BOSS.reviveTurns, [3, 6, 9, 12]);
  assert.equal(TOY_HARD_BOSS.reviveMaxCost, 4);
  assert.equal(TOY_HARD_BOSS.reviveMaxCount, 4);
  assert.equal(TOY_HARD_BOSS.awakeningSummonCount, 3);
  assert.equal(TOY_HARD_BOSS.deck.length, 25);
  assert.equal(TOY_HARD_BOSS.appearance.normalAssetId,
    'char.doll-girl-maid');
  // ノクス（toy_u20）のみLv1、他24枚Lv10
  const lv1 = TOY_HARD_BOSS.deckEntries.filter(([, , lv]) => lv === 1);
  assert.deepEqual(lv1, [['toy_u20', 1, 1]]);
  // 実際のHard戦闘生成でもHP40・デッキ25枚
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl'))
    p.unlockedLeaders.push('doll-girl');
  ensureDifficultyProgress(p);
  const run = createRun(p, { seed: 40, difficulty: 'hard' });
  const b = new Battle(buildBattleConfig(p, run, 'finalboss'));
  b.mulligan([]);
  assert.equal(b.hp[1], 40);
  assert.equal(b.maxHp[1], 40);
  assert.equal(b.deck[1].length + b.hand[1].length, 25);
  assert.match(app, /BUILD_PHASE_LABEL = 'Phase 59'/);
});
