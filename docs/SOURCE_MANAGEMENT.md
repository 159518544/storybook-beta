# ソースコード管理整備（Phase 59・外部検証P2⑦）

- 日付: 2026-12-27
- 状態: **整備のみ。公開リポジトリへのソース追加pushは行っていない**（判断待ち）

## 現状

- GitHub `159518544/storybook-beta` の `main`（GitHub Pages公開）には
  `index.html`・`dev.html`・`assets/` のみがあり、分割された開発用ソース
  （`src/`）・自動テスト（`tests/`）・ビルドスクリプトは含まれていない。
- `develop` はPhase 14〜15時点のコミットに留まっている（外部検証報告）。
- 開発用ソースの正本は当面、各Phaseの独立コピー
  （現在 `workspace/storybook-museb-phase59/`）である。

## 追加対象（案）と実測容量

`node scripts/source-inventory.mjs` でいつでも再実測できる。
Phase 59時点の実測（この文書と報告書を含む最終値は報告書参照）:

| 対象 | 内容 |
|---|---|
| `src/` | 戦闘エンジン・AI・UI・保存処理などの分割モジュール |
| `tests/` | 自動テスト（node --test） |
| `scripts/` | ビルド・配布ビルド・実ブラウザ検証・実測スクリプト |
| `docs/` | 各Phase報告書・設計書 |
| `package.json` / `README.md` / `.gitignore` | 実行手順・除外設定 |
| `assets/asset_manifest.json` | 素材マニフェスト（素材本体は含めない） |

合計は約480ファイル・約7MBで、公開容量（約95.9MB）に対して小さい。

## 追加しないもの

- `dist/`（配布ビルド生成物。公開実体はmainの `index.html`/`dev.html`/`assets/`）
- `assets/` の素材原本・実行時PNG/JPG
  （全体約608MB、うち `source/`・`reference/` 原本約298MB。
  通常のGitへ入れるとリポジトリが肥大化するため）
- `screenshots/`（検証画像）、`results/`（実測JSON、必要分のみ個別判断）
- `index.html` / `dev.html` の生成物としての重複管理
  （main公開用として既に存在するものはそのまま）
- `*.zip`（提出物）、認証情報（`.env`・鍵・トークン類は絶対に含めない）

棚卸しスクリプトは、認証情報らしいファイル名・内容
（GitHubトークン形式・秘密鍵ヘッダ）の混入がないことも確認する（Phase 59時点で0件）。

## 限界（重要）

ソースのみをGit管理しても、**素材原本（PNG/JPG）が無いと配布ビルドを
完全再生成できない**。配布ビルド生成（`scripts/build-dist.mjs`）は
`assets/` の実行時素材をWebP変換して `dist/github-pages/` を作るためである。
選択肢:

1. **ソースのみ追加（推奨・最小）**: コード・テスト・文書の履歴管理が可能。
   素材原本は現行どおりローカル保持し、公開は従来の公開ヘルパー経由。
2. **素材もGit LFSで管理**: 完全再現可能になるが、LFS容量・帯域の
   コストと運用手順の追加が必要。
3. **素材を通常Gitへ追加**: 約608MBで肥大化するため非推奨。

## 追加手順（承認後に実施）

1. 追加先ブランチを決める（推奨: `develop` を最新Phaseへ更新し、
   `main` は公開専用のまま分離する）。
2. 対象ファイルを明示パスで追加する（`git add src tests scripts docs
   package.json README.md .gitignore assets/asset_manifest.json`）。
   `git add .` は素材原本・生成物を巻き込むため使わない。
3. `.gitignore`（Phase 59で整備）は開発ツリー／develop向け。
   mainへの公開反映は従来どおり公開ヘルパー（Contents API）で行い、
   公開用クローンで `git add .` しない。既に追跡済みの公開assetsは
   `.gitignore` の影響を受けないが、新規公開素材をローカルgitで
   追加する場合は明示パス指定（`git add -f`）が必要。
4. 追加後、クローン先で `node scripts/build.mjs --check` と
   `npm test` が通ることを確認する（素材原本が無い環境では
   配布ビルド生成と画像表示確認は対象外）。
5. 以後のPhase作業は、独立コピーで実施した変更をdevelopへ
   反映する運用に切り替えるか、現行運用を続けるかを決める。

## ビルド・テスト手順

```sh
node scripts/build.mjs            # src/ から index.html / dev.html 再生成
node scripts/build.mjs --check    # ビルド整合性確認
npm test                          # 自動テスト全件
node scripts/build-dist.mjs --out-dir=.tmp-dist-out
                                  # 配布ビルド生成（dist/github-pages/）
                                  # 旧GA4 ZIP出力先を作業版内に限定すること
node scripts/source-inventory.mjs # ソース追加対象の棚卸し
```

## 容量内訳（Phase 59実測）

配布ビルド `dist/github-pages/` は510ファイル・約95.88MBで、
外部検証の「main約95.9MB」と一致する。内訳は報告書
`docs/PHASE59_REPORT.md` を参照。ガチャ動画は遅延読み込みの現行方式を維持する。
