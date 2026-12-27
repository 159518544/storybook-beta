// Phase 06.7.1 共通保存ステートマシン基盤。
// 保存確定処理（commit.js）の状態遷移を一元管理する。状態・許可遷移・
// 禁止遷移の定義はここが正本で、仕様書 docs/SAVE_STATE_MACHINE.md と一致させる。
// このモジュール自体は保存・復元などの副作用を持たない（遷移の検証と記録のみ）。

export const SAVE_STATES = Object.freeze([
  'IDLE',       // 待機（未確定の保存なし）
  'PREPARING',  // 条件検証 → 退避 → 候補作成
  'VALIDATING', // 候補の整合性検証
  'SAVING',     // 保存書込み中
  'COMMITTED',  // 保存成功が確定（確定後処理の実行前/実行中）
  'COMPLETED',  // 確定後処理まで完了
  'FAILED',     // 保存失敗・候補保持中（hold/stop型）
  'RECOVERY',   // 書込み結果不明・復旧待ち（再確認または再試行）
  'CONFLICT',   // 他所（別タブ等）の更新と競合・上書き禁止
]);

// 許可遷移表。ここに無い遷移は SaveTransitionError で例外とする。
export const SAVE_TRANSITIONS = Object.freeze({
  IDLE: Object.freeze(['PREPARING']),
  PREPARING: Object.freeze(['VALIDATING', 'FAILED']),
  VALIDATING: Object.freeze(['SAVING', 'FAILED']),
  SAVING: Object.freeze(['COMMITTED', 'FAILED', 'RECOVERY', 'CONFLICT']),
  COMMITTED: Object.freeze(['COMPLETED']),
  // 次の保存処理は COMPLETED から直接開始できる（IDLE への明示リセットも可）。
  COMPLETED: Object.freeze(['IDLE', 'PREPARING']),
  // FAILED/RECOVERY/CONFLICT は未確定状態。保持候補の再試行（SAVING）、
  // 候補破棄（IDLE）、RECOVERY の再確認で確定済みと判明した場合（COMMITTED）
  // のみ許可する。新規候補の作成（PREPARING）へは直接進めない
  // （保持候補を黙って捨てて再抽選・二重取得しないため）。
  // FAILED -> RECOVERY は復元（restore）自体が失敗し手作業の復旧が要る場合。
  FAILED: Object.freeze(['SAVING', 'RECOVERY', 'IDLE']),
  RECOVERY: Object.freeze(['SAVING', 'COMMITTED', 'IDLE']),
  CONFLICT: Object.freeze(['SAVING', 'IDLE']),
});

// 未確定（要対応）状態。hasUnresolvedSave() の判定対象。
export const UNRESOLVED_STATES = Object.freeze(['FAILED', 'RECOVERY', 'CONFLICT']);

// 保存処理種別。
//  restore: 変更復元型。失敗時は変更前へ復元し、再操作でやり直せる。
//  hold:    結果保持型。失敗時は候補（抽選結果等）を保持し、同一候補のまま再試行する。
//  stop:    進行停止型。hold に加え進行停止フラグを立て、復旧まで先へ進ませない。
export const SAVE_KINDS = Object.freeze(['restore', 'hold', 'stop']);

export class SaveTransitionError extends Error {
  constructor(from, to, key) {
    super(`invalid save state transition: ${from} -> ${to}` +
      (key !== undefined ? ` (key: ${String(key)})` : ''));
    this.name = 'SaveTransitionError';
    this.code = 'SAVE_TRANSITION';
    this.from = from;
    this.to = to;
    this.key = key;
  }
}

const HISTORY_LIMIT = 64;

export class SaveMachine {
  constructor(key = undefined) {
    this.key = key;
    this.state = 'IDLE';
    this.history = []; // { from, to, at, meta } 直近 HISTORY_LIMIT 件
  }
  canTransition(to) {
    return (SAVE_TRANSITIONS[this.state] ?? []).includes(to);
  }
  // 許可遷移のみ実行する。禁止遷移は例外とし、状態は変更しない。
  transition(to, meta = undefined) {
    if (!SAVE_STATES.includes(to) || !this.canTransition(to))
      throw new SaveTransitionError(this.state, to, this.key);
    const from = this.state;
    this.state = to;
    this.history.push({ from, to, at: Date.now(), meta });
    if (this.history.length > HISTORY_LIMIT)
      this.history.splice(0, this.history.length - HISTORY_LIMIT);
    return to;
  }
  get unresolved() { return UNRESOLVED_STATES.includes(this.state); }
  get busy() {
    return ['PREPARING', 'VALIDATING', 'SAVING', 'COMMITTED'].includes(this.state);
  }
}

// キーごとのマシン登録簿。commit.js がキー単位の直列化に使う。
const machines = new Map();

export function saveMachineFor(key) {
  let machine = machines.get(key);
  if (!machine) {
    machine = new SaveMachine(key);
    machines.set(key, machine);
  }
  return machine;
}
export function peekSaveMachine(key) { return machines.get(key) ?? null; }
export function allSaveMachines() { return [...machines.values()]; }
