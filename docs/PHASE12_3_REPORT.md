# Phase 12.3 おもちゃの国限定フォロワー立ち絵5種差し替え＋開発環境検証 報告書

- 日付: 2026-12-24
- 基準: `workspace/storybook-museb-phase12.2/`（原本保持・無変更）
- 作業版: `workspace/storybook-museb-phase12.3/`
- 公開反映: していない（承認後）。ZIP提出はユーザー指示によりなし。

## 実装内容

おもちゃの国限定フォロワー5種の盤面表示を、カード絵流用からユーザー提供立ち絵（素材ZIP「おもちゃの国/」フォルダ）へ差し替えた。

| カード | ID | 提供ファイル | 形式 | 処理 | 登録先 |
|---|---|---|---|---|---|
| 終幕を知らない人形 | toy_u18 | 終幕を知らない人形.png | 透過PNG | 縁整形 | assets/units/toy_u18.png |
| 永遠の人形劇 | toy_u19 | 永遠の人形劇.png | 透過PNG | 縁整形 | assets/units/toy_u19.png |
| 原初の傀儡・ノクス | toy_u20 | 原初の傀儡・ノクス.png | 透過PNG | 縁整形 | assets/units/toy_u20.png |
| 駆け巡る人形騎兵 | toy_u21 | 駆け巡る人形騎兵.png | 透過PNG | 縁整形 | assets/units/toy_u21.png |
| 終末の人形・レクイエム | toy_u22 | 終末の人形・レクイエム.png | 透過PNG | 縁整形 | assets/units/toy_u22.png |

- 透過PNG 5種は Phase 12.2 と同じ beta022 方式の縁整形（alpha<=12 を除去し 0..255 へリマップ）のみ。絵柄・色の改変、背景合成は行っていない。
- 原本は `assets/cards/reference/phase123_*_standee_source_20261224.png` に無加工保持し、割り当て・処理方法・クロップ範囲・SHA-256 を `assets/asset_manifest.json` の `phase123_toy_limited_standees_20261224` へ登録した（provisional）。Phase 10 カード絵側の standee 記述も更新した。
- 寸法は既存立ち絵の帯に合わせ最大辺1024pxへリサイズ。加工スクリプトは `scripts/process-phase123-standees.py`。
- `src/data/assets.js` の該当5種の `file` を `assets/units/*.png` へ差し替え、`standeeFallback: 'card-art'` を除去した。カード絵は従来どおり分離管理のまま。
- これで Phase 10 限定フォロワー5種・Phase 12 無属性限定フォロワー7種とも立ち絵が揃った。
- 足元影・千鳥配置・味方反転・既存アニメーションは既存の盤面描画経路にそのまま接続される。
- カード性能・排出率・効果・セーブ形式・AIは変更していない。

## 開発環境での検証

- 開発者用検証環境（`node scripts/build.mjs --dev` で生成する `dev.html`）のDEVパネル「戦闘検証」に「おもちゃ限定立ち絵5種・最大盤面で戦闘開始」ボタン（`dev11-toy-standees`）を追加した。既存の自由配置基盤（`buildCustomBattleState`、既存 deserialize 検証を通す）で味方・敵とも5種を最大盤面5対5に配置し、そのまま戦闘確認できる。
- 通常版側にもデバッグ局面「おもちゃ立ち絵5種最大」（`debug-scenario-phase123-standees`）を追加し、両方で同じ配置を確認できる。
- 開発コードが公開distに含まれないことを再確認した（`dist/github-pages/` と公開 `index.html` に開発マーカー `dev11` / `__sbDev` / `storybook-dev11` なし）。

## 検証結果

- 自動テスト **736/736合格**（Phase 12.2の734件＋新規2件 `tests/phase123-standees.test.mjs`。Phase 10テストの立ち絵期待値もカード絵流用から立ち絵登録へ更新）。
- 実ブラウザ新規 **14/14合格**（`scripts/browser-check-phase123.mjs`：通常版の最大盤面5対5・立ち絵5種表示・読み込み・足元影・画面内収容・手札はカード絵のまま・スマホ横844×390、開発環境 dev.html のプリセットボタン・最大盤面5対5・立ち絵5種表示・devキー保存・スマホ横、コンソールエラーなし）。
- 回帰 Phase 12.2 実ブラウザ **10/10合格**。
- 配布ビルド再生成済み（`dist/github-pages/` 305ファイル、立ち絵5種WebP同梱、開発マーカー混入なし）。
- ハッシュ: 開発版 `index.html` SHA-256 `52d4148428bb1a0fde8f87dddb0ad241e1ed9da5e76ee11cda49f8026b6aac56`、`dev.html` SHA-256 `dd086357ce845636aefc4be2f69adb50541c55d4193f93899308c660e8fb1ed4`、配布版 `dist/github-pages/index.html` SHA-256 `032b662f6828936373d921b903a5665ea3e209bcbcf229614ed96d8cd332a4b9`。
- 基準Phase 12.2との差分は `src/data/assets.js`・`src/ui/app.js`（デバッグ局面追加）・`src/dev/dev-panel.js`（プリセット追加）・`assets/units/toy_u18〜u22.png` 5点・マニフェスト・テスト・スクリプト・報告書・スクリーンショットのみ。削除ファイルなし。

なお、配布ビルド生成時に旧Beta 0.1用ZIP名のファイルが再生成されたため、誤解防止のため削除した。公開・提出物への影響はない。

## 成果物

- 報告書: `docs/PHASE12_3_REPORT.md`（本書）
- スクリーンショット: `screenshots/phase123-battle-max-board.png`（通常版）、`screenshots/phase123-battle-mobile.png`、`screenshots/phase123-dev-battle-max-board.png`（開発環境）、`screenshots/phase123-dev-battle-mobile.png`
- ZIPはユーザー指示により作成していない。

## 判断待ち

- 立ち絵5種の正式採否（現在provisional）。
