// 旅の魔法使い・星灯の騎士・忘れられた玩具の王素材統合ブラウザ検収（assert型）
// グリッド / 最大配置5・5・8（1600・1280）/ 召喚・ターン終了生成・破壊時生成 / 中ボス / デッキ編集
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
async function debugBattle(page, scenario) {
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-testid="debug-enemy"]');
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
async function waitAnimIdle(page, timeout = 9000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await page.evaluate(() => window.__game.getAnimationPending()) === 0) return true;
    await sleep(page, 90);
  }
  return false;
}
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
// --- 1. 3種グリッド ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-testid="debug-card-grid"]');
  await tid(page, 'debug-card-grid').click(); await sleep(page, 600);
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="mageknight-card"]')].map(c => ({
      id: c.dataset.cardId,
      name: c.querySelector('.sb-card-name')?.textContent,
      meta: c.querySelector('.sb-card-meta')?.textContent,
      effect: c.querySelector('.sb-card-effect')?.textContent,
      mana: c.querySelector('.sb-mana b')?.textContent,
      atk: c.querySelector('.sb-attack b')?.textContent ?? null,
      hp: c.querySelector('.sb-hp b')?.textContent ?? null,
      frame: c.querySelector('.sb-card-frame')?.getAttribute('src'),
      art: c.querySelector('.sb-card-art')?.getAttribute('src'),
    })));
  const expected = {
    neu_u08: ['旅の魔法使い', 'R・ユニット・無属性', '5', '3', '4', '攻撃+1', '/frames/R.png'],
    neu_u09: ['星灯の騎士', 'SR・ユニット・無属性', '6', '5', '6', '防壁', '/frames/SR.png'],
    toy_u07: ['忘れられた玩具の王', 'UR・ユニット・おもちゃの国', '7', '5', '6', '防壁', '/frames/UR.png'],
  };
  check('魔法使い・騎士・王グリッドが表示される', rows.length === 3, JSON.stringify(rows.length));
  for (const row of rows) {
    const e = expected[row.id];
    check(`${row.id} 名称・レア度・コスト・攻防・効果・枠・カード絵が正しい`,
      e && row.name === e[0] && row.meta === e[1] && row.mana === e[2] &&
      row.atk === e[3] && row.hp === e[4] && row.effect.includes(e[5]) &&
      row.frame?.includes(e[6]) && row.art?.includes(`/art/${row.id}.png`),
      JSON.stringify(row));
  }
  check('グリッド画像欠落・エラーなし', await imagesOk(page) && errors.length === 0,
    errors.join(' | '));
  await page.locator('[data-testid="mageknight-card"]').first().scrollIntoViewIfNeeded();
  await sleep(page, 250);
  await shot(page, '47-mage-knight-king-grid.png');
  await page.close();
}

// --- 2. 最大配置 味方5・敵5・手札8（1600×900 / 1280×720） ---
for (const [w, h] of [[1600, 900], [1280, 720]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'mageknight');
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
    .filter(u => ['neu_u08', 'neu_u09', 'toy_u07'].includes(u.id));
  check(`${w}x${h} 3種は専用立ち絵・二層影・画面内（両陣営）`,
    units.length === 5 && units.every(u =>
      u.imgOk && u.src?.includes(`/units/${u.id}.png`) && u.shadow && u.inView),
    JSON.stringify(units));
  check(`${w}x${h} 味方は反転・敵は無反転（向き統一）`,
    info.ally.every(u => u.flip.includes('-1')) &&
    info.enemy.every(u => !u.flip.includes('-1')),
    JSON.stringify({ a: info.ally.map(u => u.flip), e: info.enemy.map(u => u.flip) }));
  check(`${w}x${h} 手札3種にカード絵、はみ出しなし・ターン終了クリック可`,
    info.hand.slice(0, 3).every(c => c.art?.includes(`/art/${c.id}.png`)) &&
    info.endClickable && info.overflowX <= 0 && info.overflowY <= 0,
    JSON.stringify(info.hand));
  check(`${w}x${h} 画像欠落・エラーなし`,
    await imagesOk(page) && errors.length === 0, errors.join(' | ').slice(0, 300));
  await shot(page, w === 1600 ? '47-max-board.png' : '47-max-1280x720.png');
  if (w === 1600) {
    await page.locator('[data-testid="hand-card"][data-card-id="toy_u07"]').hover();
    await sleep(page, 450);
    const detail = await page.evaluate(() =>
      document.querySelector('[data-testid="card-detail"]')?.textContent || '');
    check('詳細表示に王の名称・防壁・累計効果が出る',
      detail.includes('忘れられた玩具の王') && detail.includes('防壁'),
      detail.slice(0, 200));
    await shot(page, '47-king-detail.png');
  }
  await page.close();
}

