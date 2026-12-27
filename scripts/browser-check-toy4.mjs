// おもちゃの国カード4種素材統合ブラウザ検収（assert型）
// 4種グリッド / 最大配置5・5・8（1600・1280）/ 召喚・防壁・破壊時生成・おもちゃ箱 / デッキ編集
// デッキ編集の同絵表示 / 通常フロー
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
// --- 1. 4種グリッド（名称・コスト・攻防/効果・N枠・カード絵） ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-testid="debug-card-grid"]');
  await tid(page, 'debug-card-grid').click(); await sleep(page, 600);
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="toy4-card"]')].map(c => ({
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
    toy_u01: ['積み木の兵士', 'N・ユニット・おもちゃの国', '1', '2', '1', ''],
    toy_u02: ['ぬいぐるみの番人', 'N・ユニット・おもちゃの国', '2', '1', '3', '防壁'],
    toy_u03: ['ぜんまい人形', 'N・ユニット・おもちゃの国', '2', '2', '1', '小型人形'],
    toy_s01: ['おもちゃ箱', 'N・スペル・おもちゃの国', '2', null, null, '小型人形2体'],
  };
  check('おもちゃ4種グリッドが表示される', rows.length === 4, JSON.stringify(rows.length));
  for (const row of rows) {
    const e = expected[row.id];
    check(`${row.id} 名称・コスト・攻防/効果・N枠・カード絵が正しい`,
      e && row.name === e[0] && row.meta === e[1] && row.mana === e[2] &&
      row.atk === e[3] && row.hp === e[4] && row.effect.includes(e[5]) &&
      row.frame?.includes('/frames/N.png') &&
      row.art?.includes(`/art/${row.id}.png`), JSON.stringify(row));
  }
  check('グリッド画像欠落・エラーなし', await imagesOk(page) && errors.length === 0,
    errors.join(' | '));
  await page.locator('[data-testid="toy4-card"]').first().scrollIntoViewIfNeeded();
  await sleep(page, 250);
  await shot(page, '43-toy4-grid.png');
  await page.close();
}

// --- 2. 最大配置 味方5・敵5・手札8（1600×900 / 1280×720） ---
for (const [w, h] of [[1600, 900], [1280, 720]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'toy4');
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
  const toyUnits = [...info.ally, ...info.enemy]
    .filter(u => ['toy_u01', 'toy_u02', 'toy_u03'].includes(u.id));
  check(`${w}x${h} おもちゃ3ユニットは専用立ち絵・二層影・画面内（両陣営）`,
    toyUnits.length === 6 && toyUnits.every(u =>
      u.imgOk && u.src?.includes(`/units/${u.id}.png`) && u.shadow && u.inView),
    JSON.stringify(toyUnits));
  check(`${w}x${h} 小型ぬいぐるみはクマ兵士割り当てを維持`,
    info.ally.find(u => u.id === 'toy_t02')?.src?.includes('plush_bear_soldier'),
    JSON.stringify(info.ally.map(u => [u.id, u.src])));
  check(`${w}x${h} 味方は反転・敵は無反転（向き統一）`,
    info.ally.every(u => u.flip.includes('-1')) &&
    info.enemy.every(u => !u.flip.includes('-1')),
    JSON.stringify({ a: info.ally.map(u => u.flip), e: info.enemy.map(u => u.flip) }));
  check(`${w}x${h} 手札4種にカード絵、はみ出しなし・ターン終了クリック可`,
    info.hand.slice(0, 4).every(c => c.art?.includes(`/art/${c.id}.png`)) &&
    info.endClickable && info.overflowX <= 0 && info.overflowY <= 0,
    JSON.stringify(info.hand));
  check(`${w}x${h} 画像欠落・エラーなし`,
    await imagesOk(page) && errors.length === 0, errors.join(' | ').slice(0, 300));
  await shot(page, w === 1600 ? '43-toy4-board.png' : '43-toy4-max-1280x720.png');
  if (w === 1600) {
    await page.locator('[data-testid="hand-card"][data-card-id="toy_u03"]').hover();
    await sleep(page, 450);
    const detail = await page.evaluate(() =>
      document.querySelector('[data-testid="card-detail"]')?.textContent || '');
    check('詳細表示にぜんまい人形の名称・破壊時効果が出る',
      detail.includes('ぜんまい人形') && detail.includes('小型人形'),
      detail.slice(0, 200));
    await shot(page, '43-toy4-detail.png');
  }
  await page.close();
}

