# Phase 50 月影の国SR/UR/限定カード絵差し替え 報告書

- 日付: 2026-12-26
- 基準: `workspace/storybook-museb-phase49/`（未公開、原本保持）
- 作業版: `workspace/storybook-museb-phase50/`（独立コピー）
- 公開反映: していない（公開版・検証版は Phase 47 のまま）
- ZIP: 作成していない

## 実装内容

ユーザー提供シート4点（2026-12-26 18:44 JST）からカード絵18点を
仮アイコンから差し替えた。全て provisional（正式採否は確認待ち）。
カード性能・ID・セーブ形式は不変。これで月影36種＋生成専用1種の
カード絵41点（Phase 49の23点＋今回18点）が揃った。不足・未登録なし。

### 割り当て表

| シート | 割り当て |
|---|---|
| image-06b71746.png | 上左=moon_sr01 仮面舞踏会の女主人（昼）、上中=moon_sr01（夜）、上右=moon_sr02 血狂いの処刑人、下左=moon_sr03 月影を操る魔女、下中=moon_sr04 紅月の契約、下右=moon_sr05 血晶の奔流 |
| image-90fe35f9.png | 上左=moon_ur01 紅月の吸血姫、上中=moon_ur02 白銀の聖女、上右=moon_ur03 原初の吸血鬼、下左=moon_ur04 永遠の紅月、下中=moon_ur05 原初の血契約、下右=moon_t01 白銀騎士（生成専用） |
| image-60a922c5.jpg | 下左=moon_gur01 白夜と紅月の守護姫のみ採用。他5象限は未使用（登録しない） |
| image-4fe2d871.jpg | 上左=moon_gsr01 永夜のカウントダウン、上中=moon_gsr02 白銀騎士団の総進撃、上右=moon_gsr03 偽りの聖女・ヴェルリア、下左=使用しない（登録しない）、下中=moon_gur02 血禍の支配者、下右=moon_gur03 終夜の執行者・ノクティス |

- シート3・4は同モチーフの別バリエーション。指示どおりシート3は
  下左（GUR01）のみ、シート4は下左不使用で他5点を採用した。
- 象限分割し、境界4px内側基準でカード絵窓 546x600 へ中心クロップ＋
  リサイズのみ（Phase 49方式）。絵柄・色改変、背景合成、透過化なし。
  隣象限の混入がないことをコンタクトシートで目視確認した。
- SR01仮面舞踏会の女主人は二重形態のため昼夜両形態を
  `moon_sr01_day.png` / `moon_sr01_night.png` として個別登録。
  戦闘中は現在の昼夜に対応したカード絵を表示し、戦闘外の既定は昼形態
  （Phase 49の `cardUiArt(cardId, phase)` / `MOONSHADOW_CARD_ART_SLOTS`
  へ追加登録のみで対応）。
- UR01紅月の吸血姫も二重形態だがカード絵は1点のみ提供のため、
  昼夜共通の単一絵として登録した（夜形態専用絵が提供されれば
  `MOONSHADOW_DUAL_ART_FILES` へ移すだけで切り替え可能）。
- バージョン表示を Phase 50 に更新（`BUILD_PHASE_LABEL`）。

### 判断（盤面用立ち絵スロット）

Phase 49の方針を維持し、カード絵を盤面用立ち絵へ流用していない。
月影フォロワーの盤面表示は仮アイコンのまま分離管理し、
`MOONSHADOW_CARD_ART_SLOTS` の standee/dayStandee/nightStandee は
pending 維持。立ち絵シートが提供されれば同スロットへ登録するだけで
切り替えられる。カード絵を盤面にも流用してよい場合は指示を
いただきたい。

### 原本・マニフェスト

- 原本シート4点は無加工で保持:
  `assets/cards/reference/phase50_sheet_*_source_20261226.*`
- `assets/asset_manifest.json` の `phase50_moonshadow_art_20261226` に
  割り当て・セル・未使用象限・クロップ座標・SHA-256 を記録。
