# Closed Beta 0.1 アクセス解析・ゲームプレイ分析（GA4）

最終更新: 2026-12-21（GA4修正版の引継ぎ検証で更新。監査報告
`BETA01_ANALYTICS_AUDIT.md` の修正9項目を反映し、本書と
`docs/GA4_EVENT_DEFINITIONS.json` を正とする）

## 現在の状態（重要）
- GA4測定IDは `src/session/analytics.js` の `ANALYTICS_CONFIG.measurementId`
  に**設定済み**（値は本書に転載しない）。空に戻すと外部送信なしになる。
- ただし送信が有効になるのは下記「環境隔離」の条件を全て満たし、かつ
  ユーザーが同意した場合のみ。開発画面・ローカル・`file://`・
  デバッグ用クエリ付きURLではタグ自体を初期化しない。
- 分析用 `game_version` は `closed-beta-0.1-analytics.1`。
  ゲーム表示・セーブのバージョン（Closed Beta 0.1 / スキーマv2）とは別管理。
- 静的公開・ログイン不要・ローカルセーブ維持。通信エラー・広告ブロッカー・
  未同意でも全機能を遊べる。分析はゲームロジックから分離され、
  戦闘結果・乱数・報酬・セーブを変更しない（計測用一時メタデータは
  WeakMap保持で serialize・公開イベントに含まれない）。
- 公開ページにAPIキー・秘密情報はなく、他プレイヤーのデータは閲覧できない。
  **GitHub公開とGA4実データ受信の確認は開発者側の運用**であり、
  本引継ぎ検証では外部公開・実GA送信を行っていない。

## 同意
- タイトル初回に送信項目を説明し、「同意する／同意しない」の両方を表示。
- 同意前はGA4タグ（gtag.js）の読み込みも送信も行わない。
- 拒否でも全機能利用可。セーブデータ管理（設定）からいつでも停止・再同意可能。
  停止時は `ga-disable-<測定ID>` を有効化し、**再同意時は同フラグを解除**
  して送信を再開する（変更時にフラグを同期）。
- 同意・重複防止・テスター名の保存キーはセーブキーと分離
  （`storybook-beta-analytics-consent-v2` /
  `storybook-beta-analytics-dedupe-v2` / `storybook-beta-tester-name`）。
  テスター名は端末内のみで送信パラメータに含めない。
- 集計は**同意した方のデータのみ**が対象。

## 環境隔離
次の全てを満たす場合のみ有効化する（`createAnalytics` の判定）:
1. 公開版フラグ `window.__STORYBOOK_PUBLIC__` がある（配布ビルドが付与）
2. HTTPS
3. ホストが `*.github.io`、または `allowedHosts` に明示追加したホスト
   （独自ドメインは明示追加が必要）
4. デバッグ用クエリ `fast` / `autotest` / `debug` / `scenario` がない
5. 測定IDが設定済み（`G-…` 形式）
6. 同意済み

自動テスト・AIシミュレーション・開発画面は計測対象外。
テストでは送信関数・タグ挿入をモック化し、実GAへ送信しない。

## プライバシー
- ホワイトリスト方式: イベント定義にないパラメータは破棄。
  オブジェクト・配列・空白入り自由記述も送信しない。
- 送信しないもの: 個人識別情報、テスター名、非公開手札・山札順序、
  セーブ全体、自由記述、認証情報、**ランシード**。
- ページURL・参照元はクエリ／フラグメントを除去して縮減
  （`page_location` は origin+pathname、参照元は origin のみ）。
  `send_page_view: false` とし、同意後に縮減URLで `page_view` を1回送る。
  Googleシグナル・広告パーソナライズは無効化。

## イベント定義（22種・確定時点のみ送信）
全イベントに `game_version` を付与。安定IDを使用。
プレビュー・選択のみでは送信しない。再描画・連打・再読み込み・復元での
二重計上は、イベントごとの重複防止キー（端末内に最大1000件保持）で防ぐ。
報酬系キーは「ラン／マス／報酬順」で、復元後も同一キーになる。
機械可読な定義は `docs/GA4_EVENT_DEFINITIONS.json`（テストで実装と一致を検証）。

