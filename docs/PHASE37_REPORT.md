# Phase 37 時空の記憶書庫・魔法の国絵本 報告書

- 基準: `workspace/storybook-museb-phase36/`（公開済み、原本保持）
- 作業: `workspace/storybook-museb-phase37/`（独立コピー）
- 公開反映: **していない**（ユーザー承認待ち）
- ZIP: 作成していない

## ユーザー指示（2026-12-25 19:28 JST）

時空の記憶書庫の魔法の国版を作成。星座は添付画像（開いた絵本型の星図）を使い、ルートを重ねる。おもちゃの国を参照して拡大表示する。

## 実装内容

### 魔法の国の絵本（収集46種）
- 従来「未解放の絵本」扱いだった魔法絵本を、おもちゃの国絵本と同じ構成
  （5章：世界の記憶／魔法のカード／国の住人／星の足跡／忘れられた物語）で開けるようにした。
- 解放条件は魔法の国解放（おもちゃの国Normalクリア後）に連動。
  `libraryStatus` が `countryProgress` から `locked` を導出するため、
  既存クリア者はセーブ移行なしで即開ける。未解放時は従来どおり
  「🔒 未解放の絵本・未公開」表示で開けず、収集報酬パネルにも出さない。
- 収集数（46種）・完全収集表示・国別収集報酬（25/50/75/100%）・累計報酬に連動。
  完全収集表示は完全版表紙の有無ではなく収集完了で出すよう変更
  （魔法の完全版表紙は未制作のため枠のみ。100%報酬は権利記録のみ）。
- 世界の記憶：魔法の国浮遊島＋施設アイコン（学院街／魔法研究室／魔力の泉／
  天穹の魔導宮）、攻略状況・中ボス／最終ボス情報。国汎用化したため
  おもちゃの国も同じ経路で表示される。
- 国の住人：魔法リーダー＋敵8種を追加（リーダー=解放時、敵=遭遇時に公開）。
- カード一覧：見開き8枚、未入手はシルエットのみ（既存方式）。

### 星の足跡（星座＋ルート拡大表示）
- ユーザー提供の星座画像を白背景透過し、見開き全面（左右ページをまたぐ
  幅87%）へ拡大表示。その上に魔法の国ルート 3-3-1-3-1 の地点11個＋
  接続21本を重ねた（おもちゃの国は左ページ表示のまま）。
- 攻略済み地点は金星＋接続が発光、未攻略は銀星（減光）。完成度・攻略回数・
  段階報酬は下部情報欄に表示。閲覧のみで移動・報酬獲得は不可（既存仕様）。
- 表示座標は `libraryStarDisplayPos`（表示専用）で中心から外側へ広げ、
  ゲーム側の星座定義・収集判定は変更していない。

### 素材（provisional）
- 原本保持: `assets/cards/reference/phase37_magic_constellation_source_20261225.png`
  （SHA-256 `f847f523…`）
- 星座: `assets/library/magic_constellation.png`（1398×750、白背景透過＋
  トリミングのみ。SHA-256 `c4356ef1…`）
- 表紙: `assets/library/book_magic.png`（濃紺地＋金枠＋星座の仮表紙。
  正式表紙は未制作・同名差し替え可能。SHA-256 `db829108…`）
- マニフェスト `phase37_magic_library_20261225` に provisional 登録。
  処理スクリプト: `scripts/process-phase37-library-art.py`

### 変更ファイル
- `src/data/library.js`（魔法絵本定義・住人9名）
- `src/run/run.js`（`libraryStatus` の解放連動・完全収集判定）
- `src/ui/app.js`（世界の記憶・星の足跡の国汎用化、完全収集表示、
  報酬パネルの未解放除外、Phase 37表示）
- `src/ui/library.js`（`libraryStarDisplayPos`）
- `src/ui/style.css`（星座拡大表示・情報欄、ルート線幅）
- `src/data/assets.js`、`assets/asset_manifest.json`（素材登録）
- `tests/phase37-magic-library.test.mjs`（新規6件）、
  既存テストの版表示・魔法絵本期待値を新仕様へ更新
- `scripts/browser-check-phase37.mjs`、`scripts/process-phase37-library-art.py`

カード性能・戦闘ルール・セーブ形式（キー・ID）は変更していない。

## 検証

- 自動テスト **880/880合格**（新規Phase 37テスト6件：46種・解放連動・
  収集／完全収集／報酬・住人9名・ルート地点と拡大座標・素材SHA・UI文字列。
  既存絵本の回帰含む）
- 実ブラウザ **14/14合格**（`scripts/browser-check-phase37.mjs`：
  未解放時は開けない／解放後46/46・完全収集表示／世界の記憶／カード一覧8枚／
  住人／星座画像＋ルート21本＋星11個の重なり／見開き全面拡大と情報欄の
  重なりなし／章切替到達性／スマホ横844×390・横スクロールなし／
  通常版に検証ロジックなし／ページエラーなし）
- 配布ビルド再生成済み（`dist/github-pages/` 407ファイル、
  index 2,429,886 bytes / dev 2,506,136 bytes、両方Phase 37表示、
  新規素材2点同梱確認）。旧GA4 ZIPは `--out-dir=/tmp/phase37-dist-out`
  形式で生成し、`workspace/your_files/` の既存ZIP3点がハッシュ不変である
  ことを確認した。

## スクリーンショット

- `screenshots/phase37-select.png`（絵本選択・魔法46/46完全収集）
- `screenshots/phase37-stars.png`（星の足跡・星座拡大＋ルート）
- `screenshots/phase37-world.png`／`phase37-cards.png`
- `screenshots/phase37-locked-select.png`（未解放時）
- `screenshots/phase37-mobile-stars.png`（スマホ横844×390）

## 判断待ち

- 公開反映の承認
- 魔法絵本の正式表紙・完全収集版表紙の制作／採否（現行は仮表紙）
- 星座素材の正式採否
