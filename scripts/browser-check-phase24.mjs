// Phase 22/23 魔法陣画像・世界法則・最終ボス 実ブラウザ検証（assert型）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs'], { stdio: 'inherit' });
mkdirSync(root + 'screenshots', { recursive: true });
const policyPath =
  '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox'];
if (existsSync(policyPath)) args.push(
  `--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage(
  { viewport: { width: 1600, height: 900 }, hasTouch: true });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' &&
  !/fonts\.|net::|Failed to load resource/.test(m.text()))
  errors.push(m.text()); });
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase24-${name}.png`) });
const imgLoaded = async id => await tid(id).count() === 1 &&
  await tid(id).evaluate(img => img.complete && img.naturalWidth > 0);

await page.goto('file://' + root + 'index.html');
await sleep(800);
let text = await page.locator('body').innerText();
check('通常版 Phase 24表示', text.includes('Phase 24'));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev|dev24-/.test(
    readFileSync(root + 'index.html', 'utf8')));

await page.goto('file://' + root + 'dev.html?fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(1000);
await tid('dev11-toggle').click(); await sleep(300);
const routeText = await tid('dev24-route').innerText();
check('DEVルート表示 5階層', (routeText.match(/第\d階層/g) || []).length === 5,
  routeText);
check('DEVルート 中ボス・最終ボス正式名',
  routeText.includes('禁書の守護者・グリモア') &&
  routeText.includes('天才魔法少女'), routeText);
check('DEVルート 第1階層に強敵なし',
  !routeText.split('\n')[0].includes('強敵'), routeText);
await tid('dev24-route-gen').click(); await sleep(300);
await shot('dev-route');
// ラン通し（AI同士）
await tid('dev24-magic-run').click(); await sleep(500);
let out = await tid('dev11-out').innerText();
check('DEVラン通し結果', out.includes('"structure": "3-3-1-3-1"') &&
  out.includes('"cleared"'), out.slice(0, 200));
// 最終ボス戦闘
await tid('dev24-finalboss-battle').click(); await sleep(900);
text = await page.locator('body').innerText();
check('最終ボス正式名表示', text.includes('天才魔法少女'));
check('最終ボスHP36表示', /36/.test(text));
let info = await page.evaluate(() => ({
  scrollY: document.documentElement.scrollHeight <= innerHeight + 2,
}));
check('縦スクロールなし', info.scrollY);
await shot('finalboss');
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
info = await page.evaluate(() => ({
  overflow: [...document.querySelectorAll(
    '[data-testid="ally-unit"], [data-testid="enemy-unit"]')]
    .some(u => { const r = u.getBoundingClientRect();
      return r.left < 0 || r.right > innerWidth || r.top < 0 ||
        r.bottom > innerHeight; }),
  scrollY: document.documentElement.scrollHeight <= innerHeight + 2,
}));
check('スマホ横844x390 はみ出しなし', !info.overflow);
check('スマホ横844x390 縦スクロールなし', info.scrollY);
await shot('finalboss-mobile');
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase24 browser: ${checks - failures}/${checks}`);
process.exit(failures ? 1 : 0);
