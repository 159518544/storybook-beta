# 『境界列車と幻想の絵本』Phase 05.1 操作性改善・音響基盤 報告書

基準: Closed Beta 0.2.3（`workspace/storybook-museb-beta02.3/` 原本保持）
作業: 独立コピー `workspace/storybook-museb-phase05.1/`
公開: していない（GitHub更新は確認後、開発者側）
版表示: 「Closed Beta 0.2 / Analytics 1」のまま変更なし

戦闘仕様・カード性能・報酬・育成バランス・セーブ形式（キー／スキーマ／ID）・
GA4（22イベント・同意・環境隔離）は変更していない。
オート攻略・好感度・デッキ編成UIの大規模変更は対象外として実施していない。

## 1. 境界駅の時計（反時計回り）

- `src/ui/station-fx.js`: 時針・分針・秒針の経過項を負にし、通常時から
  反時計回りに動くようにした。時空を逆行する境界駅の演出。
- 既存背景・盤面デザインは維持。出発時の逆回転加速演出は同方向のため整合。
- ゲーム内時間・乱数・セーブには無影響（表示専用）。
- 演出省略（`?fx=skip`）・prefers-reduced-motion では従来どおり静止。

## 2. 施設間の直接移動

- デッキ編成室に「修復工房へ →」（`deck-to-workshop`）、
  修復工房に「デッキ編成へ →」（`workshop-to-deck`）を追加。
- 編成室→工房では未保存の編集中構成を破棄も保存もせず保持し、
  戻った際にそのまま編集を続けられる。フィルタ（検索・所属・種別・
  レア度・並び替え）と所持/編成リストのスクロール位置も保持・復元。
- 工房側もフィルタ・選択カード・リストスクロール位置を保持。
- 工房で強化したカードは、編成画面に戻った際に最新Lv・性能で表示される
  （編成画面は描画時にプロフィールの現在Lvから解決するため）。
- ボタンは通常の `<button>` で、既存の矢印キー／Enter／Esc操作に対応。

## 3. 素材の簡易コピー対策

- 画像の右クリックメニュー抑制（`contextmenu`）、画像ドラッグ禁止
  （`draggable=false`＋`dragstart`抑制＋CSS `-webkit-user-drag:none`）。
- 装飾画像・ゲームUIの不要なテキスト選択抑制（`user-select:none`）。
- スマートフォン長押しメニュー抑制（`-webkit-touch-callout:none`）。
- セーブデータ出力・報告機能・テキスト入力（textarea/input/select/
  contenteditable）は対象外として従来どおり選択・コピー可能。
- **限界**: 開発者ツール、スクリーンショット、ネットワーク取得による
  素材取得は防止できない。あくまで簡易対策である。

## 4. 音響システム（`src/session/audio.js`）

共通モジュールで一元管理する。

- BGMループ再生、画面遷移時のクロスフェード（700ms）。
- マスター／BGM／効果音の個別音量、ミュート。
- 設定はセーブ本体と分離した専用キー `storybook-audio-settings-v1` へ
  永続保存（既存セーブ互換を維持。壊れた保存値は既定値で継続）。
- 初回操作（pointerdown/keydown）後に再生開始（自動再生制限対応）。
  それまでは再生したいBGMを保留し、操作後に開始する。
- ページ非表示時はBGMを一時停止し、表示復帰で再開。
- 同一BGMの二重再生防止（同一IDは作り直さない）。
- 音声ファイル読込失敗時はその音だけ無音で継続し、再試行しない。
- 音声は場面ごとに遅延読込（初期ロードで全音声を読まない）。
  合計約2.7MB、1場面あたりBGM1曲のみ。

### 場面→BGM対応

