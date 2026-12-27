# Phase 47 報告書：ガチャ演出強化・正式実装

基準：Phase 46（公開済み・原本保持 `workspace/storybook-museb-phase46/`）。
作業版：`workspace/storybook-museb-phase47/`（独立コピー）。
**公開反映は未実施**（公開版・検証版はPhase 46のまま。承認待ち）。
指示どおり、まず検証版（dev.html）で確認できる状態まで実装・検証した。
配布ビルドの index.html／dev.html は両方Phase 47表示で同時生成済みだが、
GitHub Pagesへの反映は行っていない。

素材：2026-12-26提供の3ZIP
（`storybook-gacha-01-core-720p.zip`／`02-1080p`／`03-1440p`）を
同じ階層へ統合。動画は完成済み素材として再生成・再圧縮・AI超解像なしで
そのまま配置した（配布ビルド内動画15本は原本とバイト同一を確認）。
01内の `MUSE_B_HANDOFF.md` の「組み込み前に直す点」を全て反映した。

## 実装内容

### 基本演出

1. ガチャ実行 → 抽選・チケット消費・カード付与・保存を
   `executeSummon` の `commitSave`（結果保持型）で確定。
   **保存失敗時は演出を開始しない**（従来どおり例外経路）。
2. 星空（Canvas粒子）＋閉じた幻想の絵本（待機画像）を全画面表示。
   **絵本を開く前は最高レアリティを漏らさない**共通待機表示
   （rarityクラス・kindデータ・結果SEなし）。
3. プレイヤーが絵本（または「絵本を開く」ボタン／Enter・Space）を押すと、
   抽選済み最高レアリティ対応の開帳動画を再生。
   10連・100連でも開帳動画は最高レアリティのものを**1回のみ**。
4. 再生終了（`ended`）を基準に既存結果画面へ遷移し、既存カード画像・
   SR金フレーム・UR虹フレームのままカード出現アニメーション
   （順次フェードイン）で表示。
5. UR昇格演出は**実際にURが抽選された場合のみ**。
   発生率は演出専用乱数で判定し結果に影響しない
   （仮値30％、`GACHA_PROMOTION_RATE`。正式値は判断待ち）。
6. 演出途中ブラウザ閉鎖・再読み込みでも、確定済みpendingから
   「召喚結果を確認する」導線で同一結果を確認できる（既存pending管理維持）。
   画面離脱時は動画・タイマー・SE・Canvasを終了し、pendingは保持する。

### 画質設定

| 設定 | 解像度 | 初期値 |
|---|---|---|
| 高画質 | 1440p | PC |
| 標準画質 | 1080p | スマートフォン（粗いポインタ／短辺820px以下） |
| 軽量画質 | 720p |  |
| 演出完全省略 | 動画なし（直接結果） |  |

- 設定UIは召喚画面と設定画面（音響設定ダイアログ内）の両方に配置。
- 保存キーは `storybook-gacha-book-quality-v1`。公開版／検証版で
  分離済みの storage ラッパ経由のため、検証版では検証専用キー配下に保存され
  通常版と混ざらない。セーブ本体・既存キー・既存IDは不変。
- 動画は初期ロード時に読み込まない（`preload="none"`、src未設定）。
  絵本を開いた時点で必要な画質の1本だけ読み込む。
  実ブラウザで待機中の動画リクエスト0件を確認。
- 既存の演出省略設定（`fx=skip`）でも動画なしで直接結果へ進む。

### 演出状態管理・不具合修正（同梱モジュールをそのまま採用せず修正）

新規モジュール `src/ui/gacha-book.js` として実装。

- **試行ID管理**：画質代替のたびに試行IDを発行し、旧試行のイベント
  リスナー・タイマーを解除。旧動画のイベントが次演出・次試行に干渉しない。
