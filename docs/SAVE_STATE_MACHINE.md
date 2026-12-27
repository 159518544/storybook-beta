# 共通保存ステートマシン仕様（Phase 06.7.1）

『境界列車と幻想の絵本』の永続データ変更は、原則として共通保存基盤を経由する。
本書はその状態・遷移・例外処理・機能別適用の正本であり、実装
（`src/session/save-machine.js` の許可遷移表、`src/session/commit.js` の手順）と
一致させる。変えた場合は本書と実装とテストを同時に更新すること。

- 状態遷移の定義: `src/session/save-machine.js`（`SAVE_STATES` / `SAVE_TRANSITIONS`）
- 保存確定手順・公開API: `src/session/commit.js`
- テスト: `tests/phase0671-machine.test.mjs`（既存互換は `tests/phase067.test.mjs`）

本フェーズは基盤のみで、`src/ui/app.js` は未変更。既存の `commitSave` は
`kind` 省略＝変更復元型として従来どおり動作する。結果保持型・進行停止型への
移行は機能ごとに次フェーズ以降で行う（対応表は §7、移行時の注意は §8）。

## 1. 基本原則

1. **保存成功前に成功演出・不可逆遷移をしない。** 成功表示・報酬付与の確定・
   画面遷移は保存成功（`COMMITTED`）後にのみ行う（`onCommit` 内）。
2. **報酬・抽選の二重取得／再抽選を防ぐ。** 抽選結果を含む候補は一度だけ作り、
   保存失敗時は同一候補のまま再試行する（結果保持型・進行停止型）。
3. **自動処理は保存失敗時に停止する**（進行停止型）。未確定のまま周回・進行を
   続けない。
4. **競合時に上書きしない。** 別タブ等の更新を検出したら候補を保持して止まり、
   強制上書きの手段は基盤が提供しない。
5. **確定済みは巻き戻さない。** 保存成功後の確定後処理（演出等）が失敗しても
   ロールバックしない。
6. 新機能では保存失敗時の動作（§3 の3種別）を必ず定義し、正常系・異常系・
   旧セーブ互換のテストを付ける。

## 2. 状態と遷移

### 2.1 状態一覧

| 状態 | 意味 | 分類 |
|---|---|---|
| `IDLE` | 待機。未確定の保存なし | 通常 |
| `PREPARING` | 条件検証 → 退避 → 候補作成の実行中 | 実行中 |
| `VALIDATING` | 候補の整合性検証中 | 実行中 |
| `SAVING` | 保存書込み中 | 実行中 |
| `COMMITTED` | 保存成功が確定。確定後処理（`onCommit`）の実行前／実行中 | 実行中 |
| `COMPLETED` | 確定後処理まで完了 | 通常 |
| `FAILED` | 保存失敗。候補を保持中（結果保持型・進行停止型） | 未確定 |
| `RECOVERY` | 書込み結果不明／復元失敗。復旧待ち | 未確定 |
| `CONFLICT` | 別タブ等の更新と競合。上書き禁止 | 未確定 |

「実行中」状態では同一キーの新規実行・再試行・破棄を受け付けない（busy 拒否）。
「未確定」状態では同一キーへの新規候補作成を受け付けず、保持候補の再試行
（`retrySave`）か明示破棄（`clearPendingSave`）のみ許可する。

### 2.2 状態遷移図

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> PREPARING: commitTransaction 開始
    COMPLETED --> PREPARING: 次の保存処理
    COMPLETED --> IDLE: 明示リセット
    PREPARING --> VALIDATING: 条件検証・退避・候補作成 成功
    PREPARING --> FAILED: 条件検証NG／退避・候補作成 失敗
    VALIDATING --> SAVING: 整合性検証 成功
    VALIDATING --> FAILED: 整合性検証NG
    SAVING --> COMMITTED: 保存成功／結果不明だが verify で確定確認
    SAVING --> FAILED: 保存失敗（保持型）／復元型は復元後 IDLE へ
    SAVING --> RECOVERY: 書込み結果不明（未確認）／復元自体の失敗
    SAVING --> CONFLICT: 競合検出（上書きしない）
    COMMITTED --> COMPLETED: onCommit 完了（失敗しても遷移）
    FAILED --> SAVING: retrySave（同一候補）
    FAILED --> RECOVERY: 復元自体の失敗
    FAILED --> IDLE: clearPendingSave／復元完了
    RECOVERY --> SAVING: retrySave（verify 未確定なら再保存）
    RECOVERY --> COMMITTED: retrySave 時の verify で確定確認
    RECOVERY --> IDLE: clearPendingSave
    CONFLICT --> SAVING: retrySave（競合を再判定）
    CONFLICT --> IDLE: clearPendingSave
