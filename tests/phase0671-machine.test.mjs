// Phase 06.7.1 共通保存ステートマシン基盤
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SaveMachine, SaveTransitionError, SAVE_TRANSITIONS,
} from '../src/session/save-machine.js';
import {
  commitTransaction, commitInFlight, saveMachineState, pendingSave,
  retrySave, clearPendingSave, hasUnresolvedSave, saveMachineHistory,
} from '../src/session/commit.js';

const err = (code, msg = code) => Object.assign(new Error(msg), { code });

test('禁止遷移は例外となり状態を変えない', () => {
  const m = new SaveMachine('unit');
  for (const to of ['VALIDATING', 'SAVING', 'COMMITTED', 'COMPLETED',
    'FAILED', 'RECOVERY', 'CONFLICT', 'IDLE', 'BOGUS'])
    assert.throws(() => m.transition(to), SaveTransitionError, to);
  assert.equal(m.state, 'IDLE');
  m.transition('PREPARING');
  assert.throws(() => m.transition('SAVING'), /PREPARING -> SAVING/);
  assert.throws(() => m.transition('COMMITTED'), SaveTransitionError);
  m.transition('VALIDATING'); m.transition('SAVING');
  assert.throws(() => m.transition('COMPLETED'), SaveTransitionError,
    '保存確定前に完了へ進めない');
  m.transition('COMMITTED');
  assert.throws(() => m.transition('FAILED'), SaveTransitionError,
    '確定後はロールバック遷移なし');
  m.transition('COMPLETED'); m.transition('PREPARING'); // 次処理開始可
  // 遷移表の全遷移先が実在する状態であること
  for (const [from, tos] of Object.entries(SAVE_TRANSITIONS))
    for (const to of tos) assert.ok(SAVE_TRANSITIONS[to], `${from}->${to}`);
});

test('正常遷移列と順序: 検証→退避→候補→整合性→保存→確定', () => {
  const order = [];
  const r = commitTransaction('m-ok', {
    validate: () => { order.push('validate'); return true; },
    snapshot: () => { order.push('snapshot'); return {}; },
    apply: () => { order.push('apply'); return { v: 1 }; },
    validateResult: result => { order.push('integrity');
      return result.v === 1; },
    save: () => { order.push('save'); return true; },
    onCommit: () => order.push('onCommit'),
  });
  assert.equal(r.ok, true); assert.equal(r.state, 'COMPLETED');
  assert.deepEqual(order,
    ['validate', 'snapshot', 'apply', 'integrity', 'save', 'onCommit']);
  assert.deepEqual(saveMachineHistory('m-ok').map(h => h.to),
    ['PREPARING', 'VALIDATING', 'SAVING', 'COMMITTED', 'COMPLETED']);
  assert.equal(saveMachineState('m-ok'), 'COMPLETED');
  assert.equal(pendingSave('m-ok'), null);
  // 条件検証NGは候補を作らず IDLE へ戻る
  let applied = 0;
  const rejected = commitTransaction('m-reject', {
    validate: () => false, apply: () => { applied++; }, save: () => true });
  assert.equal(rejected.ok, false); assert.equal(rejected.rejected, true);
  assert.equal(applied, 0); assert.equal(saveMachineState('m-reject'), 'IDLE');
});

test('restore型: 保存失敗で変更前へ復元し未確定を残さない', () => {
  const state = { coins: 100 };
  let failNotified = 0;
  const r = commitTransaction('m-restore', {
    snapshot: () => ({ ...state }),
    apply: () => { state.coins -= 30; return 'x'; },
    save: () => false,
    restore: before => { state.coins = before.coins; },
    onFail: () => { failNotified++; },
  });
  assert.equal(r.ok, false); assert.equal(r.restored, true);
  assert.equal(state.coins, 100);
  assert.equal(saveMachineState('m-restore'), 'IDLE');
  assert.equal(pendingSave('m-restore'), null);
  assert.equal(failNotified, 1);
});

