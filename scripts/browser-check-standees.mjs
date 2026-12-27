// 立ち絵シート統合ブラウザ検収（assert型）
// 最大配置5・5・8（1600・1280）/ 召喚・固有演出・小型人形生成 / 敵リーダー4種 / マップ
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
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const sleep = (page, ms) => page.waitForTimeout(ms);
const tid = (page, id) => page.locator(`[data-testid="${id}"]`);
const shot = (page, name) => page.screenshot({ path: root + 'screenshots/' + name });
function watch(page, bag) {
  page.on('pageerror', e => bag.push('pageerror: ' + e));
  page.on('console', m => { if (m.type() === 'error') bag.push('console: ' + m.text()); });
  page.on('requestfailed', r => bag.push('requestfailed: ' + r.url()));
  page.on('response', r => { if (r.status() >= 400) bag.push(`http ${r.status()}: ${r.url()}`); });
}
async function openDrawer(page) {
  const drawer = tid(page, 'debug-drawer');
  if (await drawer.count() && !(await drawer.evaluate(d => d.open)))
    await tid(page, 'debug-drawer-toggle').click();
  await sleep(page, 90);
}
async function closeDrawer(page) {
  const drawer = tid(page, 'debug-drawer');
  if (await drawer.count() && await drawer.evaluate(d => d.open))
    await tid(page, 'debug-drawer-toggle').click();
  await sleep(page, 90);
}
async function waitAnimIdle(page, timeout = 9000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await page.evaluate(() => window.__game.getAnimationPending()) === 0) return true;
    await sleep(page, 90);
  }
  return false;
}
async function debugBattle(page, scenario, enemyId = null) {
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-testid="debug-enemy"]');
  if (enemyId) await tid(page, 'debug-enemy').selectOption(enemyId);
  await tid(page, 'debug-start-battle').click();
  await sleep(page, 260);
  await tid(page, 'mulligan-confirm').click();
  await sleep(page, 160);
  if (scenario) {
    await openDrawer(page);
    await tid(page, `debug-scenario-${scenario}`).click();
    await sleep(page, 200);
    await closeDrawer(page);
  }
  await waitAnimIdle(page);
}
const animLog = page => page.evaluate(() => window.__game.getAnimationLog());
async function waitLayer(page, kind, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await page.locator(`[data-testid="anim-layer"][data-anim-kind="${kind}"]`).count())
      return true;
    await sleep(page, 35);
  }
  return false;
}
const imagesOk = page => page.evaluate(() =>
  [...document.images].every(i => i.complete && i.naturalWidth > 0));

