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
  { path: join(root, `screenshots/phase22-${name}.png`) });
const imgLoaded = async id => await tid(id).count() === 1 &&
  await tid(id).evaluate(img => img.complete && img.naturalWidth > 0);

// 通常版
await page.goto('file://' + root + 'index.html');
await sleep(800);
const title = await page.locator('body').innerText();
check('通常版 Phase 22表示', title.includes('Phase 22'));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev|dev22-/.test(
    readFileSync(root + 'index.html', 'utf8')));

// 検証版: 魔法陣4種＋法則アイコン
await page.goto('file://' + root + 'dev.html?fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(1000);
await tid('dev11-toggle').click(); await sleep(300);
for (const cid of ['flame', 'healing', 'knowledge', 'amplification'])
  check(`魔法陣画像 ${cid} 読み込み`, await imgLoaded(`dev22-circle-${cid}`));
check('法則アイコン読み込み', await imgLoaded('dev22-law-img'));
const enemyOptions = await tid('dev11-enemy').evaluate(sel =>
  [...sel.options].map(o => o.value));
check('DEV敵選択に最終ボス', enemyOptions.includes('magic-final-boss'),
  enemyOptions.join(','));
await shot('dev-panel');

// 法則解放→確認戦闘（魔法陣表示・最終ボス）
await tid('dev22-law-unlock').click(); await sleep(400);
await tid('dev22-law-battle').click(); await sleep(900);
let info = await page.evaluate(() => ({
  text: document.body.innerText,
  scrollY: document.documentElement.scrollHeight <= innerHeight + 2,
  enemyLeader: document.querySelector('[data-testid="enemy-leader"]')
    ?.innerHTML || '',
}));
check('最終ボス名表示', info.text.includes('魔法の国の最終ボス（仮）'));
check('最終ボス立ち絵表示', /magic_final_boss/.test(info.enemyLeader),
  info.enemyLeader.slice(0, 120));
check('味方魔法陣画像表示', await imgLoaded('ally-magic-circle-img'));
check('敵魔法陣画像表示', await imgLoaded('enemy-magic-circle-img'));
check('縦スクロールなし', info.scrollY);
// 魔法陣詳細に画像
await tid('ally-magic-circle').click(); await sleep(300);
check('魔法陣詳細画像表示', await imgLoaded('magic-circle-detail-img'));
// 最初のスペル（魔力の供給）で法則発動→連鎖3（通常+1・法則+1・
// 盤面の連鎖を紡ぐ魔女+1）
const supply = page.locator(
  '[data-testid="hand-card"][data-card-id="mgc_n08"]');
check('手札に魔力の供給', await supply.count() >= 1);
await supply.first().click(); await sleep(900);
const chainText = await tid('ally-magic-chain').innerText()
  .catch(() => '');
check('法則発動で魔力連鎖3', /魔力連鎖\s*3/.test(chainText), chainText);
await shot('law-battle');

// スマホ横 844x390
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
info = await page.evaluate(() => ({
  overflow: [...document.querySelectorAll(
    '[data-testid="ally-unit"], [data-testid="enemy-unit"], ' +
    '[data-testid="ally-magic-circle"], [data-testid="enemy-magic-circle"]')]
    .some(u => { const r = u.getBoundingClientRect();
      return r.left < 0 || r.right > innerWidth || r.top < 0 ||
        r.bottom > innerHeight; }),
  scrollY: document.documentElement.scrollHeight <= innerHeight + 2,
}));
check('スマホ横844x390 はみ出しなし', !info.overflow);
check('スマホ横844x390 縦スクロールなし', info.scrollY);
await shot('law-battle-mobile');

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase22 browser: ${checks - failures}/${checks}`);
process.exit(failures ? 1 : 0);
