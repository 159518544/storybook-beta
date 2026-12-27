// Phase 20 魔法の国フォロワー立ち絵20種差し替え（provisional）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cardArt, cardUiArt } from '../src/data/assets.js';
import { getCard } from '../src/data/cards.js';

const EXPECTED = {
  mgc_n01: '魔導書の使い魔', mgc_n02: '学院の優等生',
  mgc_n03: '魔力喰らいの精霊', mgc_n04: '見習い魔法使い',
  mgc_r01: '魔導学院の研究者', mgc_r02: '連鎖の魔術師',
  mgc_r03: '魔法陣の守護者', mgc_r04: '魔力を宿す魔剣士',
  mgc_r05: '禁書の管理人', mgc_sr01: '魔導学院の主席研究官',
  mgc_sr02: '連鎖を紡ぐ魔女', mgc_sr03: '魔法陣の支配者',
  mgc_sr05: '翠玉の魔導騎士', mgc_sr06: '魔力を写す双子',
  mgc_sr07: '星詠みの預言者', mgc_ur01: '禁書を統べる少女',
  mgc_ur03: '魔力の根源・アルカナ', mgc_t02: '召喚された魔法生物',
  mgc_t03: '混沌の魔法精霊', mgc_t04: '契約魔人',
};
const root = new URL('..', import.meta.url).pathname;
const sha = p => createHash('sha256').update(readFileSync(root + p)).digest('hex');

test('phase20: 立ち絵20種が assets/units に登録されマニフェストと一致する', () => {
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.phase20_magic_standees_20261224;
  assert.equal(section.status, 'provisional');
  assert.equal(section.units.length, 20);
  const byId = Object.fromEntries(section.units.map(u => [u.cardId, u]));
  for (const [cardId, name] of Object.entries(EXPECTED)) {
    assert.equal(getCard(cardId).name, name, cardId);
    assert.equal(getCard(cardId).kind, 'unit', cardId);
    const art = cardArt(cardId);
    assert.equal(art.file, `assets/units/${cardId}.png`, cardId);
    assert.equal(art.status, 'provisional', cardId);
    assert.equal(art.standeeFallback, undefined, cardId);
    // カード絵は従来どおり分離管理のまま
    assert.equal(cardUiArt(cardId).file, `assets/cards/art/${cardId}.png`, cardId);
    const row = byId[cardId];
    assert.ok(row, cardId);
    assert.equal(row.name, name, cardId);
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

test('phase20: 検証局面とDEVプリセットがあり魔法スペルは仮アイコン維持', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  assert.ok(app.includes('phase20-standees-a'));
  assert.ok(app.includes('phase20-standees-b'));
  for (const id of Object.keys(EXPECTED)) assert.ok(app.includes(id), id);
  const panel = readFileSync(root + 'src/dev/dev-panel.js', 'utf8');
  assert.ok(panel.includes('dev20-magic-standees'));
  // スペルは盤面に出ないため立ち絵登録しない
  for (const id of ['mgc_n05', 'mgc_r06', 'mgc_sr04', 'mgc_ur02', 'mgc_t01'])
    assert.equal(cardArt(id).file, null, id);
});
