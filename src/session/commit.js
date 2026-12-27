// Phase 06.7 保存確定処理の共通化 / Phase 06.7.1 共通保存ステートマシン基盤。
// 手順: 条件検証(validate) → 退避(snapshot) → 候補作成(apply)
//       → 整合性検証(validateResult) → 保存(save) → 成功時のみ確定(onCommit)。
// 状態遷移は save-machine.js の許可遷移表で管理し、禁止遷移は例外とする。
// 仕様の正本は docs/SAVE_STATE_MACHINE.md。
//
// 保存処理種別 opts.kind:
//  'restore'（変更復元型・既定）: 失敗時は restore(before, error) で変更前へ復元。
//  'hold'（結果保持型）: 失敗時は候補(result)を保持し、retrySave(key) / 戻り値の
//        retry() で同一候補のまま再試行する（apply を再実行しない＝再抽選防止）。
//  'stop'（進行停止型）: hold に加え stopped フラグを立て、復旧まで進行を止める。
//
// 既存API互換: commitTransaction(key, {snapshot, apply, save, restore, onCommit})
// と commitInFlight(key) は従来どおり（kind 省略時は restore 型）。
import {
  SAVE_STATES, SAVE_TRANSITIONS, SAVE_KINDS, UNRESOLVED_STATES,
  SaveTransitionError, SaveMachine,
  saveMachineFor, peekSaveMachine, allSaveMachines,
} from './save-machine.js';

const inFlight = new Set();          // 実行中キー（直列化・二重実行防止）
const pending = new Map();           // key -> 保持中候補レコード（未確定）
const committedProcesses = new Map(); // processId -> { key, result }（冪等）
const COMMITTED_PROCESS_LIMIT = 256;

function notifyFail(record, info) {
  if (!record.onFail) return;
  try { record.onFail(info); } catch { /* 通知失敗は元の結果を変えない */ }
}
function verifyCommitted(record) {
  if (!record.verify) return false;
  try {
    const v = record.verify(record.result);
    return v === true || v?.committed === true || v?.ok === true;
  } catch { return false; }
}
function registerProcess(record) {
  if (record.processId == null) return;
  committedProcesses.set(record.processId,
    { key: record.key, result: record.result });
  while (committedProcesses.size > COMMITTED_PROCESS_LIMIT)
    committedProcesses.delete(committedProcesses.keys().next().value);
}
// 保存確定後の処理。onCommit が失敗しても保存済みのためロールバックしない。
function finalizeCommit(record, extra = {}) {
  const machine = saveMachineFor(record.key);
  registerProcess(record);
  pending.delete(record.key);
  let commitError;
  if (record.onCommit) {
    try { record.onCommit(record.result); } catch (e) { commitError = e; }
  }
  machine.transition('COMPLETED');
  return { ok: true, result: record.result, state: 'COMPLETED',
    ...(commitError ? { commitError } : {}), ...extra };
}
function holdPending(record, state, error, extra = {}) {
  record.error = error;
  pending.set(record.key, record);
  const out = { ok: false, error, state, pending: true,
    kind: record.kind, stopped: record.kind === 'stop',
    result: record.result, retry: () => retrySave(record.key), ...extra };
  notifyFail(record, { key: record.key, kind: record.kind, state, error,
    result: record.result, stopped: out.stopped });
  return out;
}

