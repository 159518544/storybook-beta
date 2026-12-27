// Closed Beta 0.2.1 カード絵差し替え（20種、provisional）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CARD_UI_ASSETS, cardUiArt, cardArt } from '../src/data/assets.js';
import { getCard } from '../src/data/cards.js';

const EXPECTED = {
  toy_u13: '小さな行進隊長', toy_s04: '人形たちの行進',
  toy_s05: '身代わりの人形', toy_s06: '断ち切られた糸',
  toy_s07: '人形合成工房', toy_u14: '人形の回収屋',
  toy_s08: '壊れた人形の行進', toy_u17: '人形遣いの魔女',
  toy_s09: '不思議なおもちゃ箱', toy_u15: '人形劇の演出家',
  toy_u16: '人形劇の支配者', neu_u10: 'インクの精霊',
  neu_u11: '小さな配達人', neu_u12: '記憶の収集者',
  neu_u13: '星詠みの魔女', neu_s07: '絵本のしおり',
  neu_s08: '記憶の修復', neu_s09: '壊れた手紙', neu_s10: '絵本の再編',
  neu_s11: '忘れられた記憶',
};
// Beta 0.2.3で残り4種にもカード絵が登録された。防壁人形のみカード絵不要
const STILL_PENDING = ['toy_t04'];
const root = new URL('..', import.meta.url).pathname;
const sha = p => createHash('sha256').update(readFileSync(root + p)).digest('hex');

test('beta021: 20種がカード絵として登録され実ファイルと一致する', () => {
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.beta021_card_art_20261221;
  assert.equal(section.status, 'provisional');
  assert.equal(section.cards.length, 20);
  assert.equal(section.sheets.length, 7);
  for (const sheet of section.sheets) {
    assert.ok(existsSync(root + sheet.file), sheet.file);
    assert.equal(sha(sheet.file), sheet.sha256, sheet.file);
  }
  for (const [cardId, name] of Object.entries(EXPECTED)) {
    assert.equal(getCard(cardId).name, name, cardId);
    const art = cardUiArt(cardId);
    assert.equal(art.file, `assets/cards/art/${cardId}.png`, cardId);
    assert.equal(art.status, 'provisional', cardId);
    assert.equal(art.adoptedCrop, true, cardId);
    assert.ok(existsSync(root + art.file), art.file);
    const row = section.cards.find(c => c.cardId === cardId);
    assert.ok(row, cardId);
    assert.equal(row.name, name, cardId);
    assert.equal(sha(row.file), row.sha256, cardId);
    // PNG IHDR: 546x600
    const buf = readFileSync(root + art.file);
    assert.equal(buf.readUInt32BE(16), 546, cardId);
    assert.equal(buf.readUInt32BE(20), 600, cardId);
    // 盤面立ち絵はカード絵と分離管理。ユニット9種はBeta 0.2.2で立ち絵が
    // 別途登録され、スペル11種は盤面に出ないため仮アイコンのまま
    const STANDEE_022 = ['toy_u13', 'toy_u14', 'toy_u17', 'toy_u15', 'toy_u16',
      'neu_u10', 'neu_u11', 'neu_u12', 'neu_u13'];
    if (STANDEE_022.includes(cardId)) {
      assert.equal(cardArt(cardId).file, `assets/units/${cardId}.png`, cardId);
      assert.equal(cardArt(cardId).status, 'provisional', cardId);
    } else {
      assert.equal(cardArt(cardId).file, null, cardId);
      assert.equal(cardArt(cardId).status, 'pending', cardId);
    }
  }
});

test('beta021: 防壁人形はカード絵不要、残り4種はBeta 0.2.3で登録済み', () => {
  assert.equal(CARD_UI_ASSETS.art.toy_t04, undefined);
  // 防壁人形トークンは他トークンと同様に立ち絵をフォールバック表示する
  assert.equal(cardUiArt('toy_t04').file, 'assets/units/toy_t04.png');
  for (const cardId of ['toy_u09', 'toy_u10', 'toy_u11', 'toy_u12'])
    assert.equal(cardUiArt(cardId).file, `assets/cards/art/${cardId}.png`, cardId);
});
