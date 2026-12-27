# Phase 59 画像読み込み最適化＋ソースコード管理整備（外部検証P2）報告書

- 日付: 2026-12-27
- 基準: `workspace/storybook-museb-phase58/`（公開済み）原本保持
- 作業版: `workspace/storybook-museb-phase59/`（独立コピー）
- 公開反映: していない（公開版・検証版はPhase 58のまま）
- ZIP提出物: なし

## ⑥ 画像読み込み最適化

### 実測した247種類の内訳と原因

配布ビルド（Phase 58）の `index.html`/`dev.html` 内のリテラル参照を
配布実ファイルと照合した結果、外部検証の指摘どおり
**代替読み込みが必要な参照が247種類**あった。

| 参照先フォルダ | 件数 | 配布側の実ファイル |
|---|---:|---|
| `assets/units/`（盤面立ち絵） | 90 | `.webp` のみ |
| `assets/cards/art/`（カード絵） | 157 | `.webp` のみ |
| 合計 | **247** | |

原因は配布ビルド生成（`scripts/build-dist.mjs`）の参照置換漏れ。
動的テンプレート（`assets/units/${name}.png` 等）の対象フォルダに属する
ファイルは、テンプレート側の拡張子置換で足りるとして
リテラル参照の置換を一律スキップしていた。しかし素材マニフェスト等には
`assets/units/toy_u08.png` のようなリテラル参照も多数あり、
こちらはPNGのまま残っていたため、読込エラー後に
`wireImgFallback`（PNG⇔WebP代替）が毎回発動していた。

なお、参照のうち25種類は `source/`・`reference/` 配下の原画注記
（マニフェストの記録）であり、実行時には読み込まれない。

### 修正

1. `scripts/build-dist.mjs`: WebP変換した全ファイルについて、
   動的フォルダ内であってもリテラル参照を個別に置換するよう変更。
2. 接頭辞・接尾辞付きテンプレート
   （`assets/magic-circles/circle_${id}_v1.png`、検証版のみ・4種類）も、
   配布フォルダ内の実ファイルに合わせてWebP参照へ置換。
3. 配布ビルド生成時に参照一致を自動検証する
   `verifyDistReferences` を追加。配布HTMLのリテラル参照431種類と
   テンプレート参照11種類について、配布実ファイルと拡張子が
   一致しないものがあればビルドを失敗させる
   （結果は `results/beta01-dist.json` の `references.distVerification` に記録）。
4. 開発ツリー（PNG原本）と配布（WebP）の両対応のため、
   `wireImgFallback` 自体は素材欠落時の安全網として維持。
   通常の配布版では発動しなくなる。
5. 素材マニフェスト・原本保持・フォールバック方針は不変。
   カード性能・報酬・セーブ形式・IDも不変。

### 修正後の検証

- 配布ビルド再生成時の参照検証:
  `literal 431, missing 0, fallback-needed 0, templates 11, template-missing 0`
  （代替読み込みが必要な参照 **247 → 0**）
- 実ブラウザ（`scripts/browser-check-phase59.mjs`、12/12合格）:
  対象247件の画像を実際に読み込み、全件表示可能・
  代替読み込み発生0件・画像404/読込失敗0件・
  `units`/`cards/art` へのPNGリクエスト0件を確認。
  タイトルPhase 59表示（通常版・検証版）、スマホ横844×390はみ出しなし、
  通常版に検証ロジック混入なし、ページエラーなし。
- 回帰テスト `tests/phase59-asset-refs-source.test.mjs`（4件）を追加。

## ⑦ ソースコード管理整備

公開リポジトリへのソース追加pushは独断で行わず、
追加できる形への整備と判断材料の提示までを行った。
詳細は `docs/SOURCE_MANAGEMENT.md`。

### 整備内容

- `.gitignore` を新規作成（開発ツリー／develop向け。
  `dist/`・`screenshots/`・`results/`・`*.zip`・素材原本・認証情報を除外。
  main公開は公開ヘルパー経由のまま変わらず、公開版・検証版の動作に影響なし）。
- `scripts/source-inventory.mjs` を新規作成。
  追加対象ファイル一覧・容量・認証情報混入チェックをいつでも実測できる。
