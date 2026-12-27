// カードUI統合（2026-12-20）: 採用素材・共通コンポーネント・フォールバック
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  CARD_UI_ASSETS, cardFrameFile, cardUiFile, cardUiArt, cardArt, assetInventory,
} from '../src/data/assets.js';
import { CARDS, CARD_MAP } from '../src/data/cards.js';

const root = new URL('..', import.meta.url).pathname;
const sha = f => createHash('sha256').update(readFileSync(root + f)).digest('hex');
const ADOPTED = ['neu_u01', 'toy_u04', 'toy_u06', 'toy_u07', 'neu_s04', 'toy_s02', 'toy_s03'];
const NEUTRAL6 = ['neu_u02', 'neu_u03', 'neu_u04', 'neu_u05', 'neu_u06', 'neu_u07'];
const SPELL5 = ['neu_s01', 'neu_s02', 'neu_s03', 'neu_s05', 'neu_s06']; // 2026-12-20追加
const TOY4 = ['toy_u01', 'toy_u02', 'toy_u03', 'toy_s01']; // 2026-12-20追加
const CRAFTSMAN = ['toy_u05', 'toy_u08']; // 2026-12-20追加
const MAGEKNIGHT = ['neu_u08', 'neu_u09']; // 2026-12-20追加（王toy_u07は採用7種内）
const BETA021 = ['toy_u13', 'toy_s04', 'toy_s05', 'toy_s06', 'toy_s07', 'toy_u14',
  'toy_s08', 'toy_u17', 'toy_s09', 'toy_u15', 'toy_u16', 'neu_u10', 'neu_u11',
  'neu_u12', 'neu_u13', 'neu_s07', 'neu_s08', 'neu_s09', 'neu_s10', 'neu_s11']; // 2026-12-21 Beta0.2新規20種カード絵追加
const BETA023 = ['toy_u09', 'toy_u10', 'toy_u11', 'toy_u12']; // 2026-12-21 Beta0.2.3残り4種カード絵追加
const PHASE10 = ['toy_s10', 'toy_u18', 'toy_u19', 'toy_u20', 'toy_u21', 'toy_u22', 'toy_s11']; // 2026-12-24 限定7種カード絵（provisional）
const PHASE12 = ['neu_l01', 'neu_l02', 'neu_l03', 'neu_l04', 'neu_l05', 'neu_l06',
  'neu_l07', 'neu_l08', 'neu_l09', 'neu_l10', 'neu_l11', 'neu_l12']; // 2026-12-24 無属性限定12種カード絵（provisional、UR6種はPhase12.1統合）
const PHASE18 = ['mgc_n01', 'mgc_n02', 'mgc_n03', 'mgc_n04', 'mgc_n05', 'mgc_n06',
  'mgc_n07', 'mgc_n08', 'mgc_n09', 'mgc_r01', 'mgc_r02', 'mgc_r03', 'mgc_r04',
  'mgc_r05', 'mgc_r06', 'mgc_r07', 'mgc_r08', 'mgc_r09', 'mgc_r10', 'mgc_r11']; // 2026-12-24 Phase18魔法20種カード絵（provisional）
const PHASE19 = ['mgc_n10', 'mgc_n11', 'mgc_n12', 'mgc_sr01', 'mgc_sr02',
  'mgc_sr03', 'mgc_sr04', 'mgc_sr05', 'mgc_sr06', 'mgc_sr07', 'mgc_sr08',
  'mgc_sr09', 'mgc_sr10', 'mgc_ur01', 'mgc_ur02', 'mgc_ur03', 'mgc_ur04',
  'mgc_ur05', 'mgc_t01', 'mgc_t02', 'mgc_t03', 'mgc_t04']; // Phase19魔法残り22種
