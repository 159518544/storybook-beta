// Phase 34 魔法の国新規カード3種（蓄積魔力消費・全て通常ドロップ）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAGIC_CARDS, CARD_MAP, COLLECTIBLE_CARDS } from '../src/data/cards.js';
import { resolveLeader, resolveCard } from '../src/data/growth.js';
import { createBattle, Battle } from '../src/engine/engine.js';
import { MAGIC_REWARD_POOL, CARD_META } from '../src/data/run-masters.js';
import { GACHA_MASTERS } from '../src/data/gacha-masters.js';
import { CARD_UI_ASSETS, cardArt } from '../src/data/assets.js';
import { synergyTagsOfCard } from '../src/data/deck-synergy.js';

function battle(cfg = {}) {
  const b = createBattle({ seed: 34, shuffle: false,
    decks: [Array(25).fill('neu_u01'), Array(20).fill('neu_u02')],
    leaders: [resolveLeader('magic-girl', 1),
      { leaderId: 'lost-paper-soldier', name: '迷子の紙兵', maxHp: 30,
        passive: null, active: null }],
    deckSizes: [25, 20], maxCopies: null, fusionSide: null, ...cfg });
  b.mulligan([]);
  b.mana[0] = 10;
  return b;
}
const noGauge = () => battle({ leaders: [
  { leaderId: 'traveler', name: '絵本の旅人', maxHp: 30, passive: null, active: null },
  { leaderId: 'lost-paper-soldier', name: '迷子の紙兵', maxHp: 30,
    passive: null, active: null }] });
function setHand(b, side, ids) {
  b.hand[side] = [...ids];
  b.handCardLevels[side] = ids.map(() => 1);
  b.handGenerated[side] = ids.map(() => false);
  b.handCostDelta[side] = ids.map(() => 0);
}
function addUnit(b, side, cardId, hp = null) {
  const u = b._makeUnit(side, cardId,
    { token: !!CARD_MAP[cardId].token,
      deckOrigin: !CARD_MAP[cardId].token,
      generated: !!CARD_MAP[cardId].token, source: 'test' });
  if (hp !== null) { u.hp = hp; u.maxHp = hp; }
  b.board[side].push(u);
  return u;
}
function play(b, cardId) {
  const handIndex = b.hand[0].indexOf(cardId);
  assert.ok(handIndex >= 0, `${cardId} in hand`);
  const a = b.legalActions(0)
    .find(x => x.type === 'play' && x.handIndex === handIndex);
  assert.ok(a, `legal play ${cardId}`);
  b.apply(a);
}
const endTurn = b => b.apply({ type: 'endTurn' });

test('phase34: カード定義・収集46種・全体115種・素材', () => {
  const magic = COLLECTIBLE_CARDS.filter(c => c.faction === 'magic');
  assert.equal(magic.length, 46);
  assert.equal(COLLECTIBLE_CARDS.length, 151);
  for (const r of ['N', 'R', 'SR', 'UR'])
    assert.equal(magic.filter(c => c.rarity === r).length,
      { N: 12, R: 14, SR: 13, UR: 7 }[r], r);
  assert.equal(MAGIC_CARDS.length, 35);
  const defs = { mgc_sr13: ['魔力の連弾', 'SR', 5, 'spell', null, null],
    mgc_r13: ['魔晶の守護騎士', 'R', 3, 'unit', 2, 2],
    mgc_r14: ['閃光の魔導剣士', 'R', 4, 'unit', 3, 3] };
  for (const [id, [name, rarity, cost, kind, atk, hp]] of Object.entries(defs)) {
    const c = CARD_MAP[id];
    assert.equal(c.name, name); assert.equal(c.rarity, rarity);
    assert.equal(c.cost, cost); assert.equal(c.kind, kind);
    assert.equal(c.atk, atk); assert.equal(c.hp, hp);
    assert.ok(CARD_UI_ASSETS.art[id], `${id} card art`);
  }
  assert.deepEqual(CARD_MAP.mgc_r13.keywords, ['guard']);
  assert.equal(cardArt('mgc_r13').file, 'assets/units/mgc_r13.png');
  assert.equal(cardArt('mgc_r14').file, 'assets/units/mgc_r14.png');
  // Lv成長は既存方式（スペルLv10コスト-1、ユニットLv5 HP+1・Lv10攻撃+1）
  assert.equal(resolveCard('mgc_sr13', 10).cost, 4);
  assert.equal(resolveCard('mgc_r13', 5).hp, 3);
  assert.equal(resolveCard('mgc_r13', 10).atk, 3);
  assert.equal(resolveCard('mgc_r14', 10).atk, 4);
  // タグ判定
  assert.ok(synergyTagsOfCard('mgc_sr13').includes('destroy'));
  assert.ok(synergyTagsOfCard('mgc_r13').includes('guard'));
  assert.ok(synergyTagsOfCard('mgc_r13').includes('buff'));
  assert.ok(synergyTagsOfCard('mgc_r14').includes('rush'));
  assert.ok(!synergyTagsOfCard('mgc_sr13').includes('chain')); // 魔力消費は連鎖タグ外
});