- **失敗の区別**：読み込み失敗（`load-error`）／読み込み停滞
  （`load-timeout` 8秒）／再生拒否（`play-rejected`、`play()` の
  Promise拒否・例外）／再生開始停滞（`play-timeout` 5秒）／
  再生途中エラー（`playback-error`）／再生途中停止
  （`playback-stalled`、`currentTime` が4秒進まない場合）を区別して記録し、
  **1440p→1080p→720p→Canvas** の順に代替する。
- **黒画面なし**：読み込み中・代替中は待機画像を表示し続け、
  `playing` イベントで初めて動画へ切り替える。
- **確実な終了**：スキップ（開始前・再生中）・画面離脱・通常終了・
  セッション差し替えの全経路で、動画pause＋src除去、イベント解除、
  タイマー解除、Canvas描画停止、SE停止（`audioManager.stopSe()` 新設）を実行。
- **結果遷移は1回だけ**：終了後の旧イベント・連打スキップでも二重遷移しない。
- **SE重複なし**：結果SEは再生開始時に試行ごとに1回だけ。
  絵本を開く前は結果SEを鳴らさない（レアリティ秘匿）。
  動画は無音（muted）で既存BGM/SEを利用。BGMは既存の一元管理のまま。
- **UR尺差対応**：UR動画は720p約3.08秒／1080p・1440p 4.0秒のため、
  固定時間ではなく再生終了基準で遷移する。
- 演出ルートは body 直下の固定オーバーレイ。再描画で動画が壊れない。
- チュートリアル案内中の操作制限でも演出操作（開く／スキップ）は許可。
- 実ブラウザ検証で発見した未束縛 `requestAnimationFrame` の
  Illegal invocation を修正し、回帰テストを追加。

### 検証モードのレアリティ指定

- 検証パネル「ガチャ検証」にレアリティ指定（N／R／SR／UR／UR昇格）と
  画質指定（現在の設定／1440p／1080p／720p／完全省略）を追加。
- プレビューは表示専用で、抽選・チケット・所持・pendingに一切触れない。
  通常版にはプレビュー用コード・検証キーを含めない
  （`__DEV_ONLY__` 内＋dev-panelのみ）。

### 素材管理

- `assets/gacha-book/videos/` に動画15本
  （N／R／SR／UR／昇格 × 720p／1080p／1440p、VP9 WebM、合計約33MB）、
  `assets/gacha-book/images/book_closed.jpg` 待機画像を配置。
  ファイル名・階層は引き継ぎ指定どおり。
- `src/data/assets.js` に `GACHA_BOOK_ASSETS`（16点、approved、SHA-256付き）、
  `assets/asset_manifest.json` に `gachaBookPhase47` を登録。
- 配布ビルド（`scripts/build-dist.mjs`）の参照収集に `.webm` を追加し、
  動画15本が dist へ取り込まれるようにした。
  待機画像は dist 内のみ既存方針でWebP化され参照も置換される
  （原本JPGは保持）。動画は再圧縮せずバイト同一。

## 変更していないもの

- ガチャ排出率、天井ポイント、限定カード排出条件、チケット消費、
  カード所持枚数（上限3枚）、重複カードの素材変換、
  SR金フレーム・UR虹フレームは不変。
- `performSummon`／`acknowledgeSummonResult`／pending・processId冪等は不変。
- セーブ形式・localStorage既存キー・既存IDは不変（画質設定は新規の
  分離キー）。旧セーブ互換は既存回帰テストで確認。
- ZIP提出物は作成していない。

## 検証結果

- 自動テスト：**964/964合格**（Phase 46時点947件＋新規17件）。
  - 新規 `tests/phase47-gacha-book.test.mjs` 17件：
    最高レアリティ／昇格はUR時のみ／10連複数UR、代替順、画質初期値と
    ストレージ分離、待機秘匿・動画未読込、開帳→終了で結果1回、
    読み込み失敗代替→Canvas、再生拒否の区別、再生途中エラー代替と
    SE回数、再生停止・読み込み停滞タイムアウト、進行中は切られない、
    スキップ（開始前／再生中）、画面離脱、連続召喚の旧イベント不干渉、
    完全省略、素材16点のSHA-256一致、保存確定後にのみ演出開始の
    統合確認、通常版に検証プレビューなし、`stopSe`、RAF回帰。
