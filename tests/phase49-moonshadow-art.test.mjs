// Phase 49 月影の国カード絵・ロゼリア立ち絵差し替え（provisional）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  CARD_UI_ASSETS, cardUiArt, cardArt, MOONSHADOW_CARD_ART_SLOTS,
  moonshadowCardArtSlot, assetFile, characterAssetFile, outfitAssetFile,
} from '../src/data/assets.js';
import { getCard } from '../src/data/cards.js';

const root = new URL('..', import.meta.url).pathname;
const sha = p => createHash('sha256').update(readFileSync(root + p)).digest('hex');
const manifest = JSON.parse(
  readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
const section = manifest.phase49_moonshadow_art_20261226;

const SINGLE = {
  moon_n01: '夜に怯える街の少女', moon_n02: '白銀の見習い騎士',
  moon_n03: '紅月のコウモリ', moon_n04: '血に飢えた眷属',
  moon_n06: '薔薇園の庭師', moon_n07: '血の魔弾',
  moon_n08: '月明かりの祝福', moon_n09: '夜の訪れ',
  moon_n10: '朝焼けの祈り', moon_r02: '白銀の聖騎士',
  moon_r03: '紅月の狩人', moon_r04: '血晶の管理人',
  moon_r06: '追放された混血児', moon_r07: '血の供物',
  moon_r08: '吸血の烙印', moon_r09: '不死の契約',
  moon_r10: '白銀の制裁',
};
const DUAL = {
  moon_n05: '王都の使用人', moon_r01: '薔薇園の令嬢',
  moon_r05: '仮面の伯爵',
};

test('phase49: 月影N/R20種23点がカード絵登録されマニフェストと一致する', () => {
  assert.equal(section.status, 'provisional');
  assert.equal(Object.keys(section.cards).length, 23);
  assert.equal(Object.keys(section.sheets).length, 4);
  // 空白象限（シート1右下）は登録しない
  assert.deepEqual(
    section.sheets['image-58e99399.png'].blankCellsUnused, [[2, 1]]);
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
  }
});

test('phase49: 二重形態3種は昼夜両形態のカード絵を持ち昼夜で切り替わる', () => {
  for (const [cardId, name] of Object.entries(DUAL)) {
    assert.equal(getCard(cardId).name, name, cardId);
    assert.ok(getCard(cardId).dualForm, cardId);
    // 既定（戦闘外）は昼形態
    assert.equal(cardUiArt(cardId).file,
      `assets/cards/art/${cardId}_day.png`, cardId);
    assert.equal(cardUiArt(cardId, 'day').file,
      `assets/cards/art/${cardId}_day.png`, cardId);
    assert.equal(cardUiArt(cardId, 'night').file,
      `assets/cards/art/${cardId}_night.png`, cardId);
    assert.equal(moonshadowCardArtSlot(cardId, 'day').status, 'provisional');
    assert.equal(moonshadowCardArtSlot(cardId, 'night').status, 'provisional');
  }
  // 単一形態は昼夜指定でも同じ絵
  assert.equal(cardUiArt('moon_n01', 'night').file,
    'assets/cards/art/moon_n01.png');
});

test('phase49: 盤面立ち絵は流用しない（フォロワー27点はPhase 51で別途登録）', () => {
  // Phase 50でSR/UR/限定/生成専用のカード絵も登録済み
  // （詳細は tests/phase50-moonshadow-art.test.mjs）
  for (const cardId of ['moon_sr01', 'moon_sr02', 'moon_sr03', 'moon_sr04',
    'moon_sr05', 'moon_ur01', 'moon_ur02', 'moon_ur03', 'moon_ur04',
    'moon_ur05', 'moon_gsr01', 'moon_gsr02', 'moon_gsr03', 'moon_gur01',
    'moon_gur02', 'moon_gur03', 'moon_t01']) {
    assert.equal(CARD_UI_ASSETS.art[cardId].status, 'provisional', cardId);
    assert.ok(cardUiArt(cardId).file, cardId);
  }
  // カード絵を盤面立ち絵へ流用しない（既存方針）。盤面立ち絵は
  // Phase 51でフォロワー27点へ別途登録済み
  // （詳細は tests/phase51-moonshadow-standees.test.mjs）
  const STANDEE = ['moon_n01', 'moon_n02', 'moon_n03', 'moon_n04',
    'moon_n05', 'moon_n06', 'moon_r01', 'moon_r02', 'moon_r03',
    'moon_r04', 'moon_r05', 'moon_r06'];
  for (const cardId of STANDEE) {
    assert.ok(cardArt(cardId).file?.startsWith('assets/units/'), cardId);
    assert.ok(MOONSHADOW_CARD_ART_SLOTS[cardId].standee.file, cardId);
    assert.notEqual(cardArt(cardId).file, cardUiArt(cardId).file, cardId);
  }
  // スペルは盤面に出ないため立ち絵pendingのまま
  for (const cardId of ['moon_n07', 'moon_n08', 'moon_n09', 'moon_n10',
    'moon_r07', 'moon_r08', 'moon_r09', 'moon_r10']) {
    assert.equal(cardArt(cardId).file ?? null, null, cardId);
    assert.equal(MOONSHADOW_CARD_ART_SLOTS[cardId].standee.file, null, cardId);
  }
});

test('phase49: ロゼリア通常・覚醒立ち絵が登録され表示経路に接続される', () => {
  assert.equal(Object.keys(section.characters).length, 2);
  for (const [assetId, row] of Object.entries(section.characters)) {
    assert.equal(row.status, 'provisional', assetId);
    assert.ok(existsSync(root + row.file), row.file);
    assert.equal(sha(row.file), row.sha256, assetId);
    assert.ok(existsSync(root + row.reference), row.reference);
    assert.equal(sha(row.reference), row.referenceSha256, assetId);
    assert.equal(assetFile(assetId), row.file, assetId);
  }
  assert.equal(assetFile('char.roselia-day'),
    'assets/characters/roselia_day_v1.png');
  assert.equal(assetFile('char.roselia-night'),
    'assets/characters/roselia_night_v1.png');
  assert.equal(assetFile('enemy.roselia-final-boss'),
    'assets/characters/roselia_day_v1.png');
  assert.equal(assetFile('enemy.roselia-final-boss', 'awakened'),
    'assets/characters/roselia_night_v1.png');
  assert.equal(characterAssetFile('roselia'),
    'assets/characters/roselia_day_v1.png');
  assert.equal(characterAssetFile('roselia-final-boss', 'awakened'),
    'assets/characters/roselia_night_v1.png');
  assert.equal(outfitAssetFile('roselia-default'),
    'assets/characters/roselia_day_v1.png');
});

test('phase49: Phase表示と昼夜カード絵切替がUIに接続される', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(app.includes('battle.moon.phase'));
  assert.ok(app.includes("assetFile('char.roselia-night')"));
});
