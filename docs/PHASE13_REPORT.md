# Phase 13 検証モード公開 報告書

基準: `workspace/storybook-museb-phase12.3/`（原本無変更）／作業版: `workspace/storybook-museb-phase13/`
公開反映は未実施（親が配布物を公開する）。

## 実装内容

- 通常版タイトル画面に「検証モード」ボタンを追加。押下で確認ダイアログ
  （「検証モード／開発・動作確認用のモードです。カードやアイテム、戦闘条件を
  自由に変更できます。通常プレイのデータには影響しません。キャンセル／開始する」）
  を表示し、「開始する」で `dev.html` へ遷移する。
- 通常版 `index.html` には検証版へのリンク（遷移）のみを含み、検証ロジック
  （`src/dev/`、`__DEV_ONLY__` 区間）はビルド時に除去される。
  `dev11` / `__sbDev` / `storybook-dev11` 等のマーカーが通常版に無いことを
  自動テストで固定した。
- 検証版 `dev.html`: 右上に「🛠 DEV検証」ボタン、左上に常時表示バッジ
  「DEV検証中 / Phase 13 / Closed Beta 0.2」、右上に「通常版へ戻る」ボタン、
  パネル内にも Phase・ビルド表示と「通常タイトル画面に戻る」を追加。
  Phase 11 の全検証機能と Phase 12.3 の立ち絵検証ボタンを維持。
  検証版では GA4 同意ダイアログも表示せず計測無効。
- セーブ分離は既存方式を維持: 通常=既存キー、検証=`storybook-dev11:*`
  （今後の Phase 更新でも原則維持するキー）。初期化は各々のみ。
  検証→通常への移行経路はない。
- タイトル画面のバージョン表示を「Closed Beta 0.2 / Phase 13 / Analytics 1」にし、
  通常版・検証版で同一バージョンであることを確認可能にした。
- ビルド: `node scripts/build.mjs` で `index.html` と `dev.html` を同時生成
  （`--dev` は互換のため dev.html のみ再生成、`--check` は両方検証）。
  `scripts/build-dist.mjs` は dist に両方を配置し素材を共通利用する。
  今後の公開差し替えでは index.html / dev.html / 共通素材を同時更新すること。

## 変更ファイル

- `src/ui/app.js`（タイトル遷移ボタン・確認ダイアログ・バージョン表示・
  検証版での同意ダイアログ抑止・ブリッジへ Phase/バージョン追加）
- `src/dev/dev-panel.js`（常時バッジ・戻るボタン・バージョン表示）
- `scripts/build.mjs`（両ビルド同時生成）
- `scripts/build-dist.mjs`（dist へ dev.html 同梱・サブパス検証対象追加）
- `tests/phase11-dev.test.mjs`（新構成に合わせて更新）
- `tests/phase13-dev-public.test.mjs`（新規）
- `scripts/browser-check-phase13.mjs`（新規）
- `index.html` / `dev.html` / `dist/github-pages/`（再生成）

カード性能・排出・効果・セーブ形式・AI・バランスは変更していない。

## 検証結果

- 自動テスト 739/739 合格（新規 Phase 13 テスト3件含む）
- 実ブラウザ Phase 13: 20/20 合格
  （タイトル→ダイアログ→キャンセル／開始→dev.html、DEVボタン右上、
  バッジ常時表示、バージョン表示、立ち絵検証ボタン維持、
  全カード付与しても通常セーブ不変、devキー保存、再読み込み後維持、
  検証初期化で通常セーブ不変、通常版へ復帰、スマホ横844×390、エラーなし）
- 回帰: Phase 11 実ブラウザ 13/13、Phase 12.3 実ブラウザ 14/14
- 配布ビルド: `dist/github-pages/` 306ファイル（index.html＋dev.html＋共通素材）。
  サブパス配信検証で index.html / dev.html / 素材が 200。
  通常 dist index に `dev11-panel` なし、dev.html にあり。

## 配布物ハッシュ（SHA-256）

- `dist/github-pages/index.html`: `a804f21221cf5075e847de703c17caca294b5834e421b3bb39dad546e17be2b5`
- `dist/github-pages/dev.html`: `02ae965a28d6c2756a0f1ed6e51dae06a6c03b9f47c8d80cd750eb11a6de45ea`

公開時は dist の中身（index.html・dev.html・assets）を同時反映すること。
差分ZIPは指示どおり作成していない（build-dist の旧名ZIPは /tmp へ出力し提出物に含めていない）。

## スクリーンショット

- `screenshots/phase13-title.png`
- `screenshots/phase13-dialog.png`
- `screenshots/phase13-dev-panel.png`
- `screenshots/phase13-mobile-title.png`
- `screenshots/phase13-mobile-dialog.png`

## 既知事項

- スマホ実機・Edge は未確認（スマホ横は 844×390 のブラウザ検証のみ）。
- 検証版も公開URLで誰でも開ける構成のため、検証データは各ブラウザの
  `storybook-dev11:*` キーに閉じ、通常セーブ・GA4 には影響しない。
