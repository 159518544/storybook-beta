# Closed Beta 0.2.1 カード絵差し替え報告書

## 概要

- 基準: `workspace/storybook-museb-beta02/`（原本保持）。独立コピー `workspace/storybook-museb-beta02.1/` で実装。
- Beta 0.2新規カードのうち20種のカード絵を、ユーザー提供シート5点＋単体2点から切り出して差し替えた。
  - 内訳: おもちゃの国11種＋無属性9種（無属性新規は全て揃った）。
  - 指示時点の集計（14種／19種）と実割り当て数が一致しないため、実割り当て20種として記録する。
- 正式採否未明示のため全て `provisional` として登録。既存仮素材（仮アイコン）はフォールバックとして維持。
- カード性能・ルール・セーブ・GA・配置/操作は変更していない。バージョン表示は Closed Beta 0.2 のまま。
- 立ち絵は後程送付予定のため今回はカード絵のみ。盤面立ち絵（`CARD_ART`）は現行仮素材（仮アイコン）のままで、カード絵を盤面へ流用していない。
- 表示側の追加は、公開配布（WebP）と開発ツリー（PNG）の拡張子差異に対する読込フォールバックのみ（表示専用）。

## 割り当て表

| カードID | カード名 | 原本シート | 位置 | 切り出し範囲 (x0,y0,x1,y1) | 出力 | SHA-256 |
|---|---|---|---|---|---|---|
| toy_u13 | 小さな行進隊長 | beta021_sheet1_toy_march_20261221.png | 左上 | (5, 4, 594, 652) | assets/cards/art/toy_u13.png | `6e408ece34332570760098c3695d8a8376e379dcafae3b781b18a3cc2b441014` |
| toy_s04 | 人形たちの行進 | beta021_sheet1_toy_march_20261221.png | 右上 | (604, 4, 1193, 652) | assets/cards/art/toy_s04.png | `22fb0f57a859aea958776825794b21e9d75b777baf9707205ce2ac2f3be93e50` |
| toy_s05 | 身代わりの人形 | beta021_sheet1_toy_march_20261221.png | 左下 | (5, 660, 594, 1308) | assets/cards/art/toy_s05.png | `e3336db1fa7c9836f53b23406a47d899d9378042badf50ba50ca864de87222e4` |
| toy_s06 | 断ち切られた糸 | beta021_sheet1_toy_march_20261221.png | 右下 | (604, 660, 1193, 1308) | assets/cards/art/toy_s06.png | `57cda64e078719b1e3f272b71d2f4b7ef36d1f425e6afbdd6c62375c4c84ba53` |
| toy_s07 | 人形合成工房 | beta021_sheet2_toy_workshop_20261221.png | 左上 | (29, 4, 595, 626) | assets/cards/art/toy_s07.png | `7bd442d2631ee74d61f6ccf2664e37f26c374adc7af257e5244c41a6fb3478cf` |
| toy_u14 | 人形の回収屋 | beta021_sheet2_toy_workshop_20261221.png | 右上 | (653, 4, 1219, 626) | assets/cards/art/toy_u14.png | `c1adcba40303ba99c14cf37ca1a0a1fe7a92febd563cff2b2d772c8e69e302e8` |
| toy_s08 | 壊れた人形の行進 | beta021_sheet2_toy_workshop_20261221.png | 左下 | (29, 634, 595, 1256) | assets/cards/art/toy_s08.png | `f640c1b2325b3c3d09a69871d8b59a1e48b5f318f8d4305cdcfe065cc0f0f9e0` |
| toy_u17 | 人形遣いの魔女 | beta021_sheet2_toy_workshop_20261221.png | 右下 | (653, 634, 1219, 1256) | assets/cards/art/toy_u17.png | `d248a200d3b5004f468c68e265360e2eed6b90f4a23b50069cfdb0e8d9b02143` |
| toy_s09 | 不思議なおもちゃ箱 | beta021_sheet3_toy_theatre_20261221.jpg | 右上 | (622, 4, 1202, 642) | assets/cards/art/toy_s09.png | `3e1c34d21ea1b6858d392ddf121ffa3a7fafcbc657ff0948f333f7940ce2de66` |
| toy_u15 | 人形劇の演出家 | beta021_sheet3_toy_theatre_20261221.jpg | 左下 | (13, 650, 594, 1289) | assets/cards/art/toy_u15.png | `1f2d14796f761554e894ae3e70f832942360471feb78fcfee08ac0d04cea9613` |
| toy_u16 | 人形劇の支配者 | beta021_sheet3_toy_theatre_20261221.jpg | 右下 | (621, 650, 1202, 1289) | assets/cards/art/toy_u16.png | `bc50cb1911f7130d556c4a3e9443e28cf1c02bdcb88ded3b853d0c32db84c6f5` |
| neu_u10 | インクの精霊 | beta021_sheet4_neutral_20261221.jpg | 左上 | (28, 4, 594, 627) | assets/cards/art/neu_u10.png | `9404f43881e01bfcb45a82090cb6d8b3a350daf35ece4ebf0ce7dcfd5da9e251` |
| neu_u11 | 小さな配達人 | beta021_sheet4_neutral_20261221.jpg | 右上 | (651, 4, 1217, 627) | assets/cards/art/neu_u11.png | `8e5b22bc95e21d0f923e1b409491c5f2460dc13cf0a8fa65d8286fa43316e32b` |
| neu_u12 | 記憶の収集者 | beta021_sheet4_neutral_20261221.jpg | 左下 | (28, 635, 595, 1259) | assets/cards/art/neu_u12.png | `c7241f012e33853969e1765f5030ef4ee4926b54951226f086b90674ee751356` |
| neu_u13 | 星詠みの魔女 | beta021_neu_u13_star_witch_20261221.jpg | 単体 | (0, 0, 1086, 1193) | assets/cards/art/neu_u13.png | `5a682b9e15a460141b9f85e0813d1ce9988b27448a8174c20aaba1137c5c2205` |
| neu_s07 | 絵本のしおり | beta021_sheet5_neutral_spells_20261221.png | 左上 | (14, 4, 594, 642) | assets/cards/art/neu_s07.png | `5086637dedf624887a100a7919f43beaa5dd51d8c0e532d935efe4a0195524ba` |
| neu_s08 | 記憶の修復 | beta021_sheet5_neutral_spells_20261221.png | 右上 | (622, 4, 1202, 642) | assets/cards/art/neu_s08.png | `203ab2ee27f3ecd2fcfe5c9b650d37d456bf015655df771355ae17b427f21422` |
| neu_s09 | 壊れた手紙 | beta021_sheet5_neutral_spells_20261221.png | 左下 | (13, 650, 594, 1289) | assets/cards/art/neu_s09.png | `21fbbcc55931d6c740c9983f9032f08af3fe0bbc1bdb68ea5f4c30e6dced879c` |
| neu_s10 | 絵本の再編 | beta021_sheet5_neutral_spells_20261221.png | 右下 | (622, 650, 1203, 1289) | assets/cards/art/neu_s10.png | `ab60da40c1b963403027c610c0dbf5cf8f2778c1135eec6910926e3900210b3c` |
| neu_s11 | 忘れられた記憶 | beta021_neu_s11_forgotten_memory_20261221.png | 単体 | (0, 40, 1086, 1233) | assets/cards/art/neu_s11.png | `387ee8493fe46e7d40865e5cb9745f22eaa49a1c48cad25fdb9b4bc7f99411e0` |

