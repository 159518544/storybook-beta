# Phase 51 月影フォロワー盤面用立ち絵登録 報告書

- 日付: 2026-12-26
- 基準: `workspace/storybook-museb-phase50/`（未公開、原本保持）
- 作業版: `workspace/storybook-museb-phase51/`（独立コピー）
- 公開反映: していない（公開版・検証版は Phase 47 のまま）
- ZIP: 作成していない

## 実装内容

ユーザー提供シート6点（2026-12-26 18:58 JST、追加指示 19:01・19:03 JST
含む）から盤面用立ち絵27点を仮アイコンから差し替えた。全て provisional
（正式採否は確認待ち）。カード性能・ID・セーブ形式は不変。カード絵は
分離管理のまま流用していない。これで月影フォロワー全23種
（N6・R6・SR3・UR3・限定4・生成専用1）の盤面立ち絵が揃い、
二重形態4種は昼夜両形態を持つ。スペルは盤面に出ないため pending 維持。

### 割り当て表

| シート | 割り当て |
|---|---|
| image-e16bcf32.png（1536x1024 透過PNG） | 上左=moon_r01 薔薇園の令嬢・昼、上中=moon_r02 白銀の聖騎士、上右=moon_r03 紅月の狩人、下左=moon_r04 血晶の管理人、下中=moon_r05 仮面の伯爵・昼、下右=moon_r06 追放された混血児 |
| image-2b81c7c9.png（1086x1448 透過PNG） | 上左=moon_n01 夜に怯える街の少女、上中=moon_n02 白銀の見習い騎士、上右=moon_n03 紅月のコウモリ、下左=moon_n04 血に飢えた眷属、下中=moon_n05 王都の使用人・昼、下右=moon_n06 薔薇園の庭師 |
| image-76e4c8e6.jpg（1536x1024 白背景JPG） | シート1と同一割り当ての重複提供のため不採用（原本のみ保持） |
| image-05910666.png（1536x1024 透過PNG） | 上左=moon_gsr03 偽りの聖女・ヴェルリア、上中=moon_gur01 白夜と紅月の守護姫、上右=moon_gur02 血禍の支配者、下左=moon_gur03 終夜の執行者・ノクティス、下中=moon_t01 白銀騎士（生成専用）、下右=空欄（未使用） |
| image-5db5f199.png（1536x1024 透過PNG） | 上左=moon_sr01 仮面舞踏会の女主人・昼、上中=moon_sr02 血狂いの処刑人、上右=moon_sr03 月影を操る魔女、下左=moon_ur01 紅月の吸血姫、下中=moon_ur02 白銀の聖女、下右=moon_ur03 原初の吸血鬼 |
| image-b5ceb29a.png（1199x1312 透過PNG、2列x2段） | 上左=moon_n05 王都の使用人・夜、上右=moon_r01 薔薇園の令嬢・夜、下左=moon_r05 仮面の伯爵・夜、下右=moon_sr01 仮面舞踏会の女主人・夜 |

### 判断（重複シートの採否）

シート3（image-76e4c8e6.jpg）はシート1（image-e16bcf32.png）と同一
割り当て・同解像度（1536x1024）の重複提供。シート1は透過済み無劣化
PNG、シート3は白背景の非可逆圧縮JPGのため、画質・透過処理の両面で
優れるシート1を採用し、シート3は原本保持のみで抽出に使っていない。
白背景合成で比較した平均絶対差は2.29で、同一絵柄の圧縮差と確認した。

### 加工・登録

- 透過PNGシートの縁整形（beta022/Phase 20方式）。シート1は背景の
  白いグローで個体同士が連結していたため alpha 下限を128とし、
  他シートは12とした。個体抽出は連結成分の重心が属するセル
  （3列x2段、夜形態シートのみ2列x2段）への割り当てで、分離した
  小物も元の個体へ含めた。絵柄・色改変なし。コンタクトシートで
  欠け・隣個体混入・フリンジがないことを目視確認した。
- 登録先: `assets/units/moon_*.png` 27点。`CARD_ART`（盤面表示）と
  `MOONSHADOW_CARD_ART_SLOTS` の standee/dayStandee/nightStandee へ接続。
- 二重形態4種（N05/R01/R05/SR01）は昼夜両形態を
  `moon_*_day.png` / `moon_*_night.png` として個別登録。新規
  `standeeArt(cardId, phase)` を追加し、盤面ユニットと撃破ゴーストは
  戦闘中の昼夜（`battle.moon.phase`）に対応した立ち絵を表示する。
  phase 指定なし・月影システム無効時は昼形態が既定。
