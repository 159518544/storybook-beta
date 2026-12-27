// Phase 17 魔法の国基盤引継ぎ・不具合修正の回帰テスト。
// ①勝敗確定後の効果発動 ②世界改変の儀式 ③禁書の欠片処理順序
// ④複数詠唱の勝敗判定 ⑤ターン上限時の共通終了処理
// 追加: 禁忌の解呪（連鎖3以上＋敵魔法陣で詠唱なしでも使用可能）
// 全42種（38＋生成4）の個別確認、DEV拡張、各行動後の保存・復元。
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAGIC_CARDS, MAGIC_LIMITED_CARDS, MAGIC_TOKEN_CARDS,
  CARD_MAP, COLLECTIBLE_CARDS } from '../src/data/cards.js';
import { resolveCard, resolveLeader } from '../src/data/growth.js';
import { Battle, createBattle } from '../src/engine/engine.js';
import { chooseAction } from '../src/ai/rule-agent.js';
import { createDevProfile, grantMagicCards, buildCustomBattleState,
  simulateGacha, runAiBattles } from '../src/dev/dev-core.js';
import { createProfile, deserializeProfile, serializeProfile }
  from '../src/run/run.js';

const ALL_MAGIC = [...MAGIC_CARDS, ...MAGIC_LIMITED_CARDS];
function battle(cfg = {}) {
  const b = createBattle({ seed: 17, shuffle: false,
    decks: [Array(25).fill('neu_u01'), Array(20).fill('neu_u02')],
    leaders: [resolveLeader('magic-girl', 1),
      { leaderId: 'lost-paper-soldier', name: '迷子の紙兵', maxHp: 14,
        passive: null, active: null }],
    deckSizes: [25, 20], maxCopies: null, fusionSide: null, ...cfg });
  b.mulligan([]);
  b.mana[0] = 8;
  return b;
}
function setHand(b, side, ids) {
  b.hand[side] = [...ids];
  b.handCardLevels[side] = ids.map(() => 1);
  b.handGenerated[side] = ids.map(() => false);
  b.handCostDelta[side] = ids.map(() => 0);
}
function addUnit(b, side, cardId) {
  const u = b._makeUnit(side, cardId,
    { token: !!CARD_MAP[cardId].token,
      deckOrigin: !CARD_MAP[cardId].token,
      generated: !!CARD_MAP[cardId].token, source: 'test' });
  b.board[side].push(u);
  return u;
}
function play(b, cardId, pred = null) {
  const handIndex = b.hand[0].indexOf(cardId);
  assert.ok(handIndex >= 0, `${cardId} in hand`);
  const acts = b.legalActions(0)
    .filter(a => a.type === 'play' && a.handIndex === handIndex);
  assert.ok(acts.length, `legal play ${cardId}`);
  const a = pred ? acts.find(pred) : acts[0];
  assert.ok(a, `target for ${cardId}`);
  b.apply(a);
}
const roundTrip = b => {
  for (let s = 0; s < 2; s++) {
    b.maxMana[s] = Math.min(8, b.ownTurns[s]);
    b.mana[s] = Math.min(b.mana[s], b.maxMana[s]);
  }
  return Battle.deserialize(b.serialize());
};

test('Phase17-① 知識の魔法陣ドローで敗北確定後、回復スペルは解決されない', () => {
  const b = battle();
  b.magic[0].circles = [{ circleId: 'knowledge', level: 2 }];
  b.deck[0] = []; b.deckCardLevels[0] = []; b.deckGenerated[0] = [];
  b.hp[0] = 1;
  setHand(b, 0, ['neu_s04']); // 癒しのしおり: リーダーHP4回復
  play(b, b.hand[0][0]);
  assert.equal(b.winner, 1);
  assert.equal(b.phase, 'finished');
  assert.ok(b.hp[0] <= 0, `hp stays <=0 (${b.hp[0]})`);
  assert.deepEqual(b.magic[0].circles, []);
  // 保存検証エラーにならない（山札を空にした分は保存則対象外のため
  // ここでは winner/hp 整合と終了状態のみ確認）
});

test('Phase17-①b 勝敗確定後は効果・回復で状態が変わらない', () => {
  const b = battle();
  b.hp[1] = 2;
  setHand(b, 0, ['mgc_n07']); // 魔力の矢: 敵リーダー対象可
  play(b, 'mgc_n07', a => a.target?.kind === 'leader');
  assert.equal(b.winner, 0);
  const hp = [...b.hp];
  b._healLeader(1, 10, 'test');
  assert.deepEqual(b.hp, hp);
});

