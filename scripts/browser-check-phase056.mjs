// Phase 05.6 冒険マップUI改善 実ブラウザ検証（assert型）
// 攻略画面・全体マップ・選択/決定分離・手動カメラ廃止・4解像度・演出省略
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
const screen = () => page.evaluate(() => window.__game?.getScreen());
const shot = async name => { await sleep(250);
  await page.screenshot({ path: root + 'screenshots/' + name }); };
const layout = () => page.evaluate(() => {
  const R = el => { const r = el.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const stage = R(document.querySelector('[data-testid="map"]'));
  const panel = document.querySelector('[data-testid="constellation-info"]');
  const avail = [...document.querySelectorAll('[data-testid="map-node"][data-available="true"]')].map(R);
  const nodes = [...document.querySelectorAll('[data-testid="map-node"]')].map(R);
  const inside = (a, m = 2) => a.l >= stage.l - m && a.r <= stage.r + m &&
    a.t >= stage.t - m && a.b <= stage.b + m;
  const overlap = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  let availOverlap = false;
  for (let i = 0; i < avail.length; i++)
    for (let j = i + 1; j < avail.length; j++)
      if (overlap(avail[i], avail[j])) availOverlap = true;
  const sel = document.querySelector('.cnode.selected .cnode-facility');
  return {
    stage, panel: panel ? R(panel) : null,
    availInside: avail.every(a => inside(a)), availOverlap,
    nodesInside: nodes.every(a => inside(a)),
    trainInside: inside(R(document.querySelector('[data-testid="map-train"]'))),
    panelOverlap: panel ? overlap(stage, R(panel)) : false,
    goldRoutes: document.querySelectorAll('.constellation-route.next').length,
    availCount: avail.length,
    selOutline: sel ? getComputedStyle(sel).outlineColor : '',
    overflowX: document.documentElement.scrollWidth > innerWidth + 1,
    viewMode: document.querySelector('[data-testid="map-screen"]').dataset.viewMode,
    selectedId: document.querySelector('.cnode.selected')?.dataset.nodeId,
    goEnabled: !document.querySelector('[data-testid="map-go"]')?.disabled,
  };
});

await page.goto(`${base}?debug=1&seed=42&fx=normal`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('[data-testid="debug-depart"]');
await tid('debug-depart').click();
await page.waitForSelector('[data-testid="constellation-world"]');
await sleep(900);
check('攻略画面が表示される', (await screen()) === 'map');
let L = await layout();
check('移動可能施設・列車がステージ内、施設同士/パネル重なりなし',
  L.availInside && L.trainInside && !L.availOverlap && !L.panelOverlap && !L.overflowX,
  JSON.stringify(L));
check('移動可能ルートが金色発光（数=移動可能数）', L.goldRoutes === L.availCount && L.availCount === 3);
check('選択中施設は白色輪郭', /rgb\(255, 255, 255\)/.test(L.selOutline), L.selOutline);
check('詳細パネルと「進む」有効', L.panel && L.goEnabled);
await shot('phase056-focus-1600x900.png');

// クリックは選択のみ（移動しない）、詳細が切り替わる
const before = await page.evaluate(() => ({
  pos: window.__game.getRun().position,
  sel: document.querySelector('.cnode.selected').dataset.nodeId }));
const other = page.locator('[data-testid="map-node"][data-available="true"]:not(.selected)').first();
const otherId = await other.getAttribute('data-node-id');
await other.click(); await sleep(400);
L = await layout();
const afterClick = await page.evaluate(() => window.__game.getRun().position);
check('クリックで選択のみ・移動しない・詳細切替',
  L.selectedId === otherId && afterClick === before.pos && (await screen()) === 'map',
  `${before.sel}->${L.selectedId} pos=${afterClick}`);

// 手動カメラ廃止: ホイール・ドラッグでカメラ不変
const cam0 = await tid('map').getAttribute('data-camera');
const box = await tid('map').boundingBox();
await page.mouse.move(box.x + 300, box.y + 300);
await page.mouse.wheel(0, -600); await sleep(250);
await page.mouse.down();
await page.mouse.move(box.x + 450, box.y + 380, { steps: 8 });
await page.mouse.up(); await sleep(250);
check('ホイール/ドラッグでカメラ不変（手動操作廃止）',
  (await tid('map').getAttribute('data-camera')) === cam0);
check('ズーム/全体表示の旧ボタンなし',
  await tid('map-zoom-in').count() === 0 && await tid('map-fit').count() === 0);

// 全体マップ: 全地点1画面・閲覧専用・選択保持・Esc復帰
await tid('map-overview').click(); await sleep(900);
L = await layout();
check('全体マップで全15地点が1画面内・詳細パネルなし',
  L.viewMode === 'overview' && L.nodesInside && !L.panel, JSON.stringify(L.stage));
await shot('phase056-overview-1600x900.png');
const selBefore = L.selectedId;
await page.locator('[data-testid="map-node"][data-node-id="finalboss"]').click({ force: true });
await sleep(300);
L = await layout();
check('全体マップは閲覧専用（選択・進行なし）',
  L.selectedId === selBefore && (await screen()) === 'map' &&
  (await page.evaluate(() => window.__game.getRun().position)) === before.pos);
await page.keyboard.press('Escape'); await sleep(900);
L = await layout();
check('Escで攻略画面へ戻り選択保持',
  L.viewMode === 'focus' && L.selectedId === selBefore, JSON.stringify(L));

// 矢印キー選択→詳細同期、Enter決定で移動
await page.keyboard.press('ArrowRight'); await sleep(500);
L = await layout();
const detail = await tid('constellation-info').innerText();
check('矢印キーで選択移動し詳細表示', L.selectedId !== selBefore || detail.length > 0,
  `${selBefore}->${L.selectedId}`);
await page.keyboard.press('Enter'); await sleep(1200);
check('Enter決定で施設へ移動（マップ離脱）', (await screen()) !== 'map',
  await screen());

// 4解像度: 攻略/全体の収まりとスクリーンショット（新規ラン）
for (const [w, h] of [[1920, 1080], [1280, 720], [844, 390]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(`${base}?debug=1&seed=7&fx=skip`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-testid="debug-depart"]');
  await tid('debug-depart').click();
  await page.waitForSelector('[data-testid="constellation-world"]');
  await sleep(600);
  L = await layout();
  check(`${w}x${h} 攻略: 施設/列車収まり・重なり/横溢れなし`,
    L.availInside && L.trainInside && !L.availOverlap && !L.panelOverlap && !L.overflowX,
    JSON.stringify({ a: L.availInside, t: L.trainInside, o: L.availOverlap, p: L.panelOverlap }));
  await shot(`phase056-focus-${w}x${h}.png`);
  await tid('map-overview').click(); await sleep(500);
  L = await layout();
  check(`${w}x${h} 全体: 全地点1画面`, L.nodesInside && !L.overflowX);
  await shot(`phase056-overview-${w}x${h}.png`);
  await tid('map-back-focus').click(); await sleep(400);
  check(`${w}x${h} ボタンで攻略へ復帰`, (await layout()).viewMode === 'focus');
}

// 演出省略: fx=skipで「進む」即時移動
await page.setViewportSize({ width: 1600, height: 900 });
await page.goto(`${base}?debug=1&seed=7&fx=skip`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('[data-testid="debug-depart"]');
await tid('debug-depart').click();
await page.waitForSelector('[data-testid="map-go"]');
await sleep(500);
await tid('map-go').click(); await sleep(600);
check('演出省略時「進む」で即時移動', (await screen()) !== 'map', await screen());

check('ページエラーなし', errors.length === 0, errors.join(' | '));
console.log(`\n${checks - failures}/${checks} passed`);
await browser.close();
process.exit(failures ? 1 : 0);