test('hold型: 候補を保持し再試行でapplyを再実行しない（再抽選防止）', () => {
  let draws = 0, saves = 0, committed = null;
  const r = commitTransaction('m-hold', {
    kind: 'hold',
    apply: () => ({ prize: ++draws }),
    save: () => { saves++; return saves >= 2; },
    onCommit: result => { committed = result; },
  });
  assert.equal(r.ok, false); assert.equal(r.state, 'FAILED');
  assert.equal(r.pending, true); assert.equal(r.stopped, false);
  assert.equal(hasUnresolvedSave(), true);
  assert.deepEqual(pendingSave('m-hold').result, { prize: 1 });
  // 未確定キーへの新規候補作成は拒否（保持候補を捨てない）
  const again = commitTransaction('m-hold', {
    kind: 'hold', apply: () => ({ prize: ++draws }), save: () => true });
  assert.equal(again.ok, false); assert.equal(again.pending, true);
  assert.equal(draws, 1);
  const retried = r.retry();
  assert.equal(retried.ok, true);
  assert.deepEqual(retried.result, { prize: 1 }, '同一候補のまま');
  assert.equal(draws, 1, 'apply再実行なし');
  assert.deepEqual(committed, { prize: 1 });
  assert.equal(saveMachineState('m-hold'), 'COMPLETED');
  assert.equal(pendingSave('m-hold'), null);
});

test('stop型: 進行停止フラグ付きで保持し、破棄は明示操作のみ', () => {
  const r = commitTransaction('m-stop', {
    kind: 'stop', apply: () => 'node-clear', save: () => false });
  assert.equal(r.ok, false); assert.equal(r.stopped, true);
  assert.equal(pendingSave('m-stop').stopped, true);
  assert.equal(clearPendingSave('m-stop'), true);
  assert.equal(saveMachineState('m-stop'), 'IDLE');
  assert.equal(clearPendingSave('m-stop'), false, '未確定なしでは破棄不可');
  assert.equal(retrySave('m-stop').ok, false);
});

test('processId冪等: 確定済み処理は再実行せずduplicateを返す', () => {
  let applies = 0;
  const opts = () => ({ processId: 'proc-1',
    apply: () => ++applies, save: () => true });
  assert.equal(commitTransaction('m-idem', opts()).result, 1);
  const dup = commitTransaction('m-idem', opts());
  assert.deepEqual([dup.ok, dup.duplicate, dup.result], [true, true, 1]);
  assert.equal(applies, 1);
  // 別キーでも同一processIdは重複実行しない
  assert.equal(commitTransaction('m-idem-2', opts()).duplicate, true);
  assert.equal(applies, 1);
});

test('二重実行拒否: 同一キー実行中はbusy、commitInFlight互換', () => {
  let inner, inFlightDuring;
  const outer = commitTransaction('m-busy', {
    apply: () => {
      inFlightDuring = commitInFlight('m-busy');
      inner = commitTransaction('m-busy', { save: () => true });
      return 1;
    },
    save: () => true,
  });
  assert.equal(outer.ok, true);
  assert.equal(inFlightDuring, true);
  assert.equal(commitInFlight('m-busy'), false);
  assert.deepEqual([inner.ok, inner.busy], [false, true]);
});

test('競合: CONFLICTへ遷移し上書きせず、再試行で復旧できる', () => {
  let conflict = true, saves = 0;
  const r = commitTransaction('m-conflict', {
    kind: 'hold', apply: () => 'candidate',
    save: () => { saves++; return conflict ? { conflict: true } : true; },
  });
  assert.equal(r.ok, false); assert.equal(r.conflict, true);
  assert.equal(r.overwrite, false);
  assert.equal(saveMachineState('m-conflict'), 'CONFLICT');
  assert.equal(hasUnresolvedSave(), true);
  conflict = false;
  assert.equal(retrySave('m-conflict').ok, true);
  assert.equal(saves, 2);
  // 例外コード形式でも競合になる
  const r2 = commitTransaction('m-conflict2', {
    kind: 'restore', apply: () => 1,
    save: () => { throw err('SAVE_CONFLICT'); } });
  assert.equal(r2.conflict, true);
  assert.equal(saveMachineState('m-conflict2'), 'CONFLICT',
    'restore型でも競合時は候補保持（勝手に上書き・復元しない）');
  assert.equal(clearPendingSave('m-conflict2'), true);
});

