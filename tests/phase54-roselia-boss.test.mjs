// Phase 54 月影の国最終ボス「ロゼリア・ヴァルクレア」確定仕様
// 通常形態「白薔薇の令嬢」HP32、HP16以下で覚醒「紅月の吸血姫」HP18。
// 超過ダメージ引き継ぎは追加暫定仕様として固定する。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Battle } from '../src/engine/engine.js';
import { ENEMY_MAP, BOSS_PUBLIC_INFO } from '../src/data/enemies.js';
import { CARD_MAP } from '../src/data/cards.js';
import { resolveLeader, COUNTRIES } from '../src/data/growth.js';
import { MOONSHADOW_REWARD_POOL } from '../src/data/run-masters.js';
import { createProfile } from '../src/run/run.js';
import { buildCustomBattleState, buildDevBattleConfig }
  from '../src/dev/dev-core.js';
import { scoreAction, buildSimState, simLegalActions, simApply }
  from '../src/ai/rule-agent.js';
import { planAnimationSteps } from '../src/ui/animation-manager.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/ui/app.js', 'utf8');
const DECK = Array(25).fill('moon_n01');

function battle({ hand = [], enemyHand = [], board = [], enemyBoard = [],
  graveyard = [], enemyGraveyard = [], moon = {} } = {}) {
  const profile = createProfile();
  if (!profile.unlockedLeaders.includes('roselia'))
    profile.unlockedLeaders.push('roselia');
  const state = buildCustomBattleState(profile, 'roselia-final-boss', {
    leaderId: 'roselia',
    player: { hand, deck: DECK.slice(0, 20), board, graveyard,
      destroyed: 0 },
    enemy: { hand: enemyHand, deck: DECK.slice(0, 20),
      board: enemyBoard, graveyard: enemyGraveyard, destroyed: 0 },
    moon, seed: 7,
  });
  const b = Battle.deserialize(state);
  b.mana = [8, 8]; b.maxMana = [8, 8];
  b.ownTurns = [8, 8]; b.playerTurns = 16;
  return b;
}
function enemyTurn(b) {
  b.current = 1; b.skillUsed[1] = false; b.mana[1] = 8;
  return b;
}
function awaken(b, hp = 16) {
  b.hp[1] = hp;
  b._resolve();
  assert.equal(b.enemyAwakeningState.awakened, true);
  return b;
}
function playEnemy(b, cardId) {
  enemyTurn(b);
  const handIndex = b.hand[1].indexOf(cardId);
  assert.notEqual(handIndex, -1, `${cardId} in enemy hand`);
  const acts = b.legalActions(1)
    .filter(a => a.type === 'play' && a.handIndex === handIndex);
  assert.ok(acts.length, `${cardId} playable`);
  b.apply(acts[0]);
}

