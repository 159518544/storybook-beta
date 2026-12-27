// Phase 12.2 無属性限定フォロワー立ち絵7種差し替え（provisional）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cardArt, cardUiArt } from '../src/data/assets.js';
import { getCard } from '../src/data/cards.js';

const EXPECTED = {
  neu_l03: '境界の守門者',
  neu_l04: '双星の旅人',
  neu_l05: '歪みの錬金術師',
  neu_l07: '時を告げる車掌',
  neu_l09: '星海の守護者',
  neu_l11: '星骸の観測者',
  neu_l12: '永劫の幼星',
};
const root = new URL('..', import.meta.url).pathname;
const sha = p => createHash('sha256').update(readFileSync(root + p)).digest('hex');

test('phase122: 立ち絵7種が assets/units に登録されマニフェストと一致する', () => {
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.phase122_neutral_limited_standees_20261224;
  assert.equal(section.status, 'provisional');
  assert.equal(section.units.length, 7);
  const byId = Object.fromEntries(section.units.map(u => [u.cardId, u]));
  for (const [cardId, name] of Object.entries(EXPECTED)) {
    assert.equal(getCard(cardId).name, name, cardId);
    assert.equal(getCard(cardId).kind, 'unit', cardId);
    // 盤面表示は立ち絵（カード絵流用ではない）
    const art = cardArt(cardId);
    assert.equal(art.file, `assets/units/${cardId}.png`, cardId);
    assert.equal(art.status, 'provisional', cardId);
    assert.equal(art.standeeFallback, undefined, cardId);
    // カード絵は従来どおり分離管理のまま
    assert.equal(cardUiArt(cardId).file, `assets/cards/art/${cardId}.png`, cardId);
    const row = byId[cardId];
    assert.ok(row, cardId);
    assert.equal(row.file, art.file, cardId);
    assert.ok(existsSync(root + row.file), row.file);
    assert.equal(sha(row.file), row.sha256, cardId);
    assert.ok(existsSync(root + row.reference), row.reference);
    assert.equal(sha(row.reference), row.referenceSha256, cardId);
    const buf = readFileSync(root + row.file);
    assert.equal(buf.readUInt32BE(16), row.size[0], `${cardId} width`);
    assert.equal(buf.readUInt32BE(20), row.size[1], `${cardId} height`);
    assert.ok(Math.max(...row.size) <= 1024, cardId);
  }
});

test('phase122: スペル5種は盤面に出ず従来の pending 枠のまま', () => {
  for (const cardId of ['neu_l01', 'neu_l02', 'neu_l06', 'neu_l08', 'neu_l10'])
    assert.equal(cardArt(cardId).status, 'pending', cardId);
});
