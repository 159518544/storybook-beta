// Phase 51 月影フォロワー盤面用立ち絵 実ブラウザ検証（assert型）
// 検証版: 月影N/Rフォロワー12種を盤面配置した昼夜戦闘・立ち絵表示・
// 二重形態の昼夜立ち絵切替・新規27点の読込・スマホ横。
// 通常版: 検証ロジック混入なし・Phase表示。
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
const args = ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'];
if (existsSync(policyPath)) args.push(
  `--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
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
  { path: join(root, `screenshots/phase51-${name}.png`) });

// 通常版に検証ロジックが混入していない
const indexHtml = readFileSync(root + 'index.html', 'utf8');
const devHtml = readFileSync(root + 'dev.html', 'utf8');
check('通常版に月影DEV操作がない', !indexHtml.includes('dev48-moon'));
check('通常版Phase 51表示',
  indexHtml.includes("BUILD_PHASE_LABEL = 'Phase 51'"));
check('検証版Phase 51表示',
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 51'"));
check('通常版に月影立ち絵参照', indexHtml.includes('assets/units/moon_r01_day.png'));

await page.goto('file://' + root + 'dev.html?autotest=1');
await sleep(900);
check('検証パネル表示', await tid('dev11-toggle').count() === 1);
await tid('dev11-toggle').click();
await sleep(300);
await tid('dev11-rich').click();
await sleep(400);
await tid('dev48-moon-grant').click();
await sleep(400);
// 新規立ち絵12点が実ブラウザで読込できる
const NEW_UNITS = ['moon_n01', 'moon_n02', 'moon_n03', 'moon_n04',
  'moon_n05_day', 'moon_n06', 'moon_r01_day', 'moon_r02', 'moon_r03',
  'moon_r04', 'moon_r05_day', 'moon_r06',
  'moon_sr01_day', 'moon_sr02', 'moon_sr03', 'moon_ur01', 'moon_ur02',
  'moon_ur03', 'moon_gsr03', 'moon_gur01', 'moon_gur02', 'moon_gur03',
  'moon_t01'];
const loaded = await page.evaluate(async names => {
  const out = {};
  for (const n of names) {
    out[n] = await new Promise(res => {
      const img = new Image();
      img.onload = () => res([img.naturalWidth, img.naturalHeight]);
      img.onerror = () => res(null);
      img.src = `assets/units/${n}.png`;
    });
  }
  return out;
}, NEW_UNITS);
check('新規立ち絵27点すべて読込成功',
  NEW_UNITS.every(n => loaded[n]?.[0] > 100 && loaded[n]?.[1] > 100),
  JSON.stringify(loaded));

const boardArt = () => page.evaluate(() => Object.fromEntries(
  [...document.querySelectorAll('[data-testid="ally-unit"]')].map(el => [
    el.dataset.cardId,
    el.querySelector('img.unit-art')?.getAttribute('src') || ''])));
const boardLoaded = () => page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="ally-unit"] img.unit-art')]
    .every(i => i.complete && i.naturalWidth > 0));
const startBattle = async (board, phase) => {
  await page.evaluate(([b, p]) => {
    document.querySelector('[data-testid="dev48-hand"]').value =
      'moon_n01,moon_r01';
    document.querySelector('[data-testid="dev48-board"]').value = b;
    document.querySelector('[data-testid="dev48-phase"]').value = p;
  }, [board, phase]);
  await tid('dev48-moon-battle').click();
  await sleep(1400);
};

// 夜: N01〜N05を盤面配置（二重形態N05は昼立ち絵暫定共用）
await startBattle('moon_n01,moon_n02,moon_n03,moon_n04,moon_n05', 'night');
const chip = await page.evaluate(() =>
  document.querySelector('.day-night-chip')?.textContent || '');
check('昼夜チップ（夜）', chip.includes('夜'), chip);
const nightBoard = await boardArt();
check('夜: 盤面5体表示', Object.keys(nightBoard).length === 5,
  JSON.stringify(nightBoard));
for (const id of ['moon_n01', 'moon_n02', 'moon_n03', 'moon_n04'])
  check(`夜: ${id}立ち絵表示`,
    (nightBoard[id] || '').includes(`assets/units/${id}.png`),
    nightBoard[id]);
check('夜: N05は夜形態立ち絵',
  (nightBoard.moon_n05 || '').includes('assets/units/moon_n05_night.png'),
  nightBoard.moon_n05);
check('夜: 盤面立ち絵すべて読込済み', await boardLoaded());
await shot('moon-night');
// スマホ横 844x390 で重なり・はみ出し
await page.setViewportSize({ width: 844, height: 390 });
await sleep(700);
const overflow = await page.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth,
  innerW: window.innerWidth,
}));
check('スマホ横で横はみ出しなし', overflow.scrollW <= overflow.innerW + 2,
  JSON.stringify(overflow));
await shot('moon-mobile');
// 昼: R01〜R05を盤面配置
await page.setViewportSize({ width: 1600, height: 900 });
await tid('dev11-toggle').click();
await sleep(300);
await startBattle('moon_r01,moon_r02,moon_r03,moon_r04,moon_r05', 'day');
const chipDay = await page.evaluate(() =>
  document.querySelector('.day-night-chip')?.textContent || '');
check('昼夜チップ（昼）', chipDay.includes('昼'), chipDay);
const dayBoard = await boardArt();
check('昼: 盤面5体表示', Object.keys(dayBoard).length === 5,
  JSON.stringify(dayBoard));
check('昼: R01昼形態立ち絵表示',
  (dayBoard.moon_r01 || '').includes('assets/units/moon_r01_day.png'),
  dayBoard.moon_r01);
for (const id of ['moon_r02', 'moon_r03', 'moon_r04'])
  check(`昼: ${id}立ち絵表示`,
    (dayBoard[id] || '').includes(`assets/units/${id}.png`), dayBoard[id]);
check('昼: R05昼形態立ち絵表示',
  (dayBoard.moon_r05 || '').includes('assets/units/moon_r05_day.png'),
  dayBoard.moon_r05);
check('昼: 盤面立ち絵すべて読込済み', await boardLoaded());
await shot('moon-day');
// 残り2種（N06・R06）も盤面配置で確認
await tid('dev11-toggle').click();
await sleep(300);
await startBattle('moon_n06,moon_r06,moon_r01,moon_r05', 'night');
const restBoard = await boardArt();
check('夜: N06立ち絵表示',
  (restBoard.moon_n06 || '').includes('assets/units/moon_n06.png'),
  restBoard.moon_n06);
check('夜: R06立ち絵表示',
  (restBoard.moon_r06 || '').includes('assets/units/moon_r06.png'),
  restBoard.moon_r06);
check('夜: R01は夜形態立ち絵',
  (restBoard.moon_r01 || '').includes('assets/units/moon_r01_night.png'),
  restBoard.moon_r01);
check('夜: R05は夜形態立ち絵',
  (restBoard.moon_r05 || '').includes('assets/units/moon_r05_night.png'),
  restBoard.moon_r05);
// SR/UR盤面配置（SR01は昼立ち絵暫定共用）
await tid('dev11-toggle').click();
await sleep(300);
await startBattle('moon_sr01,moon_sr02,moon_sr03,moon_ur01,moon_ur02', 'night');
const srBoard = await boardArt();
check('夜: SR01は夜形態立ち絵',
  (srBoard.moon_sr01 || '').includes('assets/units/moon_sr01_night.png'),
  srBoard.moon_sr01);
for (const id of ['moon_sr02', 'moon_sr03', 'moon_ur01', 'moon_ur02'])
  check(`夜: ${id}立ち絵表示`,
    (srBoard[id] || '').includes(`assets/units/${id}.png`), srBoard[id]);
check('夜: SR/UR盤面立ち絵すべて読込済み', await boardLoaded());
await shot('moon-srur-night');
// 限定/生成専用盤面配置
await tid('dev11-toggle').click();
await sleep(300);
await startBattle('moon_ur03,moon_gsr03,moon_gur01,moon_gur02,moon_gur03', 'day');
const limBoard = await boardArt();
for (const id of ['moon_ur03', 'moon_gsr03', 'moon_gur01', 'moon_gur02',
  'moon_gur03'])
  check(`昼: ${id}立ち絵表示`,
    (limBoard[id] || '').includes(`assets/units/${id}.png`), limBoard[id]);
check('昼: 限定盤面立ち絵すべて読込済み', await boardLoaded());
await shot('moon-limited-day');
// 生成専用T01盤面配置
await tid('dev11-toggle').click();
await sleep(300);
await startBattle('moon_t01', 'day');
const tBoard = await boardArt();
check('昼: T01白銀騎士立ち絵表示',
  (tBoard.moon_t01 || '').includes('assets/units/moon_t01.png'),
  tBoard.moon_t01);
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase51 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
