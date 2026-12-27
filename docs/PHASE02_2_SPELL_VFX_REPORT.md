# Phase 02.2 無属性スペル5種イラスト＋VFX素材 統合報告（2026-12-20）

対象: `storybook-museb-phase02.2/`（Phase 02.2 戦闘UI版へ直接追加。更新前ZIPは
`storybook-museb-phase02.2-ui-before-spell-vfx-20261220.zip` として退避済み）

## 割り当て（provisional・本番採用はユーザー確認待ち）

| ID | カード | レア度 | コスト | カード絵 | 枠 |
|---|---|---|---:|---|---|
| neu_s01 | インクの一閃 | N | 1 | assets/cards/art/neu_s01.png | N共通枠 |
| neu_s02 | ページの嵐 | N | 4 | assets/cards/art/neu_s02.png | N共通枠 |
| neu_s03 | 星の加護 | N | 2 | assets/cards/art/neu_s03.png | N共通枠 |
| neu_s05 | 次のページ | N | 3 | assets/cards/art/neu_s05.png | N共通枠 |
| neu_s06 | 余白への退避 | R | 3 | assets/cards/art/neu_s06.png | R共通枠 |

- 受領PNGは改変せず配置（SHA-256は `assets/asset_manifest.json`
  `neutral_spells_20261220` に記録、入力ZIPのSHA256SUMSと一致確認）。
- 既存 `neu_s04`（癒しのしおり）は置き換えていない（ハッシュ回帰テストあり）。
- 生成元シート2点は `assets/cards/reference/neutral_spell_sheet*_20261220.png`
  に保存のみ、実行時読み込みなし。
- 名称・マナ・種別アイコン・効果文は既存共通カードコンポーネントで合成。
  スペルは攻撃/HP非表示。手札・詳細・報酬・デッキ編集・墓地で同じ絵を使う
  （共通コンポーネント経由。実ブラウザ確認は手札・詳細・デッキ編集・グリッド）。
- カード絵の表示は `object-fit: cover`（中心寄せ）へ変更し縦横比を保持。
  中心の魔法表現が欠けないことをグリッド・最大配置・詳細で目視確認した。
  既存カード絵にも同じ表示規則が適用される（切り出し絵は上下が僅かに切れる）。

## スペル使用演出（通常モード0.3〜0.5秒・実効果一致）

演出定義は `src/data/animation-defs.js` の `SPELL_VFX_DEFS`
（指定7カード固有演出 `CARD_ANIMATION_DEFS` とは分離。量産ではない）。

| カード | 表現 | 時間 | VFX素材 | 実効果との対応 |
|---|---|---:|---|---|
| インクの一閃 | 黒いインクの斬撃 | 400ms | slash_gold（黒インク調に色調・影）+ impact_flash | 対象へ2ダメージのステップで再生 |
| ページの嵐 | 紙片が舞い上がる渦 | 460ms（2体目以降は180msに圧縮） | paper_fragments + resummon_vortex（回転） | 敵全体2ダメージの各対象ステップ |
| 星の加護 | 神秘的な黄金の星 | 460ms | gold_sparkles + buff_gold | 対象+2/+2の強化ステップ |
| 次のページ | 光を帯びてめくれる絵本 | 460ms（2枚目は220ms） | gold_sparkles + paper_fragments＋ページめくり変形 | 効果ドローのステップ |
| 余白への退避 | 絵本の余白へ消えていく兵士 | 480ms | paper_fragments + resummon_vortex＋対象ゴーストの余白消失 | 手札戻しステップ（対象ユニット絵のゴースト） |

- 時間は効果演出ステップの長さ。通常のカード使用（手札から浮上・飛行300ms）が
  先行するため、全体の体感はそれより長くなる。短縮・省略モードは既存方針どおり。
- 不発・対象なしでは成功演出を出さず「効果は不発」のみ（自動テストで固定）。
- 対象選択・Escapeキャンセル・連打・遷移時の残留除去は既存基盤を維持。

## VFX素材12点（provisional）

`assets/vfx/` へ改変せず統合し、`src/data/assets.js` の `VFX_ASSETS` に
素材ID・アンカー・暫定時間・レイヤー・動きを登録。静止画スプライトとして
AnimationManagerのステップに紐づけ、CSSで位置・拡大率・回転・反転・
`scaleY`（魔法陣・渦の斜め視点）を制御する。`pointer-events:none`、
normal合成、背景色なし。明るい羊皮紙で埋もれないよう彩度・コントラストと
控えめな影で補う。終了・遷移・省略時にレイヤーごと除去される。
referenceアトラス3点は保存のみ。

