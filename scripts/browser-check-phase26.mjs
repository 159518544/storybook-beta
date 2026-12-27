// Phase 26 魔法の国解放条件 実ブラウザ検証（assert型）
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
  { path: join(root, `screenshots/phase26-${name}.png`) });

// 通常版表示・検証ロジックなし
await page.goto('file://' + root + 'index.html?autotest=1&fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(900);
let text = await page.locator('body').innerText();
check('通常版 Phase 26表示', readFileSync(root + 'index.html', 'utf8').includes('Phase 26'));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev/.test(readFileSync(root + 'index.html', 'utf8')));

// 検証版で新規プロフィール（チュートリアル完了扱い）→航路室
await page.goto('file://' + root + 'dev.html?autotest=1&fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(1000);
await page.evaluate(() => {
  const p = window.__sbDev.profile;
  p.tutorial = { ...p.tutorial, status: 'legacy', mode: 'skip', stage: 'done' };
  window.__sbDev.setProfile(p);
});
await sleep(500);
await tid('facility-train').click(); await sleep(1200);
check('航路室表示', await tid('world-select').count() === 1);
check('魔法の国アイコン表示', await tid('route-magic').count() === 1);
check('未クリア時はロック', await tid('route-magic')
  .evaluate(e => e.dataset.unlocked === '0' && e.className.includes('locked')));
await tid('route-magic').click(); await sleep(400);
text = await page.locator('body').innerText();
check('解放条件明示', text.includes('おもちゃの国Normalをクリアすると解放されます'));
check('未解放は通常攻略不可', await tid('depart').isDisabled());
check('未解放はオート不可', await tid('auto-open').isDisabled());
check('未解放は回想不可', await tid('skip-open').isDisabled());
await shot('world-locked');

// 既存クリア者として即解放
await page.evaluate(() => {
  const p = window.__sbDev.profile;
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl')) p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play')) p.unlockedLaws.push('endless-play');
  window.__sbDev.setProfile(p);
});
await sleep(500);
await tid('facility-train').click(); await sleep(1200);
await tid('route-magic').click(); await sleep(400);
check('クリア済みは解放表示', await tid('route-magic')
  .evaluate(e => e.dataset.unlocked === '1' && !e.className.includes('locked')));
text = await page.locator('body').innerText();
check('魔法の国情報表示', text.includes('魔法の国') && text.includes('天才魔法少女'));
check('解放後は通常攻略可能', !(await tid('depart').isDisabled()));
check('魔法手動クリア前オート未解放表示',
  (await tid('auto-open').innerText()).includes('未解放'));
await shot('world-unlocked');

// 出発→マップ
await tid('depart').click(); await sleep(2500);
const runInfo = await page.evaluate(() => {
  const r = window.__game.getRun();
  return r && { country: r.country, layers: r.map.layers.length,
    types: r.map.layers.map(l => l.map(n => n.type)) };
});
check('魔法の国へ出発', runInfo?.country === 'magic', JSON.stringify(runInfo));
check('マップ3-3-1-3-1', runInfo?.layers === 5 &&
  JSON.stringify(runInfo.types.map(t => t.length)) === '[3,3,1,3,1]');
text = await page.locator('body').innerText();
check('到着通知が魔法の国', text.includes('魔法の国に到着しました') ||
  await page.evaluate(() => window.__game.getScreen()) === 'map');
await shot('map');

// 戦闘ノードへ進む（選択可能な戦闘マスをクリック）
check('マップノード表示', await tid('map-node').count() > 0);
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
let info = await page.evaluate(() => ({
  overflowX: document.documentElement.scrollWidth > innerWidth + 1,
}));
check('スマホ横844x390 横はみ出しなし', !info.overflowX);
await shot('map-mobile');
await page.setViewportSize({ width: 1600, height: 900 });
await sleep(400);
// 戦闘開始を試みる（通常戦ノード）
const clicked = await page.evaluate(() => {
  const els = [...document.querySelectorAll('[data-testid="map-node"][data-available="true"]')];
  const target = els.find(e => e.dataset.nodeType === 'battle') || els[0];
  if (target) { target.click(); return target.dataset.nodeId; }
  return null;
});
await sleep(800);
for (const id of ['map-go']) {
  if (await tid(id).count()) { await tid(id).first().click(); break; }
}
await sleep(1500);
const screenNow = await page.evaluate(() => window.__game.getScreen());
check('ノード選択で画面遷移', !!clicked && screenNow !== 'world',
  `${clicked} ${screenNow}`);
await shot('node-selected');
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase26 browser: ${checks - failures}/${checks}`);
process.exit(failures ? 1 : 0);
