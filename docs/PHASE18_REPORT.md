# Phase 18 魔法の国カード画像差し替え 報告書

- 日付: 2026-12-24
- 基準: `workspace/storybook-museb-phase17/`（原本保持・無変更）
- 作業版: `workspace/storybook-museb-phase18/`（独立コピー）
- 公開反映: していない（承認待ち）。ZIPは作成していない。

## 1. 差し替え内容（20種）

ユーザー提供シート4点を象限分割し、魔法の国カード20種のカード絵を
仮アイコン（pending）から provisional へ差し替えた。
カード名はマスターと全20種一致し、表記差異はなかった（改名なし）。

| シート | 割り当て |
|---|---|
| `image-915c4433.png`（3列2行） | 左上 mgc_n05 初級火炎魔法／中央上 mgc_n06 魔導書の解読／右上 mgc_n07 魔力の矢／左下 mgc_n08 魔力の供給／中央下 mgc_n09 魔法の障壁／右下空白（未登録） |
| `image-dc9eac7c.png`（2列2行） | 左上 mgc_n01 魔導書の使い魔／右上 mgc_n02 学院の優等生／左下 mgc_n03 魔力喰らいの精霊／右下 mgc_n04 見習い魔法使い |
| `image-195cb0d7.jpg`（3列2行・Rフォロワー5種） | 左上 mgc_r01 魔導学院の研究者（緑髪・小型ドラゴン研究）／中央上 mgc_r02 連鎖の魔術師／右上 mgc_r03 魔法陣の守護者／左下 mgc_r04 魔力を宿す魔剣士／中央下 mgc_r05 禁書の管理人／右下空白（未登録） |
| `image-11925ad5.jpg`（3列2行・Rスペル/詠唱6種） | 左上 mgc_r06 詠唱促進／中央上 mgc_r07 魔法妨害／右上 mgc_r08 魔力収束／左下 mgc_r09 魔法陣の強化／中央下 mgc_r10 星降る魔法／右下 mgc_r11 混沌の召喚術 |

- 加工は象限境界から4px内側を基準にカード絵窓546×600へ中心クロップ＋
  リサイズのみ。絵柄・色の改変、背景合成、透過化は行っていない。
  加工スクリプト: `scripts/process-phase18-card-art.py`
- 原本シート4点は `assets/cards/reference/phase18_sheet_*_source_20261224.*`
  に無加工保持。割り当て・象限・クロップ範囲・SHA-256は
  `assets/asset_manifest.json` の `phase18_magic_card_art_20261224` に記録。
  Phase 17セクションにも差し替え済み注記を追加。
- 登録先は `src/data/assets.js` の `CARD_UI_ASSETS.art`（20種追加）。
  これにより手札・編成一覧・詳細・報酬等の共通カード描画に反映される。
- 収集107種のうちカード絵ありは69→89種。残り魔法22種
  （収集18種＝N3・SR10・UR5、生成専用4種）は仮アイコン pending 維持。
- フォロワー9種（mgc_n01〜n04、mgc_r01〜r05）の盤面立ち絵は未提供のため、
  盤面表示は現行の仮アイコン維持（カード絵を立ち絵へ流用していない。
  `CARD_ART` 側は pending のまま分離管理）。
- 性能・効果・セーブ形式・AIは変更していない。
- 版表示を Phase 17 → Phase 18 へ更新（`BUILD_PHASE_LABEL`）。

## 2. 検証結果

- 自動テスト全件 **772/772合格**（Phase 17の770件＋Phase 18新規2件）。
  新規 `tests/phase18-magic-art.test.mjs` で20種の名称・種別・レア度一致、
  実ファイル546×600、マニフェストSHA-256一致、立ち絵pending維持、
  残り22種pending維持を固定。既存3テストの期待値を89種へ更新
  （`beta023-card-art`、`phase022-card-ui`、`phase16` の版ラベル）。
- 実ブラウザ **11/11合格**（`scripts/browser-check-phase18.mjs`）:
  通常版タイトル・Phase 18表示・検証ロジックなし、編成編集一覧で
  魔法20種すべてのカード絵読み込み、詳細（魔導学院の研究者）の名称・画像、
  DEV検証戦闘の手札（初級火炎魔法）のカード絵、スマホ横844×390
  （編成・戦闘とも横スクロールなし）、ページエラーなし。
  - 図鑑（書庫）の「魔法の国の絵本」は正式ルート未確定のため未解放表示が
    現行仕様であり、図鑑内では魔法カードを表示できないことを確認した。
    一覧表示の検証は編成画面で行った。図鑑解放は対象外として変更していない。
- 回帰: Phase 17実ブラウザ22/22、Phase 14実ブラウザ21/21合格。
- 配布ビルド再生成済み: `node scripts/build.mjs` で index.html／dev.html
  両方生成、`scripts/build-dist.mjs` で `dist/github-pages/` 326ファイル
  （Phase 17比+20、魔法20種WebP同梱、サブパス配信で index/dev/素材200、
  通常版に検証マーカーなし）。
  - dist index.html SHA-256 `df2705d973b1f248247aab55a2d03f80e531378cdd3ed874b3752d48719b863b`
  - dist dev.html SHA-256 `3b744693fdf11988eea8f081e61fd3b086cf399b6ac95d6020569914c416c1ae`
  - build-distのZIP出力先は作業版内の隔離ディレクトリを指定し、
    提出用ZIPは作成していない（生成物は削除済み）。

## 3. 変更ファイル

- 追加: `assets/cards/art/mgc_n01.png`〜`mgc_n09.png`、
  `mgc_r01.png`〜`mgc_r11.png`（20点）、
  `assets/cards/reference/phase18_sheet_*`（原本シート4点）、
  `scripts/process-phase18-card-art.py`、
  `scripts/browser-check-phase18.mjs`、
  `tests/phase18-magic-art.test.mjs`、本報告書、スクリーンショット6点
- 変更: `src/data/assets.js`（カード絵20種登録・コメント）、
  `src/ui/app.js`（版ラベルPhase 18）、
  `assets/asset_manifest.json`（Phase 18セクション追加・Phase 17注記）、
  `tests/beta023-card-art.test.mjs`、`tests/phase022-card-ui.test.mjs`、
  `tests/phase16.test.mjs`（期待値更新のみ）、
  `index.html`／`dev.html`／`dist/`（再生成）
- 削除: なし

## 4. スクリーンショット

- `screenshots/phase18-deck-magic-art.png`（編成一覧・魔法カード表示）
- `screenshots/phase18-detail-mgc-r01.png`（魔導学院の研究者 詳細）
- `screenshots/phase18-battle-hand-magic.png`（DEV戦闘手札）
- `screenshots/phase18-deck-mobile.png`／`phase18-battle-mobile.png`
  （スマホ横844×390）
- `screenshots/phase18-library-magic-locked.png`（図鑑・魔法絵本未解放）

## 5. 残存課題・判断待ち

- カード絵20種の正式採否（現在 provisional）。
- フォロワー9種の立ち絵提供（現在は盤面仮アイコン）。
- 残り魔法22種（N3・SR10・UR5・生成専用4種）の画像提供。
- 図鑑「魔法の国の絵本」の解放条件（正式ルート確定時）。
- Edge・スマホ実機確認。
- 公開反映は承認待ち。
