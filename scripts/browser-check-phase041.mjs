// Phase 04.1 実ブラウザ検証: 工房「次の性能Lv」一括強化・性能表示、
// 敵Lv5ユニットの盤面表示（Lvバッジ・実性能）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createProfile, serializeProfile } from '../src/run/run.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs'], { stdio: 'inherit' });
mkdirSync(root + 'screenshots', { recursive: true });
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox'];
if (existsSync(policyPath)) args.push(`--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox', chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);

const dev = createProfile();
dev.materials = 1000;
await page.goto(base + '?fx=skip');
await page.evaluate(json => {
  localStorage.setItem('storybook-phase02-profile', json);
  localStorage.removeItem('storybook-phase02-run');
  localStorage.removeItem('storybook-phase03-checkpoint');
}, serializeProfile(dev));
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(500);

// 工房: 次の性能Lv一括（neu_u01 Lv1→5、費用75、2/1→2/2）
await tid('facility-workshop').click();
await page.waitForSelector('[data-testid="workshop-stage"]');
await sleep(600);
await page.locator('[data-testid="workshop-card"][data-card-id="neu_u01"] .sb-card').click();
await sleep(300);
await tid('workshop-mode-next').click();
await sleep(300);
const boardText = await tid('workshop-detail').innerText();
check('工房: 次の性能Lvプレビュー Lv1→5・費用75',
  boardText.includes('Lv. 1 → 5') && boardText.includes('75'), boardText.slice(0, 300));
check('工房: プレビューで素材未消費', boardText.includes('所持 1000'));
await tid('workshop-stage').screenshot(
  { path: root + 'screenshots/148-workshop-next-level.png' });
await tid('workshop-upgrade').click();
await sleep(800);
const afterText = await tid('workshop-detail').innerText();
check('工房: 一括強化後にLv5・素材925',
  afterText.includes('Lv. 5') && (await page.locator('body').innerText()).includes('925'),
  afterText.slice(0, 200));
// 連打しても二重消費しない（次はLv10費用225、1回だけ）
await tid('workshop-upgrade').click();
await tid('workshop-upgrade').click().catch(() => {});
await sleep(800);
const bodyText = await page.locator('body').innerText();
check('工房: Lv10到達・二重消費なし（残700）', bodyText.includes('700'),
  bodyText.slice(0, 200));
await tid('back-station').click();
await sleep(500);

// 戦闘: 最終ボス（全Lv5）デバッグ戦で敵ユニットLv表示
await page.goto(base + '?debug=1&fx=skip');
await page.waitForSelector('[data-testid="debug-enemy"]');
await page.locator('[data-testid="debug-enemy"]')
  .selectOption('forgotten-doll-girl').catch(async () => {
    const opts = await page.locator('[data-testid="debug-enemy"] option')
      .evaluateAll(os => os.map(o => o.value));
    await page.locator('[data-testid="debug-enemy"]')
      .selectOption(opts.find(v => v.includes('doll')) || opts[opts.length - 1]);
  });
await tid('debug-start-battle').click();
await sleep(1000);
const mull = tid('mulligan-confirm');
if (await mull.count()) { await mull.first().click().catch(() => {}); await sleep(800); }
// 敵ターンまで進めて敵ユニット召喚を待つ（最大6ターン終了）
let enemyLv = null;
for (let i = 0; i < 8 && !enemyLv; i++) {
  const units = page.locator('[data-testid="enemy-unit"][data-level="5"]');
  if (await units.count()) { enemyLv = await units.first().getAttribute('aria-label'); break; }
  const end = tid('end-turn');
  if (await end.count() && await end.first().isEnabled().catch(() => false))
    await end.first().click().catch(() => {});
  await sleep(1500);
}
check('戦闘: 敵Lv5ユニットがLv表示・実性能で盤面に出る', !!enemyLv, String(enemyLv));
await page.screenshot({ path: root + 'screenshots/149-battle-enemy-lv5.png' });
check('コンソールエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\nphase041 browser check: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
