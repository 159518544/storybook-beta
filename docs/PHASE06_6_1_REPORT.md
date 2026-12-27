# Phase 06.6.1 報告書

ノベル画面UI調整＋BGM追加検証＋変身効果セーブ復元エラー修正。
基準 Phase 06.6（原本保持）、作業版 `workspace/storybook-museb-phase06.6.1/`。
**公開反映はしていない。**

## 1. ノベル画面UI調整

### 立ち絵を真ん中に
- `.novel-standee` を右寄り（`right:9%`）から中央配置
  （`left:50%; transform:translateX(-50%)`）へ変更。
  単一ルールのため全話・全衣装・全表情に共通適用。
- `z-index:2`（テキストウィンドウ・タイトル・操作ボタンより背面）と
  `pointer-events:none` を維持し、情報・操作を妨げない。
- CG表示時は従来通り立ち絵非表示（実ブラウザで確認）。

### 文字のタッチを共通化
- 原因: ノベルCSSが未定義変数 `--font-ui` / `--font-title` を参照して
  おり、本文は継承フォント、タイトルは汎用serifへ落ちてタッチが
  ばらついていた。
- Phase 05.9共通デザイントークンへ統一:
  - タイトル・話者名・ログ話者名: `--sb-font-serif`
    （Noto Serif JP系、太さ700、字間.04em）
  - 本文・地の文・操作ボタン・ログ・読了パネル: `--sb-font-sans`
    （Noto Sans JP系、太さ500）
  - 文字色: `--sb-ink`（地の文のみ `--sb-ink-dim`、斜体廃止）
  - 枠・背景: `--sb-navy` / `--sb-navy-2` / `--sb-purple` /
    `--sb-gold-soft`（濃紺・深紫・アンティークゴールド）
  - 影: 全要素共通 `0 1px 2px rgba(0,0,10,.65)`
    （ボタンはグローバルbutton指定で影なしになっていたため明示）
- 台詞本文・ストーリーロジック・解放条件・セーブ形式・戦闘・
  バランスは変更なし。
- 既知事項（今回の変更範囲外）: 絆パネル・アルバム行・CGギャラリー
  見出しにも未定義変数 `--font-ui` / `--font-title` / `--font-display`
  の参照が残る。ノベル画面外のため今回は触れていない。

## 2. A. BGM追加検証

- 構造確認: `createAudioManager` の生成は app.js 内の1箇所のみ。
  `new Audio` は `src/session/audio.js` 内のみで、ノベルシステムも
  同じマネージャを共用（開始時 `audioManager.setBgm('bgm_facility')`、
  画面遷移は render 内 `syncBgm()` で一元同期）。SEも共通 `playSe`。
- 自動テスト化（`tests/phase0661-bgm.test.mjs`、4件）:
  - 構造: マネージャ単一・`new Audio` の所在・ノベル共用をassert
  - ストーリー開始・回想場面切替・中断・再開・スキップ終了・帰還の
    高速遷移で再生中は最大2曲（現行＋フェードアウト中）、
    クロスフェード完了後は1曲、停止後は0曲
  - オート攻略10周相当（世界選択→マップ→通常/強敵/中ボス/最終ボス/
    覚醒→結果→駅、ボス前・冒険中デッキ編集含む）の高速遷移でも
    同条件を満たし、ミュートが勝手に解除されず全BGM音量0を維持。
    ミュート解除は明示操作のみで再開後も1曲
  - 非表示一時停止→復帰でも現行1曲のみ
- 結果: 重複再生・停止漏れ・ミュート解除は発生せず。修正不要だった。

## 3. B. 変身効果によるセーブ復元エラー修正

- 再現: 正規デッキで紙片の兵士（Lv5）を召喚し人形遣いの魔女で
  防壁人形へ変身→戦闘途中セーブ→復元で
  `invalid saved state: card conservation violated for side 0` を再現。
- 原因: 変身でデッキ由来カードがトークン化して消滅するが、
  消滅台帳にレベル・デッキ由来情報がなく、保存時のカード保存則
  （枚数・レベル）検証に元カードが数えられていなかった。
- 修正（`src/engine/engine.js`）:
  - 変身時に台帳へ元カードの `cardId`・`level`・`deckOrigin`・
    `generated` を記録。
  - 保存則検証で、デッキ由来の変身消滅カードを枚数・レベル両方に
    数える。台帳の新フィールドは型・範囲検証を追加。
  - 旧セーブ救済: 台帳にレベル・由来がない既存セーブは、不足分と
    一致する変身記録の範囲でのみ割り当てて復元し、以後は新形式で
    保存する。不足と一致しない記録は救済に使わない（改変対策維持）。
  - トークン／生成ユニットの変身は保存則に数えない
    （台帳をトークン由来に改変したセーブは拒否されることをテスト）。
