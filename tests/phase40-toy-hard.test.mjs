// Phase 40 おもちゃの国Hardボス戦
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Battle, createBattle } from '../src/engine/engine.js';
import { CARD_MAP } from '../src/data/cards.js';
import { TOY_HARD_BOSS } from '../src/data/enemies.js';
import { DIFFICULTIES, isPlayableCountryDifficulty } from '../src/data/growth.js';
import {
  createProfile, createRun, availableNodes, nodePublicInfo,
  buildBattleConfig, completeBattle, openBossPrep, closeBossPrep,
  difficultyStatus, pendingDifficultyFx, ensureDifficultyProgress,
  serializeCheckpoint, deserializeCheckpoint, serializeProfile, serializeRun,
  deserializeRun,
  deserializeProfile,
} from '../src/run/run.js';
import { runAutoAdventure } from '../src/auto/runner.js';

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
function hardRun(p = normalClearedProfile(), seed = 40) {
  return { profile: p, run: createRun(p, { seed, difficulty: 'hard' }) };
}
function hardBattle(seed = 40) {
  const { profile, run } = hardRun(normalClearedProfile(), seed);
  const config = buildBattleConfig(profile, run, 'finalboss');
  const battle = new Battle(config);
  battle.mulligan([]);
  return { profile, run, config, battle };
}

test('phase40: Hardはおもちゃの国だけplayable、Expert/Lunaticと魔法Hardは準備中', () => {
  assert.equal(isPlayableCountryDifficulty('toy', 'hard'), true);
  assert.equal(isPlayableCountryDifficulty('magic', 'hard'), false);
  assert.equal(isPlayableCountryDifficulty('toy', 'expert'), false);
  assert.equal(isPlayableCountryDifficulty('toy', 'lunatic'), false);
  assert.deepEqual(DIFFICULTIES.find(d => d.difficultyId === 'hard')
    .playableCountries, ['toy']);
  const p = createProfile();
  assert.equal(difficultyStatus(p, 'toy', 'hard').state, 'locked');
  assert.throws(() => createRun(p, { seed: 1, difficulty: 'hard' }),
    /not unlocked/);
  const q = normalClearedProfile();
  assert.equal(difficultyStatus(q, 'toy', 'hard').state, 'challengeable');
  assert.equal(difficultyStatus(q, 'magic', 'hard').state, 'locked');
  assert.throws(() => createRun(q,
    { seed: 1, country: 'magic', difficulty: 'hard' }), /not playable/);
});

test('phase40: Hardは最終ボス直接対決1戦で公開情報に山札順・全デッキを含めない', () => {
  const { run } = hardRun();
  assert.equal(run.map.mode, 'boss');
  assert.equal(run.map.layers.flat().length, 1);
  assert.deepEqual(availableNodes(run).map(n => n.id), ['finalboss']);
  const info = nodePublicInfo(run, 'finalboss');
  assert.equal(info.enemy.name, '人形の少女');
  assert.equal(info.enemy.maxHp, 40); // Phase 41決定
  assert.equal(info.enemy.awakenedName, '忘れられたお友達');
  assert.equal(info.enemy.awakenedMaxHp, 20); // Phase 41決定
  assert.equal(info.enemy.appearance.normalAssetId, 'char.doll-girl-maid');
  assert.equal(info.enemy.appearance.awakenedAssetId, 'char.toy-doll-girl');
  assert.equal(info.enemy.publicCards.length, 3);
  assert.equal('deck' in info.enemy, false);
  assert.equal('hand' in info.enemy, false);
  openBossPrep(run, 'finalboss');
  assert.equal(run.prepNodeId, 'finalboss');
  assert.equal(deserializeRun(serializeRun(run)).prepNodeId, 'finalboss');
  closeBossPrep(run);
  assert.equal(run.prepNodeId, null);
});

test('phase40/41: ボスデッキ25枚・指定構成・Lv配分（終演は基礎コスト6）', () => {
  const { profile, run } = hardRun();
  const config = buildBattleConfig(profile, run, 'finalboss');
  const counts = {};
  for (const id of config.decks[1]) counts[id] = (counts[id] || 0) + 1;
  assert.equal(config.decks[1].length, 25);
  assert.deepEqual(counts, {
    toy_s01: 3, toy_u03: 3, neu_u04: 3, toy_u06: 3, toy_u08: 3,
    toy_u16: 3, toy_s11: 1, toy_u19: 1, toy_u07: 3, toy_u20: 1,
    toy_u22: 1,
  });
  assert.deepEqual(config.deckLevels[1], TOY_HARD_BOSS.deckLevels);
  assert.equal(config.deckLevels[1].filter(lv => lv === 10).length, 24);
  assert.equal(config.deckLevels[1][config.decks[1].indexOf('toy_u20')], 1);
  const expectedCosts = {
    toy_s01: 2, toy_u03: 2, neu_u04: 3, toy_u06: 5, toy_u08: 5,
    toy_u16: 5, toy_u19: 7, toy_u07: 7, toy_u20: 8, toy_u22: 8,
  };
  for (const [id, cost] of Object.entries(expectedCosts))
    assert.equal(CARD_MAP[id].cost, cost, id);
  // Phase 41: ユーザー決定で基礎コスト7→6へ正式変更（Lv10成長で5）。
  assert.equal(CARD_MAP.toy_s11.name, '終演へのカウントダウン');
  assert.equal(CARD_MAP.toy_s11.cost, 6);
  assert.equal(config.leaders[1].name, '人形の少女');
  assert.deepEqual(config.enemyAppearance, TOY_HARD_BOSS.appearance);
});