test('phase54: ボスマスター・デッキ25枚全Lv10・報酬混入なし', () => {
  const e = ENEMY_MAP['roselia-final-boss'];
  assert.equal(e.maxHp, 32);
  assert.equal(e.formName, '白薔薇の令嬢');
  assert.equal(e.awakenedFormName, '紅月の吸血姫');
  assert.equal(e.awakening.thresholdHp, 16);
  assert.equal(e.awakening.awakenedMaxHp, 18);
  assert.deepEqual(e.bloodCrystal,
    { initial: 1, max: 5, gainPerTurnCap: 3 });
  const counts = {};
  for (const id of e.deck) counts[id] = (counts[id] || 0) + 1;
  assert.deepEqual(counts, {
    moon_n04: 3, moon_n05: 3, moon_sr03: 3, moon_r01: 3, moon_sr04: 2,
    moon_sr01: 3, moon_gsr03: 2, moon_ur02: 2, moon_ur01: 2,
    moon_gsr02: 2,
  });
  assert.equal(e.deck.length, 25);
  assert.deepEqual(e.deckLevels, Array(25).fill(10));
  // カード名が指示書と一致する
  assert.equal(CARD_MAP.moon_n04.name, '血に飢えた眷属');
  assert.equal(CARD_MAP.moon_gsr03.name, '偽りの聖女・ヴェルリア');
  assert.equal(CARD_MAP.moon_gsr02.name, '白銀騎士団の総進撃');
  // 限定カードを含むボス専用デッキ。報酬プールは通常30種のみ
  assert.equal(MOONSHADOW_REWARD_POOL.length, 30);
  assert.ok(!MOONSHADOW_REWARD_POOL.some(m =>
    ['moon_gsr02', 'moon_gsr03'].includes(m.cardId)));
  const info = BOSS_PUBLIC_INFO['roselia-final-boss'];
  assert.ok(info.abilities.some(t => t.includes('HP32')));
  assert.ok(info.abilities.some(t => t.includes('終わらない夜')));
  assert.ok(!JSON.stringify(info).includes('仮'));
  const country = COUNTRIES.find(c => c.countryId === 'moonshadow');
  assert.ok(country.bosses[1].text.includes('HP32'));
  assert.ok(country.bosses[1].text.includes('HP18'));
  // Phase 55: リーダー使用時は「血の女王ロザリア」確定能力（HP30）。
  // 敵ボス名「ロゼリア・ヴァルクレア」は変更しない。
  const leader = resolveLeader('roselia', 1);
  assert.equal(leader.name, '血の女王ロザリア');
  assert.equal(leader.maxHp, 30);
  assert.equal(leader.passive.effect, 'roseliaTwoBloodlines');
  assert.equal(leader.actives.length, 4);
  // 検証configでも25枚全Lv10・固有能力が接続される
  const profile = createProfile();
  profile.unlockedLeaders.push('roselia');
  const cfg = buildDevBattleConfig(profile, 'roselia-final-boss',
    { leaderId: 'roselia' });
  assert.equal(cfg.decks[1].length, 25);
  assert.deepEqual(cfg.deckLevels[1], Array(25).fill(10));
  assert.equal(cfg.leaders[1].passive.effect, 'roseliaDayNightBoundary');
  assert.equal(cfg.leaders[1].awakenedPassive.effect,
    'roseliaAwakenedPassives');
  assert.equal(cfg.leaders[1].active.effect, 'toggleDayNightDraw');
  assert.equal(cfg.leaders[1].awakenedActive.effect, 'endlessNight');
  assert.equal(cfg.leaders[1].formName, '白薔薇の令嬢');
});

test('phase54: 覚醒条件・超過ダメージ引き継ぎ・敗北判定', () => {
  // HP17では覚醒しない
  let b = battle();
  b.hp[1] = 17; b._resolve();
  assert.equal(b.enemyAwakeningState.awakened, false);
  assert.equal(b.maxHp[1], 32);
  // HP16ちょうどで覚醒しHP18
  b.hp[1] = 16; b._resolve();
  assert.equal(b.enemyAwakeningState.awakened, true);
  assert.deepEqual([b.hp[1], b.maxHp[1]], [18, 18]);
  assert.equal(b.leaders[1].formName, '紅月の吸血姫');
  assert.equal(b.moon.phase, 'night');
  assert.equal(b.moon.bloodCrystal[1], 5);
  assert.equal(b.winner, null);
  // 指示書例: HP20に8ダメージ → 覚醒後HP14
  b = battle();
  b.hp[1] = 20; b.hp[1] -= 8; b._resolve();
  assert.deepEqual([b.hp[1], b.maxHp[1]], [14, 18]);
  const ev = b.publicEvents.find(e => e.type === 'enemy_awakening');
  assert.equal(ev.overflowDamage, 4);
  assert.equal(ev.formName, '紅月の吸血姫');
  // 大超過で覚醒後HPも0以下なら敗北確定
  b = battle();
  b.hp[1] = 20; b.hp[1] -= 40; b._resolve();
  assert.equal(b.enemyAwakeningState.awakened, true);
  assert.ok(b.hp[1] <= 0);
  assert.equal(b.winner, 0);
  // 疲労ダメージでも覚醒を迂回しない
  b = battle();
  b.deck[1] = []; b.fatigue[1] = 10; b.hp[1] = 20;
  b._draw(1, 'turn'); // 疲労11 → HP9 → 超過7 → 覚醒後HP11
  assert.equal(b.enemyAwakeningState.awakened, true);
  assert.equal(b.hp[1], 11);
  assert.equal(b.winner, null);
  // 覚醒は1回のみ（血晶・HPは再付与されない）
  b = awaken(battle());
  b.moon.bloodCrystal[1] = 1;
  b.hp[1] = 10; b._resolve();
  assert.equal(b.hp[1], 10);
  assert.equal(b.moon.bloodCrystal[1], 1);
  assert.equal(b.publicEvents
    .filter(e => e.type === 'enemy_awakening').length, 1);
});