- 他の消滅系効果の確認（同種の検証漏れなし）:
  - 犠牲・確定破壊・同時破壊: HP0→破壊処理でデッキ由来は墓地へ
    登録されるため保存則に含まれる。犠牲・確定破壊で実測確認。
  - 人形合成・敵専用人形合成: 素材は小型人形トークンのみで
    デッキ由来カードは消滅しない。合成で実測確認。
  - バウンス: デッキ由来は手札／燃焼へ、トークンのみ消滅。
    バウンスで実測確認。
- 回帰テスト: `tests/phase0661-transform-save.test.mjs`（7件）。
  変身台帳記録、戦闘途中セーブ→復元の状態一致、旧セーブ救済、
  トークン変身の非計上、犠牲・確定破壊・バウンス・人形合成の
  セーブ復元。
- セーブ互換: キー・スキーマv2・既存ID不変。台帳への任意フィールド
  追加のみで、旧セーブは救済経路で復元可能。

## 4. 検証結果

- 自動テスト **573/573合格**（06.6時点560件＋新規13件:
  ノベルUI 2件、BGM 4件、変身セーブ7件）。
- 実ブラウザ Phase 06.6.1新規 **11/11合格**
  （`scripts/browser-check-phase0661.mjs`）:
  第1話で立ち絵中心ずれ2%未満、立ち絵・テキスト枠・タイトル・
  ボタンが枠内、ボタン到達可能、タイトル・話者名の明朝共通、
  本文・ボタンのゴシック共通、文字色・影の一致、CG①で立ち絵
  非表示、スマホ横844×390で中央・はみ出しなし、Esc、エラーなし。
- 既存回帰: Phase 06.6実ブラウザ **21/21合格**。
- 配布ビルド再生成済み（`scripts/build-dist.mjs`、
  `--out-dir` 明示で既存提出物は上書きしていない）。
  dist 267ファイル、ストーリー素材6点はWebP化されて含まれ、
  dist index内に第1話本文・中央配置CSS・変身台帳修正が
  含まれることを検索で確認。サブパス配信検証200。
- 未実施: スマホ実機・Edge確認。

## 5. スクリーンショット

- 変更前: `screenshots/phase0661-before-novel-ep1-1600x900.png`
  （Phase 06.6の第1話、立ち絵右寄り）
- 変更後: `screenshots/phase0661-after-novel-ep1-1600x900.png`
  （立ち絵中央、話者名・本文・ボタン文字タッチ統一）
- CG①: `screenshots/phase0661-after-novel-cg1-1600x900.png`
- スマホ横: `screenshots/phase0661-after-novel-mobile-844x390.png`

## 6. 変更ファイル・差分ZIP

- 変更: `index.html`（再ビルド）、`src/ui/style.css`、
  `src/engine/engine.js`
- 新規: `tests/phase0661-novel-ui.test.mjs`、
  `tests/phase0661-bgm.test.mjs`、
  `tests/phase0661-transform-save.test.mjs`、
  `scripts/browser-check-phase0661.mjs`、
  `docs/PHASE06_6_1_REPORT.md`
- 削除: なし
- 開発用差分: `workspace/your_files/storybook-phase0661-source-patch.zip`
- 公開用差分: `workspace/your_files/storybook-phase0661-github-pages-patch.zip`
  （distのindex.htmlのみ。新規素材なし。Phase 06.6公開用差分の適用後に
  上書きする想定）
- 適用対象: Phase 06.6
  （index.html SHA-256
  `1c2e142eafc0f13bddf57fd8f088cb93e79daceb11727cbe1a079b7cd62b764b`）
- 適用後 index.html SHA-256:
  `bf8836f47b49bbc3dfaea66716b50a2caa2280c6a475aad8fcace60eaded58c1`
- dist index.html SHA-256（WebP参照置換・公開フラグ込み）:
  `b5f5e7ca0b9e71389062be11da7c87b290f0a602d104418cd82cf1978bafdc89`
- 基準Phase 06.6コピーへ差分ZIPを適用し、indexハッシュ一致と
  新規テスト再合格を確認（結果は提出報告に記載）。
