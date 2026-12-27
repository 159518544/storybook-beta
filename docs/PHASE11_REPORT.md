# Phase 11 開発者用検証環境 報告書

基準: Phase 10（`workspace/storybook-museb-phase10/`、原本保持）
作業版: `workspace/storybook-museb-phase11/`
公開反映: 本フェーズの開発機能は一般公開版に含めない。公開手順は末尾に分けて記載。

## 起動方法

```sh
node scripts/build.mjs --dev   # dev.html を生成
# ブラウザで dev.html を開く（file:// 可）。右上「🛠 DEV検証」でパネル開閉
node scripts/build.mjs         # 公開用 index.html（開発機能なし）
```

## 分離方式（ビルド分離）

- 開発専用コードは `src/dev/dev-core.js`（検証ロジック）と
  `src/dev/dev-panel.js`（パネルUI）に分離。公開ビルドの連結対象に含めない。
- `src/ui/app.js` 内の開発用ブリッジとストレージ分離は
  `/*__DEV_ONLY_START__*/ … /*__DEV_ONLY_END__*/` マーカーで囲み、
  `scripts/build.mjs` が公開ビルド時に除去する。`--dev` 時のみ保持し、
  `window.__STORYBOOK_DEV__=true` を注入して `dev.html` を生成する。
- 検証: 公開 `index.html` および `dist/github-pages/` 全体に
  `dev11` / `__sbDev` / `storybook-dev11` / `__STORYBOOK_DEV__` /
  `dev-panel` / `dev-core` が含まれないことを自動テストと grep で確認。
- 保存キー分離: 開発ビルドではアプリが使う全 localStorage キー
  （チェックポイント・バックアップ・音響設定・解析同意・時計等）に
  `storybook-dev11:` プレフィックスを付け、通常セーブを読み書きしない。
  実ブラウザ検証で通常キー `storybook-phase03-checkpoint` が不変であることを確認。
- GA4: 開発ビルドでは `environmentAllowed: false` で計測を無効化
  （同意ダイアログの状態によらず送信しない）。
- 初期化: パネル「検証データを初期化」で `storybook-dev11:*` のみ削除。

## 検証機能（既存エンジン・run層・AIを再利用）

検証専用の戦闘ロジックは作らず、既存 `Battle` / `chooseAction` /
`performSummon` / `drawSummonCard` / `grantCards` / セーブ検証を通す。

1. 新規プレイヤー生成（`createProfile`）
2. 召喚チケット10,000枚付与
3. 全カード（収集57種）3枚所持
4. 金貨・絵本の欠片・記憶の欠片・贈り物 99,999個
5. カードレベル自由変更（個別／一括、1〜10）
6. リーダーレベル自由変更（EXP換算、1〜30）
7. 絆Rank 1〜100 自由変更
8. 世界法則・衣装・ストーリー解放状態変更
   （絆衣装は前提のRank・該当話も整合。未実装の doll-girl-hard は除外）
9. 実装済み任意の敵との直接戦闘（debug戦闘＝報酬・セーブへ影響なし）
10. 手札・山札・墓地・盤面・累計破壊数の自由設定
    （ゾーン合算をデッキ構成とし、serialize→再配置→deserialize の
    既存検証を通す。トークンは生成台帳へ登録）
11. 戦闘状態JSON出力・読込（既存 serialize/deserialize）
12. 同じ戦闘条件からの再実行
13. AI指定回数連続戦闘と結果出力（勝率・平均ターン・各戦結果）

付与・解放時はセーブ検証の不変条件（中ボス/最終ボスフラグ、
初回クリア記録、衣装前提）と整合させ、生成プロフィールが
現行セーブ構造で往復できることをテストで確認。

## ガチャ検証

- 1回・10回召喚の実操作（検証セーブ内、既存 performSummon）
- 抽選試験 1,000 / 10,000 / 100,000 / 1,000,000 回
  （`drawSummonCard` のみ使用し、所持・アイテム・チケットを変更しない）
- レアリティ別・カード別排出率集計（期待値併記）
- 限定カード誤排出検証（通常召喚100,000回で限定0件をテスト固定）
- 所持上限超過時の素材変換（複製上で既存 grantCards）
- チケット消費・保存失敗ロールバック
  （候補破棄で消費・付与が確定しないことを確認）

100万回実測（限定召喚、seed 7）: 設定 N70/R26/SR3/UR1 に対し
各レアリティ誤差0.3pt未満をテストでassert。

## 検証結果

- 自動テスト全件: **698/698合格**（新規 `tests/phase11-dev.test.mjs` 7件含む。
  キー分離・通常セーブ不変・公開dist相当の開発機能なし・各検証機能・抽選試験）
- 実ブラウザ新規 `scripts/browser-check-phase11.mjs`: **13/13合格**
  （dev起動、パネル、リッチ生成、通常セーブ不変、devキー保存、
  10回召喚、抽選試験でチケット不変、AI連続戦闘、自由配置戦闘、
  公開版に開発UIなし、エラーなし）
- 回帰: Phase 10 実ブラウザ **27/27合格**
- 配布ビルド再生成:
  - 公開 `index.html` SHA-256 `60c63967f9183d6846a623abca4339f718e36d9bdb795f70393b8d5314ef7bd8`
  - 開発 `dev.html` SHA-256 `d89ab4045af1f6e586cbc9667ee4d29ec1f024fb538b2b818eba90caf088a1a9`
  - `dist/github-pages/index.html` SHA-256 `80d9465b55599d49cc8a7013b52b17ea6f71bfda967d8ea35926094a588c49a2`
    （dist 281ファイル、開発マーカー混入なしを grep 確認）

## 変更ファイル一覧

- 追加: `src/dev/dev-core.js`、`src/dev/dev-panel.js`、`dev.html`（生成物）、
  `tests/phase11-dev.test.mjs`、`scripts/browser-check-phase11.mjs`、
  `docs/PHASE11_REPORT.md`、`screenshots/phase11-*.png`
- 変更: `src/ui/app.js`（ストレージ分離・開発ブリッジ。公開ビルドでは除去）、
  `scripts/build.mjs`（--dev 分離）、`index.html`（再生成）
- 削除: なし
- カード性能・AI難易度・報酬・バランス・セーブ形式: 変更なし

## 公開反映手順（分離）

- 一般公開版へ反映するのは公開ビルドのみ:
  `node scripts/build.mjs` → `node scripts/build-dist.mjs` の
  `dist/github-pages/`（index.html＋assets）を従来手順で公開する。
  開発機能は含まれないため、Phase 11 単体での公開差分は
  app.js の汎用変更（ストレージ変数化等）由来の index.html のみ。
- `dev.html` と `src/dev/` は公開リポジトリへ上げない。
  検証環境が必要な場合はローカルで `node scripts/build.mjs --dev` して使う。
- 差分ZIPは開発用のみ提出（公開用ZIPは作らない。公開反映が
  必要な場合は公開ビルドの index.html 差分として別途扱う）。

## 残課題

- スマホ実機・Edge未確認（パネルは横幅可変でheadless確認のみ）
- 自由配置はゾーン単位指定（個体HP・付与キーワード等の細部指定は未対応）
