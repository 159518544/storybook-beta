// Phase 48 月影の国: 昼夜・二重形態・自傷・吸血・血晶・カード36種
import test from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from '../src/engine/engine.js';
import { CARDS, CARD_MAP, COLLECTIBLE_CARDS, MOONSHADOW_CARDS,
  MOONSHADOW_LIMITED_CARDS, MOONSHADOW_TOKEN_CARDS } from '../src/data/cards.js';
import { resolveCard, resolveLeader, COUNTRIES } from '../src/data/growth.js';
import { MOONSHADOW_ENEMIES, ENEMY_MAP } from '../src/data/enemies.js';
import { generateMoonshadowRoute, validateMoonshadowRoute,
  enumerateMoonshadowRoutes } from '../src/data/moonshadow-route.js';
import { GACHA_MASTERS } from '../src/data/gacha-masters.js';
import { CARD_META, MOONSHADOW_REWARD_POOL } from '../src/data/run-masters.js';
import { createProfile, ensureProfileFields, serializeProfile,
  deserializeProfile, generateMap, validateConstellationMap,
  drawRewards } from '../src/run/run.js';
import { PythonRandom } from '../src/engine/rng.js';
import { buildCustomBattleState, grantMoonshadowCards,
  simulateMoonshadowRun, runAiBattles } from '../src/dev/dev-core.js';
import { chooseAction, scoreAction } from '../src/ai/rule-agent.js';

const DECK = Array(25).fill('moon_n01');
function battle({ hand = [], enemyHand = [], deck = [], enemyDeck = [],
  board = [], enemyBoard = [], graveyard = [], moon = {},
  leaderId = 'roselia', enemyLeaderId = null, mana = 8 } = {}) {
  const profile = createProfile();
  profile.unlockedLeaders.push('roselia');
  const state = buildCustomBattleState(profile, 'roselia-final-boss', {
    leaderId, enemyLeaderId: enemyLeaderId ?? undefined,
    player: { hand, deck: deck.length ? deck : DECK.slice(0, 20),
      board, graveyard, destroyed: 0 },
    enemy: { hand: enemyHand,
      deck: enemyDeck.length ? enemyDeck : DECK.slice(0, 20),
      board: enemyBoard, graveyard: [], destroyed: 0 },
    moon, seed: 7,
  });
  const b = Battle.deserialize(state);
  b.mana[0] = mana; b.maxMana[0] = Math.min(8, Math.max(b.maxMana[0], mana)); b.ownTurns[0] = Math.max(b.ownTurns[0], b.maxMana[0]);
  b.playerTurns = b.ownTurns[0] + b.ownTurns[1];
  return b;
}
const play = (b, cardId, target = undefined) => {
  b.mana[0] = b.maxMana[0];
  const handIndex = b.hand[0].indexOf(cardId);
  assert.notEqual(handIndex, -1, `${cardId} in hand`);
  const actions = b.legalActions(0)
    .filter(a => a.type === 'play' && a.handIndex === handIndex);
  assert.ok(actions.length, `${cardId} playable: ${JSON.stringify(actions)}`);
  const action = target === undefined ? actions[0]
    : actions.find(a => JSON.stringify(a.target) === JSON.stringify(target)) ||
      actions.find(a => a.target?.uid === target?.uid);
  assert.ok(action, `${cardId} target ${JSON.stringify(target)}`);
  b.apply(action);
  return action;
};
const endBoth = b => {
  b.apply({ type: 'endTurn' });
  // 敵ターンはAIで進める（自傷等で勝敗が決したら止める）
  let guard = 0;
  while (b.current === 1 && b.winner === null && guard++ < 50) {
    const a = chooseAction(b.observation(1), b.legalActions(1), 'balanced');
    b.apply(a || { type: 'endTurn' });
  }
};

