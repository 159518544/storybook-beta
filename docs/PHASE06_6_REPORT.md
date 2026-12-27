# Phase 06.6 個別ストーリー・イベントCG＋公開版不具合修正2件 報告書

基準: Phase 06.5（公開中、原本保持）。作業版: `workspace/storybook-museb-phase06.6/`。
**公開反映は未実施。** ユーザーの明示承認後にのみ公開する。

## 1. 個別ストーリー・イベントCG

- 人形の少女の個別ストーリー全10話（Rank10ごと、順番閲覧）を実装。
  既に高Rankでも第1話から閲覧可能。正式会話本文は提供文面をそのまま
  `src/data/story-masters.js` にデータ化（地の文=narration、括弧書き=
  direction、台詞は一字一句不変）。旧名・訪問者の正体は表示に含めない。
- 共通ノベルシステム: 背景切替、立ち絵・表情・衣装切替、話者名、
  テキスト順次表示、クリック/タップ/キーボード進行、BGM・SE、
  フェード・フィルター（回想/夜間/星明かり）、待機、イベントCG表示
  （CG時は立ち絵非表示）、会話ログ、オート再生、スキップ、UI非表示、
  Esc終了、中断位置の保存・再開。本文と演出命令はデータ管理で
  ロジックと分離し、任意行で背景・表情・CG・衣装・BGMを指定可能。
- イベントCG5枚（Rank20/40/60/80/100）と談話室背景は提供完成画像を
  無加工で使用（16:9維持）。原本は `assets/story/reference/` に保持し、
  `assets/asset_manifest.json` に素材ID・SHA-256・provisionalを登録。
- 名前変更: 第3話読了で表示名「人形の少女」→「ルディア」を全体反映。
  内部ID・Lv・好感度・デッキ・セーブは維持。再閲覧時はその時点の話者名。
- 衣装解放: Rank50＋第5話読了=「花咲くお出かけ日和」（仮称）、
  Rank100＋第10話読了=「星巡りの衣装」。Phase 06.5のRank到達のみ解放
  から条件変更し、既に解放済みの旧セーブは剥奪しない。外見のみ。
  ストーリー中は場面に応じて衣装を一時固定し、終了後は設定衣装へ戻る。
- 思い出のアルバム（休憩室「思い出」）: 全10話一覧、未解放・未読・
  読了済み区別、解放条件表示、未解放の題名・内容・CGは非公開、
  再閲覧で報酬・好感度の重複なし。初回読了好感度+20（既存仕様）。
- 時計CGギャラリー: 境界駅の大時計クリックで開く（逆回転演出維持）。
  個別ストーリーCG／日常イベントCG分類、解放済みサムネイル・全画面
  鑑賞、未解放はプレースホルダー、アルバムと解放フラグ共有。
  日常CGは条件指定後に追加（今回は登録なし・準備中表示）。

### 不足背景一覧（独断制作なし、既存背景で代替）

| 場面 | 代替 |
|---|---|
| 第5話 個人休憩室 | 既存 `assets/backgrounds/traveler_room_v1.png` |
| 第5話 境界駅・ホーム | 既存 `assets/backgrounds/boundary_station_v1.png` |
| 第6話 おもちゃの国 | 既存 `assets/toy-country-bg.webp` |
| 回想・夜間・星明かり | 談話室背景＋フィルター演出 |

## 2. 追加修正① BGM重複再生

- 原因: `createAudioManager` の700msクロスフェード中に別BGMへ切替わると
  `stopFade()` がタイマーのみ解除し、旧フェードアウト対象Audioが
  破棄されず流れ続けた。停止・ミュートでも古いBGMが残った。
- 修正（`src/session/audio.js`）:
  - 再生中・フェードアウト中のBGMを `bgmEntries` で一元管理。
  - 連続切替時は前回フェードアウト中の旧Audioを即時停止・破棄。
  - `stopFade()` はフェードアウト中エントリも破棄。停止は全BGM破棄。
  - ミュート・音量変更・非表示時一時停止を全BGMへ適用
    （復帰時は現行BGMのみ再開）。
  - `bgmForScene()` に `rundeck` を追加し、冒険中デッキ編集では
    冒険用BGM（bgm_map_toy）を維持。
- 検証: 連続切替（通常→ボス→覚醒相当）、停止、ミュート、非表示/復帰、
  rundeckの回帰テストを追加（`tests/phase066-fixes.test.mjs`）。

## 3. 追加修正② 冒険中デッキ変更の引継ぎ

