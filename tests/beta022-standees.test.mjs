// Closed Beta 0.2.2 立ち絵14種（provisional）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CARD_UI_ASSETS, cardUiArt, cardArt } from '../src/data/assets.js';
import { getCard } from '../src/data/cards.js';

const EXPECTED = {
  toy_u09: 'いたずら人形', toy_u10: '修理見習い',
  toy_u11: '人形工房の見習い', toy_u12: '糸操りの人形師',
  toy_u13: '小さな行進隊長', toy_u14: '人形の回収屋',
  toy_u17: '人形遣いの魔女', toy_u15: '人形劇の演出家',
  toy_u16: '人形劇の支配者', toy_t04: '防壁人形',
  neu_u10: 'インクの精霊', neu_u11: '小さな配達人',
  neu_u12: '記憶の収集者', neu_u13: '星詠みの魔女',
};
// 4種はBeta 0.2.3で流用許可を受けカード絵登録済み
const CARD_ART_PENDING = ['toy_u09', 'toy_u10', 'toy_u11', 'toy_u12'];
const root = new URL('..', import.meta.url).pathname;
const sha = p => createHash('sha256').update(readFileSync(root + p)).digest('hex');

test('beta022: 14種が盤面立ち絵として登録され実ファイルと一致する', () => {
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.beta022_standees_20261221;
  assert.equal(section.status, 'provisional');
  assert.equal(section.units.length, 14);
  assert.equal(section.sheets.length, 3);
  for (const sheet of section.sheets) {
    assert.ok(existsSync(root + sheet.file), sheet.file);
    assert.equal(sha(sheet.file), sheet.sha256, sheet.file);
  }
  for (const [cardId, name] of Object.entries(EXPECTED)) {
    assert.equal(getCard(cardId).name, name, cardId);
    const art = cardArt(cardId);
    assert.equal(art.file, `assets/units/${cardId}.png`, cardId);
    assert.equal(art.status, 'provisional', cardId);
    assert.ok(art.icon, `${cardId} フォールバック仮アイコン維持`);
    assert.ok(existsSync(root + art.file), art.file);
    const row = section.units.find(u => u.cardId === cardId);
    assert.ok(row, cardId);
    assert.equal(row.name, name, cardId);
    assert.equal(sha(row.file), row.sha256, cardId);
    // PNG IHDR がマニフェストの size と一致し、盤面表示に足る解像度がある
    const buf = readFileSync(root + art.file);
    assert.equal(buf.readUInt32BE(16), row.size[0], cardId);
    assert.equal(buf.readUInt32BE(20), row.size[1], cardId);
    assert.ok(row.size[1] >= 400, `${cardId} height ${row.size[1]}`);
    // 切り出し範囲と出力サイズが一致する
    assert.equal(row.crop[2] - row.crop[0], row.size[0], cardId);
    assert.equal(row.crop[3] - row.crop[1], row.size[1], cardId);
  }
});

test('beta022: 4種はBeta 0.2.3でカード絵登録済み（standeeOnly解除）', () => {
  for (const cardId of CARD_ART_PENDING) {
    assert.ok(CARD_UI_ASSETS.art[cardId], cardId);
    assert.equal(cardArt(cardId).standeeOnly, undefined, cardId);
    assert.equal(cardUiArt(cardId).file, `assets/cards/art/${cardId}.png`, cardId);
    assert.equal(cardUiArt(cardId).status, 'provisional', cardId);
  }
  // 防壁人形トークンはカード絵不要。詳細表示は立ち絵フォールバック
  assert.equal(cardUiArt('toy_t04').file, 'assets/units/toy_t04.png');
});
