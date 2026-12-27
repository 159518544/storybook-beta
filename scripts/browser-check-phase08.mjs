// Phase 08「人形劇の演出家」永続付与 実ブラウザ検証（assert型）
// 登場時付与（破壊5）・付与なし（破壊4）・リーダーチップ・リーダー詳細・
// 戦闘情報・ログ・ターン終了生成・スマホ横844x390の重なり/はみ出し
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile } from '../src/run/run.js';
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
  chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage(
  { viewport: { width: 1600, height: 900 }, hasTouch: true });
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
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase08-${name}.png`) });

async function seed() {
  await page.goto(`${base}?debug=1&fx=skip`);
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(createProfile()));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
}
async function openScenario(name) {
  await seed();
  await tid('debug-start-battle').click(); await sleep(600);
  const mc = tid('mulligan-confirm');
  if (await mc.count()) { await mc.click(); await sleep(400); }
  const t = tid('debug-drawer-toggle'); const drawer = tid('debug-drawer');
  const isOpen = async () => await drawer.count() &&
    await drawer.evaluate(d => d.open);
  if (await t.count() && !(await isOpen())) await t.click();
  await sleep(200);
  await tid(`debug-scenario-${name}`).click(); await sleep(500);
  if (await t.count() && await isOpen()) await t.click();
  await sleep(250);
}
const handIds = () => page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="hand-card"]')]
    .map(e => e.dataset.cardId));
const bodyText = () => page.evaluate(() =>
  document.querySelector('#log')?.textContent || '');

// --- 破壊5: 登場時付与 ---
await openScenario('puppet-director');
check('破壊5局面: 手札に演出家', (await handIds()).includes('toy_u15'),
  JSON.stringify(await handIds()));
// カード詳細（ホバー）で正式説明を確認
await page.locator('[data-testid="hand-card"][data-card-id="toy_u15"]')
  .first().hover();
await sleep(400);
const detail = await tid('card-detail').innerText().catch(() => '');
check('カード詳細: 登場時付与の正式説明',
  detail.includes('味方累計破壊数が5体以上ならリーダーに永続効果を付与') &&
  detail.includes('小型人形カード1枚'), detail.slice(0, 300));
await shot('card-detail');
// 召喚
await page.locator('[data-testid="hand-card"][data-card-id="toy_u15"]')
  .first().click();
await sleep(900);
check('登場時付与: リーダーチップ表示', await tid('ally-leader-aura').count() === 1);
const chipText = await tid('ally-leader-aura').innerText().catch(() => '');
check('リーダーチップ: 破壊累計5/5表示', chipText.includes('5/5'), chipText);
const log1 = await bodyText();
check('戦闘ログ: 付与文面', log1.includes('永続効果が付与された'));
// リーダー詳細（技能ポップオーバー）に付与効果全文
await tid('leader-skill').hover(); await sleep(400);
const auraDesc = await tid('leader-aura-desc').innerText().catch(() => '');
check('リーダー詳細: 付与効果全文・達成済み・重複しない',
  auraDesc.includes('付与効果「人形劇の演出家」') &&
  auraDesc.includes('達成済み') && auraDesc.includes('重複しない'),
  auraDesc.slice(0, 200));
await shot('leader-aura');
// 戦闘情報にも表示
await tid('battle-info-toggle').click(); await sleep(400);
const info = await tid('ally-leader-aura-info').innerText().catch(() => '');
check('戦闘情報: 付与効果表示', info.includes('人形劇の演出家'), info.slice(0, 200));
await tid('battle-info-toggle').click(); await sleep(300);
// ターン終了で小型人形カード生成
const before = await handIds();
await tid('end-turn').click(); await sleep(2500);
const after = await handIds();
const log2 = await bodyText();
check('ターン終了: 小型人形カード生成＋発動ログ',
  after.filter(id => id === 'toy_t01').length >= 1 &&
  log2.includes('リーダー付与効果'),
  `before=${JSON.stringify(before)} after=${JSON.stringify(after)}`);
await shot('generated');
// スマホ横 844x390: チップのはみ出し・縦スクロールなし
await page.setViewportSize({ width: 844, height: 390 }); await sleep(400);
const geo = await page.evaluate(() => {
  const chip = document.querySelector('[data-testid="ally-leader-aura"]')
    ?.getBoundingClientRect();
  return { chip: !!chip,
    inside: !!chip && chip.left >= -2 && chip.right <= innerWidth + 2 &&
      chip.top >= -2 && chip.bottom <= innerHeight + 2,
    scrollY: document.documentElement.scrollHeight >
      document.documentElement.clientHeight + 2 };
});
check('スマホ横844x390: チップ画面内・縦スクロールなし',
  geo.chip && geo.inside && !geo.scrollY, JSON.stringify(geo));
await shot('mobile-844x390');
await page.setViewportSize({ width: 1600, height: 900 }); await sleep(300);

// --- 破壊4: 付与されない ---
await openScenario('puppet-director-early');
await page.locator('[data-testid="hand-card"][data-card-id="toy_u15"]')
  .first().click();
await sleep(900);
check('破壊4登場: リーダーチップなし',
  await tid('ally-leader-aura').count() === 0);
const log3 = await bodyText();
check('戦闘ログ: 付与されなかった文面',
  log3.includes('永続効果は付与されなかった'));
await shot('not-granted');

check('コンソール/ページエラーなし', errors.length === 0,
  errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`phase08 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
