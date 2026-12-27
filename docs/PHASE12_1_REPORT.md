# Phase 12.1 報告書：無属性限定UR6種イラスト統合

- 基準：Phase 12（`workspace/storybook-museb-phase12/`、原本保持・無変更）
- 作業版：`workspace/storybook-museb-phase12.1/`（独立コピー）
- 公開反映：**未実施**（承認後）
- 変更範囲：素材統合のみ。カード性能・排出率・効果・セーブ形式・AIは変更なし

## 1. 統合内容

Phase 12で枠のみ（仮アイコンフォールバック・pending）だった無属性限定UR6種に、
2026-12-24提供の完成イラストを統合した。加工はカード絵窓546×600への
中心クロップ＋リサイズのみで、絵柄・色の改変、背景合成、透過化は行っていない。
原本は `assets/cards/reference/phase121_*_source_20261224.*` に無加工保持し、
割り当て・クロップ範囲・SHA-256を `assets/asset_manifest.json` の
`phase12_neutral_limited_card_art_20261224` へ登録した（provisional）。
加工スクリプトは `scripts/process-phase121-card-art.py`。

| カードID | カード名 | 提供画像 | 原本サイズ | クロップ範囲 | カード絵SHA-256（先頭12桁） |
|---|---|---|---|---|---|
| neu_l07 | 時を告げる車掌 | image-e9b8ecf4.jpg | 1024×1536 | [0,205,1024,1330] | fad95fa7bc3e |
| neu_l08 | 白紙への回帰 | image-19e0f9d9.png | 1024×1536 | [0,205,1024,1330] | 6ebc6b00307e |
| neu_l09 | 星海の守護者 | image-e7b060c9.jpg | 1024×1536 | [0,205,1024,1330] | cf212ccf7f77 |
| neu_l10 | 鏡界反転 | image-c93f5c04.png | 1024×1536 | [0,205,1024,1330] | 81919ca1b174 |
| neu_l11 | 星骸の観測者 | image-d3a585da.jpg | 280×420 | [0,56,280,363] | b2c2c9a8457f |
| neu_l12 | 永劫の幼星 | image-82a9394b.jpg | 831×1246 | [0,166,831,1079] | 1a7f59ba91be |

- 星骸の観測者は原本が280×420と小さいため、546×600への拡大リサイズになっている。
  他5種と比べると解像度が低い。高解像度版があれば同名差し替えで反映できる。
- 立ち絵は未提供のため、ユニット4種（車掌・守護者・観測者・幼星）は
  既存方式どおり盤面表示にカード絵を流用する（`standeeFallback: 'card-art'`、
  provisional）。正式立ち絵が届いたら `assets/units/` へ登録して差し替え可能。
  スペル2種（白紙への回帰・鏡界反転）は盤面に出ないため従来どおり。
- これで無属性限定12種全て、収集69種全てにカード絵が揃った。

## 2. 変更ファイル

- `src/data/assets.js`：UR6種を `CARD_UI_ASSETS.art` へ登録、ユニット4種を
  `CARD_ART` へカード絵流用で登録（コメント更新含む）
- `assets/cards/art/neu_l07.png`〜`neu_l12.png`（新規6点、546×600）
- `assets/cards/reference/phase121_neu_l07〜l12_source_20261224.*`（原本6点）
- `assets/asset_manifest.json`：UR6種を pending → provisional へ更新
- `scripts/process-phase121-card-art.py`（新規）、
  `scripts/browser-check-phase121.mjs`（新規）
- `tests/phase121-ur-art.test.mjs`（新規2件）
- 既存テスト3件の期待値を新状態へ更新
  （`tests/phase12.test.mjs`、`tests/beta023-card-art.test.mjs`、
  `tests/phase022-card-ui.test.mjs`。カード絵登録数63→69）
- `index.html`（ビルド再生成）、`docs/PHASE12_1_REPORT.md`（本書）
- 削除ファイル：なし

## 3. 検証結果

- 自動テスト **732/732合格**（Phase 12の730件＋新規2件）
- 実ブラウザ新規 **9/9合格**（`scripts/browser-check-phase121.mjs`）：
  召喚画面の排出カード一覧でUR6種の画像読込、星海の守護者の詳細表示、
  図鑑（無属性絵本）でUR6種表示、戦闘手札UR6種・盤面カード絵流用、
  スマホ横844×390で召喚・戦闘とも横スクロールなし、コンソールエラーなし
- 回帰 Phase 12 実ブラウザ **28/28合格**
- スクリーンショット：`screenshots/phase121-*.png`（7点）
- 配布ビルド再生成済み：`dist/github-pages/` 293ファイル、
  UR6種はWebP化されて同梱（`assets/cards/art/neu_l07〜l12.webp`）。
  公開dist全体に開発マーカー（`dev11` / `__sbDev` / `storybook-dev11`）が
  含まれないことをgrepで確認済み
- ハッシュ：開発版 `index.html` SHA-256
  `614f56157bdd20bba0ef809da48c23cb02ef8bf79f4e494c5b26e40fae586a2b`、
  配布版 `dist/github-pages/index.html` SHA-256
  `048028a0fe1c3909577cf2bb3af49725b94ec691cdb85f61ee5991b825c30f34`

## 4. 差分ZIP

- 開発用：`storybook-phase12.1-source-patch.zip`
  （適用対象 Phase 12、上書き可能階層、削除なし）
- 公開用：`storybook-phase12.1-github-pages-patch.zip`
  （`index.html`＋UR6種WebP、適用対象はPhase 12の公開dist、削除なし）
- 両ZIPとも基準Phase 12コピーへ適用し、indexハッシュ一致と
  ビルド整合・関連テスト再合格を検証済み（§5）

## 5. 差分適用検証

開発用ZIPを基準Phase 12コピーへ適用し、`index.html` SHA-256
`614f5615…` の一致、ビルド整合（`build.mjs --check`）、関連テスト42/42再合格を確認した。
公開用ZIPをPhase 12の公開distコピーへ適用し、`index.html` SHA-256
`048028a0…` の一致と、適用後dist全体がPhase 12.1配布ビルドと完全一致することを確認した。

## 6. 判断待ち・既知の制限

- UR6種カード絵の正式採否（現在provisional）
- 星骸の観測者の高解像度版提供の要否（原本280×420）
- 立ち絵6種（ユニット4種分）の提供時期。現在はカード絵流用
- Phase 12からの継続判断待ち（Lv5/10成長案、バナー名、強さの妥当性、
  図鑑分母・完全収集条件）は本フェーズでは変更なし
