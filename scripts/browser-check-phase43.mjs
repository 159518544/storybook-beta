// Phase 43 魔法陣2つ展開・Lv3・入替/強化選択 実ブラウザ検証（assert型）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createDevProfile, buildCustomBattleState } from '../src/dev/dev-core.js';
import { MAGIC_ENEMIES } from '../src/data/enemies.js';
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
  { path: join(root, `screenshots/phase43-${name}.png`) });

await page.goto('file://' + root + 'index.html');
await sleep(800);
const titleText = await page.locator('body').innerText();
check('通常版タイトル・Phase 43表示', titleText.includes('Phase 43'),
  titleText.slice(0, 200));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev/.test(readFileSync(root + 'index.html', 'utf8')));

// 魔法陣2つ（炎Lv2・知識Lv1）＋魔法陣の強化を手札に持つ戦闘を注入
const devProfile = createDevProfile('rich');
const enemy = MAGIC_ENEMIES[0];
const battleState = buildCustomBattleState(devProfile, enemy.enemyId, {
  leaderId: 'magic-girl', leaderLevel: 30,
  player: { hand: ['mgc_r09'],
    deck: Array(20).fill('mgc_n01'), board: ['mgc_ur03'],
    graveyard: [], destroyed: 0 },
  enemy: { hand: [], deck: Array(20).fill('mgc_n02'),
    board: ['mgc_n02'], graveyard: [], destroyed: 0 },
  magic: { player: { power: 6, chain: 0,
    circles: [{ circleId: 'flame', level: 2 },
      { circleId: 'knowledge', level: 1 }] } },
  seed: 43 });
battleState.handCostDelta = [[1], []]; // コスト2→1（初ターンマナ1で使用可能に）
await page.goto('file://' + root + 'dev.html?fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(1000);
await page.evaluate(([state, foe]) => {
  window.__sbDev.setBattleState(state, foe);
}, [battleState, enemy]);
await sleep(1000);
check('戦闘: 魔法陣チップが2つ表示される',
  await tid('ally-magic-circle').count() === 1 &&
  await tid('ally-magic-circle-1').count() === 1);
let body = await page.locator('body').innerText();
check('戦闘: 炎Lv2・知識Lv1表示',
  body.includes('炎の魔法陣 Lv2') && body.includes('知識の魔法陣 Lv1'));
await shot('battle-two-circles');

// 魔法陣の強化 → 対象選択ボタン2つ → 炎を選んでLv3
await page.locator('[data-testid="hand-card"][data-card-id="mgc_r09"]').click();
await sleep(600);
check('強化選択: ボタン2つ表示',
  await tid('magic-circle-enhance-choice-0').count() === 1 &&
  await tid('magic-circle-enhance-choice-1').count() === 1);
body = await page.locator('body').innerText();
check('強化選択: 対象表示', body.includes('対象を選択') && body.includes('炎の魔法陣 Lv2→Lv3'));
await shot('enhance-choice');
await tid('magic-circle-enhance-choice-0').click();
await sleep(800);
body = await page.locator('body').innerText();
check('強化後: 炎Lv3表示', body.includes('炎の魔法陣 Lv3'));
await shot('battle-flame-lv3');

// リーダースキル（満杯）→ 入替選択ボタン
await tid('leader-skill').click();
await sleep(600);
check('入替選択: 癒しの入替ボタン2つ表示',
  await tid('magic-circle-choice-healing-replace-0').count() === 1 &&
  await tid('magic-circle-choice-healing-replace-1').count() === 1);
body = await page.locator('body').innerText();
check('入替選択: 入替先表示',
  body.includes('と入替'));
await shot('replace-choice');
await tid('magic-circle-choice-healing-replace-1').click();
await sleep(800);
body = await page.locator('body').innerText();
check('入替後: 炎Lv3・癒しLv1表示',
  body.includes('炎の魔法陣 Lv3') && body.includes('癒しの魔法陣 Lv1') &&
  !body.includes('知識の魔法陣 Lv1'));
await shot('battle-after-replace');

// スマホ横844x390
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
check('スマホ横844x390: 横スクロールなし・チップ2つ',
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 2) &&
  await tid('ally-magic-circle').count() === 1 &&
  await tid('ally-magic-circle-1').count() === 1);
await shot('battle-mobile');

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
