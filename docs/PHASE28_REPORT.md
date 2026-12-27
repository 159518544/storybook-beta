# Phase 28 魔法の国素材差し替え 報告書

基準: `workspace/storybook-museb-phase27/`（原本無変更）／作業版: `workspace/storybook-museb-phase28/`
公開反映: していない（一般公開版はPhase 27のまま。完了後ユーザー承認待ち）。ZIPなし。

## ユーザー仕様（素材一覧・割り当て表）

- ① 禁書保管庫・戦闘背景 1点
- ② 天穹の魔導宮・戦闘背景 1点
- ③ マップ施設アイコン・背景透過 7点
  （上段: 学院街／禁忌の研究塔／魔法研究室／魔導宝箱、
   下段: 魔力の泉／禁書保管庫／天穹の魔導宮）
- ④ 魔導書座・背景透過 1点
- ⑥ 限定ガチャバナー「禁書に刻まれた叡智」1点（**画像は未添付**）

## 実装内容

### 戦闘背景2点
- 天穹の魔導宮（`image-2abe54e8.png`、1672×941）を第4・5階層背景へ差し替え、
  Phase 21以来の pending を解消。`bg.magic-celestial-palace` は
  provisional、`magic-sky-palace` テーマも禁書保管庫仮流用から専用背景へ切替。
- 禁書保管庫（`image-2cce6458.jpg`、1672×941）を第2・3階層背景へ差し替え。
  旧素材（290×163）の拡大表示が解消された。旧ファイル
  `magic_forbidden_archive_battle_v1.webp` と原本は保持し、新版は
  `magic_forbidden_archive_battle_v2.webp` として登録。
- 加工はWebP化のみ（quality 88、リサイズなし）。原本は
  `assets/cards/reference/phase28_*_bg_source_20261225.*` に無加工保持。

### マップ施設アイコン7点・施設名
- 背景透過シート（`image-f6e2a810.png`）を連結成分で7個体に分離し、
  割り当て表どおりマス種類へ接続。施設名も割り当て表の名称に統一した
  （従来の仮名称「浮遊学院都市／禁術区画／魔法市場（仮）／秘宝庫／
  星見の休憩所」から変更）。

  | マス種類 | 施設名 | 素材ID |
  |---|---|---|
  | 通常戦 | 学院街 | `map.facility.magic-town` |
  | 強敵 | 禁忌の研究塔 | `map.facility.magic-tower` |
  | イベント | 魔法研究室 | `map.facility.magic-lab` |
  | 宝箱 | 魔導宝箱 | `map.facility.magic-chest` |
  | 休憩 | 魔力の泉 | `map.facility.magic-spring` |
  | 中ボス | 禁書保管庫 | `map.facility.magic-archive` |
  | 最終ボス | 天穹の魔導宮 | `map.facility.magic-palace` |

- 加工は透過縁整形・トリミング・512pxリサイズのみ。濃紺背景で
  白ハローがないことを目視確認。おもちゃの国施設は不変。

### 魔導書座（星座）
- `image-f847f523.png` を魔法の国マップの星座シルエットへ差し替え。
  星座名は「魔法の国（星座名未確定）」から「**魔導書座**」へ変更し、
  マップ題名は「魔法の国 ― 魔導書座マップ」になる。
- 横長素材のため表示高さを国別に個別指定（`silhouetteHeight: 760`、
  表示専用。おもちゃの国テディベア座は従来どおり）。
- 加工は透過縁整形・トリミング・幅1400pxリサイズのみ。

### 限定ガチャバナー名
- 魔法の国限定召喚のバナー名を「魔法の国限定召喚（仮）」から
  「**禁書に刻まれた叡智**」へ変更。
- **バナー画像は未添付のため、画像表示は現行維持**
  （限定カード絵4枚のバナー表示のまま）。マニフェストに pending として記録。
  排出率（N70/R26/SR3/UR1、仮値）・排出プールは変更なし。

### その他
- DEVパネルの戦闘背景選択に「第4・5階層 天穹の魔導宮」を追加。
- 版表示を Phase 28 へ更新。性能・効果・報酬・セーブ形式・AIは変更なし。
- 全素材 provisional。割り当て・切り出し範囲・SHA-256を
  マニフェスト `phase28_magic_assets_20261225` に記録。
  加工スクリプト: `scripts/process-phase28-magic-assets.py`

## 検証結果

- 自動テスト **817/817合格**（Phase 28専用6件: 階層別背景・施設7点と
  施設名・魔導書座・バナー名・マニフェストSHA・表示ラベル。
  既存期待値更新: phase032星座素材18→26点、phase21背景pending解消、
  phase16/25/26/27表示ラベル）
- 実ブラウザ **16/16合格**（Phase 28表示、通常版に検証ロジックなし、
  バナー名表示、魔法の国出発・マップ題名「魔導書座」、シルエット・
  施設アイコン読み込みと施設名、全体マップ、背景2点1672×941読み込み、
  DEV戦闘で第2・3／第4・5階層背景表示、スマホ横844×390横はみ出しなし、
  ページエラーなし）
- 回帰: Phase 27実ブラウザ **20/20合格**（表示ラベルをPhase 28へ更新）
- 配布ビルド再生成済み（`node scripts/build.mjs` で index/dev 同時生成、
  `build-dist` は旧ZIP上書き回避のため出力先を一時ディレクトリへ指定。
  dist 394ファイル、新規素材9点WebP同梱、通常版に検証ロジックなし、
  サブパス配信で index/dev/素材200）。
  dist index SHA-256 `cdcf1160d964a0ae78160d13d136f90f3783ddf35d3185220c0dd20d981a9a87`、
  dev `abfb48fdffded417167e19172ba7309fa05ced8777d3a9fca6ba3340bf817212`

## 変更ファイル

- データ: `src/data/assets.js`、`src/data/constellation.js`、
  `src/data/magic-route.js`、`src/data/gacha-masters.js`
- UI/DEV: `src/ui/app.js`（版表示・シルエット高さ）、`src/dev/dev-panel.js`
- 素材: 背景2点、施設アイコン7点、魔導書座1点、原本4点、
  `assets/asset_manifest.json`
- テスト/検証: `tests/phase28-magic-assets.test.mjs`（新規）、
  既存テスト期待値更新（phase032 / phase21 / phase16 / phase25 /
  phase26 / phase27）、`scripts/browser-check-phase28.mjs`（新規）、
  `scripts/browser-check-phase27.mjs`（ラベル）、
  `scripts/process-phase28-magic-assets.py`（新規）
- 生成物: `index.html`、`dev.html`、`dist/github-pages/`、
  `results/beta01-dist.json`、スクリーンショット

## 判断待ち・未確定

- 素材10点（背景2・施設7・魔導書座）の正式採否（現在provisional）
- 限定ガチャバナー画像「禁書に刻まれた叡智」の提供（現在は名前のみ変更）
- 施設名変更（学院街等）の正式決定、限定ガチャ排出率の正式値
- 公開反映の承認

## 成果物

- 本報告書 `docs/PHASE28_REPORT.md`
- スクリーンショット `screenshots/phase28-map.png`、
  `phase28-map-overview.png`、`phase28-map-mobile.png`、
  `phase28-gacha-banner.png`、`phase28-battle-archive.png`、
  `phase28-battle-palace.png`
- スクリプト `scripts/browser-check-phase28.mjs`、
  `scripts/process-phase28-magic-assets.py`
