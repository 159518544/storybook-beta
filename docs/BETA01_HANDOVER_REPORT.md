# 『境界列車と幻想の絵本』Closed Beta 0.1 引継ぎ検証・基準取り込み報告

2026-12-21

## 結論
GA4修正＋測定ID設定済みの公開版を、既存 `storybook-museb-beta01/` を
原本として保持したまま独立コピー `storybook-museb-beta01-ga4/` へ
ソースとして復元し、以後このディレクトリを基準とする。
外部公開・GitHub push・実GA送信は行っていない。
新規コンテンツ・仕様変更・カード性能/敵AI/報酬/セーブスキーマ変更はない。

## バージョン情報
| 項目 | 値 |
|---|---|
| ゲームバージョン | Closed Beta 0.1（タイトル表示「Closed Beta 0.1 / Analytics 1」） |
| セーブスキーマ | v2（`SAVE_SCHEMA_VERSION = 2`、チェックポイント `gameVersion: closed-beta-0.1`） |
| 分析 game_version | `closed-beta-0.1-analytics.1` |
| 測定ID | 設定済み（`src/session/analytics.js` に保持。本書には転載しない） |
| 基準ディレクトリ | `workspace/storybook-museb-beta01-ga4/` |
| 原本（保持） | `workspace/storybook-museb-beta01/`（無変更） |

## 添付との対応と不足
- `storybook-beta01-ga4-github-pages` 公開用ZIP（176エントリ、
  直下 `index.html` / `assets/` / `.nojekyll`、パストラバーサルなし）が
  GA4修正＋測定ID設定済み公開版。既存beta01のdistと比較し
  `index.html` 以外157ファイル全てバイト一致、`index.html` のみ差分だった。
- 添付 `storybook-beta01-source-light.zip` は旧軽量ソースとSHA完全一致で、
  GA4修正版ソースではなかった。
- ユーザーが述べた `storybook-beta01-ga4-source-light.zip` は添付に無かった
  （**不足**）。そのため公開版 `index.html` 内JSからソースを逆適用して復元した。
- `BETA01_ANALYTICS_AUDIT.md`（修正9項目・検証結果）を仕様の正として採用。

## 復元方法と差分一覧
公開版index内JSは `scripts/build.mjs` が srcモジュールを
`// ===== src/... =====` 区切りで連結したもの。モジュールごとに旧distと
比較した結果、実差分は3ファイルのみ（他モジュールは新規export名が
取り出しリストに増えた分だけ）。CSS・HTML部分は差分なし。

| ファイル | 差分 | 内容 |
|---|---|---|
| `src/session/analytics.js` | 約121行 | 測定ID設定、game_version更新、同意/重複防止キーv2、イベント22種（play_time/resource_change追加、必須パラメータ追加、run_seed除外）、環境隔離（公開HTTPS GitHub Pages＋デバッグクエリなしのみ）、再同意時のga-disableフラグ同期、URL/参照元縮減、稼働時間差分タイマー |
| `src/ui/app.js` | 約240行 | ラン/戦闘/ガイド別時計と端末内別保存、run_endのclear/lose/draw/abandon分離、card_played由来のcard_play（ID/実コスト/レア度）、報酬キー=ラン/マス/順、resource_change/play_time送信、固定・条件報酬と購入・召喚の確定計測、同意変更処理 |
| `src/engine/engine.js` | 約16行 | 計測用一時メタデータ（WeakMap、`battleTelemetryDetails` export）。ゲーム状態・公開イベント・serialize・乱数に含めない |
| `index.html` | 再生成 | `node scripts/build.mjs` で再生成 |
| `docs/BETA01_ANALYTICS.md` | 更新 | 22イベント・環境隔離・集計式 |
| `docs/GA4_EVENT_DEFINITIONS.json` | 新規 | 機械可読なイベント定義（実装とテストで一致検証） |
| `docs/BETA01_SAVE_COMPATIBILITY.md` | 新規 | セーブ互換性の検証記録 |
| `docs/BETA01_HANDOVER_REPORT.md` / `docs/BETA01_CHANGELOG.md` | 新規 | 本書・変更履歴 |
| `tests/beta01.test.mjs` | 更新＋7件 | 分析テスト16件相当へ拡充 |
| `tests/beta01-save-compat.test.mjs` | 新規9件 | セーブ互換性 |
| `scripts/browser-check-beta01-ga4.mjs` | 新規 | 実ブラウザ検証（GA遮断モック） |
| `scripts/build-dist.mjs` | ZIP名変更 | `storybook-beta01-ga4-*.zip`、ソースZIP内フォルダ名 |
| `package.json` | スクリプト追加 | `browser-check-beta01-ga4` |

