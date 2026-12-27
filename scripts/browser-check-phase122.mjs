// Phase 12.2 無属性限定フォロワー立ち絵7種 実ブラウザ検証（assert型）
// 最大盤面5対5・味方反転・足元影・スマホ横844x390・カード絵分離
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
  { path: join(root, `screenshots/phase122-${name}.png`) });
const IDS = ['neu_l03', 'neu_l04', 'neu_l05', 'neu_l07',
             'neu_l09', 'neu_l11', 'neu_l12'];

await page.goto(`${base}?debug=1&fx=skip`);
await page.evaluate(json => { localStorage.clear();
  localStorage.setItem('storybook-phase02-profile', json); },
  serializeProfile(createProfile()));
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(400);
await tid('debug-start-battle').click(); await sleep(600);
const mc = tid('mulligan-confirm');
if (await mc.count()) { await mc.click(); await sleep(400); }
const t = tid('debug-drawer-toggle'), drawer = tid('debug-drawer');
const isOpen = async () => await drawer.count() &&
  await drawer.evaluate(d => d.open);
if (await t.count() && !(await isOpen())) await t.click();
await sleep(200);
await tid('debug-scenario-phase122-standees').click(); await sleep(700);
if (await t.count() && await isOpen()) await t.click();
await sleep(300);

const board = await page.evaluate(ids => {
  const units = [...document.querySelectorAll(
    '[data-testid="ally-unit"], [data-testid="enemy-unit"]')];
  return {
    total: units.length,
    ally: document.querySelectorAll('[data-testid="ally-unit"]').length,
    enemy: document.querySelectorAll('[data-testid="enemy-unit"]').length,
    rows: units.map(u => {
      const img = u.querySelector('img.unit-art, img');
      const r = u.getBoundingClientRect();
      return { id: u.dataset.cardId, src: img?.getAttribute('src') || '',
        natural: img?.naturalWidth || 0,
        shadow: !!u.querySelector('.unit-shadow'),
        transform: img ? getComputedStyle(img).transform : '',
        inView: r.left >= -2 && r.right <= innerWidth + 2 &&
                r.top >= -2 && r.bottom <= innerHeight + 2 };
    }),
    present: ids.filter(id => units.some(u => u.dataset.cardId === id)),
  };
}, IDS);
check('最大盤面5対5が表示される',
  board.total === 10 && board.ally === 5 && board.enemy === 5,
  JSON.stringify(board));
check('立ち絵7種すべてが盤面に表示される',
  board.present.length === 7, board.present.join(','));
check('盤面画像は assets/units の立ち絵で読み込み済み',
  board.rows.every(r => r.src.includes(`assets/units/${r.id}.png`) &&
    r.natural > 0), JSON.stringify(board.rows));
check('足元影が全ユニットにある',
  board.rows.every(r => r.shadow));
check('最大盤面でも画面内に収まる',
  board.rows.every(r => r.inView), JSON.stringify(board.rows));
check('横スクロールなし',
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 2));
await shot('battle-max-board');

// 手札のカード絵は従来どおりカード絵（立ち絵と分離）
const hand = await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="hand-card"]')].map(c => {
    const img = c.querySelector('img.sb-card-art');
    return { id: c.dataset.cardId, src: img?.getAttribute('src') || '',
      natural: img?.naturalWidth || 0 };
  }));
check('手札はカード絵のまま表示される',
  hand.length >= 2 && hand.every(r =>
    r.src.includes(`assets/cards/art/${r.id}.png`) && r.natural > 0),
  JSON.stringify(hand));

// スマホ横
await page.setViewportSize({ width: 844, height: 390 });
await sleep(700);
check('スマホ横844x390: 横スクロールなし・盤面10体維持',
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 2 &&
    document.querySelectorAll(
      '[data-testid="ally-unit"], [data-testid="enemy-unit"]').length === 10));
check('スマホ横844x390: 立ち絵が読み込まれている',
  await page.evaluate(() =>
    [...document.querySelectorAll(
      '[data-testid="ally-unit"] img, [data-testid="enemy-unit"] img')]
      .every(img => img.naturalWidth > 0)));
await shot('battle-mobile');
await page.setViewportSize({ width: 1600, height: 900 });
await sleep(400);

check('コンソール/ページエラーなし', errors.length === 0,
  errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} checks passed`);
process.exit(failures ? 1 : 0);