test('phase48: カード36種+生成1種・収集151種・ID固定', () => {
  assert.equal(MOONSHADOW_CARDS.length, 30);
  assert.equal(MOONSHADOW_LIMITED_CARDS.length, 6);
  assert.equal(MOONSHADOW_TOKEN_CARDS.length, 1);
  assert.equal(COLLECTIBLE_CARDS.length, 151);
  assert.equal(Object.keys(CARD_META).length, 151);
  const byRarity = {};
  for (const c of MOONSHADOW_CARDS) byRarity[c.rarity] = (byRarity[c.rarity] || 0) + 1;
  assert.deepEqual(byRarity, { N: 10, R: 10, SR: 5, UR: 5 });
  assert.deepEqual(MOONSHADOW_LIMITED_CARDS.map(c => c.rarity),
    ['SR', 'SR', 'SR', 'UR', 'UR', 'UR']);
  for (const c of [...MOONSHADOW_CARDS, ...MOONSHADOW_LIMITED_CARDS]) {
    assert.equal(c.faction, 'moonshadow');
    assert.ok(resolveCard(c.cardId, 10), c.cardId);
  }
  assert.equal(CARD_MAP.moon_t01.collectible, false);
  assert.equal(CARD_MAP.moon_gsr02.playablePhase, 'day');
  assert.equal(CARD_MAP.moon_gur03.playablePhase, 'night');
});

test('phase48: 昼夜自然切替は2ラウンドごと・任意切替で残り2に戻る', () => {
  const b = battle({ hand: ['moon_n09'] });
  assert.equal(b.moon.phase, 'day');
  assert.equal(b.moon.roundsUntilSwitch, 2);
  endBoth(b);
  assert.equal(b.moon.phase, 'day');
  assert.equal(b.moon.roundsUntilSwitch, 1);
  endBoth(b);
  assert.equal(b.moon.phase, 'night');
  assert.equal(b.moon.roundsUntilSwitch, 2);
  // 任意切替（夜の訪れは夜指定＝同じ昼夜なので切替扱いにならない）
  const b2 = battle({ hand: ['moon_n09', 'moon_n10'] });
  endBoth(b2); // 残り1
  play(b2, 'moon_n10'); // 昼指定（現在も昼）
  assert.equal(b2.moon.phase, 'day');
  assert.equal(b2.moon.roundsUntilSwitch, 1, '同じ昼夜指定でカウンターは戻らない');
  play(b2, 'moon_n09'); // 夜へ任意切替
  assert.equal(b2.moon.phase, 'night');
  assert.equal(b2.moon.roundsUntilSwitch, 2, '任意切替で残り2に戻る');
});

test('phase48: 二重形態は状態変化（ダメージ・攻撃済み維持・召喚効果再発動なし）', () => {
  const b = battle({ hand: ['moon_n09'], board: ['moon_n05'] });
  const u = b.board[0][0];
  assert.deepEqual([u.atk, u.hp, u.maxHp], [2, 3, 3]);
  u.hp = 1; u.attacked = true; u.grantedKeywords.push('guard');
  const eventsBefore = b.publicEvents.length;
  play(b, 'moon_n09');
  assert.deepEqual([u.atk, u.hp, u.maxHp], [3, 1, 3], '夜3/3・ダメージ維持');
  assert.equal(u.attacked, true);
  assert.ok(b.effectiveKeywords(0, u).includes('lifesteal'));
  assert.ok(b.effectiveKeywords(0, u).includes('guard'));
  const fresh = b.publicEvents.slice(eventsBefore);
  assert.ok(!fresh.some(e => e.type === 'summon' && e.cardId === 'moon_n05'));
  assert.ok(fresh.some(e => e.type === 'unit_transformed'));
});

test('phase48: 昼夜限定カードは使用可否が昼夜で変わる', () => {
  const day = battle({ hand: ['moon_gsr02', 'moon_gur03'] });
  const legalDay = day.legalActions(0).filter(a => a.type === 'play')
    .map(a => day.hand[0][a.handIndex]);
  assert.ok(legalDay.includes('moon_gsr02'));
  assert.ok(!legalDay.includes('moon_gur03'));
  const night = battle({ hand: ['moon_gsr02', 'moon_gur03'],
    moon: { phase: 'night' } });
  const legalNight = night.legalActions(0).filter(a => a.type === 'play')
    .map(a => night.hand[0][a.handIndex]);
  assert.ok(!legalNight.includes('moon_gsr02'));
  assert.ok(legalNight.includes('moon_gur03'));
});