test('phase54: 覚醒時の状態維持・強制夜化・カウンターリセット', () => {
  const b = battle({
    hand: ['moon_n02'], enemyHand: ['moon_n03'],
    board: ['moon_n02'], enemyBoard: ['moon_n05'],
    graveyard: ['moon_n04'], enemyGraveyard: ['moon_n04'],
    moon: { phase: 'day', roundsUntilSwitch: 1,
      selfHarmCount: [1, 2], selfHarmDamage: [2, 5],
      nightTurns: [1, 3], bloodCrystal: [1, 2] },
  });
  b.leaderAuras[1].push({ id: 'red-moon-contract',
    kind: 'redMoonContract', sourceCardId: 'moon_sr04', seq: 9999,
    generateCardId: null, value: 2, condition: null, threshold: null,
    lastTriggeredTurn: null });
  const before = {
    hand: [...b.hand[1]], deck: [...b.deck[1]],
    grave: [...b.graveyard[1]],
    board: b.board[1].map(u => [u.uid, u.cardId]),
    mana: b.mana[1], turns: b.playerTurns,
  };
  awaken(b);
  assert.deepEqual(b.hand[1], before.hand);
  assert.deepEqual(b.deck[1], before.deck);
  assert.deepEqual(b.graveyard[1], before.grave);
  assert.deepEqual(b.board[1].map(u => [u.uid, u.cardId]), before.board);
  assert.equal(b.mana[1], before.mana);
  assert.equal(b.playerTurns, before.turns);
  assert.deepEqual(b.moon.selfHarmCount, [1, 2]);
  assert.deepEqual(b.moon.selfHarmDamage, [2, 5]);
  // 強制夜化がプレイヤーターン中に起きたため、そのターンの夜累計+1は正規処理
  assert.deepEqual(b.moon.nightTurns, [2, 3]);
  assert.equal(b.leaderAuras[1].length, 1);
  assert.equal(b.moon.phase, 'night'); // 強制夜化
  assert.equal(b.moon.roundsUntilSwitch, 2); // カウンターリセット
  assert.equal(b.moon.bloodCrystal[1], 5);
  // 既に夜でもカウンターはリセットされる
  const b2 = battle({ moon: { phase: 'night', roundsUntilSwitch: 1 } });
  awaken(b2);
  assert.equal(b2.moon.phase, 'night');
  assert.equal(b2.moon.roundsUntilSwitch, 2);
  // 覚醒後も任意昼夜変更でき、自然切替は2ラウンド周期
  b2._setDayNight('day', 'test');
  assert.equal(b2.moon.phase, 'day');
  assert.equal(b2.moon.roundsUntilSwitch, 2);
});

test('phase54: 通常パッシブ「昼夜の境界」・アクティブ「月影の支配者」', () => {
  // 昼: ターン終了時HP1回復（最大HPで頭打ち）
  let b = enemyTurn(battle({ moon: { phase: 'day' } }));
  b.hp[1] = 30;
  b.apply({ type: 'endTurn' });
  assert.equal(b.hp[1], 31);
  b = enemyTurn(battle({ moon: { phase: 'day' } }));
  b.hp[1] = 32;
  b.apply({ type: 'endTurn' });
  assert.equal(b.hp[1], 32);
  // 夜: ランダムな敵フォロワー1体に1ダメージ
  b = enemyTurn(battle({ board: ['moon_n02'],
    moon: { phase: 'night' } }));
  const hpBefore = b.board[0][0].hp;
  b.apply({ type: 'endTurn' });
  assert.equal(b.board[0][0].hp, hpBefore - 1);
  assert.ok(b.publicEvents.some(e =>
    e.type === 'leader_passive_trigger' &&
    e.passive === 'roseliaDayNightBoundary'));
  // 夜・敵フォロワー不在時は不発
  b = enemyTurn(battle({ moon: { phase: 'night' } }));
  b.apply({ type: 'endTurn' });
  assert.ok(b.publicEvents.some(e => e.type === 'effect_fizzle' &&
    e.effect === 'roseliaDayNightBoundary'));
  // アクティブ: 血晶3消費で昼夜切替＋1ドロー、1ターン1回
  b = enemyTurn(battle({ moon: { phase: 'day', bloodCrystal: [1, 3] } }));
  const handBefore = b.hand[1].length;
  assert.ok(b.legalActions(1).some(a => a.type === 'leaderSkill'));
  b.apply({ type: 'leaderSkill' });
  assert.equal(b.moon.phase, 'night');
  assert.equal(b.moon.bloodCrystal[1], 0);
  assert.equal(b.hand[1].length, handBefore + 1);
  assert.ok(!b.legalActions(1).some(a => a.type === 'leaderSkill'));
  // 血晶不足では使用不可
  b = enemyTurn(battle({ moon: { bloodCrystal: [1, 2] } }));
  assert.ok(!b.legalActions(1).some(a => a.type === 'leaderSkill'));
});