test('書込み結果不明: verifyで確定確認できれば成功、できなければRECOVERY', () => {
  let saves = 0;
  const ok = commitTransaction('m-unknown-ok', {
    kind: 'hold', apply: () => 'reward',
    save: () => { saves++; throw err('SAVE_UNKNOWN'); },
    verify: result => result === 'reward',
  });
  assert.equal(ok.ok, true); assert.equal(ok.verified, true);
  assert.equal(saves, 1, '重複保存しない');
  assert.equal(saveMachineState('m-unknown-ok'), 'COMPLETED');

  let persisted = false, saves2 = 0;
  const ng = commitTransaction('m-unknown-ng', {
    kind: 'stop', apply: () => 'reward2',
    save: () => { saves2++;
      if (!persisted) throw err('SAVE_UNKNOWN'); return true; },
    verify: () => persisted,
  });
  assert.equal(ng.ok, false); assert.equal(ng.unknown, true);
  assert.equal(saveMachineState('m-unknown-ng'), 'RECOVERY');
  // 再試行: まだ未確定なら同一候補で保存し直す
  persisted = true;
  const retried = retrySave('m-unknown-ng');
  assert.equal(retried.ok, true); assert.equal(retried.verified, true);
  assert.equal(saves2, 1, 'verify確定時は保存を再実行しない');
  // verifyなしの不明結果もRECOVERYで保持される
  const noVerify = commitTransaction('m-unknown-nv', {
    apply: () => 1, save: () => { throw err('SAVE_UNKNOWN'); } });
  assert.equal(noVerify.state, 'RECOVERY');
  assert.equal(clearPendingSave('m-unknown-nv'), true);
});

test('onCommit失敗ではロールバックせずok:trueとcommitErrorを返す', () => {
  let restored = 0;
  const r = commitTransaction('m-commit-error', {
    processId: 'proc-commit-error',
    apply: () => 'saved', save: () => true,
    restore: () => { restored++; },
    onCommit: () => { throw new Error('演出失敗'); },
  });
  assert.equal(r.ok, true);
  assert.equal(r.commitError.message, '演出失敗');
  assert.equal(restored, 0);
  assert.equal(saveMachineState('m-commit-error'), 'COMPLETED');
  assert.equal(commitTransaction('m-commit-error',
    { processId: 'proc-commit-error', save: () => true }).duplicate, true,
    '確定済みとして冪等に扱う');
});

test('復元自体の失敗はRECOVERYとして未確定に残る', () => {
  const r = commitTransaction('m-restore-fail', {
    snapshot: () => ({}), apply: () => 1, save: () => false,
    restore: () => { throw new Error('restore broken'); },
  });
  assert.equal(r.ok, false); assert.equal(r.state, 'RECOVERY');
  assert.ok(r.restoreError);
  assert.equal(hasUnresolvedSave(), true);
  assert.equal(clearPendingSave('m-restore-fail', { restore: true }), false,
    '復元できない間は破棄できない');
  assert.equal(clearPendingSave('m-restore-fail'), true);
  assert.equal(hasUnresolvedSave(), false);
  assert.throws(() => commitTransaction('m-bad-kind', { kind: 'bogus' }),
    TypeError);
  assert.equal(typeof saveMachineState(), 'object');
  assert.equal(saveMachineState('m-never-used'), 'IDLE');
});

test('性能: 1000回commitが妥当な時間で完了する', () => {
  const start = performance.now();
  for (let i = 0; i < 1000; i++) {
    const r = commitTransaction('m-perf', {
      processId: `perf-${i}`, apply: () => i, save: () => true });
    assert.equal(r.ok, true);
  }
  const elapsed = performance.now() - start;
  console.log(`1000 commits: ${elapsed.toFixed(1)}ms`);
  assert.ok(elapsed < 1000, `1000回で${elapsed.toFixed(1)}ms`);
});
