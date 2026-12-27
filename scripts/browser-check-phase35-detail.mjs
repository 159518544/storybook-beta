// Phase 35 通常カード詳細も魔法陣と同じ中央・手札上表示 実ブラウザ検証（assert型）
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
  { path: join(root, `screenshots/phase35-${name}.png`) });
// 詳細パネルと手札・オートバー等の矩形関係を測る
const measure = () => page.evaluate(() => {
  const R = sel => { const e = document.querySelector(sel);
    if (!e) return null; const r = e.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom,
      width: r.width, height: r.height }; };
  const overlap = (a, b) => !!a && !!b &&
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const detail = R('[data-testid="card-detail"]');
  const hand = R('[data-testid="fan-hand"]');
  const handCards = [...document.querySelectorAll('[data-testid="hand-card"]')]
    .map(e => { const r = e.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
  return { detail, hand,
    detailText: document.querySelector('[data-testid="card-detail"]')
      ?.innerText || '',
    overlapAuto: overlap(detail, R('[data-testid="auto-bar"]')),
    overlapTurn: overlap(detail, R('[data-testid="turn-indicator"]')),
    overlapHand: handCards.some(c => overlap(detail, c)),
    handTop: handCards.length ? Math.min(...handCards.map(c => c.top)) : null,
    pointerEvents: getComputedStyle(
      document.querySelector('[data-testid="card-detail"]')).pointerEvents,
    scrollOk: document.documentElement.scrollHeight <= innerHeight + 2,
    inViewport: !!detail && detail.left >= 0 && detail.top >= 0 &&
      detail.right <= innerWidth && detail.bottom <= innerHeight };
});

await page.goto('file://' + root + 'index.html');
await sleep(800);
const titleText = await page.locator('body').innerText();
check('通常版 Phase 35表示', titleText.includes('Phase 35'),
  titleText.slice(0, 200));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev/.test(readFileSync(root + 'index.html', 'utf8')));

// 魔法検証戦闘（敵=炎の魔法陣Lv1・味方=知識の魔法陣）
await page.goto('file://' + root + 'dev.html?fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(1000);
await tid('dev11-toggle').click(); await sleep(300);
await tid('dev17-magic-battle').click(); await sleep(900);
check('敵魔法陣（炎）表示', await tid('enemy-magic-circle').count() === 1);
await tid('enemy-magic-circle').hover(); await sleep(400);
await shot('enemy-circle-detail');
let m = await measure();
check('敵魔法陣詳細: 名称・Lv・効果文が見える',
  m.detailText.includes('炎の魔法陣') && m.detailText.includes('Lv1') &&
  m.detailText.includes('スペルのダメージ+1'), m.detailText);
check('敵魔法陣詳細: 手札の上に大きく表示',
  m.detail && m.handTop !== null && m.detail.bottom <= m.handTop + 2 && m.handTop - m.detail.bottom <= 130 &&
  m.detail.width >= 520, JSON.stringify(m.detail) + ' handTop=' + m.handTop);
check('敵魔法陣詳細: オート設定・ターンピルと重ならない',
  !m.overlapAuto && !m.overlapTurn);
check('敵魔法陣詳細: 手札カードと重ならず画面内・操作を遮らない',
  !m.overlapHand && m.inViewport && m.pointerEvents === 'none' && m.scrollOk);

// 味方魔法陣も同じ位置
await tid('ally-magic-circle').hover(); await sleep(400);
m = await measure();
check('味方魔法陣詳細: 手札の上に表示',
  m.detailText.includes('知識の魔法陣') &&
  m.detail.bottom <= m.handTop + 2 && m.handTop - m.detail.bottom <= 130 && !m.overlapAuto, m.detailText);
await shot('ally-circle-detail');

// カード詳細も手札上へ統一
await tid('hand-card').first().hover(); await sleep(400);
m = await measure();
check('カード詳細: 手札の上に大きく表示',
  m.detail.bottom <= m.handTop + 2 && m.handTop - m.detail.bottom <= 130 && m.detail.width >= 520 &&
  !m.overlapAuto, JSON.stringify(m.detail));
await shot('card-detail');

// Dキーでも小型ポップではなく中央パネルに出る
await tid('hand-card').first().focus();
await page.keyboard.press('d'); await sleep(400);
m = await measure();
check('Dキー詳細: 小型ポップなし・中央パネル表示',
  await tid('card-detail-pop').count() === 0 &&
  m.detail.bottom <= m.handTop + 2 && m.detail.width >= 520,
  JSON.stringify(m.detail));

// 盤面フォロワー詳細も同じ位置
const boardUnit = await tid('ally-unit').count() ? 'ally-unit' : 'enemy-unit';
if (await tid(boardUnit).count()) {
  await tid(boardUnit).first().hover(); await sleep(400);
  m = await measure();
  check('盤面フォロワー詳細: 手札の上に大きく表示',
    m.detail.bottom <= m.handTop + 2 && m.handTop - m.detail.bottom <= 130 &&
    m.detail.width >= 520 && !m.overlapAuto && !m.overlapHand,
    JSON.stringify(m.detail));
  await shot('board-unit-detail');
}

// 最大盤面（5v5）でも詳細が手札上・オートバーと重ならない
await page.goto('file://' + root + 'dev.html?fx=skip');
await sleep(1000);
await tid('dev11-toggle').click(); await sleep(300);
await tid('dev21-midboss-full').click(); await sleep(900);
check('最大盤面: 敵魔法陣表示', await tid('enemy-magic-circle').count() === 1);
await tid('hand-card').first().hover(); await sleep(400);
m = await measure();
check('最大盤面: 手札カード詳細は手札上・重なりなし',
  m.detail.bottom <= m.handTop + 2 && m.handTop - m.detail.bottom <= 130 && !m.overlapAuto && !m.overlapHand &&
  m.inViewport, JSON.stringify(m.detail) + ' handTop=' + m.handTop);
await shot('max-board-detail');

// スマホ横844x390
await page.setViewportSize({ width: 844, height: 390 });
await sleep(500);
await tid('hand-card').first().hover(); await sleep(400);
m = await measure();
check('スマホ横844x390: 手札カード詳細は手札上・画面内・縦スクロールなし',
  m.detail.bottom <= m.handTop + 2 && m.handTop - m.detail.bottom <= 130 && m.inViewport && m.scrollOk &&
  !m.overlapAuto, JSON.stringify(m.detail) + ' handTop=' + m.handTop);
await shot('mobile-detail');

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase35 detail browser: ${checks - failures}/${checks}`);
process.exit(failures ? 1 : 0);