// --- 1. 最大配置 味方5・敵5・手札8（1600×900 / 1280×720） ---
for (const [w, h] of [[1600, 900], [1280, 720]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'standees');
  await page.mouse.move(20, 20); await sleep(page, 400);
  const info = await page.evaluate(() => {
    const qa = s => [...document.querySelectorAll(s)];
    const unitInfo = sel => qa(sel).map(u => {
      const img = u.querySelector('.unit-art');
      const r = u.getBoundingClientRect();
      return { id: u.dataset.cardId, src: img?.getAttribute('src') || null,
        imgOk: !!img && img.complete && img.naturalWidth > 0,
        shadow: !!u.querySelector('.unit-shadow') && !!u.querySelector('.unit-cast-shadow'),
        flip: img ? getComputedStyle(img).transform : '',
        inView: r.left >= -2 && r.right <= innerWidth + 2 && r.top >= -2 && r.bottom <= innerHeight + 2 };
    });
    const end = document.querySelector('[data-testid="end-turn"]');
    const er = end?.getBoundingClientRect();
    const hit = er ? document.elementFromPoint(er.left + er.width / 2, er.top + er.height / 2) : null;
    return {
      ally: unitInfo('[data-testid="ally-unit"]'),
      enemy: unitInfo('[data-testid="enemy-unit"]'),
      hand: qa('[data-testid="hand-card"]').map(c => ({
        id: c.dataset.cardId,
        art: c.querySelector('.sb-card-art')?.getAttribute('src') || null })),
      endClickable: !!end && (hit === end || end.contains(hit)),
      overflowX: document.documentElement.scrollWidth - innerWidth,
      overflowY: document.documentElement.scrollHeight - innerHeight,
    };
  });
  check(`${w}x${h} 最大配置: 味方5・敵5・手札8`,
    info.ally.length === 5 && info.enemy.length === 5 && info.hand.length === 8,
    JSON.stringify({ a: info.ally.length, e: info.enemy.length, h: info.hand.length }));
  const units = [...info.ally, ...info.enemy]
    .filter(u => ['neu_u01', 'toy_u04', 'toy_u06', 'toy_t01'].includes(u.id));
  check(`${w}x${h} 4種は専用立ち絵・二層影・画面内（両陣営）`,
    units.length === 8 && units.every(u =>
      u.imgOk && u.src?.includes(`/units/${u.id}.png`) && u.shadow && u.inView),
    JSON.stringify(units));
  check(`${w}x${h} 味方は反転・敵は無反転（向き統一）`,
    info.ally.every(u => u.flip.includes('-1')) &&
    info.enemy.every(u => !u.flip.includes('-1')),
    JSON.stringify({ a: info.ally.map(u => u.flip), e: info.enemy.map(u => u.flip) }));
  check(`${w}x${h} 手札のカード絵は従来どおり、はみ出しなし・ターン終了クリック可`,
    info.hand.slice(0, 3).every(c => c.art?.includes(`/art/${c.id}.png`)) &&
    info.endClickable && info.overflowX <= 0 && info.overflowY <= 0,
    JSON.stringify(info.hand));
  check(`${w}x${h} 画像欠落・エラーなし`,
    await imagesOk(page) && errors.length === 0, errors.join(' | ').slice(0, 300));
  await shot(page, w === 1600 ? '49-standees-board.png' : '49-standees-max-1280x720.png');
  await page.close();
}

// --- 2. 実操作: 紙兵・鼓笛隊・騎士召喚と固有演出 / おもちゃ箱で小型人形生成 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'standees-actions');
  const hand = id => page.locator(`[data-testid="hand-card"][data-card-id="${id}"]`);
  const battle = () => page.evaluate(() => window.__game.getBattle());
  await hand('neu_u01').click();
  check('紙片の兵士: 召喚演出レイヤーが出る', await waitLayer(page, 'summon'));
  await waitAnimIdle(page);
  let b = await battle();
  check('紙片の兵士が専用立ち絵で盤面に立つ',
    b.board[0].some(u => u.cardId === 'neu_u01') &&
    await page.evaluate(() => document
      .querySelector('[data-testid="ally-unit"][data-card-id="neu_u01"] .unit-art')
      ?.getAttribute('src')?.includes('/units/neu_u01.png')));
  await shot(page, '50-paper-summon.png');
  const base = (await animLog(page)).length;
  await hand('toy_u04').click(); await waitAnimIdle(page);
  b = await battle();
  const ally = id => b.board[0].find(u => u.cardId === id);
  check('鼓笛隊の登場で他味方全体+1攻撃（自身は不変）',
    ally('toy_u04')?.atk === 2 && ally('neu_u02')?.atk === 4 && ally('neu_u01')?.atk === 3,
    JSON.stringify(b.board[0].map(u => [u.cardId, u.atk])));
  const log1 = (await animLog(page)).slice(base);
  check('鼓笛隊の音符演出が実対象に再生される',
    log1.some(s => s.cardId === 'toy_u04'),
    JSON.stringify(log1.map(s => [s.kind, s.cardId])));
  await shot(page, '50-drum-summon.png');
  const base2 = (await animLog(page)).length;
  await hand('toy_u06').click(); await waitAnimIdle(page);
  b = await battle();
  const log2 = (await animLog(page)).slice(base2);
  check('からくり騎士: 防壁発光が再生され盤面に立つ',
    log2.some(s => s.kind === 'guard' && s.cardId === 'toy_u06') &&
    b.board[0].some(u => u.cardId === 'toy_u06'),
    JSON.stringify(log2.map(s => [s.kind, s.cardId])));
  await shot(page, '50-knight-summon.png');
  // おもちゃ箱: 空き1枠で小型人形1体生成＋1体不発（成功演出は実生成分のみ）
  await hand('toy_s01').click(); await waitAnimIdle(page);
  b = await battle();
  check('おもちゃ箱で小型人形が生成され専用立ち絵で立つ',
    b.board[0].filter(u => u.cardId === 'toy_t01').length === 1 &&
    await page.evaluate(() => document
      .querySelector('[data-testid="ally-unit"][data-card-id="toy_t01"] .unit-art')
      ?.getAttribute('src')?.includes('/units/toy_t01.png')),
    JSON.stringify(b.board[0].map(u => u.cardId)));
  await shot(page, '50-toybox-token.png');
  check('演出終了後に残留なし',
    await page.evaluate(() =>
      document.querySelectorAll('[data-testid="vfx-sprite"],[data-testid="anim-layer"]').length) === 0);
  check('実操作中エラーなし', errors.length === 0, errors.join(' | '));
  await page.close();
}

