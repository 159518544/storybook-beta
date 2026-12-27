// 玩具職人・ぬいぐるみの守護者素材統合（2026-12-20）: カード絵・立ち絵・原本・中ボス表示
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cardUiArt, cardArt, assetInventory, characterAssetFile } from '../src/data/assets.js';
import { CARD_MAP, getCard } from '../src/data/cards.js';
import { createBattle } from '../src/engine/engine.js';

const root = new URL('..', import.meta.url).pathname;
const sha = f => createHash('sha256').update(readFileSync(root + f)).digest('hex');
const EXPECTED = {
  toy_u05: ['玩具職人', 'R', 3, 2, 3, []],
  toy_u08: ['ぬいぐるみの守護者', 'SR', 5, 2, 6, ['guard']],
};
const started = () => {
  const b = createBattle({ seed: 7, shuffle: false });
  b.apply({ type: 'mulligan', indices: [] });
  return b;
};
const unit = (b, cardId, over = {}) => {
  const c = getCard(cardId);
  return { uid: b.nextUid++, cardId, atk: c.atk, hp: c.hp, maxHp: c.hp,
    keywords: [...c.keywords], attacked: false, summonedTurn: 0,
    token: !!c.token, deckOrigin: !c.token, generated: !!c.token, ...over };
};

test('玩具職人・守護者はマスター無変更でカード絵と専用立ち絵を持つ', () => {
  for (const [id, [name, rarity, cost, atk, hp, kw]] of Object.entries(EXPECTED)) {
    const c = CARD_MAP[id];
    assert.deepEqual([c.name, c.kind, c.faction, c.rarity, c.cost, c.atk, c.hp, c.keywords],
      [name, 'unit', 'toy', rarity, cost, atk, hp, kw], id);
    const art = cardUiArt(id);
    assert.equal(art.file, `assets/cards/art/${id}.png`, id);
    assert.equal(art.status, 'provisional', id);
    assert.ok(existsSync(root + art.file), art.file);
    const standee = cardArt(id);
    assert.equal(standee.file, `assets/units/${id}.png`, id);
    assert.equal(standee.status, 'provisional', id);
    assert.notEqual(standee.file, art.file, id);
    const buf = readFileSync(root + standee.file);
    assert.equal(buf[25], 6, `${id} 透過PNG(RGBA)`);
  }
  assert.ok(cardArt('toy_u05').displayScale > 1); // 等身合わせ（表示専用）
  // 中ボス表示も新守護者。小型ぬいぐるみはクマ兵士のまま、素材も保持。
  assert.equal(characterAssetFile('plush-guardian'), 'assets/units/toy_u08.png');
  assert.equal(cardArt('toy_t02').file, 'assets/enemies/plush_bear_soldier_v1.png');
  assert.ok(existsSync(root + 'assets/enemies/plush_bear_soldier_v1.png'));
});

test('原本4点が改変されず保持されマニフェストと一致する', () => {
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.craftsman_guardian_20261220;
  assert.ok(section, 'craftsman_guardian_20261220');
  assert.equal(section.status, 'provisional');
  assert.equal(section.assets.length, 8); // カード絵2＋立ち絵2＋原本4
  for (const a of section.assets) {
    assert.ok(existsSync(root + a.file), a.file);
    assert.equal(sha(a.file), a.sha256, a.file);
  }
  const inv = assetInventory();
  for (const id of Object.keys(EXPECTED)) {
    assert.ok(inv.some(r => r.assetId === `card-ui.art.${id}` && r.status === 'provisional'), id);
    assert.ok(inv.some(r => r.assetId === `card.${id}` && r.file === `assets/units/${id}.png`), id);
  }
});

test('玩具職人のターン終了生成と守護者の破壊時生成は実効果どおり', () => {
  // 職人＋味方2体（計3体）でターン終了時に小型人形1体
  let b = started();
  b.board[0] = [unit(b, 'toy_u05'), unit(b, 'neu_u02'), unit(b, 'neu_u06')];
  b.hand[0] = [];
  b.apply({ type: 'endTurn' });
  assert.deepEqual(b.board[0].map(u => u.cardId),
    ['toy_u05', 'neu_u02', 'neu_u06', 'toy_t01']);
  // 味方2体のみでは生成しない
  b = started();
  b.board[0] = [unit(b, 'toy_u05'), unit(b, 'neu_u02')];
  b.hand[0] = [];
  b.apply({ type: 'endTurn' });
  assert.equal(b.board[0].length, 2);
  // 守護者が破壊されると小型ぬいぐるみ2体
  b = started();
  b.board[0] = [unit(b, 'toy_u08', { hp: 1, summonedTurn: -1 })];
  b.board[1] = [unit(b, 'neu_u02', { atk: 6, hp: 6, maxHp: 6 })];
  b.hand[0] = [];
  b.apply({ type: 'attack', uid: b.board[0][0].uid,
    target: { kind: 'unit', uid: b.board[1][0].uid } });
  assert.deepEqual(b.board[0].map(u => u.cardId), ['toy_t02', 'toy_t02']);
});
