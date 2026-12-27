// 玩具職人・守護者素材統合ブラウザ検収（assert型）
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
// --- 1. 2種グリッド（名称・レア度・コスト・攻防・効果・枠・カード絵） ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-testid="debug-card-grid"]');
  await tid(page, 'debug-card-grid').click(); await sleep(page, 600);
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="craftsman-card"]')].map(c => ({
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
    toy_u05: ['玩具職人', 'R・ユニット・おもちゃの国', '3', '2', '3', '小型1体', '/frames/R.png'],
    toy_u08: ['ぬいぐるみの守護者', 'SR・ユニット・おもちゃの国', '5', '2', '6', '防壁', '/frames/SR.png'],
  };
  check('職人・守護者グリッドが表示される', rows.length === 2, JSON.stringify(rows.length));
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
  await page.locator('[data-testid="craftsman-card"]').first().scrollIntoViewIfNeeded();
  await sleep(page, 250);
  await shot(page, '45-craftsman-guardian-grid.png');
  await page.close();
}

// --- 2. 最大配置 味方5・敵5・手札8（1600×900 / 1280×720） ---
for (const [w, h] of [[1600, 900], [1280, 720]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'craftsman');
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
    .filter(u => ['toy_u05', 'toy_u08'].includes(u.id));
  check(`${w}x${h} 職人・守護者は専用立ち絵・二層影・画面内（両陣営）`,
    units.length === 4 && units.every(u =>
      u.imgOk && u.src?.includes(`/units/${u.id}.png`) && u.shadow && u.inView),
    JSON.stringify(units));
  check(`${w}x${h} 小型ぬいぐるみはクマ兵士割り当てを維持`,
    info.ally.find(u => u.id === 'toy_t02')?.src?.includes('plush_bear_soldier'),
    JSON.stringify(info.ally.map(u => [u.id, u.src])));
  check(`${w}x${h} 味方は反転・敵は無反転（向き統一）`,
    info.ally.every(u => u.flip.includes('-1')) &&
    info.enemy.every(u => !u.flip.includes('-1')),
    JSON.stringify({ a: info.ally.map(u => u.flip), e: info.enemy.map(u => u.flip) }));
  check(`${w}x${h} 手札2種にカード絵、はみ出しなし・ターン終了クリック可`,
    info.hand.slice(0, 2).every(c => c.art?.includes(`/art/${c.id}.png`)) &&
    info.endClickable && info.overflowX <= 0 && info.overflowY <= 0,
    JSON.stringify(info.hand));
  check(`${w}x${h} 画像欠落・エラーなし`,
    await imagesOk(page) && errors.length === 0, errors.join(' | ').slice(0, 300));
  await shot(page, w === 1600 ? '45-craftsman-board.png' : '45-craftsman-max-1280x720.png');
  if (w === 1600) {
    await page.locator('[data-testid="hand-card"][data-card-id="toy_u08"]').hover();
    await sleep(page, 450);
    const detail = await page.evaluate(() =>
      document.querySelector('[data-testid="card-detail"]')?.textContent || '');
    check('詳細表示に守護者の名称・防壁・破壊時効果が出る',
      detail.includes('ぬいぐるみの守護者') && detail.includes('防壁') &&
      detail.includes('小型ぬいぐるみ2体'), detail.slice(0, 200));
    await shot(page, '45-guardian-detail.png');
  }
  await page.close();
}