// SAVING 状態から保存を試みる。初回・再試行で共通。
// holdOnFailure: 失敗時に候補を保持するか（再試行では常に保持を続ける）。
function attemptSave(record, { holdOnFailure }) {
  const machine = saveMachineFor(record.key);
  record.attempts++;
  let saved;
  try {
    saved = record.save ? record.save(record.result) : true;
    if (saved === false) {
      const e = new Error('save failed'); e.code = 'SAVE_FAILED'; throw e;
    }
    if (saved && typeof saved === 'object' && saved.ok === false)
      throw saved.error ?? new Error('save failed');
  } catch (error) {
    if (error?.code === 'SAVE_CONFLICT') saved = { conflict: true, error };
    else if (error?.code === 'SAVE_UNKNOWN') {
      // 書込み結果不明: 保存内容を再確認できれば確定扱い（重複実行しない）。
      // 確認できない場合は復元も再抽選もせず RECOVERY で候補を保持する。
      if (verifyCommitted(record)) {
        machine.transition('COMMITTED');
        return finalizeCommit(record, { verified: true });
      }
      machine.transition('RECOVERY');
      return holdPending(record, 'RECOVERY', error, { unknown: true });
    } else if (!holdOnFailure) {
      // restore型: 変更前へ復元して解決済み（IDLE）に戻す。
      machine.transition('FAILED');
      let restoreError;
      if (record.restore) {
        try { record.restore(record.before, error); }
        catch (e) { restoreError = e; }
      }
      if (restoreError) {
        machine.transition('RECOVERY');
        return holdPending(record, 'RECOVERY', error, { restoreError });
      }
      machine.transition('IDLE');
      notifyFail(record, { key: record.key, kind: record.kind,
        state: 'IDLE', error, restored: true });
      return { ok: false, error, state: 'IDLE', restored: true };
    } else {
      machine.transition('FAILED');
      return holdPending(record, 'FAILED', error);
    }
  }
  if (saved && typeof saved === 'object' && saved.conflict === true) {
    // 競合: 相手の更新を上書きしない。候補は保持し、再試行時も save 側が
    // 競合を再判定する（基盤は強制上書きの手段を提供しない）。
    machine.transition('CONFLICT');
    const error = saved.error ?? new Error('save conflict');
    if (!error.code) error.code = 'SAVE_CONFLICT';
    return holdPending(record, 'CONFLICT', error, { conflict: true,
      overwrite: false,
      message: '別の更新と競合したため上書きしていません。' +
        '最新の状態を確認してから再試行してください。' });
  }
  machine.transition('COMMITTED');
  return finalizeCommit(record);
}

// PREPARING/VALIDATING での失敗。候補が未完成・不正なため保持せず、
// restore があれば変更前へ復元して IDLE へ戻す（種別によらない）。
function failPreparation(record, phase, error, { restore }) {
  const machine = saveMachineFor(record.key);
  machine.transition('FAILED');
  let restoreError;
  if (restore && record.restore) {
    try { record.restore(record.before, error); }
    catch (e) { restoreError = e; }
  }
  if (restoreError) {
    machine.transition('RECOVERY');
    return holdPending(record, 'RECOVERY', error, { phase, restoreError });
  }
  machine.transition('IDLE');
  notifyFail(record, { key: record.key, kind: record.kind, state: 'IDLE',
    phase, error });
  return { ok: false, error, state: 'IDLE', phase,
    ...(phase === 'validate' ? { rejected: true } : {}) };
}

