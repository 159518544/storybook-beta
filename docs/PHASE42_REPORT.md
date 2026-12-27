# Phase 42 報告書「難易度追加に伴う国別・チュートリアル表示の整合修正」

- 基準: `workspace/storybook-museb-phase41/`（公開済みPhase 41、原本保持・無変更）
- 作業: `workspace/storybook-museb-phase42/`（独立コピー）
- 公開反映: **していない**（ユーザー承認待ち。公開版・検証版ともPhase 41のまま）
- ZIP: 提出用ZIPは作成していない（配布ビルド生成時の旧GA4名ZIPは作業版内
  一時出力先 `.tmp-dist-out` へ分離して削除済み。`workspace/your_files/` の
  既存GA4 ZIP3点はSHA-256ハッシュ不変を確認）
- 変更範囲: 表示文言と表示判定のみ。カード性能・戦闘ルール・報酬・
  セーブ形式/キー/既存IDは一切変更していない。

## 1. 実装内容

### 1.1 難易度説明の国別生成

- `src/data/growth.js`: Hard/Expert/Lunatic の `description` を
  `最終ボス「{bossName}」との直接対決1戦…` の国別テンプレート化。
  特定国のボス名固定文をマスターから除去した。
- `src/run/difficulty.js`: `difficultyDescription(countryId, difficultyId)`
  を新設。`COUNTRIES.bossName` を展開し、その国で未実装
  （`isPlayableCountryDifficulty=false`）なら「現在は準備中です」を
  必ず含める。Normalは既存文のまま。`difficultyStatus().description`
  がこれを返すため、情報欄・選択通知の両方に反映される。
  - おもちゃHard: 「最終ボス『忘れられた人形の少女』との直接対決1戦…」
    （準備中表記なし・挑戦可能）
  - 魔法Hard: 「最終ボス『天才魔法少女』との直接対決1戦…現在は準備中です。」
  - Expert/Lunatic: 両国とも国別ボス名＋「現在は準備中です」（1回だけ）
  - 将来の国追加でも `bossName` 追加だけで正しく表示される。

### 1.2 時空の記憶書庫「星の足跡」Hard完成度表示

- `hardStarCompletionText(countryId, hard)` を新設。判定は
  `isPlayableCountryDifficulty`（マスター由来）で、国名ハードコード分岐なし。
  - おもちゃ（Hard実装済み・最終ボス直接対決1戦）:
    「Hard完成度：x / 1星（最終ボス直接対決）」
  - 魔法（Hard未実装）: 「Hard完成度：x / 全星数星（準備中）」
- `src/ui/app.js` の stars 章（通常表示・魔法見開き表示の両方）で使用。
  旧固定文「（Hard未実装）」は除去。

### 1.3 チュートリアル（はじまりの島）世界選択切符

- `tutorialTicketDifficulties()`（初期出現 `appearsAfter=null` の
  Normal・Hardの2枚のみ。Expert/Lunaticは出現条件どおり出さない）と
  `tutorialTicketState(difficultyId)`（選択中はNormalのみ、Hardはロック、
  通知文）を新設し、`src/ui/app.js` のチュートリアル切符生成で使用。
- Hard切符は「🔒 Hard／はじまりの島／Normal（練習）のみ」表示で、
  押すと「はじまりの島はNormal（練習）のみです。」と通知する
  （旧「Hardは未実装のため選択できません」は除去）。
- 既存レイアウト・操作・チュートリアル進行は不変。

### 1.4 同種の旧文言の点検と修正（難易度・Hard・準備中・未実装まわり）

点検で見つけた同種の不整合2点を同じ範囲（表示文言のみ）で修正した。

- Hard衣装 `doll-girl-hard`（`src/data/growth.js`）:
  「おもちゃの国Hard初回クリアで解放予定（Hard未実装）」→
  「…解放予定（衣装未制作）」、ロック理由も「衣装未制作のため入手不可」。
  解放状態・入手可否は不変（衣装未制作のため引き続き入手不可）。
- Hard記念切符 `memorial-toy-hard`（`src/data/ticket-office.js`）:
  条件文・説明文から「（Hard未実装）」「入手不可」を除去。
  条件（おもちゃHard初回攻略）自体は従来どおりで、達成すれば取得できる
  ことをテストで確認した。
- `src/` 内に「Hard未実装」「未実装のため選択」は残っていない。
- 意図的な仮値・未確定表示（排出率仮値、魔法リーダー仮名、衣装未制作、
  特殊冒険未実装等）は判断待ち事項のため変更していない。

### 1.5 Phase表示

- `BUILD_PHASE_LABEL` を `Phase 42` へ更新。既存テスト18ファイルの
  期待値も `Phase 42` へ更新した。

