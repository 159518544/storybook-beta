// Closed Beta 0.2.2 立ち絵14種 実ブラウザ検証（assert型）
// 盤面表示（おもちゃ10種／無属性4種両陣営）・最大配置（味方5敵5手札8、
// 重なり/はみ出し/縦スクロールなし）・向き反転・防壁人形の変身出現・
// 手札カード絵表示（4種はBeta 0.2.3で登録）・GA外部送信なし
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
const base = 'file://' + root + 'index.html';

await page.goto(base + '?debug=1&fx=skip');
await page.waitForSelector('[data-testid="debug-enemy"]');
await tid('debug-enemy').selectOption('windup-playmate');
await tid('debug-start-battle').click();
await page.waitForTimeout(500);
const drawer = tid('debug-drawer');
const openDrawer = async () => {
  if (await drawer.count() && !(await drawer.evaluate(d => d.open)))
    await tid('debug-drawer-toggle').click();
  await page.waitForTimeout(150);
};
const closeDrawer = async () => {
  if (await drawer.count() && await drawer.evaluate(d => d.open))
    await tid('debug-drawer-toggle').click();
  await page.waitForTimeout(250);
};

// 盤面ユニットの立ち絵読込・影・反転・配置を一括取得
const boardState = () => page.evaluate(() => {
  const units = [...document.querySelectorAll(
    '[data-testid="ally-unit"],[data-testid="enemy-unit"]')].map(u => {
    const img = u.querySelector('img.unit-art');
    const r = img?.getBoundingClientRect();
    return {
      side: u.dataset.testid, cardId: u.dataset.cardId,
      src: img?.getAttribute('src') || null,
      loaded: !!img && img.complete && img.naturalWidth > 0,
      transform: img ? getComputedStyle(img).transform : null,
      shadow: !!u.querySelector('.unit-shadow') &&
        !!u.querySelector('.unit-cast-shadow'),
      rect: r ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom,
        width: r.width, height: r.height } : null,
    };
  });
  const hand = [...document.querySelectorAll('[data-testid="hand-card"]')].map(c => ({
    cardId: c.dataset.cardId,
    artSrc: c.querySelector('img.sb-card-art')?.getAttribute('src') || null,
  }));
  return { units, hand,
    scrollH: document.documentElement.scrollHeight,
    innerH: window.innerHeight, innerW: window.innerWidth };
});
const overlaps = units => {
  // 同陣営・同列（奥/手前）の立ち絵同士の矩形重なりを検出する
  const bad = [];
  for (const side of ['ally-unit', 'enemy-unit']) {
    const us = units.filter(u => u.side === side && u.rect);
    for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
      const a = us[i].rect, b = us[j].rect;
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      // 奥列と手前列は千鳥配置で縦に重なる設計のため、横方向の重なりが
      // 小さい（8px以下）場合は許容し、それ以上を重なりとして報告する
      if (ox > 8 && oy > 8) bad.push(`${side}:${us[i].cardId}x${us[j].cardId} ${ox.toFixed(0)}x${oy.toFixed(0)}`);
    }
  }
  return bad;
};

// --- 局面A: おもちゃ10種・最大配置 ---
await openDrawer();
await tid('debug-scenario-beta022').click();
await page.waitForTimeout(400);
await closeDrawer();
await page.waitForTimeout(800);
let st = await boardState();
check('局面A: 味方5・敵5・手札8',
  st.units.filter(u => u.side === 'ally-unit').length === 5 &&
  st.units.filter(u => u.side === 'enemy-unit').length === 5 &&
  st.hand.length === 8,
  JSON.stringify({ u: st.units.length, h: st.hand.length }));
check('局面A: おもちゃ10種の立ち絵が全て読み込まれる',
  st.units.every(u => u.loaded && u.src === `assets/units/${u.cardId}.png`),
  JSON.stringify(st.units.filter(u => !u.loaded)));
check('局面A: 全ユニットに接地影＋投影影', st.units.every(u => u.shadow));
check('味方は左右反転・敵は無反転（向き合わせ）',
  st.units.filter(u => u.side === 'ally-unit')
    .every(u => u.transform && u.transform.startsWith('matrix(-1')) &&
  st.units.filter(u => u.side === 'enemy-unit')
    .every(u => !u.transform || u.transform === 'none' ||
      u.transform.startsWith('matrix(1')),
  JSON.stringify(st.units.map(u => [u.side, u.cardId, u.transform])));
const ovA = overlaps(st.units);
check('局面A: 最大配置で立ち絵同士の重なりなし', ovA.length === 0, ovA.join(' / '));
check('局面A: はみ出し・縦スクロールなし',
  st.units.every(u => u.rect.left >= 0 && u.rect.right <= st.innerW &&
    u.rect.top >= 0 && u.rect.bottom <= st.innerH) &&
  st.scrollH <= st.innerH + 1,
  JSON.stringify({ scrollH: st.scrollH, innerH: st.innerH }));
