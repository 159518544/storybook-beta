// Phase 21 魔法の国 敵7種・浮遊島・背景 実ブラウザ検証（assert型）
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
  { path: join(root, `screenshots/phase21-${name}.png`) });

// 通常版
await page.goto('file://' + root + 'index.html');
await sleep(800);
const title = await page.locator('body').innerText();
check('通常版 Phase 21表示', title.includes('Phase 21'));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev|dev21-/.test(
    readFileSync(root + 'index.html', 'utf8')));

// 検証版
await page.goto('file://' + root + 'dev.html?fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(1000);
await tid('dev11-toggle').click(); await sleep(300);
check('浮遊島アイコン表示', await tid('dev21-magic-island').count() === 1 &&
  await tid('dev21-magic-island').evaluate(
    img => img.complete && img.naturalWidth > 0));
await shot('dev-island');
const enemyOptions = await tid('dev11-enemy').evaluate(sel =>
  [...sel.options].map(o => o.value));
check('DEV敵選択に魔法7種', ['lost-magic-creature', 'runaway-student',
  'academy-guard', 'forgotten-chant-spirit', 'forbidden-giant',
  'forbidden-witch', 'forbidden-grimoire-guardian']
  .every(id => enemyOptions.includes(id)), enemyOptions.join(','));

// 中ボス戦（第1階層背景）
await tid('dev11-enemy').selectOption('forbidden-grimoire-guardian');
await tid('dev21-bg').selectOption('magic-academy-city');
await tid('dev21-enemy-battle').click(); await sleep(700);
const mc = tid('mulligan-confirm');
if (await mc.count()) { await mc.click(); await sleep(600); }
let info = await page.evaluate(() => ({
  text: document.body.innerText,
  bg: document.querySelector('.book-arena')?.style.backgroundImage || '',
  leaderImgs: [...document.querySelectorAll('img')]
    .map(i => i.getAttribute('src') || ''),
  scrollY: document.documentElement.scrollHeight <= innerHeight + 2,
}));
check('中ボス名・魔法の国表示', info.text.includes('禁書の守護者（仮）') &&
  info.text.includes('魔法の国'));
check('第1階層背景（青空学院都市）',
  /magic_academy_city_battle_v1|data:image\/webp/.test(info.bg),
  info.bg.slice(0, 80));
const bg1 = info.bg;
check('中ボス立ち絵表示', info.leaderImgs.length > 0);
check('禁書解放の詠唱表示', info.text.includes('禁書解放'));
check('縦スクロールなし', info.scrollY);
await shot('midboss-academy');

// 最大盤面＋第2・3階層背景
await page.evaluate(() =>
  document.querySelector('[data-testid="dev11-toggle"]').click());
await sleep(300);
await tid('dev21-bg').selectOption('magic-forbidden-archive');
await tid('dev21-midboss-full').click(); await sleep(800);
info = await page.evaluate(() => ({
  ally: document.querySelectorAll('[data-testid="ally-unit"]').length,
  enemy: document.querySelectorAll('[data-testid="enemy-unit"]').length,
  bg: document.querySelector('.book-arena')?.style.backgroundImage || '',
  text: document.body.innerText,
  overflow: [...document.querySelectorAll(
    '[data-testid="ally-unit"], [data-testid="enemy-unit"]')]
    .some(u => { const r = u.getBoundingClientRect();
      return r.left < 0 || r.right > innerWidth || r.top < 0 ||
        r.bottom > innerHeight; }),
}));
check('最大盤面5対5', info.ally === 5 && info.enemy === 5,
  `${info.ally}/${info.enemy}`);
check('第2・3階層背景（禁書保管庫）へ切替',
  info.bg.length > 0 && info.bg !== bg1, info.bg.slice(0, 80));
check('最大盤面はみ出しなし', !info.overflow);
check('最大盤面でも禁書解放表示', info.text.includes('禁書解放'));
await shot('midboss-full-archive');

// スマホ横 844x390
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
check('スマホ横844x390 最大盤面はみ出しなし', !info.overflow);
check('スマホ横844x390 縦スクロールなし', info.scrollY);
await shot('midboss-full-mobile');

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase21 browser: ${checks - failures}/${checks}`);
process.exit(failures ? 1 : 0);