export function commitTransaction(key, opts = {}) {
  const { snapshot, apply, save, restore, onCommit,
    kind = 'restore', processId, validate, validateResult, verify, onFail,
  } = opts;
  if (!SAVE_KINDS.includes(kind))
    throw new TypeError(`unknown save kind: ${String(kind)}`);
  // 冪等: 確定済み processId は再実行しない。
  if (processId != null && committedProcesses.has(processId))
    return { ok: true, duplicate: true,
      result: committedProcesses.get(processId).result,
      state: saveMachineState(key) };
  if (inFlight.has(key))
    return { ok: false, busy: true, error: new Error('commit in progress'),
      state: saveMachineState(key) };
  const machine = saveMachineFor(key);
  // 未確定候補があるキーへ新規候補を作らない（保持候補の喪失・再抽選防止）。
  // 復旧は retrySave(key)、破棄は clearPendingSave(key) で明示する。
  if (pending.has(key) || machine.unresolved)
    return { ok: false, pending: true, state: machine.state,
      error: new Error('unresolved save pending for key'),
      retry: () => retrySave(key) };
  if (processId != null &&
      [...pending.values()].some(r => r.processId === processId))
    return { ok: false, pending: true, state: machine.state,
      error: new Error('unresolved save pending for processId') };

  const record = { key, kind, processId, save, restore, onCommit, onFail,
    verify, before: undefined, result: undefined, error: null, attempts: 0 };
  inFlight.add(key);
  try {
    machine.transition('PREPARING', { kind, processId });
    try {
      if (validate) {
        const v = validate();
        if (v === false || (v && typeof v === 'object' && v.ok === false)) {
          const e = v?.error ?? new Error('validation failed');
          if (!e.code) e.code = 'SAVE_VALIDATION';
          throw e;
        }
      }
    } catch (error) {
      return failPreparation(record, 'validate', error, { restore: false });
    }
    try {
      record.before = snapshot ? snapshot() : undefined;
      record.result = apply ? apply() : undefined;
    } catch (error) {
      return failPreparation(record, 'prepare', error, { restore: true });
    }
    machine.transition('VALIDATING');
    try {
      if (validateResult) {
        const v = validateResult(record.result);
        if (v === false || (v && typeof v === 'object' && v.ok === false)) {
          const e = v?.error ?? new Error('candidate validation failed');
          if (!e.code) e.code = 'SAVE_INTEGRITY';
          throw e;
        }
      }
    } catch (error) {
      return failPreparation(record, 'integrity', error, { restore: true });
    }
    machine.transition('SAVING');
    return attemptSave(record, { holdOnFailure: kind !== 'restore' });
  } finally {
    inFlight.delete(key);
  }
}

// 保持候補のまま保存を再試行する。apply/snapshot/validate は再実行しない。
export function retrySave(key) {
  if (inFlight.has(key))
    return { ok: false, busy: true, error: new Error('commit in progress'),
      state: saveMachineState(key) };
  const record = pending.get(key);
  if (!record)
    return { ok: false, state: saveMachineState(key),
      error: new Error('no pending save for key') };
  const machine = saveMachineFor(key);
  inFlight.add(key);
  try {
    // RECOVERY はまず保存内容を再確認し、確定済みなら保存を再実行しない。
    if (machine.state === 'RECOVERY' && verifyCommitted(record)) {
      machine.transition('COMMITTED');
      return finalizeCommit(record, { verified: true });
    }
    machine.transition('SAVING', { retry: true });
    return attemptSave(record, { holdOnFailure: true });
  } finally {
    inFlight.delete(key);
  }
}

// 保持候補を明示的に破棄して IDLE へ戻す。{ restore: true } で変更前へ復元する。
// 実行中・未確定でない場合は false（状態は変えない）。
export function clearPendingSave(key, { restore: doRestore = false } = {}) {
  if (inFlight.has(key)) return false;
  const record = pending.get(key);
  const machine = peekSaveMachine(key);
  if (!record || !machine?.unresolved) return false;
  if (doRestore && record.restore) {
    try { record.restore(record.before, record.error); }
    catch { return false; } // 復元できない間は候補を保持し続ける
  }
  pending.delete(key);
  machine.transition('IDLE');
  return true;
}

export function commitInFlight(key) { return inFlight.has(key); }

// key 指定時はそのキーの状態、省略時は全キーの状態マップを返す。
export function saveMachineState(key) {
  if (key !== undefined) return peekSaveMachine(key)?.state ?? 'IDLE';
  return Object.fromEntries(allSaveMachines().map(m => [m.key, m.state]));
}
// 保持中候補の公開情報（コールバックは含めない）。無ければ null。
export function pendingSave(key) {
  const record = pending.get(key);
  if (!record) return null;
  return { key: record.key, kind: record.kind, state: saveMachineState(key),
    result: record.result, processId: record.processId,
    stopped: record.kind === 'stop', error: record.error,
    attempts: record.attempts };
}
// FAILED/RECOVERY/CONFLICT の未確定保存がどこかにあるか。
export function hasUnresolvedSave() {
  return allSaveMachines().some(m => m.unresolved);
}
export function saveMachineHistory(key) {
  return [...(peekSaveMachine(key)?.history ?? [])];
}