```

### 2.3 許可遷移表（正本は `SAVE_TRANSITIONS`）

| 遷移元 | 許可される遷移先 | 遷移条件 |
|---|---|---|
| `IDLE` | `PREPARING` | `commitTransaction` 開始 |
| `PREPARING` | `VALIDATING`, `FAILED` | 条件検証・退避・候補作成の成否 |
| `VALIDATING` | `SAVING`, `FAILED` | 候補の整合性検証の成否 |
| `SAVING` | `COMMITTED`, `FAILED`, `RECOVERY`, `CONFLICT` | 保存結果（§5） |
| `COMMITTED` | `COMPLETED` | `onCommit` 実行後（成否によらない） |
| `COMPLETED` | `IDLE`, `PREPARING` | 明示リセット／次の保存処理開始 |
| `FAILED` | `SAVING`, `RECOVERY`, `IDLE` | 再試行／復元自体の失敗／破棄・復元完了 |
| `RECOVERY` | `SAVING`, `COMMITTED`, `IDLE` | 再試行（再保存）／verify 確定／破棄 |
| `CONFLICT` | `SAVING`, `IDLE` | 再試行（競合再判定）／破棄 |

表にない遷移はすべて禁止遷移とし、`SaveTransitionError`
（`code: 'SAVE_TRANSITION'`、`from` / `to` / `key` 付き）を投げて状態を変更しない。
代表的な禁止遷移:

- `IDLE → SAVING` / `PREPARING → SAVING`: 検証・候補作成を飛ばした保存。
- `SAVING → COMPLETED`: 保存確定（`COMMITTED`）を経ない完了＝成功演出の先行。
- `COMMITTED → FAILED` / `COMPLETED → FAILED`: 確定後のロールバック。
- `FAILED → PREPARING` / `RECOVERY → PREPARING` / `CONFLICT → PREPARING`:
  保持候補を黙って捨てた新規候補作成（再抽選・二重取得の原因）。

### 2.4 各状態の許可操作・例外処理

| 状態 | 許可操作 | 例外・失敗時の扱い |
|---|---|---|
| `IDLE` / `COMPLETED` | `commitTransaction` 開始 | — |
| `PREPARING` | （内部）`validate`→`snapshot`→`apply` | 条件検証NG: 候補を作らず `FAILED→IDLE`、戻り値 `rejected:true`。退避・候補作成失敗: `restore` で復元し `IDLE`。復元自体が失敗したら `RECOVERY` で保持 |
| `VALIDATING` | （内部）`validateResult(result)` | NG: 不正候補は保持せず `restore` して `IDLE`（種別によらない） |
| `SAVING` | （内部）`save(result)` | §5 の結果分類に従う |
| `COMMITTED` | （内部）`onCommit(result)` | 失敗してもロールバックせず `COMPLETED`。戻り値は `ok:true`＋`commitError` |
| `FAILED` | `retrySave` / `clearPendingSave` | 再試行は同一候補で `SAVING` へ。`apply` 等は再実行しない |
| `RECOVERY` | `retrySave`（まず `verify` 再確認）/ `clearPendingSave` | `verify` で確定確認できれば保存を再実行せず `COMMITTED`。未確定なら同一候補で再保存 |
| `CONFLICT` | `retrySave`（競合再判定）/ `clearPendingSave` | 上書きしない。戻り値に `conflict:true, overwrite:false` と案内文を含む |

## 3. 保存処理種別（`opts.kind`）

| 種別 | 名称 | 保存失敗時の動作 | 用途 |
|---|---|---|---|
| `'restore'`（既定） | 変更復元型 | `restore(before, error)` で変更前へ復元し `IDLE` へ。プレイヤーは再操作でやり直せる | 消費を伴う操作・設定変更など、やり直しが安全なもの |
| `'hold'` | 結果保持型 | 候補（`result`）を保持して `FAILED`。`retrySave(key)`／戻り値の `retry()` で**同一候補のまま**再試行（`apply` 再実行なし） | 報酬・抽選結果など、再抽選・二重取得を防ぐもの |
| `'stop'` | 進行停止型 | `hold` に加え `stopped:true`（進行停止フラグ）。呼び出し側は復旧まで進行・自動処理を止める | オート攻略・ノード進行など、未確定のまま進むと不整合になるもの |

競合（`CONFLICT`）と書込み結果不明（`RECOVERY`）は種別によらず候補を保持する
（復元すると相手の更新や実際に保存された内容と食い違うため）。
再試行に入った候補は、その後の通常失敗でも保持を続ける。

## 4. 実行順序とコールバック

```
条件検証 validate()
  → 退避 snapshot()               … before を保持
  → 候補作成 apply()              … result（抽選・消費・付与の候補はここで一度だけ確定）
  → 整合性検証 validateResult(result)
  → 保存 save(result)
  → 成功時のみ確定 onCommit(result) … 成功演出・通知・画面遷移はここ
