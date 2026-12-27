// Phase 02.2 戦闘UI: 素材・テーマ・表示専用演出の静的検証
// ゲームロジック（engine/run/ai/cards）は変更しない前提を守る。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  ASSET_MANIFEST, assetFile, characterAssetFile, cardArt, battleTheme, assetInventory,
} from '../src/data/assets.js';
import { CARDS } from '../src/data/cards.js';

const root = new URL('..', import.meta.url).pathname;
const sha = f => createHash('sha256').update(readFileSync(root + f)).digest('hex');

test('ポップアップ城下町つき見開き絵本背景と迷子の紙兵が同梱されハッシュ一致', () => {
  const bg = ASSET_MANIFEST['bg.open-book-battle'].variants.normal;
  const soldier = ASSET_MANIFEST['char.lost-paper-soldier'].variants.normal;
  assert.equal(bg.status, 'provisional');
  assert.equal(soldier.status, 'provisional');
  assert.equal(sha(bg.file), bg.sha256);
  assert.equal(sha(soldier.file), soldier.sha256);
  assert.equal(characterAssetFile('lost-paper-soldier'), soldier.file);
});

test('少女は新画像へ切替・旧採用PNGは原本保持、状態差分は通常へフォールバック', () => {
  const girlV2 = 'assets/characters/toy_doll_girl_v2.png';
  for (const state of ['normal', 'conversation', 'victory', 'defeat', 'hurt', 'skill', 'leaderIcon'])
    assert.equal(characterAssetFile('forgotten-doll-girl', state), girlV2, state);
  assert.equal(characterAssetFile('doll-girl', 'hurt'), girlV2);
  assert.equal(ASSET_MANIFEST['char.toy-doll-girl'].variants.legacyApproved.file,
    'assets/characters/toy_doll_girl_approved.png');
  assert.equal(characterAssetFile('traveler'), 'assets/characters/traveler_v1.png');
});

test('戦闘テーマは設定で背景・配色を差し替えられる', () => {
  const theme = battleTheme('toy');
  assert.equal(theme.backgroundAssetId, 'bg.open-book-battle');
  assert.ok(assetFile(theme.backgroundAssetId));
  assert.ok(theme.palette.ally && theme.palette.enemy);
  assert.equal(battleTheme('unknown-country'), theme); // 未制作国は既定テーマ
});

test('全カードにイラスト枠があり、未制作は仮アイコンで区別できる', () => {
  for (const c of CARDS) {
    const art = cardArt(c.cardId);
    assert.ok(art.icon, c.cardId);
    assert.ok(['approved', 'provisional', 'pending'].includes(art.status), c.cardId);
    if (art.file) assert.ok(existsSync(root + art.file), art.file);
  }
  const inv = assetInventory();
  assert.ok(inv.some(r => r.assetId === 'bg.open-book-battle' && r.status === 'provisional'));
  // Phase17魔法42種（収集38＋生成4）はインベントリにも登録される
  // （card.*は全116種分）。Phase 20でフォロワー20種は立ち絵登録済み
  // （provisional）、スペル22種はpending＋仮アイコン維持。
  const invCards = inv.filter(r => r.assetId.startsWith('card.'));
  assert.equal(invCards.length, CARDS.length); // 116
  for (const c of CARDS.filter(c => c.faction === 'magic')) {
    const row = invCards.find(r => r.assetId === `card.${c.cardId}`);
    assert.ok(row, c.cardId);
    if (c.kind === 'unit') {
      assert.equal(row.file, `assets/units/${c.cardId}.png`, c.cardId);
      assert.equal(row.status, 'provisional', c.cardId);
      assert.equal(cardArt(c.cardId).file, row.file, c.cardId);
      assert.equal(cardArt(c.cardId).status, 'provisional', c.cardId);
    } else {
      assert.equal(row.file, null, c.cardId);
      assert.equal(row.status, 'pending', c.cardId);
      assert.equal(cardArt(c.cardId).file, null, c.cardId);
      assert.equal(cardArt(c.cardId).status, 'pending', c.cardId);
    }
    assert.ok(cardArt(c.cardId).icon, c.cardId);
  }
});

test('UIに2.5Dステージ・扇状手札・糸・演出キューの実装がある', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  for (const marker of ['battle-stage', 'open-book', 'fan-hand', 'fate-thread',
    'card-detail', 'leader-standee', 'unit-standee', 'fx-layer', 'fx-speed',
    'Escape', 'SLOT_POS'])
    assert.ok(app.includes(marker), marker);
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  for (const marker of ['.book-arena', '.hand-card-fan', '.fate-thread-layer',
    '.unit-shadow', 'rarity-UR', '@media(max-width:820px)'])
    assert.ok(css.includes(marker), marker);
});

