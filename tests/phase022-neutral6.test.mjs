// 無属性ユニット6種素材統合（2026-12-20）: カード絵・盤面立ち絵・原本保持
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cardUiArt, cardArt, assetInventory } from '../src/data/assets.js';
import { CARD_MAP } from '../src/data/cards.js';

const root = new URL('..', import.meta.url).pathname;
const sha = f => createHash('sha256').update(readFileSync(root + f)).digest('hex');
const NEUTRAL6 = {
  neu_u02: ['裏路地の衛兵', 2, 3, 2, []],
  neu_u03: ['小さな案内人', 2, 1, 2, []],
  neu_u04: ['銀翼の駆け手', 3, 3, 3, ['rush']],
  neu_u05: ['ペン先の騎士', 4, 4, 3, []],
  neu_u06: ['木盾の番人', 2, 1, 3, ['guard']],
  neu_u07: ['書庫の守護者', 3, 1, 5, ['guard']],
};

test('無属性6種はカードマスター無変更でカード絵と立ち絵を持つ', () => {
  for (const [id, [name, cost, atk, hp, kw]] of Object.entries(NEUTRAL6)) {
    const c = CARD_MAP[id];
    assert.deepEqual([c.name, c.cost, c.atk, c.hp, c.keywords], [name, cost, atk, hp, kw], id);
    assert.equal(c.rarity, 'N', id);
    const art = cardUiArt(id);
    assert.equal(art.file, `assets/cards/art/${id}.png`, id);
    assert.equal(art.status, 'provisional', id);
    assert.ok(existsSync(root + art.file), art.file);
    const unit = cardArt(id);
    assert.equal(unit.file, `assets/units/${id}.png`, id);
    assert.equal(unit.status, 'provisional', id);
    assert.ok(existsSync(root + unit.file), unit.file);
    assert.notEqual(unit.file, art.file, id); // カード絵と立ち絵は分離
    assert.ok(unit.icon, id); // 仮アイコンフォールバック情報は保持
  }
  // 翼・盾など横幅の大きい素材は表示倍率で重なりを緩和（表示専用）
  assert.ok(cardArt('neu_u04').displayScale < 1);
});

test('原本シート4点が改変されず保持されマニフェストと一致する', () => {
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.neutral_units_20261220;
  assert.ok(section, 'neutral_units_20261220');
  assert.equal(section.status, 'provisional');
  assert.equal(section.assets.length, 16); // カード絵6＋立ち絵6＋原本4
  for (const a of section.assets) {
    assert.ok(existsSync(root + a.file), a.file);
    assert.equal(sha(a.file), a.sha256, a.file);
  }
  const inv = assetInventory();
  for (const id of Object.keys(NEUTRAL6)) {
    assert.ok(inv.some(r => r.assetId === `card-ui.art.${id}` && r.status === 'provisional'), id);
    assert.ok(inv.some(r => r.assetId === `card.${id}` && r.file === `assets/units/${id}.png`), id);
  }
});
