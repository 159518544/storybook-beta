# Phase 12.2 無属性限定フォロワー立ち絵7種差し替え 報告書

- 日付: 2026-12-24
- 基準: `workspace/storybook-museb-phase12.1/`（原本保持・無変更）
- 作業版: `workspace/storybook-museb-phase12.2/`
- 公開反映: していない（承認後）。ZIP提出はユーザー指示によりなし。

## 実装内容

無属性限定フォロワー7種の盤面表示を、カード絵流用からユーザー提供立ち絵へ差し替えた。

| カード | ID | 提供ファイル | 形式 | 処理 | 登録先 |
|---|---|---|---|---|---|
| 境界の守門者 | neu_l03 | image-51834c5b.png | 透過PNG | 縁整形 | assets/units/neu_l03.png |
| 双星の旅人 | neu_l04 | image-321b47ea.jpg | 白背景JPG | 白背景透過化 | assets/units/neu_l04.png |
| 歪みの錬金術師 | neu_l05 | image-33ecad95.jpg | 白背景JPG | 白背景透過化 | assets/units/neu_l05.png |
| 時を告げる車掌 | neu_l07 | image-01ca6abb.png | 透過PNG | 縁整形 | assets/units/neu_l07.png |
| 星海の守護者 | neu_l09 | image-f43a5090.jpg | 白背景JPG | 白背景透過化 | assets/units/neu_l09.png |
| 星骸の観測者 | neu_l11 | image-f188e202.jpg | 白背景JPG | 白背景透過化 | assets/units/neu_l11.png |
| 永劫の幼星 | neu_l12 | image-bbf6e3aa.png | 透過PNG | 縁整形 | assets/units/neu_l12.png |

- 透過PNG 3種は beta022 方式の縁整形（alpha<=12 を除去し 0..255 へリマップ）のみ。
- 白背景JPG 4種は、画像境界と連結した近白領域のみを背景として透過化し、縁は白背景合成の逆算（unmultiply）でハローを除去した。衣装内部の白（ドレス等）は境界と連結しないため保持されていることを、濃紺背景への合成画像で目視確認済み。
- 絵柄・色の改変、背景合成は行っていない。原本は `assets/cards/reference/phase122_*_standee_source_20261224.*` に無加工保持し、割り当て・処理方法・クロップ範囲・SHA-256 を `assets/asset_manifest.json` の `phase122_neutral_limited_standees_20261224` へ登録した（provisional）。Phase 12 カード絵側の standee 記述も更新した。
- 寸法は既存立ち絵の帯に合わせ最大辺1024pxへリサイズ（表示はCSS側で拡縮）。加工スクリプトは `scripts/process-phase122-standees.py`。
- `src/data/assets.js` の該当7種の `file` を `assets/units/*.png` へ差し替え、`standeeFallback: 'card-art'` を除去した。カード絵（`CARD_UI_ASSETS.art`）は従来どおり分離管理のまま。
- 双星の旅人は1体分の立ち絵で、追加召喚個体も同じ立ち絵を使う（同一カードIDのため自動的に適用）。
- 足元影・千鳥配置・味方反転・既存アニメーションは既存の盤面描画経路にそのまま接続される（スクリーンショットで確認）。
- 検証用にデバッグ局面「限定立ち絵7種最大」（`debug-scenario-phase122-standees`、最大盤面5対5）を追加した。通常プレイには影響しない。
- カード性能・排出率・効果・セーブ形式・AIは変更していない。

## 検証結果

- 自動テスト **734/734合格**（Phase 12.1の732件＋新規2件 `tests/phase122-standees.test.mjs`。既存2テストの立ち絵期待値もカード絵流用から立ち絵登録へ更新）。
- 実ブラウザ新規 **10/10合格**（`scripts/browser-check-phase122.mjs`：最大盤面5対5、立ち絵7種すべて表示、盤面画像が `assets/units/` で読み込み済み、足元影、画面内収容、横スクロールなし、手札はカード絵のまま、スマホ横844×390、コンソールエラーなし）。
- 回帰 Phase 12.1 実ブラウザ **9/9合格**。
- 配布ビルド再生成済み（`dist/github-pages/` 300ファイル、立ち絵7種WebP同梱）。公開distに開発マーカー（`dev11` / `__sbDev` / `storybook-dev11`）が含まれないことを確認済み。
- ハッシュ: 開発版 `index.html` SHA-256 `3483841b0188f76b2eccc5afa2d19892e847c69af1ff05a690c24af00e59f4b4`、配布版 `dist/github-pages/index.html` SHA-256 `481246db8e06d4957776d13112b5253fb71c79be350335cb82d64731247fb192`。
- 基準Phase 12.1との差分は `src/data/assets.js`・`src/ui/app.js`（デバッグ局面追加）・`assets/units/neu_l*.png` 7点・マニフェスト・テスト・スクリプト・報告書・スクリーンショットのみ。削除ファイルなし。

なお、配布ビルド生成時に旧Beta 0.1用ZIP名のファイルが再生成されたため、誤解防止のため削除した。公開・提出物への影響はない。

## 成果物

- 報告書: `docs/PHASE12_2_REPORT.md`（本書）
- スクリーンショット: `screenshots/phase122-battle-max-board.png`、`screenshots/phase122-battle-mobile.png`
- ZIPはユーザー指示により作成していない。

## 判断待ち

- 立ち絵7種の正式採否（現在provisional）。
- Phase 10限定7種（おもちゃの国）の立ち絵は未提供のまま（盤面はカード絵流用）。