test('演出・糸は表示専用でエンジンへ画像や状態変更を持ち込まない', () => {
  const engine = readFileSync(root + 'src/engine/engine.js', 'utf8');
  assert.ok(!/\.png|\.webp|fate-thread|fx-layer/.test(engine));
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  // 糸は合法対象（targetable / leader-target）にだけ引く
  assert.ok(app.includes("classList.contains('targetable')"));
  // 自リーダーを通常攻撃対象にしない（P0-1維持）
  assert.ok(app.includes('side === 1 && selection?.kind === \'unit\''));
});

test('クマ兵士PNGが小型ぬいぐるみへprovisional割り当てされ改変されていない', () => {
  const bear = 'assets/enemies/plush_bear_soldier_v1.png';
  const entry = ASSET_MANIFEST['char.plush-guardian'];
  assert.equal(entry.status, 'provisional'); // 正式素材と誤認させない
  // 2026-12-20 守護者・中ボスは専用画像へ差し替え。クマ兵士は小型のみ維持。
  assert.equal(entry.variants.normal.file, 'assets/units/toy_u08.png');
  assert.equal(entry.variants.normal.status, 'provisional');
  assert.equal(sha(bear), '553e8608ae9801633e0a117cdbc1e92afe5d912abe3be18a01d936378e7f4a96');
  assert.equal(characterAssetFile('plush-guardian'), 'assets/units/toy_u08.png'); // 中ボス
  assert.equal(cardArt('toy_u08').file, 'assets/units/toy_u08.png');
  assert.equal(cardArt('toy_t02').file, bear);
  assert.equal(cardArt('toy_t02').status, 'provisional');
  // 2026-12-20 おもちゃ4種追加: 番人 toy_u02 は専用立ち絵へ置換（素材自体は保持）
  assert.equal(cardArt('toy_u02').file, 'assets/units/toy_u02.png');
  assert.equal(cardArt('toy_u02').status, 'provisional');
});

test('接地影・遠近・前後関係・立ち上がり演出の実装がある（配置は不変）', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  // 配置は左味方・右敵、奥2・手前3（2.5D強化で大型化に合わせ微調整）
  assert.ok(app.includes('[34.5, 48, 0.76]'), '奥スロット');
  assert.ok(app.includes('[19, 11, 1.0]'), '手前スロット');
  // 前後関係は足元位置（bottom）基準のz-index＋depth区分
  assert.ok(app.includes('10 + Math.round((100 - bottom))'));
  assert.ok(app.includes("dataset.depth"));
  // 接地影は柔らかな楕円（ぼかし付き）で全ユニット・リーダー共通
  assert.ok(css.includes('radial-gradient(ellipse at center'));
  assert.ok(css.includes('filter:blur(2.5px)'));
  assert.ok(app.includes("el('div', 'unit-shadow')"));
  assert.ok(app.includes("'unit-shadow leader-shadow'"));
  // 味方ユニットは敵側を向く（左右反転）、立ち上がり演出は表示専用
  assert.ok(css.includes('.page-ally .unit-art{transform:scaleX(-1)}'));
  assert.ok(css.includes('@keyframes fxRise'));
  // 演出強化でAnimationManagerへ移行: 召喚の立ち上がりはステップ再生側で付与
  assert.ok(app.includes("animUnitClass(step.uid, 'fx-rising', step, cleanups)"));
  assert.ok(app.includes('new AnimationManager'));
});