// --- 3. 実操作: 職人召喚→ターン終了生成、守護者召喚・防壁・破壊時2体 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'craftsman-actions');
  const hand = id => page.locator(`[data-testid="hand-card"][data-card-id="${id}"]`);
  const allyIds = () => page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="ally-unit"]')].map(u => u.dataset.cardId));
  const base = (await animLog(page)).length;
  await hand('toy_u05').click();
  check('玩具職人: 召喚演出レイヤーが出る', await waitLayer(page, 'summon'));
  await sleep(page, 60); await shot(page, '46-craftsman-summon.png');
  await waitAnimIdle(page);
  check('玩具職人が盤面に立ち絵で並ぶ', (await allyIds()).includes('toy_u05'),
    JSON.stringify(await allyIds()));
  // ターン終了: 味方3体（職人含む）で小型人形生成 → 敵ターン → 自ターン復帰
  await tid(page, 'end-turn').click();
  await sleep(page, 3200);
  await waitAnimIdle(page, 12000);
  let board = await allyIds();
  check('ターン終了時: 小型人形が実効果どおり生成される',
    board.includes('toy_t01'), JSON.stringify(board));
  await shot(page, '46-craftsman-turn-end.png');
  check('実操作中エラーなし（職人）', errors.length === 0, errors.join(' | '));
  await page.close();
  // 守護者召喚・防壁（マナ16の初期局面で別途検証）
  const pageG = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errorsG = []; watch(pageG, errorsG);
  await debugBattle(pageG, 'craftsman-actions');
  const handG = id => pageG.locator(`[data-testid="hand-card"][data-card-id="${id}"]`);
  const allyIdsG = () => pageG.evaluate(() =>
    [...document.querySelectorAll('[data-testid="ally-unit"]')].map(u => u.dataset.cardId));
  const baseG = (await animLog(pageG)).length;
  await handG('toy_u08').click(); await waitAnimIdle(pageG);
  board = await allyIdsG();
  check('守護者が盤面に立ち絵で並ぶ', board.includes('toy_u08'),
    JSON.stringify(board));
  const log = (await animLog(pageG)).slice(baseG);
  check('守護者の防壁発光が再生される',
    log.some(s => s.kind === 'guard' && s.cardId === 'toy_u08'),
    JSON.stringify(log.map(s => [s.kind, s.cardId])));
  await shot(pageG, '46-guardian-summon.png');
  check('演出終了後に残留なし',
    await pageG.evaluate(() =>
      document.querySelectorAll('[data-testid="vfx-sprite"],[data-testid="anim-layer"]').length) === 0);
  check('実操作中エラーなし', errorsG.length === 0, errorsG.join(' | '));
  await pageG.close();

  // 守護者の破壊時: 攻撃力6の敵へ相打ち（守護者HP6）→ 小型ぬいぐるみ2体
  const page2 = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors2 = []; watch(page2, errors2);
  await debugBattle(page2, 'craftsman-actions');
  await page2.locator('[data-testid="hand-card"][data-card-id="toy_u08"]').click();
  await waitAnimIdle(page2);
  // 召喚酔いのため攻撃できない場合は、敵ターン経過後に攻撃する
  await tid(page2, 'end-turn').click();
  await sleep(page2, 3200);
  await waitAnimIdle(page2, 12000);
  const before = await page2.evaluate(() =>
    [...document.querySelectorAll('[data-testid="ally-unit"]')].map(u => u.dataset.cardId));
  if (before.includes('toy_u08')) {
    await page2.locator('[data-testid="ally-unit"][data-card-id="toy_u08"]').click();
    await sleep(page2, 250);
    await page2.locator('[data-testid="enemy-unit"][data-card-id="neu_u02"]').first().click();
    await waitAnimIdle(page2);
  }
  const board2 = await page2.evaluate(() =>
    [...document.querySelectorAll('[data-testid="ally-unit"]')].map(u => u.dataset.cardId));
  check('守護者の破壊時: 小型ぬいぐるみ2体が実効果どおり召喚される',
    board2.filter(id => id === 'toy_t02').length === 2 && !board2.includes('toy_u08'),
    JSON.stringify({ before, board2 }));
  await shot(page2, '46-guardian-death-tokens.png');
  check('破壊時検証エラーなし', errors2.length === 0, errors2.join(' | '));
  await page2.close();
}

// --- 4. 中ボス戦: 登場パネル・予告・リーダー立ち絵が新守護者 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-testid="debug-enemy"]');
  await tid(page, 'debug-enemy').selectOption('plush-guardian');
  await tid(page, 'debug-start-battle').click(); await sleep(page, 500);
  const intro = await page.evaluate(() => {
    const panel = document.querySelector('[data-testid="boss-intro"]');
    const img = panel?.querySelector('.boss-intro-portrait');
    return { expanded: panel?.dataset.expanded,
      src: img?.getAttribute('src') || null,
      loaded: !!img && img.complete && img.naturalWidth > 0,
      text: panel?.textContent || '' };
  });
  check('中ボス登場パネルに新守護者画像が出る（マリガン中は展開）',
    intro.expanded === 'true' && intro.src?.includes('/units/toy_u08.png') &&
    intro.loaded && intro.text.includes('ぬいぐるみの守護者'),
    JSON.stringify(intro));
  await shot(page, '45-guardian-boss.png');
  await tid(page, 'mulligan-confirm').click(); await sleep(page, 600);
  await waitAnimIdle(page);
  const boss = await page.evaluate(() => {
    const leader = document.querySelector('.leader-standee.side-1');
    const img = leader?.querySelector('.leader-full');
    return {
      src: img?.getAttribute('src') || null,
      loaded: !!img && img.complete && img.naturalWidth > 0,
      announce: document.querySelector('[data-testid="announcements"]')?.textContent || '',
      introExpanded: document.querySelector('[data-testid="boss-intro"]')?.dataset.expanded,
      smallPlush: [...document.querySelectorAll('[data-testid="enemy-unit"]')]
        .filter(u => u.dataset.cardId === 'toy_t02')
        .map(u => u.querySelector('.unit-art')?.getAttribute('src') || null),
    };
  });
  check('中ボスリーダー立ち絵が新守護者で予告が表示される',
    boss.src?.includes('/units/toy_u08.png') && boss.loaded &&
    boss.announce.length > 0 && boss.introExpanded === 'false',
    JSON.stringify(boss));
  check('中ボスの小型ぬいぐるみはクマ兵士のまま',
    boss.smallPlush.length >= 1 &&
    boss.smallPlush.every(s => s?.includes('plush_bear_soldier')),
    JSON.stringify(boss.smallPlush));
  await shot(page, '45-guardian-boss-battle.png');
  check('中ボス戦エラーなし', errors.length === 0, errors.join(' | '));
  await page.close();
}

// --- 5. デッキ編集で同じカード絵 ---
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
      'toy_u05', 'toy_u08'])];
    prof.flags = { ...(prof.flags || {}), midbossFirst: true };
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
      .filter(c => ['toy_u05', 'toy_u08'].includes(c.id)));
  check('デッキ編集でも職人・守護者に同じカード絵が出る',
    deckArts.length >= 2 && deckArts.every(c => c.art?.includes(`/art/${c.id}.png`)),
    JSON.stringify(deckArts));
  await shot(page, '46-craftsman-deck-edit.png');
  check('デッキ編集エラーなし', errors.length === 0, errors.join(' | '));
  await page.close();
}

await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
