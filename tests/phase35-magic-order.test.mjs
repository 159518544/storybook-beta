// Phase 35 ターン終了時魔力消費の出現順優先＋AIデッキから魔晶の守護騎士除外
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COLLECTIBLE_CARDS } from '../src/data/cards.js';
import { resolveLeader } from '../src/data/growth.js';
import { createBattle, Battle } from '../src/engine/engine.js';
import { ALL_ENEMIES } from '../src/data/enemies.js';
import {
  AI_DECK_EXCLUDED_CARD_IDS, autoDeckCandidates, buildAutoDeck,
} from '../src/run/deck-builder.js';

function battle() {
  const b = createBattle({ seed: 35, shuffle: false,
    decks: [Array(25).fill('neu_u01'), Array(20).fill('neu_u02')],
    leaders: [resolveLeader('magic-girl', 1),
      { leaderId: 'lost-paper-soldier', name: '迷子の紙兵', maxHp: 30,
        passive: null, active: null }],
    deckSizes: [25, 20], maxCopies: null, fusionSide: null });
  b.mulligan([]);
  b.mana[0] = 10;
  return b;
}
function setHand(b, ids) {
  b.hand[0] = [...ids];
  b.handCardLevels[0] = ids.map(() => 1);
  b.handGenerated[0] = ids.map(() => false);
  b.handCostDelta[0] = ids.map(() => 0);
}
function play(b, cardId) {
  const handIndex = b.hand[0].indexOf(cardId);
  assert.ok(handIndex >= 0, `${cardId} in hand`);
  const a = b.legalActions(0)
    .find(x => x.type === 'play' && x.handIndex === handIndex);
  assert.ok(a, `legal play ${cardId}`);
  b.apply(a);
}
const normalizeMana = b => {
  for (let sd = 0; sd < 2; sd++) {
    b.maxMana[sd] = Math.min(10, b.ownTurns[sd]);
    b.mana[sd] = Math.min(b.mana[sd], b.maxMana[sd]);
  }
};
const knightOf = b => b.board[0].find(x => x.cardId === 'mgc_r13');
const spendSources = b => b.publicEvents
  .filter(e => e.type === 'magic_spend').map(e => e.source);

test('phase35: 守護騎士が先なら守護騎士が魔力を消費し奔流は不発', () => {
  const b = battle();
  setHand(b, ['mgc_r13', 'mgc_sr12']);
  play(b, 'mgc_r13');           // フォロワーが先
  play(b, 'mgc_sr12');          // スペル付与が後
  const enemyHp = b.hp[1];
  b.magic[0].power = 4;
  b.apply({ type: 'endTurn' });
  assert.equal(b.magic[0].power, 0);
  assert.equal(knightOf(b).hp, 6);      // +0/+4
  assert.equal(knightOf(b).maxHp, 6);
  assert.equal(b.hp[1], enemyHp);       // 奔流は残り魔力0で不発
  assert.deepEqual(spendSources(b).slice(-1), ['mgc_r13']);
});

test('phase35: 魔力の奔流が先なら奔流が魔力を消費し守護騎士は不発', () => {
  const b = battle();
  setHand(b, ['mgc_sr12', 'mgc_r13']);
  play(b, 'mgc_sr12');          // スペル付与が先
  play(b, 'mgc_r13');           // フォロワーが後
  const enemyHp = b.hp[1];
  b.magic[0].power = 4;
  b.apply({ type: 'endTurn' });
  assert.equal(b.magic[0].power, 0);
  assert.equal(b.hp[1], enemyHp - 4);   // 奔流が4ダメージ
  assert.equal(knightOf(b).hp, 2);      // 守護騎士は残り魔力0で不発
  assert.equal(knightOf(b).maxHp, 2);
  assert.deepEqual(spendSources(b).slice(-1), ['mgc_sr12']);
});

test('phase35: 守護騎士→奔流→守護騎士でも先頭が消費する', () => {
  const b = battle();
  setHand(b, ['mgc_r13', 'mgc_sr12', 'mgc_r13']);
  play(b, 'mgc_r13');
  play(b, 'mgc_sr12');
  b.mana[0] = 10;
  play(b, 'mgc_r13');
  const [first, second] = b.board[0].filter(x => x.cardId === 'mgc_r13');
  const enemyHp = b.hp[1];
  b.magic[0].power = 3;
  b.apply({ type: 'endTurn' });
  assert.equal(first.hp, 5);
  assert.equal(second.hp, 2);
  assert.equal(b.hp[1], enemyHp);
});

