// Phase 12.1 無属性限定UR6種イラスト統合（provisional）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CARD_UI_ASSETS, cardUiArt, cardArt } from '../src/data/assets.js';
import { getCard } from '../src/data/cards.js';

const EXPECTED = {
  neu_l07: ['時を告げる車掌', 'unit'],
  neu_l08: ['白紙への回帰', 'spell'],
  neu_l09: ['星海の守護者', 'unit'],
  neu_l10: ['鏡界反転', 'spell'],
  neu_l11: ['星骸の観測者', 'unit'],
  neu_l12: ['永劫の幼星', 'unit'],
};
const root = new URL('..', import.meta.url).pathname;
const sha = p => createHash('sha256').update(readFileSync(root + p)).digest('hex');

test('phase121: UR6種がカード絵登録され実ファイル・マニフェストと一致する', () => {
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.phase12_neutral_limited_card_art_20261224;
  assert.equal(section.status, 'provisional');
  assert.ok(section.notes.includes('Phase 12.1'));
  for (const [cardId, [name, kind]] of Object.entries(EXPECTED)) {
    assert.equal(getCard(cardId).name, name, cardId);
    assert.equal(getCard(cardId).kind, kind, cardId);
    assert.equal(getCard(cardId).rarity, 'UR', cardId);
    const art = cardUiArt(cardId);
    assert.equal(art.file, `assets/cards/art/${cardId}.png`, cardId);
    assert.equal(art.status, 'provisional', cardId);
    assert.equal(art.adoptedCrop, true, cardId);
    assert.ok(CARD_UI_ASSETS.art[cardId], cardId);
    assert.ok(existsSync(root + art.file), art.file);
    const buf = readFileSync(root + art.file);
    assert.equal(buf.readUInt32BE(16), 546, cardId);
    assert.equal(buf.readUInt32BE(20), 600, cardId);
    const row = section.cards[cardId];
    assert.equal(row.status, 'provisional', cardId);
    assert.equal(sha(row.file), row.sha256, cardId);
    assert.equal(sha(row.reference), row.referenceSha256, cardId);
    assert.deepEqual(row.size, [546, 600], cardId);
    if (kind === 'unit') {
      // Phase 12.2 で立ち絵登録済み（盤面は立ち絵表示）
      assert.equal(cardArt(cardId).file, `assets/units/${cardId}.png`, cardId);
      assert.equal(cardArt(cardId).standeeFallback, undefined, cardId);
    } else {
      // スペルは盤面に出ない（従来どおり pending 枠＋仮アイコン）
      assert.equal(cardArt(cardId).status, 'pending', cardId);
    }
  }
});

test('phase121: 無属性限定12種全てにカード絵が揃う', () => {
  for (let i = 1; i <= 12; i++) {
    const cardId = `neu_l${String(i).padStart(2, '0')}`;
    assert.equal(cardUiArt(cardId).file, `assets/cards/art/${cardId}.png`, cardId);
    assert.equal(cardUiArt(cardId).status, 'provisional', cardId);
  }
});
