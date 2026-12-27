# Phase 38 入手方法文言・入手経路メタデータ整合 報告書

- 基準: `workspace/storybook-museb-phase37/`（公開版・検証版ともPhase 37、原本保持）
- 作業: `workspace/storybook-museb-phase38/`（独立コピー）
- 公開反映: **していない**（ユーザー承認待ち）
- ZIP: 作成していない

## 背景・原因

Phase 37で時空の記憶書庫に魔法の国の絵本が追加され、魔法カードの詳細で
入手方法が見えるようになったが、`src/data/library.js` の `cardObtainMethod`
が魔法の国報酬確定（Phase 27）以前の未確定文言のままだった。

- `mgc_ur01` 禁書を統べる少女:
  「魔法の国最終ボス討伐報酬（候補・正式報酬は未確定）」
  （実際は最終ボスUR枠抽選＋初回完全手動クリア固定報酬で正式化済み）
- `mgc_sr01` 魔導学院の主席研究官: カード定義に `bossReward` がなく
  「魔法の国の報酬（正式な入手表は未確定）」
  （実際は中ボス固定報酬・撃破のたび・通常抽選除外）
- その他魔法通常カードも「正式な入手表は未確定」
  （実際は報酬抽選・宝箱・イベントで魔法カードのみ入手、Phase 27確定）

あわせて、入手経路メタデータ自体にも不整合があった。
`mgc_sr01` はカードマスター（cards.js）で `acquisition:'standard'`、
ラン層マスター（run-masters.js）の `CARD_META` でも `standard` で、
中ボス固定であることがメタデータに現れていなかった（`toy_u08` も
ラン層では `standard`）。そのため入手経路分類 `cardObtainRoutes` でも
魔法ボス報酬2種が通常の国カード扱いになっていた。

## 修正内容

個別カードIDの場当たり分岐ではなく、入手経路メタデータを正しく持たせ、
文言はメタデータ＋所属国マスター（`CARD_FACTION_DEFS`）から汎用生成する。

### 入手経路メタデータ（両マスターで一致）
- `bossRewardKind: 'midboss' | 'finalboss'` を新設。
  中ボス固定 = `toy_u08`・`mgc_sr01`、最終ボス = `mgc_ur01`。
- `mgc_sr01` に `bossReward:true, bossRewardKind:'midboss'` を付与
  （`acquisition` は自動導出で `'boss-reward'` になる）。
- ラン層マスターの `meta()` に `bossRewardKind` を追加し、
  `toy_u08`・`mgc_sr01`・`mgc_ur01` の `acquisition:'boss-reward'` を明示。
  全収集115種で両マスターの
  acquisition / bossRewardKind / faction / rarity が一致することをテストで固定。

### 入手方法文言（cardObtainMethod 汎用生成）
| 対象 | 修正前 | 修正後 |
|---|---|---|
| mgc_sr01 | 魔法の国の報酬（正式な入手表は未確定） | 魔法の国中ボス討伐報酬（撃破のたびに獲得、所持上限3枚） |
| mgc_ur01 | 魔法の国最終ボス討伐報酬（候補・正式報酬は未確定） | 魔法の国最終ボス討伐報酬（初回完全手動クリア固定）・魔法の国報酬抽選のUR枠 |
| 魔法通常（mgc_n01等） | 魔法の国の報酬（正式な入手表は未確定） | 魔法の国の報酬抽選・宝箱・イベント（通常召喚の対象外） |
| 魔法限定11種 | 魔法の国限定召喚（限定カード） | 変更なし（正しいことを確認） |
| toy_u08 | 中ボス討伐報酬（撃破のたびに獲得、所持上限3枚） | おもちゃの国中ボス討伐報酬（撃破のたびに獲得、所持上限3枚） |

実際の入手経路はコードで確認済み:
戦闘報酬抽選（魔法の国では魔法カードのみ）・宝箱・イベント（いずれも
`drawRewards` の国指定で魔法のみ）、中ボス固定は手動撃破のたび
（`completeBattle`）、`mgc_ur01` はUR枠（強敵・中ボス・最終ボスの
報酬抽選。宝箱・イベントはUR率0のため対象外）＋初回完全手動クリア固定。

### 横断点検で見つけて直したもの
- 国報酬説明（時空航路室、`src/data/growth.js` COUNTRIES）:
  魔法の国に中ボス固定・最終ボス初回カードの記載がなかったため追加。
  おもちゃの国「中ボス初回：限定カード」は実際は撃破のたびのため
  「中ボス撃破ごと：カード「ぬいぐるみの守護者」（手動撃破時）」へ修正。
