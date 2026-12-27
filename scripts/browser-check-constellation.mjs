// 星座型冒険マップ（Phase 03.2）実ブラウザ検証（assert型）
// 15地点・施設/星・カメラ操作・情報公開・移動分離・収集点灯・完成演出・
// 再読込一致・2解像度・演出省略・帰還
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
const shot = async name => {
  await page.evaluate(() => document.querySelector('[data-testid="map"]')
    ?.scrollIntoView({ block: 'start' }));
  await sleep(250);
  await page.screenshot({ path: root + 'screenshots/' + name });
};
const screen = () => page.evaluate(() => window.__game?.getScreen());
const camera = () => tid('map').getAttribute('data-camera');

// A) 出発 → 星座マップ表示
await page.goto(`${base}?debug=1&seed=42&fx=normal`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('[data-testid="debug-depart"]');
await tid('debug-depart').click();
await page.waitForSelector('[data-testid="constellation-world"]');
await sleep(800);
check('星座マップが表示される', (await screen()) === 'map');
const counts = await page.evaluate(() => ({
  nodes: document.querySelectorAll('[data-testid="map-node"]').length,
  facilities: document.querySelectorAll('[data-testid="map-facility"]').length,
  stars: document.querySelectorAll('[data-testid="map-star"]').length,
  routes: document.querySelectorAll('.constellation-route').length,
  avail: document.querySelectorAll('[data-available="true"]').length,
  silhouette: !!document.querySelector('[data-testid="constellation-silhouette"]'),
  train: !!document.querySelector('[data-testid="map-train"]'),
  imgsOk: [...document.querySelectorAll('[data-testid="map"] img')]
    .every(i => i.complete && i.naturalWidth > 0),
  overflow: document.documentElement.scrollWidth > innerWidth + 1,
}));
check('15地点・施設14・星14・航路26・選択可能3・画像欠落なし',
  counts.nodes === 15 && counts.facilities === 14 && counts.stars === 14 &&
  counts.routes === 26 && counts.avail === 3 && counts.silhouette &&
  counts.train && counts.imgsOk && !counts.overflow, JSON.stringify(counts));
check('収集率0/14表示', (await tid('constellation-collection').innerText()).includes('0/14'));
await shot('79-constellation-map.png');

// B) 自動カメラ（Phase 05.6: 全体マップ切替のみ、手動操作廃止）
const camFocus = await camera();
await tid('map-overview').click(); await sleep(900);
const camFit = await camera();
check('全体マップでカメラが引く', camFit !== camFocus &&
  parseFloat(camFit) < parseFloat(camFocus), `${camFocus} -> ${camFit}`);
await shot('80-constellation-fit.png');
await tid('map-back-focus').click(); await sleep(900);
check('攻略画面へ戻ると現在地フレーム', (await camera()) === camFocus);
const stageBox = await tid('map').boundingBox();
await page.mouse.move(stageBox.x + stageBox.width * 0.5, stageBox.y + stageBox.height * 0.5);
await page.mouse.down();
await page.mouse.move(stageBox.x + stageBox.width * 0.5 - 180,
  stageBox.y + stageBox.height * 0.5 + 60, { steps: 10 });
await page.mouse.up(); await sleep(250);
await page.mouse.wheel(0, -600); await sleep(250);
check('ドラッグ/ホイールではカメラ・進行とも不変',
  (await camera()) === camFocus && (await screen()) === 'map' &&
  await page.evaluate(() => window.__game.getRun().position === null));

// C) 情報公開範囲と不正移動の拒否
await page.evaluate(() => document.querySelector('[data-node-id="s5-right"]')?.click());
await sleep(300);
const farInfo = await tid('constellation-info').innerText();
check('遠方の敵情報は隣接時公開と表示', farInfo.includes('隣接した時に公開'), farInfo);
check('遠方クリックでは移動しない',
  (await screen()) === 'map' &&
  await page.evaluate(() => window.__game.getRun().position === null));
await page.evaluate(() => document.querySelector('[data-node-id="finalboss"]')?.click());
await sleep(300);
const bossInfo = await tid('constellation-info').innerText();
check('最終ボス情報は開始時から公開',
  bossInfo.includes('忘れられた人形の少女') && bossInfo.includes('人形の城'), bossInfo);

// D) 列車移動 → イベント完了 → 星点灯・収集1/14
await page.evaluate(() => document.querySelector('[data-testid="map"]')
  .scrollIntoView({ block: 'start' }));
await sleep(200);
await page.locator('[data-node-id="s1-center"]').click(); await sleep(300);
await tid('map-go').click();
await sleep(250);
check('列車移動演出中はマップに留まる', (await screen()) === 'map');
await page.waitForSelector('[data-testid="event"]', { timeout: 4000 });
check('移動後にイベントへ到着', (await screen()) === 'event');
await page.locator('[data-testid="event-choice"]:not([disabled])').last().click();
await sleep(300);
if (await tid('event-confirm').count()) await tid('event-confirm').click();
await sleep(400);
check('イベント完了でマップへ戻り収集1/14',
  (await screen()) === 'map' &&
  (await tid('constellation-collection').innerText()).includes('1/14'));
const litStar = await page.evaluate(() => {
  const node = document.querySelector('[data-node-id="s1-center"]');
  return node?.querySelector('[data-testid="map-star"]')?.getAttribute('src');
});
check('攻略済みの星が金星になる', /star_gold/.test(litStar || ''), litStar);
await shot('82-constellation-lit.png');

// E) 再読込でマップ・現在地・収集が一致（再抽選なし）
const before = await page.evaluate(() => {
  const run = window.__game.getRun();
  return { types: run.map.layers.flat().map(n => n.type).join(','),
           position: run.position,
           stars: window.__game.getProfile().constellation.toy.normal.stars };
});
await page.reload();
await page.waitForSelector('[data-testid="constellation-world"]');
await sleep(600);
const after = await page.evaluate(() => {
  const run = window.__game.getRun();
  return { types: run.map.layers.flat().map(n => n.type).join(','),
           position: run.position,
           stars: window.__game.getProfile().constellation.toy.normal.stars };
});
check('再読込でマップ・現在地・収集が一致',
  JSON.stringify(before) === JSON.stringify(after),
  JSON.stringify({ before, after }));

// F) 1280x720表示
await page.setViewportSize({ width: 1280, height: 720 });
await sleep(400);
await tid('map-overview').click(); await sleep(700);
check('1280x720で横はみ出しなし', await page.evaluate(() =>
  document.documentElement.scrollWidth <= innerWidth + 1));
await shot('83-constellation-1280x720.png');
await page.setViewportSize({ width: 1600, height: 900 });
await sleep(300);

// G) 星座完成演出（13/14から最後の星を点灯）
await page.goto(`${base}?debug=1&seed=42&fx=normal`);
await page.evaluate(() => {
  localStorage.clear();
});
await page.reload();
await page.waitForSelector('[data-testid="debug-depart"]');
await page.evaluate(() => {
  const profile = window.__game.getProfile();
  const ids = ['s1-left', 's1-right', 's2-left', 's2-center', 's2-right', 'midboss',
    's4-left', 's4-center', 's4-right', 's5-left', 's5-center', 's5-right', 'finalboss'];
  profile.constellation.toy.normal.stars =
    Object.fromEntries(ids.map(id => [id, true]));
  profile.constellation.toy.normal.milestones = { half: true, full: false };
  localStorage.setItem('storybook-phase02-profile', JSON.stringify(profile));
});
await page.reload();
await page.waitForSelector('[data-testid="debug-depart"]');
await tid('debug-depart').click();
await page.waitForSelector('[data-testid="constellation-world"]');
await sleep(700);
check('収集13/14で開始', (await tid('constellation-collection').innerText()).includes('13/14'));
await page.evaluate(() => document.querySelector('[data-testid="map"]')
  .scrollIntoView({ block: 'start' }));
await page.locator('[data-node-id="s1-center"]').click(); await sleep(300);
await tid('map-go').click();
await page.waitForSelector('[data-testid="event"]', { timeout: 4000 });
await page.locator('[data-testid="event-choice"]:not([disabled])').last().click();
await sleep(300);
if (await tid('event-confirm').count()) await tid('event-confirm').click();
await sleep(600);
check('100%で星座完成演出と完成情報が表示される',
  await tid('constellation-complete').count() === 1 &&
  await tid('constellation-complete-fx').count() === 1 &&
  (await tid('constellation-complete').innerText()).includes('完成'));
await shot('84-constellation-complete.png');
await tid('constellation-complete-close').click(); await sleep(250);

// H) 撤退して帰還
await tid('retreat').click(); await sleep(200);
await tid('retreat').click(); await sleep(400);
check('撤退で結果画面・航路と収集表示',
  (await screen()) === 'result' && await tid('result-constellation').count() === 1);
await tid('return-station').click(); await sleep(400);
check('境界駅へ帰還', (await screen()) === 'station');

// I) 演出省略では即時遷移
await page.goto(`${base}?debug=1&seed=42&fx=skip`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('[data-testid="debug-depart"]');
await tid('debug-depart').click();
await page.waitForSelector('[data-testid="constellation-world"]');
await sleep(500);
await page.evaluate(() => document.querySelector('[data-testid="map"]')
  .scrollIntoView({ block: 'start' }));
await page.locator('[data-node-id="s1-center"]').click(); await sleep(300);
await tid('map-go').click();
await sleep(350);
check('演出省略では列車移動なしで即時到着', (await screen()) === 'event');
check('エラーなし', errors.length === 0, errors.join(' | ').slice(0, 300));

await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