## 2. 変更ファイル

- `src/data/growth.js`（難易度説明テンプレート化、Hard衣装文言）
- `src/data/ticket-office.js`（Hard記念切符文言）
- `src/run/difficulty.js`（`difficultyDescription` /
  `hardStarCompletionText` / `tutorialTicketDifficulties` /
  `tutorialTicketState` 新設、`difficultyStatus` の説明生成）
- `src/run/run.js`（上記ヘルパーの再エクスポートのみ）
- `src/ui/app.js`（Phase 42表示、書庫Hard表示、チュートリアル切符）
- `tests/phase42-display-consistency.test.mjs`（新規・5件）
- 既存テスト18ファイル（Phase表示の期待値更新のみ）
- `scripts/browser-check-phase42.mjs`（新規）
- `index.html` / `dev.html` / `dist/github-pages/`（再生成）
- `screenshots/phase42-*.png`（7点）、本報告書

## 3. 検証結果

### 3.1 自動テスト

- `npm test`: **917/917合格**（Phase 41の912件＋新規5件）。
  - 新規回帰テスト: 国別難易度説明（toy/magic × hard/expert/lunatic・
    Normal不変・マスター固定文なし）、書庫Hard表示の判定材料、
    チュートリアル切符の対象難易度・選択/ロック/通知、
    Hard衣装・記念切符の文言整合と条件達成判定、
    セーブキー（`storybook-phase03-checkpoint` /
    `storybook-phase02-profile` / `storybook-phase02-run` /
    検証版 `storybook-dev11:*`）・形式・ID不変と旧セーブ往復。
  - 備考: 実行1回で既存の処理時間テスト
    （`phase053-deck-room`、上限2000msに対し2283ms）が並列実行の
    揺らぎで失敗したが、単独実行・全件再実行では合格した。
    本変更とは無関係のタイミング揺らぎ。

### 3.2 実ブラウザ検証

- `scripts/browser-check-phase42.mjs`: **17/17合格**（assert型）。
  - 世界選択: Phase 42表示、おもちゃHard説明（人形の少女・挑戦可能・
    出発可能）、魔法Hard説明（天才魔法少女・現在は準備中です・出発不可・
    選択通知も同文）。
  - 書庫「星の足跡」: おもちゃ「Hard完成度：0 / 1星（最終ボス直接対決）」
    で「Hard未実装」なし、魔法は「（準備中）」表示。
  - チュートリアル世界選択: 切符2枚（Normal・Hard）のみ、選択中は
    Normalのみ、Hardはロック表示、Hardクリックで
    「はじまりの島はNormal（練習）のみです。」通知、画面・選択維持。
  - スマホ横844×390: 横はみ出しなし、切符2枚・出発ボタンが画面内、
    切符同士の重なりなし。ページエラーなし。
- スクリーンショット: `screenshots/phase42-world-toy-hard.png` /
  `phase42-world-magic-hard.png` / `phase42-library-toy-stars.png` /
  `phase42-library-magic-stars.png` / `phase42-tutorial-destination.png` /
  `phase42-tutorial-hard-notice.png` / `phase42-tutorial-mobile.png`（7点）。

### 3.3 配布ビルド

- `index.html` 2,270,431 bytes / `dev.html` 2,343,210 bytes、
  両方Phase 42表示。通常版に検証専用ロジックなし
  （`storybook-dev11` はdev版のみ）。`build.mjs --check` 合格。
- `dist/github-pages/` 409ファイル、51,672,421 bytes。両方Phase 42表示、
  通常版に検証専用ロジックなし。サブパス検証は200応答。
- 旧GA4 ZIPは作業版内一時出力先（`.tmp-dist-out`）へ生成して削除し、
  `workspace/your_files/` の既存ZIP3点がハッシュ不変なことを確認した。

## 4. 変更していないもの

- カード性能・戦闘ルール・報酬（Hard報酬2倍含む）・敵性能・出現/解放条件。
- セーブ形式・localStorageキー・既存ID（国/難易度/カード/衣装/記念切符）。
- GA4計測・同意仕様、検証版の保存キー分離。
- 仮値・未確定表示（排出率、仮名、衣装未制作、Expert/Lunatic・魔法Hardの
  準備中状態そのもの）。
- 基準版 `workspace/storybook-museb-phase41/` は無変更。

## 5. 判断待ち・残課題

- **公開反映の承認のみ**（公開版・検証版ともPhase 41のまま未変更。
  承認後に差分適用検証と公開URL確認を行う）。
- 上記以外の新規判断待ちはない。既存の判断待ち（Hard初回固定報酬・衣装、
  Expert/Lunatic・魔法Hardの設計、難易度感等）は従来どおり。