失敗時: onFail(info)（通知用。例外は握りつぶし結果を変えない）
```

| オプション | 必須 | 意味 |
|---|---|---|
| `snapshot` | 任意 | 変更前の退避。戻り値を `restore` の第1引数に渡す |
| `apply` | 任意 | 候補作成。戻り値が `result`（保持・再試行の単位） |
| `save` | 任意 | 保存。`result` を受け取る。戻り値・例外の分類は §5 |
| `restore` | 任意 | `restore(before, error)`。変更復元型の失敗時と準備段階の失敗時に呼ぶ |
| `onCommit` | 任意 | 保存成功後の確定処理。失敗してもロールバックしない |
| `kind` | 任意 | `'restore'`（既定）/ `'hold'` / `'stop'`。不正値は `TypeError` |
| `processId` | 任意 | 冪等キー（§6） |
| `validate` | 任意 | 条件検証。`false` または `{ok:false, error}` で却下（候補を作らない） |
| `validateResult` | 任意 | 候補の整合性検証。`false` または `{ok:false, error}` で不正候補として復元 |
| `verify` | 任意 | 書込み結果不明時の再確認。`verify(result)` が `true` / `{committed:true}` / `{ok:true}` なら確定済み |
| `onFail` | 任意 | 失敗通知。`{key, kind, state, error, ...}` を受け取る |

既存API互換: `commitTransaction(key, {snapshot, apply, save, restore, onCommit})`
と `commitInFlight(key)` は従来どおり。`save` が `false` を返す／例外を投げると
保存失敗として扱う点も従来どおり。

## 5. 保存結果の分類（`save` の戻り値・例外）

| `save` の結果 | 分類 | 遷移・戻り値 |
|---|---|---|
| `true` 等（下記以外） | 成功 | `COMMITTED → COMPLETED`、`{ok:true, result}` |
| `false` | 保存失敗 | 種別に従う（復元／保持）。`error.code='SAVE_FAILED'` |
| `{ok:false, error}` | 保存失敗 | 同上（`error` を使う） |
| `{conflict:true}` または例外 `error.code==='SAVE_CONFLICT'` | 競合 | `CONFLICT` で候補保持。`{ok:false, conflict:true, overwrite:false, message}`。上書きしない |
| 例外 `error.code==='SAVE_UNKNOWN'` | 書込み結果不明 | `verify` があれば再確認。確定済みなら成功扱い（`{ok:true, verified:true}`、保存を再実行しない）。未確認なら `RECOVERY` で候補保持（復元しない） |
| その他の例外 | 保存失敗 | 種別に従う |

`verify` 自体が例外を投げた場合は未確定として扱う。

## 6. 直列化・二重実行防止・冪等

- **同一キー直列化**: 同一キーの実行中（再入・二重クリック含む）は
  `{ok:false, busy:true}` で拒否する。`commitInFlight(key)` で実行中判定できる。
- **未確定キーの保護**: `FAILED` / `RECOVERY` / `CONFLICT` のキーへの新規
  `commitTransaction` は `{ok:false, pending:true}` で拒否する。復旧は
  `retrySave(key)`、破棄は `clearPendingSave(key)` で明示する。
- **冪等（`processId`）**: 確定済み `processId` の再実行は処理を行わず
  `{ok:true, duplicate:true, result}` を返す（キーによらない）。確定済み
  `processId` は直近256件まで保持する（上限超過分は古い順に破棄）。
  未確定候補が持つ `processId` での新規実行も `pending:true` で拒否する。
- キーは処理の直列化単位であり、機能ごとに一意にする
  （既存例: `` `commit:${reason}` ``）。別機能同士は並行実行できるため、
  同じ永続データを触る機能同士はキーを共有するか `processId` で守ること。

## 7. 状態取得・復旧API

| API | 戻り値 |
|---|---|
| `saveMachineState(key)` | そのキーの状態（未使用キーは `'IDLE'`） |
| `saveMachineState()` | 全キーの状態マップ `{key: state}` |
| `pendingSave(key)` | 保持候補の公開情報 `{key, kind, state, result, processId, stopped, error, attempts}`。無ければ `null`（コールバックは含めない） |
| `retrySave(key)` | 保持候補のまま保存を再試行した結果。候補が無ければ `{ok:false}`、実行中は `busy:true` |
| `clearPendingSave(key, {restore})` | 候補を破棄して `IDLE` へ戻せたら `true`。`restore:true` で破棄前に変更前へ復元し、復元失敗時は保持を続けて `false` |
| `hasUnresolvedSave()` | どこかに未確定（`FAILED`/`RECOVERY`/`CONFLICT`）があるか。画面遷移・自動処理開始前のガードに使う |
| `saveMachineHistory(key)` | 直近64件の遷移履歴 `[{from, to, at, meta}]`（診断用） |
| `commitInFlight(key)` | 同一キーが実行中か（既存互換） |

戻り値の主なフィールド: `ok` / `result` / `state` / `error` / `busy` /
`pending` / `duplicate` / `conflict` / `overwrite` / `unknown` / `verified` /
`stopped` / `restored` / `rejected` / `phase`（`validate`/`prepare`/`integrity`）/
`commitError` / `restoreError` / `retry()`（保持時の再試行ショートカット）。

## 8. 全機能と保存処理種別の対応表

現行 `src/ui/app.js` の保存経路（`commitSave` 経由と `saveCheckpoint` 直接呼び出し）
を棚卸しし、移行時の種別を定める。「現行」は Phase 06.7.1 時点の実装、
「種別」は本基盤への移行時に適用する分類。抽選・報酬を含むものは結果保持型、
進行を伴うものは進行停止型を原則とする。

### 8.1 変更復元型（`restore`）— 失敗時は変更前へ戻し、再操作でやり直せる

| 機能 | 現行経路 | 備考 |
|---|---|---|
| カード強化（修復工房） | `commitSave('カード強化')` | 消費と強化を一体で復元 |
| リーダー育成 | `commitSave('リーダー育成')` | 同上 |
| 贈り物（好感度） | `commitSave('贈り物')` | 消費と好感度加算を一体で復元 |
| 衣装変更 | `commitSave('衣装変更')` | 設定変更 |
| 世界法則装備 | `commitSave('世界法則装備')` | 設定変更 |
| 切符売り場（交換） | `commitSave('切符売り場')` | 交換は決定的でやり直し安全 |
| 個別ストーリー読了 | `commitSave('個別ストーリー読了')` | 読了フラグ・衣装解放。報酬抽選なし |
| デッキ編成保存・削除・名前変更・代表カード変更・デッキ選択 | `saveCheckpoint` 直接 | 設定変更 |
| リーダー変更 | `saveCheckpoint` 直接 | 設定変更 |
| オート速度変更・オート解除 | `saveCheckpoint` 直接 | 設定変更（進行自体は止めない） |
| 会話・好感度案内・世界法則案内・イベントCG解放・ストーリー中断位置 | `saveCheckpoint` 直接（失敗時継続） | 表示系フラグ。失敗しても進行に影響なし |
| セーブJSON読込・初期化・はじめから | `saveCheckpoint` 直接 | 候補検証後に採用する既存手順を維持 |

### 8.2 結果保持型（`hold`）— 抽選・報酬候補を保持し、同一結果で再試行

| 機能 | 現行経路 | 備考 |
|---|---|---|
| 報酬確定（戦闘・宝箱・イベント報酬の受取） | `saveCheckpoint('報酬確定')`＋再試行導線 | 現行も候補保持＋「保存を再試行する」あり。基盤の `hold` へ移行 |
| 召喚 | `commitSave('召喚')` | **現行は復元型のため失敗時に再抽選余地がある。移行時に `hold` 化し、抽選結果を候補として保持する** |
| 召喚結果確認 | `saveCheckpoint` 直接 | 結果確定と一体で扱う |
| 回想の旅（報酬付与） | `saveCheckpoint('回想の旅')` | 周回報酬の抽選結果を保持 |
| 収集報酬受領・完全収集表紙解放 | `saveCheckpoint` 直接 | 受領済みフラグと報酬を一体保持 |
| 即時交換（報酬カード交換） | `saveCheckpoint('即時交換')` | 交換対象の報酬候補を保持。スキップも同様 |

### 8.3 進行停止型（`stop`）— 未確定の間は進行・自動処理を止める

| 機能 | 現行経路 | 備考 |
|---|---|---|
| オート攻略中の報酬確定・帰還（周回） | `saveCheckpoint`＋一時停止 | 現行も失敗時にオート一時停止。基盤の `stop` へ移行 |
| オート開始・終了・自動停止・停止 | `saveCheckpoint` 直接 | 状態遷移と保存を一体にし、失敗時は開始しない／止めたままにする |
| ノード完了（宝箱・イベント・休憩回復含む） | `saveCheckpoint('ノード完了')` 等 | 進行位置と報酬の不整合防止 |
| 帰還・撤退の確定 | `saveCheckpoint('帰還')` / `('撤退')` | 冒険結果の確定 |
| 出発 | `saveCheckpoint('出発')` | 冒険開始の確定 |
| 戦闘行動・敵行動・戦闘開始（チェックポイント） | `saveCheckpoint` 直接 | 戦闘途中復元の整合性。失敗時は進行を止めて警告 |
| ボス前準備・編成保存（冒険中） | `saveCheckpoint` 直接 | 冒険中デッキ確定 |
| 境界駅から再開・帰還確定（復帰時） | `saveCheckpoint` 直接 | 復帰状態の確定 |
| 別タブ更新の検出時 | 競合としてオート一時停止 | 基盤では `CONFLICT`＋`stop` 相当。上書きしない |

### 8.4 移行時の注意

- 移行は機能ごとに行い、キー・`kind`・`processId`（報酬ID・ノードID等）を定めて
  正常系・保存失敗・再試行・旧セーブ互換のテストを付ける。
- `saveCheckpoint` は現行では失敗時に `false` を返す。競合・結果不明を基盤へ
  伝えるには、保存層が `{conflict:true}` / `SAVE_CONFLICT` / `SAVE_UNKNOWN` を
  返せるようにする拡張が別途必要（本フェーズでは未実施）。
- 未確定候補はメモリ上のみで保持する。再読み込みをまたぐ保持が必要な機能は、
  候補自体をセーブ形式へ含める設計を別途行う（セーブ互換の検証必須）。

## 9. テスト

`tests/phase0671-machine.test.mjs` が以下を検証する。

- 禁止遷移の例外と状態不変、許可遷移表の整合
- 正常遷移列と実行順序（検証→退避→候補→整合性→保存→確定）
- 変更復元型のロールバック、結果保持型の再試行で `apply` 再実行なし
- 進行停止型の `stopped` フラグと明示破棄
- `processId` 冪等、二重実行拒否、未確定キーへの新規実行拒否
- 競合（戻り値・例外コード両形式）と上書きなし
- 書込み結果不明の `verify`（確定確認で成功／未確定で `RECOVERY`）
- `onCommit` 失敗時のロールバックなし
- 復元自体の失敗が `RECOVERY` として残ること
- 性能: 1000回 commit の所要時間を出力し上限を assert