| 素材ID | 主な用途 |
|---|---|
| summon_circle | 召喚・王登場の足元魔法陣 |
| slash_gold | 攻撃・インク斬撃（色調変更） |
| impact_flash | 被弾・斬撃の閃光 |
| paper_fragments | 召喚・破壊・ページの嵐・余白消失 |
| gold_sparkles | 星の加護・次のページ・回復・王 |
| brass_gear | からくり騎士の召喚・強化 |
| heal_green | 癒しのしおり等の回復 |
| buff_gold | 強化全般・鼓笛隊 |
| shield_aura | 防壁発光 |
| musical_notes | 鼓笛隊の人形 |
| puppet_threads | おもちゃの修理・真夜中の人形劇 |
| resummon_vortex | 再召喚・ページの嵐・余白消失 |

既存7カード固有演出にもmanifestのsampleRecipesどおり対応付けした
（`VFX_RECIPES`）。演出時間・テンポ・実効果一致・不発時成功演出なしは維持。

## 変更ファイル

- 追加: カード絵5点、referenceシート2点、VFX12点、referenceアトラス3点、
  `tests/phase022-spell-vfx.test.mjs`、`scripts/browser-check-spell-vfx.mjs`、本報告
- 変更: `src/data/assets.js`（登録・inventory）、`assets/asset_manifest.json`、
  `src/data/animation-defs.js`（スペル演出・VFXレシピ）、
  `src/ui/animation-manager.js`（ステップへVFX・モチーフ対応付け）、
  `src/ui/app.js`（VFXスプライト描画・グリッド・検証局面spell5/spellmax）、
  `src/ui/style.css`（VFX変形・インク調・ページめくり・余白消失・カード絵cover）、
  `src/engine/engine.js`（手札戻し系公開イベントへ表示専用 `sourceCardId` 追加のみ）、
  `package.json`（検収スクリプト追加）、`tests/phase022-card-ui.test.mjs`
  （カード絵点数13→18の期待値更新、理由コメント付き）

## 検証結果

- 自動テスト: 146件合格（既存142＋新規4。スペル割り当て・neu_s04不変・
  VFX12点の512×512 RGBA・マニフェスト一致・5種演出の時間と実効果・不発時無演出）
- スペル/VFXブラウザ検収: 32/32合格（5種グリッド、最大配置5・5・8
  1600×900/1280×720、詳細、Escape取消、5種実使用と実効果・モチーフ・時間、
  VFX表示と残留なし、召喚魔法陣、デッキ編集同絵、画像欠落・エラーなし）
- 既存ブラウザ検収も全て再実行し合格（通し29/29・UI50/50・カードUI57/57・
  演出31/31・無属性6種28/28）
- 同一シード30戦ヘッドレス: 24勝6敗・異常0（従来値と一致）

## スクリーンショット（いずれも開発者検証局面）

- `screenshots/41-spell5-grid.png` 5種グリッド
- `screenshots/41-spell5-cast.png` インクの一閃
- `screenshots/41-spell5-storm.png` ページの嵐
- `screenshots/41-spell5-star.png` 星の加護
- `screenshots/41-spell5-nextpage.png` 次のページ
- `screenshots/41-spell5-margin.png` 余白への退避
- `screenshots/41-spell5-max.png` / `41-spell5-max-1280x720.png` 最大配置
- `screenshots/41-spell5-detail.png` / `41-spell5-deck-edit.png`
- `screenshots/42-vfx-summon-guard.png` 召喚魔法陣＋防壁（VFX代表例）

## 無変更・残課題

- カード性能・報酬・セーブ・AI・バランス仮値は無変更。残りカード制作・
  固有演出の量産・Phase 03へは進んでいない。
- スペル絵5点とVFX12点はprovisional。本番採用はユーザー確認待ち。
- VFXは淡色の静止画のため明るい羊皮紙上では控えめな見え方になる
  （影・彩度で補強済み）。専用スプライト化や濃度調整は採用判断後に可能。
- 報酬画面での同絵は共通コンポーネント経由で構造的に同一だが、
  今回の実ブラウザ確認は手札・詳細・デッキ編集・グリッドまで。