const PHASE31 = ['mgc_ur06', 'mgc_sr11', 'mgc_sr12', 'mgc_r12', 'mgc_ur07', 'mgc_t07']; // Phase31新規6種
const PHASE34 = ['mgc_sr13', 'mgc_r13', 'mgc_r14']; // Phase34新規3種
const PHASE49 = ['moon_n01','moon_n02','moon_n03','moon_n04','moon_n05','moon_n06','moon_n07','moon_n08','moon_n09','moon_n10','moon_r01','moon_r02','moon_r03','moon_r04','moon_r05','moon_r06','moon_r07','moon_r08','moon_r09','moon_r10']; // Phase49月影N/R20種
const PHASE50 = ['moon_sr01','moon_sr02','moon_sr03','moon_sr04','moon_sr05','moon_ur01','moon_ur02','moon_ur03','moon_ur04','moon_ur05','moon_gsr01','moon_gsr02','moon_gsr03','moon_gur01','moon_gur02','moon_gur03','moon_t01']; // Phase50月影SR/UR/限定/生成17種
const EXPECTED = {
  neu_u01: ['紙片の兵士', 'unit', 'neutral', 'N', 1, 2, 1],
  toy_u04: ['鼓笛隊の人形', 'unit', 'toy', 'R', 3, 2, 2],
  toy_u06: ['からくり騎士', 'unit', 'toy', 'SR', 5, 3, 4],
  toy_u07: ['忘れられた玩具の王', 'unit', 'toy', 'UR', 7, 5, 6],
  neu_s04: ['癒しのしおり', 'spell', 'neutral', 'N', 3, null, null],
  toy_s02: ['おもちゃの修理', 'spell', 'toy', 'R', 3, null, null],
  toy_s03: ['真夜中の人形劇', 'spell', 'toy', 'SR', 5, null, null],
};

test('採用7種は現行カードマスターと指示書表が一致する', () => {
  for (const id of ADOPTED) {
    const c = CARD_MAP[id];
    assert.deepEqual([c.name, c.kind, c.faction, c.rarity, c.cost, c.atk, c.hp],
      EXPECTED[id], id);
    assert.ok(c.text || id === 'neu_u01', `${id} 効果文`);
  }
});

test('フレーム4種・UI6種・イラスト7点が存在し、採用原本も保持される', () => {
  assert.equal(CARD_UI_ASSETS.canvas.width, 600);
  assert.equal(CARD_UI_ASSETS.canvas.height, 1000);
  for (const rarity of ['N', 'R', 'SR', 'UR']) {
    const f = cardFrameFile(rarity);
    assert.ok(existsSync(root + f), f);
    // Phase 14: SR金/UR虹は提供素材のためprovisional、N/Rは正式採用を維持
    assert.equal(CARD_UI_ASSETS.frames[rarity].status,
      (rarity === 'SR' || rarity === 'UR') ? 'provisional' : 'approved');
  }
  for (const name of ['back', 'mana', 'attack', 'hp', 'unit', 'spell']) {
    assert.ok(existsSync(root + cardUiFile(name)), name);
    assert.equal(CARD_UI_ASSETS.ui[name].status, 'approved');
  }
  for (const id of ADOPTED) {
    const art = cardUiArt(id);
    assert.equal(art.file, `assets/cards/art/${id}.png`, id);
    assert.equal(art.status, 'provisional', id); // 切り出し検証素材
    assert.equal(art.adoptedCrop, true, id);
    assert.ok(existsSync(root + art.file), art.file);
    // 切り出し画像を盤面立ち絵へ流用しない
    assert.notEqual(cardArt(id).file, art.file, id);
  }
  for (const f of ['approved_unit_cards.png', 'approved_spell_cards.png',
    'frame_sheet.png', 'ui_sheet.png', 'card_back_original.png', 'composite-check.png'])
    assert.ok(existsSync(root + 'assets/cards/reference/' + f), f);
  const manifest = JSON.parse(readFileSync(root + 'assets/cards/card-ui-manifest.json', 'utf8'));
  assert.equal(manifest.version, 'storybook-card-ui-handoff-1.0');
  assert.deepEqual(manifest.cards.map(c => c.id), ADOPTED);
});

