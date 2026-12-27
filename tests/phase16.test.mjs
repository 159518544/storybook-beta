// Phase 16 ボスまで完全オート（自動停止一括OFFプリセット＋状態表示）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AUTO_STOP_KEYS, normalizeAutoSettings, fullAutoSettings, autoStopSummary,
} from '../src/data/auto-masters.js';
import { autoStopReasonForNode } from '../src/auto/policy.js';
import {
  createProfile, serializeProfile, deserializeProfile,
} from '../src/run/run.js';
import { commitTransaction } from '../src/session/commit.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const allOn = {
  policy: 'reward', speed: 'skip', runCount: 5, stopOnDefeat: false,
  autoStops: { elite: true, midboss: true, finalboss: true,
    event: true, newCard: true },
};

test('phase16: プリセットは自動停止だけ全OFF・敗北時/方針/速度/周回を保持', () => {
  const full = fullAutoSettings(allOn);
  for (const k of AUTO_STOP_KEYS) assert.equal(full.autoStops[k], false, k);
  assert.equal(full.stopOnDefeat, false); // 敗北時「続行する」を保持
  assert.equal(full.policy, 'reward');
  assert.equal(full.speed, 'skip');
  assert.equal(full.runCount, 5);
  // 入力は変更しない（明示操作でのみ解除する）
  assert.equal(allOn.autoStops.finalboss, true);
  // 敗北時「停止する」も保持される
  assert.equal(fullAutoSettings({ ...allOn, stopOnDefeat: true })
    .stopOnDefeat, true);
});

test('phase16: 状態表示文面（完全オート／最終ボス前／複数）', () => {
  assert.deepEqual(autoStopSummary(fullAutoSettings(allOn)), {
    fullAuto: true, activeKeys: [],
    label: '自動停止: なし（ボスまで完全オート）',
  });
  const one = autoStopSummary({ autoStops: { finalboss: true } });
  assert.equal(one.fullAuto, false);
  assert.equal(one.label, '自動停止: 最終ボス前で停止');
  const many = autoStopSummary(allOn);
  assert.equal(many.label,
    '自動停止: 強敵前・中ボス前・最終ボス前・イベント前・未入手カード獲得時で停止');
});

test('phase16: 既存ONセーブでもプリセット後はボスまで停止しない', () => {
  const p = createProfile();
  p.auto.settings = normalizeAutoSettings(allOn);
  // 往復しても明示ONは勝手に消えない（セーブ互換・無断解除なし）
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(restored.auto.settings.autoStops.finalboss, true);
  assert.equal(autoStopReasonForNode({ type: 'finalboss' },
    restored.auto.settings), '最終ボスの前');
  // プリセット適用後は強敵・中ボス・最終ボス・イベント前で停止しない
  restored.auto.settings = fullAutoSettings(restored.auto.settings);
  for (const type of ['elite', 'midboss', 'finalboss', 'event', 'battle'])
    assert.equal(autoStopReasonForNode({ type }, restored.auto.settings),
      null, type);
  assert.equal(restored.auto.settings.autoStops.newCard, false);
  assert.equal(restored.auto.settings.stopOnDefeat, false);
  // 再度ONに戻せる（設定画面の個別トグル相当）
  restored.auto.settings.autoStops.finalboss = true;
  assert.equal(autoStopReasonForNode({ type: 'finalboss' },
    restored.auto.settings), '最終ボスの前');
  const again = deserializeProfile(serializeProfile(restored));
  assert.equal(again.auto.settings.autoStops.finalboss, true);
});

test('phase16: プリセット保存失敗時は変更復元型でロールバック', () => {
  const p = createProfile();
  p.auto.settings = normalizeAutoSettings(allOn);
  const before = serializeProfile(deserializeProfile(serializeProfile(p)));
  const committed = commitTransaction('commit:ボスまで完全オート設定', {
    kind: 'restore',
    snapshot: () => JSON.parse(serializeProfile(p)),
    restore: snap => {
      const r = deserializeProfile(JSON.stringify(snap));
      for (const k of Object.keys(p)) delete p[k];
      Object.assign(p, r);
    },
    save: () => { throw new Error('disk full'); },
    apply: () => { p.auto.settings = fullAutoSettings(p.auto.settings); },
  });
  assert.equal(committed.ok, false);
  assert.deepEqual(JSON.parse(serializeProfile(p)), JSON.parse(before));
  assert.equal(p.auto.settings.autoStops.finalboss, true);
});

test('phase16: UI導線（プリセット・状態表示・開始ボタン付近）が存在する', () => {
  const app = read('src/ui/app.js');
  for (const s of ['auto-full-preset', 'auto-full-preset-bar',
    'auto-stop-status', 'ボスまで完全オート（自動停止を全OFF）',
    'applyFullAutoPreset', "BUILD_PHASE_LABEL = 'Phase 59'"]) // Phase24で表示ラベル更新
    assert.ok(app.includes(s), s);
  // クエストオートへ自動停止判定を適用しない既存仕様を維持
  assert.ok(!app.includes('autoStopForNode(quest'));
});
