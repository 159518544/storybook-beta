# Phase 46 報告書：Phase 45公開後の表示整合点検・修正

基準：Phase 45（公開済み・原本保持 `workspace/storybook-museb-phase45/`）。
作業版：`workspace/storybook-museb-phase46/`（独立コピー）。
**公開反映は未実施**（公開版・検証版はPhase 45のまま。承認待ち）。

## 点検範囲

- 世界選択詳細（報酬タブ）に表示される `src/data/growth.js` の
  `COUNTRIES` rewards（両国）。
- 素材マニフェスト表記：`src/data/assets.js` の `use`／label と
  `assets/asset_manifest.json` の解放表記。
- `src/` 全体で「未制作／未実装／未解放／後日／名称未確定／準備中／
  出発不可／未決定」を検索し、現行仕様（Phase 44衣装・Phase 40/41
  おもちゃHard・Phase 26魔法の国解放）と矛盾するものだけを修正対象とした。
  特別切符・交換所限定・未公開の国などの正当な「未実装／未制作」表記、
  Expert／Lunatic／魔法Hardの「準備中」、衣装の仮名・入手未決定は
  未確定仕様としてそのまま維持した。

## 修正点（表示文言・マニフェスト表記のみ）

### おもちゃの国（`COUNTRIES` rewards）

- 難易度別報酬 before：
  「Normal：既存の報酬抽選表。Hard：最終ボス直接対決1戦（報酬は
  Normal最終ボス報酬の2倍。初回固定報酬・衣装は後日）。
  Expert／Lunatic：準備中」
- 難易度別報酬 after：
  「Normal：既存の報酬抽選表。Hard：最終ボス直接対決1戦（報酬は
  Normal最終ボス報酬の2倍。初回完全手動クリアで限定衣装解放、
  衣装以外の初回固定報酬は未決定）。Expert／Lunatic：準備中」
  （衣装以外のHard初回固定報酬の有無は未決定のため断定していない）
- 限定衣装 before：「限定衣装：Hard初回攻略報酬予定（未制作・名称未確定）」
- 限定衣装 after：「限定衣装：Hard初回完全手動クリア
  「黒薔薇のドレス（仮）」／Expert（準備中）初回完全手動クリア
  「桜の振袖（仮）」。その他5種は入手方法未決定」

### 魔法の国（`COUNTRIES` rewards）

- 限定衣装 before：「限定衣装：未制作・名称未確定」
- 限定衣装 after：「限定衣装：天才魔法少女の衣装8種は入手方法未決定
  （名称は仮名）」
- 難易度別報酬「Hard以降：最終ボス直接対決1戦（準備中・報酬未確定）」は
  現行仕様どおりのため不変。

### 素材マニフェスト（`src/data/assets.js`）

- `ticket.hard` use before：「難易度選択 Hard（未実装・出発不可）」
  → after：「難易度選択 Hard」（おもちゃの国Hardは挑戦可能）
- `world.magic` use before：「世界選択・魔法の国（未解放）」
  → after：「世界選択・魔法の国（おもちゃの国Normalクリアで解放）」
  （隣接コメント「通常出発は未解放のまま」も「Phase 26で通常出発可能」
  へ更新）
- `ticket.expert`／`ticket.lunatic` の「準備中・出発不可」は維持。

### 素材マニフェスト（`assets/asset_manifest.json`）

- Expert衣装 unlock before：
  「おもちゃの国Expert初回完全手動クリア報酬（Expert未実装）」
  → after：「おもちゃの国Expert初回完全手動クリア報酬（Expertは準備中）」
  （表示側の「準備中」表記と統一）

### Phase表示

- `BUILD_PHASE_LABEL` を Phase 45 → Phase 46 へ更新。
  既存テスト22ファイルのPhase表示期待値も更新。

## 変更していないもの

- カード性能・報酬数値（Hard報酬2倍含む）・解放条件・衣装の入手方法・
  セーブ形式・localStorageキー・既存IDは不変。
- 衣装名は仮名のまま。入手未決定13種（人形5＋天才魔法少女8）は
  未決定と明記し、入手方法を捏造していない。
- Expert／Lunatic／魔法Hardの実装は行っていない（準備中のまま）。
- ZIP提出物は作成していない。

## 検証結果

- 自動テスト：**947/947合格**（Phase 45時点942件＋新規5件）。
  - 新規 `tests/phase46-display-consistency.test.mjs` 5件：両国rewardsに
    旧表記がないこと、おもちゃ文言が衣装マスター（Hard／Expert衣装名・
    入手未決定5種）と一致すること、魔法文言が入手未決定8種・Hard以降
    準備中と一致すること（未決定合計13種）、マニフェスト表記
    （ticket.hard／world.magic／Expert・Lunatic準備中維持／
    asset_manifest.json）が現行仕様と矛盾しないこと、Phase 46表示・
    セーブキー不変。衣装名・未決定種数はマスターから導出する汎用形。
- 実ブラウザ検証 `scripts/browser-check-phase46.mjs`：**10/10合格**
  （assert型）。
  - Phase 46表示、通常版に検証ロジック・有効化コードなし、通常版に
    旧表記なし。
  - 世界選択詳細・報酬タブ：おもちゃの国で黒薔薇のドレス（仮）／
    桜の振袖（仮）・Expert準備中・その他5種未決定・報酬2倍・
    衣装以外未決定を表示。魔法の国へ切替えて衣装8種入手方法未決定
    （仮名）・Hard以降準備中を表示。
  - スマホ横844×390で報酬文言表示・横スクロールなし、ページエラーなし。
- 配布ビルド再生成済み：`dist/github-pages/` 424ファイル、
  index／dev両方にPhase 46表示。indexには `storybook-dev11` なし。
  旧GA4 ZIP3点は作業版内一時出力先（`.tmp-dist-out`、生成後削除）へ
  `--out-dir=` 形式で出力し、`workspace/your_files/` の既存ZIP3点の
  SHA-256不変を確認。
- スクリーンショット（`screenshots/`）：
  `phase46-world-toy-rewards.png`、`phase46-world-magic-rewards.png`、
  `phase46-world-toy-rewards-mobile.png`。
  報酬タブ本文は掲示板内でスクロール可能（既存仕様）で、文言は
  掲示板幅に収まる長さへ調整済み。

## 判断待ち

- 公開版への反映承認（今回は未実施）。反映すると世界選択詳細の
  報酬・衣装文言が現行仕様どおりの表示になる。通常版・検証版とも
  Phase 46表示になる。
- Hard初回固定報酬（衣装以外）の有無・内容、入手方法未決定13種の
  入手内容、衣装の正式名・正式採否（継続）。