test('Phase17-② 世界改変の儀式は敵ユニット不在でも使用でき独立効果が発動', () => {
  const b = battle();
  b.magic[0].circles = [{ circleId: 'flame', level: 1 }];
  b.magic[0].chanting = [{ uid: 9001, cardId: 'mgc_n10', level: 1,
    generated: false, remaining: 2, order: 1, chainAtStart: 0 }];
  b.nextChantOrder = 2;
  b.hp[0] = 20;
  setHand(b, 0, ['mgc_ur05']);
  assert.equal(b.board[1].length, 0);
  play(b, 'mgc_ur05'); // 敵不在でも合法
  assert.equal(b.hp[0], 23); // 詠唱即時発動（回復3）
  assert.equal(b.magic[0].circles[0].level, 2); // 魔法陣強化
  assert.equal(b.magic[0].chanting.length, 0);
});

test('Phase17-③ 禁書の欠片: ドロー後に選択、引いた/高コストも選択可能', () => {
  // 連鎖2（1+追加1）では閾値3未満で選択は発生しない
  const b = battle();
  addUnit(b, 0, 'mgc_sr02');
  setHand(b, 0, ['mgc_sr08']);
  play(b, 'mgc_sr08');
  assert.equal(b.magic[0].chain, 2);
  assert.equal(b.pendingChoice, null);
  // 保存則を守る局面: 連鎖1から使用し 1+1+追加1=3 で判定
  const p = createDevProfile('rich');
  const state = buildCustomBattleState(p, 'lost-paper-soldier', {
    leaderId: 'magic-girl',
    player: { hand: ['mgc_sr08'],
      deck: [...Array(18).fill('mgc_n01'), 'mgc_ur04', 'mgc_n05'],
      board: ['mgc_sr02'], graveyard: [], destroyed: 0 },
    enemy: { hand: [], deck: Array(20).fill('neu_u02'),
      board: [], graveyard: [], destroyed: 0 },
    magic: { player: { power: 3, chain: 1 } },
    seed: 3 });
  const b2 = Battle.deserialize(state);
  b2.mana[0] = 2; // ur04(6)は現在マナで使用不可でも選択可能
  play(b2, 'mgc_sr08');
  assert.equal(b2.magic[0].chain, 3); // 追加連鎖含む実際の連鎖数
  assert.equal(b2.pendingChoice?.kind, 'reduceHandSpell');
  const idx = b2.hand[0].indexOf('mgc_ur04'); // 引いたカード
  assert.ok(idx >= 0);
  const choices = b2.legalActions(0);
  assert.ok(choices.every(a => a.type === 'chooseHand'));
  assert.ok(choices.some(a => a.handIndex === idx));
  const restored = roundTrip(b2);
  assert.equal(restored.pendingChoice.kind, 'reduceHandSpell');
  restored.apply({ type: 'chooseHand', handIndex: idx });
  assert.equal(restored.effectiveCost(0, 'mgc_ur04', 1, idx), 5);
  assert.equal(restored.pendingChoice, null);
});

test('Phase17-④ 複数詠唱は開始順・各解決後に勝敗判定し後続を止める', () => {
  const b = battle();
  b.hp[1] = 5;
  b.magic[0].chanting = [
    { uid: 9101, cardId: 'mgc_ur04', level: 1, generated: false,
      remaining: 1, order: 1, chainAtStart: 0 }, // 敵全体8+リーダー6
    { uid: 9102, cardId: 'mgc_n10', level: 1, generated: false,
      remaining: 1, order: 2, chainAtStart: 0 }, // 回復3（発動しないはず）
  ];
  b.nextChantOrder = 3;
  b.hp[0] = 20;
  b._turnStartChants(0);
  assert.equal(b.winner, 0);
  assert.equal(b.hp[0], 20); // 後続の回復詠唱は発動していない
  assert.equal(b.magic[0].chanting.length, 0); // 未完了は墓地へ
  assert.ok(b.graveyard[0].includes('mgc_n10'));
});

