// 境界駅 大時計アニメーション 実ブラウザ検証（assert型）
// 盤面再描画で元の針が二重でないこと、針の回転、出発時の逆回転＋発光、
// 施設選択・解像度・演出省略・遷移残留を確認する。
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
const handDeg = name => page.evaluate(n => {
  const g = document.querySelector(`.stfx-hand-${n}`);
  const m = /rotate\((-?[\d.]+)/.exec(g?.getAttribute('transform') || '');
  return m ? Number(m[1]) : null;
}, name);

// タイトル画面経由で境界駅へ（Closed Beta以降）
async function enterStation() {
  await page.waitForTimeout(500);
  if (await tid('consent-deny').count()) await tid('consent-deny').click();
  if (await tid('title-station').count()) {
    await tid('title-station').click();
    await page.waitForTimeout(400);
    if (await tid('title-station').count()) await tid('title-station').click();
  }
  await page.waitForSelector('[data-testid="station-clock"]');
}
// A) 通常表示: 盤面パッチ＋針3本、元の針は覆われている
await page.goto(`${base}?fx=normal`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await enterStation();
await sleep(700);
check('時計盤面レイヤーと長針・短針・秒針が各1本',
  await tid('station-clock').count() === 1 &&
  await page.locator('.stfx-hand-hour').count() === 1 &&
  await page.locator('.stfx-hand-minute').count() === 1 &&
  await page.locator('.stfx-hand-second').count() === 1 &&
  await page.locator('.stfx-numeral').count() === 12);
check('盤面パッチが不透明で元の針を覆う', await page.evaluate(() => {
  const face = document.querySelector('.stfx-dial-face');
  const cs = getComputedStyle(face);
  return cs.fillOpacity === '1' && face.getAttribute('fill').includes('stfx-dial-grad');
}));
await shot('68-station-clock.png');
// 時計拡大（要素スクリーンショットを盤面周辺で切り取る）
const stageBox = await tid('station-stage').boundingBox();
await page.screenshot({ path: root + 'screenshots/69-station-clock-zoom.png',
  clip: { x: stageBox.x + stageBox.width * 0.40, y: stageBox.y,
    width: stageBox.width * 0.20, height: stageBox.height * 0.46 } });

// B) 針が実際に回転する（秒針は現実より速い: 1.2秒で約27度）
const s1 = await handDeg('second'), m1 = await handDeg('minute');
await sleep(1200);
const s2 = await handDeg('second'), m2 = await handDeg('minute');
check('秒針が反時計回りに回転し長針も連動する（Phase 05.1）',
  s1 - s2 > 15 && s1 - s2 < 45 && m2 < m1 && m1 - m2 < 1,
  `second ${s1}->${s2} minute ${m1}->${m2}`);

// C) 6施設ホバー輪郭・クリック接続（時計レイヤーが判定を妨げない）
check('時計レイヤーはpointer-events:noneで判定SVGより下',
  await page.evaluate(() => {
    const dial = document.querySelector('.stfx-clock-dial');
    const svg = document.querySelector('.station-svg');
    return getComputedStyle(dial).pointerEvents === 'none' &&
      Number(getComputedStyle(document.querySelector('.station-fx')).zIndex) <
        Number(getComputedStyle(svg).zIndex);
  }));
const facilities = [
  ['library', 'library'], ['workshop', 'workshop'], ['restroom', 'restroom'],
  ['tickets', 'tickets'], ['carriage', 'deck-card'], ['train', 'world-select'],
];
for (const [id, panel] of facilities) {
  await page.evaluate(() => window.scrollTo(0, 0)); await sleep(120);
  await tid(`facility-${id}`).hover(); await sleep(300);
  const hoverOk = await tid(`facility-${id}`).evaluate(g =>
    getComputedStyle(g.querySelector('.facility-label')).opacity === '1' &&
    getComputedStyle(g.querySelector('.facility-poly')).stroke === 'rgb(255, 255, 255)');
  await tid(`facility-${id}`).click();
  if (id === 'train') {
    // Phase 03.1: 機関車は大時計演出後に時空航路室へ遷移し、時計DOMは残らない
    await page.waitForSelector('[data-testid="world-select"]', { timeout: 4000 });
    await sleep(300);
    check(`施設 ${id} ホバー輪郭＋クリック接続`, hoverOk &&
      await tid(panel).count() >= 1 && await tid('station-clock').count() === 0);
    await tid('back-station').click(); await sleep(400);
  } else {
    await sleep(350);
    check(`施設 ${id} ホバー輪郭＋クリック接続`, hoverOk &&
      await tid(panel).count() >= 1 && await tid('station-clock').count() === 0);
    // Phase 03.3G 施設独立化: 次施設へは一度境界駅へ戻る
    await tid('back-station').first().click(); await sleep(450);
  }
}

// D) 解像度: 時計中心が背景座標系(50.06%,23.38%)に一致
for (const [w, h] of [[1600, 900], [1280, 720], [844, 390]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(450);
  const geo = await page.evaluate(() => {
    const stage = document.querySelector('[data-testid="station-stage"]')
      .getBoundingClientRect();
    const face = document.querySelector('.stfx-dial-face').getBoundingClientRect();
    return {
      cx: (face.left + face.width / 2 - stage.left) / stage.width,
      cy: (face.top + face.height / 2 - stage.top) / stage.height,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
    };
  });
  check(`${w}x${h} 時計中心一致・横はみ出しなし`,
    Math.abs(geo.cx - 0.5006) < 0.01 && Math.abs(geo.cy - 0.2338) < 0.015 &&
    !geo.overflow, JSON.stringify(geo));
}
await page.setViewportSize({ width: 1600, height: 900 });
await page.evaluate(() => window.scrollTo(0, 0)); await sleep(300);

// E) 航路室入室時: 大時計が逆回転＋魔法陣/線路発光（Phase 03.1で入室演出に一本化）
const beforeDepart = await handDeg('second');
await tid('facility-train').click();
await sleep(650);
const during = await page.evaluate(() => ({
  departing: document.querySelector('[data-testid="station-fx"]')
    ?.dataset.departing === '1',
  glow: getComputedStyle(document.querySelector('.stfx-clock')).opacity,
  screen: window.__game?.getScreen(),
}));
const duringDeg = await handDeg('second');
await shot('70-station-clock-depart.png');
check('出発時に発光し針が逆回転する',
  during.departing && Number(during.glow) > 0.8 && duringDeg < beforeDepart,
  JSON.stringify({ ...during, beforeDepart, duringDeg }));
await page.waitForSelector('[data-testid="world-select"]', { timeout: 4000 });
await sleep(300);
await tid('depart').click();
await page.waitForSelector('[data-testid="map"]', { timeout: 4000 });
await sleep(400);
check('出発後は駅演出・時計DOMが残らない',
  await tid('station-fx').count() === 0 && await tid('station-clock').count() === 0);

// F) 演出省略: 針静止・出発も即時遷移
await page.evaluate(() => localStorage.clear());
await page.goto(`${base}?fx=skip`);
await enterStation();
await sleep(500);
const skip1 = await handDeg('second');
await sleep(900);
const skip2 = await handDeg('second');
check('省略モードは針が静止する', skip1 === skip2, `${skip1}->${skip2}`);
await page.evaluate(() => window.scrollTo(0, 0));
await shot('71-station-clock-skip.png');
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]', { timeout: 3000 });
await sleep(200);
await tid('depart').click();
await page.waitForSelector('[data-testid="map"]', { timeout: 3000 });
check('省略モードは出発演出なしで即時遷移',
  await tid('station-clock').count() === 0);

// G) reduced-motionでも静止
await page.emulateMedia({ reducedMotion: 'reduce' });
await page.evaluate(() => localStorage.clear());
await page.goto(`${base}?fx=normal`);
await enterStation();
await sleep(400);
const rm1 = await handDeg('second');
await sleep(800);
check('prefers-reduced-motionで針が静止する', rm1 === await handDeg('second'));
await page.emulateMedia({ reducedMotion: null });

check('コンソールエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\nstation-clock browser check: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
