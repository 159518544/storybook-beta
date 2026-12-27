# Phase 44 報告書：人形の少女・天才魔法少女 着せ替え追加

基準：Phase 43（公開済み・原本保持）。作業版：`workspace/storybook-museb-phase44/`。
**公開反映は未実施**（公開版・検証版はPhase 43のまま）。

## 指示内容（2026-12-26 11:10／11:13 JST）

- 提供素材計7枚を人形の少女の着せ替えとして新規採用。
  1枚目（シート1）真ん中＝Hard報酬、2枚目（シート2）左＝Expert報酬。
  他の立ち絵も着せ替え用として実装し、入手内容は後で決定。
- 天才少女（魔法リーダー）の着せ替えも追加。シート3枚計9体のうち
  2枚目左（黒紫魔法衣装）は実装済みのため除外し、残り8枚を実装。
  入手内容は後で決定。

## 割り当て（衣装名は見た目からの仮名・全てprovisional）

### 人形の少女（7種）

| 素材 | 位置 | 衣装ID | 仮名 | 入手方法 |
|---|---|---|---|---|
| シート1 `image-02ea7759.png` | 左（水色マリン） | `doll-girl-marine-light` | 潮風のマリンドレス（仮） | 未決定（当面入手不可） |
| シート1 | 中央（黒赤ローズ） | `doll-girl-hard` | 黒薔薇のドレス（仮） | **おもちゃの国Hard初回完全手動クリア報酬** |
| シート1 | 右（ピンクうさ耳） | `doll-girl-bunny` | うさ耳ピンクドレス（仮） | 未決定（当面入手不可） |
| シート2 `image-85b8896e.png` | 左（桜着物） | `doll-girl-expert` | 桜の振袖（仮） | **おもちゃの国Expert初回完全手動クリア報酬**（Expert未実装のため現時点では入手不可表示） |
| シート2 | 中央（薔薇メイド） | `doll-girl-maid-rose` | 薔薇メイド衣装（仮） | 未決定（当面入手不可） |
| シート2 | 右（紫パジャマ） | `doll-girl-pajama` | 星月パジャマ（仮） | 未決定（当面入手不可） |
| 単体 `image-17877179.png` | 紺白マリン・ツインテール | `doll-girl-marine-navy` | 紺碧マリンドレス（仮） | 未決定（当面入手不可） |

### 天才魔法少女（8種、全て入手方法未決定・当面入手不可）

| 素材 | 位置 | 衣装ID | 仮名 |
|---|---|---|---|
| シート1 `image-50e02257.png` | 左（白衣錬金術） | `magic-girl-alchemist` | 白衣の錬金術師（仮） |
| シート1 | 中央（緑ドレス） | `magic-girl-green-dress` | 翠のドレス（仮） |
| シート1 | 右（紫魔女） | `magic-girl-witch` | 紫の魔女衣装（仮） |
| シート2 `image-6bc0039b.png` | 左（黒紫魔法衣装） | — | **実装済みのため除外** |
| シート2 | 中央（ベレー帽私服） | `magic-girl-beret` | ベレー帽の私服（仮） |
| シート2 | 右（白金衣装） | `magic-girl-white-gold` | 白金の衣装（仮） |
| シート3 `image-262fe5ad.png` | 左（水着） | `magic-girl-swimsuit` | 水着（仮） |
| シート3 | 中央（バニー帽子燕尾） | `magic-girl-bunny-tailcoat` | バニー帽子の燕尾服（仮） |
| シート3 | 右（エプロン料理） | `magic-girl-apron` | 料理エプロン（仮） |

## 素材処理

- 提供素材はすべて透過済みRGBAだったため、白背景除去は行わず
  分割＋alphaトリミングのみ。絵柄・色は改変なし。
  - 人形シート：3等分＋alphaトリミング（単体はalphaトリミングのみ）。
  - 魔法シート：単純3等分では隣の衣装の断片が入るシートがあったため、
    3体の間の余白（alphaなし列）の中央で分割。
- 原本6点を `assets/characters/source/` に無加工保持
  （`phase44_doll_outfits_*_source_20261226.png` 3点、
  `phase44_magic_outfits_*_source_20261226.png` 3点）。
- `assets/asset_manifest.json` に `phase44_doll_outfits_20261226` と
  `phase44_magic_outfits_20261226` としてprovisional登録
  （割り当て・cropBox・サイズ・SHA-256・解放条件を含む）。
- 切り出しスクリプト：`scripts/process-phase44-outfits.py`、
  `scripts/process-phase44-magic-outfits.py`。
- 切り出し画像を目視確認し、隣のキャラの混入がないことを確認済み。

## 実装内容

- 既存衣装基盤（`src/data/growth.js` の `OUTFITS`）へ15種追加。
  - Hard／Expert衣装は `unlockCondition: { type: 'difficulty-clear',
    countryId: 'toy', difficulty: 'hard' | 'expert' }` の汎用メタデータ。
  - 入手方法未決定13種（人形5＋魔法8）は `unlockPending: true`、
    一覧では未解放表示（？シルエット＋「入手方法は未決定（後日決定）」）、
    選択すると「未解放の衣装は使用できません」と拒否される。
  - Expert衣装は「おもちゃの国Expert初回完全手動クリアで解放
    （Expertは準備中）」と表示され、現時点では入手不可。