test('phase54: 覚醒パッシブ「血の渇望」（1ターン1回）', () => {
  const b = awaken(battle({
    board: ['moon_n06'], enemyHand: ['moon_n04', 'moon_r07'],
  }));
  const targetHp = b.board[0][0].hp;
  playEnemy(b, 'moon_n04'); // 登場時自傷2 → 血の渇望で1ダメージ
  assert.equal(b.board[0][0].hp, targetHp - 1);
  playEnemy(b, 'moon_r07'); // 同ターン2回目の自傷では発動しない
  assert.equal(b.board[0][0].hp, targetHp - 1);
  assert.equal(b.publicEvents.filter(e =>
    e.type === 'leader_passive_trigger' &&
    e.passive === 'bloodThirst').length, 1);
  // 次ターンには再び発動する
  b.playerTurns += 1;
  b._damageSelfLeader(1, 1, 'moon_r07');
  assert.equal(b.board[0][0].hp, targetHp - 2);
  // 敵フォロワー不在時は不発で回数を消費しない
  const b2 = awaken(battle({ enemyHand: ['moon_n04'] }));
  playEnemy(b2, 'moon_n04');
  assert.equal(b2.moon.bloodThirstUsedTurn[1], -1);
  const unit = b2._summonToken(0, 'moon_t01', 'test');
  b2._damageSelfLeader(1, 1, 'moon_r07');
  assert.equal(unit.hp, unit.maxHp - 1);
});

test('phase54: 覚醒パッシブ「月下の支配」（夜・最初に召喚した1体）', () => {
  const b = awaken(battle({
    enemyHand: ['moon_n02', 'moon_n03', 'moon_n02'],
  }));
  assert.equal(b.moon.phase, 'night');
  playEnemy(b, 'moon_n02');
  const first = b.board[1].at(-1);
  assert.ok(first.grantedKeywords.includes('rush'));
  assert.ok(b.canAttack(first, 1));
  playEnemy(b, 'moon_n03'); // 同ターン2体目は対象外
  const second = b.board[1].at(-1);
  assert.ok(!second.grantedKeywords.includes('rush'));
  // 次ターンの最初の召喚には再び付与される
  b.playerTurns += 1;
  playEnemy(b, 'moon_n02');
  assert.ok(b.board[1].at(-1).grantedKeywords.includes('rush'));
  // 昼は発動しない
  const b2 = awaken(battle({ enemyHand: ['moon_n02'] }));
  b2._setDayNight('day', 'test');
  playEnemy(b2, 'moon_n02');
  assert.ok(!b2.board[1].at(-1).grantedKeywords.includes('rush'));
  // トークン生成も「最初に召喚したフォロワー」として数える
  const b3 = enemyTurn(awaken(battle({ enemyBoard: ['moon_sr01'] })));
  b3.apply({ type: 'endTurn' }); // 夜: 紅月のコウモリ2体生成
  const bats = b3.board[1].filter(u => u.cardId === 'moon_n03');
  assert.equal(bats.length, 2);
  assert.ok(bats[0].grantedKeywords.includes('rush'));
  assert.ok(!bats[1].grantedKeywords.includes('rush'));
});

test('phase54: 覚醒アクティブ「終わらない夜」', () => {
  const b = enemyTurn(awaken(battle({ board: ['moon_n02'] })));
  b.hp[0] = 20; b.hp[1] = 10;
  assert.equal(b.leaders[1].active.name, '終わらない夜');
  assert.equal(b.moon.bloodCrystal[1], 5);
  assert.ok(b.legalActions(1).some(a => a.type === 'leaderSkill'));
  b.apply({ type: 'leaderSkill' });
  assert.equal(b.moon.bloodCrystal[1], 1); // 血晶4消費
  assert.equal(b.moon.phase, 'night');
  assert.equal(b.hp[0], 18); // 敵リーダー2ダメージ
  assert.equal(b.board[0].length, 0); // HP2フォロワーは破壊
  assert.equal(b.hp[1], 12); // 自HP2回復
  assert.ok(!b.legalActions(1).some(a => a.type === 'leaderSkill'));
  // 昼から使うと夜へ変更される
  const b2 = enemyTurn(awaken(battle()));
  b2._setDayNight('day', 'test');
  b2.apply({ type: 'leaderSkill' });
  assert.equal(b2.moon.phase, 'night');
  // 血晶不足では使用不可
  const b3 = enemyTurn(awaken(battle()));
  b3.moon.bloodCrystal[1] = 3;
  assert.ok(!b3.legalActions(1).some(a => a.type === 'leaderSkill'));
  // リーサルで勝敗が確定する
  const b4 = enemyTurn(awaken(battle()));
  b4.hp[0] = 2;
  b4.apply({ type: 'leaderSkill' });
  assert.equal(b4.winner, 1);
});

