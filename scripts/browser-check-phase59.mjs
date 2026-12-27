// Phase 59 画像読み込み最適化 実ブラウザ検証（assert型）
// 配布ビルド（dist/github-pages）を開き、旧不具合対象だった
// assets/units・assets/cards/art の247種類相当の参照を実際に読み込んで、
// 画像404・代替読み込み（extFallback）・PNGへの不要リクエストが
// 発生しないことを確認する。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'dist', 'github-pages');
mkdirSync(root + 'screenshots', { recursive: true });

const base = 'file://' + dist + '/'; // サンドボックス内Chromiumはlocalhostへ接続できないためfile://で確認

const policyPath =
  '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'];
if (existsSync(policyPath)) args.push(
  `--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [], badResponses = [], assetRequests = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' &&
  !/fonts\.|net::|Failed to load resource/.test(m.text()))
  errors.push(m.text()); });
page.on('response', r => {
  const url = r.url();
  if (url.includes('/assets/')) assetRequests.push(url);
  if (r.status() >= 400) badResponses.push(`${r.status()} ${url}`);
});
page.on('requestfailed', r => {
  if (r.url().includes('/assets/')) badResponses.push(`failed ${r.url()}`);
});
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const sleep = ms => page.waitForTimeout(ms);

const indexHtml = readFileSync(join(dist, 'index.html'), 'utf8');
const devHtml = readFileSync(join(dist, 'dev.html'), 'utf8');
check('通常版に検証ロジック混入なし',
  !indexHtml.includes('ensureRoseliaPlayableForDev') &&
  !indexHtml.includes('dev11-panel'));
check('配布index/dev両方Phase 59表示',
  indexHtml.includes("BUILD_PHASE_LABEL = 'Phase 59'") &&
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 59'"));

// 旧不具合対象（units 90 + cards/art 157 = 247種類）の配布参照を抽出
const refs = [...new Set([...indexHtml.matchAll(
  /assets\/(?:units|cards\/art)\/[A-Za-z0-9_.\-/]+?\.(?:png|webp)/gi)].map(m => m[0]))];
check('対象参照がWebPへ統一されている',
  refs.length > 200 && refs.every(r => r.endsWith('.webp')),
  `${refs.length}件`);

await page.goto(base + 'index.html?fx=skip');
await sleep(1200);
const titleText = await page.evaluate(() =>
  document.querySelector('.title-version')?.textContent || '');
check('タイトルにPhase 59表示', titleText.includes('Phase 59'), titleText);
await page.screenshot({ path: join(root, 'screenshots/phase59-title.png') });

// 対象画像をすべて実際に読み込む（代替読み込み検出付き）
const loadResult = await page.evaluate(async (srcs) => {
  const results = await Promise.all(srcs.map(src => new Promise(resolve => {
    const img = new Image();
    img.addEventListener('error', () => {
      // 本体と同じ代替読み込みを再現し、発動したら記録する
      if (!img.dataset.extFallback && /\.(png|webp)$/i.test(img.getAttribute('src'))) {
        img.dataset.extFallback = '1';
        img.src = src.replace(/\.(png|webp)$/i, m =>
          m.toLowerCase() === '.png' ? '.webp' : '.png');
        return;
      }
      resolve({ src, ok: false, fallback: !!img.dataset.extFallback });
    });
    img.addEventListener('load', () =>
      resolve({ src, ok: img.naturalWidth > 0, fallback: !!img.dataset.extFallback }));
    img.src = src;
  })));
  return {
    total: results.length,
    ok: results.filter(r => r.ok).length,
    fallback: results.filter(r => r.fallback).length,
    failed: results.filter(r => !r.ok).map(r => r.src).slice(0, 10),
  };
}, refs);
check(`対象画像${loadResult.total}件すべて表示可能`,
  loadResult.ok === loadResult.total, JSON.stringify(loadResult.failed));
check('代替読み込み（extFallback）発生0件', loadResult.fallback === 0);
check('画像404・読込失敗0件', badResponses.length === 0,
  badResponses.slice(0, 5).join(' / '));
const pngRequests = assetRequests.filter(u =>
  /\/assets\/(units|cards\/art)\/[^/]+\.png/.test(u));
check('units/cards/artへのPNGリクエスト0件', pngRequests.length === 0,
  pngRequests.slice(0, 5).join(' / '));

// 検証版も起動・表示確認
await page.goto(base + 'dev.html?fx=skip');
await sleep(1200);
const devTitle = await page.evaluate(() =>
  document.querySelector('.title-version')?.textContent || '');
check('検証版タイトルにPhase 59表示', devTitle.includes('Phase 59'), devTitle);
check('検証版でも画像404なし', badResponses.length === 0,
  badResponses.slice(0, 5).join(' / '));

// スマホ横844×390
await page.setViewportSize({ width: 844, height: 390 });
await page.goto(base + 'index.html?fx=skip');
await sleep(1000);
const overflow = await page.evaluate(() =>
  document.documentElement.scrollWidth - window.innerWidth);
check('スマホ横844×390で横はみ出しなし', overflow <= 1, `overflow=${overflow}`);
await page.screenshot({ path: join(root, 'screenshots/phase59-mobile.png') });

check('ページエラーなし', errors.length === 0, errors.slice(0, 3).join(' / '));
await browser.close();
console.log(`\nPhase 59 browser check: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
