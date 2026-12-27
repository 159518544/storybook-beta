# Phase 09.1 基本チュートリアル 報告書

基準: `storybook-museb-phase09`（公開中・原本保持）／作業版: `storybook-museb-phase09.1`（独立コピー）
公開: 未実施（明示依頼待ち）

## 1. 実装概要

- 新規開始時に3モード選択モーダル「旅を始める前に」（モック準拠）を表示。
  基本から学ぶ（約3〜5分）／本作の機能のみ学ぶ（経験者向け）／
  チュートリアルを省略。「旅を始める」ボタン、設定画面
  （セーブデータ管理内「チュートリアル案内方法」）で後から変更・再練習可能。
- 既存セーブ（進行済み）は `legacy` として表示・強制しない。
  未進行の旧セーブのみ案内選択を出す。オープニングは既存のまま別扱い。
- 基本モード: 境界駅（列車乗車口強調、客車デッキ編成と分離）→
  行き先「はじまりの島」→一本道マップ（到着駅→練習戦闘→報酬・編成→終着駅）→
  マリガン→戦闘3ターン→固定報酬→デッキ入れ替え→終着駅→境界駅帰還で完了保存。
  切符消費なし・世界法則なし・オートなし・回数制限なし。
  通常クリア回数・勝利実績・世界法則/リーダー解放へ加算しない。
- 共通UI: 既存画面上の説明パネル＋金色枠・発光・矢印強調、対象以外を
  軽く暗転、説明1〜2行、指定操作成功で自動進行、誤操作時は状態から
  ステップを再導出して進行不能にしない。マウス/タッチ/キーボード対応、
  スキップ常時可能。強調対象は `data-testid` セレクタで関連付け
  （固定ピクセル座標なし、解像度変更・リサイズ追随）。
  ステップは `src/run/tutorial.js` のデータ駆動定義
  （将来の工房・世界法則・リーダー解放・オート/回想・絆/贈り物・
  切符ポスト・再閲覧・再練習はステップ追加で拡張可能）。
- 本作の機能のみモード: 基本戦闘操作説明を省略し、島の流れは短縮版。
  駅施設・世界法則（デッキ装備）・冒険マップ・報酬/冒険中編成・
  修復工房・オート/回想解放・絆/贈り物・切符ポストを案内する。

## 2. 状態遷移設計・保存

状態は `profile.tutorial`（version/mode/status/stage/stepId/ackSteps/
completedSteps/rewardGranted/rewardSource/deckConfirmed/mapPosition/
battleState/battleSkipped/attempts/開始・完了時刻）。
セーブキー・既存ID・スキーマv2は維持（新規項目は初期値補完）。

| 処理 | 保存失敗時の動作 |
|---|---|
| モード選択・設定変更・戦闘スキップ | 変更復元型（restore） |
| 固定報酬付与（省略時旅立ち支援含む） | 結果保持型（hold、`processId=tutorial-reward-v1` で二重付与防止） |
| 乗車・出発・編成確定・敗北・完了 | 進行停止型（stop、保存成功まで次画面へ進めない） |

いずれも共通保存ステートマシン（`commitTransaction` 経由の
`commitSave`）を使用。戦闘途中状態は `tutorial.battleState` に
serialize して保存し、再読み込み時は最後の正常チェックポイント
（stage）から再開する。編成確定の保存失敗時は完了扱いにせず
編集画面に留まる。

## 3. 練習戦闘（3ターン成立の検証と練習調整）

カード名・コストはマスターデータで実在確認済み
（紙片の兵士 neu_u01/1、インクの一閃 neu_s01/1、ペン先の騎士 neu_u05/4、
木盾の番人 neu_u06/2・防壁、絵本の旅人スキル「ページをめくる」2マナ1ドロー）。

現行ルールでは指定の3ターン構成はそのまま成立しないため、
練習戦闘限定で以下を調整した（通常カード性能・敵性能・AIは不変）:

1. 敵HP6（仕様どおり暫定）。
2. 防壁（コスト2・HP3）は敵1Tマナ1では召喚できず、インクの一閃
   （2ダメージ）では突破できないため、練習戦闘限定で敵1Tマナ+1、
   防壁ユニットHPのみ2に調整。
3. 固定手札・固定ドロー: 初期手札
   [ペン先の騎士, 紙片の兵士, インクの一閃, 裏路地の衛兵]、
   マリガン補充=木盾の番人、2Tドロー=紙片の兵士（追加召喚・攻撃力2）、
   3Tドロー=小さな案内人、スキルドロー=インクの精霊。
   撃破計算: 2Tリーダー攻撃2 + 3T攻撃2+2 = 6 で敵HP6をちょうど撃破。
