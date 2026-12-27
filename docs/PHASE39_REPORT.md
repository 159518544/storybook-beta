# Phase 39 難易度選択UI・新難易度出現演出 報告書

- 基準: `workspace/storybook-museb-phase38/`（原本保持）
- 作業: `workspace/storybook-museb-phase39/`（独立コピー）
- 公開反映: **していない**（ユーザー承認待ち。Phase 38公開反映の並行作業には触れていない）
- ZIP: 作成していない

## 実装内容

### 難易度4種と準備中範囲
- Normal（既存ルート攻略・挑戦可能）／Hard／Expert／Lunatic を
  `src/data/growth.js` の `DIFFICULTIES` に定義。Hard以降は
  「最終ボス直接対決1戦（通常形態→覚醒形態を連続して攻略）」形式。
- **Hard・Expert・Lunatic は全て「準備中」**（`playable:false`）。
  ボス性能（HP・デッキ・覚醒条件）・初回クリア報酬・通常報酬が
  未確定のため、数値を独断で決めず出発不可とした。切符選択・情報表示は
  可能で、通常攻略・オート攻略・回想の旅ボタンは無効化される。
  playable化すれば検証・出発可否は自動で切り替わる構造。
- 島・星座・背景・ボス立ち絵は既存素材を共通利用（新規制作なし）。

### 出現・解放・選択状態（国ごと）
- 新規 `src/run/difficulty.js` が純粋ロジックを担い、
  `profile.difficultyProgress[country]` に
  出現（appeared）・解放（unlocked）・選択（selected）・窓位置
  （windowStart）・出現演出pending（pendingNew）・視聴済み（seenNew）を保存。
  出現状態と挑戦可能状態は分離管理。
- 出現: Normal・Hardは初期表示、ExpertはHard初回クリア後、
  LunaticはExpert初回クリア後。解放: 前難易度の初回クリア。
  出現・解放はクリア記録から導出して同期し、セーブ検証でも一致を要求
  （捏造した出現・未実装難易度のクリア記録は改変として拒否）。
- 初期表示（2枚窓）: 初回/Normalクリア=Normal・Hard、
  Hardクリア=Hard・Expert、Expertクリア=Expert・Lunatic、
  Lunaticクリア=前回選択維持。入室・国切替時に1回だけ適用。
- 旧セーブは Expert/Lunatic 統計と difficultyProgress を初期値補完
  （履歴は捏造しない）。セーブキー・既存ID・形式バージョンは不変。

### 切符UI
- 常に最大2枚表示のカルーセル。左右矢印ボタン、キーボード左右キー
  （切符フォーカス中）、横スワイプで移動。選択中切符に発光枠
  （白金アウトライン＋発光）。未出現切符は非表示。
- 切符素材: 提供シート（上段Expert青／下段Lunatic紫）を上下分割＋
  alphaトリミング＋既存切符2:1へ透明余白でサイズ統一（見切れなし、
  絵柄・色改変なし）。原本は
  `assets/cards/reference/phase39_ticket_sheet_source_20261225.png` に保持、
  マニフェスト `phase39_difficulty_tickets_20261225` に provisional 登録。
  難易度名・国名・クリア回数・鍵/準備中・NEWは全てUI表示（焼き込みなし）。
- 右情報欄（掲示板）に選択中難易度の状態・戦闘形式・解放条件・
  クリア回数を表示。

### 新難易度出現演出
- 初回クリア遷移時に `recordDifficultyFirstClear` が pendingNew を積み、
  初回クリア報酬と同一保存で確定する。リザルト画面の
  「新たな難易度が出現しました」表示は保存成功後にのみ行う
  （保存失敗時は表示せず、変更復元型で pending も残らない）。
- 世界選択入室時に約2秒のCSSアニメーション（動画なし）:
  切符が左へスライドし新切符が右側から出現、NEWバッジ、
  Expertは金・青白、Lunaticは紫・虹色の発光、解放条件を右情報欄に表示。
- 演出消費は共通保存基盤（commitSave／commitTransaction、変更復元型・
  processId冪等）経由で1回だけ。二重実行防止済み。
  演出省略設定（fx=skip／prefers-reduced-motion）ではアニメーションなしで
  NEW・解放条件のみ表示する。

## 検証
- 自動テスト **897/897合格**（新規Phase 39テスト9件:
  難易度定義・準備中、出現/解放分離、初期表示、選択・窓移動の国別保持、
  初回クリア出現pendingと二重防止、保存失敗時に演出しない、
  セーブ互換・旧セーブ補完・改変拒否、切符素材ハッシュ、UI文字列。
  既存テストの難易度一覧・素材一覧・版表示期待値を新仕様へ更新）
- 実ブラウザ **15/15合格**（`scripts/browser-check-phase39.mjs`:
  Phase 39表示、切符2枚表示、Expert/Lunatic未出現非表示、
  Hard準備中・出発不可、右情報欄、キーボード左右、矢印ボタン、
  スマホ横844×390スワイプ・横はみ出しなし、左右矢印の到達性、
  通常版に検証ロジックなし・dev版Phase 39、ページエラーなし）
  - 出現演出はHard準備中のため通常版では到達不可。Hard実装後を模し
    playable化した一時HTML＋Hard初回クリア済みセーブで
    Expert出現（窓Hard・Expert、NEW、解放条件、矢印で戻る）を確認した。
    一時HTMLは検証後に削除済み。
- 配布ビルド再生成済み（`dist/github-pages/` 409ファイル、
  index 2,478,655 bytes / dev 2,555,577 bytes、両方Phase 39表示、
  Expert/Lunatic切符WebP同梱、サブパス配信200確認）。
  旧GA4 ZIPは作業ディレクトリ内の一時出力先へ生成して削除し、
  `workspace/your_files/` の既存ZIPは変更していない
  （/tmp出力は容量不足で失敗したため出力先を変更）。

## 成果物
- 報告書: `docs/PHASE39_REPORT.md`（本書）
- スクリーンショット:
  - `screenshots/phase39-world-normal-hard.png`
  - `screenshots/phase39-world-hard-preparing.png`
  - `screenshots/phase39-world-expert-appear.png`（出現演出・模擬）
  - `screenshots/phase39-world-mobile.png`（スマホ横844×390）
- 加工スクリプト: `scripts/process-phase39-ticket-art.py`
- 検証スクリプト: `scripts/browser-check-phase39.mjs`

## 判断待ち
- 公開反映の承認
- Hard以降のボス性能（HP・デッキ・覚醒条件）・初回クリア報酬・
  通常報酬・オート/回想の扱いの正式決定（決定後に playable化して
  ボス直接対決1戦を実装する）
- Expert/Lunatic切符素材の正式採否（現在 provisional）
- Hard解放条件（現行: Normal初回クリア）の正式確認
