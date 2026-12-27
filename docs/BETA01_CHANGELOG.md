# Closed Beta 0.1 変更履歴

## Closed Beta 0.1 / Analytics 1（GA4基準版）— 2026-12-21
基準ディレクトリ: `storybook-museb-beta01-ga4/`
（旧 `storybook-museb-beta01/` は原本として保持）

### 分析（GA4）修正 — 監査報告の修正9項目
- 冒険終了を clear / lose / draw / abandon に分離。
  帰還操作では再計上しない。
- カード使用はエンジンの `card_played` からカードID・実支払コスト・
  Lv・レア度を取得。
- プレイ時間を稼働時間差分で計測し、ラン別／戦闘別／ガイド別時計を追加
  （端末内別保存で復元、セーブ本体には含めない）。
- 停止後の再同意で `ga-disable` フラグを解除するよう同期。
- 環境隔離: 公開HTTPS GitHub Pages＋デバッグ用クエリなしの場合のみ有効化。
- プライバシー: シード送信除外、URL/参照元を縮減。
- 必須パラメータを追加し、集計専用 `play_time` / `resource_change` を加えて
  イベント22種に。
- 報酬の重複防止キーを「ラン／マス／報酬順」に変更。
  固定・条件報酬と購入・召喚の確定を計測。
- 集計式を修正（未完了を放棄とみなさない、帰還をクリアとみなさない）。
- 測定IDを設定済みにし、分析 `game_version` を
  `closed-beta-0.1-analytics.1` に更新。
  同意・重複防止キーをv2化（旧同意は引き継がず再確認される場合がある）。

### 変更していないもの
- ゲームバージョン表示 Closed Beta 0.1、セーブスキーマv2、
  localStorageのセーブキー、カード性能、敵AI、報酬、難易度。
- 既存セーブはそのまま読み込める（`docs/BETA01_SAVE_COMPATIBILITY.md`）。

### 引継ぎ検証で追加したもの
- 公開版indexからソースへの逆適用復元
  （`src/session/analytics.js` / `src/ui/app.js` / `src/engine/engine.js`）。
  再ビルドした公開用distは添付公開版と全ファイルバイト一致。
- `docs/GA4_EVENT_DEFINITIONS.json`、`docs/BETA01_SAVE_COMPATIBILITY.md`、
  `docs/BETA01_HANDOVER_REPORT.md`、本書。
- 分析テスト7件追加（計16件相当）、セーブ互換テスト9件追加。
  自動テスト374件全合格。
- 実ブラウザ検証 `scripts/browser-check-beta01-ga4.mjs`（27/27、
  ソース版・公開用dist版とも。実GA送信は遮断モック＋環境隔離）。
- 配布ZIP名を `storybook-beta01-ga4-source.zip` /
  `storybook-beta01-ga4-github-pages.zip` /
  `storybook-beta01-ga4-source-light.zip` に変更。

### 既知の残課題
- GA実データ受信・全イベント実動作は今後の実環境確認待ち。
- バランス未変更。チュートリアル計測は操作説明読了のみ。

## Closed Beta 0.1（初版）— 2026-12-21
- タイトル画面、保存スキーマv2と戦闘途中完全復元、JSON出力/読込、
  不具合報告出力、GA4分析基盤（イベント20種、同意前タグ読込なし、
  測定ID未設定のため外部送信なし）。
- 配布物はGitHub Pages公開用ZIP（WebP最適化）＋ソースZIP2種。
  GitHub公開と計測開始は未実施だった。
