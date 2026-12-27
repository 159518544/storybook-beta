// Phase 18 魔法の国カード20種カード絵差し替え（provisional）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CARD_UI_ASSETS, cardUiArt, cardArt } from '../src/data/assets.js';
import { getCard } from '../src/data/cards.js';

const EXPECTED = {
  mgc_n01: ['魔導書の使い魔', 'unit', 'N'],
  mgc_n02: ['学院の優等生', 'unit', 'N'],
  mgc_n03: ['魔力喰らいの精霊', 'unit', 'N'],
  mgc_n04: ['見習い魔法使い', 'unit', 'N'],
  mgc_n05: ['初級火炎魔法', 'spell', 'N'],
  mgc_n06: ['魔導書の解読', 'spell', 'N'],
  mgc_n07: ['魔力の矢', 'spell', 'N'],
  mgc_n08: ['魔力の供給', 'spell', 'N'],
  mgc_n09: ['魔法の障壁', 'spell', 'N'],
  mgc_r01: ['魔導学院の研究者', 'unit', 'R'],
  mgc_r02: ['連鎖の魔術師', 'unit', 'R'],
  mgc_r03: ['魔法陣の守護者', 'unit', 'R'],
  mgc_r04: ['魔力を宿す魔剣士', 'unit', 'R'],
  mgc_r05: ['禁書の管理人', 'unit', 'R'],
  mgc_r06: ['詠唱促進', 'spell', 'R'],
  mgc_r07: ['魔法妨害', 'spell', 'R'],
  mgc_r08: ['魔力収束', 'spell', 'R'],
  mgc_r09: ['魔法陣の強化', 'spell', 'R'],
  mgc_r10: ['星降る魔法', 'spell', 'R'],
  mgc_r11: ['混沌の召喚術', 'spell', 'R'],
};
const root = new URL('..', import.meta.url).pathname;
const sha = p => createHash('sha256').update(readFileSync(root + p)).digest('hex');

test('phase18: 魔法20種がカード絵登録され実ファイル・マニフェストと一致する', () => {
  const manifest = JSON.parse(
    readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.phase18_magic_card_art_20261224;
  assert.equal(section.status, 'provisional');
  assert.equal(Object.keys(section.cards).length, 20);
  assert.equal(Object.keys(section.sheets).length, 4);
  // 空白象限は登録しない
  for (const sheet of Object.values(section.sheets))
    assert.ok(existsSync(root + sheet.reference), sheet.reference);
  for (const [cardId, [name, kind, rarity]] of Object.entries(EXPECTED)) {
    // カード名はマスターと一致（表記差異なし・改名なし）
    assert.equal(getCard(cardId).name, name, cardId);
    assert.equal(getCard(cardId).kind, kind, cardId);
    assert.equal(getCard(cardId).rarity, rarity, cardId);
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
    assert.equal(row.name, name, cardId);
    assert.equal(row.status, 'provisional', cardId);
    assert.equal(sha(row.file), row.sha256, cardId);
    assert.equal(sha(row.reference), row.referenceSha256, cardId);
    assert.deepEqual(row.size, [546, 600], cardId);
    // Phase 20でフォロワー立ち絵登録済み（スペルは仮アイコン維持、
    // カード絵と立ち絵は分離管理）
    if (kind === 'unit') {
      assert.equal(cardArt(cardId).file, `assets/units/${cardId}.png`, cardId);
      assert.equal(cardArt(cardId).status, 'provisional', cardId);
    } else {
      assert.equal(cardArt(cardId).file, null, cardId);
      assert.equal(cardArt(cardId).status, 'pending', cardId);
    }
    assert.ok(cardArt(cardId).icon, cardId);
  }
});

test('phase18: 残り魔法22種はPhase 19でカード絵登録済み', () => {
  const rest = ['mgc_n10', 'mgc_n11', 'mgc_n12',
    'mgc_sr01', 'mgc_sr02', 'mgc_sr03', 'mgc_sr04', 'mgc_ur01',
    'mgc_sr05', 'mgc_sr06', 'mgc_sr07', 'mgc_sr08', 'mgc_sr09',
    'mgc_sr10', 'mgc_ur02', 'mgc_ur03', 'mgc_ur04', 'mgc_ur05',
    'mgc_t01', 'mgc_t02', 'mgc_t03', 'mgc_t04'];
  assert.equal(rest.length, 22);
  for (const cardId of rest) {
    assert.equal(CARD_UI_ASSETS.art[cardId]?.file,
      `assets/cards/art/${cardId}.png`, cardId);
    assert.equal(cardUiArt(cardId).status, 'provisional', cardId);
  }
});
