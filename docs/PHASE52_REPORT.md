# Phase 52 月影不具合修正＋おもちゃHard確認 報告書

基準: `workspace/storybook-museb-phase51/`（公開済み）原本保持、独立コピー
`workspace/storybook-museb-phase52/`。公開反映はしていない。
ユーザー指摘（2026-12-26 19:41 JST）3件への対応。

## 1. 白夜と紅月の守護姫（moon_gur01）夜に1体しか破壊できない

### 再現・原因
- エンジン合法手には0体・1体・2体の全組み合わせがあり、2体指定の
  アクションを直接適用すれば2体破壊できる（Phase 48テストでも確認済み）。
- 原因はUIの対象選択: `boardEl` がクリック対象に一致する合法手を
  `candidateTargetActions().find(...)` で先頭から拾うため、合法手の並び
  （0体→1体→2体）により1体用合法手が先に一致し、
  `chooseBoardTarget` が「最後の対象」として即確定していた。
  そのため1体目クリックで召喚＋1体破壊が確定し、2体目を選べなかった。

### 修正（src/ui/app.js）
- `chooseBoardTarget` で、クリックした対象を次の対象に含む合法手のうち
  最も対象数が多いものを選ぶようにした。可変長対象（最大2体）では
  1体目は部分選択として保持され、2体目クリックで確定する。
  0〜1体で確定したい場合は既存の確定ボタン
  （「この1体を破壊して確定」「破壊せずに召喚する」）を使う。
- 固定長2対象（身代わり・人形合成）や単一対象の挙動は不変。

## 2. 紅月の吸血姫（moon_ur01）夜に味方へ吸血付与できていない

### 再現・原因
- エンジンでは付与自体は動作していた: 夜にすると自分以外の味方全員の
  実効キーワードに `lifesteal` が入り、味方の攻撃で与えたダメージ分
  リーダーが回復することも再現スクリプトで確認した
  （常時付与 static grantKeyword、昼に戻ると消える）。
- 原因は表示欠落: 盤面バッジ生成 `keywordLabel` が防壁・疾走・防壁貫通
  しか返さず、`STATE_ICONS` にも吸血がなかったため、付与されていても
  盤面で確認できなかった。カード詳細にも現在の付与状態が出なかった。
  条件キーワード（紅月のコウモリ等）や吸血の烙印付与も同様に不可視だった。

### 修正（src/ui/app.js）
- `keywordLabel` に吸血を追加し、`STATE_ICONS` に「吸血」🩸 を追加。
  盤面プレートに吸血バッジが表示される。
- カード詳細に盤面ユニットの「現在の能力：…」（実効キーワード、常時付与
  含む）行を追加（`detail-current-keywords`）。
- カード性能・効果処理は変更なし。

## 3. おもちゃの国Hardボス体力などの確認

### 照合結果: 変更なし（Phase 41決定値のまま）
- マスター `TOY_HARD_BOSS`（src/data/enemies.js）: 通常形態HP40、
  覚醒形態HP20、覚醒条件HP16以下、覚醒時小型ぬいぐるみ最大3体＋
  全体+2/+2、墓地再召喚3・6・9・12ターン・コスト4以下・最大4回、
  指定デッキ25枚（原初の傀儡・ノクス toy_u20 のみLv1、他24枚Lv10）、
  通常形態はメイド服（char.doll-girl-maid）。
- Phase 41〜51の各作業版で同値を照合し、すべて同一。Phase 47→51の
  差分でもHard関連の数値変更はなく（月影敵の追加のみ）、実際のHard
  戦闘生成でもHP40/40・敵デッキ25枚・ボス紹介文「最大HP40…HP16以下で
  覚醒…HP20」表示を確認した。
- 変更履歴として意図的なものはPhase 41のみ: Phase 40仮値
  （通常HP32・覚醒HP40）→ Phase 41決定（通常HP40・覚醒HP20、
  終演へのカウントダウン基礎コスト6、報酬2倍）。それ以降の変更はない。
  Normal最終ボスはHP32のままなので、NormalとHardで体力が異なるのは仕様どおり。
- よって数値の戻し修正は行っていない。Phase 52テストに照合結果を固定した。

## 検証
- 自動テスト **1003/1003合格**（基準1000＋新規3件
  `tests/phase52-moonshadow-fixes.test.mjs`。既存テストのPhase表示
  アサーションはPhase 52へ更新）。
- 実ブラウザ **14/14合格**（`scripts/browser-check-phase52.mjs`:
  守護姫・夜で1体目選択では破壊されず（1/2表示）→2体目で2体破壊、
  吸血姫・夜で味方全員に吸血バッジ＋詳細「現在の能力：吸血」、
  HardボスHP40/40表示、スマホ横844×390横はみ出しなし、
  通常版に検証ロジックなし、ページエラーなし）。
- 配布ビルド再生成済み: `dist/github-pages/` 510ファイル、index/dev両方
  Phase 52表示。旧GA4 ZIPは作業版内一時出力先 `.tmp-dist-out` へ生成して
  削除し、`workspace/your_files/` の既存GA4 ZIP3点はハッシュ不変。
  - index.html SHA-256:
    `b8b1fd1dd752a1d296e257d8129de5632cc734d2b13e075d4641a24aefe96a69`
  - dev.html SHA-256:
    `595185f5e810aae70bdd560f1421537b803e091749e4c75aac10cf85141efe84`

## 変更ファイル
- `src/ui/app.js`（対象選択の最長合法手優先、吸血バッジ・詳細表示、
  Phase表示ラベル）
- `tests/phase52-moonshadow-fixes.test.mjs`（新規）
- 既存テスト27件のPhase表示アサーション更新（Phase 51→52）
- `scripts/browser-check-phase52.mjs`（新規）
- `index.html` / `dev.html` / `dist/github-pages/`（再生成）
- カード性能・報酬・セーブ形式・IDは不変。ZIP提出物なし。

## スクリーンショット
- `screenshots/phase52-guardian-select.png`（1体目選択中 1/2）
- `screenshots/phase52-guardian-destroyed.png`（2体破壊後）
- `screenshots/phase52-lifesteal-badges.png`（味方全員に吸血バッジ）
- `screenshots/phase52-toy-hard-boss.png`（HardボスHP40/40）
- `screenshots/phase52-mobile.png`（スマホ横844×390）

## 判断待ち
- 公開反映の承認。
- Hardボス数値はPhase 41決定値のままであることを確認済み。
  変更したい場合は指示ください。
