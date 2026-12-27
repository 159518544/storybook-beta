// Phase 06.6.1 ノベル画面UI調整（立ち絵中央配置・文字タッチ統一）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(
  new URL('../src/ui/style.css', import.meta.url), 'utf8');
// ノベル関連ルールだけを抜き出す
const novelCss = css.split('\n')
  .filter(line => line.includes('.novel-')).join('\n');
const block = selector => {
  const m = css.match(new RegExp(
    selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{[^}]*\\}'));
  assert.ok(m, `${selector} が存在する`);
  return m[0];
};

test('立ち絵は中央配置（全話・全衣装・表情共通の単一ルール）', () => {
  const standee = block('.novel-standee');
  assert.match(standee, /left:50%/);
  assert.match(standee, /transform:translateX\(-50%\)/);
  assert.doesNotMatch(standee, /right:9%/);
  // テキストウィンドウ・操作ボタンより背面で、操作を妨げない
  assert.match(standee, /pointer-events:none/);
  assert.match(standee, /z-index:2/);
});

test('ノベル文字は共通デザイントークンのみを使う', () => {
  // 未定義変数（旧 --font-ui / --font-title）への参照が残っていない
  assert.doesNotMatch(novelCss, /--font-ui|--font-title|--font-display/);
  // 見出し・話者名は明朝、本文・操作はゴシック
  assert.match(block('.novel-title'), /font-family:var\(--sb-font-serif\)/);
  assert.match(block('.novel-name'), /font-family:var\(--sb-font-serif\)/);
  assert.match(block('.novel-text'), /font-family:var\(--sb-font-sans\)/);
  assert.match(block('.novel-tool'), /font-family:var\(--sb-font-sans\)/);
  assert.match(block('.novel-wrap'), /font-family:var\(--sb-font-sans\)/);
  // 色は共通トークン（濃紺・深紫・アンティークゴールド系）
  for (const sel of ['.novel-title', '.novel-tool', '.novel-box',
    '.novel-name', '.novel-text', '.novel-log', '.novel-finish'])
    assert.match(block(sel), /var\(--sb-(ink|navy|purple|gold)/,
      `${sel} が共通色トークンを使う`);
});