- UR01紅月の吸血姫は二重形態だが立ち絵は1点のみ提供のため昼夜共通
  （カード絵と同じ扱い。夜形態専用が提供されればスロットへ登録可能）。
- バージョン表示を Phase 51 に更新（`BUILD_PHASE_LABEL`）。

### 原本・マニフェスト

- 原本シート6点は無加工で保持:
  `assets/cards/reference/phase51_sheet*_standees_source_20261226.*`
  （不採用のシート3含む）
- `assets/asset_manifest.json` の `phase51_moonshadow_standees_20261226`
  に割り当て・セル・採用可否・alpha下限・クロップ座標・SHA-256 を記録。
- 加工スクリプト: `scripts/process-phase51-moonshadow-standees.py`

## 検証

- 自動テスト **1000/1000合格**（基準994＋新規6件
  `tests/phase51-moonshadow-standees.test.mjs`。Phase 49/50テストの
  立ち絵pending前提と Phase 表示アサーションを Phase 51 状態へ更新）
- 実ブラウザ **41/41合格**（`scripts/browser-check-phase51.mjs`:
  新規27点の読込、夜=N01〜N05盤面（N05夜形態）・SR/UR盤面
  （SR01夜形態）、昼=R01〜R05盤面（昼形態）・限定盤面・T01盤面、
  R01/R05夜形態、スマホ横844x390はみ出しなし、
  通常版に検証ロジックなし、ページエラーなし）
- 配布ビルド再生成済み: `dist/github-pages/` 510ファイル
  （95,754,689バイト）、index/dev 両方 Phase 51 表示、
  新規素材27点は WebP 化して同梱。サブパス配信検証200。
  旧GA4 ZIPは作業版内一時出力先 `.tmp-dist-out` へ生成して削除し、
  `workspace/your_files/` の既存GA4 ZIP3点はハッシュ不変を確認。
  - dist index SHA-256: `5cb4d38cc512a6e667697025538f5e720998e8c9a5b1ad64ad4c01b55ead4143`
  - dist dev SHA-256: `14a035dd7602538943dd576248cbf27159f4501ac0e67f02f3faabdf9f4bc5d6`
  - index SHA-256: `aa19281654ae9af5bc97bbe3efbd45257d22981a53fc1a6e25cb902df0c4cedf`
  - dev SHA-256: `6e6fa117a93c24d67c062880153cf1eefc64cf037cd115b26bdcb3115a5b578b`

## スクリーンショット

- `screenshots/phase51-moon-night.png`（夜・N01〜N05盤面、N05夜形態）
- `screenshots/phase51-moon-day.png`（昼・R01〜R05盤面、昼形態）
- `screenshots/phase51-moon-srur-night.png`（夜・SR/UR盤面、SR01夜形態）
- `screenshots/phase51-moon-limited-day.png`（昼・UR03/限定盤面）
- `screenshots/phase51-moon-mobile.png`（スマホ横844x390）

## 変更ファイル一覧

- `src/data/assets.js`（立ち絵27点登録、standeeArt追加）
- `src/ui/app.js`（Phase 51表示、盤面・ゴーストの昼夜立ち絵切替）
- `assets/units/moon_*.png`（新規27点）
- `assets/cards/reference/phase51_sheet*_standees_source_20261226.*`
  （原本6点）
- `assets/asset_manifest.json`（phase51セクション追加）
- `scripts/process-phase51-moonshadow-standees.py`（新規）
- `scripts/browser-check-phase51.mjs`（新規）
- `tests/phase51-moonshadow-standees.test.mjs`（新規6件）
- `tests/phase49-moonshadow-art.test.mjs`・
  `tests/phase50-moonshadow-art.test.mjs`（Phase 51状態へ更新）
- Phase表示アサーションのある既存テスト（ラベル更新のみ）
- `index.html` / `dev.html` / `dist/github-pages/` /
  `results/beta01-dist.json`（再生成）
- `screenshots/phase51-*.png`（5点）
- `docs/PHASE51_REPORT.md`（本書）

## 判断待ち

- 素材27点の正式採否（現状 provisional）
- UR01夜形態専用立ち絵の要否（現状は昼夜共通1点）
- 敵・背景素材、月影の国自体の公開承認
- Phase 48/49/50/51 の公開反映承認（月影の国自体が未公開）
