// Phase 09.3 チュートリアル調整:
// 途中スキップ導線の削除（開始時の案内方法選択のみ維持）と、
// 行き先選択画面の通常航路室UI化（島1つのみ）を固定する。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createProfile, serializeProfile, deserializeProfile }
  from '../src/run/run.js';
import { TUTORIAL_MODE_DEFS } from '../src/run/tutorial.js';
import { TUTORIAL_ASSETS, tutorialFile } from '../src/data/assets.js';

const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');

test('途中スキップ導線が存在しない（開始時の省略選択のみ）', () => {
  assert.ok(!app.includes("'tutorial-skip'"), 'guide skip button removed');
  assert.ok(!app.includes('tutorial-skip-result'), 'result skip button removed');
  assert.ok(!app.includes('function skipTutorial'), 'skip handler removed');
  assert.ok(!app.includes('スキップもできます'), 'skip notice removed');
  // 開始時の案内方法選択（基本／本作のみ／省略）は維持
  assert.deepEqual(TUTORIAL_MODE_DEFS.map(d => d.id),
    ['basic', 'features', 'skip']);
  assert.ok(app.includes('tutorial-mode-select'));
  assert.ok(app.includes('tutorial-settings'), '設定の案内方法変更は維持');
});

test('行き先画面は通常航路室UIで島は1つだけ', () => {
  const fn = app.slice(app.indexOf('function renderTutorialDestination'),
    app.indexOf('function renderTutorialMap'));
  assert.ok(fn.includes("el('section', 'panel world-room')"));
  assert.ok(fn.includes("'world-stage'"));
  assert.ok(fn.includes("assetFile('bg.route-room')"), '航路室背景を流用');
  assert.equal((fn.match(/'world-island selected/g) || []).length, 1,
    '選択できる島は1つだけ');
  assert.ok(!fn.includes('未公開の国'), '未公開の国は表示しない');
  assert.ok(fn.includes('tutorial.island-icon'));
  assert.ok(fn.includes("'tutorial-tab-info'") &&
    fn.includes("'tutorial-tab-rewards'"), '国の情報／報酬タブ');
  assert.ok(fn.includes('はじまりの島') && fn.includes('戦術的特徴'));
  assert.ok(fn.includes("'tutorial-depart'") && fn.includes('通常攻略'));
  assert.ok(fn.includes('オート攻略（未解放）') &&
    fn.includes('回想の旅（未解放・切符'), 'オート/回想は未解放表示');
  assert.ok(fn.includes('autoBtn.disabled = true') &&
    fn.includes('skipBtn.disabled = true'), '未解放ボタンは操作不可');
  assert.ok(fn.includes("'tutorial-back'") && fn.includes('境界駅へ戻る'));
  assert.ok(fn.includes('Rank I'));
});

test('島アイコン素材が登録され原本・配布ファイルが一致する', () => {
  const def = TUTORIAL_ASSETS['tutorial.island-icon'];
  assert.equal(def.status, 'provisional');
  assert.equal(tutorialFile('tutorial.island-icon'),
    'assets/tutorial/beginning_island_icon.webp');
  const root = new URL('..', import.meta.url).pathname;
  const dist = readFileSync(root + def.file);
  assert.equal(createHash('sha256').update(dist).digest('hex'), def.sha256);
  assert.ok(existsSync(root +
    'assets/tutorial/reference/beginning_island_icon_source_20261224.png'),
    '原本保持');
});

test('旧セーブ互換: battleSkipped=true の途中セーブも読み込める', () => {
  const p = createProfile();
  p.tutorial = { ...p.tutorial, mode: 'basic', status: 'active',
    stage: 'battle', battleSkipped: true };
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(restored.tutorial.status, 'active');
  assert.equal(restored.tutorial.battleSkipped, true);
  // 案内判定は battleSkipped を使わない（スキップ状態を新規に作らない）
  assert.ok(!app.includes('!tut().battleSkipped'));
  assert.ok(!app.includes('if (t.battleSkipped) return null'));
});