使用しない象限: シート3左上、シート4右下。素材として登録していない（シート原本自体は保持）。

## 原本シート

| ファイル | サイズ | SHA-256 |
|---|---|---|
| assets/cards/reference/beta021_sheet1_toy_march_20261221.png | 1199x1312 | `494265014700fbf42f7df71a129d69911effa990cc81bf0abe907c06e0ad671c` |
| assets/cards/reference/beta021_sheet2_toy_workshop_20261221.png | 1248x1260 | `e1951f1b91911ba44b51d5b052de8c7de931895166a4ce52342a86ae5bde6f67` |
| assets/cards/reference/beta021_sheet3_toy_theatre_20261221.jpg | 1216x1293 | `e6ef70baedd98b0397e0bc44c45fa7e4f23e6368926b6a77f338140f5996a013` |
| assets/cards/reference/beta021_sheet4_neutral_20261221.jpg | 1246x1263 | `c476f6af4976899fde327138d3e0af9efa1427ce9d323ed6cc3548f734f0b625` |
| assets/cards/reference/beta021_neu_u13_star_witch_20261221.jpg | 1086x1448 | `1f8be2cb3479510d5e83d1ed2c1e67e895f86d68ac8fdb8cb4151f0c3eb0b872` |
| assets/cards/reference/beta021_sheet5_neutral_spells_20261221.png | 1217x1293 | `4586a45067b0465afb41c9a5c31bbd29f6f2c1c2199b2f5a48f3f5d527f42f06` |
| assets/cards/reference/beta021_neu_s11_forgotten_memory_20261221.png | 1086x1448 | `b0e78629529c5efff2d1a0770cda8568aa73e9b78d91ebc61fd0ae52ad2a80e0` |

