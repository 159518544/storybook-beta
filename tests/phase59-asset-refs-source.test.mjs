// Phase 59 画像読み込み最適化＋ソースコード管理整備（外部検証P2）
// 配布ビルド生成時にWebPの正しい参照先へ統一し、代替読み込み
// （エラー後に別拡張子を試す）が必要な参照が0であることを固定する。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/ui/app.js', 'utf8');
const buildDist = readFileSync(root + 'scripts/build-dist.mjs', 'utf8');

test('Phase 59: 表示ラベルと代替読み込みは安全網として維持', () => {
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  // 素材欠落時の安全網は残す（通常は発動しない）
  assert.ok(app.includes('wireImgFallback'));
});

test('Phase 59: 動的フォルダ内のリテラル参照も置換対象（247種類の再発防止）', () => {
  assert.ok(!buildDist.includes('if (dynamicSet.has(f.from)) continue;'));
  assert.ok(buildDist.includes('verifyDistReferences'));
  assert.ok(buildDist.includes('fallbackNeeded'));
});

test('Phase 59: 配布HTMLの参照先が配布実ファイルと一致（代替読み込み0）', (t) => {
  const dist = join(root, 'dist', 'github-pages');
  if (!existsSync(join(dist, 'index.html'))) {
    t.skip('dist未生成（build-dist実行後に検証）');
    return;
  }
  const literal = new Set(), templates = new Set();
  for (const name of ['index.html', 'dev.html']) {
    const text = readFileSync(join(dist, name), 'utf8');
    assert.ok(text.includes('Phase 59'), `${name} にPhase 59表示`);
    for (const m of text.matchAll(/assets\/[A-Za-z0-9_.\-/]+?\.(?:png|jpe?g|webp|gif|svg|avif|mp3|webm)/gi)) {
      if (!/\/(source|reference)\//.test(m[0])) literal.add(m[0]);
    }
    for (const m of text.matchAll(/assets\/[A-Za-z0-9_.\-/]+?\/[A-Za-z0-9_.\-]*\$\{[^}]+\}[A-Za-z0-9_.\-]*\.(?:png|jpe?g|webp|gif|svg|avif|mp3)/gi))
      templates.add(m[0]);
  }
  const missing = [...literal].filter(p => !existsSync(join(dist, p)));
  assert.deepEqual(missing, [], `配布側に無い参照: ${missing.slice(0, 10)}`);
  // 旧不具合の代表: units/cards/art のリテラル参照がWebP化されている
  assert.ok([...literal].some(p => p.startsWith('assets/units/') && p.endsWith('.webp')));
  assert.ok(![...literal].some(p => p.startsWith('assets/units/') && p.endsWith('.png')));
  assert.ok(![...literal].some(p => p.startsWith('assets/cards/art/') && p.endsWith('.png')));
  for (const tpl of templates) {
    const m = tpl.match(/^assets\/([A-Za-z0-9_.\-/]+?)\/([A-Za-z0-9_.\-]*)\$\{[^}]+\}([A-Za-z0-9_.\-]*)\.([a-z0-9]+)$/i);
    assert.ok(m, `テンプレート形式: ${tpl}`);
    const dir = join(dist, 'assets', m[1]);
    assert.ok(existsSync(dir), `テンプレートフォルダ存在: ${tpl}`);
    assert.ok(readdirSync(dir).some(n =>
      n.startsWith(m[2]) && n.endsWith(`${m[3]}.${m[4].toLowerCase()}`)),
      `テンプレート拡張子一致: ${tpl}`);
  }
});

test('Phase 59: ソース管理整備（.gitignore・棚卸しスクリプト）', () => {
  const gitignore = readFileSync(root + '.gitignore', 'utf8');
  for (const entry of ['dist/', 'screenshots/', '*.zip', '.env'])
    assert.ok(gitignore.includes(entry), `.gitignore に ${entry}`);
  assert.ok(existsSync(join(root, 'scripts', 'source-inventory.mjs')));
  assert.ok(existsSync(join(root, 'docs', 'SOURCE_MANAGEMENT.md')));
});