test('phase34: 全て通常ドロップ（報酬プール入り・ガチャ限定ではない）', () => {
  const pool = MAGIC_REWARD_POOL.map(c => c.cardId);
  assert.equal(pool.length, 34);
  for (const id of ['mgc_sr13', 'mgc_r13', 'mgc_r14']) {
    assert.ok(pool.includes(id), id);
    assert.notEqual(CARD_META[id].acquisition, 'limited-gacha', id);
    assert.equal(CARD_MAP[id].limitedGachaId, undefined, id);
  }
  const gacha = GACHA_MASTERS.find(g => g.gachaId === 'limited-magic');
  assert.ok(!gacha.poolCardIds.includes('mgc_sr13')); // SR枠は限定のみ
  // R通常枠は既存R（mgc_r12等）と同様に排出対象
  assert.ok(gacha.poolCardIds.includes('mgc_r13'));
  assert.ok(gacha.poolCardIds.includes('mgc_r14'));
});

test('phase34: 魔力の連弾は召喚順にHP分まで割り振り余りはリーダーへ行かない', () => {
  const b = battle();
  const u1 = addUnit(b, 1, 'neu_u02', 3);
  const u2 = addUnit(b, 1, 'neu_u02', 4);
  const u3 = addUnit(b, 1, 'neu_u02', 5);
  b.magic[0].power = 5;
  setHand(b, 0, ['mgc_sr13']);
  const hpBefore = b.hp[1];
  play(b, 'mgc_sr13');
  assert.equal(b.magic[0].power, 0);
  assert.equal(b.hp[1], hpBefore); // 余りなし・リーダー無傷
  assert.ok(!b.board[1].includes(u1));
  assert.ok(!b.board[1].includes(u2));
  assert.equal(u3.hp, 2); // 10ダメージを3/4/3で割り振り
  const dmg = b.publicEvents.filter(e => e.type === 'damage' &&
    e.sourceCardId === 'mgc_sr13');
  assert.deepEqual(dmg.map(e => e.amount), [3, 4, 3]);
});

test('phase34: 魔力の連弾は余りダメージを捨て、魔力0・ゲージなしでは不発だが使用可', () => {
  const b = battle();
  const u = addUnit(b, 1, 'neu_u02', 2);
  b.magic[0].power = 5; // 合計10、対象HP2のみ
  setHand(b, 0, ['mgc_sr13']);
  const hpBefore = b.hp[1];
  play(b, 'mgc_sr13');
  assert.equal(b.magic[0].power, 0);
  assert.ok(!b.board[1].includes(u));
  assert.equal(b.hp[1], hpBefore); // 余り8は敵リーダーへ行かない
  // 魔力0
  const b2 = battle();
  const v = addUnit(b2, 1, 'neu_u02', 5);
  b2.magic[0].power = 0;
  setHand(b2, 0, ['mgc_sr13']);
  play(b2, 'mgc_sr13'); // 使用自体は可能
  // スペル使用パッシブ「魔導の探求」で+1された魔力も含め消費する（既存の解決順）
  assert.equal(b2.magic[0].power, 0);
  assert.equal(v.hp, 3);
  // ゲージなしリーダー
  const b3 = noGauge();
  const w = addUnit(b3, 1, 'neu_u02', 5);
  assert.equal(b3.magic[0].power, null);
  setHand(b3, 0, ['mgc_sr13']);
  play(b3, 'mgc_sr13');
  assert.equal(w.hp, 5);
});

test('phase34: 魔晶の守護騎士はターン終了時に魔力全消費で+0/+X', () => {
  const b = battle();
  setHand(b, 0, ['mgc_r13']);
  play(b, 'mgc_r13');
  const u = b.board[0].find(x => x.cardId === 'mgc_r13');
  assert.ok(b.hasKeyword(0, u, 'guard'));
  b.magic[0].power = 4;
  endTurn(b);
  assert.equal(b.magic[0].power, 0);
  assert.equal(u.hp, 6); assert.equal(u.maxHp, 6); assert.equal(u.atk, 2);
  // 魔力0では不発（敵ターン終了→自ターン終了）
  endTurn(b);
  const hp = u.hp;
  b.magic[0].power = 0;
  endTurn(b);
  assert.equal(u.hp, hp);
});

