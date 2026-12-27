// Closed Beta 0.2.3 残り4種カード絵（立ち絵流用許可＋自作背景合成、provisional）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CARD_UI_ASSETS, cardUiArt, cardArt } from '../src/data/assets.js';
import { getCard, CARDS } from '../src/data/cards.js';
import { CARD_POOL } from '../src/data/run-masters.js';
import { drawRewards } from '../src/run/run.js';
import { PythonRandom } from '../src/engine/rng.js';

const EXPECTED = {
  toy_u09: 'いたずら人形', toy_u10: '修理見習い',
  toy_u11: '人形工房の見習い', toy_u12: '糸操りの人形師',
};
const root = new URL('..', import.meta.url).pathname;
const sha = p => createHash('sha256').update(readFileSync(root + p)).digest('hex');

test('beta023: 4種がカード絵として登録され実ファイル・マニフェストと一致する', () => {
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  const section = manifest.beta023_card_art_20261221;
  assert.equal(section.status, 'provisional');
  assert.equal(section.cards.length, 4);
  assert.ok(section.notes.includes('流用を明示許可'));
  for (const [cardId, name] of Object.entries(EXPECTED)) {
    assert.equal(getCard(cardId).name, name, cardId);
    const art = cardUiArt(cardId);
    assert.equal(art.file, `assets/cards/art/${cardId}.png`, cardId);
    assert.equal(art.status, 'provisional', cardId);
    assert.equal(art.adoptedCrop, true, cardId);
    assert.ok(art.icon, `${cardId} 仮アイコンフォールバック維持`);
    assert.ok(existsSync(root + art.file), art.file);
    const buf = readFileSync(root + art.file);
    assert.equal(buf.readUInt32BE(16), 546, cardId);
    assert.equal(buf.readUInt32BE(20), 600, cardId);
    const row = section.cards.find(c => c.cardId === cardId);
    assert.ok(row, cardId);
    assert.equal(sha(row.file), row.sha256, cardId);
    assert.equal(sha(row.sourceStandee), row.sourceStandeeSha256, cardId);
    // 盤面立ち絵は分離管理のまま、standeeOnly は解除済み
    assert.equal(cardArt(cardId).file, `assets/units/${cardId}.png`, cardId);
    assert.equal(cardArt(cardId).standeeOnly, undefined, cardId);
  }
});

test('beta023: Beta 0.2新規24種全てにカード絵が揃う（Phase19で魔法全種差し替え済み）', () => {
  // Phase17魔法カードはprovisionalArt。Phase18で20種のカード絵を登録
  const beta02New = CARDS.filter(c =>
    c.provisionalArt && c.collectible && c.faction !== 'magic' &&
    c.faction !== 'moonshadow'); // Phase48 月影は素材未添付・pending
  assert.equal(beta02New.length, 43); // Beta0.2新規24＋Phase10限定7＋Phase12限定12
  // Phase12.1でUR6種（neu_l07〜neu_l12）のイラストも統合済み
  for (const c of beta02New) {
    assert.ok(CARD_UI_ASSETS.art[c.cardId], c.cardId);
    assert.equal(cardUiArt(c.cardId).file, `assets/cards/art/${c.cardId}.png`, c.cardId);
  }
  // 収集107種すべてにカード絵（Phase19で魔法残り18種も登録）
  const collectible = CARDS.filter(c => c.collectible);
  assert.equal(collectible.length, 151);
  assert.equal(collectible.filter(c => CARD_UI_ASSETS.art[c.cardId]).length, 151);
  const magic = collectible.filter(c => c.faction === 'magic');
  assert.equal(magic.length, 46);
  for (const c of magic) {
    assert.equal(cardUiArt(c.cardId).file,
      `assets/cards/art/${c.cardId}.png`, c.cardId);
    assert.equal(cardUiArt(c.cardId).status, 'provisional', c.cardId);
  }
});

test('beta023: 低コスト5種は報酬プールに入り抽選で入手できる', () => {
  const five = [...Object.keys(EXPECTED), 'toy_u13'];
  for (const cardId of five) {
    const row = CARD_POOL.find(c => c.cardId === cardId);
    assert.ok(row, cardId);
    assert.equal(row.faction, 'toy', cardId);
  }
  // 決定的シードで通常/強敵/中ボス/宝箱の各抽選に5種全てが現れる
  for (const kind of ['normal', 'elite', 'midboss', 'chest']) {
    const rng = new PythonRandom(42);
    const seen = new Set();
    for (let i = 0; i < 20000; i++)
      for (const id of drawRewards(kind, rng)) seen.add(id);
    for (const cardId of five) assert.ok(seen.has(cardId), `${kind} ${cardId}`);
  }
  // 最終ボス報酬はNが出ない表のためR3種のみ（他のNカードと同じ扱い）
  const rng = new PythonRandom(42);
  const seen = new Set();
  for (let i = 0; i < 20000; i++)
    for (const id of drawRewards('finalboss', rng)) seen.add(id);
  for (const cardId of ['toy_u11', 'toy_u12', 'toy_u13'])
    assert.ok(seen.has(cardId), `finalboss ${cardId}`);
  assert.ok(!seen.has('toy_u09') && !seen.has('toy_u10'));
});