// --- 3. 実操作: 3ユニット召喚・防壁・おもちゃ箱・ぜんまい破壊時生成 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'toy4actions');
  const hand = id => page.locator(`[data-testid="hand-card"][data-card-id="${id}"]`);
  const allyIds = () => page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="ally-unit"]')].map(u => u.dataset.cardId));
  const base = (await animLog(page)).length;
  await hand('toy_u01').click();
  check('積み木の兵士: 召喚演出レイヤーが出る', await waitLayer(page, 'summon'));
  await sleep(page, 60); await shot(page, '44-toy4-summon.png');
  await waitAnimIdle(page);
  await hand('toy_u02').click(); await waitAnimIdle(page);
  await hand('toy_u03').click(); await waitAnimIdle(page);
  let board = await allyIds();
  check('3ユニットが盤面に立ち絵で並ぶ',
    ['toy_u01', 'toy_u02', 'toy_u03'].every(id => board.includes(id)),
    JSON.stringify(board));
  // おもちゃ箱: 空き1枠のみ（味方4体）→ 小型人形1体＋不発1回
  await hand('toy_s01').click();
  check('おもちゃ箱: トークン召喚演出レイヤーが出る', await waitLayer(page, 'token-summon'));
  const boxVfx = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="vfx-sprite"]')].map(i => i.dataset.vfxId));
  check('おもちゃ箱: gold_sparklesが表示される',
    boxVfx.includes('gold_sparkles'), JSON.stringify(boxVfx));
  await sleep(page, 60); await shot(page, '44-toy4-toybox.png');
  await waitAnimIdle(page);
  board = await allyIds();
  check('おもちゃ箱: 空き枠へ小型人形が実効果どおり登場（満杯分は不発）',
    board.length === 5 && board.filter(id => id === 'toy_t01').length === 1,
    JSON.stringify(board));
  const log = (await animLog(page)).slice(base);
  check('防壁発光と箱演出モチーフが実発動順に再生される',
    log.some(s => s.kind === 'guard' && s.cardId === 'toy_u02') &&
    log.some(s => s.kind === 'token-summon' && s.motif === 'toy-box' &&
      s.duration >= 300 && s.duration <= 500) &&
    log.some(s => s.kind === 'fizzle'),
    JSON.stringify(log.map(s => [s.kind, s.cardId, s.motif, s.duration])));
  check('演出終了後に残留なし',
    await page.evaluate(() =>
      document.querySelectorAll('[data-testid="vfx-sprite"],[data-testid="anim-layer"]').length) === 0);
  await shot(page, '44-toy4-after-actions.png');
  await page.close();

  // ぜんまい人形の破壊時: 相打ちで小型人形が残る（carddeath局面）
  const page2 = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors2 = []; watch(page2, errors2);
  await debugBattle(page2, 'carddeath');
  await page2.locator('[data-testid="ally-unit"][data-card-id="toy_u03"]').click();
  await sleep(page2, 200);
  await page2.locator('[data-testid="enemy-unit"][data-card-id="neu_u02"]').click();
  await waitAnimIdle(page2);
  const board2 = await page2.evaluate(() =>
    [...document.querySelectorAll('[data-testid="ally-unit"]')].map(u => u.dataset.cardId));
  check('ぜんまい人形の破壊時: 小型人形が実効果どおり召喚される',
    board2.includes('toy_t01') && !board2.includes('toy_u03'),
    JSON.stringify(board2));
  await shot(page2, '44-toy4-death-token.png');
  check('実操作中エラーなし', errors.length === 0 && errors2.length === 0,
    [...errors, ...errors2].join(' | '));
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
  // おもちゃ4種を解放済みプロフィールにしてデッキ編集プールへ出す（検証用）
  await page.evaluate(() => {
    const prof = window.__game.getProfile();
    prof.unlockedCards = [...new Set([...(prof.unlockedCards || []),
      'toy_u01', 'toy_u02', 'toy_u03', 'toy_s01'])];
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
      .filter(c => ['toy_u01', 'toy_u02', 'toy_u03', 'toy_s01'].includes(c.id)));
  check('デッキ編集でもおもちゃ4種に同じカード絵が出る',
    deckArts.length >= 4 && deckArts.every(c => c.art?.includes(`/art/${c.id}.png`)),
    JSON.stringify(deckArts));
  await shot(page, '44-toy4-deck-edit.png');
  check('デッキ編集エラーなし', errors.length === 0, errors.join(' | '));
  await page.close();
}

await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