| BGM ID | 場面 | 方向性 |
|---|---|---|
| bgm_title | タイトル | 幻想的なオルゴール |
| bgm_station | 境界駅 | ピアノと時計音 |
| bgm_facility | 各施設 | 穏やかで落ち着いた曲 |
| bgm_train | 列車・世界選択 | 神秘的な宇宙旅行 |
| bgm_map_toy | 星座マップ（イベント/休憩/報酬/交換/ボス前含む） | 童話・冒険 |
| bgm_battle_toy | 通常戦闘 | 軽快な人形劇 |
| bgm_elite_toy | 強敵・中ボス | 不穏な人形劇 |
| bgm_boss_toy | 最終ボス | 悲しく幻想的な旋律 |
| bgm_awaken_toy | ボス覚醒（覚醒開始イベントで切替） | 緊迫感と悲壮感 |
| bgm_victory | 勝利（結果画面） | 短い達成演出 |
| bgm_defeat | 敗北（結果画面） | 静かで切ない曲 |

## 5. BGM・SE素材

- 全てオリジナルの仮素材を自前合成で制作（`scripts/generate-audio.py`、
  決定的・再実行可能）。既存ゲーム楽曲・権利不明音源は不使用。
- 形式: MP3（BGM 64kbpsステレオ／SE 48kbpsモノラル、22050Hz）。
  BGMは減衰・残響をループ末尾から先頭へ回り込ませ、継ぎ目に配慮。
- 正式音源へは `assets/audio/` の同名ファイル差し替えだけで対応できる。
  ID→ファイル対応の正は `src/session/audio.js` の
  `BGM_TRACKS` / `SE_TRACKS`。欠落時は無音フォールバック。
- 正式採否未明示のため全て provisional。

### 作成済み一覧（38点、合計2,782,687 bytes）

詳細（SHA-256全文）は `assets/asset_manifest.json` の
`phase051_audio_20261221` に登録。

