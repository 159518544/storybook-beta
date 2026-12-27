# Phase 49 月影の国カード絵・ロゼリア立ち絵差し替え 報告書

- 日付: 2026-12-26
- 基準: `workspace/storybook-museb-phase48/`（未公開、原本保持）
- 作業版: `workspace/storybook-museb-phase49/`（独立コピー）
- 公開反映: していない（公開版・検証版は Phase 47 のまま）
- ZIP: 作成していない

## 実装内容

ユーザー提供シート5点（2026-12-26 17:53 JST）から以下を差し替えた。
全て provisional（正式採否は確認待ち）。カード性能・ID・セーブ形式は不変。

### カード絵 23点（N01〜N10・R01〜R10）

| シート | 割り当て |
|---|---|
| image-58e99399.png | 上左=N07血の魔弾、上中=N08月明かりの祝福、上右=N09夜の訪れ、下左=N10朝焼けの祈り、下中=N05王都の使用人（夜）、下右=空白（未使用） |
| image-416a7278.jpg | 上左=N01夜に怯える街の少女、上中=N02白銀の見習い騎士、上右=N03紅月のコウモリ、下左=N04血に飢えた眷属、下中=N05王都の使用人（昼）、下右=N06薔薇園の庭師 |
| image-fce5b5ee.jpg | 上左=R01薔薇園の令嬢（昼）、上中=R02白銀の聖騎士、上右=R03紅月の狩人、下左=R04血晶の管理人、下中=R05仮面の伯爵（昼）、下右=R06追放された混血児 |
| image-b8d1fa33.jpg | 上左=R07血の供物、上中=R08吸血の烙印、上右=R09不死の契約、下左=R10白銀の制裁、下中=R01薔薇園の令嬢（夜）、下右=R05仮面の伯爵（夜） |

- 象限分割し、境界4px内側基準でカード絵窓 546x600 へ中心クロップ＋
  リサイズのみ。絵柄・色改変、背景合成、透過化なし。
- 二重形態3種（N05王都の使用人・R01薔薇園の令嬢・R05仮面の伯爵）は
  昼夜両形態を `moon_*_day.png` / `moon_*_night.png` として個別登録。
  戦闘中は現在の昼夜に対応したカード絵を手札・詳細等に表示し、
  戦闘外の既定表示は昼形態。`cardUiArt(cardId, phase)` と
  `MOONSHADOW_CARD_ART_SLOTS`（dayCardArt/nightCardArt）で分離管理。
- SR/UR/限定6種/生成専用白銀騎士は素材未添付のため pending
  （仮アイコン）のまま。

### ロゼリア立ち絵 2点

- image-b9fb110c.png 左=通常時（黒髪→深紅毛先グラデーション・白ドレス）
  → `assets/characters/roselia_day_v1.png`（598x1021）
- 右=覚醒時（黒髪→銀白色毛先グラデーション・黒赤ドレス）
  → `assets/characters/roselia_night_v1.png`（926x1024）
- 2体はx範囲が重なるため単純2分割では切れる。連結成分の重心割当＋
  alphaトリミングのみで分離（透過済み素材のため白背景除去なし）。
- 登録: `char.roselia-day` / `char.roselia-night` /
  `enemy.roselia-final-boss`（normal=通常、awakened=覚醒）。
  `CHARACTER_ASSET_IDS`（roselia / roselia-final-boss）と
  `OUTFIT_ASSET_IDS`（roselia-default）へ接続。
- 表示: リーダー使用時は昼=通常・夜=覚醒形態、最終ボス紹介・戦闘でも
  覚醒時は覚醒形態を表示。ボス紹介文のロゼリア用分岐を追加し、
  おもちゃの国専用の人形合成文がロゼリア戦に出ないよう修正。

### 判断（盤面用立ち絵スロット）

カード絵を盤面用立ち絵へ流用しない既存方針（asset-management Skill:
用途転用は明示許可を得てから）に従い、月影フォロワーの盤面表示は
仮アイコンのまま分離管理した。`MOONSHADOW_CARD_ART_SLOTS` の
standee/dayStandee/nightStandee は pending 維持。立ち絵シートが
提供されれば同スロットへ登録するだけで切り替えられる。
カード絵を盤面にも流用してよい場合は指示をいただきたい。

### 原本・マニフェスト

- 原本シート5点は無加工で保持:
  `assets/cards/reference/phase49_sheet_*_source_20261226.*`（4点）、
  `assets/characters/source/phase49_roselia_source_20261226.png`（1点）
- `assets/asset_manifest.json` の `phase49_moonshadow_art_20261226` に
  割り当て・セル・クロップ座標・SHA-256 を記録。
- 加工スクリプト: `scripts/process-phase49-moonshadow-art.py`

## 検証

- 自動テスト **989/989合格**（基準984＋新規5件
  `tests/phase49-moonshadow-art.test.mjs`。既存テストの Phase 表示
  アサーションとカード絵登録リストを Phase 49 へ更新）
- 実ブラウザ **20/20合格**（`scripts/browser-check-phase49.mjs`:
  夜=夜形態カード絵＋ロゼリア覚醒立ち絵、昼=昼形態カード絵＋通常立ち絵、
  最終ボス立ち絵、スマホ横844x390はみ出しなし、通常版に検証ロジックなし、
  ページエラーなし）
- 配布ビルド再生成済み: `dist/github-pages/` 465ファイル、
  index/dev 両方 Phase 49 表示、新規素材25点は WebP 化して同梱。
  旧GA4 ZIPは作業版内一時出力先 `.tmp-dist-out` へ生成して削除し、
  `workspace/your_files/` へは再生成していない。
  - index SHA-256: `f9b297875f544c523903621b95642f75dc9de7395b13dad8156cfa97271541d1`
  - dev SHA-256: `e8e9401204a149dd52816bd6e7cd988106adac709e951e9086c3af9a808fee04`

## スクリーンショット

- `screenshots/phase49-moon-night.png`（夜・覚醒ロゼリア・夜形態カード絵）
- `screenshots/phase49-moon-day.png`（昼・通常ロゼリア・昼形態カード絵）
- `screenshots/phase49-roselia-final-boss.png`（最終ボス紹介・手札カード絵）
- `screenshots/phase49-moon-mobile.png`（スマホ横844x390）

## 判断待ち

- 素材25点の正式採否（現状 provisional）
- カード絵の盤面立ち絵への流用可否（現状は流用せず仮アイコン）
- SR/UR/限定/生成専用のカード絵、月影フォロワー立ち絵、敵・背景素材
- Phase 48/49 の公開反映承認（月影の国自体が未公開）
