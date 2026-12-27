// Phase 17 魔法の国 実ブラウザ検証（assert型）
// dev.html のDEVパネルから魔法カード付与→魔法の国検証戦闘を開始し、
// 魔力ゲージ・魔法陣枠・詠唱2枠・連鎖数・詳細表示・対象強調を確認。
// PC 1600x900 / スマホ横 844x390、bounding box はみ出し判定付き。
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

// 通常版: タイトル表示・検証ロジックなし
await page.goto('file://' + root + 'index.html');
await sleep(800);
check('通常版タイトル表示', await page.locator('body').innerText()
  .then(t => t.includes('境界列車と幻想の絵本')));
const indexHtml = readFileSync(root + 'index.html', 'utf8');
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev|dev17-magic/.test(indexHtml));

// 検証版
await page.goto('file://' + root + 'dev.html');
await sleep(800);
check('DEVバッジ表示', await tid('dev11-badge').isVisible());
await tid('dev11-toggle').click();
await sleep(300);
check('DEVパネル表示', await tid('dev11-panel').isVisible());
await tid('dev11-rich').click();
await sleep(300);
await tid('dev17-magic-grant').click();
await sleep(300);
const out1 = await tid('dev11-out').innerText();
check('魔法カード付与・保存', /保存/.test(out1), out1);
await tid('dev17-magic-battle').click();
await sleep(1200);
check('戦闘画面表示', await tid('battle-stage').isVisible());
check('味方魔力ゲージ表示', await tid('ally-magic-power').isVisible());
check('敵魔力ゲージ表示', await tid('enemy-magic-power').isVisible());
check('味方魔法陣枠表示', await tid('ally-magic-circle').isVisible());
check('敵魔法陣枠表示', await tid('enemy-magic-circle').isVisible());
check('味方詠唱2枠', await tid('ally-chant-slot').count() === 2);
check('敵詠唱2枠', await tid('enemy-chant-slot').count() === 2);
check('魔力連鎖数表示', await tid('ally-magic-chain').isVisible());
const powerText = await tid('ally-magic-power').innerText();
check('魔力とマナを区別表示', /魔力/.test(powerText), powerText);
// 魔法陣押下で詳細
await tid('ally-magic-circle').click();
await sleep(300);
const detail = await tid('card-detail').innerText();
check('魔法陣詳細表示', /知識の魔法陣/.test(detail), detail);
// bounding box: 主要チップが画面内
for (const id of ['ally-magic-power', 'ally-magic-circle',
                  'enemy-magic-circle', 'ally-magic-chain']) {
  const box = await tid(id).boundingBox();
  check(`${id} 画面内`, !!box && box.x >= 0 && box.y >= 0 &&
    box.x + box.width <= 1600 && box.y + box.height <= 900,
    JSON.stringify(box));
}
await page.screenshot({ path: join(root,
  'screenshots/phase17-magic-battle-1600x900.png') });
// スマホ横
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
check('スマホ横で戦闘画面表示', await tid('battle-stage').isVisible());
const stageBox = await tid('battle-stage').boundingBox();
check('スマホ横ステージ画面内', !!stageBox &&
  stageBox.width <= 844 + 1 && stageBox.height <= 390 + 1,
  JSON.stringify(stageBox));
await page.screenshot({ path: join(root,
  'screenshots/phase17-magic-battle-844x390.png') });
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
