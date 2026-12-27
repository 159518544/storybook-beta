# Phase 14 SR金/UR虹フレーム＋名称表示共通化 報告書

基準: `workspace/storybook-museb-phase13/`（原本無変更）／作業版: `workspace/storybook-museb-phase14/`
公開反映は未実施。ZIPは作成していない。

## 実装内容

### フレーム（SR=金、UR=虹）

- 提供素材 `image-baf5da00.png`（金）をSR、`image-b8317267.png`（虹）をURに割り当てた。
  全画面共通のカード描画経路（`cardFaceHtml` / `cardEl` / 手札）で一元化されており、
  手札・編成（選択/編集/詳細）・図鑑（書庫）・工房・召喚（排出一覧/結果）・
  戦闘詳細・報酬等の全カード表示に同じフレームが付く。画面別の個別描画は追加していない。
- 提供画像は提供時点で透過済みで白背景の残存がなかった。濃紺背景（#141a38）合成で
  白ハローがないことを目視確認し、絵柄は改変せず、微小アルファ（縁ハロー）除去と
  カードキャンバス600×1000へのpremultipliedリサイズのみ行った
  （`scripts/process-phase14-frames.py`、証跡 `screenshots/phase14-frame-navy-check.png`）。
- SR/UR新フレームは細枠＋内側へ伸びる装飾のため、イラストより前面・名称プレートと
  数値メダリオンより背面に配置した（`.rarity-SR/.rarity-UR .sb-card-frame{z-index:4}`）。
- N/Rフレームは既存の正式採用を維持（ファイル・ハッシュ不変）。TOKENは従来どおりN枠。
- 素材状態はSR/URとも `provisional`（正式採用判断待ち）。原本と置き換え前の旧SR/UR
  フレームを `assets/cards/reference/` に保持し、`assets/asset_manifest.json` の
  `phase14_card_frames_20261224` に割り当て・処理・SHA-256を記録した。
  既存 `card_ui_20261220` のSR/UR行も現行ハッシュ・provisionalへ追随させた。
- イラスト・カード性能・効果・セーブ形式・AI・バランスは変更していない。

### 名称表示の共通化（手動調整なし）

- 共通関数 `cardNameLayout(name, kind)`（`src/ui/card-text.js`）で正式名称から自動で
  最大2行に分割し、段階的フォントサイズクラス（`name-f0`〜`name-f10`、
  8.6〜3.3cqw）を付与する。カード別の手動調整はしていない。
- 名称プレートは全カード共通の固定領域（ユニット幅61%・スペル幅79%、高さは
  2行分を常時確保）で、短名は1行中央、長名は「・」等の区切り優先・助詞境界・
  ひらがな語中回避で自然に2行へ分ける。1行で大きく縮む場合のみ2行化し、
  フォント縮小は最小限（7文字ユニットは1行8.0cqw、8文字以上は2行8.6cqw）。
- プレートは攻撃/HPメダリオンと水平に分離し重ならない。カード寸法と名称領域
  高さは一覧で統一（幅はユニット/スペルの共通仕様）。
- 現行最長名（11文字）: 「終末の人形・レクイエム」→「終末の人形・／レクイエム」、
  「終演へのカウントダウン」→「終演への／カウントダウン」。全73種で最大2行・
  正式名称全文保持を自動テストで固定した。架空の超長名（20/24/30文字）でも
  2行に収まることをテストした。
- 小型カード（戦闘詳細の小型表示・デッキ代表カバー）は枠内プレートを出さず、
  隣接する枠外テキスト（詳細見出し・「代表：〜」）で正式名称を表示する
  （`data-name-mode="outside"`、aria-labelに正式名称）。
- 詳細（編成詳細・図鑑詳細・詳細ポップオーバー・戦闘詳細・召喚バナー名称）は
  正式名称全文を省略せず折り返して表示する。
- 付随修正: 召喚排出一覧・召喚結果・交換候補で縦flexの `flex-basis` が高さとして
  効きカードが正方形化していた既存レイアウトを是正し、3:5を維持した
  （召喚一覧/結果は幅76px）。名称2行がプレート外へはみ出す問題の解消を含む。
- タイトル等のバージョン表示を「Phase 14」に更新した（通常版・検証版共通）。

## 変更ファイル

- `assets/cards/frames/SR.png` / `UR.png`（差し替え、provisional）
- `assets/cards/reference/phase14_frame_sr_gold_original_20261224.png`（原本保持）
- `assets/cards/reference/phase14_frame_ur_rainbow_original_20261224.png`（原本保持）
- `assets/cards/reference/phase13_frame_sr_before_phase14.png`（旧フレーム保持）
- `assets/cards/reference/phase13_frame_ur_before_phase14.png`（旧フレーム保持）
- `assets/asset_manifest.json`（Phase 14エントリ＋SR/UR行追随）
- `src/data/assets.js`（SR/URステータスprovisional）
- `src/ui/card-text.js`（`cardNameLayout` 追加）
- `src/ui/app.js`（共通描画で自動分割・小型枠外・Phase 14表示）
- `src/ui/style.css`（フレーム前面化・2行プレート・段階フォント・詳細折り返し・
  召喚一覧等の3:5是正）
