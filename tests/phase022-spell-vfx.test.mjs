// 無属性スペル5種イラスト＋VFX素材統合（2026-12-20）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cardUiArt, VFX_ASSETS, vfxFile, assetInventory } from '../src/data/assets.js';
import { CARD_MAP, getCard } from '../src/data/cards.js';
import { createBattle } from '../src/engine/engine.js';
import { SPELL_VFX_DEFS, VFX_RECIPES } from '../src/data/animation-defs.js';
import { planAnimationSteps } from '../src/ui/animation-manager.js';

const root = new URL('..', import.meta.url).pathname;
const sha = f => createHash('sha256').update(readFileSync(root + f)).digest('hex');
const SPELL5 = {
  neu_s01: ['インクの一閃', 'N', 1, 'ink-slash'],
  neu_s02: ['ページの嵐', 'N', 4, 'page-storm'],
  neu_s03: ['星の加護', 'N', 2, 'star-blessing'],
  neu_s05: ['次のページ', 'N', 3, 'next-page'],
  neu_s06: ['余白への退避', 'R', 3, 'margin-vanish'],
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
    token: false, source: null, ...over };
};
const planFrom = (b, from) =>
  planAnimationSteps(b.publicEvents.slice(from), { cardInfo: id => getCard(id) });

test('スペル5種はマスター無変更でprovisionalカード絵を持ち、neu_s04不変', () => {
  for (const [id, [name, rarity, cost]] of Object.entries(SPELL5)) {
    const c = CARD_MAP[id];
    assert.deepEqual([c.name, c.kind, c.rarity, c.cost, c.atk, c.hp],
      [name, 'spell', rarity, cost, null, null], id);
    const art = cardUiArt(id);
    assert.equal(art.file, `assets/cards/art/${id}.png`, id);
    assert.equal(art.status, 'provisional', id);
    assert.ok(existsSync(root + art.file), art.file);
  }
  assert.equal(sha('assets/cards/art/neu_s04.png'),
    '96a17117c70b34ab716243f50d1a88d28eb40ed831e23fdfa640f4eb4ea642ab');
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  for (const section of ['neutral_spells_20261220', 'vfx_20261220']) {
    assert.equal(manifest[section].status, 'provisional', section);
    for (const a of manifest[section].assets) {
      assert.ok(existsSync(root + a.file), a.file);
      assert.equal(sha(a.file), a.sha256, a.file);
    }
  }
});

test('VFX12点がマニフェスト登録され512透過PNGとして存在する', () => {
  assert.equal(Object.keys(VFX_ASSETS).length, 12);
  for (const [id, v] of Object.entries(VFX_ASSETS)) {
    assert.equal(v.file, `assets/vfx/${id}.png`, id);
    assert.equal(v.status, 'provisional', id);
    assert.equal(vfxFile(id), v.file);
    const buf = readFileSync(root + v.file);
    assert.equal(buf.readUInt32BE(16), 512, id); // IHDR width
    assert.equal(buf.readUInt32BE(20), 512, id); // IHDR height
    assert.equal(buf[25], 6, id); // color type RGBA
  }
  const inv = assetInventory();
  assert.equal(inv.filter(r => r.assetId.startsWith('vfx.')).length, 12);
  for (const recipe of [...Object.values(VFX_RECIPES),
    ...Object.values(SPELL_VFX_DEFS).map(d => d.vfx)])
    for (const id of recipe) assert.ok(VFX_ASSETS[id], id);
});

test('スペル5種の使用演出は0.3〜0.5秒で実効果に一致する', () => {
  for (const [id, [, , , motif]] of Object.entries(SPELL5)) {
    assert.equal(SPELL_VFX_DEFS[id].motif, motif, id);
    assert.ok(SPELL_VFX_DEFS[id].duration >= 300 &&
      SPELL_VFX_DEFS[id].duration <= 500, id);
  }
  // インク: 単体2ダメージ
  let b = started();
  b.board[1] = [unit(b, 'neu_u07')]; b.hand[0] = ['neu_s01']; b.mana[0] = 8;
  let from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0,
    target: { kind: 'unit', side: 1, uid: b.board[1][0].uid } });
  let step = planFrom(b, from).find(s => s.kind === 'damage');
  assert.equal(step.motif, 'ink-slash');
  assert.equal(step.amount, 2);
  assert.ok(step.duration >= 300 && step.duration <= 500);
  assert.deepEqual(step.vfx, ['slash_gold', 'impact_flash']);
  assert.equal(b.board[1][0].hp, 3);
  // ページの嵐: 全体2ダメージ（先頭が渦演出）
  b = started();
  b.board[1] = [unit(b, 'neu_u07'), unit(b, 'neu_u06')];
  b.hand[0] = ['neu_s02']; b.mana[0] = 8;
  from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0, target: null });
  const storm = planFrom(b, from).filter(s => s.kind === 'damage');
  assert.equal(storm.length, 2);
  assert.ok(storm.every(s => s.motif === 'page-storm' && s.amount === 2));
  assert.ok(storm[0].duration >= 300 && storm[0].duration <= 500);
  // 星の加護: +2/+2
  b = started();
  b.board[0] = [unit(b, 'neu_u02')]; b.hand[0] = ['neu_s03']; b.mana[0] = 8;
  from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0,
    target: { kind: 'unit', side: 0, uid: b.board[0][0].uid } });
  step = planFrom(b, from).find(s => s.kind === 'buff');
  assert.equal(step.motif, 'star-blessing');
  assert.deepEqual([step.amountAtk, step.amountHp], [2, 2]);
  assert.deepEqual([b.board[0][0].atk, b.board[0][0].hp], [5, 4]);
  // 次のページ: 2枚ドロー
  b = started();
  b.hand[0] = ['neu_s05']; b.mana[0] = 8;
  from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0, target: null });
  const draws = planFrom(b, from).filter(s => s.kind === 'draw');
  assert.equal(draws.length, 2);
  assert.ok(draws.every(s => s.motif === 'next-page'));
  assert.ok(draws[0].duration >= 300 && draws[0].duration <= 500);
  assert.equal(b.hand[0].length, 2); // 使用で0枚→2枚ドロー
  // 余白への退避: 手札戻し
  b = started();
  b.board[1] = [unit(b, 'neu_u02')]; b.hand[0] = ['neu_s06']; b.mana[0] = 8;
  const enemyHand = b.hand[1].length;
  from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0,
    target: { kind: 'unit', side: 1, uid: b.board[1][0].uid } });
  step = planFrom(b, from).find(s => s.kind === 'bounce');
  assert.equal(step.motif, 'margin-vanish');
  assert.ok(step.duration >= 300 && step.duration <= 500);
  assert.equal(b.board[1].length, 0);
  assert.equal(b.hand[1].length, enemyHand + 1);
  assert.ok(b.hand[1].includes('neu_u02'));
});

test('不発時はスペル成功演出を計画しない', () => {
  const steps = planAnimationSteps([
    { seq: 0, type: 'card_played', side: 0, cardId: 'neu_s01' },
    { seq: 1, type: 'effect_fizzle', side: 0, effect: 'damage' },
    { seq: 2, type: 'card_played', side: 0, cardId: 'neu_s06' },
    { seq: 3, type: 'effect_fizzle', side: 0, effect: 'bounce' },
  ], { cardInfo: id => getCard(id) });
  assert.ok(!steps.some(s => s.motif === 'ink-slash' || s.motif === 'margin-vanish'));
  assert.equal(steps.filter(s => s.kind === 'fizzle').length, 2);
});