test('phase54: セーブ往復・旧セーブ互換', () => {
  // 覚醒前後の往復で能力・形態・制限フラグが維持される
  let b = awaken(battle({ board: ['moon_n02'],
    enemyHand: ['moon_n04'] }));
  playEnemy(b, 'moon_n04'); // 血の渇望を使用済みにする
  const restored = Battle.deserialize(b.serialize());
  assert.equal(restored.hp[1], b.hp[1]);
  assert.equal(restored.maxHp[1], 18);
  assert.equal(restored.leaders[1].formName, '紅月の吸血姫');
  assert.equal(restored.leaders[1].passive.effect,
    'roseliaAwakenedPassives');
  assert.equal(restored.leaders[1].active.effect, 'endlessNight');
  assert.equal(restored.moon.bloodThirstUsedTurn[1],
    b.moon.bloodThirstUsedTurn[1]);
  assert.equal(restored.enemyAwakeningState.awakened, true);
  // 旧セーブ（Phase 53形式）: 覚醒定義は旧形・moon制限フラグ欠落でも復元可
  const old = battle().serialize();
  const oldAw = { awakeningId: 'roselia-awakening', side: 1,
    thresholdRatio: 0.5, forceDayNight: 'night' };
  old.config.enemyAwakening = { ...oldAw };
  old.enemyAwakening = { ...oldAw };
  delete old.moon.bloodThirstUsedTurn;
  delete old.moon.moonRuleUsedTurn;
  // 旧リーダー（覚醒後能力なし）でも覚醒自体は新仕様で処理される
  old.leaders[1].passive = { name: '血晶の契約', effect: 'bloodCrystal',
    text: '旧説明' };
  delete old.leaders[1].awakenedPassive;
  delete old.leaders[1].awakenedActive;
  delete old.leaders[1].formName;
  const migrated = Battle.deserialize(old);
  assert.deepEqual(migrated.moon.bloodThirstUsedTurn, [-1, -1]);
  migrated.hp[1] = 20; migrated.hp[1] -= 8; migrated._resolve();
  assert.equal(migrated.hp[1], 14);
  assert.equal(migrated.maxHp[1], 18);
  assert.equal(migrated.moon.phase, 'night');
});

test('phase54: AIが新アクティブ・パッシブを扱える', () => {
  const b = enemyTurn(awaken(battle({ board: ['moon_n02'] })));
  const obs = b.observation(1);
  assert.equal(obs.leaderActive.effect, 'endlessNight');
  assert.equal(obs.leaderPassive.effect, 'roseliaAwakenedPassives');
  const action = { type: 'leaderSkill' };
  assert.ok(scoreAction(obs, action, 'adaptive') > 0);
  const st = buildSimState(obs);
  assert.ok(simLegalActions(st).some(a => a.type === 'leaderSkill'));
  simApply(st, action);
  assert.equal(st.hp[0], 18); // sim座標0=ボス（回復は最大HP18で頭打ち）
  assert.equal(st.hp[1], b.hp[0] - 2);
  assert.equal(st.dayNight.phase, 'night');
  // 血晶不足の探索では合法手に入らない
  b.moon.bloodCrystal[1] = 3;
  const st2 = buildSimState(b.observation(1));
  assert.ok(!simLegalActions(st2).some(a => a.type === 'leaderSkill'));
});

test('phase54: UI表示・覚醒演出計画', () => {
  assert.match(app, /BUILD_PHASE_LABEL = 'Phase 59'/);
  assert.ok(app.includes('白薔薇の令嬢'));
  assert.ok(app.includes('紅月の吸血姫'));
  assert.ok(app.includes('昼夜の境界'));
  assert.ok(app.includes('終わらない夜'));
  assert.ok(!app.includes('最大HP36（仮値）'));
  assert.ok(!app.includes('覚醒（仮）'));
  const steps = planAnimationSteps([{
    type: 'enemy_awakening', side: 1, seq: 1,
    formName: '紅月の吸血姫', hp: 14, maxHp: 18,
  }]);
  assert.equal(steps.length, 1);
  assert.equal(steps[0].kind, 'boss-awakening-start');
  assert.ok(steps[0].label.includes('紅月の覚醒'));
});