test('Phase17-⑤ ターン上限引き分けでも共通終了処理で保存・復元できる', () => {
  const b = battle();
  b.magic[0].circles = [{ circleId: 'knowledge', level: 1 }];
  b.magic[0].chanting = [{ uid: 9201, cardId: 'mgc_n11', level: 1,
    generated: false, remaining: 1, order: 1, chainAtStart: 0 }];
  b.nextChantOrder = 2; b.nextUid = 10000;
  // 詠唱カード分をデッキ構成へ含めるため山札から1枚減らす代わりに
  // 保存則は deserialize で確認するので、デッキの1枚を詠唱扱いにする
  b.deck[0].pop(); b.deckCardLevels[0].pop(); b.deckGenerated[0].pop();
  b.config.decks[0] = [...b.config.decks[0].slice(0, 24), 'mgc_n11'];
  b.playerTurns = 80; b.ownTurns = [40, 40];
  b._startTurn(1);
  assert.equal(b.winner, 'draw');
  assert.equal(b.phase, 'finished');
  assert.deepEqual(b.magic[0].circles, []);
  assert.equal(b.magic[0].chanting.length, 0);
  assert.equal(b.leaderAuras[0].length, 0);
  const restored = roundTrip(b);
  assert.equal(restored.winner, 'draw');
});

test('Phase17-追加 禁忌の解呪は連鎖3以上+敵魔法陣で詠唱なしでも使用可能', () => {
  const b = battle();
  b.magic[1].circles = [{ circleId: 'flame', level: 1 }];
  b.magic[0].chain = 2; // 使用で3になる
  setHand(b, 0, ['mgc_sr04']);
  play(b, 'mgc_sr04');
  assert.deepEqual(b.magic[1].circles, []);
  // 連鎖不足＋詠唱なし＋魔法陣ありでは使用不可
  const b2 = battle();
  b2.magic[1].circles = [{ circleId: 'flame', level: 1 }];
  setHand(b2, 0, ['mgc_sr04']);
  const idx = b2.hand[0].indexOf('mgc_sr04');
  assert.ok(!b2.legalActions(0).some(a =>
    a.type === 'play' && a.handIndex === idx));
  // 追加連鎖込みで到達する場合も使用可能
  const b3 = battle();
  addUnit(b3, 0, 'mgc_sr02');
  b3.magic[1].circles = [{ circleId: 'healing', level: 2 }];
  b3.magic[0].chain = 1;
  setHand(b3, 0, ['mgc_sr04']);
  play(b3, 'mgc_sr04'); // 1+1+追加1=3
  assert.deepEqual(b3.magic[1].circles, []);
});

test('Phase17 全42種＋Phase21生成1種: 定義・Lv解決・効果定義・仮素材・入手経路', () => {
  assert.equal(ALL_MAGIC.length, 46);
  assert.equal(MAGIC_TOKEN_CARDS.length, 7); // Phase24 世界改変の詠唱mgc_t06追加
  for (const c of [...ALL_MAGIC, ...MAGIC_TOKEN_CARDS]) {
    assert.ok(c.name && c.text !== undefined, c.cardId);
    assert.equal(c.faction, 'magic');
    assert.equal(c.provisionalArt, true, c.cardId);
    for (const lv of [1, 5, 10]) {
      const r = resolveCard(c.cardId, lv);
      // 生成専用トークンはLv成長対象外（Lv1固定）
      assert.equal(r.level, c.token ? 1 : lv);
      assert.ok(r.cost >= 0);
    }
    for (const e of c.effects) assert.ok(e.trigger && e.effect, c.cardId);
  }
  assert.equal(COLLECTIBLE_CARDS.length, 151);
  // 限定10種は限定ガチャのみ、通常28種は現行プール外
  for (const c of MAGIC_LIMITED_CARDS)
    assert.equal(c.limitedGachaId, 'limited-magic');
  for (const c of ALL_MAGIC) assert.equal(c.drawPool, false);
});

test('Phase17 全38種が合法手として使用可能（対象を用意した局面）', () => {
  for (const c of ALL_MAGIC) {
    const b = battle();
    b.magic[0].circles = [{ circleId: 'flame', level: 1 }];
    b.magic[0].power = 5;
    b.magic[0].chain = 3;
    b.magic[1].circles = [{ circleId: 'healing', level: 1 }];
    b.magic[0].chanting = [{ uid: 9301, cardId: 'mgc_n10', level: 1,
      generated: false, remaining: 2, order: 1, chainAtStart: 0 }];
    b.magic[1].chanting = [{ uid: 9302, cardId: 'mgc_n11', level: 1,
      generated: false, remaining: 2, order: 2, chainAtStart: 0 }];
    b.nextChantOrder = 3;
    addUnit(b, 1, 'neu_u07');
    addUnit(b, 0, 'neu_u01');
    setHand(b, 0, [c.cardId, 'mgc_n05']);
    b.mana[0] = 8;
    const acts = b.legalActions(0)
      .filter(a => a.type === 'play' && a.handIndex === 0);
    assert.ok(acts.length, `${c.cardId} ${c.name} legal`);
    b.apply(acts[0]);
    if (b.pendingChoice) {
      const choices = b.legalActions(0);
      assert.ok(choices.length, `${c.cardId} pending choices`);
      b.apply(choices[0]);
    }
  }
});