- 入手経路分類 `cardObtainRouteKind`（ticket-office.js）:
  `acquisition:'boss-reward'` を汎用判定し、中ボス固定=`bossFirst`、
  最終ボス=`bossFinal`（初回固定＋国報酬抽選）に分類。
- 旧い未確定コメントの更新（cards.js 魔法カード冒頭・UR01、
  run.js 報酬抽選・最終ボス固定報酬）。処理は不変。
- スマホ横（844×390）で絵本カード詳細パネルが画面外へ溢れる既存問題
  （Phase 37でも高さ548pxで溢れ、文言が長くなり580pxに悪化）を、
  `max-height:94cqh; overflow-y:auto` の最小CSS修正で画面内に収めた。

### 未確定のままにしたもの（独断で確定していない）
- 魔法絵本の正式表紙・完全収集版表紙（仮表紙のまま）
- 収集報酬・星座段階報酬の内容（「未確定」表示のまま）
- 魔法リーダー正式名（「天才魔法少女（仮）」のまま）
- 物語章: 魔法の国は正式イベント・物語が未確定のため、経験済みイベント
  記録はおもちゃの国の絵本のみに表示する現行仕様を維持
- カード設定文（「未制作」表示のまま）

### 波及確認（プール・抽選・セーブ・性能への影響なし）
- `bossReward` フラグの参照先は acquisition 導出と入手方法表示のみ。
  報酬プールはラン層マスターの明示リストで生成されるため不変:
  CARD_POOL 49種 / MAGIC_REWARD_POOL 34種（mgc_sr01不在・mgc_ur01在）/
  DRAW_POOL 49種 / 収集115種 / オート除外32種 / 回想除外31種が
  Phase 37と完全一致（ID列で比較）。
- 自動構築候補は所持・収集対象で判定するため不変（mgc_sr01所持時に
  候補へ入ることをテスト）。
- セーブ形式・キー・IDは不変。grant→serialize→deserialize往復をテスト。
- カード性能・戦闘ルール・報酬量・抽選率は変更していない。

## 変更ファイル

- `src/data/library.js`（cardObtainMethod 汎用生成）
- `src/data/cards.js`（mgc_sr01 bossReward・bossRewardKind、コメント）
- `src/data/run-masters.js`（meta に bossRewardKind、ボス報酬3種の明示）
- `src/data/ticket-office.js`（入手経路分類の汎用判定）
- `src/data/growth.js`（国報酬説明）
- `src/run/run.js`（旧コメントのみ）
- `src/ui/app.js`（Phase 38表示）
- `src/ui/style.css`（詳細パネル最大高さ）
- `tests/phase38-obtain-method.test.mjs`（新規8件）、
  既存テスト14件の版表示期待値をPhase 38へ更新
- `scripts/browser-check-phase38.mjs`（新規）
- `index.html` / `dev.html` / `dist/github-pages/`（再生成）

## 検証

- 自動テスト **888/888合格**（880＋新規Phase 38テスト8件:
  入手方法文言・全115種に未確定文言なし・両マスター一致・
  プール/抽選/オート/回想無影響・入手経路分類・国報酬説明・
  自動構築/セーブ往復・UI文字列）
- 実ブラウザ **9/9合格**（`scripts/browser-check-phase38.mjs`:
  Phase 38表示／魔法絵本カード一覧8枚／通常・mgc_sr01・mgc_ur01・限定の
  詳細入手方法が現行仕様どおりで未確定・候補文言なし／
  スマホ横844×390で詳細が画面内に収まり横スクロールなし／
  通常版に検証ロジックなし・dev版Phase 38／ページエラーなし）
- 配布ビルド再生成済み（`dist/github-pages/` 407ファイル、
  index 2,431,454 bytes / dev 2,507,704 bytes、両方Phase 38表示）。
  旧GA4 ZIPは `--out-dir=/tmp/phase38-dist-out` 形式で生成し、
  `workspace/your_files/` の既存ZIP111点がサイズ・更新時刻とも
  不変であることを確認した（ZIPは作成していない）。

## スクリーンショット

- `screenshots/phase38-normal.png`（通常カード詳細）
- `screenshots/phase38-sr01.png`（魔導学院の主席研究官・中ボス固定）
- `screenshots/phase38-ur01.png`（禁書を統べる少女・最終ボス）
- `screenshots/phase38-limited.png`（限定カード詳細）
- `screenshots/phase38-mobile-sr01.png`（スマホ横844×390）

## 判断待ち

- 公開反映の承認（公開版・検証版ともPhase 37のまま未変更）
