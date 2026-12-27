// Phase 12.3 おもちゃの国限定フォロワー立ち絵5種差し替え（provisional）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cardArt, cardUiArt } from '../src/data/assets.js';
import { getCard } from '../src/data/cards.js';

const EXPECTED = {
  toy_u18: '終幕を知らない人形',
  toy_u19: '永遠の人形劇',
  toy_u20: '原初の傀儡・ノクス',
  toy_u21: '駆け巡る人形騎兵',
  toy_u22: '終末の人形・レクイエム',
};
const root = new URL('..', import.meta.url).pathname;
const sha = p => createHash('sha256').update(readFileSync(root + p)).digest('hex');

test('phase123: 立ち絵5種が assets/units に登録されマニフェストと一致する', () => {
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.phase123_toy_limited_standees_20261224;
  assert.equal(section.status, 'provisional');
  assert.equal(section.units.length, 5);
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

test('phase123: 開発環境に立ち絵5種プリセットがあり公開ビルド対象外', () => {
  const panel = readFileSync(root + 'src/dev/dev-panel.js', 'utf8');
  assert.ok(panel.includes('dev11-toy-standees'));
  for (const id of Object.keys(EXPECTED)) assert.ok(panel.includes(id), id);
});
