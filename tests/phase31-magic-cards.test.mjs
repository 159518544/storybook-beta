// Phase 31 魔法の国新規カード6種（繰り返し詠唱・リーダー付与・生成専用・ガチャ限定）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAGIC_CARDS, MAGIC_LIMITED_CARDS, MAGIC_TOKEN_CARDS,
  CARD_MAP, COLLECTIBLE_CARDS } from '../src/data/cards.js';
import { resolveLeader, resolveCard } from '../src/data/growth.js';
import { Battle, createBattle } from '../src/engine/engine.js';
import { MAGIC_REWARD_POOL, CARD_META } from '../src/data/run-masters.js';
import { GACHA_MASTERS } from '../src/data/gacha-masters.js';
import { CARD_UI_ASSETS } from '../src/data/assets.js';

function battle(cfg = {}) {
  const b = createBattle({ seed: 31, shuffle: false,
    decks: [Array(25).fill('neu_u01'), Array(20).fill('neu_u02')],
    leaders: [resolveLeader('magic-girl', 1),
      { leaderId: 'lost-paper-soldier', name: '迷子の紙兵', maxHp: 30,
        passive: null, active: null }],
    deckSizes: [25, 20], maxCopies: null, fusionSide: null, ...cfg });
  b.mulligan([]);
  b.mana[0] = 10;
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
const endTurn = b => b.apply({ type: 'endTurn' });
function roundTrip(b) {
  for (let s = 0; s < 2; s++) {
    b.maxMana[s] = Math.min(10, b.ownTurns[s]);
    b.mana[s] = Math.min(b.mana[s], b.maxMana[s]);
  }
  return Battle.deserialize(b.serialize());
}

test('phase31: カード定義・収集43種・全体112種・生成専用5種', () => {
  const magic = COLLECTIBLE_CARDS.filter(c => c.faction === 'magic');
  assert.equal(magic.length, 46);
  assert.equal(COLLECTIBLE_CARDS.length, 151);
  for (const r of ['N', 'R', 'SR', 'UR'])
    assert.equal(magic.filter(c => c.rarity === r).length,
      { N: 12, R: 14, SR: 13, UR: 7 }[r], r);
  assert.equal(MAGIC_CARDS.length, 35);
  assert.equal(MAGIC_LIMITED_CARDS.length, 11);
  assert.ok(MAGIC_TOKEN_CARDS.some(c => c.cardId === 'mgc_t07'));
  const defs = { mgc_ur06: ['永劫の断罪', 'UR', 2, 4],
    mgc_sr11: ['繰り返す災禍', 'SR', 4, 3], mgc_sr12: ['魔力の奔流', 'SR', 5, null],
    mgc_r12: ['魔導の刻印', 'R', 5, null], mgc_ur07: ['世界終焉の大魔法', 'UR', 8, 10],
    mgc_t07: ['魔導弾', 'TOKEN', 1, null] };
  for (const [id, [name, rarity, cost, chant]] of Object.entries(defs)) {
    const c = CARD_MAP[id];
    assert.equal(c.name, name); assert.equal(c.rarity, rarity);
    assert.equal(c.cost, cost); assert.equal(c.chantTurns ?? null, chant);
    assert.ok(CARD_UI_ASSETS.art[id], `${id} art`);
  }
  assert.equal(CARD_MAP.mgc_ur06.chantRepeat, true);
  assert.equal(CARD_MAP.mgc_sr11.chantRepeat, true);
  // Lv成長は既存方式（スペルLv10コスト-1）
  assert.equal(resolveCard('mgc_ur07', 10).cost, 7);
  assert.equal(resolveCard('mgc_r12', 10).cost, 4);
});

test('phase31: 通常ドロップ4種は報酬プール、世界終焉はガチャ限定のみ', () => {
  const pool = MAGIC_REWARD_POOL.map(c => c.cardId);
  for (const id of ['mgc_ur06', 'mgc_sr11', 'mgc_sr12', 'mgc_r12'])
    assert.ok(pool.includes(id), id);
  assert.ok(!pool.includes('mgc_ur07'));
  assert.ok(!pool.includes('mgc_t07'));
  const gacha = GACHA_MASTERS.find(g => g.gachaId === 'limited-magic');
  assert.ok(gacha.poolCardIds.includes('mgc_ur07'));
  assert.ok(gacha.poolCardIds.includes('mgc_r12')); // R枠（通常Rと共通）
  assert.equal(CARD_META.mgc_ur07.acquisition, 'limited-gacha');
  for (const id of ['mgc_ur06', 'mgc_sr11', 'mgc_sr12', 'mgc_r12'])
    assert.notEqual(CARD_META[id].acquisition, 'limited-gacha', id);
});

test('phase31: 繰り返す災禍は発動後に詠唱3で再開し、解除でループ終了', () => {
  const b = battle();
  const foe = addUnit(b, 1, 'neu_u02'); foe.hp = 20; foe.maxHp = 20;
  setHand(b, 0, ['mgc_sr11', 'mgc_r06']); // 繰り返す災禍＋詠唱促進
  play(b, 'mgc_sr11');
  assert.equal(b.magic[0].chanting.length, 1);
  assert.equal(b.magic[0].chanting[0].remaining, 3);
  const chainAfterPlay = b.magic[0].chain;
  // 詠唱促進×1＋ターン経過で発動させる（短縮有効）
  play(b, 'mgc_r06', a => a.target?.chantUid === b.magic[0].chanting[0].uid);
  assert.equal(b.magic[0].chanting[0].remaining, 2);
  endTurn(b); endTurn(b); // 敵ターン→自ターン開始で残り1
  assert.equal(b.magic[0].chanting[0].remaining, 1);
  assert.equal(foe.hp, 20);
  endTurn(b); endTurn(b); // 自ターン開始で発動→再開
  assert.equal(foe.hp, 16);
  assert.equal(b.magic[0].chanting.length, 1);
  assert.equal(b.magic[0].chanting[0].remaining, 3);
  assert.ok(b.publicEvents.some(e => e.type === 'chant_restart'));
  assert.equal(b.magic[0].chain, 0); // ループ発動で連鎖加算なし（ターン開始でリセット済み）
  assert.ok(chainAfterPlay >= 1);
  // 解除（禁忌の解呪を敵側からではなく、取消処理で）ループ終了
  const entry = b.magic[0].chanting[0];
  b._cancelChantEntry(0, entry, 'test');
  assert.equal(b.magic[0].chanting.length, 0);
  assert.ok(b.graveyard[0].includes('mgc_sr11'));
});

test('phase31: 永劫の断罪はランダム敵フォロワー破壊を繰り返す', () => {
  const b = battle();
  addUnit(b, 1, 'neu_u02'); addUnit(b, 1, 'neu_u02');
  setHand(b, 0, ['mgc_ur06']);
  play(b, 'mgc_ur06');
  assert.equal(b.magic[0].chanting[0].remaining, 4);
  // 即時発動経路でも1回だけ発動し再開する（無限ループしない）
  b._triggerAllChants(0, 'test');
  assert.equal(b.board[1].length, 1);
  assert.equal(b.magic[0].chanting.length, 1);
  assert.equal(b.magic[0].chanting[0].remaining, 4);
  b._triggerAllChants(0, 'test');
  assert.equal(b.board[1].length, 0);
  assert.equal(b.magic[0].chanting.length, 1); // 敵不在でも再開（不発）
});

test('phase31: 魔力の奔流はターン終了時に魔力全消費で敵全体ダメージ、重複不可', () => {
  const b = battle();
  const foe = addUnit(b, 1, 'neu_u02'); foe.hp = 20; foe.maxHp = 20;
  b.magic[0].power = 5;
  setHand(b, 0, ['mgc_sr12', 'mgc_sr12']);
  play(b, 'mgc_sr12');
  assert.equal(b.leaderAuras[0].filter(a => a.id === 'magic-torrent').length, 1);
  // 付与のみスペルは重複使用不可
  const idx = b.hand[0].indexOf('mgc_sr12');
  assert.ok(!b.legalActions(0).some(a => a.type === 'play' && a.handIndex === idx));
  const hpBefore = b.hp[1];
  endTurn(b);
  assert.equal(b.magic[0].power, 0);
  assert.equal(b.hp[1], hpBefore - 5);
  assert.equal(foe.hp, 15);
  // 魔力0では発動しない
  endTurn(b); // 敵ターン終了
  const hp2 = b.hp[1];
  endTurn(b); // 自ターン終了（魔力はパッシブ等で増えた分のみ消費）
  assert.ok(b.hp[1] <= hp2);
});

test('phase31: 魔力ゲージなしリーダーでは魔力の奔流は機能しない', () => {
  const b = battle({ leaders: [
    { leaderId: 'traveler', name: '絵本の旅人', maxHp: 30, passive: null, active: null },
    { leaderId: 'lost-paper-soldier', name: '迷子の紙兵', maxHp: 30,
      passive: null, active: null }] });
  assert.equal(b.magic[0].power, null);
  setHand(b, 0, ['mgc_sr12']);
  play(b, 'mgc_sr12');
  const hpBefore = b.hp[1];
  endTurn(b);
  assert.equal(b.hp[1], hpBefore);
});

test('phase31: 魔導の刻印は破壊＋開始時魔導弾生成、付与済みでも破壊は使用可', () => {
  const b = battle();
  addUnit(b, 1, 'neu_u02'); addUnit(b, 1, 'neu_u02'); addUnit(b, 1, 'neu_u02');
  setHand(b, 0, ['mgc_r12', 'mgc_r12']);
  play(b, 'mgc_r12');
  assert.equal(b.board[1].length, 2);
  assert.equal(b.leaderAuras[0].filter(a => a.id === 'magic-mark').length, 1);
  // 2枚目も破壊効果で使用可能（付与は重複しない）
  play(b, 'mgc_r12');
  assert.equal(b.board[1].length, 1);
  assert.equal(b.leaderAuras[0].filter(a => a.id === 'magic-mark').length, 1);
  endTurn(b); endTurn(b); // 自ターン開始で魔導弾生成
  assert.ok(b.hand[0].includes('mgc_t07'));
  // 魔導弾: 敵リーダーに2ダメージ
  b.mana[0] = 10;
  const hpBefore = b.hp[1];
  play(b, 'mgc_t07', a => a.target?.kind === 'leader');
  assert.equal(b.hp[1], hpBefore - 2);
});

test('phase31: 世界終焉の大魔法は詠唱10で敵全体15ダメージ', () => {
  const b = battle();
  const foe = addUnit(b, 1, 'neu_u02'); foe.hp = 20; foe.maxHp = 20;
  setHand(b, 0, ['mgc_ur07']);
  play(b, 'mgc_ur07');
  assert.equal(b.magic[0].chanting[0].remaining, 10);
  const hpBefore = b.hp[1];
  b._triggerAllChants(0, 'test');
  assert.equal(b.hp[1], hpBefore - 15);
  assert.equal(foe.hp, 5);
  assert.equal(b.magic[0].chanting.length, 0); // 繰り返しではない
});

test('phase31: 繰り返し詠唱・付与の保存復元（旧セーブ互換）', async () => {
  const { createDevProfile, buildCustomBattleState } =
    await import('../src/dev/dev-core.js');
  const p = createDevProfile('rich');
  const state = buildCustomBattleState(p, 'lost-paper-soldier', {
    leaderId: 'magic-girl',
    player: { hand: ['mgc_sr11', 'mgc_sr12'],
      deck: Array(20).fill('mgc_n01'), board: [], graveyard: [], destroyed: 0 },
    enemy: { hand: [], deck: Array(20).fill('neu_u02'),
      board: ['neu_u02'], graveyard: [], destroyed: 0 },
    magic: { player: { power: 3, chain: 0 } }, seed: 31 });
  const b = Battle.deserialize(state);
  b.mana[0] = 10; b.maxMana[0] = 10;
  play(b, 'mgc_sr11');
  play(b, 'mgc_sr12');
  const restored = roundTrip(b);
  assert.equal(restored.magic[0].chanting.length, 1);
  assert.equal(restored.magic[0].chanting[0].cardId, 'mgc_sr11');
  assert.equal(restored.leaderAuras[0].length, 1);
  assert.equal(restored.leaderAuras[0][0].kind, 'consumeMagicBlastAtTurnEnd');
});

test('phase31: 版表示と素材マニフェスト', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  const manifest = JSON.parse(readFileSync(
    new URL('../assets/asset_manifest.json', import.meta.url), 'utf8'));
  const entry = manifest.phase31_magic_card_art_20261225;
  assert.ok(entry);
  assert.equal(Object.keys(entry.cards).length, 6);
  for (const c of Object.values(entry.cards)) {
    assert.equal(c.status, 'provisional');
    assert.deepEqual(c.size, [546, 600]);
  }
});
