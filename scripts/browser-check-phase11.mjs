// Phase 11 開発者用検証環境 実ブラウザ検証（assert型）
// dev.html 起動・キー分離・通常セーブ不変・主要操作・公開版に開発UIなし
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs'], { stdio: 'inherit' });
execFileSync('node', [root + 'scripts/build.mjs', '--dev'], { stdio: 'inherit' });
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
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);

// 通常セーブを置いてから dev.html を開く
await page.goto('file://' + root + 'index.html?fast=1');
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('storybook-phase03-checkpoint', 'NORMAL-SAVE');
});
await page.goto('file://' + root + 'dev.html?fast=1');
await sleep(800);
check('devパネル表示', await tid('dev11-toggle').count() === 1);
await tid('dev11-toggle').click();
await sleep(300);
check('パネル開く', await tid('dev11-panel').isVisible());
await page.screenshot({ path: join(root, 'screenshots/phase11-dev-panel.png') });

await tid('dev11-rich').click();
await sleep(600);
const state1 = await page.evaluate(() => ({
  normal: localStorage.getItem('storybook-phase03-checkpoint'),
  devKeys: Object.keys(localStorage).filter(k => k.startsWith('storybook-dev11:')),
  tickets: window.__sbDev.profile.ticketOffice.tickets.summon,
  coins: window.__sbDev.profile.coins,
}));
check('通常セーブ不変', state1.normal === 'NORMAL-SAVE', state1.normal);
check('devキーへ保存', state1.devKeys.length > 0, state1.devKeys.join(','));
check('チケット10000・金貨99999',
  state1.tickets === 10000 && state1.coins === 99999,
  JSON.stringify(state1));

await tid('dev11-summon10').click();
await sleep(600);
const ticketsAfter = await page.evaluate(() =>
  window.__sbDev.profile.ticketOffice.tickets.summon);
check('10回召喚でチケット消費', ticketsAfter === 9990, String(ticketsAfter));

await tid('dev11-sim').click();
await sleep(800);
const out = await tid('dev11-out').textContent();
check('抽選試験結果表示', out.includes('"byRarity"'), out.slice(0, 120));
const ticketsAfterSim = await page.evaluate(() =>
  window.__sbDev.profile.ticketOffice.tickets.summon);
check('抽選試験でチケット不変', ticketsAfterSim === 9990);

await tid('dev11-ai').click();
await sleep(1500);
const aiOut = await tid('dev11-out').textContent();
check('AI連続戦闘結果', aiOut.includes('playerWinRate'), aiOut.slice(0, 120));

await tid('dev11-custom-battle').click();
await sleep(1000);
const battle = await page.evaluate(() => window.__game.getBattle());
check('自由配置戦闘開始', !!battle && battle.board[0].length === 1,
  JSON.stringify(battle?.board));
await page.screenshot({ path: join(root, 'screenshots/phase11-dev-battle.png') });

// 公開版に開発UIなし
await page.goto('file://' + root + 'index.html?fast=1');
await sleep(800);
check('公開版にdevトグルなし', await tid('dev11-toggle').count() === 0);
const normalAfter = await page.evaluate(() =>
  localStorage.getItem('storybook-phase03-checkpoint'));
check('公開版でも通常セーブ不変', normalAfter === 'NORMAL-SAVE');
check('ページエラーなし', errors.length === 0, errors.join(' | '));

await browser.close();
console.log(`phase11 browser: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
