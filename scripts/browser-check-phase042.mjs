// Phase 04.2 人形合成＋敵AI防壁攻撃 実ブラウザ検証（assert型）
// 合成アニメーション / 盤面5→4 / 合体人形盤面 / 敵AI防壁集中攻撃 /
// ボス前情報の合成条件表示 / 演出省略で結果不変
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs', '--check'], { stdio: 'inherit' });
mkdirSync(root + 'screenshots', { recursive: true });
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox'];
if (existsSync(policyPath)) args.push(`--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox', chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass++; console.log(`ok - ${name}`); }
  else { fail++; console.log(`FAIL - ${name} ${extra}`); }
};
const sleep = (page, ms) => page.waitForTimeout(ms);
const tid = (page, id) => page.locator(`[data-testid="${id}"]`);
const battle = page => page.evaluate(() => window.__game.getBattle());
const shot = (page, name) => page.screenshot({ path: join(root, 'screenshots', name) });

async function startBattle(page, enemyId, fx) {
  await page.goto(`file://${root}index.html?debug=1&fx=${fx}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-testid="debug-enemy"]');
  await page.locator('[data-testid="debug-enemy"]').selectOption(enemyId);
  await page.locator('[data-testid="debug-start-battle"]').click();
  await sleep(page, 500);
}
async function applyScenario(page, scenario) {
  const drawer = tid(page, 'debug-drawer');
  if (await drawer.count() && !(await drawer.evaluate(d => d.open)))
    await tid(page, 'debug-drawer-toggle').click();
  await sleep(page, 150);
  await tid(page, `debug-scenario-${scenario}`).click();
  await sleep(page, 300);
  if (await drawer.count() && await drawer.evaluate(d => d.open))
    await tid(page, 'debug-drawer-toggle').click();
  await sleep(page, 150);
}
async function waitPlayerTurn(page, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const b = await battle(page);
    if (b && (b.current === 0 || b.winner !== null)) return b;
    await sleep(page, 300);
  }
  return battle(page);
}

// ---------- A) 人形合成（通常演出）盤面5→4 ----------
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await startBattle(page, 'windup-playmate', 'normal');
  await applyScenario(page, 'fusion');
  let b = await battle(page);
  check('合成前: 敵盤面5体・小型人形2体・予告表示',
    b.board[1].length === 5 &&
    b.board[1].filter(u => u.cardId === 'toy_t01').length === 2 &&
    JSON.stringify(b.announcements).includes('人形合成'),
    JSON.stringify(b.board[1].map(u => u.cardId)));
  await shot(page, '150-fusion-before.png');
  await tid(page, 'end-turn').click();
  // 合成アニメーション中のスクリーンショット（集結ゴースト/粒子）
  let sawFx = false;
  for (let i = 0; i < 40 && !sawFx; i++) {
    sawFx = await page.evaluate(() =>
      !!document.querySelector('[data-testid="anim-doll-fusion"],[data-testid="fx-fusion-ghost"]'));
    if (!sawFx) await sleep(page, 120);
  }
  if (sawFx) await shot(page, '151-fusion-animation.png');
  check('合成アニメーション（集結・光粒子）が再生される', sawFx);
  // 合成直後（敵AIの後続召喚前）に盤面5→4になることをポーリングで確認
  let sawFour = false;
  for (let i = 0; i < 60; i++) {
    const bb = await battle(page);
    if (bb.board[1].some(u => u.cardId === 'toy_t03') &&
        bb.board[1].length === 4) { sawFour = true; break; }
    if (bb.current === 0) break;
    await sleep(page, 100);
  }
  b = await waitPlayerTurn(page);
  const fused = b.board[1].find(u => u.cardId === 'toy_t03');
  check('合成後: 盤面5→4を経て合体人形が存在（後続召喚で増える場合あり）',
    sawFour && !!fused,
    JSON.stringify(b.board[1].map(u => u.cardId)));
  const fusedEl = page.locator('[data-testid="enemy-unit"][data-card-id="toy_t03"]');
  check('合体人形の立ち絵が盤面に表示される', await fusedEl.count() === 1);
  await shot(page, '152-fused-doll-board.png');
  const log = await page.evaluate(() => window.__game.getAnimationLog());
  check('演出ログに doll-fusion ステップが記録される',
    JSON.stringify(log).includes('doll-fusion'), JSON.stringify(log).slice(0, 300));
  check('ページエラーなし', errors.length === 0, errors.join(';'));
  await page.close();
}

// ---------- B) 敵AI防壁集中攻撃 ----------
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await startBattle(page, 'windup-playmate', 'normal');
  await applyScenario(page, 'guard-ai');
  let b = await battle(page);
  check('防壁局面: 味方防壁1体・敵2体',
    b.board[0].length === 1 && b.board[1].length === 2);
  await tid(page, 'end-turn').click();
  b = await waitPlayerTurn(page);
  check('敵AIが防壁へ集中攻撃して破壊する（ターン終了で逃げない）',
    b.board[0].length === 0, JSON.stringify(b.board.map(x => x.map(u => u.cardId))));
  await shot(page, '153-enemy-ai-guard-attack.png');
  check('ページエラーなし', errors.length === 0, errors.join(';'));
  await page.close();
}

// ---------- C) ボス前情報に合成条件 ----------
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await startBattle(page, 'forgotten-doll-girl', 'normal');
  const text = await page.evaluate(() =>
    document.querySelector('[data-testid="boss-intro"]')?.textContent || '');
  check('最終ボス登場説明に人形合成の条件・処理順序が表示される',
    text.includes('人形合成') && text.includes('再召喚→覚醒→人形合成'),
    text.slice(0, 400));
  await shot(page, '154-boss-intro-fusion.png');
  await page.close();
}

// ---------- D) 演出省略でも合成結果は同じ ----------
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await startBattle(page, 'windup-playmate', 'skip');
  await applyScenario(page, 'fusion');
  await tid(page, 'end-turn').click();
  const b = await waitPlayerTurn(page);
  check('演出省略でも合体人形が誕生する',
    b.board[1].some(u => u.cardId === 'toy_t03'),
    JSON.stringify(b.board[1].map(u => u.cardId)));
  await page.close();
}

await browser.close();
console.log(`phase042 browser: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