test('phase48: 自傷回数と累計・血晶獲得上限・通常被ダメージでは獲得なし', () => {
  const b = battle({ hand: ['moon_n04', 'moon_r07', 'moon_n07'],
    enemyBoard: ['moon_n01'] });
  const hp0 = b.hp[0];
  play(b, 'moon_n04'); // 自傷2
  assert.equal(b.hp[0], hp0 - 2);
  assert.deepEqual([b.moon.selfHarmCount[0], b.moon.selfHarmDamage[0]], [1, 2]);
  assert.equal(b.moon.bloodCrystal[0], 2);
  play(b, 'moon_r07'); // 自傷2・2ドロー
  assert.deepEqual([b.moon.selfHarmCount[0], b.moon.selfHarmDamage[0]], [2, 4]);
  assert.equal(b.moon.bloodCrystal[0], 3);
  const target = b.board[1][0];
  play(b, 'moon_n07', { side: 1, uid: target.uid }); // 自傷1
  assert.deepEqual([b.moon.selfHarmCount[0], b.moon.selfHarmDamage[0]], [3, 5]);
  assert.equal(b.moon.bloodCrystal[0], 4, '1ターン獲得上限3（初期1+3）');
  // 4回目の自傷では血晶は増えない
  b.hand[0].push('moon_n04');
  play(b, 'moon_n04');
  assert.equal(b.moon.selfHarmCount[0], 4);
  assert.equal(b.moon.bloodCrystal[0], 4);
  // 通常の敵攻撃では血晶・自傷は増えない
  const b2 = battle({ board: [], enemyBoard: ['moon_n04'] });
  b2.board[1][0].attacked = false;
  b2.board[1][0].summonedTurn = 0;
  b2.current = 1;
  const bc = b2.moon.bloodCrystal[0];
  b2.apply({ type: 'attack', uid: b2.board[1][0].uid,
    target: { kind: 'leader', side: 0 } });
  assert.equal(b2.moon.bloodCrystal[0], bc);
  assert.equal(b2.moon.selfHarmCount[0], 0);
});

test('phase48: 吸血は実際に与えたダメージ分のみ回復（過剰分なし）', () => {
  const b = battle({ board: ['moon_n03'], moon: { phase: 'night' } });
  b.hp[0] = b.maxHp[0] - 5;
  const u = b.board[0][0];
  u.attacked = false; u.summonedTurn = 0;
  b.apply({ type: 'attack', uid: u.uid, target: { kind: 'leader', side: 1 } });
  assert.equal(b.hp[0], b.maxHp[0] - 4, '1ダメージ分回復');
  assert.equal(b.moon.bloodCrystal[0], 2, '吸血発生で血晶+1');
  // 残HP1の敵フォロワーへ3攻撃しても回復は1
  const b2 = battle({ board: ['moon_r01'], enemyBoard: ['moon_n01'],
    moon: { phase: 'night' } });
  b2.hp[0] = b2.maxHp[0] - 5;
  const atk = b2.board[0][0];
  atk.attacked = false; atk.summonedTurn = 0;
  assert.equal(atk.atk, 4);
  b2.board[1][0].hp = 1;
  b2.apply({ type: 'attack', uid: atk.uid,
    target: { kind: 'unit', side: 1, uid: b2.board[1][0].uid } });
  assert.equal(b2.hp[0], b2.maxHp[0] - 4, '過剰ダメージ分は回復しない');
});

test('phase48: 夜の経過ターン数は自分のターン中1回まで', () => {
  const b = battle({ hand: ['moon_n09', 'moon_n10', 'moon_n09'] });
  assert.equal(b.moon.nightTurns[0], 0);
  play(b, 'moon_n09'); // 自ターン中に夜
  assert.equal(b.moon.nightTurns[0], 1);
  play(b, 'moon_n10'); // 昼へ
  play(b, 'moon_n09'); // 再び夜（同一ターン）
  assert.equal(b.moon.nightTurns[0], 1, '同一ターン最大1回');
  endBoth(b); // 敵ターン（夜）→ 次の自ターン開始時も夜
  assert.equal(b.moon.nightTurns[0], 2);
});