test('phase40/41: 覚醒条件HP16以下、次ターンHP20・最大3体召喚・全体+2/+2', () => {
  const { battle } = hardBattle(401);
  assert.equal(battle.hp[1], 40); // Phase 41: 通常形態HP40
  assert.equal(battle.board[1].filter(u => u.cardId === 'toy_t01').length, 1);
  battle.hp[1] = 17;
  battle._maybeReserveBossAwakening();
  assert.equal(battle.bossState.awakeningReserved, false);
  battle.hp[1] = 16;
  battle._maybeReserveBossAwakening();
  assert.equal(battle.bossState.awakeningReserved, true);
  assert.match(battle.announcements().map(a => a.text).join('\n'),
    /HP20となり.*最大3体.*\+2\/\+2/);
  battle.apply({ type: 'endTurn' }); // 敵ターン開始で覚醒
  assert.equal(battle.bossState.awakeningUsed, true);
  assert.equal(battle.maxHp[1], 20); // Phase 41: 覚醒形態HP20
  assert.equal(battle.hp[1], 20);
  const bears = battle.board[1].filter(u => u.cardId === 'toy_t02');
  assert.equal(bears.length, 3);
  // 小型ぬいぐるみ基礎1/3へ全体+2/+2
  assert.ok(bears.every(u => u.atk === 3 && u.hp === 5 && u.maxHp === 5));
  const doll = battle.board[1].find(u => u.cardId === 'toy_t01');
  assert.equal(doll.atk, 3); // 基礎1+2
  assert.equal(doll.hp, 3); // 基礎1+2
  const ev = battle.publicEvents.find(e => e.type === 'boss_awakening');
  assert.equal(ev.awakeningName, '忘れられたお友達');
  assert.equal(ev.amountAtk, 2);
  assert.equal(ev.amountHp, 2);
  // 覚醒後の保存・復元でもHP20と見た目設定を維持する
  const restored = Battle.deserialize(battle.serialize());
  assert.equal(restored.maxHp[1], 20);
  assert.equal(restored.hp[1], 20);
  assert.deepEqual(restored.enemyAppearance, TOY_HARD_BOSS.appearance);
});

test('phase40: 墓地再召喚は3・6・9・12ターン、コスト4以下、最大4回', () => {
  const { battle } = hardBattle(402);
  battle.maxHp = [999, 999];
  battle.hp = [999, 999]; // 覚醒させずターン経過だけを見る
  // 最古はコスト5（対象外）、次がコスト3（対象）。3ターン目に後者だけ戻る。
  battle.graveyard[1].push('toy_u06', 'neu_u04');
  battle.graveyardInstances[1].push(
    { uid: 9001, cardId: 'toy_u06', order: 1, level: 10, generated: false },
    { uid: 9002, cardId: 'neu_u04', order: 2, level: 10, generated: false });
  const attemptsByEnemyTurn = {};
  let guard = 0;
  while (battle.ownTurns[1] < 12 && battle.winner === null && guard++ < 40) {
    battle.apply({ type: 'endTurn' });
    if (battle.current === 1)
      attemptsByEnemyTurn[battle.ownTurns[1]] = battle.bossState.reviveAttempts;
  }
  assert.deepEqual(
    [3, 6, 9, 12].map(t => attemptsByEnemyTurn[t]), [1, 2, 3, 4]);
  assert.equal(attemptsByEnemyTurn[4], 1); // 従来4ターン目では発動しない
  assert.equal(battle.bossState.reviveAttempts, 4);
  assert.ok(battle.board[1].some(u => u.cardId === 'neu_u04'));
  assert.equal(battle.graveyard[1].includes('toy_u06'), true);
  assert.equal(battle.publicEvents
    .filter(e => e.type === 'boss_action' && e.action === 'repair').length, 4);
  assert.equal(battle.announcements()
    .some(a => a.kind === 'boss-repair'), false);
});

