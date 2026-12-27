// おもちゃの国カード4種素材統合（2026-12-20）: カード絵・立ち絵・原本・おもちゃ箱演出
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cardUiArt, cardArt, assetInventory } from '../src/data/assets.js';
import { CARD_MAP, getCard } from '../src/data/cards.js';
import { createBattle } from '../src/engine/engine.js';
import { SPELL_VFX_DEFS } from '../src/data/animation-defs.js';
import { planAnimationSteps } from '../src/ui/animation-manager.js';

const root = new URL('..', import.meta.url).pathname;
const sha = f => createHash('sha256').update(readFileSync(root + f)).digest('hex');
const TOY4 = {
  toy_u01: ['積み木の兵士', 'unit', 1, 2, 1, []],
  toy_u02: ['ぬいぐるみの番人', 'unit', 2, 1, 3, ['guard']],
  toy_u03: ['ぜんまい人形', 'unit', 2, 2, 1, []],
  toy_s01: ['おもちゃ箱', 'spell', 2, null, null, []],
};
const started = () => {
  const b = createBattle({ seed: 7, shuffle: false });
  b.apply({ type: 'mulligan', indices: [] });
  return b;
};
const unit = (b, cardId) => {
  const c = getCard(cardId);
  return { uid: b.nextUid++, cardId, atk: c.atk, hp: c.hp, maxHp: c.hp,
    keywords: [...c.keywords], attacked: false, summonedTurn: 0,
    token: !!c.token, deckOrigin: !c.token, generated: !!c.token };
};
const planFrom = (b, from) =>
  planAnimationSteps(b.publicEvents.slice(from), { cardInfo: id => getCard(id) });

test('おもちゃ4種はマスター無変更でカード絵を持ち、ユニット3種は専用立ち絵を持つ', () => {
  for (const [id, [name, kind, cost, atk, hp, kw]] of Object.entries(TOY4)) {
    const c = CARD_MAP[id];
    assert.deepEqual([c.name, c.kind, c.rarity, c.cost, c.atk, c.hp, c.keywords],
      [name, kind, 'N', cost, atk, hp, kw], id);
    const art = cardUiArt(id);
    assert.equal(art.file, `assets/cards/art/${id}.png`, id);
    assert.equal(art.status, 'provisional', id);
    assert.ok(existsSync(root + art.file), art.file);
    if (kind === 'unit') {
      const standee = cardArt(id);
      assert.equal(standee.file, `assets/units/${id}.png`, id);
      assert.equal(standee.status, 'provisional', id);
      assert.ok(existsSync(root + standee.file), standee.file);
      assert.notEqual(standee.file, art.file, id);
      // 透過PNG（RGBA）であること
      const buf = readFileSync(root + standee.file);
      assert.equal(buf[25], 6, id);
    }
  }
  // toy_u02 はクマ兵士仮割り当てから専用立ち絵へ置換。
  // 2026-12-20 守護者 toy_u08 も専用立ち絵へ置換。クマ兵士素材と
  // 小型ぬいぐるみ toy_t02 の割り当ては維持。
  assert.notEqual(cardArt('toy_u02').file, 'assets/enemies/plush_bear_soldier_v1.png');
  assert.equal(cardArt('toy_u08').file, 'assets/units/toy_u08.png');
  assert.equal(cardArt('toy_t02').file, 'assets/enemies/plush_bear_soldier_v1.png');
  assert.ok(existsSync(root + 'assets/enemies/plush_bear_soldier_v1.png'));
  assert.ok(cardArt('toy_u03').displayScale > 1); // 細身の等身合わせ（表示専用）
});

test('原本7点が改変されず保持されマニフェストと一致する', () => {
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.toy_cards_20261220;
  assert.ok(section, 'toy_cards_20261220');
  assert.equal(section.status, 'provisional');
  assert.equal(section.assets.length, 14); // カード絵4＋立ち絵3＋原本7
  for (const a of section.assets) {
    assert.ok(existsSync(root + a.file), a.file);
    assert.equal(sha(a.file), a.sha256, a.file);
  }
  const inv = assetInventory();
  for (const id of Object.keys(TOY4))
    assert.ok(inv.some(r => r.assetId === `card-ui.art.${id}` && r.status === 'provisional'), id);
  for (const id of ['toy_u01', 'toy_u02', 'toy_u03'])
    assert.ok(inv.some(r => r.assetId === `card.${id}` && r.file === `assets/units/${id}.png`), id);
});

test('おもちゃ箱は小型人形2体に箱演出が付き、満杯不発では成功演出なし', () => {
  assert.equal(SPELL_VFX_DEFS.toy_s01.motif, 'toy-box');
  assert.ok(SPELL_VFX_DEFS.toy_s01.duration >= 300 &&
    SPELL_VFX_DEFS.toy_s01.duration <= 500);
  // 通常: 小型人形2体が順に登場
  let b = started();
  b.board[0] = [unit(b, 'neu_u02')];
  b.hand[0] = ['toy_s01']; b.mana[0] = 8;
  let from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0, target: null });
  assert.deepEqual(b.board[0].map(u => u.cardId), ['neu_u02', 'toy_t01', 'toy_t01']);
  const steps = planFrom(b, from).filter(s => s.kind === 'token-summon');
  assert.equal(steps.length, 2);
  assert.ok(steps.every(s => s.motif === 'toy-box' && s.cardId === 'toy_s01'));
  assert.ok(steps[0].duration >= 300 && steps[0].duration <= 500);
  assert.ok(steps[1].duration < steps[0].duration); // 2体目は圧縮
  assert.ok(steps[0].vfx.includes('gold_sparkles'));
  // 満杯: 不発のみで箱の成功演出は出ない
  b = started();
  b.board[0] = ['neu_u02', 'neu_u06', 'neu_u03', 'neu_u04', 'neu_u05']
    .map(id => unit(b, id));
  b.hand[0] = ['toy_s01']; b.mana[0] = 8;
  from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0, target: null });
  assert.equal(b.board[0].length, 5);
  const fizzleSteps = planFrom(b, from);
  assert.ok(!fizzleSteps.some(s => s.motif === 'toy-box'));
  assert.ok(fizzleSteps.some(s => s.kind === 'fizzle'));
  // ぜんまい人形の破壊時トークンには箱演出を付けない
  const deathSteps = planAnimationSteps([
    { seq: 0, type: 'unit_died', side: 0, cardId: 'toy_u03', uid: 1 },
    { seq: 1, type: 'summon', side: 0, cardId: 'toy_t01', uid: 2, token: true },
  ], { cardInfo: id => getCard(id) });
  const tok = deathSteps.find(s => s.kind === 'token-summon');
  assert.notEqual(tok.motif, 'toy-box');
});
