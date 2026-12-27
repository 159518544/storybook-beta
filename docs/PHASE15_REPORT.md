# Phase 15 報告書（ノベル表情・連続/100連召喚・天井ポイント）

基準: Phase 14（`workspace/storybook-museb-phase14/` 原本保持）
作業版: `workspace/storybook-museb-phase15/`
公開反映: していない（承認後）。ZIP不要のため作成していない。

## 1. ノベル画面

- 人形の少女の驚き表情（`doll_surprised`）の使用箇所を全話（第1〜10話、20箇所）で通常表情（`doll_neutral`）へ差し替えた。表情素材自体は削除せず、使用経路のみ変更。話者名・本文は不変。
- 主人公台詞時に立ち絵が消える条件（`line.speaker !== 'hero'`）を除去し、主人公が話している時も現在のキャラ（人形の少女）を表示し続ける。CG表示時は従来どおり立ち絵非表示。
- 実ブラウザで第3話「あれ？」（通常表情）→主人公「どうしたの？」（立ち絵表示継続）を確認。

## 2. 召喚（連続・100連）

- 1回・10回・100回召喚に対応。100連は所持分だけ引く（例: 切符85枚→「85回召喚（100連・所持分／切符85枚）」）。切符0枚時は不可表示（無効化）。
- 結果画面に「もう10回引く」「もう100回引く（所持分）」ボタンを追加。前回結果確認と次召喚は同一 commit（結果保持型＋processId冪等）で実行し、保存失敗時は前回 pending ごとロールバックして再抽選・二重付与を防ぐ。
- 結果表示は10枚超で10列小型グリッド＋オーバーレイ内スクロール。NEW・所持上限変換表示は維持。
- 召喚回数の検証範囲を 1..100 に拡張（履歴・pending のセーブ検証も追随）。

## 3. 天井ポイント

- 設計: **ガチャごとに分離**（通常／無属性限定／おもちゃ限定それぞれ独立）。既存交換ポイント（通常召喚のみ・1回1pt・100ptで指定交換、仮値）とは別管理とし、UI表示も「既存交換ポイント」と区別した。UR確定天井（通常80回）も別仕様のまま。
- 付与: 召喚1回ごとに1ポイント、上限1000（超過分切り捨て）。結果画面と召喚画面に現在値/1000を表示。
- 交換: 提供割合ボタンの横に「天井ポイント（現在/1000）」ボタンを追加し、交換画面で対象ガチャの排出カード一覧と必要ポイントを表示。レート N=5pt / R=10pt / SR=50pt / UR=100pt。プール外カードは交換不可。所持上限3枚・超過時の欠片変換は既存 `grantCards` 仕様。
- 保存: 一体保存（共通保存ステートマシン、交換は変更復元型）。保存失敗時ロールバックをテストで確認。
- セーブ互換: `ticketOffice.ceilingPoints` を新規追加し、旧セーブは0で初期値補完。**既存セーブの累計回数からの遡及付与はしない。** 改変（上限超過・未知バナー）は検証で拒否。
- 設定値は `src/data/ticket-office.js` の `TICKET_OFFICE_CONFIG`（ceilingPointsPerSummon / ceilingPointsMax / ceilingExchangeCostByRarity）で管理。

## 4. 検証結果

- 自動テスト **753/753合格**（Phase 15新規8件含む。旧回数制限テスト1件を新仕様へ更新）
  - 表情差し替え・主人公台詞時表示条件、85連、連続召喚同一commit、天井付与/上限/分離、交換レート/プール制限/上限変換、旧セーブ補完・改変拒否・保存失敗ロールバック
- 実ブラウザ Phase 15 **15/15合格**（`scripts/browser-check-phase15.mjs`）
  - ノベル該当場面、10連→もう10連、天井交換（120→20pt）、85枚で85連・結果85枚スクロール・連続ボタン無効、スマホ横844×390、エラーなし
- 回帰: Phase 14 実ブラウザ 21/21、Phase 13 実ブラウザ 20/20（Phase表示期待値を15へ更新）
- 配布ビルド再生成済み（index/dev両方、dist 306ファイル）。通常版 index に検証ロジックなし（開発マーカー0件）。
  - `dist/github-pages/index.html` SHA-256 `670c3fa36e289c7bbbdb8c177d6ebae311c462eccdabdbccbf1c3fac258d7a3c`
  - `dist/github-pages/dev.html` SHA-256 `cba1f4871d84049f979402a499a213fb2e8416c3e4f83357930f3a0b6aaaa879`

## 5. 成果物

- 報告書: `docs/PHASE15_REPORT.md`
- スクリーンショット: `screenshots/phase15-*.png`（novel-neutral / novel-hero-line / summon / summon-result-again / summon-ceiling / summon-result-85 / summon-mobile）
- 変更ファイル: `src/data/story-masters.js`, `src/data/ticket-office.js`, `src/data/gacha-masters.js`, `src/run/run.js`, `src/ui/app.js`, `src/ui/style.css`, `tests/phase15.test.mjs`, `tests/phase033e-ticket-office.test.mjs`, `scripts/browser-check-phase15.mjs`, `scripts/browser-check-phase13.mjs`（表示期待値）, `index.html`, `dev.html`, `dist/`

## 6. 判断待ち

- 天井ポイントをガチャごと分離とした設計（共通化する場合は移行方針が必要）
- 既存交換ポイント（通常のみ100pt指定交換）と天井ポイントの併存整理（統合・廃止は未実施）
- 驚き表情素材の今後の扱い（現在は未使用のまま保持）
