// Phase 06.3 イラスト重視カード表示 テスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');

test('カード上はイラスト・名前・コスト・攻撃力・HPのみ', () => {
  const face = app.match(/function cardFaceHtml[\s\S]*?\n}\nfunction wireCardImages/)[0];
  for (const banned of ['sb-card-effect', 'sb-card-meta', 'sb-kw-chip',
      'sb-type-icon', 'cardShortText', 'cardFullText'])
    assert.ok(!face.includes(banned), `カード面に ${banned} なし`);
  for (const needed of ['sb-card-art', 'sb-card-frame', 'sb-card-name',
      'sb-mana', 'sb-attack', 'sb-hp'])
    assert.ok(face.includes(needed), `カード面に ${needed} あり`);
  assert.ok(!css.includes('.sb-card-effect'), '白い説明ボックスCSSなし');
});

test('イラスト表示領域が旧60%から拡大されている', () => {
  const m = [...css.matchAll(/\.sb-card-art\{[^}]*height:([\d.]+)%/g)];
  const last = Number(m[m.length - 1][1]);
  assert.ok(last >= 88, `イラスト高さ ${last}%`);
});

test('詳細パネルに正式説明・所属国・種別・レアリティ・Lvがある', () => {
  for (const marker of ['card-detail-pop-text', 'cardFullText(def)',
      '所属国', '種別', 'レアリティ', 'Lv${level}', 'deck53-detail-meta'])
    assert.ok(app.includes(marker), marker);
  // ホバー/長押し/Dキー詳細と戦闘詳細ボックスを維持
  for (const marker of ['mouseover', '550', "'d'", 'showDetail',
      'detail-condition-status'])
    assert.ok(app.includes(marker), marker);
});

import { createProfile, ensureDeckRoom, createSavedDeck, duplicateSavedDeck,
  deleteSavedDeck, setSavedDeckLaw, selectSavedDeck, createRun,
  serializeProfile, deserializeProfile, listSavedDecks } from '../src/run/run.js';
import { encodeDeckCode, decodeDeckCode } from '../src/run/deck-code.js';

function lawProfile() {
  const p = createProfile();
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  if (!p.unlockedCards.includes('toy_u08')) {
    p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
  }
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  ensureDeckRoom(p);
  return p;
}

test('世界法則: デッキごとに独立装備・新規は未装備・複製/削除', () => {
  const p = lawProfile();
  const a = listSavedDecks(p, 'traveler')[0];
  assert.equal(a.lawId, null, '新規デッキは未装備');
  const b = createSavedDeck(p, 'traveler', { name: 'B' });
  assert.equal(b.lawId, null);
  setSavedDeckLaw(p, a.deckId, 'endless-play');
  assert.equal(a.lawId, 'endless-play');
  assert.equal(b.lawId, null, '他デッキへ影響しない');
  const copy = duplicateSavedDeck(p, a.deckId);
  assert.equal(copy.lawId, 'endless-play', '複製時は法則も複製');
  deleteSavedDeck(p, copy.deckId);
  assert.ok(!listSavedDecks(p, 'traveler').some(d => d.deckId === copy.deckId));
  assert.throws(() => setSavedDeckLaw(p, b.deckId, 'nope'), /unknown lawId/);
  const locked = createProfile(); ensureDeckRoom(locked);
  assert.throws(() => setSavedDeckLaw(locked,
    listSavedDecks(locked, 'traveler')[0].deckId, 'endless-play'), /not unlocked/);
});

test('世界法則: 出発時は使用デッキの装備をスナップショット', () => {
  const p = lawProfile();
  const a = listSavedDecks(p, 'traveler')[0];
  const b = createSavedDeck(p, 'traveler', { name: 'B' });
  setSavedDeckLaw(p, a.deckId, 'endless-play');
  selectSavedDeck(p, b.deckId);
  assert.equal(createRun(p, { seed: 1 }).lawId, null, '未装備デッキで出発');
  selectSavedDeck(p, a.deckId);
  const run = createRun(p, { seed: 1 });
  assert.equal(run.lawId, 'endless-play');
  assert.equal(run.growthSnapshot.lawId, 'endless-play');
  setSavedDeckLaw(p, a.deckId, null);
  assert.equal(run.lawId, 'endless-play', '冒険途中の恒久変更に影響されない');
});

test('世界法則: 旧セーブ移行で既存デッキへ継承・往復保持', () => {
  const p = lawProfile();
  p.lawId = 'endless-play';
  for (const d of p.deckRoom.decks) delete d.lawId; // 旧形式
  const restored = deserializeProfile(serializeProfile(p));
  assert.ok(restored.deckRoom.decks.every(d => d.lawId === 'endless-play'));
  assert.equal(restored.lawId, 'endless-play');
  const fresh = createSavedDeck(restored, 'traveler', { name: '新規' });
  assert.equal(fresh.lawId, null, '移行後の新規デッキは未装備');
  const again = deserializeProfile(serializeProfile(restored));
  assert.equal(listSavedDecks(again, 'traveler')
    .find(d => d.deckId === fresh.deckId).lawId, null, '再移行で上書きしない');
});

test('世界法則: デッキコードに装備法則を含み読込できる', () => {
  const p = lawProfile();
  const a = listSavedDecks(p, 'traveler')[0];
  const code = encodeDeckCode({ name: a.name, cards: a.cards,
    coverCardId: a.coverCardId ?? null, lawId: 'endless-play' });
  assert.equal(decodeDeckCode(code).lawId, 'endless-play');
  const old = encodeDeckCode({ name: a.name, cards: a.cards });
  assert.equal(decodeDeckCode(old).lawId, null, '法則なしコードも読める');
});