test('phase40: Hard初回手動クリアでExpert出現、Normal初回報酬は再付与しない', () => {
  const { profile, run } = hardRun(normalClearedProfile(), 403);
  const leadersBefore = [...profile.unlockedLeaders];
  const lawsBefore = [...profile.unlockedLaws];
  const giftBefore = structuredClone(profile.affection?.gifts || {});
  const ret = completeBattle(profile, run, 'finalboss',
    { winner: 'player', endHp: 20 });
  assert.equal(run.status, 'cleared');
  assert.equal(profile.countryProgress.toy.hard.clears, 1);
  assert.equal(profile.countryProgress.toy.hard.firstClear, true);
  assert.equal(difficultyStatus(profile, 'toy', 'expert').appeared, true);
  assert.equal(difficultyStatus(profile, 'toy', 'expert').unlocked, true);
  assert.equal(difficultyStatus(profile, 'toy', 'expert').state, 'preparing');
  assert.equal(pendingDifficultyFx(profile, 'toy').difficultyId, 'expert');
  assert.deepEqual(profile.unlockedLeaders, leadersBefore);
  assert.deepEqual(profile.unlockedLaws, lawsBefore);
  assert.equal(ret.fixedRewards.some(f =>
    ['leader', 'law', 'flag'].includes(f.type)), false);
  assert.equal(ret.fixedRewards.some(f =>
    f.type === 'gift' && f.source === 'first-clear'), false);
  assert.deepEqual(profile.affection?.gifts || {}, giftBefore);
  assert.equal(ret.rewards.length, 6); // Phase 41: Normal最終ボス3枚の2倍
  assert.equal(ret.skipTickets.amount, 30); // 既存回想Hard初回分を仮適用
  // 保存往復後もExpert出現状態を維持し、二重クリア記録を作らない
  const restored = deserializeProfile(serializeProfile(profile));
  assert.equal(restored.countryProgress.toy.hard.clears, 1);
  assert.equal(difficultyStatus(restored, 'toy', 'expert').appeared, true);
});

test('phase40: セーブ互換（Hardラン・戦闘途中・改変拒否）', () => {
  const { profile, run } = hardRun(normalClearedProfile(), 404);
  const battle = new Battle(buildBattleConfig(profile, run, 'finalboss'));
  battle.mulligan([]);
  const raw = serializeCheckpoint(profile, run,
    { nodeId: 'finalboss', state: battle.serialize() });
  const restored = deserializeCheckpoint(raw);
  assert.equal(restored.run.difficulty, 'hard');
  assert.equal(restored.run.map.mode, 'boss');
  const restoredBattle = Battle.deserialize(restored.battle.state);
  assert.equal(restoredBattle.config.decks[1].length, 25);
  assert.deepEqual(restoredBattle.enemyAppearance, TOY_HARD_BOSS.appearance);
  // 旧セーブ相当（enemyAppearance欠落）は補完して受理する
  const legacy = battle.serialize();
  delete legacy.enemyAppearance;
  delete legacy.config.enemyAppearance;
  assert.equal(Battle.deserialize(legacy).enemyAppearance, null);
  // 見た目・覚醒HPの改変は拒否する
  const tampered = battle.serialize();
  tampered.enemyAppearance = {
    normalAssetId: 'char.toy-doll-girl',
    awakenedAssetId: 'char.toy-doll-girl',
  };
  assert.throws(() => Battle.deserialize(tampered),
    /enemyAppearance mismatch/);
  const tamperedRun = JSON.parse(raw);
  tamperedRun.run.map.layers[0][0].enemyId = 'plush-guardian';
  assert.throws(() => deserializeCheckpoint(JSON.stringify(tamperedRun)));
});

test('phase40: オートはHard手動クリア後に1戦を完走し報酬制限を維持', () => {
  const p = normalClearedProfile();
  p.countryProgress.toy.hard.clears = 1;
  p.countryProgress.toy.hard.firstClear = true;
  p.countryProgress.toy.hard.battlesWon = 1;
  p.skip.firstGrantClaimed.toy.hard = true;
  ensureDifficultyProgress(p);
  const { run, summary } = runAutoAdventure(p, {
    seed: 405, difficulty: 'hard', settings: { policy: 'balanced' },
  });
  assert.equal(summary.nodesVisited, 1);
  assert.equal(run.visited.length, 1);
  assert.equal(run.visited[0], 'finalboss');
  assert.ok(['cleared', 'returned'].includes(run.status));
  for (const entry of run.rewardsLog)
    assert.ok(['N', 'R'].includes(CARD_MAP[entry.cardId].rarity));
  // 保存検証を通る（オート履歴・Hard統計の整合）
  assert.doesNotThrow(() => serializeProfile(p));
});

test('phase40/41: UIはメイド服→初期スキン、覚醒名、Phase 41表示を使う', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(app.includes('enemyAppearancePortrait'));
  assert.ok(app.includes('TOY_HARD_BOSS.appearance.normalAssetId'));
  assert.ok(app.includes('boss-prep-portrait'));
  assert.ok(app.includes('enemy-leader-portrait'));
  assert.ok(app.includes('panel.dataset.difficulty'));
  assert.ok(app.includes('忘れられたお友達'));
  // 通常Normal最終ボスの従来仕様はエンジン既定値として維持する
  const normal = createBattle({ seed: 1, boss: { kind: 'final' } });
  assert.deepEqual(normal.boss.reviveTurns, [4, 8, 12]);
  assert.equal(normal.boss.reviveMaxCost, 3);
  assert.equal(normal.boss.reviveMaxCount, 3);
  assert.equal(normal.boss.awakenedMaxHp, null);
  assert.equal(normal.boss.awakeningBuffAtk, 1);
  assert.equal(normal.boss.awakeningBuffHp, 2);
});