test('Phase17 DEV: 魔法カード付与・魔法状態自由設定・限定ガチャ検証', () => {
  const p = createDevProfile('new');
  grantMagicCards(p, 3);
  for (const c of ALL_MAGIC) {
    assert.ok(p.unlockedCards.includes(c.cardId), c.cardId);
    assert.equal(p.ownedCardCounts[c.cardId], 3);
  }
  const state = buildCustomBattleState(p, 'lost-paper-soldier', {
    leaderId: 'magic-girl', leaderLevel: 30,
    enemyLeaderId: 'magic-girl',
    player: { hand: ['mgc_n05'], deck: Array(20).fill('mgc_n01'),
      board: [], graveyard: [], destroyed: 0 },
    enemy: { hand: ['mgc_n05'], deck: Array(20).fill('mgc_n02'),
      board: [], graveyard: [], destroyed: 0 },
    magic: {
      player: { power: 4, chain: 2,
        circle: { circleId: 'knowledge', level: 2 },
        chanting: [{ cardId: 'mgc_n11', remaining: 1 }] },
      enemy: { power: 3, chain: 1,
        circle: { circleId: 'flame', level: 1 },
        chanting: [{ cardId: 'mgc_r10', remaining: 2 }] },
    },
    seed: 5 });
  const b = Battle.deserialize(state);
  assert.equal(b.leaders[0].leaderId, 'magic-girl');
  assert.equal(b.magic[0].power, 4);
  assert.equal(b.magic[0].chain, 2);
  assert.equal(b.magic[0].circles[0].circleId, 'knowledge');
  assert.equal(b.magic[0].chanting[0].cardId, 'mgc_n11');
  assert.equal(b.magic[1].circles[0].circleId, 'flame');
  assert.equal(b.magic[1].chanting[0].remaining, 2);
  const sim = simulateGacha('limited-magic', 10000, 1);
  assert.ok(sim.byRarity.SR.rate > 1 && sim.byRarity.SR.rate < 6);
  assert.ok(Object.keys(sim.byCard).every(id => id.startsWith('mgc_')));
});

test('Phase17 AI連続戦闘（魔法デッキ）と各行動後の保存・復元', () => {
  const p = createDevProfile('rich');
  const deck = ALL_MAGIC.slice(0, 25).map(c => c.cardId);
  const r = runAiBattles(p, 'lost-paper-soldier', 20,
    { seed: 100, leaderId: 'magic-girl', enemyLeaderId: 'magic-girl',
      deck, enemyDeck: deck });
  assert.equal(r.playerWins + r.enemyWins + r.draws, 20);
  // 各行動後 serialize→deserialize（魔法デッキ1戦）
  const b = battle({ decks: [deck, deck], deckSizes: [25, 25],
    leaders: [resolveLeader('magic-girl', 10),
      resolveLeader('magic-girl', 10)] });
  let guard = 0;
  while (b.winner === null && guard++ < 2000) {
    const side = b.current;
    const a = chooseAction(b.observation(side), b.legalActions(side),
      'balanced');
    assert.ok(a, 'AI action exists');
    b.apply(a);
    const restored = roundTrip(b);
    assert.equal(restored.winner, b.winner);
    assert.deepEqual(restored.hp, b.hp);
  }
  assert.notEqual(b.winner, null);
});

test('Phase17 旧セーブ互換: magicなし戦闘・プロフィール往復', () => {
  const b = battle();
  b.mana[0] = b.maxMana[0];
  const data = b.serialize();
  delete data.magic; delete data.nextChantOrder; delete data.handCostDelta;
  const restored = Battle.deserialize(data);
  assert.ok(Array.isArray(restored.magic));
  assert.equal(restored.magic[0].power, 1); // 魔法リーダー初期魔力
  const p = createProfile();
  const raw = serializeProfile(p);
  const back = deserializeProfile(raw);
  assert.ok(back);
});