- 実ブラウザ検証 `scripts/browser-check-phase47.mjs`：**29/29合格**（assert型）。
  - 通常版：Phase 47表示、PC初期画質1440p、画質設定4種・保存・再読み込み維持、
    待機画面（動画リクエスト0件・レアリティ秘匿）、演出前に
    抽選・消費・pending確定、720p開帳再生→終了で結果1枚、
    BGM単一管理・SE再生、10連開始前スキップ、連続召喚の再生中スキップ、
    完全省略は動画リクエストなし、1440p失敗注入→1080p代替再生、
    スマホ横844×390で操作到達性・横スクロールなし。
  - 検証版：レアリティ指定プレビュー全5種（N／R／SR／UR／昇格）の
    開帳動画再生と終了、抽選・チケット・所持・pending不変、
    検証パネルUIからSR・1080p指定再生。ページエラーなし。
- 配布ビルド再生成済み：`dist/github-pages/` **440ファイル**
  （Phase 46の424＋素材16点）、約89MB（動画約33MB増）。
  index／dev両方にPhase 47表示、indexに検証プレビュー・検証キーなし、
  サブパス配信検証で動画（UR 1440p含む）200応答。
  旧GA4 ZIP3点は作業版内一時出力先（`.tmp-dist-out`、生成後削除）へ
  `--out-dir=` 形式で出力し、`workspace/your_files/` の既存ZIP3点の
  SHA-256不変を確認。
- スクリーンショット（`screenshots/`）：
  `phase47-waiting.png`（待機）、`phase47-playing.png`（開帳再生中）、
  `phase47-result-single.png`／`phase47-result-ten.png`（結果）、
  `phase47-quality-settings.png`（画質設定）、
  `phase47-waiting-mobile.png`（スマホ横）、
  `phase47-dev-ur-playing.png`／`phase47-dev-promotion-playing.png`
  （検証版UR／昇格）、`phase47-dev-panel-waiting.png`。

## 変更ファイル一覧

新規：
- `src/ui/gacha-book.js`（演出モジュール）
- `assets/gacha-book/videos/*.webm`（15本）、
  `assets/gacha-book/images/book_closed.jpg`
- `tests/phase47-gacha-book.test.mjs`
- `scripts/browser-check-phase47.mjs`
- `docs/PHASE47_REPORT.md`、スクリーンショット8点

変更：
- `src/ui/app.js`（演出接続・画質設定UI・離脱終了・Phase 47表示・
  検証プレビュー用ブリッジ）
- `src/ui/style.css`（開帳オーバーレイ・カード出現・画質設定）
- `src/session/audio.js`（`stopSe` 追加）
- `src/data/assets.js`（`GACHA_BOOK_ASSETS` 登録）
- `assets/asset_manifest.json`（`gachaBookPhase47` 登録）
- `src/dev/dev-panel.js`（レアリティ・画質指定プレビューUI）
- `scripts/build.mjs`（モジュール追加）、
  `scripts/build-dist.mjs`（`.webm` 収集・配信）
- `index.html`／`dev.html`（再生成）、`results/beta01-dist.json`（再生成）
- 既存テスト22ファイル（Phase表示期待値 Phase 46→47 のみ）

## 判断待ち

- **公開版への反映承認**（今回は未実施）。反映すると通常版・検証版とも
  Phase 47表示になり、配布容量が約33MB増える（動画は遅延読み込みのため
  初期ロードには影響しない）。
- UR昇格演出の発生率（現状仮値30％）の正式値。
- 実機確認：スマホ実機・Edge・SafariでのWebM再生
  （未実施。headless Chromiumでは全5種・全画質の再生を確認済み。
  再生不可環境では画質代替→Canvasへ自動で落ちる）。
- 保存失敗ロールバックは既存の結果保持型commit経路を維持し、
  自動テスト（既存回帰＋統合確認）で検証。実機での保存失敗注入は未実施。