| ID | ファイル | 長さ | サイズ | SHA-256（先頭） |
|---|---|---|---|---|
| bgm_awaken_toy | assets/audio/bgm/bgm_awaken_toy.mp3 | 30.5s | 239KB | `eb901530a00c0607…` |
| bgm_battle_toy | assets/audio/bgm/bgm_battle_toy.mp3 | 29.11s | 228KB | `a4673d8ea8f70c0c…` |
| bgm_boss_toy | assets/audio/bgm/bgm_boss_toy.mp3 | 30.5s | 239KB | `427b9967e4be11c8…` |
| bgm_defeat | assets/audio/bgm/bgm_defeat.mp3 | 27.72s | 217KB | `43ca7ec48789b794…` |
| bgm_elite_toy | assets/audio/bgm/bgm_elite_toy.mp3 | 34.31s | 269KB | `f9a74da6b519f3f8…` |
| bgm_facility | assets/audio/bgm/bgm_facility.mp3 | 32.02s | 251KB | `c0e576b74417c2e2…` |
| bgm_map_toy | assets/audio/bgm/bgm_map_toy.mp3 | 40.02s | 313KB | `e363b13ddc864392…` |
| bgm_station | assets/audio/bgm/bgm_station.mp3 | 26.69s | 209KB | `4f6a65191b5afef9…` |
| bgm_title | assets/audio/bgm/bgm_title.mp3 | 29.11s | 228KB | `508ed7d92e405573…` |
| bgm_train | assets/audio/bgm/bgm_train.mp3 | 35.58s | 279KB | `3d975f7e8bbd00d8…` |
| bgm_victory | assets/audio/bgm/bgm_victory.mp3 | 9.62s | 76KB | `066f93a20ce1ddfa…` |
| se_attack | assets/audio/se/se_attack.mp3 | 0.2s | 2KB | `8e6c6e82a075ad98…` |
| se_awaken | assets/audio/se/se_awaken.mp3 | 2.1s | 13KB | `e9ae5bafc541af39…` |
| se_book_open | assets/audio/se/se_book_open.mp3 | 0.77s | 5KB | `f8809833a79c4a90…` |
| se_buff | assets/audio/se/se_buff.mp3 | 0.98s | 6KB | `9697df05dda92e84…` |
| se_cancel | assets/audio/se/se_cancel.mp3 | 0.58s | 4KB | `d9a87c6fdad1b6e5…` |
| se_card_get | assets/audio/se/se_card_get.mp3 | 1.06s | 7KB | `ee464fb49dc5f74f…` |
| se_card_play | assets/audio/se/se_card_play.mp3 | 0.37s | 3KB | `35ad1ced3d3b5c30…` |
| se_chest | assets/audio/se/se_chest.mp3 | 1.46s | 9KB | `10989bb947ff8df3…` |
| se_confirm | assets/audio/se/se_confirm.mp3 | 0.61s | 4KB | `7751c030f9e80f47…` |
| se_damage | assets/audio/se/se_damage.mp3 | 0.3s | 2KB | `1421323d0b322ae9…` |
| se_destroy | assets/audio/se/se_destroy.mp3 | 0.57s | 4KB | `e358827ee262eec9…` |
| se_draw | assets/audio/se/se_draw.mp3 | 0.18s | 2KB | `4ae1dbbf9553604d…` |
| se_facility_enter | assets/audio/se/se_facility_enter.mp3 | 1.22s | 8KB | `63b29062e53b18f8…` |
| se_fusion | assets/audio/se/se_fusion.mp3 | 1.46s | 9KB | `4c20bb47b207514f…` |
| se_get_sr | assets/audio/se/se_get_sr.mp3 | 1.62s | 10KB | `e8e09da3bd68c2b1…` |
| se_get_ur | assets/audio/se/se_get_ur.mp3 | 2.32s | 14KB | `332f9ebed9f0326f…` |
| se_guard | assets/audio/se/se_guard.mp3 | 0.52s | 4KB | `648ceaffa8ec520d…` |
| se_heal | assets/audio/se/se_heal.mp3 | 1.28s | 8KB | `f0fb182377135aee…` |
| se_leader_levelup | assets/audio/se/se_leader_levelup.mp3 | 1.7s | 10KB | `f9ff3dd237695f0b…` |
| se_magic | assets/audio/se/se_magic.mp3 | 1.0s | 6KB | `08d74661124f8ea9…` |
| se_page_turn | assets/audio/se/se_page_turn.mp3 | 0.34s | 3KB | `e3c752e00fa05bdf…` |
| se_select | assets/audio/se/se_select.mp3 | 0.2s | 2KB | `045486ecb396ef4b…` |
| se_summon | assets/audio/se/se_summon.mp3 | 1.16s | 7KB | `0a503de550eb6e79…` |
| se_summon_gacha | assets/audio/se/se_summon_gacha.mp3 | 1.83s | 11KB | `db922fada0f62bf6…` |
| se_ticket | assets/audio/se/se_ticket.mp3 | 0.9s | 6KB | `7721bfdb61181f22…` |
| se_turn_end | assets/audio/se/se_turn_end.mp3 | 0.77s | 5KB | `46e80856ab05ff0d…` |
| se_upgrade | assets/audio/se/se_upgrade.mp3 | 1.37s | 8KB | `d09703f4c1944011…` |

### 未制作

- 正式BGM・正式SEは未制作（上記は全て仮素材 provisional）。
- UR獲得SE（`se_get_ur`）は予約枠として作成済み。現行プールに
  無属性URが無いため通常は鳴らないが、UR出現時は自動で使われる。

## 6. 効果音の接続

原則として操作・行動の確定時に再生し、ホバー等の選択プレビューでは鳴らさない。
同一SEの連打はクールダウンで間引き、同時再生は最大6音まで。

- UI系7: 選択／決定／キャンセル／施設入室／絵本を開く／ページめくり／切符発行
  （ボタン・施設選択の確定操作に接続）
- 戦闘系13: ドロー／カード使用／召喚／通常攻撃／ダメージ／防壁／破壊／
  回復／バフ／魔法／人形合成／ボス覚醒／ターン終了
  （エンジン公開イベントに対応。効果不発時は成功系SEを鳴らさない。
  防壁SEは防壁ユニットへの攻撃時）
- 育成・報酬系7: カード獲得（SR/URは専用SEへ分岐）／カード強化／
  リーダーレベルアップ／宝箱開封／通常召喚／SR獲得／UR獲得（予約枠）
- 演出省略時もSEは結果（勝敗・乱数・報酬・セーブ）に影響しない。

