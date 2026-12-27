// Phase 14 SR金/UR虹フレーム＋名称表示共通化
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CARD_UI_ASSETS, cardFrameFile } from '../src/data/assets.js';
import { CARDS } from '../src/data/cards.js';
import {
  cardNameLayout, cardNameWidth, CARD_NAME_FONT_STEPS_CQW,
} from '../src/ui/card-text.js';

const root = new URL('..', import.meta.url).pathname;
const read = f => readFileSync(root + f, 'utf8');
const sha = f => createHash('sha256')
  .update(readFileSync(root + f)).digest('hex');
// プレート内側の使用可能幅（card-text.js と同じ前提）
const USABLE = { unit: 57, spell: 75 };

test('フレーム割当: SR金/UR虹はprovisional、N/R・TOKENは既存維持', () => {
  assert.equal(cardFrameFile('SR'), 'assets/cards/frames/SR.png');
  assert.equal(cardFrameFile('UR'), 'assets/cards/frames/UR.png');
  assert.equal(cardFrameFile('N'), 'assets/cards/frames/N.png');
  assert.equal(cardFrameFile('R'), 'assets/cards/frames/R.png');
  assert.equal(cardFrameFile('TOKEN'), 'assets/cards/frames/N.png');
  assert.equal(CARD_UI_ASSETS.frames.SR.status, 'provisional');
  assert.equal(CARD_UI_ASSETS.frames.UR.status, 'provisional');
  assert.equal(CARD_UI_ASSETS.frames.N.status, 'approved');
  assert.equal(CARD_UI_ASSETS.frames.R.status, 'approved');
  // 全カードがレア度に応じたフレームへ一元的に割り当たる
  for (const c of CARDS)
    assert.equal(cardFrameFile(c.rarity),
      `assets/cards/frames/${c.rarity === 'TOKEN' ? 'N' : c.rarity}.png`,
      c.cardId);
  // 共通描画経路のみでフレームを出す（画面別の個別描画を作らない）
  const app = read('src/ui/app.js');
  assert.equal((app.match(/cardFrameFile\(/g) || []).length, 1);
  assert.ok(app.includes('card.innerHTML = cardFaceHtml(cardId, c'));
});

test('素材マニフェスト: 原本・旧フレーム保持とSHA-256一致', () => {
  const manifest = JSON.parse(read('assets/asset_manifest.json'));
  const entry = manifest.phase14_card_frames_20261224;
  assert.ok(entry, 'phase14エントリ');
  assert.equal(entry.status, 'provisional');
  for (const rarity of ['SR', 'UR']) {
    const f = entry.frames[rarity];
    assert.equal(f.status, 'provisional');
    assert.deepEqual(f.size, [600, 1000]);
    assert.ok(existsSync(root + f.file), f.file);
    assert.equal(sha(f.file), f.sha256, `${rarity} 現行SHA`);
    assert.ok(existsSync(root + f.original), f.original);
    assert.equal(sha(f.original), f.originalSha256, `${rarity} 原本SHA`);
    assert.ok(existsSync(root + f.previousFrame), f.previousFrame);
    assert.equal(sha(f.previousFrame), f.previousFrameSha256,
      `${rarity} 旧フレームSHA`);
    assert.notEqual(f.sha256, f.previousFrameSha256);
  }
  // N/RファイルはPhase 13時点のハッシュから不変
  const rows = manifest.card_ui_20261220.files;
  const rowOf = file => rows.find(r => r.file === file);
  assert.equal(sha('assets/cards/frames/N.png'),
    rowOf('assets/cards/frames/N.png').sha256);
  assert.equal(sha('assets/cards/frames/R.png'),
    rowOf('assets/cards/frames/R.png').sha256);
  assert.equal(rowOf('assets/cards/frames/SR.png').sha256,
    entry.frames.SR.sha256);
  assert.equal(rowOf('assets/cards/frames/UR.png').sha256,
    entry.frames.UR.sha256);
});

test('名称分割: 全カードが最大2行・使用可能幅に収まり正式名称を失わない', () => {
  for (const c of CARDS) {
    const layout = cardNameLayout(c.name, c.kind);
    assert.ok(layout.lineCount >= 1 && layout.lineCount <= 2, c.name);
    assert.equal(layout.lines.join(''), c.name, `${c.name} 全文保持`);
    for (const line of layout.lines)
      assert.ok(cardNameWidth(line) * layout.fontCqw <=
        USABLE[c.kind === 'spell' ? 'spell' : 'unit'] + 0.001,
        `${c.name}: 「${line}」が幅超過`);
    assert.ok(CARD_NAME_FONT_STEPS_CQW.includes(layout.fontCqw));
    assert.equal(layout.fontClass,
      `name-f${CARD_NAME_FONT_STEPS_CQW.indexOf(layout.fontCqw)}`);
  }
});

test('名称分割: 短名1行・最長名は区切り優先の2行・縮小は最小限', () => {
  // 短名は1行・最大フォント
  const short = cardNameLayout('玩具職人', 'unit');
  assert.deepEqual(short.lines, ['玩具職人']);
  assert.equal(short.fontCqw, 8.6);
  // 現行最長（11文字）: 終末の人形・レクイエム / 終演へのカウントダウン
  const longest = CARDS.reduce((a, b) =>
    [...b.name].length > [...a.name].length ? b : a);
  assert.equal([...longest.name].length, 12); // Phase48 偽りの聖女・ヴェルリア等
  assert.deepEqual(cardNameLayout('終末の人形・レクイエム', 'unit').lines,
    ['終末の人形・', 'レクイエム']);
  assert.deepEqual(cardNameLayout('終演へのカウントダウン', 'spell').lines,
    ['終演への', 'カウントダウン']);
  assert.deepEqual(cardNameLayout('原初の傀儡・ノクス', 'unit').lines,
    ['原初の傀儡・', 'ノクス']);
  // ひらがな語中で切らない
  assert.deepEqual(cardNameLayout('ぬいぐるみの守護者', 'unit').lines,
    ['ぬいぐるみの', '守護者']);
  // 7文字ユニットは1行のまま最小限の縮小（8.0cqw）
  const seven = cardNameLayout('人形劇の演出家', 'unit');
  assert.equal(seven.lineCount, 1);
  assert.equal(seven.fontCqw, 8.0);
});

test('名称分割: 将来の超長名でも2行に収まる', () => {
  const fictional = [
    '星屑の羅針盤を巡る終わらない人形劇の終幕', // 20文字
    '終末の人形・レクイエム・フィナーレ', // 区切り複数
    'あ'.repeat(24),
    'あ'.repeat(30),
  ];
  for (const name of fictional) {
    for (const kind of ['unit', 'spell']) {
      const layout = cardNameLayout(name, kind);
      assert.equal(layout.lineCount, 2, name);
      assert.equal(layout.lines.join(''), name);
      for (const line of layout.lines)
        assert.ok(cardNameWidth(line) * layout.fontCqw <= USABLE[kind] + 0.001,
          `${name} (${kind}): 「${line}」が幅超過`);
    }
  }
});

test('名称表示: 共通プレート・小型は枠外・詳細は全文折り返し', () => {
  const app = read('src/ui/app.js');
  const css = read('src/ui/style.css');
  // 共通描画で自動分割・段階クラスを付与し、手動の長名判定を残さない
  assert.ok(app.includes('cardNameLayout(c.name || cardId, c.kind)'));
  assert.ok(!app.includes("length > 8 ? ' long'"));
  // 小型カードは枠外表示（隣接テキストで正式名称）
  for (const cls of ['detail-card', 'deck53-slot-cover',
    'deck53-cover-face', 'deck59-panel-cover'])
    assert.ok(app.includes(`'${cls}'`), cls);
  assert.ok(app.includes("opts.nameMode === 'outside'"));
  assert.ok(app.includes('deck53-slot-cover-name'));
  assert.ok(app.includes('代表：${cardName(coverId)}'));
  // プレートは2行分の高さを常時確保し、段階フォントCSSが同期している
  assert.ok(css.includes('.sb-card-name{left:19.5%;width:61%;bottom:2.2%;height:13.8%'));
  CARD_NAME_FONT_STEPS_CQW.forEach((size, i) => {
    assert.ok(css.includes(
      `.sb-card-name.name-f${i}{font-size:${size.toFixed(1)}cqw}`),
      `name-f${i}`);
  });
  // SR/URフレームはイラスト前面・名前/数値背面
  assert.ok(css.includes('.sb-card.rarity-SR .sb-card-frame'));
  assert.ok(css.includes('.sb-card.rarity-UR .sb-card-frame{z-index:4}'));
  // 詳細名称は省略せず折り返す
  assert.ok(css.includes('.card-detail-pop-name,.deck-detail-name'));
  assert.ok(app.includes("el('span', 'card-detail-pop-name', def.name)"));
  assert.ok(app.includes("el('span', 'deck-detail-name', def.name)"));
});