test('phase48: 血晶消費（SR05全消費・R04・リーダースキル）', () => {
  const b = battle({ hand: ['moon_sr05'], enemyBoard: ['moon_n01', 'moon_n02'],
    moon: { bloodCrystal: [3, 1] } });
  play(b, 'moon_sr05');
  assert.equal(b.moon.bloodCrystal[0], 0);
  assert.ok(b.board[1].every(u => u.hp <= 0) || b.board[1].length === 0,
    '3回×2ダメージで処理');
  // 血晶なし・ゲージなしは1体に2ダメージ
  const b2 = battle({ hand: ['moon_sr05'], enemyBoard: ['moon_n06'],
    leaderId: 'traveler' });
  assert.equal(b2.moon.bloodCrystal[0], null);
  play(b2, 'moon_sr05');
  assert.equal(b2.board[1][0].hp, 2);
  // R04 ゲージなしは2回復
  const b3 = battle({ hand: ['moon_r04'], leaderId: 'traveler' });
  b3.hp[0] -= 5;
  play(b3, 'moon_r04');
  assert.equal(b3.hp[0], b3.maxHp[0] - 3);
  // Phase 55 リーダースキル4種選択式: 昼夜の境界は血晶1で切替
  const b4 = battle({ moon: { bloodCrystal: [3, 1] } });
  const skill = b4.legalActions(0).find(a => a.type === 'leaderSkill' &&
    a.skillId === 'day-night-boundary');
  assert.ok(skill);
  b4.apply(skill);
  assert.equal(b4.moon.bloodCrystal[0], 2);
  assert.equal(b4.moon.phase, 'night');
  // 血晶0ではどのスキルも使えない
  const b5 = battle({ moon: { bloodCrystal: [0, 1] } });
  assert.ok(!b5.legalActions(0).some(a => a.type === 'leaderSkill'));
});

test('phase48: 血の契約は同名重複不可・異なる契約は同時保持', () => {
  const b = battle({ hand: ['moon_r09', 'moon_r09', 'moon_sr04'] });
  play(b, 'moon_r09');
  // 同名の付与のみスペルは既存仕様どおり使用不可（重複付与しない）
  const dupIndex = b.hand[0].indexOf('moon_r09');
  assert.ok(!b.legalActions(0).some(a => a.type === 'play' &&
    a.handIndex === dupIndex));
  assert.equal(b.leaderAuras[0].filter(a => a.id === 'undying-contract').length, 1);
  play(b, 'moon_sr04');
  assert.equal(b.leaderAuras[0].length, 2);
  // ターン終了時回復
  b.hp[0] -= 5;
  const hp = b.hp[0];
  b.apply({ type: 'endTurn' });
  assert.equal(b.hp[0], hp + 1);
});

test('phase48: UR03自傷累計で攻撃力再計算・疾走・夜防壁貫通', () => {
  const b = battle({ hand: ['moon_ur03', 'moon_n04', 'moon_n04'] });
  play(b, 'moon_ur03'); // 自傷3（1回）
  const u = b.board[0].find(x => x.cardId === 'moon_ur03');
  assert.equal(u.atk, 5, '基礎3+自傷1回×2');
  play(b, 'moon_n04');
  assert.equal(u.atk, 7);
  play(b, 'moon_n04');
  assert.equal(u.atk, 9);
  assert.ok(b.effectiveKeywords(0, u).includes('rush'), '自傷3回で疾走');
  assert.ok(!b.effectiveKeywords(0, u).includes('guardPierce'));
  b._setDayNight('night', 'test');
  assert.ok(b.effectiveKeywords(0, u).includes('guardPierce'), '夜は防壁貫通');
  // 保存・復元で二重加算しない
  const restored = Battle.deserialize(b.serialize());
  assert.equal(restored.board[0].find(x => x.cardId === 'moon_ur03').atk, 9);
});

