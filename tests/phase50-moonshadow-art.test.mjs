// Phase 50 月影の国SR/UR/限定カード絵差し替え（provisional）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  CARD_UI_ASSETS, cardUiArt, cardArt, MOONSHADOW_CARD_ART_SLOTS,
  moonshadowCardArtSlot,
} from '../src/data/assets.js';
import { getCard, CARDS } from '../src/data/cards.js';

const root = new URL('..', import.meta.url).pathname;
const sha = p => createHash('sha256').update(readFileSync(root + p)).digest('hex');
const manifest = JSON.parse(
  readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
const section = manifest.phase50_moonshadow_art_20261226;

const SINGLE = {
  moon_sr02: '血狂いの処刑人', moon_sr03: '月影を操る魔女',
  moon_sr04: '紅月の契約', moon_sr05: '血晶の奔流',
  moon_ur01: '紅月の吸血姫', moon_ur02: '白銀の聖女',
  moon_ur03: '原初の吸血鬼', moon_ur04: '永遠の紅月',
  moon_ur05: '原初の血契約',
  moon_gsr01: '永夜のカウントダウン', moon_gsr02: '白銀騎士団の総進撃',
  moon_gsr03: '偽りの聖女・ヴェルリア',
  moon_gur01: '白夜と紅月の守護姫', moon_gur02: '血禍の支配者',
  moon_gur03: '終夜の執行者・ノクティス',
  moon_t01: '白銀騎士',
};

test('phase50: SR/UR/限定/生成専用18点が登録されマニフェストと一致する', () => {
  assert.equal(section.status, 'provisional');
  assert.equal(Object.keys(section.cards).length, 18);
  assert.equal(Object.keys(section.sheets).length, 4);
  // シート3は下左のみ採用・他5象限未使用、シート4下左は使用しない
  assert.deepEqual(section.sheets['image-60a922c5.jpg'].unusedCells,
    [[0, 0], [1, 0], [2, 0], [1, 1], [2, 1]]);
  assert.deepEqual(section.sheets['image-4fe2d871.jpg'].unusedCells, [[0, 1]]);
  assert.deepEqual(section.sheets['image-06b71746.png'].unusedCells, []);
  assert.deepEqual(section.sheets['image-90fe35f9.png'].unusedCells, []);
  for (const sheet of Object.values(section.sheets)) {
    assert.ok(existsSync(root + sheet.reference), sheet.reference);
    assert.equal(sha(sheet.reference), sheet.referenceSha256);
  }
  for (const [outName, row] of Object.entries(section.cards)) {
    assert.equal(getCard(row.cardId).name, row.name, outName);
    assert.equal(row.status, 'provisional', outName);
    assert.equal(row.file, `assets/cards/art/${outName}.png`, outName);
    assert.ok(existsSync(root + row.file), row.file);
    assert.equal(sha(row.file), row.sha256, outName);
    const buf = readFileSync(root + row.file);
    assert.equal(buf.readUInt32BE(16), 546, outName);
    assert.equal(buf.readUInt32BE(20), 600, outName);
  }
  for (const [cardId, name] of Object.entries(SINGLE)) {
    assert.equal(getCard(cardId).name, name, cardId);
    const art = cardUiArt(cardId);
    assert.equal(art.file, `assets/cards/art/${cardId}.png`, cardId);
    assert.equal(art.status, 'provisional', cardId);
    assert.equal(art.adoptedCrop, true, cardId);
    assert.equal(CARD_UI_ASSETS.art[cardId].file, art.file, cardId);
    // 単一絵は昼夜指定でも同じ絵
    assert.equal(cardUiArt(cardId, 'day').file, art.file, cardId);
    assert.equal(cardUiArt(cardId, 'night').file, art.file, cardId);
  }
});

test('phase50: SR01仮面舞踏会の女主人は昼夜両形態を持ち昼夜で切り替わる', () => {
  assert.equal(getCard('moon_sr01').name, '仮面舞踏会の女主人');
  assert.ok(getCard('moon_sr01').dualForm);
  // 既定（戦闘外）は昼形態
  assert.equal(cardUiArt('moon_sr01').file,
    'assets/cards/art/moon_sr01_day.png');
  assert.equal(cardUiArt('moon_sr01', 'day').file,
    'assets/cards/art/moon_sr01_day.png');
  assert.equal(cardUiArt('moon_sr01', 'night').file,
    'assets/cards/art/moon_sr01_night.png');
  assert.equal(moonshadowCardArtSlot('moon_sr01', 'day').status,
    'provisional');
  assert.equal(moonshadowCardArtSlot('moon_sr01', 'night').status,
    'provisional');
  assert.notEqual(section.cards.moon_sr01_day.sha256,
    section.cards.moon_sr01_night.sha256);
  // UR01は二重形態だがカード絵1点のため昼夜共通
  assert.ok(getCard('moon_ur01').dualForm);
  assert.equal(cardUiArt('moon_ur01', 'night').file,
    'assets/cards/art/moon_ur01.png');
});

test('phase50: 月影36種＋生成専用1種のカード絵が全て揃う', () => {
  const moon = CARDS.filter(c => c.faction === 'moonshadow');
  assert.equal(moon.length, 37);
  for (const card of moon) {
    const art = cardUiArt(card.cardId);
    assert.ok(art.file, card.cardId);
    assert.equal(art.status, 'provisional', card.cardId);
    assert.ok(existsSync(root + art.file), art.file);
    assert.ok(MOONSHADOW_CARD_ART_SLOTS[card.cardId].cardArt.file,
      card.cardId);
  }
});

test('phase50: カード絵を盤面立ち絵へ流用しない（既存方針維持）', () => {
  // 盤面立ち絵はPhase 51でフォロワー分を別途登録済み。カード絵とは
  // 分離管理で、立ち絵ファイルがカード絵と一致しないことを確認する
  // （詳細は tests/phase51-moonshadow-standees.test.mjs）
  for (const cardId of [...Object.keys(SINGLE), 'moon_sr01']) {
    const standee = MOONSHADOW_CARD_ART_SLOTS[cardId].standee.file;
    if (standee) {
      assert.ok(standee.startsWith('assets/units/'), cardId);
      assert.notEqual(standee, cardUiArt(cardId).file, cardId);
      assert.equal(cardArt(cardId).file, standee, cardId);
    } else {
      // スペルは盤面に出ないためpending
      assert.equal(cardArt(cardId).file ?? null, null, cardId);
    }
  }
});

test('phase50: Phase表示がPhase 51で昼夜カード絵切替がUIに接続される', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(app.includes('battle.moon.phase'));
});