test('未制作カードは同じ枠と仮アイコン／仮画像で識別できる', () => {
  for (const c of CARDS) {
    assert.ok(cardFrameFile(c.rarity), c.cardId);
    const art = cardUiArt(c.cardId);
    assert.ok(art.icon, c.cardId);
    if (!ADOPTED.includes(c.cardId) && !NEUTRAL6.includes(c.cardId) && !SPELL5.includes(c.cardId) && !TOY4.includes(c.cardId) && !CRAFTSMAN.includes(c.cardId) && !MAGEKNIGHT.includes(c.cardId) && !BETA021.includes(c.cardId) && !BETA023.includes(c.cardId) && !PHASE10.includes(c.cardId) && !PHASE12.includes(c.cardId) && !PHASE18.includes(c.cardId) && !PHASE19.includes(c.cardId) && !PHASE31.includes(c.cardId) && !PHASE34.includes(c.cardId) && !PHASE49.includes(c.cardId) && !PHASE50.includes(c.cardId)) assert.equal(art.adoptedCrop, false, c.cardId);
    if (art.file) assert.ok(existsSync(root + art.file), art.file);
  }
  // 2026-12-20 魔法使い・騎士追加で収集26種すべてのカード絵が揃った。
  // 2026-12-21 小型人形 toy_t01 にも立ち絵が付き、カード表示は立ち絵を
  // フォールバック画像として使う（専用カード絵は未制作のまま）。
  assert.equal(cardUiArt('neu_u08').file, 'assets/cards/art/neu_u08.png');
  assert.equal(cardUiArt('toy_t01').file, 'assets/units/toy_t01.png');
  assert.equal(cardUiArt('toy_t01').adoptedCrop, false);
  assert.ok(cardUiArt('toy_t01').icon);
  // 2026-12-20 おもちゃ4種追加で toy_u02 は専用カード絵を取得（クマ兵士仮絵から置換）
  assert.equal(cardUiArt('toy_u02').file, 'assets/cards/art/toy_u02.png');
});

test('共通カードはレイヤー順・スペル数値非表示・裏面非公開を守る', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  const face = app.slice(app.indexOf('function cardFaceHtml'), app.indexOf('function wireCardImages'));
  assert.ok(face.indexOf('sb-card-art') < face.indexOf('sb-card-frame'));
  assert.ok(face.indexOf('sb-card-frame') < face.indexOf('sb-mana'));
  // Phase 14: 名称は cardNameLayout で生成した nameHtml を同位置へ差し込む
  assert.ok(face.indexOf('sb-mana') < face.indexOf('${nameHtml}'));
  assert.ok(face.indexOf('${nameHtml}') < face.indexOf('sb-card-outline'));
  assert.ok(face.includes("c.kind === 'unit' ? `"), '攻撃/HPはユニットのみ');
  assert.ok(face.includes('sb-attack') && face.includes('sb-hp'));
  // Phase 06.3: 種別・説明はカード上に表示せず詳細パネルで確認する
  assert.ok(!face.includes('sb-card-effect') && !face.includes('sb-card-meta'));
  const back = app.slice(app.indexOf('function cardBackEl'), app.indexOf('function chipsRow'));
  assert.ok(!/cardId|rarity|dataset\.card/.test(back), '裏面から内容を識別できない');
  assert.ok(app.includes("backs.append(cardBackEl('card-back-mini'))"));
  // 手札・詳細・報酬・デッキ編集・墓地が同じ cardEl / cardFaceHtml を使う
  assert.ok(app.includes('card.innerHTML = cardFaceHtml(cardId, c'));
  assert.ok(app.includes("cls: 'detail-card'"));
  assert.ok((app.match(/cardEl\(/g) || []).length >= 6);
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  for (const marker of ['.sb-card{', 'aspect-ratio:3/5', 'container-type:inline-size',
    '.sb-card.is-spell .sb-card-name', '.hand-card-fan.sb-card',
    '.sb-card-back', '.card-grid'])
    assert.ok(css.includes(marker), marker);
  // エンジン・AI・カード性能へ画像参照を持ち込まない
  for (const f of ['src/engine/engine.js', 'src/ai/rule-agent.js', 'src/data/cards.js'])
    assert.ok(!readFileSync(root + f, 'utf8').includes('assets/cards/'), f);
});

test('素材一覧にカードUIの採用・検証素材が区別して載る', () => {
  const inv = assetInventory();
  assert.equal(inv.filter(r => r.assetId.startsWith('card-ui.frame.')).length, 4);
  assert.equal(inv.filter(r => r.assetId.startsWith('card-ui.ui.')).length, 6);
  assert.equal(inv.filter(r => r.assetId.startsWith('card-ui.art.')).length, 157); // 収集115＋生成専用魔法5種（Phase34）
  assert.ok(inv.filter(r => r.assetId.startsWith('card-ui.art.'))
    .every(r => (r.status === 'provisional' && existsSync(root + r.file)) ||
      (r.status === 'pending' && !r.file && r.fallbackFile))); // Phase48 月影pending
});