import/exportは既存ソース形式を維持した
（`battleTelemetryDetails` はengineからexportしappがimport）。

### 復元の正確さ
復元後 `node scripts/build.mjs` → `node scripts/build-dist.mjs` で生成した
`dist/github-pages/` は、添付公開版と**全ファイルバイト一致**
（index.html含む。測定ID・WebP参照置換・相対化・公開版フラグ含め一致）。
差異はない。

## 検証結果
- 自動テスト: **374件全合格**（画像あり完全ツリー）。
  内訳は従来358件＋分析新規7件＋セーブ互換9件。
  分析関連は `tests/beta01.test.mjs` 16/16
  （同意前/拒否/再同意/停止、環境隔離、ID未設定、二重防止、
  ホワイトリスト、時間、22種定義、セーブ独立性。実GA送信なし・モックのみ）。
  なお並行実行時に03.3H演出テストが1回だけ失敗したが、単独実行では
  原本・基準版とも合格する既存のタイミング依存（flaky）で、
  最終の全件実行では374/374合格。
- セーブ互換: 9/9合格（詳細は `docs/BETA01_SAVE_COMPATIBILITY.md`）。
  localStorageキー不変、スキーマv2およびそれ以前
  （v1相当・Phase 03系各版・Phase 02旧2キー）からの移行、
  所持枚数・強化Lv・リーダーEXP/Lv・解放・デッキ・素材/金貨/切符・
  国攻略/解放・衣装/図鑑/収集・召喚履歴/天井・冒険/戦闘途中・
  同意設定維持、移行失敗時元セーブ保持、新規項目初期値、ID不変を確認。
- AI対AI 30シード: 旧beta01と基準版で結果が完全一致（性能・AI無変更）。
- 実ブラウザ: ソース版・公開用dist版とも **27/27合格**
  （`scripts/browser-check-beta01-ga4.mjs`）。
  タイトル→同意拒否で全機能・外部リクエストなし→境界駅→航路室→出発→
  戦闘、同意時もGA系リクエストを遮断モックしつつ環境隔離で
  外部リクエストが発生しないこと、同意/停止設定の保存、
  戦闘途中・敵ターン途中リロード復元、1600×900 / 1280×720。
  スクリーンショットは `screenshots/beta01-ga4-*.png`（6点）。
- 配布ZIP: 展開検証・SHA-256・サイズは `results/beta01-dist.json` と
  完了報告に記録。公開用ZIPは直下 `index.html` / `assets/` / `.nojekyll`、
  相対パスでサブパス（`/repo/` 相当）配信検証済み。

## 残課題
1. **GA実データ受信・全イベントの実動作は今後の確認事項**。
   開発用ストリーム等で実ブラウザとGA4リアルタイム/DebugViewの
   着信・停止・再同意を確認すること（本検証では実送信していない）。
2. バランス（クリア率の低さ）は未変更。公開後に観測データを根拠に判断する。
3. チュートリアル計測は操作説明の読了のみ。実操作チュートリアル完成後に再定義。
4. 重複防止・着信はベストエフォート（未同意・ブロッカー・強制終了・
   複数タブ等で取りこぼし/二重計上の可能性）。
5. 独自ドメインで公開する場合は `allowedHosts` への明示追加が必要。

## 運用
- **公開は開発者側**で行う（GitHub Pages公開・GA4管理画面設定・
  公開範囲/アクセス権の確認を含む）。本基準版から勝手に公開しない。
- **セーブ互換性が最重要**。キー・スキーマ・IDを変更する場合は
  旧形式からの移行と「失敗時に元セーブ保持」をテストで担保する。
- 提出形式は次の8点を揃えること:
  1. 開発用ソースZIP（`storybook-beta01-ga4-source.zip`）
  2. GitHub Pages公開用ZIP（`storybook-beta01-ga4-github-pages.zip`）
  3. 軽量ソースZIP（`storybook-beta01-ga4-source-light.zip`）
  4. 引継ぎ/検証報告書（本書）
  5. 変更履歴（`docs/BETA01_CHANGELOG.md`）
  6. 分析文書＋イベント定義（`docs/BETA01_ANALYTICS.md` /
     `docs/GA4_EVENT_DEFINITIONS.json`）
  7. セーブ互換性記録（`docs/BETA01_SAVE_COMPATIBILITY.md`）
  8. スクリーンショット（`screenshots/beta01-ga4-*.png`）
- 測定IDの値は報告書・チャットへ必要以上に転載しない
  （ソースの設定値としてのみ保持）。
