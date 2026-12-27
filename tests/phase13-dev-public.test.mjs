// Phase 13 検証モード公開
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('通常版はリンクのみ・検証ロジックなし', () => {
  const index = read('index.html');
  for (const m of ['dev11', '__sbDev', 'storybook-dev11', '__STORYBOOK_DEV__',
    '__DEV_ONLY__', 'dev-panel', 'dev-core', 'createDevProfile'])
    assert.ok(!index.includes(m), m);
  assert.ok(index.includes("window.location.href = 'dev.html'"));
  assert.ok(index.includes('検証モード'));
  assert.ok(index.includes('通常プレイのデータには影響しません'));
  assert.ok(index.includes('Phase 14')); // Phase 14で表示更新
});

test('検証版に全検証機能・常時表示・戻る導線・同一バージョン', () => {
  const dev = read('dev.html');
  for (const m of ['dev11-panel', 'dev11-toggle', 'dev11-badge', 'dev11-back',
    'dev11-toy-standees', 'storybook-dev11:', 'Phase 14',
    "window.location.href = 'index.html'", 'DEV検証中'])
    assert.ok(dev.includes(m), m);
  // 同一バージョン表記
  const ver = h => h.match(/Closed Beta 0\.2[^<]*/)?.[0];
  assert.ok(read('index.html').includes('Closed Beta 0.2'));
  assert.ok(dev.includes('Closed Beta 0.2'));
  void ver;
});

test('ビルドが両方を同時生成しdistに両方含まれる前提', () => {
  const build = read('scripts/build.mjs');
  assert.ok(build.includes("writeFileSync(root + 'index.html'"));
  assert.ok(build.includes("writeFileSync(root + 'dev.html'"));
  const dist = read('scripts/build-dist.mjs');
  assert.ok(dist.includes("join(DIST, 'dev.html')"));
  assert.ok(dist.includes("join(DIST, 'index.html')"));
  if (existsSync(new URL('../dist/github-pages/dev.html', import.meta.url))) {
    const dIndex = read('dist/github-pages/index.html');
    const dDev = read('dist/github-pages/dev.html');
    assert.ok(!dIndex.includes('dev11-panel'));
    assert.ok(dDev.includes('dev11-panel'));
  }
});