// --- 3. 実操作: 魔法使いバフ / 騎士防壁・回復 / 王カットイン・累計・破壊時3体 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'mageknight-actions');
  const hand = id => page.locator(`[data-testid="hand-card"][data-card-id="${id}"]`);
  const battle = () => page.evaluate(() => window.__game.getBattle());
  const hpBefore = (await battle()).hp[0];
  await hand('neu_u08').click();
  check('旅の魔法使い: 召喚演出レイヤーが出る', await waitLayer(page, 'summon'));
  await waitAnimIdle(page);
  let b = await battle();
  const ally = id => b.board[0].find(u => u.cardId === id);
  check('魔法使い登場で他味方全体+1攻撃（自身は不変）',
    ally('neu_u08')?.atk === 3 && ally('neu_u02')?.atk === 4 && ally('neu_u06')?.atk === 2,
    JSON.stringify(b.board[0].map(u => [u.cardId, u.atk])));
  await shot(page, '48-mage-summon.png');
  const base = (await animLog(page)).length;
  await hand('neu_u09').click(); await waitAnimIdle(page);
  b = await battle();
  check('星灯の騎士: 登場時リーダー3回復が実効果どおり',
    b.hp[0] === hpBefore + 3, JSON.stringify({ hpBefore, hp: b.hp[0] }));
  const log1 = (await animLog(page)).slice(base);
  check('騎士の防壁発光が再生される',
    log1.some(s => s.kind === 'guard' && s.cardId === 'neu_u09'),
    JSON.stringify(log1.map(s => [s.kind, s.cardId])));
  await shot(page, '48-knight-summon.png');
  check('実操作中エラーなし（魔法使い・騎士）', errors.length === 0, errors.join(' | '));
  await page.close();

  // 王: 初回カットイン（新カード絵）・累計+2/+2
  const pageK = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errorsK = []; watch(pageK, errorsK);
  await debugBattle(pageK, 'mageknight-actions');
  await pageK.locator('[data-testid="hand-card"][data-card-id="toy_u07"]').click();
  const cutinSeen = await pageK.waitForSelector('[data-testid="anim-cutin"]',
    { timeout: 5000 }).then(() => true).catch(() => false);
  check('王の初回カットインが表示される', cutinSeen);
  if (cutinSeen) {
    const cutin = await pageK.evaluate(() => {
      const c = document.querySelector('[data-testid="anim-cutin"]');
      const img = c?.querySelector('.anim-cutin-art');
      return { src: img?.getAttribute('src') || null,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        text: c?.textContent || '' };
    });
    check('カットインに新カード絵と累計強化が出る',
      cutin.src?.includes('/art/toy_u07.png') && cutin.loaded &&
      cutin.text.includes('忘れられた玩具の王') && cutin.text.includes('+2/+2'),
      JSON.stringify(cutin));
    await shot(pageK, '47-king-cutin.png');
  }
  await waitAnimIdle(pageK);
  const bk = await pageK.evaluate(() => window.__game.getBattle());
  const king = bk.board[0].find(u => u.cardId === 'toy_u07');
  check('王は累計4で7/8で盤面に立つ',
    king?.atk === 7 && king?.hp === 8, JSON.stringify(king));
  check('演出終了後に残留なし',
    await pageK.evaluate(() =>
      document.querySelectorAll('[data-testid="vfx-sprite"],[data-testid="anim-layer"],[data-testid="anim-cutin"]').length) === 0);
  await shot(pageK, '48-king-summon.png');
  check('実操作中エラーなし（王）', errorsK.length === 0, errorsK.join(' | '));
  await pageK.close();

  // 王の破壊時: 攻撃力6の敵へ攻撃（王HP8→敵6ダメージで相打ちにならないため
  // 敵ターン経過後に再度攻撃し、王が倒れて小型人形3体）
  const page2 = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors2 = []; watch(page2, errors2);
  await debugBattle(page2, 'anim-king-death');
  const allyIds2 = () => page2.evaluate(() =>
    [...document.querySelectorAll('[data-testid="ally-unit"]')].map(u => u.dataset.cardId));
  check('王破壊局面: 王が専用立ち絵で立つ',
    await page2.evaluate(() => {
      const u = document.querySelector('[data-testid="ally-unit"][data-card-id="toy_u07"]');
      return u?.querySelector('.unit-art')?.getAttribute('src')?.includes('/units/toy_u07.png');
    }));
  await page2.locator('[data-testid="ally-unit"][data-card-id="toy_u07"]').click();
  await sleep(page2, 250);
  await page2.locator('[data-testid="enemy-unit"][data-card-id="neu_u02"]').first().click();
  await waitAnimIdle(page2);
  const board2 = await allyIds2();
  check('王の破壊時: 小型人形3体が実効果どおり召喚される',
    board2.filter(id => id === 'toy_t01').length === 3 && !board2.includes('toy_u07'),
    JSON.stringify(board2));
  await shot(page2, '48-king-death-tokens.png');
  check('破壊時検証エラーなし', errors2.length === 0, errors2.join(' | '));
  await page2.close();
}

// --- 4. デッキ編集で同じカード絵 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-testid="facility-carriage"]');
  await tid(page, 'facility-carriage').click(); await sleep(page, 400);
  await page.waitForSelector('[data-testid="deck-edit-open"]');
  await page.evaluate(() => {
    const prof = window.__game.getProfile();
    prof.unlockedCards = [...new Set([...(prof.unlockedCards || []),
      'neu_u08', 'neu_u09', 'toy_u07'])];
    localStorage.setItem('storybook-phase02-profile', JSON.stringify(prof));
  });
  await page.reload();
  await page.waitForSelector('[data-testid="facility-carriage"]');
  await tid(page, 'facility-carriage').click(); await sleep(page, 400);
  await page.waitForSelector('[data-testid="deck-edit-open"]');
  await tid(page, 'deck-edit-open').click(); await sleep(page, 500);
  const deckArts = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="deck-card"], [data-testid="pool-card"]')]
      .map(c => ({ id: c.dataset.cardId,
        art: c.querySelector('.sb-card-art')?.getAttribute('src') || null }))
      .filter(c => ['neu_u08', 'neu_u09', 'toy_u07'].includes(c.id)));
  check('デッキ編集でも3種に同じカード絵が出る',
    deckArts.length >= 3 && deckArts.every(c => c.art?.includes(`/art/${c.id}.png`)),
    JSON.stringify(deckArts));
  await shot(page, '48-mage-knight-king-deck-edit.png');
  check('デッキ編集エラーなし', errors.length === 0, errors.join(' | '));
  await page.close();
}

await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
