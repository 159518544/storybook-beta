// 境界駅ホーム演出 実ブラウザ検証（assert型）
// A案CSS/Canvas＋B案透過素材、施設判定・省略・遷移停止・解像度
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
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
const shot = name => page.screenshot({ path: root + 'screenshots/' + name });
const fxCount = sel => page.locator(`[data-testid="station-fx"] ${sel}`).count();

// A) 通常演出（1600x900）
await page.goto(`${base}?fx=normal`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(900);
check('駅演出レイヤーが通常モードで表示', await tid('station-fx').count() === 1 &&
  await tid('station-fx').getAttribute('data-fx-mode') === 'normal');
check('星素材14・蒸気5・ランタン8・魔法陣1・軌跡3',
  await fxCount('.stfx-star') === 14 && await fxCount('.stfx-steam') === 5 &&
  await fxCount('.stfx-lantern') === 8 && await fxCount('.stfx-clock') === 1 &&
  await fxCount('.stfx-trail') === 3,
  JSON.stringify([await fxCount('.stfx-star'), await fxCount('.stfx-steam'),
    await fxCount('.stfx-lantern'), await fxCount('.stfx-clock'),
    await fxCount('.stfx-trail')]));
check('演出画像8種すべて読み込み済み', await page.evaluate(() => {
  const imgs = [...document.querySelectorAll('[data-testid="station-fx"] img')];
  const assets = new Set(imgs.map(i => i.dataset.fxAsset));
  return imgs.every(i => i.complete && i.naturalWidth > 0) && assets.size === 8;
}));
check('粒子Canvasが描画されている', await tid('station-fx-particles').evaluate(c => {
  if (!c.width || !c.height) return false;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true;
  return false;
}));
check('演出はpointer-events:noneで判定SVGより下', await page.evaluate(() => {
  const fx = document.querySelector('[data-testid="station-fx"]');
  const svg = document.querySelector('.station-svg');
  return getComputedStyle(fx).pointerEvents === 'none' &&
    Number(getComputedStyle(fx).zIndex) < Number(getComputedStyle(svg).zIndex);
}));
check('アニメーションが実際に動いている', await page.evaluate(async () => {
  const steam = document.querySelector('.stfx-steam');
  const a = getComputedStyle(steam).transform + getComputedStyle(steam).opacity;
  await new Promise(r => setTimeout(r, 700));
  const b = getComputedStyle(steam).transform + getComputedStyle(steam).opacity;
  return a !== b;
}));
await shot('63-station-fx.png');

// B) 6施設ホバー輪郭＋クリック接続（演出と併存）
const facilities = [
  ['library', 'library'], ['workshop', 'workshop'], ['restroom', 'restroom'],
  ['tickets', 'tickets'], ['carriage', 'deck-card'], ['train', 'world-select'],
];
for (const [id, panel] of facilities) {
  await page.evaluate(() => window.scrollTo(0, 0)); await sleep(150);
  await tid(`facility-${id}`).hover(); await sleep(400);
  const hoverOk = await tid(`facility-${id}`).evaluate(g =>
    getComputedStyle(g.querySelector('.facility-label')).opacity === '1' &&
    getComputedStyle(g.querySelector('.facility-poly')).stroke === 'rgb(255, 255, 255)');
  if (id === 'workshop') await shot('64-station-fx-hover.png');
  await tid(`facility-${id}`).click();
  if (id === 'train') {
    // Phase 03.1: 機関車は大時計演出後に時空航路室へ遷移し、駅演出は残らない
    await page.waitForSelector('[data-testid="world-select"]', { timeout: 4000 });
    await sleep(300);
    check(`施設 ${id} ホバー輪郭＋クリック接続`, hoverOk &&
      await tid(panel).count() >= 1 && await tid('station-fx').count() === 0);
    await tid('back-station').click(); await sleep(400);
  } else {
    await sleep(350);
    check(`施設 ${id} ホバー輪郭＋クリック接続`, hoverOk &&
      await tid(panel).count() >= 1 && await tid('station-fx').count() === 0);
    // Phase 03.3G 施設独立化: 次施設へは一度境界駅へ戻る
    await tid('back-station').first().click(); await sleep(450);
  }
}

// C) 解像度（1280x720・スマホ横）ずれ・横はみ出しなし
for (const [w, h, name] of [[1280, 720, '65-station-fx-1280x720.png'],
    [844, 390, '66-station-fx-mobile.png']]) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(500);
  const geo = await page.evaluate(() => {
    const stage = document.querySelector('[data-testid="station-stage"]')
      .getBoundingClientRect();
    const clock = document.querySelector('.stfx-clock').getBoundingClientRect();
    const cx = (clock.left + clock.width / 2 - stage.left) / stage.width;
    const cy = (clock.top + clock.height / 2 - stage.top) / stage.height;
    return { cx, cy, ratio: stage.width / stage.height,
      overflow: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  check(`${w}x${h} 魔法陣が大時計中心に一致・横はみ出しなし`,
    Math.abs(geo.cx - 0.5) < 0.02 && Math.abs(geo.cy - 0.225) < 0.03 &&
    Math.abs(geo.ratio - 1672 / 941) < 0.02 && !geo.overflow,
    JSON.stringify(geo));
  await shot(name);
}
await page.setViewportSize({ width: 1600, height: 900 });

// D) 低負荷（short）で個数削減
await page.goto(`${base}?fx=short`);
await page.waitForSelector('[data-testid="station-fx"]');
await sleep(600);
check('低負荷モードで星7・蒸気3に削減',
  await tid('station-fx').getAttribute('data-fx-mode') === 'short' &&
  await fxCount('.stfx-star') === 7 && await fxCount('.stfx-steam') === 3);

// E) 演出省略（skip）で静止
await page.goto(`${base}?fx=skip`);
await page.waitForSelector('[data-testid="station-fx"]');
await sleep(600);
check('省略モードは静止（アニメーションなし・蒸気/軌跡非表示）',
  await tid('station-fx').getAttribute('data-fx-mode') === 'still' &&
  await page.evaluate(() => {
    const star = document.querySelector('.stfx-star');
    const steam = document.querySelector('.stfx-steam');
    return getComputedStyle(star).animationName === 'none' &&
      getComputedStyle(steam).opacity === '0';
  }));
await page.evaluate(() => window.scrollTo(0, 0));
await shot('67-station-fx-skip.png');

// F) reduced-motionでも静止
await page.emulateMedia({ reducedMotion: 'reduce' });
await page.goto(`${base}?fx=normal`);
await page.waitForSelector('[data-testid="station-fx"]');
await sleep(400);
check('prefers-reduced-motionで静止',
  await tid('station-fx').getAttribute('data-fx-mode') === 'still');
await page.emulateMedia({ reducedMotion: null });

// G) 画面遷移で停止・残留なし、戻ると再開
await page.goto(`${base}?fx=normal`);
await page.waitForSelector('[data-testid="station-fx"]');
await sleep(500);
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]', { timeout: 4000 });
await sleep(300);
await tid('depart').click();
await page.waitForSelector('[data-testid="map"]', { timeout: 4000 });
await sleep(400);
check('出発後は駅演出DOMが残らない', await tid('station-fx').count() === 0);
await tid('retreat').click(); await sleep(300);
await tid('retreat').click(); // 確認の再クリック
await sleep(600);
const back = await page.evaluate(() => window.__game?.getScreen());
if (back !== 'station') {
  const btn = page.locator('button', { hasText: '境界駅へ戻る' }).first();
  if (await btn.count()) { await btn.click(); await sleep(500); }
}
check('駅に戻ると演出が再開する',
  await page.evaluate(() => window.__game?.getScreen()) === 'station' &&
  await tid('station-fx').count() === 1 &&
  await tid('station-fx').getAttribute('data-fx-mode') === 'normal');

check('コンソールエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\nstation-fx browser check: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