- 加工スクリプト: `scripts/process-phase50-moonshadow-art.py`

## 検証

- 自動テスト **994/994合格**（基準989＋新規5件
  `tests/phase50-moonshadow-art.test.mjs`。既存テストの Phase 表示
  アサーション、Phase 49テストのpending前提、カード絵登録リスト
  `tests/phase022-card-ui.test.mjs` を Phase 50 状態へ更新）
- 実ブラウザ **25/25合格**（`scripts/browser-check-phase50.mjs`:
  新規18点の読込546x600、手札8枚SR/UR/限定カード絵表示、
  夜=SR01夜形態・昼=SR01昼形態への切替、UR01昼夜共通、
  生成専用T01盤面配置、スマホ横844x390はみ出しなし、
  通常版に検証ロジックなし、ページエラーなし）
  - 生成専用 moon_t01 は手札に入れられない仕様のため、手札表示は
    対象外とし、読込確認＋盤面配置（仮アイコン）で確認した。
- 配布ビルド再生成済み: `dist/github-pages/` 483ファイル
  （93,590,487バイト）、index/dev 両方 Phase 50 表示、
  新規素材18点は WebP 化して同梱（月影カード絵WebP計41点、
  参照は既存の拡張子フォールバック方式）。サブパス配信検証200。
  旧GA4 ZIPは作業版内一時出力先 `.tmp-dist-out` へ生成して削除し、
  `workspace/your_files/` へは再生成していない。
  （当初 `--out-dir=/tmp/...` で実行したが /tmp が512MBでZIP出力中に
  満杯になったため、Phase 49方式の作業版内一時出力先へ切り替えた。
  /tmp 側の生成物は削除済み）
  - dist index SHA-256: `f3e3130fae1d7ebb44c3384375791855e3fd18e2442a679f7312e9efa4b89d99`
  - dist dev SHA-256: `aef6841baf1898420542b61b14b029bd25ac623b1f170d75a48b767a3c344829`
  - index SHA-256: `6c7707529b8a55f116ac48c3530838301b8f86cde6942b9e1c3b775b0212182e`
  - dev SHA-256: `f2d30eff218d6459607b9676c96a772c2223313a19fa1e41ca247bf07c8e8c1b`

## スクリーンショット

- `screenshots/phase50-moon-night.png`（夜・SR01夜形態・手札8枚新カード絵）
- `screenshots/phase50-moon-day.png`（昼・SR01昼形態）
- `screenshots/phase50-moon-mobile.png`（スマホ横844x390）

## 変更ファイル一覧

- `src/data/assets.js`（SR/UR/限定/T01カード絵登録、SR01昼夜スロット）
- `src/ui/app.js`（Phase 50表示のみ）
- `assets/cards/art/moon_sr01_day.png` ほか新規18点
- `assets/cards/reference/phase50_sheet_*_source_20261226.*`（原本4点）
- `assets/asset_manifest.json`（phase50セクション追加）
- `scripts/process-phase50-moonshadow-art.py`（新規）
- `scripts/browser-check-phase50.mjs`（新規）
- `tests/phase50-moonshadow-art.test.mjs`（新規5件）
- `tests/phase49-moonshadow-art.test.mjs`・
  `tests/phase022-card-ui.test.mjs`（Phase 50状態へ更新）
- Phase表示アサーションのある既存テスト24ファイル（ラベル更新のみ）
- `index.html` / `dev.html` / `dist/github-pages/` /
  `results/beta01-dist.json`（再生成）
- `screenshots/phase50-*.png`（3点）
- `docs/PHASE50_REPORT.md`（本書）

## 判断待ち

- 素材18点の正式採否（現状 provisional）
- カード絵の盤面立ち絵への流用可否（現状は流用せず仮アイコン）
- UR01夜形態専用カード絵の要否（現状は昼夜共通1点）
- 月影フォロワー立ち絵、敵・背景素材
- Phase 48/49/50 の公開反映承認（月影の国自体が未公開）