async function devBattle() {
  const { createDevProfile, buildCustomBattleState } =
    await import('../src/dev/dev-core.js');
  const profile = createDevProfile('rich');
  const state = buildCustomBattleState(profile, 'lost-paper-soldier', {
    leaderId: 'magic-girl',
    player: { hand: ['mgc_sr12', 'mgc_r13'],
      deck: Array(20).fill('mgc_n01'), board: [], graveyard: [], destroyed: 0 },
    enemy: { hand: [], deck: Array(20).fill('neu_u02'),
      board: ['neu_u02'], graveyard: [], destroyed: 0 },
    magic: { player: { power: 0, chain: 0 } }, seed: 35 });
  const b = Battle.deserialize(state);
  b.mana[0] = 10; b.maxMana[0] = 10;
  return b;
}

test('phase35: 出現順は保存・復元後も維持される', async () => {
  const b = await devBattle();
  play(b, 'mgc_sr12');
  play(b, 'mgc_r13');
  normalizeMana(b);
  const restored = Battle.deserialize(b.serialize());
  const enemyHp = restored.hp[1];
  restored.magic[0].power = 5;
  restored.apply({ type: 'endTurn' });
  assert.equal(restored.hp[1], enemyHp - 5); // 奔流が先のまま
  assert.equal(knightOf(restored).hp, 2);
});

test('phase35: seq未記録の旧セーブは旧解決順（フォロワー先）で移行する', async () => {
  const b = await devBattle();
  play(b, 'mgc_sr12');
  play(b, 'mgc_r13');
  normalizeMana(b);
  const data = b.serialize();
  for (const board of data.board) for (const u of board) delete u.seq;
  for (const auras of data.leaderAuras) for (const a of auras) delete a.seq;
  const restored = Battle.deserialize(data);
  const enemyHp = restored.hp[1];
  restored.magic[0].power = 4;
  restored.apply({ type: 'endTurn' });
  assert.equal(knightOf(restored).hp, 6);   // 旧仕様どおり守護騎士が先
  assert.equal(restored.hp[1], enemyHp);
});

test('phase35: AIデッキ（敵・自動構築）に魔晶の守護騎士が入らない', () => {
  assert.deepEqual(AI_DECK_EXCLUDED_CARD_IDS, ['mgc_r13']);
  for (const e of ALL_ENEMIES)
    assert.ok(!e.deck.includes('mgc_r13'), `${e.enemyId} deck`);
  const profile = {
    unlockedCards: COLLECTIBLE_CARDS.map(c => c.cardId),
    ownedCardCounts: Object.fromEntries(
      COLLECTIBLE_CARDS.map(c => [c.cardId, 3])),
    cardLevels: {},
  };
  const candidates = autoDeckCandidates(profile).map(c => c.cardId);
  assert.ok(!candidates.includes('mgc_r13'));
  assert.ok(candidates.includes('mgc_r14')); // 他の新規カードは候補のまま
  assert.ok(candidates.includes('mgc_sr13'));
  for (const themeId of [null, 'spell-synergy', 'long-cycle']) {
    const deck = buildAutoDeck(profile, { leaderId: 'magic-girl', themeId });
    assert.ok(!('mgc_r13' in deck.counts), `theme=${themeId}`);
    assert.equal(deck.total, 25);
  }
});

test('phase35: 版表示', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
});

test('phase35: 通常カード詳細は魔法陣詳細と同じ中央・手札上パネル', () => {
  const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');
  // 魔法陣・カード共通の .card-detail が手札上・幅600で定義されている
  assert.ok(css.includes('.battle-stage .card-detail,'));
  assert.ok(css.includes('bottom:calc(var(--px)*252)'));
  assert.ok(css.includes('width:calc(var(--px)*600)'));
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  // 戦闘中Dキーは小型ポップではなく中央パネル（showDetail）へ統一
  assert.ok(app.includes("if (cardEl2 && screen === 'battle') showDetail(cardEl2.dataset.cardId);"));
});