- `README.md` にビルド・テスト・配布ビルド・棚卸しの手順を追記。
- `docs/SOURCE_MANAGEMENT.md` に現状・追加対象・除外・限界・追加手順を明記。

### 追加対象（案）の実測

| 対象 | ファイル数 | 容量 |
|---|---:|---:|
| `src/` | 54 | 2.45 MB |
| `tests/` | 121 | 1.19 MB |
| `scripts/` | 172 | 1.59 MB |
| `docs/` | 133 | 1.35 MB |
| `assets/asset_manifest.json` | 1 | 0.35 MB |
| `package.json` / `README.md` / `.gitignore` | 3 | 0.01 MB |
| **合計** | **484** | **約6.94 MB** |

認証情報らしいファイル名・内容（GitHubトークン形式・秘密鍵ヘッダ）は0件。

追加しないもの: `dist/`（生成物）、`assets/` の素材原本・実行時PNG/JPG
（全体696ファイル・約608.43MB、うち `source/`・`reference/` 原本
184ファイル・約297.50MB）、`screenshots/`、`results/`、`*.zip`。

### 限界と判断待ち

ソースのみGit管理しても、素材原本が無いと配布ビルドを完全再生成できない。
選択肢は (1) ソースのみ追加（最小・推奨）、(2) 素材もGit LFSで管理、
(3) 素材を通常Gitへ追加（約608MBで非推奨）。
追加先ブランチ（推奨: `develop` 更新・`main` は公開専用分離）と
実施可否の判断を仰ぐ。手順は `docs/SOURCE_MANAGEMENT.md` に明記した。

## 容量内訳（配布ビルド実測）

`dist/github-pages/` は510ファイル・約95.88MBで、
外部検証の「main約95.9MB」と一致する。

| 分類 | ファイル数 | 容量 |
|---|---:|---:|
| ガチャ演出素材 | 16 | 34.37 MB |
| カード関連素材 | 171 | 16.46 MB |
| 盤面用立ち絵 | 94 | 10.38 MB |
| HTML・ゲームコード | 2 | 5.72 MB |
| リーダー・キャラクター素材 | 24 | 5.19 MB |
| 背景素材 | 13 | 4.43 MB |
| その他 | 190 | 19.33 MB |

容量自体は致命的でないため、ガチャ動画の遅延読み込み等は現行維持。

## 検証結果

- 自動テスト **1048/1048合格**（基準1044＋新規4件。
  既存テストのPhase表示アサーションをPhase 59へ更新）
- 実ブラウザ **12/12合格**（上記。スクリーンショット:
  `screenshots/phase59-title.png`、`screenshots/phase59-mobile.png`）
- 配布ビルド再生成済み（`dist/github-pages/` 510ファイル、
  index/dev両方Phase 59表示、参照検証0件）。
  旧GA4 ZIPは作業版内一時出力先 `.tmp-dist-out` へ生成して削除し、
  `workspace/your_files/` の既存GA4 ZIP3点は上書きしていない。
  - dist `index.html` SHA-256:
    `9987b354827f88a80257fb1f6d7b6b03ce722a1da2f74157863193aa17c40b51`
  - dist `dev.html` SHA-256:
    `22450f84ed250c49319b5de7fefcb42caf997455d9237a2d5be688e082b6315f`

## 変更ファイル

- `scripts/build-dist.mjs`（参照置換修正・参照一致検証）
- `scripts/source-inventory.mjs`（新規）、`scripts/browser-check-phase59.mjs`（新規）
- `.gitignore`（新規）、`README.md`（手順追記）
- `docs/SOURCE_MANAGEMENT.md`（新規）、`docs/PHASE59_REPORT.md`（本書）
- `src/ui/app.js`（Phase表示ラベルのみ）
- `tests/phase59-asset-refs-source.test.mjs`（新規）、
  既存テストのPhase表示アサーション更新
- `index.html` / `dev.html` / `dist/` / `results/beta01-dist.json`（再生成）

## 判断待ち

- Phase 59公開承認（公開すると画像の代替読み込みが解消される）。
- ソース追加の実施可否・追加先ブランチ・素材管理方式（ソースのみ／Git LFS）。