- `src/run/run.js`
  - `outfitUnlockConditionSatisfied`／`syncDifficultyRewardOutfits` を新設。
    衣装マスターの条件で汎用判定し、国・難易度別完全手動クリア記録
    （`countryProgress.clears >= 1`）で解放。冪等で既解放の剥奪なし。
  - `ensureProfileFields` で同期するため、**Phase 44以前にHardクリア済みの
    旧セーブも読み込み時に黒薔薇のドレスが解放される**（遡及解放）。
  - Hard初回完全手動クリア時は固定報酬
    `{ type: 'outfit', outfitId: 'doll-girl-hard' }` として報酬画面に表示。
    再クリアでは二重付与しない（Phase 41で後回しだった初回固定報酬・
    衣装のうち衣装分）。
  - セーブ検証を更新：難易度報酬衣装は該当クリア記録がある場合のみ
    解放済みとして認める。Expert衣装・未決定13種・クリア記録なしの
    Hard衣装を解放済みに改変したセーブは拒否する。
- `src/ui/app.js`
  - 表示を `Phase 44` に更新。
  - 報酬表示に衣装分岐を追加（衣装画像＋
    「🎁 衣装解放「…」（休憩室の衣装コレクションで着替えられます）」）。
  - 戦闘等のリーダー立ち絵表示（`portraitFor`）に魔法リーダーを追加し、
    選択中衣装が反映される経路を整えた（人形の少女は既存経路）。
  - 休憩室の衣装試着・選択・鑑賞は既存基盤で両リーダーに自動反映。
    衣装一覧は人形の少女11種（既存4＋新規7）、天才魔法少女9種
    （通常＋新規8）。パネル内スクロールで全件到達可能。
- `src/data/assets.js`：素材15点と `OUTFIT_ASSET_IDS` 対応を追加。
- `src/dev/dev-core.js`：検証版「全解放」は入手方法未決定13種と
  未実装難易度報酬（Expert衣装）を対象外とし、Hard衣装は前提クリア記録を
  揃えて解放する（セーブ検証を通る）。

## セーブ互換

- localStorageキー・既存IDは不変。新規衣装は初期未解放で追加され、
  既存セーブはそのまま読み込める。既解放衣装の剥奪なし。
- 旧Hardクリア済みセーブは読み込み時に黒薔薇のドレスが解放される
  （自動テスト・実ブラウザで確認）。

## 検証結果

- 自動テスト：**936/936合格**（Phase 43時点928件＋新規8件）。
  - 新規 `tests/phase44-doll-outfits.test.mjs` 8件：15種のマスター・素材・
    マニフェスト・SHA-256・原本保持・割り当て、初期未解放・着替え不可、
    Hard初回完全手動クリアでの固定報酬解放・再クリア二重付与なし・
    着替えとセーブ往復、旧Hardクリア済みセーブの遡及解放・冪等、
    Expert・未決定・クリア記録なしHardの改変セーブ拒否、
    検証版全解放の範囲とチェックポイント往復、UI文字列。
  - 既存テストの期待値を新仕様へ更新（Phase表示、Hard衣装文言、
    検証版全解放の範囲、Hard初回固定報酬など）。
- 実ブラウザ検証 `scripts/browser-check-phase44.mjs`：**14/14合格**。
  - Phase 44表示、通常版に検証ロジックなし、Hardクリア済みセーブでの
    黒薔薇のドレス解放、人形の少女衣装一覧11種と条件文言表示、
    未解放8種、Expert衣装の使用拒否、試着プレビュー（セーブ未変更）、
    確定着替えと休憩室立ち絵反映、戦闘画面の味方リーダーへの反映、
    天才魔法少女衣装一覧9種と未解放表示・使用拒否、
    スマホ横844×390で衣装一覧11種・横スクロールなし、ページエラーなし。
- 配布ビルド再生成済み：`dist/github-pages/` 424ファイル、
  index／dev両方にPhase 44表示、新規素材15点がWebPで同梱。
  旧GA4 ZIP3点は作業版内一時出力先（`.tmp-dist-out`、生成後削除）へ
  出力し、`workspace/your_files/` の既存ZIP3点のSHA-256不変を確認。
- スクリーンショット（`screenshots/`）：
  `phase44-costume-list.png`、`phase44-costume-hard-preview.png`、
  `phase44-rest-room-hard-outfit.png`、`phase44-battle-hard-outfit.png`、
  `phase44-magic-costume-list.png`、`phase44-costume-list-mobile.png`。

## 変更していないもの

- カード性能・敵性能・報酬数値（Hard報酬2倍等）・難易度仕様は不変。
- Expert／Lunatic／魔法Hardの実装は行っていない（Expert衣装は
  条件定義と表示のみで、Expert実装時に自動で解放経路が有効になる）。
- 既存衣装（メイド仮衣装・絆Rank50／100衣装・通常衣装）の条件は不変。

## 判断待ち

- 衣装15種の正式名と素材の正式採否（現状は仮名・provisional）。
- 入手方法未決定13種（人形5種＋魔法8種）の入手内容。
- Hard初回固定報酬の衣装以外の有無（Phase 41からの継続判断待ち）。
- 公開版への反映承認（今回は未実施）。
