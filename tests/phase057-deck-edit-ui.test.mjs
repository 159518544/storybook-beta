// Phase 05.7 デッキ編成画面 操作性・画面配分改善
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProfile, serializeProfile, deserializeProfile } from '../src/run/run.js';

const app = readFileSync('src/ui/app.js', 'utf8');
const css = readFileSync('src/ui/style.css', 'utf8');

test('クリック詳細・＋/−枚数変更・右クリック/長押し詳細の配線（06.7.2）', () => {
  // Phase 06.7.2: カード本体クリックは追加/削除でなく詳細ポップアップ
  assert.equal((app.match(/item\.title = 'クリックで詳細／＋・−で枚数変更'/g) || []).length, 2);
  assert.ok(!app.includes('クリックで1枚追加'));
  assert.ok(!app.includes('クリックで1枚削除'));
  assert.ok(app.includes("node.addEventListener('contextmenu'"));
  assert.ok(app.includes('pressTimer = setTimeout(openDetail, 550)'));
  assert.ok(app.includes("if (ev.pointerType === 'mouse') return;"));
  // 追加・削除・詳細ボタンは残す
  assert.ok(app.includes("btn('＋', 'deck-add-btn'"));
  assert.ok(app.includes("btn('−', 'deck-remove-btn'"));
  assert.ok(app.includes("btn('詳細', 'deck-detail-btn'"));
  // コピー対策（全体contextmenu抑制）と両立: 詳細表示のみで画像保存は開かない
  assert.ok(app.includes("ev.target?.closest?.('#game, header')) ev.preventDefault()"));
});

test('矢印キー選択: カード自体がkb候補・白発光枠・Enterで詳細（06.7.2）', () => {
  assert.ok(app.includes("node.setAttribute('role', 'button')"));
  assert.ok(app.includes('node.tabIndex = 0'));
  assert.ok(app.includes('b.dataset.kbSkip')); // 内側ボタンで外側候補を潰さない
  assert.ok(app.includes(`'[data-testid="deck-owned-card"], [data-testid="deck-save"]'`));
  assert.ok(css.includes('.deck53-strip-item.kb-selected'));
  assert.ok(css.includes('outline:3px solid #fff'));
  assert.ok(css.includes('rgba(255,255,255,.85)')); // 白発光
});

test('画面配分: ヘッダー約12% / 所持約48% / 編成約40%', () => {
  const grab = re => Number(css.match(re)[1]);
  const headTop = grab(/\.deck53-edit-head\{[^}]*top:([\d.]+)%/);
  const filterTop = grab(/\.deck53-filter-bar\{[^}]*top:([\d.]+)%/);
  const filterH = grab(/\.deck53-filter-bar\{[^}]*height:([\d.]+)%/);
  const ownedTop = grab(/\.deck53-owned-grid\{[^}]*top:([\d.]+)%/);
  const ownedH = grab(/\.deck53-owned-grid\{[^}]*height:([\d.]+)%/);
  const stripTop = grab(/\.deck53-strip\{[^}]*top:([\d.]+)%/);
  const stripH = grab(/\.deck53-strip\{[^}]*height:([\d.]+)%/);
  assert.ok(Math.abs((filterTop + filterH) - 12) < 1.5, 'header ~12');
  assert.ok(headTop < filterTop);
  assert.ok(Math.abs(ownedH - 48) < 1.5, 'owned ~48');
  assert.ok(Math.abs(stripH - 40) < 1.5, 'strip ~40');
  assert.ok(ownedTop + ownedH <= stripTop + 0.01, '重なりなし');
  assert.ok(stripTop + stripH <= 100.01, '画面内');
  // 編成済みカードを大きく（Phase 05.8で6.6→7.8cqwへさらに拡大）
  assert.ok(css.includes('.card.sb-card.deck53-strip-face{flex:none;width:7.8cqw}'));
});

test('セーブ往復不変（表示・操作のみの変更）', () => {
  const p = createProfile();
  const restored = deserializeProfile(serializeProfile(p));
  assert.deepEqual(restored.deck, p.deck);
  assert.deepEqual(restored.ownedCardCounts, p.ownedCardCounts);
});
