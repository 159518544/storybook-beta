// Phase 06.7.1 実ブラウザ検証（保存失敗注入・共通ダイアログ）（assert型）
// 保存確定共通化: 贈り物送信の保存失敗時にロールバックし成功表示を出さず、
// 復旧後の再試行で確定すること。起動・駅画面の回帰も確認する。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile, ensureDeckRoom, ensureProfileFields }
  from '../src/run/run.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs', '--check'], { stdio: 'inherit' });
mkdirSync(root + 'screenshots', { recursive: true });
const policyPath =
  '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox'];
if (existsSync(policyPath)) args.push(
  `--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  chromiumSandbox: true, args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, hasTouch: true });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);

const p = createProfile();
p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
p.unlockedLeaders = ['traveler', 'doll-girl'];
p.unlockedLaws = ['endless-play'];
p.countryProgress.toy.normal.clears = 1;
p.countryProgress.toy.normal.firstClear = true;
ensureDeckRoom(p);
p.leaderId = 'doll-girl';
ensureProfileFields(p);
p.giftInventory = { 'gift-red-ribbon': 2 };

await page.goto(`${base}?debug=1&fx=skip`);
await page.evaluate(json => { localStorage.clear();
  localStorage.setItem('storybook-phase02-profile', json); }, serializeProfile(p));
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]'); await sleep(400);
check('起動・境界駅表示', await tid('station-hub').count() === 1);
await page.screenshot({ path: join(root, 'screenshots/phase0671-station-1600x900.png') });

await tid('facility-restroom').click(); await sleep(800);
await tid('bond-gift').click(); await sleep(500);
check('贈り物パネル表示', await tid('gift-send').count() === 1);
const before = await page.evaluate(() => ({
  gifts: window.__game.getProfile().giftInventory['gift-red-ribbon'],
  points: window.__game.getProfile().affection['doll-girl'].totalPoints,
}));
// localStorage 書込みを失敗させる（容量不足相当）
await page.evaluate(() => {
  window.__origSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
});
await tid('gift-send').click(); await sleep(600);
const afterFail = await page.evaluate(() => ({
  gifts: window.__game.getProfile().giftInventory['gift-red-ribbon'],
  points: window.__game.getProfile().affection['doll-girl'].totalPoints,
  msg: document.querySelector('[data-testid="rest-message"]')?.textContent || '',
}));
check('保存失敗時: 贈り物・好感度がロールバックされる',
  afterFail.gifts === before.gifts && afterFail.points === before.points,
  JSON.stringify({ before, afterFail }));
check('保存失敗時: 成功表示を出さない',
  !afterFail.msg.includes('渡した'), afterFail.msg);
check('保存失敗共通ダイアログ表示', await tid('save-failure-dialog').count() === 1);
check('ダイアログに再試行・書き出しボタン',
  await tid('save-failure-retry').count() === 1 &&
  await tid('save-failure-export').count() === 1);
await page.screenshot({ path: join(root, 'screenshots/phase0671-save-failure-dialog-1600x900.png') });
// 復旧して再試行
await page.evaluate(() => { localStorage.setItem = window.__origSetItem; });
await tid('save-failure-retry').click(); await sleep(600);
check('再試行成功でダイアログが閉じる',
  await tid('save-failure-dialog').count() === 0);
await tid('gift-send').click(); await sleep(600);
const afterRetry = await page.evaluate(() => ({
  gifts: window.__game.getProfile().giftInventory['gift-red-ribbon'] || 0,
  points: window.__game.getProfile().affection['doll-girl'].totalPoints,
  msg: document.querySelector('[data-testid="rest-message"]')?.textContent || '',
  saved: !!localStorage.getItem('storybook-phase03-checkpoint'),
}));
check('再試行で確定し保存される',
  afterRetry.gifts === before.gifts - 1 && afterRetry.points > before.points &&
  afterRetry.msg.includes('渡した') && afterRetry.saved,
  JSON.stringify(afterRetry));
await page.screenshot({ path: join(root, 'screenshots/phase0671-gift-retry-1600x900.png') });
// スマホ横
await page.setViewportSize({ width: 844, height: 390 }); await sleep(500);
check('スマホ横844×390で表示崩れなし（横スクロールなし）',
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 1));
await page.screenshot({ path: join(root, 'screenshots/phase0671-mobile-844x390.png') });
check('ページエラーなし', errors.length === 0, errors.join('; '));
await browser.close();
console.log(`phase0671 browser: ${checks - failures}/${checks}`);
process.exit(failures ? 1 : 0);
