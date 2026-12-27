// Closed Beta 0.2.1 カード絵20種 実ブラウザ検証（assert型）
// 工房一覧・中央詳細 / 戦闘手札・ホバー詳細 / GA外部送信なし
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createProfile, serializeProfile } from '../src/run/run.js';
import { CARDS } from '../src/data/cards.js';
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
const errors = [], gaRequests = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('request', r => {
  if (/googletagmanager|google-analytics/.test(r.url())) gaRequests.push(r.url());
});
await page.route(/googletagmanager|google-analytics/, route => route.abort());
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass++; console.log(`ok - ${name}`); }
  else { fail++; console.log(`FAIL - ${name} ${extra}`); }
};
const tid = id => page.locator(`[data-testid="${id}"]`);
const IDS = ['toy_u13', 'toy_s04', 'toy_s05', 'toy_s06', 'toy_s07', 'toy_u14',
  'toy_s08', 'toy_u17', 'toy_s09', 'toy_u15', 'toy_u16', 'neu_u10', 'neu_u11',
  'neu_u12', 'neu_u13', 'neu_s07', 'neu_s08', 'neu_s09', 'neu_s10', 'neu_s11'];
const base = 'file://' + root + 'index.html';

// 全カード解放プロフィールで工房へ
const dev = createProfile();
dev.unlockedCards = CARDS.filter(c => !c.token).map(c => c.cardId);
dev.unlockedLeaders = ['traveler', 'doll-girl'];
dev.unlockedLaws = ['endless-play'];
dev.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
dev.countryProgress.toy.normal.clears = 1;
dev.countryProgress.toy.normal.firstClear = true;
await page.goto(base + '?fx=skip');
await page.evaluate(json => {
  localStorage.clear();
  localStorage.setItem('storybook-phase02-profile', json);
}, serializeProfile(dev));
await page.reload();
await page.waitForTimeout(800);
if (await tid('consent-deny').count()) await tid('consent-deny').click();
if (await tid('title-station').count()) await tid('title-station').click();
await page.waitForTimeout(600);
if (await tid('title-station').count()) await tid('title-station').click();
await page.waitForSelector('[data-testid="station-hub"]');
await tid('facility-workshop').click();
await page.waitForSelector('[data-testid="workshop-stage"]');
await page.waitForTimeout(1200);

// 15種のカード絵が工房一覧で読み込まれる
const artState = await page.evaluate(ids => ids.map(id => {
  const wrap = document.querySelector(
    `[data-testid="workshop-card"][data-card-id="${id}"]`);
  const img = wrap?.querySelector('img.sb-card-art');
  return { id, src: img?.getAttribute('src') || null,
    loaded: !!img && img.complete && img.naturalWidth === 546 &&
      img.naturalHeight === 600 };
}), IDS);
check('工房一覧で20種の新カード絵が読み込まれる',
  artState.every(s => s.loaded && s.src === `assets/cards/art/${s.id}.png`),
  JSON.stringify(artState.filter(s => !s.loaded)));

// 20種一覧スクリーンショット（実カード面を複製して並べる検証用表示）
await page.evaluate(ids => {
  const overlay = document.createElement('div');
  overlay.id = 'beta021-grid';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#18142a;' +
    'display:grid;grid-template-columns:repeat(5,1fr);gap:10px;padding:16px;';
  for (const id of ids) {
    const card = document.querySelector(
      `[data-testid="workshop-card"][data-card-id="${id}"] .sb-card`);
    const clone = card.cloneNode(true);
    clone.style.width = 'auto'; clone.style.height = '202px';
    clone.style.aspectRatio = '600/1000'; clone.style.position = 'relative';
    clone.style.justifySelf = 'center';
    overlay.append(clone);
  }
  document.body.append(overlay);
}, IDS);
await page.waitForTimeout(600);
await page.screenshot({ path: root + 'screenshots/beta021-art-20.png' });
await page.evaluate(() => document.querySelector('#beta021-grid')?.remove());

// 中央詳細（星詠みの魔女）
await page.locator('[data-testid="workshop-card"][data-card-id="neu_u13"] .sb-card').click();
await page.waitForTimeout(500);
check('工房中央詳細に星詠みの魔女の新絵',
  await page.evaluate(() => {
    const img = document.querySelector(
      '[data-testid="workshop-center-card"] img.sb-card-art');
    return !!img && img.complete && img.naturalWidth === 546 &&
      img.getAttribute('src') === 'assets/cards/art/neu_u13.png';
  }));
await page.screenshot({ path: root + 'screenshots/beta021-workshop.png' });

// 戦闘手札・ホバー詳細（Beta0.2局面: 身代わり/合成工房/魔女/おもちゃ箱を含む）
await page.goto(base + '?debug=1&fx=skip');
await page.waitForSelector('[data-testid="debug-enemy"]');
await tid('debug-enemy').selectOption('windup-playmate');
await tid('debug-start-battle').click();
await page.waitForTimeout(500);
const drawer = tid('debug-drawer');
if (await drawer.count() && !(await drawer.evaluate(d => d.open)))
  await tid('debug-drawer-toggle').click();
await page.waitForTimeout(150);
await tid('debug-scenario-beta02').click();
await page.waitForTimeout(400);
if (await drawer.count() && await drawer.evaluate(d => d.open))
  await tid('debug-drawer-toggle').click();
await page.waitForTimeout(600);
const handState = await page.evaluate(() =>
  ['toy_s05', 'toy_s07', 'toy_u17', 'toy_s09'].map(id => {
    const img = document.querySelector(
      `[data-testid="hand-card"][data-card-id="${id}"] img.sb-card-art`);
    return { id, src: img?.getAttribute('src') || null,
      loaded: !!img && img.complete && img.naturalWidth === 546 };
  }));
check('戦闘手札4種の新カード絵が読み込まれる',
  handState.every(s => s.loaded && s.src === `assets/cards/art/${s.id}.png`),
  JSON.stringify(handState));
await page.locator('[data-testid="hand-card"][data-card-id="toy_u17"]').first().hover();
await page.waitForTimeout(400);
check('ホバー詳細に人形遣いの魔女の新絵',
  await page.evaluate(() => {
    const img = document.querySelector(
      '[data-testid="card-detail"] img.sb-card-art');
    return !!img && img.complete && img.naturalWidth === 546 &&
      img.getAttribute('src') === 'assets/cards/art/toy_u17.png';
  }));
await page.screenshot({ path: root + 'screenshots/beta021-battle-hand.png' });

check('ページエラーなし', errors.length === 0, errors.join(' | '));
check('GA外部送信なし（環境隔離）', gaRequests.length === 0, gaRequests.join(','));
await browser.close();
console.log(`beta021 browser: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