## 切り出し処理

- 象限境界から4px内側を基準に、カード絵窓比率（546x600）へ中心クロップ＋Lanczosリサイズのみ。絵柄・色は改変していない。
- 単体2点（星詠みの魔女・忘れられた記憶）は上部基準で同比率へクロップし、顔・手・主役が切れない位置とした。
- 割り当て・座標・SHAは `assets/asset_manifest.json` の `beta021_card_art_20261221` にも登録。
- 登録先は `src/data/assets.js` の `CARD_UI_ASSETS.art`（カード表示専用）。手札・カード詳細・報酬・デッキ編成・図鑑・墓地等は共通カードコンポーネント経由のため全箇所で新絵になる。

## 検証結果

- 自動テスト: 406件全合格（Beta 0.2の404件＋素材テスト2件 `tests/beta021-art.test.mjs`）。
  - 既存テスト期待値更新2件: カード絵登録数26→46、未制作判定から今回20種を除外（理由はテスト内コメント）。
- 実ブラウザ: `scripts/browser-check-beta021.mjs` 6/6合格（工房一覧20種読込・中央詳細・戦闘手札4種・ホバー詳細・ページエラーなし・GA外部送信なし）。
- 既存 `scripts/browser-check-beta02.mjs` 21/21合格。ビルド整合 `node scripts/build.mjs --check` 合格。
- スクリーンショット: `screenshots/beta021-art-20.png`（20種一覧）、`screenshots/beta021-battle-hand.png`（戦闘手札＋詳細）、`screenshots/beta021-workshop.png`（工房）。

## 残課題

- 残り仮素材: いたずら人形（toy_u09）・修理見習い（toy_u10）・人形工房の見習い（toy_u11）・糸操りの人形師（toy_u12）の4種＋防壁人形トークン（toy_t04）。
- 盤面立ち絵は全新規分が未送付のため仮アイコンのまま。正式採否は確認待ち（provisional）。
- バランス判断・GA実データ確認等のBeta 0.2残課題は変更なし。

## 差分提出

- 適用対象: Closed Beta 0.2（beta02差分適用後）。基準 `index.html` SHA-256 `9ea4c8c58d7ee12598b7c056c5ce12130ab0fdca20357fb1a74ae6df84742c0a`。
- `storybook-beta021-source-patch.zip`: 変更・新規ファイルのみ（上書き展開）。削除対象なし。
- `storybook-beta021-github-pages-patch.zip`: 最新 `index.html`＋追加画像20種（PNG＋WebP）＋削除対象一覧・更新手順。未変更画像は含めない。
  - 公開資産がWebP形式・差分indexがPNG参照という形式差異があるため、追加画像は両形式を同梱し、表示側フォールバックでどちらの形式でも表示できるようにした。
- 適用検証: 基準コピーへ両差分を実際に適用し、ビルド整合・自動テスト・実ブラウザを確認してから提出する（結果は完了報告に記載）。
