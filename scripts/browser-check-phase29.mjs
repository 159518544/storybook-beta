// Phase 30 クリア表示修正 実ブラウザ検証（assert型）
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
  { path: join(root, `screenshots/phase30-regression-${name}.png`) });


await page.goto('file://' + root + 'index.html?autotest=1&fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(900);
check('通常版 Phase 30表示', readFileSync(root + 'index.html', 'utf8').includes('Phase 30'));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev|showClearResult/.test(readFileSync(root + 'index.html', 'utf8')));

await page.goto('file://' + root + 'dev.html?autotest=1&fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(1000);
await page.evaluate(() => {
  const p = window.__sbDev.profile;
  p.tutorial = { ...p.tutorial, status: 'legacy', mode: 'skip', stage: 'done' };
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.countryProgress.magic.normal.clears = 2;
  p.countryProgress.magic.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl')) p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLeaders.includes('magic-girl')) p.unlockedLeaders.push('magic-girl');
  if (!p.unlockedLaws.includes('endless-play')) p.unlockedLaws.push('endless-play');
  if (!p.unlockedLaws.includes('endless-quest')) p.unlockedLaws.push('endless-quest');
  window.__sbDev.setProfile(p);
});
await sleep(500);

// 魔法クリア画面
await page.evaluate(() => window.__sbDev.showClearResult('magic'));
await sleep(700);
let title = await tid('result-title').innerText();
check('魔法クリアタイトル', title.includes('魔法の国を制覇'), title);
let bodyText = await page.locator('body').innerText();
check('魔法クリア本文におもちゃ文面なし',
  bodyText.includes('天才魔法少女との戦いを制し') &&
  !bodyText.includes('少女は外の世界に興味を持ち'));
let portrait = await tid('result-portrait').evaluate(e => ({
  src: e.getAttribute('src'), alt: e.alt, country: e.dataset.country,
  ok: e.complete && e.naturalWidth > 0,
  rect: (() => { const r = e.getBoundingClientRect();
    return { w: r.width, h: r.height, left: r.left, right: r.right }; })(),
}));
check('魔法クリア立ち絵=天才魔法少女', portrait.alt === '天才魔法少女' &&
  portrait.country === 'magic' && portrait.ok &&
  !/doll/.test(portrait.src), JSON.stringify(portrait));
check('立ち絵が画面内', portrait.rect.left >= 0 &&
  portrait.rect.right <= 1600 && portrait.rect.w > 100);
await shot('magic-clear');

// おもちゃクリア画面（回帰）
await page.evaluate(() => window.__sbDev.showClearResult('toy'));
await sleep(700);
title = await tid('result-title').innerText();
check('おもちゃクリアタイトル維持', title.includes('おもちゃの国を制覇'), title);
portrait = await tid('result-portrait').evaluate(e => ({
  src: e.getAttribute('src'), alt: e.alt, ok: e.complete && e.naturalWidth > 0 }));
check('おもちゃクリア立ち絵維持', portrait.alt === '忘れられた人形の少女' && portrait.ok,
  JSON.stringify(portrait));
await shot('toy-clear');

// 統計: 切符売り場に両国の記録
await page.evaluate(() => { window.__sbDev.setProfile(window.__sbDev.profile); });
await sleep(600);
await tid('facility-tickets').click(); await sleep(1000);
await tid('ticket-area-routes').click(); await sleep(800);
const magicStats = await tid('country-stats-magic-normal').innerText().catch(() => '');
const toyStats = await tid('country-stats-toy-normal').innerText().catch(() => '');
check('統計に魔法の国', magicStats.includes('魔法の国 Normal') &&
  magicStats.includes('クリア 2回'), magicStats);
check('統計におもちゃの国', toyStats.includes('おもちゃの国 Normal'), toyStats);
await shot('stats');

// スマホ横で魔法クリア画面
await page.setViewportSize({ width: 844, height: 390 });
await page.evaluate(() => window.__sbDev.showClearResult('magic'));
await sleep(700);
const overflow = await page.evaluate(() =>
  document.documentElement.scrollWidth > innerWidth + 1);
check('スマホ横844x390 横はみ出しなし', !overflow);
title = await tid('result-title').innerText();
check('スマホ横でも魔法タイトル', title.includes('魔法の国を制覇'), title);
await shot('magic-clear-mobile');
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase29 browser: ${checks - failures}/${checks}`);
process.exit(failures ? 1 : 0);