## 7. 音響設定UI

- タイトルメニューに「音響設定」を追加（ダイアログ）。
- ゲーム内設定（セーブデータ管理ダイアログ）にも同じ設定欄を追加。
- マスター／BGM／効果音スライダー、ミュート切替、効果音テストボタン。

## 8. 変更ファイル一覧

| ファイル | 内容 |
|---|---|
| `src/session/audio.js` | 新規。音響マニフェスト＋共通マネージャ |
| `src/ui/app.js` | BGM同期、SE接続、音響設定UI、施設間移動、コピー対策、初回操作unlock |
| `src/ui/station-fx.js` | 時計を反時計回りに |
| `src/ui/style.css` | コピー対策CSS、施設間移動ボタン、音響設定UI |
| `scripts/build.mjs` | audio.js を連結対象に追加 |
| `scripts/build-dist.mjs` | 配布ビルドの参照収集に mp3 を追加 |
| `scripts/generate-audio.py` | 新規。音響素材の自前合成（再現用） |
| `scripts/browser-check-phase051.mjs` | 新規。実ブラウザ検証21件 |
| `scripts/browser-check-station-clock.mjs` | タイトル経由・反時計回り前提へ更新 |
| `tests/phase051-audio.test.mjs` | 新規。自動テスト11件 |
| `assets/audio/bgm/*.mp3` | BGM 11点（新規） |
| `assets/audio/se/*.mp3` | SE 27点（新規） |
| `assets/asset_manifest.json` | 音響マニフェスト追記 |
| `index.html` | ビルド生成物 |
| `docs/PHASE05_1_REPORT.md` | 本報告書 |
| `screenshots/phase051-*.png` | 検証スクリーンショット5点 |

削除対象ファイル: なし。

## 9. 検証結果

- 自動テスト: **422件全合格**（既存411件＋新規11件）。
  セーブ互換テスト含め既存期待値の変更なし。
- 実ブラウザ `scripts/browser-check-phase051.mjs`: **21/21合格**
  （音声欠落時継続、音量保存・復元、再読込直後は未再生→初回操作で再生、
  境界駅/施設BGM切替、時計反時計回り、右クリック・ドラッグ抑制、
  施設間移動のフィルタ/スクロール/構成保持、工房強化の反映と強化SE、
  Esc操作、スマホ幅、ページエラーなし、GA外部送信なし）。
- 既存実ブラウザ回帰: station-clock 19/19、beta023 6/6、beta02 21/21。
- 配布ビルド（build-dist）で音声38点が dist へ入り、
  サブパス配信検証で mp3 が 200 で取得できることを確認。
  dist全体は約23MB（音声分 約2.7MB増）。
- 戦闘・報酬・GA4への影響なし（既存テスト全合格、GA外部送信0件）。
- スマートフォン実機での音声再生は未確認（スマホ幅の実ブラウザ確認のみ）。
  iOS Safari の自動再生制限下でも初回タップで開始する設計だが実機未検証。

## 10. 既知の制限・残課題

- BGM/SEは仮素材（provisional）。正式音源の採否・差し替え待ち。
- MP3のエンコーダ遅延によりループ継ぎ目にごく短い無音が入る場合がある。
- コピー対策は簡易対策であり、開発者ツール・スクリーンショット等による
  取得は防止できない。
- バランス判断・GA実データ確認等の既存残課題は変更なし。

## 11. 差分ZIP

- 適用対象: Closed Beta 0.2.3（beta023差分適用後）。
  基準 `index.html` SHA-256:
  `51c1d9d7826e4f972b7ede99bdc0bf5ca0b39ad0c300a218491e4b25d091cf2e`
- 開発用: `storybook-phase051-source-patch.zip`
- 公開用: `storybook-phase051-github-pages-patch.zip`
  （最新index.html＋追加音声38点＋削除対象一覧・更新手順。
  未変更画像は含めない）
- 削除対象: なし。
- 基準コピーへ開発用差分を実際に適用し、ビルド整合・自動テスト・
  実ブラウザ検証が合格することを確認済み（詳細は提出報告）。