| イベント | 送信時点 | 主なパラメータ |
|---|---|---|
| game_start | タイトルから開始確定 | entry, leader_id, is_new_player |
| tutorial_start | 操作説明を開く | source |
| tutorial_complete | 操作説明を読了 | source, play_seconds |
| facility_enter | 施設へ入室確定 | facility_id |
| run_start | 出発確定 | country_id, difficulty, leader_id, leader_level |
| route_select | マス移動確定 | country_id, node_type, stage, enemy_id |
| battle_start | 戦闘開始（復元時は送らない） | country_id, enemy_id, enemy_kind, leader_id, stage, difficulty, start_hp |
| battle_end | 戦闘決着確定 | country_id, enemy_id, enemy_kind, leader_id, result(win/lose/draw), turns, player_hp, boss_awakened, fusion_count, stage, difficulty, battle_seconds |
| run_end | 冒険終了確定 | country_id, difficulty, leader_id, result(clear/lose/draw/abandon), stage_reached, play_seconds, battles_won |
| card_play | 合法なカード使用直後 | card_id, card_level, enemy_id, rarity, cost（実支払コスト） |
| card_acquire | カード獲得確定 | card_id, rarity, source, owned_after |
| card_convert | 所持上限変換確定 | card_id, rarity, source, materials |
| card_upgrade | 強化確定 | card_id, rarity, from_level, to_level, materials_spent |
| leader_level_up | 育成でLv上昇確定 | leader_id, from_level, to_level |
| deck_save | 編成保存確定 | leader_id, deck_card_count, unique_card_count, average_level |
| summon_complete | 召喚確定 | banner_id, count, ticket_id, count_n, count_r, count_sr, count_ur |
| shop_purchase | 購入・交換・路線解放・切符購入の確定 | product_id, price_currency, price_amount |
| boss_awaken | 最終ボス覚醒発動 | enemy_id, leader_id, turns, boss_hp |
| doll_fusion | 人形合成発動 | enemy_id, leader_id, turns, board_before |
| game_error | 実行時エラー検知 | error_kind, screen |
| play_time | 稼働時間差分の集計専用 | active_seconds |
| resource_change | 資源増減の集計専用 | source, resource_id, quantity（符号付き差分） |

冒険終了は、決着確定で `clear` / `lose` / `draw`、明示撤退・駅から再開・
初期化で `abandon` を送る。帰還操作では再計上しない。
カード使用はエンジンの `card_played` 公開イベントからカードID・
実支払コスト・Lv・レア度を取る（UI側の推測ではない）。

## プレイ時間
- 稼働時間差分で計測。非表示期間は加算停止。5分以上の無操作は休止扱い。
  操作後の休止・再開を時計側で処理する。
- 全体時計に加え、ラン別／戦闘別／ガイド別の時計を持ち、
  ラン・戦闘時計は端末内に別保存して復元する（セーブ本体には含めない）。
- `run_end.play_seconds` はラン別時計、`battle_end.battle_seconds` は
  戦闘別時計、`play_time.active_seconds` は全体の稼働差分。
- ページ閉鎖時の送信失敗があり得るため、完全な計測は保証されない。

## 集計式（GA4探索での算出）
- チュートリアル完了率 = tutorial_complete / tutorial_start
- 国別クリア率 = run_end(result=clear) / run_start（country_id・difficulty別）
- 敵別勝率 = battle_end(result=win) / battle_end(result in win, lose)
  （enemy_id別。draw・未終了・離脱は分母に含めない）
- 放棄率 = run_end(result=abandon) / run_start
  （未観測の離脱・送信漏れは放棄とみなさない。`1 - run_end/run_start` は使わない）
- 冒険完了は決着（clear/lose/draw）と明示撤退（abandon）を分けて算出。
  帰還（return）をクリアとみなさない。
- 敗北地点 = battle_end(result=lose) の stage / enemy_kind 分布
- マス選択傾向 = route_select の node_type 分布
- カード使用/獲得/強化 = card_play / card_acquire / card_upgrade の card_id別
- 素材収支 = card_convert.materials 合計 − card_upgrade.materials_spent 合計。
  資源別収支は resource_change.quantity 合計
- プレイ時間合計 = play_time.active_seconds 合計
- 召喚レア度 = summon_complete の count_n/count_r/count_sr/count_ur 合計
- リーダー別勝率 = battle_end（leader_id別）
- 合成・覚醒 = doll_fusion 件数、boss_awaken 後の battle_end 勝率
- バージョン比較 = game_version 別に上記を比較

重複防止・着信はベストエフォートであり、未同意・ブロッカー・強制終了・
セーブ移行・複数タブ等による取りこぼしや二重計上の可能性は残る。
全ユーザー数や厳密なコホート完了率は保証しない。

## GA4設定手順（開発者側）
1. GA4プロパティ／ウェブデータストリームを用意し、測定IDを設定
   （本基準版は設定済み。変更時は `src/session/analytics.js` を編集し
   `node scripts/build.mjs` と `node scripts/build-dist.mjs` を再実行）。
2. GA4管理画面でカスタムディメンション／指標を登録
   （管理 > カスタム定義）。イベントパラメータ名と同名で登録する。
   一覧は `docs/GA4_EVENT_DEFINITIONS.json` の
   `customDimensions` / `customMetrics` を参照。
3. 開発用ストリーム等で実ブラウザとGA4リアルタイム／DebugViewの
   着信・停止・再同意を検証する（**未実施・今後の確認事項**）。
4. 公開範囲・アクセス権を確認してから公開・計測開始する。

## 不具合報告
タイトルとセーブデータ管理に「不具合・感想を報告」を設置。バージョン・画面・
日時・リーダー・デッキ・シード・戦闘ログ・エラー情報をJSON出力できる。
自動外部送信はなく、セーブは本人確認のうえ明示出力・共有のみ。
（シードは不具合報告JSONにのみ含まれ、GA4へは送信しない。）
