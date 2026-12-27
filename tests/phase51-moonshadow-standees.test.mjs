// Phase 51 月影フォロワー盤面用立ち絵登録（provisional）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  cardArt, standeeArt, cardUiArt, MOONSHADOW_CARD_ART_SLOTS,
} from '../src/data/assets.js';
import { getCard } from '../src/data/cards.js';

const root = new URL('..', import.meta.url).pathname;
const sha = p => createHash('sha256').update(readFileSync(root + p)).digest('hex');
const manifest = JSON.parse(
  readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
const section = manifest.phase51_moonshadow_standees_20261226;

const SINGLE = {
  moon_n01: '夜に怯える街の少女', moon_n02: '白銀の見習い騎士',
  moon_n03: '紅月のコウモリ', moon_n04: '血に飢えた眷属',
  moon_n06: '薔薇園の庭師', moon_r02: '白銀の聖騎士',
  moon_r03: '紅月の狩人', moon_r04: '血晶の管理人',
  moon_r06: '追放された混血児',
  moon_sr02: '血狂いの処刑人', moon_sr03: '月影を操る魔女',
  moon_ur01: '紅月の吸血姫', moon_ur02: '白銀の聖女',
  moon_ur03: '原初の吸血鬼', moon_gsr03: '偽りの聖女・ヴェルリア',
  moon_gur01: '白夜と紅月の守護姫', moon_gur02: '血禍の支配者',
  moon_gur03: '終夜の執行者・ノクティス', moon_t01: '白銀騎士',
};
const DUAL = {
  moon_n05: '王都の使用人', moon_r01: '薔薇園の令嬢',
  moon_r05: '仮面の伯爵', moon_sr01: '仮面舞踏会の女主人',
};

test('phase51: 立ち絵27点が登録されマニフェストと一致する', () => {
  assert.equal(section.status, 'provisional');
  assert.equal(Object.keys(section.units).length, 27);
  assert.equal(Object.keys(section.sheets).length, 6);
  for (const sheet of Object.values(section.sheets)) {
    assert.ok(existsSync(root + sheet.reference), sheet.reference);
    assert.equal(sha(sheet.reference), sheet.referenceSha256);
  }
  for (const [outName, row] of Object.entries(section.units)) {
    assert.equal(getCard(row.cardId).name, row.name, outName);
    assert.equal(row.status, 'provisional', outName);
    assert.equal(row.file, `assets/units/${outName}.png`, outName);
    assert.ok(existsSync(root + row.file), row.file);
    assert.equal(sha(row.file), row.sha256, outName);
    const buf = readFileSync(root + row.file);
    assert.equal(buf.readUInt32BE(16), row.size[0], outName);
    assert.equal(buf.readUInt32BE(20), row.size[1], outName);
    // 透過PNG（color type 6 = RGBA）
    assert.equal(buf[25], 6, outName);
  }
});

test('phase51: シート3は重複提供のため不採用でシート1を採用する', () => {
  const s1 = section.sheets['image-e16bcf32.png'];
  const s2 = section.sheets['image-2b81c7c9.png'];
  const s3 = section.sheets['image-76e4c8e6.jpg'];
  assert.equal(s1.adopted, true);
  assert.equal(s2.adopted, true);
  assert.equal(s3.adopted, false);
  // シート1・3は同一割り当て・同解像度。シート1は透過PNG、シート3は
  // 白背景JPGのため無劣化のシート1を採用した
  assert.deepEqual(s3.cells, s1.cells);
  assert.deepEqual(s3.sourceSize, s1.sourceSize);
  assert.equal(s1.sourceMode, 'RGBA');
  assert.equal(s3.sourceMode, 'RGB');
  // 抽出はシート1・2・4・5からのみ（シート3は不採用）
  for (const row of Object.values(section.units))
    assert.ok([1, 2, 4, 5, 6].includes(row.sheet));
  // シート4下右は空欄で未使用
  assert.equal(section.sheets['image-05910666.png'].cells[5], null);
  assert.equal(section.sheets['image-05910666.png'].adopted, true);
  assert.equal(section.sheets['image-5db5f199.png'].adopted, true);
  assert.equal(section.sheets['image-b5ceb29a.png'].adopted, true);
  assert.deepEqual(section.sheets['image-b5ceb29a.png'].grid, [2, 2]);
});

test('phase51: 盤面立ち絵がcardArtとスロットへ接続される', () => {
  for (const [cardId, name] of Object.entries(SINGLE)) {
    assert.equal(getCard(cardId).name, name, cardId);
    const art = cardArt(cardId);
    assert.equal(art.file, `assets/units/${cardId}.png`, cardId);
    assert.equal(art.status, 'provisional', cardId);
    const slot = MOONSHADOW_CARD_ART_SLOTS[cardId];
    assert.equal(slot.standee.file, art.file, cardId);
    assert.equal(slot.standee.status, 'provisional', cardId);
    assert.equal(slot.dayStandee.file, null, cardId);
    assert.equal(slot.nightStandee.file, null, cardId);
    // カード絵とは分離管理（流用していない）
    assert.notEqual(art.file, cardUiArt(cardId).file, cardId);
    assert.ok(cardUiArt(cardId).file.startsWith('assets/cards/art/'), cardId);
  }
});

test('phase51: 二重形態は昼夜両形態の立ち絵を持ち昼夜で切り替わる', () => {
  for (const [cardId, name] of Object.entries(DUAL)) {
    assert.equal(getCard(cardId).name, name, cardId);
    assert.ok(getCard(cardId).dualForm, cardId);
    const dayFile = `assets/units/${cardId}_day.png`;
    const nightFile = `assets/units/${cardId}_night.png`;
    assert.equal(cardArt(cardId).file, dayFile, cardId);
    const slot = MOONSHADOW_CARD_ART_SLOTS[cardId];
    assert.equal(slot.standee.file, dayFile, cardId);
    assert.equal(slot.dayStandee.file, dayFile, cardId);
    assert.equal(slot.nightStandee.file, nightFile, cardId);
    assert.equal(section.units[`${cardId}_day`].form, 'day', cardId);
    assert.equal(section.units[`${cardId}_night`].form, 'night', cardId);
    assert.notEqual(section.units[`${cardId}_day`].sha256,
      section.units[`${cardId}_night`].sha256, cardId);
    // 盤面表示は昼夜で切り替わる。phaseなしは昼形態が既定
    assert.equal(standeeArt(cardId, 'day').file, dayFile, cardId);
    assert.equal(standeeArt(cardId, 'night').file, nightFile, cardId);
    assert.equal(standeeArt(cardId).file, dayFile, cardId);
    assert.equal(standeeArt(cardId, 'night').status, 'provisional', cardId);
    // カード絵は昼夜両形態が別途登録済み（Phase 49）
    assert.equal(cardUiArt(cardId, 'day').file,
      `assets/cards/art/${cardId}_day.png`, cardId);
    assert.equal(cardUiArt(cardId, 'night').file,
      `assets/cards/art/${cardId}_night.png`, cardId);
  }
});

test('phase51: スペルの立ち絵はpending維持（盤面に出ない）', () => {
  for (const cardId of ['moon_n07', 'moon_n08', 'moon_n09', 'moon_n10',
    'moon_r07', 'moon_r08', 'moon_r09', 'moon_r10',
    'moon_sr04', 'moon_sr05', 'moon_ur04', 'moon_ur05',
    'moon_gsr01', 'moon_gsr02']) {
    assert.equal(cardArt(cardId).file ?? null, null, cardId);
    assert.equal(MOONSHADOW_CARD_ART_SLOTS[cardId].standee.file, null,
      cardId);
  }
});

test('phase51: Phase表示がPhase 51で盤面がcardArtを使う', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(app.includes('standeeArt(u.cardId,'));
  assert.ok(app.includes('battle.moon.phase'));
});