- 原因: `applyExchange()` / `applyExchangeDeckEdit()` /
  `bossPrepDeckEdit()` が `run.deck` のみ更新し、帰還時に保存デッキへ
  上書きしない旧仕様のため、次回攻略・再挑戦で元の保存デッキに戻った。
- 修正（`src/run/run.js`, `src/ui/app.js`）:
  - 確定時に `syncRunDeckToSavedDeck()` で出発時の保存デッキ
    （`run.growthSnapshot.deckId`）にも反映。次回攻略へ引き継ぐ。
  - 他の保存デッキ・リーダー・デッキ名・世界法則・代表カードは不変。
  - キャンセル時（確定APIを通らない変更）は反映なし。
  - 所持枚数・25枚・同一3枚制限は既存検証を維持。
  - 保存失敗時は冒険デッキと保存デッキの両方をロールバック
    （UI側で profile スナップショットも復元）。
  - 冒険中限定の強化・祝福・呪いは引き継がない（帰還時に消去）。
  - 旧仕様の説明文・コメント・テストを新仕様へ更新。
- 検証: ボス前編集→撤退帰還→セーブ往復→次回出発デッキ反映、
  他デッキ・名前・法則不変、祝福/呪い不引継ぎのテストを追加。
  既存の報酬編集・ボス前編集・帰還テストも新仕様へ更新。

## 4. セーブ互換

- localStorageキー・スキーマv2・既存ID不変。
- 追加項目 `profile.storyProgress`（CG解放・中断位置）は初期値補完。
  読了状態の正本は既存 `profile.affectionEvents[].stories`。
- Rankと解放・読了状態は分離。改変セーブ（未知CG・未知ストーリー等）は拒否。
- 戦闘・育成バランス、カード性能、報酬数値は未変更。

## 5. 検証結果

- 自動テスト: 560/560合格（新規: phase066 7件、phase066-fixes 4件。
  既存テストは新仕様に合わせて更新）。
- 実ブラウザ（playwright-core）:
  - Phase 06.6新規 21/21（時計ギャラリー、アルバム、ノベル進行・ログ・
    UI非表示・中断再開・スキップ読了、CG①表示、名前変更、衣装解放、
    スマホ横844×390はみ出しなし、Esc）。
  - 回帰 Phase 06.4 34/34、Phase 06.5 29/29。
- スクリーンショット: `screenshots/phase066-*.png`（8点）。

## 6. 変更ファイル一覧（基準Phase 06.5比）

- 新規: `src/data/story-masters.js`, `src/run/story.js`,
  `assets/story/`（表示6点＋原本6点）, `tests/phase066.test.mjs`,
  `tests/phase066-fixes.test.mjs`, `scripts/browser-check-phase066.mjs`,
  `docs/PHASE06_6_REPORT.md`
- 変更: `index.html`, `assets/asset_manifest.json`, `scripts/build.mjs`,
  `scripts/browser-check-phase065.mjs`, `src/data/affection-masters.js`,
  `src/data/assets.js`, `src/data/growth.js`, `src/run/affection.js`,
  `src/run/run.js`, `src/session/audio.js`, `src/ui/app.js`,
  `src/ui/style.css`, `tests/phase033c-deck-room.test.mjs`,
  `tests/phase054-run-deck.test.mjs`, `tests/phase062.test.mjs`,
  `tests/phase063-affection.test.mjs`, `tests/phase064.test.mjs`,
  `tests/phase065.test.mjs`
- 削除: なし

## 7. 差分ZIP・適用検証

- 開発用: `workspace/your_files/storybook-phase066-source-patch.zip`
- 公開用: `workspace/your_files/storybook-phase066-github-pages-patch.zip`
  （index.html＋assets/story表示画像6点）
- 適用対象: Phase 06.5（index.html SHA-256
  `cc14b83850e5ed717502e327a1abf0589cdbd60c7fb61b777cea52a2cb56a226`）
- 適用後 index.html SHA-256:
  `1c2e142eafc0f13bddf57fd8f088cb93e79daceb11727cbe1a079b7cd62b764b`
- 基準コピーへ差分ZIPを適用し、indexハッシュ一致と自動テスト再合格を
  確認済み（結果は提出報告に記載）。

## 8. 未対応・判断待ち

- 日常イベントCG（条件・素材指定後）。
- 不足背景の正式素材（上表の代替を継続）。
- 衣装名「花咲くお出かけ日和」は仮称、素材はprovisional。
- スマホ実機・Edge確認は未実施。