test('phase48: UR01昼夜選択・UR04自然切替停止・GSR01夜累計ダメージ', () => {
  const b = battle({ hand: ['moon_ur01'] });
  const actions = b.legalActions(0).filter(a => a.type === 'play');
  assert.equal(actions.length, 2);
  play(b, 'moon_ur01', { dayNight: 'night' });
  assert.equal(b.moon.phase, 'night');
  const u = b.board[0].find(x => x.cardId === 'moon_ur01');
  // Phase 55「二つの血統」: 昼に召喚した時点で+0/+1（夜選択後も維持）
  assert.deepEqual([u.atk, u.hp], [7, 7]);
  assert.ok(b.effectiveKeywords(0, u).includes('rush'));
  assert.ok(b.effectiveKeywords(0, u).includes('lifesteal'));

  const b2 = battle({ hand: ['moon_ur04'], board: ['moon_n01'],
    enemyBoard: ['moon_n01'] });
  play(b2, 'moon_ur04');
  assert.equal(b2.moon.phase, 'night');
  assert.ok(b2.moon.naturalStoppedUntil);
  endBoth(b2); endBoth(b2);
  assert.equal(b2.moon.phase, 'night', '停止中は自然切替しない');

  const b3 = battle({ hand: ['moon_gsr01'], enemyBoard: ['moon_n06'],
    moon: { nightTurns: [4, 0] } });
  const enemyHp = b3.hp[1];
  play(b3, 'moon_gsr01');
  assert.equal(b3.hp[1], enemyHp - 4);
  assert.equal(b3.board[1].length, 0, '敵フォロワーにも4ダメージ');
});

test('phase48: GUR01昼墓地重複召喚・夜最大2体破壊 / GSR02盤面埋め', () => {
  const b = battle({ hand: ['moon_gur01'],
    graveyard: ['moon_n01', 'moon_n03', 'moon_r02'] });
  play(b, 'moon_gur01');
  assert.equal(b.board[0].length, 3, '本体+2体');
  assert.equal(b.graveyard[0].length, 3, '墓地は消費しない');
  const summoned = b.board[0].filter(u => u.cardId !== 'moon_gur01');
  assert.ok(summoned.every(u => u.generated && !u.deckOrigin));
  assert.ok(summoned.every(u =>
    b.effectiveKeywords(0, u).includes('guard')));
  // 保存則検証を通る
  Battle.deserialize(b.serialize());

  const night = battle({ hand: ['moon_gur01'],
    enemyBoard: ['moon_n01', 'moon_n02', 'moon_n03'],
    moon: { phase: 'night' } });
  const targets = night.board[1].slice(0, 2)
    .map(u => ({ side: 1, uid: u.uid }));
  play(night, 'moon_gur01', { targets });
  assert.equal(night.board[1].length, 1);

  const b2 = battle({ hand: ['moon_gsr02'], board: ['moon_n01'] });
  b2.hp[0] -= 5;
  play(b2, 'moon_gsr02');
  assert.equal(b2.board[0].length, 5);
  assert.equal(b2.board[0].filter(u => u.cardId === 'moon_t01').length, 4);
  assert.ok(b2.board[0].every(u => u.maxHp >= 4), '味方全体+0/+2');
  Battle.deserialize(b2.serialize());
});

test('phase48: SR01昼夜召喚・SR03切替ドロー・GUR02契約+自傷+全体', () => {
  const b = battle({ hand: ['moon_sr01'] });
  play(b, 'moon_sr01');
  b.apply({ type: 'endTurn' });
  assert.ok(b.board[0].some(u => u.cardId === 'moon_n05'), '昼は王都の使用人');
  const night = battle({ hand: ['moon_sr01'], moon: { phase: 'night' } });
  play(night, 'moon_sr01');
  night.apply({ type: 'endTurn' });
  assert.equal(night.board[0].filter(u => u.cardId === 'moon_n03').length, 2,
    '夜は紅月のコウモリ2体');

  const b2 = battle({ hand: ['moon_sr03', 'moon_n09'] });
  play(b2, 'moon_sr03'); // 登場時切替（夜へ）
  assert.equal(b2.moon.phase, 'night');
  const handBefore = b2.hand[0].length;
  play(b2, 'moon_n09'); // 同じ夜指定＝切替なし・ドローはカード自体の1枚
  assert.equal(b2.hand[0].length, handBefore, '-1+1で不変');
  b2.hand[0].push('moon_n10');
  const hand2 = b2.hand[0].length;
  play(b2, 'moon_n10'); // 昼へ切替→魔女で1ドロー
  assert.equal(b2.hand[0].length, hand2, '-1+魔女ドロー1');

  const b3 = battle({ hand: ['moon_gur02'], enemyBoard: ['moon_n06'] });
  const hp0 = b3.hp[0];
  play(b3, 'moon_gur02');
  assert.equal(b3.hp[0], hp0 - 3, '付与後自傷3');
  assert.ok(b3.leaderAuras[0].some(a => a.kind === 'bloodCalamity'));
  assert.equal(b3.board[1].length, 0, '割り振り3+全体3で破壊');
});

