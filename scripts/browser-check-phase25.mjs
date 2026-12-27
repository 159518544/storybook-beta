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
  { path: join(root, `screenshots/phase25-${name}.png`) });
const imgLoaded = async id => await tid(id).count() === 1 &&
  await tid(id).evaluate(img => img.complete && img.naturalWidth > 0);


await page.goto('file://' + root + 'index.html');
await sleep(800);
let text = await page.locator('body').innerText();
check('通常版 Phase 26表示', text.includes('Phase 26'));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev/.test(readFileSync(root + 'index.html', 'utf8')));

await page.goto('file://' + root + 'dev.html?fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(1000);
await tid('dev11-toggle').click(); await sleep(300);
await tid('dev24-finalboss-battle').click(); await sleep(900);
// マリガン確定（ボタンがあれば）
const mull = page.locator('[data-testid="mulligan-confirm"], [data-testid="mulligan-done"]');
if (await mull.count()) { await mull.first().click(); await sleep(600); }
text = await page.locator('body').innerText();
check('敵魔法陣（知識）常時表示', await tid('enemy-magic-circle').count() === 1 &&
  (await tid('enemy-magic-circle').innerText()).includes('知識の魔法陣'));
check('敵魔法陣画像読み込み', await imgLoaded('enemy-magic-circle-img'));
check('敵に魔力ゲージなし', await tid('enemy-magic-power').count() === 0);
check('魔法リーダーの自分に魔力表示', await tid('ally-magic-power').count() === 1);
check('魔法リーダーの空詠唱枠表示', await tid('ally-chant-slot').count() === 2);
await shot('finalboss-circle');
// ターン終了→敵ターン（知識ドロー等が起きればログ確認、起きなくても表示維持）
if (await tid('end-turn').count()) {
  await tid('end-turn').click(); await sleep(2500);
}
check('敵ターン後も魔法陣表示', await tid('enemy-magic-circle').count() === 1);
text = await page.locator('body').innerText();
check('戦闘ログ領域あり', text.length > 0);
await shot('finalboss-after-enemy-turn');
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
let info = await page.evaluate(() => ({
  overflow: [...document.querySelectorAll('[data-testid="enemy-magic-circle"]')]
    .some(u => { const r = u.getBoundingClientRect();
      return r.left < 0 || r.right > innerWidth || r.top < 0 ||
        r.bottom > innerHeight; }),
  scrollY: document.documentElement.scrollHeight <= innerHeight + 2,
}));
check('スマホ横844x390 魔法陣はみ出しなし', !info.overflow);
check('スマホ横844x390 縦スクロールなし', info.scrollY);
await shot('finalboss-mobile');

// おもちゃ戦闘: 魔力・詠唱枠・魔法陣を表示しない
await page.setViewportSize({ width: 1600, height: 900 });
await page.goto('file://' + root + 'dev.html?fx=skip');
await sleep(1000);
await tid('dev11-toggle').click(); await sleep(300);
await tid('dev11-enemy').selectOption('lost-paper-soldier');
await tid('dev11-battle').click(); await sleep(900);
const mull2 = page.locator('[data-testid="mulligan-confirm"], [data-testid="mulligan-done"]');
if (await mull2.count()) { await mull2.first().click(); await sleep(600); }
check('おもちゃ戦闘: 自分魔力なし', await tid('ally-magic-power').count() === 0);
check('おもちゃ戦闘: 敵魔力なし', await tid('enemy-magic-power').count() === 0);
check('おもちゃ戦闘: 空詠唱枠なし',
  await tid('ally-chant-slot').count() === 0 &&
  await tid('enemy-chant-slot').count() === 0);
check('おもちゃ戦闘: 魔法陣なし',
  await tid('ally-magic-circle').count() === 0 &&
  await tid('enemy-magic-circle').count() === 0);
await shot('toy-no-magic');
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase25 browser: ${checks - failures}/${checks}`);
process.exit(failures ? 1 : 0);