check('手札: Beta 0.2.3登録4種は新カード絵表示',
  ['toy_u09', 'toy_u10', 'toy_u11', 'toy_u12'].every(id => {
    const c = st.hand.find(h => h.cardId === id);
    return c && c.artSrc === `assets/cards/art/${id}.png`;
  }), JSON.stringify(st.hand));
check('手札: カード絵あり3種は新絵表示',
  ['toy_u13', 'toy_u17', 'neu_u13'].every(id => {
    const c = st.hand.find(h => h.cardId === id);
    return c && c.artSrc === `assets/cards/art/${id}.png`;
  }), JSON.stringify(st.hand));
await page.screenshot({ path: root + 'screenshots/beta022-board-toy.png' });

// --- 局面B: 無属性4種を両陣営・最大配置 ---
await openDrawer();
await tid('debug-scenario-beta022b').click();
await page.waitForTimeout(400);
await closeDrawer();
await page.waitForTimeout(800);
st = await boardState();
check('局面B: 無属性4種＋支配者・防壁人形の立ち絵が全て読み込まれる',
  st.units.length === 10 &&
  st.units.every(u => u.loaded && u.src === `assets/units/${u.cardId}.png`),
  JSON.stringify(st.units.filter(u => !u.loaded)));
const ovB = overlaps(st.units);
check('局面B: 最大配置で立ち絵同士の重なりなし', ovB.length === 0, ovB.join(' / '));
check('局面B: はみ出し・縦スクロールなし',
  st.units.every(u => u.rect.left >= 0 && u.rect.right <= st.innerW &&
    u.rect.top >= 0 && u.rect.bottom <= st.innerH) &&
  st.scrollH <= st.innerH + 1);
await page.screenshot({ path: root + 'screenshots/beta022-board-neutral.png' });

// --- 14種一覧（実盤面の立ち絵画像を並べる検証用表示） ---
const IDS = ['toy_u09', 'toy_u10', 'toy_u11', 'toy_u12', 'toy_u13', 'toy_u14',
  'toy_u17', 'toy_u15', 'toy_u16', 'toy_t04', 'neu_u10', 'neu_u11',
  'neu_u12', 'neu_u13'];
await page.evaluate(ids => {
  const overlay = document.createElement('div');
  overlay.id = 'beta022-grid';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;' +
    'background:linear-gradient(160deg,#2a2340,#18142a);' +
    'display:grid;grid-template-columns:repeat(7,1fr);gap:8px;padding:18px;';
  for (const id of ids) {
    const cell = document.createElement('div');
    cell.style.cssText = 'display:flex;flex-direction:column;align-items:center;' +
      'justify-content:flex-end;color:#f3e9d2;font-size:13px;';
    const img = document.createElement('img');
    img.src = `assets/units/${id}.png`;
    img.style.cssText = 'height:330px;max-width:100%;object-fit:contain;' +
      'filter:drop-shadow(0 6px 6px rgba(0,0,0,.45));';
    const label = document.createElement('div');
    label.textContent = id;
    cell.append(img, label);
    overlay.append(cell);
  }
  document.body.append(overlay);
}, IDS);
await page.waitForTimeout(900);
check('14種一覧: 全立ち絵が読み込まれる',
  await page.evaluate(() =>
    [...document.querySelectorAll('#beta022-grid img')]
      .every(i => i.complete && i.naturalWidth > 0)));
await page.screenshot({ path: root + 'screenshots/beta022-standees-14.png' });
await page.evaluate(() => document.querySelector('#beta022-grid')?.remove());

// --- 変身: 人形遣いの魔女→敵が防壁人形（新立ち絵）になる ---
await openDrawer();
await tid('debug-scenario-beta02').click();
await page.waitForTimeout(400);
await closeDrawer();
await page.locator('[data-testid="hand-card"][data-card-id="toy_u17"]').first().click();
await page.waitForTimeout(200);
await page.locator('[data-testid="enemy-unit"][data-card-id="toy_u07"]').first().click();
await page.waitForTimeout(900);
st = await boardState();
const t04 = st.units.find(u => u.cardId === 'toy_t04');
check('変身で防壁人形が新立ち絵で出現する',
  !!t04 && t04.side === 'enemy-unit' && t04.loaded &&
  t04.src === 'assets/units/toy_t04.png',
  JSON.stringify(st.units.map(u => u.cardId)));
const witch = st.units.find(u => u.cardId === 'toy_u17');
check('召喚した人形遣いの魔女も新立ち絵',
  !!witch && witch.loaded && witch.src === 'assets/units/toy_u17.png');
await page.screenshot({ path: root + 'screenshots/beta022-transform.png' });

check('ページエラーなし', errors.length === 0, errors.join(' | '));
check('GA外部送信なし（環境隔離）', gaRequests.length === 0, gaRequests.join(','));
await browser.close();
console.log(`beta022 browser: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