- `scripts/process-phase14-frames.py`（新規、素材取り込み再現用）
- `scripts/browser-check-phase14.mjs`（新規）
- `scripts/browser-check-phase13.mjs`（バージョン表示の期待値をPhase 14へ）
- `tests/phase14-frames-name.test.mjs`（新規6件）
- `tests/phase022-card-ui.test.mjs` / `tests/phase021-assets.test.mjs` /
  `tests/phase13-dev-public.test.mjs`（Phase 14仕様へ前提更新）
- `index.html` / `dev.html` / `dist/github-pages/` / `results/beta01-dist.json`（再生成）
- `screenshots/phase14-*.png`（13点）
- `docs/PHASE14_REPORT.md`（本書）

## 検証結果

- 自動テスト 745/745 合格（新規Phase 14テスト6件含む。フレーム割当SR/UR/N/R/TOKEN、
  マニフェストSHA一致・原本/旧フレーム保持、全カード名称分割、最長名、超長名、
  小型枠外・詳細全文）。
- 実ブラウザ Phase 14: 21/21 合格（`scripts/browser-check-phase14.mjs`）
  - 編成選択（小型カバー枠外名称）、編成編集（所持69種全件のフレーム割当・
    名称最大2行・bounding box重なりなし・寸法統一・最長名2行・クリック到達性）、
    編成詳細（正式名称全文＋UR虹フレーム）、図鑑一覧/詳細、工房、召喚バナー名称
    全文・排出一覧・10回結果、手札限定7種（SR金/UR虹・最長名2枚2行）、
    戦闘詳細（小型枠外＋全文）、スマホ横844×390（編成・手札・横スクロールなし）、
    コンソール/ページ/通信エラーなし。
  - 名称プレート×攻撃/HPの重なりはカード内ローカル座標で判定した（扇状手札の
    回転で軸平行bounding boxが膨らむため。カード同士の扇状重なりは意図的表現として除外）。
- 回帰実ブラウザ: Phase 13 20/20、Phase 12 28/28、Phase 06.7.2（編成詳細）36/36。
- 配布ビルド: `node scripts/build.mjs` で index/dev 同時生成。
  `scripts/build-dist.mjs --out-dir=/tmp/phase14-dist-zips` で dist 306ファイル
  （index.html＋dev.html＋共通素材、フレームはWebP化されて同梱）。
  サブパス配信検証で index/dev/素材200、ローカル配信でも
  `assets/cards/frames/{N,R,SR,UR}.webp` が200であることを確認。
  通常dist indexに検証ロジックマーカー（`dev11-panel`）なし、dev.htmlにあり。
  旧Beta ZIP名ファイルは `/tmp` へ出力し、`workspace/your_files/` の既存ZIPは
  未変更（再生成・上書きなし）。

## ハッシュ（SHA-256）

- `assets/cards/frames/SR.png`: `b78d93ee4ce266c3844c793652faff59c7186a2da04c9912b5dbb98822dfed2a`
- `assets/cards/frames/UR.png`: `6985e24d8eb3acababf2d0664f0ef46f91fe4aa1e80c90cfdc80eabf9c13817d`
- SR原本: `baf5da00cd9410a364d7206d0d237ef20e60e2e32b18fb188e65653d6fffa6d9`
- UR原本: `b8317267da5a905af9651993cc8db9528faf8290409b61d4b868d65a85c374f8`
- 旧SRフレーム: `c7e45f7d99c54c668b4491d68c5a675197ddc0108572819e6830c4dcd1516752`
- 旧URフレーム: `eaba5f9a24502d13277b2e1e607e065ffc04f90a4f18742d433f649dee04d0b2`
- `index.html`: `fb6be292a1c5c4a408798e9dff7a2d6b42ccf5175c89ed6125df0e277b926243`
- `dev.html`: `82ed97ae963ab1af395fe5d371f81b74185977ad762cf831c50297827b096672`
- `dist/github-pages/index.html`: `841eb53a7ad2f802d25c42868eff3d431e4f590ba452a97316f65fd8d945bece`
- `dist/github-pages/dev.html`: `d46ffc6b8b083d1a52cc6e0fe3267ca919162abc29af7bef6b58a2daeb9c6376`

## スクリーンショット

- `screenshots/phase14-frame-navy-check.png`（濃紺背景でのフレーム確認）
- `screenshots/phase14-deck-select.png` / `phase14-deck-edit-longname.png` /
  `phase14-deck-detail-ur.png`
- `screenshots/phase14-library-cards.png` / `phase14-library-detail.png`
- `screenshots/phase14-workshop.png`
- `screenshots/phase14-summon.png` / `phase14-summon-result.png`
- `screenshots/phase14-hand-limited.png` / `phase14-battle-detail.png`
- `screenshots/phase14-mobile-deck-edit.png` / `phase14-mobile-hand.png`

## 既知事項・残課題

- SR/URフレームは provisional。正式採用の判断待ち（採用時はマニフェストと
  `src/data/assets.js` のステータス更新のみでよい）。
- 提供フレームは2:3比率のため、3:5カードへは縦に引き伸ばして表示する
  （従来のCSS表示と同じ扱い。600×1000化の時点で適用済み）。
- スマホ実機・Edgeは未確認（スマホ横は844×390のブラウザ検証のみ）。
- 報酬画面は共通描画経路（`cardEl`）経由であることを自動テストで固定し、
  実ブラウザでは召喚結果・編成・図鑑・工房・手札・詳細で同一経路を確認した。
  冒険報酬画面そのものの実ブラウザ到達確認は今回未実施。
