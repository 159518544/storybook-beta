# 境界列車と幻想の絵本 — Phase 04.1「ゲームバランス調整」

Phase 01.1の戦闘基盤を拡張した、最初の1か国を通して遊べる縦切り版です。境界駅から出発し、6マスのルート分岐（通常戦・強敵・イベント・宝箱・休憩・中ボス・最終ボス）を進んで報酬を持ち帰り、再挑戦できます。Phase 02.1への戦闘UI改善パス（見開き絵本を戦場とする2.5D表示・扇状手札・運命の糸・演出、ルール/性能/報酬は無変更）です。境界駅ホーム演出（星空・蒸気・ランタン・大時計魔法陣・時空の線路・機関車発光・光粒子）は `docs/PHASE03_STATION_FX_REPORT.md`、星座型冒険マップ（15地点・49ルート・恒久収集）は `docs/PHASE03_2_CONSTELLATION_MAP_REPORT.md`、時空魔法工房（カード恒久強化の正式UI・1Lv/指定Lv/最大強化）は `docs/PHASE03_3A_WORKSHOP_REPORT.md`、時空の記憶書庫は `docs/PHASE03_3B_LIBRARY_REPORT.md`、デッキ編成室（リーダーごとの複数デッキ保存・リスト/イラスト表示・分析）は `docs/PHASE03_3C_DECK_ROOM_REPORT.md`、旅人の休憩室（家具選択・リーダー育成・衣装コレクション・鑑賞・状況別会話）は `docs/PHASE03_3D_REST_ROOM_REPORT.md`、切符売り場・交換所・時空召喚（路線解放・特別切符基盤・常設/更新/限定商品・天井/交換ポイント・記念切符、価格と確率は仮値）は `docs/PHASE03_3E_TICKET_OFFICE_REPORT.md`、最終ボス覚醒強化（HP32・クマ3体＋全体+1/+2）は `docs/PHASE03_3H_FINALBOSS_AWAKENING_REPORT.md`、Phase 04.1バランス調整（性能帯Lv1/5/10・強化費用・敵デッキLv・次の性能Lv一括強化、実測と調整案）は `docs/PHASE04_1_BALANCE_REPORT.md`、詳細は `docs/PHASE03_REPORT.md`（成長テーブルは `docs/growth-tables.json` / `.csv`、バランス実測は `results/growth-balance.json`）。前段は `docs/PHASE02_2_REPORT.md` 等。

## 起動
`index.html` と `assets/` を同じフォルダに置いたまま `index.html` をブラウザで開くと単体起動します（外部ネットワーク不要）。進行はlocalStorageに保存され、再読込で再開できます。保存できない環境向けに駅画面からJSON入出力が使えます。
デバッグ（固定シード・敵選択・局面テスト）は `index.html?debug=1` のときだけ表示されます。

## 操作
境界駅の正式背景上で施設（絵本書庫・修復工房・旅人の休憩室・切符売り場・客車・発着場）を選んでカード強化（Lv1〜10）・リーダー育成（Lv1〜30）・デッキ編成を行い、発着場の路線図・切符から出発 → マップで光るマスを選択 → 戦闘は見開き絵本の左ページ（味方）・右ページ（敵）にユニットが立ち、左右外側にリーダー全身、手前に扇状手札が並びます。マリガン後、光るカードをクリックして召喚/使用（対象は赤く光る対象をクリックすると運命の糸が結ばれます。再召喚は墓地カードをクリック）、光るユニットで攻撃、ターン終了。選択取消はEscキーでも可能です。演出速度は戦闘画面右上で通常/短縮/省略を切り替えられます。防壁がいる間は通常攻撃が防壁を優先します。ボスの予告・修理ゲージは戦闘画面に表示されます。敗北・引き分け・撤退でも取得済み報酬は保持されます。

## テスト・検証
```sh
npm test                          # 自動テスト（件数は報告書参照）
node scripts/balance.mjs          # 難易度実測30シード（results/balance.json）
node scripts/balance-extended.mjs # 難易度拡張実測100シード（results/balance-extended.json）
node scripts/build.mjs            # src/ から index.html 再生成
node scripts/build.mjs --check    # ビルド整合性確認
node scripts/browser-check.mjs    # 実ブラウザ通し検証＋スクリーンショット（環境依存）
node scripts/browser-check-ui.mjs # 戦闘UI専用検証（3解像度・最大盤面・糸・詳細）
node scripts/browser-check-card-ui.mjs # カードUI検収（採用7種・手札枚数・最大配置・操作）
node scripts/browser-check-constellation.mjs # 星座マップ検収（カメラ・収集・完成演出）
node scripts/browser-check-workshop.mjs # 時空魔法工房検収（強化3方式・演出・2解像度）
node scripts/browser-check-library.mjs # 時空の記憶書庫検収（召喚・5章・収集報酬）
node scripts/browser-check-deck-room.mjs # デッキ編成室検収（3操作・保存・分析・2解像度）
node scripts/browser-check-ticket-office.mjs # 切符売り場検収（施設・交換所・召喚・記念切符）
node scripts/ticket-economy.mjs   # 経済・排出確率試算（results/ticket-economy.json）
node scripts/constellation-balance.mjs # 生成実測10000シード＋変更前後バランス比較
node scripts/browser-check-finalboss.mjs # 最終ボス覚醒検収（予告・演出・敗北・省略）
node scripts/finalboss-balance.mjs . new # 最終ボス単独/ルート実測200シード
node scripts/browser-check-phase041.mjs # Phase 04.1検収（工房一括強化・敵Lv5表示）
node scripts/phase041-balance.mjs . new # Phase 04.1単独/ルート/費用実測200シード
```

## 構成
- `src/data/cards.js` カード/リーダー/法則マスター、`src/data/enemies.js` 敵7種、`src/data/run-masters.js` 祝福・呪い・一時強化・イベント・報酬表
- `src/engine/engine.js` 戦闘エンジン（効果解決順序・トークン・再召喚・ボス・ゲージ・台帳・状態検証）
- `src/run/run.js` マップ生成/検証、報酬、イベント、休憩/編集、プロフィール/ラン保存
- `src/ai/rule-agent.js` 観測＋合法手のみのルールAI（傾向別重み）
- `src/data/assets.js` 素材マニフェスト（安定ID参照。画像差し替えはここだけ更新）
- `src/ui/` 画面（戦闘は2.5D見開き絵本UI）、`assets/` 採用済み少女PNG＋検証用素材（見開き背景・迷子の紙兵）＋仮素材。素材一覧は報告書参照

## ソースコード管理（Phase 59追加）

開発用ソース（`src/`・`tests/`・`scripts/`・`docs/`）をGit管理へ追加するための
整備として、`.gitignore` と棚卸しスクリプト `scripts/source-inventory.mjs` を用意した。
追加対象・容量・手順・限界（素材原本が無いと配布ビルドを完全再生成できない）は
`docs/SOURCE_MANAGEMENT.md` を参照。公開リポジトリへの追加は承認後に実施する。

```sh
node scripts/build.mjs --check    # ビルド整合性確認
npm test                          # 自動テスト全件
node scripts/build-dist.mjs --out-dir=.tmp-dist-out  # 配布ビルド生成
node scripts/source-inventory.mjs # ソース追加対象の棚卸し
```
