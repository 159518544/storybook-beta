# Phase 45 報告書：検証版で未解放衣装も着せ替え可能化

基準：Phase 44（公開済み・原本保持）。作業版：`workspace/storybook-museb-phase45/`。
**公開反映は未実施**（公開版・検証版はPhase 44のまま）。

## 指示内容（2026-12-26 11:34 JST）

- 検証用の物（未解放衣装）は衣装一覧で着せ替えできるようにしてほしい。
  どんな感じか確認したい。

## 実装内容

- 検証版（`dev.html`）では、未解放衣装（入手方法未決定13種・Expert報酬
  「桜の振袖」・絆Rank衣装など、人形の少女・天才魔法少女とも）も
  衣装コレクションで立ち絵と衣装名を表示し、「（検証用・未解放）」と
  入手条件を併記する。試着（鏡プレビュー）・着せ替え確定・全身鏡鑑賞・
  休憩室／戦闘等の立ち絵表示反映まで可能。
- 着せ替えしても**解放済み扱いにはしない**（`unlockedOutfits` は不変）。
  選択状態（`selectedOutfit`）だけが検証セーブに保存され、再読み込み後も
  保持される。
- 通常版は現行維持：未解放衣装は「？」表示・「未解放衣装」表記・使用拒否。
- 有効化コードは `src/ui/app.js` の `__DEV_ONLY__` マーカー内にのみ置き、
  通常ビルド（`index.html`）からは除去される。通常版には
  `allowLockedOutfitSelection: true`・「検証用・未解放」・
  `storybook-dev11` のいずれも含まれないことを自動テストと
  実ブラウザ検証で確認した。
- 保存・検証はopts方式：`selectOutfit`／`validateProfileData`／
  `serializeProfile`・`deserializeProfile`／`serializeCheckpoint`・
  `deserializeCheckpoint`／`writeCheckpoint`・`readCheckpoint`／
  `prepareResume` が `opts.allowLockedOutfitSelection` を受け取り、
  検証版の全保存経路（自動保存・再読み込み・JSON書き出し／読み込み・
  緊急保存・報酬／保存失敗時の書き出し）から渡す。通常版はopts空。
  - 検証opts時も `unlockedOutfits` の厳格検証は不変で、未決定・Expert
    衣装の「解放済み」偽装や別リーダー衣装の選択は拒否する。
  - 通常版検証では未解放衣装選択状態のセーブを拒否するため、検証版
    セーブを通常版へ移行することはできない。
- 検証専用保存キー `storybook-dev11:*` は維持。検証版で着せ替えても
  通常キーのセーブには書かれないことを実ブラウザで確認した。
- 表示を `Phase 45` に更新。

## セーブ互換

- localStorageキー・既存ID・セーブ形式は不変。既存セーブはそのまま
  読み込め、既解放衣装の剥奪なし。
- 保存失敗時の動作は既存の共通保存基盤（変更復元型）のまま。
  着せ替え確定は従来どおり `commitSave` 経由で、保存成功時のみ確定する。

## 検証結果

- 自動テスト：**942/942合格**（Phase 44時点936件＋新規6件）。
  - 新規 `tests/phase45-dev-outfit-preview.test.mjs` 6件：検証optsでの
    未決定・Expert・魔法衣装の選択（解放しない）、optsなしでの拒否、
    選択状態のプロフィール／チェックポイント／ストレージ／復帰準備
    往復、通常版検証での拒否、検証optsでも解放偽装・別リーダー選択の
    拒否、UI有効化が `__DEV_ONLY__` 内のみであること。
  - 既存テストのPhase表示期待値をPhase 45へ更新。
- 実ブラウザ検証 `scripts/browser-check-phase45.mjs`：**15/15合格**。
  - Phase 45表示、通常版に検証ロジック・有効化コードなし、検証版に
    有効化コードあり。
  - 検証版・人形の少女：衣装一覧11種すべて立ち絵表示・？なし、
    未解放名＋検証用ラベル＋入手条件表示、Expert衣装の試着・確定・
    立ち絵反映（解放済みにならない）、再読み込み保持・通常セーブ不変、
    戦闘画面の味方リーダーへ桜の振袖が反映。
  - 検証版・天才魔法少女：衣装一覧9種すべて立ち絵表示、紫の魔女衣装へ
    着せ替え・立ち絵反映。
  - 通常版：未解放9種が？表示のまま、Expert衣装を使用拒否。
  - スマホ横844×390で検証版衣装一覧11種・横スクロールなし、
    ページエラーなし。
- 配布ビルド再生成済み：`dist/github-pages/` 424ファイル、
  index／dev両方にPhase 45表示。indexには検証有効化コード・
  `storybook-dev11` なし、devにはあり。旧GA4 ZIP3点は作業版内一時
  出力先（`.tmp-dist-out`、生成後削除）へ出力し、
  `workspace/your_files/` の既存ZIP3点のSHA-256不変を確認。
  ZIP提出物は作成していない。
- スクリーンショット（`screenshots/`）：
  `phase45-dev-costume-list.png`、`phase45-dev-expert-preview.png`、
  `phase45-dev-rest-room-expert-outfit.png`、
  `phase45-dev-battle-expert-outfit.png`、
  `phase45-dev-magic-costume-list.png`、
  `phase45-normal-costume-list.png`、
  `phase45-dev-costume-list-mobile.png`。

## 変更していないもの

- 衣装の解放条件・入手方法・正式名、カード性能・報酬・難易度仕様は不変。
- 検証版「全解放」の範囲（未決定・Expert衣装を含まない）は不変。
  今回は解放ではなく着せ替え確認のみを可能にした。
- Expert／Lunatic／魔法Hardの実装は行っていない。

## 判断待ち

- 公開版への反映承認（今回は未実施）。反映すると検証版（dev.html）で
  未解放衣装の着せ替え確認ができるようになる。通常版の見た目・仕様は
  変わらない。
- 入手方法未決定13種の入手内容、衣装15種の正式名・正式採否（継続）。