test('2.5D強化: 新フィールド・二層影・大型化・共通アニメーション・折りたたみ', () => {
  const bg = ASSET_MANIFEST['bg.open-book-battle'].variants.normal;
  assert.equal(bg.file, 'assets/backgrounds/toy_kingdom_popup_book_battle_v2.png');
  assert.equal(sha(bg.file),
    'd54060d1ae9f9d960b120b8800830cce07b64606dd65fb58154d1afedcd6b097');
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  // 投影影（右下）と接地影の別レイヤーを全ユニット・リーダー共通で描く
  assert.ok(app.includes("'unit-cast-shadow'"));
  assert.ok(app.includes("'unit-cast-shadow leader-cast-shadow'"));
  assert.ok(css.includes('.unit-cast-shadow{'));
  assert.ok(css.includes('skewX(-40deg)')); // 左上光源→右下へ伸びる投影
  // ユニット大型化とリーダー／ボスの大型表示
  assert.ok(css.includes('.unit-figure{height:calc(var(--px)*156)}'));
  assert.ok(css.includes('.leader-standee.is-boss .leader-full{height:calc(var(--px)*382);'));
  assert.ok(app.includes("' is-boss'"));
  // 召喚・待機・攻撃・被弾・撃破の共通2Dアニメーション（影連動）
  for (const marker of ['@keyframes unitIdle', '@keyframes fxAttack', '@keyframes fxHit',
    '@keyframes fxDefeat', '@keyframes fxAttackShadow', '@keyframes fxDefeatShadow',
    'fx-attacking', 'fx-hit', 'fx-ghost'])
    assert.ok(css.includes(marker) || app.includes(marker), marker);
  assert.ok(app.includes("animUnitClass(step.uid, 'fx-attacking', step, cleanups)"));
  assert.ok(app.includes("case 'death':"));
  // コンパクトな足元プレートと詳細パネルの空表示
  assert.ok(app.includes('unit-plate-main'));
  assert.ok(css.includes('.card-detail.is-empty'));
  // ボス説明は戦闘開始後に折りたたみ、再展開できる
  assert.ok(app.includes('boss-intro-expand'));
  assert.ok(app.includes('boss-intro-collapse'));
  assert.ok(app.includes("bossIntroExpanded ?? (battle.phase === 'mulligan')"));
  // 扇状手札は維持
  assert.ok(css.includes('.hand-card-fan'));
});

test('最大5体UI: 千鳥配置・名前なしプレート・領域分離・一体スケール', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  // 千鳥配置: 奥2（34.5/65.5%）と手前3（19/50/81%）を半間隔ずらす固定座標
  assert.ok(app.includes('[34.5, 48, 0.76], [65.5, 48, 0.76], [19, 11, 1.0], [50, 9.5, 1.05], [81, 11, 1.0]'));
  // 名前は常時表示せず、攻撃力・HP・状態アイコンのみ。名前は詳細表示で確認
  assert.ok(!app.includes('<span class="unit-name">'));
  assert.ok(app.includes('STATE_ICONS'));
  assert.ok(app.includes('data-state="${esc(b)}"'));
  assert.ok(app.includes('showDetail(u.cardId, u); // 名前・効果は選択時の詳細で確認できる'));
  // リーダー専用領域（230）と絵本ページを分離し、詳細は綴じ目上に置く
  assert.ok(css.includes('grid-template-columns:calc(var(--px)*230) 1fr calc(var(--px)*230)'));
  assert.ok(css.includes('.card-detail{width:calc(var(--px)*238)'));
  // 基準幅1600の設計座標で盤面とUIを一体的に拡大縮小する
  assert.ok(css.includes('--px:calc(min(1860px,100vw - 43px) / 1600)'));
  assert.ok(css.includes('.hand-card-fan{flex-basis:calc(var(--px)*132)'));
  assert.ok(css.includes('.unit-slot{width:calc(var(--px)*160)'));
});

test('没入型フルスクリーン: 16:9一体スケール・絵本88%・結晶マナ・デバッグ分離', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  // 戦闘中のみページ型UI（タイトル・Phase・説明・メッセージ）を隠す
  assert.ok(app.includes("document.body.classList.toggle('battle-fullscreen'"));
  assert.ok(css.includes('body.battle-fullscreen #app>header'));
  assert.ok(css.includes('body.battle-fullscreen{overflow:hidden'));
  // 1600×900設計座標をビューポートへ一体スケールし縦スクロールなし
  assert.ok(css.includes('--px:calc(min(100vw / 1600,100dvh / 900))'));
  assert.ok(css.includes('width:calc(var(--px)*1600);height:calc(var(--px)*900)'));
  // 絵本表示領域は画面幅の88%（1408/1600）、外枠なし
  assert.ok(css.includes('width:calc(var(--px)*1408);height:calc(var(--px)*792)'));
  // リーダーは小型HPゲージ＋能力ボタン、マナは結晶型
  assert.ok(app.includes("'hp-gauge'"));
  assert.ok(app.includes("'mana-crystals'"));
  assert.ok(css.includes('.mana-crystal.filled'));
  assert.ok(css.includes('clip-path:polygon(50% 0,100% 32%,78% 100%,22% 100%,0 32%)'));
  // デバッグは通常画面から分離した閉じたドロワー
  assert.ok(app.includes("'debug-drawer'"));
  assert.ok(app.includes("'debug-drawer-toggle'"));
  assert.ok(!app.includes('if (debugOn) root.append(debugPanelEl());\n  captureUnitRects();'));
  // 不要ラベル（ページ名）は常時表示しない
  assert.ok(!app.includes("'page-label'"));
});