// --- 3. 敵リーダー4種の戦闘画面 ---
const ENEMIES = [
  ['plush-gatekeeper', 'ぬいぐるみの門番', 'plush_gatekeeper_v1.png', '12'],
  ['windup-playmate', 'ぜんまいの遊び相手', 'windup_playmate_v1.png', '14'],
  ['toy-train-conductor', '玩具列車の車掌', 'toy_train_conductor_v1.png', '20'],
  ['clockwork-knight-captain', 'からくり騎士団長', 'clockwork_knight_captain_v1.png', '22'],
];
for (const [id, name, file, hp] of ENEMIES) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await debugBattle(page, null, id);
  await page.mouse.move(20, 20); await sleep(page, 350);
  const info = await page.evaluate(() => {
    const fig = document.querySelector('[data-testid="enemy-leader"]');
    const img = fig?.querySelector('.leader-full');
    const r = fig?.getBoundingClientRect();
    return {
      src: img?.getAttribute('src') || null,
      imgOk: !!img && img.complete && img.naturalWidth > 0,
      alt: img?.getAttribute('alt') || '',
      shadow: !!fig?.querySelector('.leader-shadow') &&
        !!fig?.querySelector('.leader-cast-shadow'),
      gauge: document.querySelector('[data-testid="enemy-hp-gauge"]')?.textContent || '',
      chip: document.body.textContent.includes('おもちゃの国'),
      inView: !!r && r.left >= -2 && r.right <= innerWidth + 2 &&
        r.top >= -2 && r.bottom <= innerHeight + 2,
      overflowX: document.documentElement.scrollWidth - innerWidth,
    };
  });
  check(`${name}: リーダー立ち絵・二層影・HPゲージ・画面内`,
    info.src?.includes(file) && info.imgOk && info.alt === name && info.shadow &&
    info.gauge.includes(hp) && info.inView && info.overflowX <= 0,
    JSON.stringify(info));
  check(`${name}: 画像欠落・エラーなし`,
    await imagesOk(page) && errors.length === 0, errors.join(' | ').slice(0, 300));
  await shot(page, `49-enemy-${id}.png`);
  await page.close();
}

// --- 4. マップの敵マスに立ち絵 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-testid="debug-depart"]');
  await tid(page, 'debug-depart').click();
  await page.waitForSelector('[data-testid="constellation-world"]', { timeout: 8000 });
  await sleep(page, 700);
  const info = await page.evaluate(() => {
    // Phase 03.2: 星座マップでは施設＋星装飾を表示し、敵立ち絵は情報パネル側
    const portraits = [...document.querySelectorAll(
      '[data-testid="map-facility"], [data-testid="map-star"]')];
    return {
      count: portraits.length,
      srcs: portraits.map(i => i.getAttribute('src')),
      allLoaded: portraits.every(i => i.complete && i.naturalWidth > 0),
      overflowX: document.documentElement.scrollWidth - innerWidth,
    };
  });
  check('星座マップの施設・星装飾が表示され画像欠落なし',
    info.count >= 28 && info.allLoaded && info.overflowX <= 0 &&
    info.srcs.every(s => /constellation\//.test(s)),
    JSON.stringify(info));
  await shot(page, '49-enemy-map.png');
  check('マップ表示エラーなし', errors.length === 0, errors.join(' | ').slice(0, 300));
  await page.close();
}

await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
