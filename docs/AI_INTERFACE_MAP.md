# Phase 06C 共通AI基盤への対応表（Phase 01時点）

Phase 06C `docs/COMMON_AI_INTERFACE.md` と `src/cgai/common/adapter.py` の `GameAdapter` 契約に対する、新作『境界列車と幻想の絵本』の対応状況。Pythonをブラウザへimportせず、旧モデル重みを新作互換とみなさない。Python版GameAdapter実装・PIMC/PPO接続は後続フェーズ。

## バージョン宣言（案）

| 対象 | 新作の値 |
|---|---|
| game_id | `storybook-boundary-train` |
| ルール | `storybook-rules-p01-1.0` |
| 観測スキーマ | `storybook-obs-p01-1.0`（構造化JSON、数値ベクトル化は未実装） |
| 行動スキーマ | `storybook-act-p01-1.0`（構造化JSON）。攻撃・対象指定は `target.side` 付き（Phase 01.1）。旧形式（side省略）は敵側として正規化受理。マリガンは `{type:'mulligan', side:0, indices:[...]}` |
| 状態スキーマ | `storybook-state-1.0`。deserializeは対応ゲーム/ルールバージョンの明示リスト、型・範囲・上限・整合性・UID重複・乱数状態まで検証し不正データを拒否（Phase 01.1） |
| モデル形式 | 未定（旧 `cgai-web-model-1.0` / `ckpt-1.0` は流用しない） |

## GameAdapter 必須項目との対応

| 契約 | 新作JS側の対応 | 状態 |
|---|---|---|
| 識別 `game_id` / `versions()` | `src/data/cards.js` の定数 | 定義済み（Python宣言は未実装） |
| `seed_allocations()` | 未宣言。評価シードは1..30を使用 | 未実装（接続時に用途別レンジを宣言） |
| `new_game(seed)` | `createBattle({seed, firstPlayer, decks, maxHp, startHp})` 決定的 | 実装済み |
| `clone(state)` | `battle.clone()`（serialize/deserialize経由、RNG状態含む） | 実装済み |
| `current_player` / `player_turns` / `action_count` | `battle.current` / `playerTurns` / `actionCount` | 実装済み |
| `legal_actions(state)` | `battle.legalActions(side)`。マリガン中は操作主体プレイヤー0の任意交換組合せを全列挙（手札4枚=16通り、5枚=32通り）。引数なしはマリガン中プレイヤー0、戦闘中は手番側。敵側（side=1）のマリガン合法手は空 | 実装済み（Phase 01.1で整合） |
| `apply`（検証付き） | `battle.apply(action)`（合法手照合、不正は例外） | 実装済み |
| `apply_unchecked` | なし（探索接続時に追加） | 未実装 |
| `winner(state)` | `battle.result()`（winner/hp/maxHp/turns） | 実装済み |
| `observation(state, player)` | `battle.observation(side)`：自分の手札＋公開情報のみ、相手手札は枚数、失効カードIDは含めない | 実装済み |
| `encode_observation` / `encode_action` / `decode_action` | なし | 未実装（学習接続時） |
| `canonical_root_actions` | 恒等でよい見込み | 未検証 |
| 公開履歴 `new_history` 等 | `battle.publicEvents`（seq付き）。履歴オブジェクト分離は未実装 | 部分実装 |
| `determinize(obs, history, rng)` | なし（belief追跡も未実装） | 未実装（PIMC接続時） |
| ネイティブエージェント | `src/ai/rule-agent.js` `chooseAction(obs, legal)`。観測のみ入力、非公開情報不変性テスト合格 | 実装済み |
| `rollout_policy` / `leaf_evaluator` | なし | 未実装 |
| `load_policy_value_model` | なし（旧重みは互換でない） | 未実装 |

## 情報境界

ルールAIは `Agent.choose_from_observation` 相当で、観測・合法手のみを受け取る。相手手札・山札順だけを変更しても同じ観測・同じ判断になることを自動テストで検証済み（tests/engine.test.mjs 観点9）。

## 接続手順（後続）

1. Python側に本作エンジン（またはJSエンジンへのブリッジ）を用意し、`cgai/adapters/storybook.py` として上表の未実装項目を埋める。
2. 観測/行動の数値符号化と指紋、シード割当を宣言する。
3. 契約テスト（決定性、符号化往復、決定化の公開射影一致、非公開情報不変性、バージョン不一致拒否）を追加してから共通PIMC・評価・PPOへ接続する。

## Phase 02 更新
- 観測 `storybook-obs-p02-1.0`：盤面（トークン/生成源含む）、墓地個体、修理ゲージ、破壊数、ボス予告（announcements）、ラン効果、実効コスト、敵手札枚数のみ。
- 行動 `storybook-act-p02-1.0`：mulligan（全組合せ列挙）、play（対象側指定／墓地個体指定）、attack（対象側指定）、leaderSkill（墓地個体指定可）、endTurn。合法手はエンジンが確定し、AIは観測＋合法手のみで判断（非公開情報不変性テスト済み）。
- ラン層API（src/run/run.js）：マップ生成/検証、報酬抽選、イベント、休憩/編集、プロフィール/ラン保存。乱数は用途別にシード導出し、再読込でリロールしない。
- PIMC/PPO・belief・決定化・Python GameAdapterは未実装。旧モデル重みは新作に適用しない。

## Phase 03 更新
- 観測に `leaderLevels`（両リーダーLv）と `cardLevels`（陣営別カードLvマップ、味方のみ非空）を追加。相手手札内容・山札順序は従来どおり含めない。カード性能は `resolveCard(cardId, level)` の解決済み定義をエンジン・合法手・ルールAI・説明文・アニメーションが共通参照し、グローバルカードマップは書き換えない。敵同IDはLv1固定。
- リーダー性能は `resolveLeader(leaderId, level)` で解決し、出発時スナップショット（`run.growthSnapshot`）でラン中固定。ラン中のEXPレベルアップはプロフィールへ即時記録されるが当該ランには反映しない。
- ラン層API追加: `upgradeCard` / `useMemoryFragments` / `selectOutfit` / `applyExchange` / `pendingExchangeOffers` / `openBossPrep` / `closeBossPrep` / `bossPrepDeckEdit` / `grantLeaderExp` / `conditionRewardStatus` / `validateProfileRun`。いずれもUI非依存の検証付き純粋寄り関数で、失敗時は無変更。
- 保存バージョン: profile `phase03-profile-1.0` / run `phase03-run-1.0`。旧Phase02セーブは移行（周回数は捏造せず `legacyUnknown` 明示）。改変・スナップショット不整合・Hard/未制作国・未解放衣装は拒否。
- 国/難易度/路線は `COUNTRIES` / `DIFFICULTIES` / `ROUTE_GRAPH` として分離。Phase 03で出発可能なのはおもちゃの国Normalのみ。
- PIMC/PPO本接続・belief・決定化は未実装のまま。旧モデル重みは新作互換とみなさない。
