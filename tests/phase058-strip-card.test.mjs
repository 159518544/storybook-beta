// Phase 05.8 編成済みデッキ帯カード拡大＋Lv/枚数表示（工房式）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProfile, serializeProfile, deserializeProfile } from '../src/run/run.js';
import { deckEntries } from '../src/ui/deck-room.js';

const app = readFileSync('src/ui/app.js', 'utf8');
const css = readFileSync('src/ui/style.css', 'utf8');

test('編成カード拡大: 所持7cqwとほぼ1対1の7.8cqw', () => {
  const owned = Number(css.match(
    /\.card\.sb-card\.deck53-owned-face\{flex:none;width:([\d.]+)cqw\}/)[1]);
  const strip = Number(css.match(
    /\.card\.sb-card\.deck53-strip-face\{flex:none;width:([\d.]+)cqw\}/)[1]);
  assert.ok(strip > 6.6, '従来6.6cqwより大きい');
  const ratio = strip / owned;
  assert.ok(ratio >= 1.0 && ratio <= 1.25, `幅比 ${ratio}`);
});

test('枚数表示: 重なりバッジ廃止・カード下にLvと×n（工房式）', () => {
  // 編成帯ではcount-badgeを使わない（ボス前準備の別表示は対象外）
  const stripCode = app.slice(app.indexOf('function refreshStrip'),
    app.indexOf('function refreshDetail'));
  assert.ok(!stripCode.includes('count-badge'));
  assert.ok(stripCode.includes("meta.dataset.testid = 'deck-strip-meta'"));
  assert.ok(stripCode.includes("'deck53-strip-lv'"));
  assert.ok(stripCode.includes("'deck53-strip-count'"));
  assert.ok(stripCode.includes('entry.level >= CARD_MAX_LEVEL'));
  assert.ok(stripCode.includes('item.append(face, meta, ops)'));
  // 工房一覧と同じ左右配置（Lv左・×n右）
  assert.ok(css.includes('.deck53-strip-meta{width:7.8cqw'));
  assert.ok(css.includes('justify-content:space-between'));
});

test('編成帯データにLvが含まれる（冒険中はスナップショットLv経由）', () => {
  const p = createProfile();
  const id = p.unlockedCards[0];
  p.cardLevels = { [id]: 7 };
  const [entry] = deckEntries(p, { [id]: 2 });
  assert.equal(entry.level, 7);
  assert.equal(entry.count, 2);
  const [snap] = deckEntries(p, { [id]: 2 }, () => 3);
  assert.equal(snap.level, 3);
});

test('配分維持とセーブ往復不変（表示のみの変更）', () => {
  const grab = re => Number(css.match(re)[1]);
  const ownedH = grab(/\.deck53-owned-grid\{[^}]*height:([\d.]+)%/);
  const stripTop = grab(/\.deck53-strip\{[^}]*top:([\d.]+)%/);
  const stripH = grab(/\.deck53-strip\{[^}]*height:([\d.]+)%/);
  assert.ok(Math.abs(ownedH - 48) < 1.5);
  assert.ok(Math.abs(stripH - 40) < 1.5);
  assert.ok(stripTop + stripH <= 100.01);
  const p = createProfile();
  const restored = deserializeProfile(serializeProfile(p));
  assert.deepEqual(restored.deck, p.deck);
  assert.deepEqual(restored.ownedCardCounts, p.ownedCardCounts);
});