4. 敵固定行動: 1T防壁召喚、2T紙片の兵士召喚（阻害しない）、
   3T以降は攻撃可能ユニットでリーダー攻撃（放置時の敗北・再挑戦導線）。
5. エンジンへ `mulliganShuffle` オプションを追加（既定true=従来動作。
   練習戦闘のみfalseで交換カードを山札底へ戻しドロー順を固定）。

戦闘途中スキップは説明・制限のみ解除して戦闘継続。敗北時は
消費・ペナルティなしで再挑戦可能。

## 4. 固定報酬・デッキ入れ替え

- 候補「小さな配達人」(neu_u11) は初期デッキ・初期所持に含まれるため、
  未所持のNカード「積み木の兵士」(toy_u01) を採用。
  金貨10・絵本の欠片5・新規カード1枚を一度だけ付与。
  全省略モードにも同等支援を一度だけ付与（通常報酬・実績と区別）。
- 既存冒険中デッキ編集画面（C案）を再利用。推奨で「ページの嵐」
  (neu_s02) のマイナス強調 25→24、獲得カードのプラス強調 24→25、
  確定強調。25枚・所持・同一上限を検証し、初期保存デッキにも反映。

## 5. 素材

| 素材 | 状態 |
|---|---|
| はじまりの島マップ背景（提供） | `assets/tutorial/beginning_island_map.webp`、原本 `assets/tutorial/reference/beginning_island_map_source_20261224.png`、provisional、WebP化のみ |
| 行き先選択背景（提供） | `assets/tutorial/destination_select.webp`、原本 `assets/tutorial/reference/destination_select_source_20261224.png`、provisional、WebP化のみ |
| 案内方法選択モック／操作箇所強調イメージ | 参照のみ（UIで再現、素材化なし） |
| はじまりの島 戦闘背景 | **未提供・不足素材**。既存 `bg.open-book-battle` で仮実装（マニフェスト `tutorial.battle-bg` は pending、差し替え可能） |

マニフェスト登録: `src/data/assets.js` の `TUTORIAL_ASSETS` / `tutorialFile`。

## 6. 変更ファイル一覧（削除なし）

- 追加: `src/run/tutorial.js`, `tests/phase091-tutorial.test.mjs`,
  `scripts/browser-check-phase091.mjs`, `docs/PHASE09_1_REPORT.md`,
  `assets/tutorial/beginning_island_map.webp`,
  `assets/tutorial/destination_select.webp`,
  `assets/tutorial/reference/beginning_island_map_source_20261224.png`,
  `assets/tutorial/reference/destination_select_source_20261224.png`
- 変更: `index.html`（ビルド生成）, `scripts/build.mjs`（tutorial.js連結）,
  `src/data/assets.js`, `src/engine/engine.js`（mulliganShuffle）,
  `src/run/run.js`（状態補完・検証）, `src/ui/app.js`, `src/ui/style.css`
- dist: `dist/github-pages/index.html`,
  `dist/github-pages/assets/tutorial/*.webp`（2点）

通常攻略・オート・クエスト・カード性能・敵性能・報酬・AI難易度は未変更。

## 7. 検証結果

- 自動テスト全件: **658/658合格**（新規 `phase091-tutorial` 11件:
  3モード、状態遷移、報酬一度限り、デッキ25枚、セーブ復元、
  保存失敗（結果保持/変更復元）、既存セーブ非強制、固定手札・敵行動、
  リーダースキル）。
- 実ブラウザ新規 `scripts/browser-check-phase091.mjs`: **59/59合格**
  （基本通し、省略、機能のみ、途中スキップ、敗北・再挑戦、
  マップ/戦闘/報酬段階の再読み込み、既存セーブ非強制、
  PC1600x900・スマホ横844x390・キーボード、重なり/はみ出しassert）。
  スクリーンショット `screenshots/phase091-*.png`（各STEP）。
- 既存回帰: phase09 **35/35**、phase08 **12/12**、phase0671 **10/10**。
- 配布ビルド: `node scripts/build.mjs` 再生成、
  `node scripts/build-dist.mjs --out-dir=/tmp/phase091-dist-out` で
  dist 273ファイル生成・参照200確認、チュートリアル背景2点を含む。

## 8. 判断待ち・残課題

- 戦闘背景素材の提供（現在は既存絵本背景で仮実装）。
- 報酬カード「積み木の兵士」採用の可否（候補が初期所持のため代替）。
- 練習調整（敵1Tマナ+1・防壁HP2）の正式扱い。
- スマホ実機・Edge未確認（スマホ横844x390はheadless確認済み）。
- 公開は未実施。差分ZIP適用対象は Phase 09。
