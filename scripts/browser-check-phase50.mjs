// Phase 50 月影SR/UR/限定カード絵 実ブラウザ検証（assert型）
// 検証版: 月影カード付与・SR/UR/限定/生成専用を手札にした昼夜戦闘・
// SR01昼夜カード絵切替・新規18点の読込・スマホ横。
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
  { path: join(root, `screenshots/phase50-${name}.png`) });

// 通常版に検証ロジックが混入していない
const indexHtml = readFileSync(root + 'index.html', 'utf8');
const devHtml = readFileSync(root + 'dev.html', 'utf8');
check('通常版に月影DEV操作がない', !indexHtml.includes('dev48-moon'));
check('通常版Phase 50表示',
  indexHtml.includes("BUILD_PHASE_LABEL = 'Phase 50'"));
check('検証版Phase 50表示',
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 50'"));
check('通常版にSR01夜形態カード絵参照',
  indexHtml.includes('moon_sr01_night'));

// 検証版で月影検証戦闘（手札=SR/UR/限定/生成専用8枚）
await page.goto('file://' + root + 'dev.html?autotest=1');
await sleep(900);
check('検証パネル表示', await tid('dev11-toggle').count() === 1);
await tid('dev11-toggle').click();
await sleep(300);
await tid('dev11-rich').click();
await sleep(400);
await tid('dev48-moon-grant').click();
await sleep(400);
const owned = await page.evaluate(() =>
  Object.keys(window.__sbDev.profile.ownedCardCounts)
    .filter(id => id.startsWith('moon_')).length);
check('月影36種付与', owned === 36, String(owned));
// 新規18点が実ブラウザで読込できる（546x600）
const NEW_ART = ['moon_sr01_day', 'moon_sr01_night', 'moon_sr02', 'moon_sr03',
  'moon_sr04', 'moon_sr05', 'moon_ur01', 'moon_ur02', 'moon_ur03',
  'moon_ur04', 'moon_ur05', 'moon_t01', 'moon_gsr01', 'moon_gsr02',
  'moon_gsr03', 'moon_gur01', 'moon_gur02', 'moon_gur03'];
const loaded = await page.evaluate(async names => {
  const out = {};
  for (const n of names) {
    out[n] = await new Promise(res => {
      const img = new Image();
      img.onload = () => res([img.naturalWidth, img.naturalHeight]);
      img.onerror = () => res(null);
      img.src = `assets/cards/art/${n}.png`;
    });
  }
  return out;
}, NEW_ART);
check('新規18点すべて読込成功（546x600）',
  NEW_ART.every(n => loaded[n]?.[0] === 546 && loaded[n]?.[1] === 600),
  JSON.stringify(loaded));

// 生成専用moon_t01は手札に入れられないため盤面配置で確認する
const HAND = 'moon_sr01,moon_sr02,moon_sr05,moon_ur01,moon_ur03,' +
  'moon_gsr03,moon_gur01,moon_gur03';
await page.evaluate(hand => {
  document.querySelector('[data-testid="dev48-hand"]').value = hand;
  document.querySelector('[data-testid="dev48-board"]').value =
    'moon_t01,moon_sr01';
  document.querySelector('[data-testid="dev48-phase"]').value = 'night';
}, HAND);
await tid('dev48-moon-battle').click();
await sleep(1400);
const chip = await page.evaluate(() =>
  document.querySelector('.day-night-chip')?.textContent || '');
check('昼夜チップ（夜）', chip.includes('夜'), chip);
const handArt = () => page.evaluate(() => Object.fromEntries(
  [...document.querySelectorAll('[data-testid="hand-card"]')].map(el => [
    el.dataset.cardId,
    el.querySelector('img.sb-card-art')?.getAttribute('src') || ''])));
const nightHand = await handArt();
check('夜: 手札8枚表示', Object.keys(nightHand).length === 8,
  JSON.stringify(nightHand));
check('夜: SR01は夜形態カード絵',
  (nightHand.moon_sr01 || '').includes('moon_sr01_night.png'),
  nightHand.moon_sr01);
for (const id of ['moon_sr02', 'moon_sr05', 'moon_ur01', 'moon_ur03',
  'moon_gsr03', 'moon_gur01', 'moon_gur03'])
  check(`夜: ${id}カード絵表示`,
    (nightHand[id] || '').includes(`assets/cards/art/${id}.png`),
    nightHand[id]);
const nightLoaded = await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="hand-card"] img.sb-card-art')]
    .every(i => i.complete && i.naturalWidth > 0));
check('夜: 手札カード絵すべて読込済み', nightLoaded);
const boardState = await page.evaluate(() =>
  window.__sbDev.battle.board[0].map(u => u.cardId));
check('盤面に生成専用白銀騎士（仮アイコン・立ち絵流用なし）',
  boardState.includes('moon_t01'), JSON.stringify(boardState));
await shot('moon-night');
// スマホ横 844x390 で重なり・はみ出し
await page.setViewportSize({ width: 844, height: 390 });
await sleep(700);
const overflow = await page.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth,
  innerW: window.innerWidth,
  scrollH: document.documentElement.scrollHeight,
  innerH: window.innerHeight,
}));
check('スマホ横で横はみ出しなし', overflow.scrollW <= overflow.innerW + 2,
  JSON.stringify(overflow));
await shot('moon-mobile');
// 昼設定で再開しSR01昼形態へ切り替わる
await page.setViewportSize({ width: 1600, height: 900 });
await tid('dev11-toggle').click();
await sleep(300);
await page.evaluate(hand => {
  document.querySelector('[data-testid="dev48-hand"]').value = hand;
  document.querySelector('[data-testid="dev48-phase"]').value = 'day';
}, HAND);
await tid('dev48-moon-battle').click();
await sleep(1400);
const chipDay = await page.evaluate(() =>
  document.querySelector('.day-night-chip')?.textContent || '');
check('昼夜チップ（昼）', chipDay.includes('昼'), chipDay);
const dayHand = await handArt();
check('昼: SR01は昼形態カード絵',
  (dayHand.moon_sr01 || '').includes('moon_sr01_day.png'),
  dayHand.moon_sr01);
check('昼: UR01は昼夜共通カード絵',
  (dayHand.moon_ur01 || '').includes('assets/cards/art/moon_ur01.png'),
  dayHand.moon_ur01);
check('昼: 限定GUR01カード絵表示',
  (dayHand.moon_gur01 || '').includes('assets/cards/art/moon_gur01.png'),
  dayHand.moon_gur01);
await shot('moon-day');
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase50 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
