// Phase 28 魔法の国素材差し替え 実ブラウザ検証（assert型）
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
  { path: join(root, `screenshots/phase28-${name}.png`) });

// 通常版表示・検証ロジックなし
await page.goto('file://' + root + 'index.html?autotest=1&fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(900);
check('通常版 Phase 28表示', readFileSync(root + 'index.html', 'utf8').includes('Phase 28'));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev/.test(readFileSync(root + 'index.html', 'utf8')));

// 検証版: おもちゃNormalクリア済みプロフィールで魔法の国へ出発
await page.goto('file://' + root + 'dev.html?autotest=1&fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(1000);
await page.evaluate(() => {
  const p = window.__sbDev.profile;
  p.tutorial = { ...p.tutorial, status: 'legacy', mode: 'skip', stage: 'done' };
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl')) p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play')) p.unlockedLaws.push('endless-play');
  window.__sbDev.setProfile(p);
});
await sleep(500);

// 召喚画面: 限定ガチャバナー名
await tid('facility-tickets').click(); await sleep(1200);
await tid('ticket-area-summon').click(); await sleep(800);
check('魔法限定タブ表示', await tid('summon-banner-limited-magic').count() === 1);
await tid('summon-banner-limited-magic').click(); await sleep(600);
const bannerText = await tid('summon-banner-art').innerText();
check('バナー名「禁書に刻まれた叡智」', bannerText.includes('禁書に刻まれた叡智'),
  bannerText.slice(0, 80));
await shot('gacha-banner');

// 航路室→魔法の国へ出発→マップ
await page.evaluate(() => window.__game.goStation?.());
await sleep(600);
if (await tid('facility-train').count() === 0) {
  await page.goto('file://' + root + 'dev.html?autotest=1&fx=skip');
  await sleep(1000);
}
await tid('facility-train').click(); await sleep(1200);
await tid('route-magic').click(); await sleep(400);
await tid('depart').click(); await sleep(2500);
const runInfo = await page.evaluate(() => {
  const r = window.__game.getRun();
  return r && { country: r.country };
});
check('魔法の国へ出発', runInfo?.country === 'magic', JSON.stringify(runInfo));
let text = await page.locator('body').innerText();
check('マップ題名が魔導書座', text.includes('魔導書座'), text.slice(0, 120));
const sil = await tid('constellation-silhouette').evaluate(e => ({
  src: e.getAttribute('src'), complete: e.complete, natural: e.naturalWidth,
  height: e.style.height }));
check('魔導書座シルエット表示', sil.src.includes('magic_book_constellation') &&
  sil.complete && sil.natural > 0 && sil.height === '760px', JSON.stringify(sil));
const facs = await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="map-facility"]')].map(e => ({
    src: e.getAttribute('src'), alt: e.alt, ok: e.complete && e.naturalWidth > 0 })));
check('施設アイコンが魔法用素材', facs.length > 0 &&
  facs.every(f => f.src.includes('facility_magic_') && f.ok),
  JSON.stringify(facs));
check('施設名が割り当て表どおり', facs.every(f =>
  ['学院街', '禁忌の研究塔', '魔法研究室', '魔導宝箱', '魔力の泉',
   '禁書保管庫', '天穹の魔導宮'].includes(f.alt)), JSON.stringify(facs));
await shot('map');

// 全体マップ
await tid('map-overview').click(); await sleep(1200);
await shot('map-overview');
const allFacs = await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="map-facility"]')]
    .map(e => e.alt));
check('全体マップに中ボス・最終ボス施設', allFacs.includes('禁書保管庫') &&
  allFacs.includes('天穹の魔導宮'), JSON.stringify(allFacs));

// 階層別背景素材の読み込み（第2・3高解像度／第4・5新規）
const bgs = await page.evaluate(async () => {
  const files = [
    'assets/backgrounds/magic_forbidden_archive_battle_v2.webp',
    'assets/backgrounds/magic_celestial_palace_battle_v1.webp'];
  const out = [];
  for (const f of files) {
    const img = new Image();
    await new Promise(res => { img.onload = res; img.onerror = res; img.src = f; });
    out.push({ f, w: img.naturalWidth, h: img.naturalHeight });
  }
  return out;
});
check('禁書保管庫背景1672x941読み込み', bgs[0].w === 1672 && bgs[0].h === 941,
  JSON.stringify(bgs));
check('天穹の魔導宮背景1672x941読み込み', bgs[1].w === 1672 && bgs[1].h === 941,
  JSON.stringify(bgs));

// DEV戦闘で階層別背景を確認（第2・3=禁書保管庫v2 / 第4・5=天穹の魔導宮）
for (const [theme, file, name] of [
  ['magic-forbidden-archive', 'magic_forbidden_archive_battle_v2', 'archive'],
  ['magic-sky-palace', 'magic_celestial_palace_battle_v1', 'palace']]) {
  await page.evaluate(() =>
    document.querySelector('[data-testid="dev11-toggle"]').click());
  await sleep(400);
  await tid('dev21-bg').selectOption(theme);
  await tid('dev21-enemy-battle').click(); await sleep(900);
  const mc = tid('mulligan-confirm');
  if (await mc.count()) { await mc.click(); await sleep(700); }
  const bg = await page.evaluate(() =>
    document.querySelector('.book-arena')?.style.backgroundImage || '');
  check(`戦闘背景 ${theme}`, bg.includes(file), bg.slice(0, 100));
  await shot(`battle-${name}`);
}

// スマホ横
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
const overflow = await page.evaluate(() =>
  document.documentElement.scrollWidth > innerWidth + 1);
check('スマホ横844x390 横はみ出しなし', !overflow);
await shot('map-mobile');
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase28 browser: ${checks - failures}/${checks}`);
process.exit(failures ? 1 : 0);
