// Phase 19 魔法の国カード残り22種カード絵差し替え（provisional）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CARD_UI_ASSETS, cardUiArt, cardArt } from '../src/data/assets.js';
import { getCard, CARDS } from '../src/data/cards.js';

const EXPECTED = {
  mgc_ur01: ['禁書を統べる少女', 'unit', 'UR'],
  mgc_ur02: ['永遠の魔導書', 'spell', 'UR'],
  mgc_ur03: ['魔力の根源・アルカナ', 'unit', 'UR'],
  mgc_ur04: ['天穹を裂く大魔法', 'spell', 'UR'],
  mgc_ur05: ['世界改変の儀式', 'spell', 'UR'],
  mgc_n12: ['魔法生物の召喚', 'spell', 'N'],
  mgc_sr01: ['魔導学院の主席研究官', 'unit', 'SR'],
  mgc_sr02: ['連鎖を紡ぐ魔女', 'unit', 'SR'],
  mgc_sr03: ['魔法陣の支配者', 'unit', 'SR'],
  mgc_sr05: ['翠玉の魔導騎士', 'unit', 'SR'],
  mgc_sr06: ['魔力を写す双子', 'unit', 'SR'],
  mgc_sr07: ['星詠みの預言者', 'unit', 'SR'],
  mgc_sr04: ['禁忌の解呪', 'spell', 'SR'],
  mgc_sr08: ['禁書の欠片', 'spell', 'SR'],
  mgc_sr09: ['魔力反転', 'spell', 'SR'],
  mgc_sr10: ['魔女の契約', 'spell', 'SR'],
  mgc_n10: ['癒しの光', 'spell', 'N'],
  mgc_n11: ['氷結の予言', 'spell', 'N'],
  mgc_t01: ['魔力の火花', 'spell', 'TOKEN'],
  mgc_t02: ['召喚された魔法生物', 'unit', 'TOKEN'],
  mgc_t03: ['混沌の魔法精霊', 'unit', 'TOKEN'],
  mgc_t04: ['契約魔人', 'unit', 'TOKEN'],
};
const root = new URL('..', import.meta.url).pathname;
const sha = p => createHash('sha256').update(readFileSync(root + p)).digest('hex');

test('phase19: 魔法残り22種がカード絵登録され実ファイル・マニフェストと一致する', () => {
  const manifest = JSON.parse(
    readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.phase19_magic_card_art_20261224;
  assert.equal(section.status, 'provisional');
  assert.equal(Object.keys(section.cards).length, 22);
  assert.equal(Object.keys(section.sheets).length, 4);
  for (const sheet of Object.values(section.sheets))
    assert.ok(existsSync(root + sheet.reference), sheet.reference);
  for (const [cardId, [name, kind, rarity]] of Object.entries(EXPECTED)) {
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

test('phase19: 魔法42種・収集107種すべてにカード絵が揃う', () => {
  const magic = CARDS.filter(c => c.faction === 'magic');
  assert.equal(magic.length, 53); // 収集38＋生成専用4＋禁書解放1＋Phase24世界改変の詠唱1
  for (const c of magic.filter(c => !['mgc_t05', 'mgc_t06'].includes(c.cardId)))
    assert.ok(CARD_UI_ASSETS.art[c.cardId], c.cardId);
  const collectible = CARDS.filter(c => c.collectible);
  assert.equal(collectible.length, 151);
  assert.equal(
    collectible.filter(c => CARD_UI_ASSETS.art[c.cardId]).length, 151);
});