test('phase34: 魔晶の守護騎士はゲージなしリーダーでは強化されない', () => {
  const b = noGauge();
  setHand(b, 0, ['mgc_r13']);
  play(b, 'mgc_r13');
  const u = b.board[0].find(x => x.cardId === 'mgc_r13');
  endTurn(b);
  assert.equal(u.hp, 2); assert.equal(u.maxHp, 2);
});

test('phase34: 閃光の魔導剣士は魔力2以上で自動消費し+2/+0・疾走', () => {
  const b = battle();
  b.magic[0].power = 3;
  setHand(b, 0, ['mgc_r14']);
  play(b, 'mgc_r14');
  const u = b.board[0].find(x => x.cardId === 'mgc_r14');
  assert.equal(b.magic[0].power, 1);
  assert.equal(u.atk, 5); assert.equal(u.hp, 3);
  assert.ok(b.hasKeyword(0, u, 'rush'));
  assert.ok(b.canAttack(u, 0)); // 召喚ターンに攻撃可能
  // ちょうど2でも発動
  const b2 = battle();
  b2.magic[0].power = 2;
  setHand(b2, 0, ['mgc_r14']);
  play(b2, 'mgc_r14');
  assert.equal(b2.magic[0].power, 0);
  assert.equal(b2.board[0][0].atk, 5);
});

test('phase34: 閃光の魔導剣士は魔力不足・ゲージなしでは3/3のまま', () => {
  const b = battle();
  b.magic[0].power = 1;
  setHand(b, 0, ['mgc_r14']);
  play(b, 'mgc_r14');
  const u = b.board[0].find(x => x.cardId === 'mgc_r14');
  assert.equal(b.magic[0].power, 1); // 消費しない
  assert.equal(u.atk, 3);
  assert.ok(!b.hasKeyword(0, u, 'rush'));
  const b2 = noGauge();
  setHand(b2, 0, ['mgc_r14']);
  play(b2, 'mgc_r14');
  assert.equal(b2.board[0][0].atk, 3);
  assert.ok(!b2.hasKeyword(0, b2.board[0][0], 'rush'));
});

test('phase34: 保存復元（疾走付与・強化後HP・魔力）', async () => {
  const { createDevProfile, buildCustomBattleState } =
    await import('../src/dev/dev-core.js');
  const p = createDevProfile('rich');
  const state = buildCustomBattleState(p, 'lost-paper-soldier', {
    leaderId: 'magic-girl',
    player: { hand: ['mgc_r14', 'mgc_r13'],
      deck: Array(20).fill('mgc_n01'), board: [], graveyard: [], destroyed: 0 },
    enemy: { hand: [], deck: Array(20).fill('neu_u02'),
      board: ['neu_u02'], graveyard: [], destroyed: 0 },
    magic: { player: { power: 5, chain: 0 } }, seed: 34 });
  const b = Battle.deserialize(state);
  b.mana[0] = 10; b.maxMana[0] = 10;
  play(b, 'mgc_r14'); // 魔力5→3、5/3疾走
  play(b, 'mgc_r13');
  endTurn(b); // 守護騎士が魔力3消費→+0/+3
  for (let sd = 0; sd < 2; sd++) {
    b.maxMana[sd] = Math.min(10, b.ownTurns[sd]);
    b.mana[sd] = Math.min(b.mana[sd], b.maxMana[sd]);
  }
  const restored = Battle.deserialize(b.serialize());
  const sword = restored.board[0].find(x => x.cardId === 'mgc_r14');
  const knight = restored.board[0].find(x => x.cardId === 'mgc_r13');
  assert.equal(sword.atk, 5);
  assert.ok(restored.hasKeyword(0, sword, 'rush'));
  assert.equal(knight.hp, 5); assert.equal(knight.maxHp, 5);
  assert.equal(restored.magic[0].power, 0);
});

test('phase34: 版表示と素材マニフェスト', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  const manifest = JSON.parse(readFileSync(
    new URL('../assets/asset_manifest.json', import.meta.url), 'utf8'));
  const entry = manifest.phase34_magic_card_art_20261225;
  assert.ok(entry);
  assert.equal(entry.status, 'provisional');
  assert.deepEqual(Object.keys(entry.cards).sort(),
    ['mgc_r13', 'mgc_r14', 'mgc_sr13']);
  assert.deepEqual(entry.units.map(u => u.cardId).sort(),
    ['mgc_r13', 'mgc_r14']);
});
