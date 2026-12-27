// 旅の魔法使い・星灯の騎士・忘れられた玩具の王素材統合（2026-12-20）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cardUiArt, cardArt, assetInventory } from '../src/data/assets.js';
import { CARD_MAP, CARDS, getCard } from '../src/data/cards.js';
import { createBattle } from '../src/engine/engine.js';

const root = new URL('..', import.meta.url).pathname;
const sha = f => createHash('sha256').update(readFileSync(root + f)).digest('hex');
const EXPECTED = {
  neu_u08: ['旅の魔法使い', 'neutral', 'R', 5, 3, 4, []],
  neu_u09: ['星灯の騎士', 'neutral', 'SR', 6, 5, 6, ['guard']],
  toy_u07: ['忘れられた玩具の王', 'toy', 'UR', 7, 5, 6, ['guard']],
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
    token: false, ...over };
};

test('3種はマスター無変更でカード絵と専用立ち絵を持つ', () => {
  for (const [id, [name, faction, rarity, cost, atk, hp, kw]] of Object.entries(EXPECTED)) {
    const c = CARD_MAP[id];
    assert.deepEqual([c.name, c.kind, c.faction, c.rarity, c.cost, c.atk, c.hp, c.keywords],
      [name, 'unit', faction, rarity, cost, atk, hp, kw], id);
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
  assert.ok(cardArt('neu_u08').displayScale > 1);
  assert.ok(cardArt('neu_u09').displayScale > 1);
  // Beta0.2収集50種（新規24種は仮素材含む）
  const collectible = CARDS.filter(c => c.collectible);
  assert.equal(collectible.length, 151); // Phase10限定7＋Phase12限定12＋Phase17魔法38追加
  for (const c of collectible) {
    const art = cardUiArt(c.cardId);
    assert.ok(art.file || art.icon, c.cardId); // Beta0.2新規は仮アイコン
    if (!c.provisionalArt) assert.ok(art.file, c.cardId);
  }
  // 王カットインはカード絵参照（新絵へ自動切替）
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  const ci = app.indexOf("case 'cutin'");
  const cutin = app.slice(ci, app.indexOf("case 'draw'", ci));
  assert.ok(cutin.includes('cardUiArt(step.cardId)'), 'カットインはカード絵を使う');
});

test('原本5点が改変されず保持されマニフェストと一致する', () => {
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.mage_knight_king_20261220;
  assert.ok(section, 'mage_knight_king_20261220');
  assert.equal(section.status, 'provisional');
  assert.equal(section.assets.length, 11); // カード絵3＋立ち絵3＋原本5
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

test('魔法使い登場バフ・騎士回復・王累計と破壊時生成は実効果どおり', () => {
  // 魔法使い: 他味方全体+1攻撃（自身は対象外）
  let b = started();
  b.board[0] = [unit(b, 'neu_u02'), unit(b, 'neu_u06')];
  b.hand[0] = ['neu_u08']; b.mana[0] = 8; b.maxMana[0] = 8;
  b.apply({ type: 'play', handIndex: 0, target: null });
  const mage = b.board[0].find(u => u.cardId === 'neu_u08');
  assert.equal(mage.atk, 3);
  assert.equal(b.board[0].find(u => u.cardId === 'neu_u02').atk, 4);
  assert.equal(b.board[0].find(u => u.cardId === 'neu_u06').atk, 2);
  // 騎士: 登場時リーダー3回復（上限で止まる）
  b = started();
  b.hp[0] = b.maxHp[0] - 5;
  b.hand[0] = ['neu_u09']; b.mana[0] = 8; b.maxMana[0] = 8;
  b.apply({ type: 'play', handIndex: 0, target: null });
  assert.equal(b.hp[0], b.maxHp[0] - 2);
  // 王: 破壊累計4で+2/+2、破壊時小型人形3体
  b = started();
  b.destroyedCount[0] = 4;
  b.hand[0] = ['toy_u07']; b.mana[0] = 8; b.maxMana[0] = 8;
  b.apply({ type: 'play', handIndex: 0, target: null });
  const king = b.board[0].find(u => u.cardId === 'toy_u07');
  assert.deepEqual([king.atk, king.hp], [7, 8]);
  king.hp = 1; king.summonedTurn = -1;
  b.board[1] = [unit(b, 'neu_u02', { atk: 6, hp: 6, maxHp: 6 })];
  b.hand[0] = [];
  b.apply({ type: 'attack', uid: king.uid,
    target: { kind: 'unit', uid: b.board[1][0].uid } });
  assert.deepEqual(b.board[0].map(u => u.cardId),
    ['toy_t01', 'toy_t01', 'toy_t01']);
});