test('phase48: 敵8種・ルート3-3-1-3-1・マップ検証・報酬は月影のみ', () => {
  assert.equal(MOONSHADOW_ENEMIES.length, 8);
  for (const e of MOONSHADOW_ENEMIES) {
    // Phase 54: 最終ボスのみ確定仕様で25枚・限定カード含むボス専用デッキ
    const isBoss = e.enemyId === 'roselia-final-boss';
    assert.equal(e.deck.length, isBoss ? 25 : 20, e.enemyId);
    for (const id of e.deck) {
      const c = CARD_MAP[id];
      assert.ok(c && !c.token &&
        (isBoss || c.acquisition !== 'limited-gacha'), id);
      assert.ok(['moonshadow', 'neutral'].includes(c.faction), id);
    }
  }
  assert.equal(ENEMY_MAP['roselia-final-boss'].awakening.forceDayNight, 'night');
  for (let seed = 1; seed <= 20; seed++) {
    const route = generateMoonshadowRoute(seed);
    assert.ok(validateMoonshadowRoute(route).ok);
    assert.equal(enumerateMoonshadowRoutes(route).length, 27);
    const map = generateMap(seed, 'moonshadow');
    const check = validateConstellationMap(map);
    assert.ok(check.ok, check.errors.join('; '));
  }
  const rng = new PythonRandom(3);
  for (const kind of ['normal', 'elite', 'midboss', 'finalboss', 'chest']) {
    const cards = drawRewards(kind, rng, { country: 'moonshadow' });
    for (const id of cards)
      assert.equal(CARD_MAP[id].faction, 'moonshadow', `${kind}:${id}`);
  }
  assert.equal(MOONSHADOW_REWARD_POOL.length, 30);
});

test('phase48: 限定ガチャ構造（未開催・SR3%UR1%・通常報酬混入なし）', () => {
  const g = GACHA_MASTERS.find(x => x.gachaId === 'limited-moonshadow');
  assert.ok(g);
  assert.equal(g.active, false, '一般公開は正式承認後のため未開催');
  assert.deepEqual(g.rates, { N: 70, R: 26, SR: 3, UR: 1 });
  assert.equal(g.poolCardIds.length, 26);
  const limited = g.poolCardIds.filter(id =>
    CARD_MAP[id].acquisition === 'limited-gacha');
  assert.equal(limited.length, 6);
  for (const id of limited)
    assert.ok(!MOONSHADOW_REWARD_POOL.some(c => c.cardId === id));
});

test('phase48: 国定義・解放条件・プロフィール移行・旧セーブ互換', () => {
  const country = COUNTRIES.find(c => c.countryId === 'moonshadow');
  assert.ok(country.playable);
  assert.deepEqual(country.unlockRequires,
    { countryId: 'magic', difficulty: 'normal', clears: 1 });
  const profile = createProfile();
  assert.ok(profile.countryProgress.moonshadow);
  assert.ok(profile.difficultyProgress.moonshadow);
  assert.ok(profile.constellation.moonshadow);
  assert.ok(profile.leaderProgress.roselia);
  const raw = serializeProfile(profile);
  const restored = deserializeProfile(raw);
  assert.equal(restored.countryProgress.moonshadow.normal.clears, 0);
  // 旧セーブ相当（月影項目なし）から補完できる
  const old = createProfile();
  delete old.countryProgress.moonshadow;
  delete old.difficultyProgress.moonshadow;
  delete old.constellation.moonshadow;
  delete old.leaderProgress.roselia;
  ensureProfileFields(old);
  assert.ok(old.countryProgress.moonshadow);
  serializeProfile(old);
  // 解放前進捗の捏造は拒否
  const bad = createProfile();
  bad.countryProgress.moonshadow.normal.clears = 1;
  bad.countryProgress.moonshadow.normal.firstClear = true;
  bad.unlockedLeaders.push('roselia');
  assert.throws(() => serializeProfile(bad), /moonshadow progress/);
});

test('phase48: 戦闘保存・復元（昼夜/変身/付与/自傷/夜累計）・改変拒否', () => {
  const b = battle({ hand: ['moon_n09'], board: ['moon_n05'],
    moon: { phase: 'night', roundsUntilSwitch: 1,
      selfHarmCount: [2, 1], selfHarmDamage: [5, 2],
      nightTurns: [3, 2], bloodCrystal: [4, 2],
      auras: [{ side: 0, auraId: 'undying-contract',
        kind: 'healAtTurnEnd', sourceCardId: 'moon_r09' }] } });
  const restored = Battle.deserialize(b.serialize());
  assert.deepEqual(restored.moon, b.moon);
  assert.equal(restored.board[0][0].formPhase, 'night');
  assert.equal(restored.leaderAuras[0].length, 1);
  const tampered = b.serialize();
  tampered.moon.phase = 'twilight';
  assert.throws(() => Battle.deserialize(tampered), /moon\.phase/);
  const tampered2 = b.serialize();
  tampered2.moon.bloodCrystal[0] = 99;
  assert.throws(() => Battle.deserialize(tampered2), /moon\.bloodCrystal/);
  // 旧戦闘セーブ（moonなし）は補完
  const oldSave = b.serialize();
  delete oldSave.moon;
  delete oldSave.config.dayNight;
  const oldRestored = Battle.deserialize(oldSave);
  assert.equal(oldRestored.moon.phase, 'day');
});

test('phase48: 既存2か国は昼夜無効のまま（回帰）', () => {
  const profile = createProfile();
  const toyDeck = profile.deck;
  const b = new Battle({ seed: 1, shuffle: false,
    decks: [toyDeck, toyDeck],
    leaders: [resolveLeader('traveler', 1), resolveLeader('traveler', 1)],
    deckSizes: [25, 25], maxCopies: 3 });
  assert.equal(b.dayNightEnabled, false);
  assert.equal(b.observation(0).dayNight, null);
  b.mulligan([]);
  const restored = Battle.deserialize(b.serialize());
  assert.equal(restored.dayNightEnabled, false);
});

test('phase48: AIが月影戦闘を完走し、自傷致死を避ける評価', () => {
  const profile = createProfile();
  grantMoonshadowCards(profile);
  const deck = ['moon_n01','moon_n01','moon_n02','moon_n03','moon_n04',
    'moon_n05','moon_n05','moon_n06','moon_n07','moon_n08','moon_n09',
    'moon_n10','moon_r01','moon_r02','moon_r03','moon_r04','moon_r05',
    'moon_r06','moon_r07','moon_r08','moon_r09','moon_r10','moon_sr01',
    'moon_sr03','moon_sr05'];
  const results = runAiBattles(profile, 'moonshadow-masked-count', 5,
    { seed: 11, leaderId: 'roselia', leaderLevel: 30, deck });
  assert.equal(results.playerWins + results.enemyWins + results.draws, 5);
  const run = simulateMoonshadowRun(profile,
    { seed: 3, policy: 'balance', leaderId: 'roselia',
      leaderLevel: 30, deck });
  assert.equal(run.structure, '3-3-1-3-1');
  assert.ok(run.steps.length >= 1);
  // 自傷致死カードのスコアは強く負
  const b = battle({ hand: ['moon_n04'] });
  b.hp[0] = 2;
  const action = b.legalActions(0).find(a => a.type === 'play');
  assert.ok(scoreAction(b.observation(0), action, 'balanced') < -100);
});

test('phase48: ロゼリア成長・最終ボス覚醒で強制夜', () => {
  // Phase 55確定能力: 初期HP30・血晶初期1最大5・4種選択式
  const lv1 = resolveLeader('roselia', 1);
  assert.equal(lv1.maxHp, 30);
  assert.equal(lv1.bloodCrystal.initial, 1);
  assert.equal(lv1.bloodCrystal.max, 5);
  assert.equal(lv1.actives.length, 4);
  const lv30 = resolveLeader('roselia', 30);
  assert.ok(lv30.maxHp > lv1.maxHp);
  // 覚醒: Phase 54確定仕様でHP16以下（通常HP32の半分）で夜へ
  const b = battle({ board: ['moon_n04'] });
  assert.equal(b.moon.phase, 'day');
  b.hp[1] = 16;
  b._maybeEnemyAwakening();
  assert.equal(b.moon.phase, 'night');
});
