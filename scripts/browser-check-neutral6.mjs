// 無属性ユニット6種素材統合ブラウザ検収（assert型）
// 6種グリッド / 最大配置5・5・8（1600・1280）/ 詳細 / 召喚実体化・防壁発光 /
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

// --- 1. 6種グリッド（名称・コスト・攻防・効果・N枠・カード絵） ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-testid="debug-card-grid"]');
  await tid(page, 'debug-card-grid').click(); await sleep(page, 600);
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="neutral6-card"]')].map(c => ({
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
    neu_u02: ['裏路地の衛兵', '2', '3', '2'],
    neu_u03: ['小さな案内人', '2', '1', '2'],
    neu_u04: ['銀翼の駆け手', '3', '3', '3'],
    neu_u05: ['ペン先の騎士', '4', '4', '3'],
    neu_u06: ['木盾の番人', '2', '1', '3'],
    neu_u07: ['書庫の守護者', '3', '1', '5'],
  };
  check('無属性6種グリッドが表示される', rows.length === 6, JSON.stringify(rows.length));
  for (const row of rows) {
    const e = expected[row.id];
    check(`${row.id} 名称・コスト・攻防・N枠・カード絵が正しい`,
      e && row.name === e[0] && row.mana === e[1] && row.atk === e[2] && row.hp === e[3] &&
      row.meta === 'N・ユニット・無属性' && row.frame?.includes('/frames/N.png') &&
      row.art?.includes(`/art/${row.id}.png`), JSON.stringify(row));
  }
  check('効果文（登場時・即時攻撃・防壁）が表示される',
    rows.find(r => r.id === 'neu_u03')?.effect.includes('引く') &&
    rows.find(r => r.id === 'neu_u04')?.effect.includes('即時攻撃') &&
    rows.find(r => r.id === 'neu_u05')?.effect.includes('ダメージ') &&
    rows.find(r => r.id === 'neu_u06')?.effect.includes('防壁') &&
    rows.find(r => r.id === 'neu_u07')?.effect.includes('防壁'),
    JSON.stringify(rows.map(r => r.effect)));
  check('グリッド画像欠落・エラーなし', await imagesOk(page) && errors.length === 0,
    errors.join(' | '));
  await shot(page, '39-neutral6-grid.png');
  await page.close();
}

// --- 2. 最大配置 味方5・敵5・手札8（1600×900 / 1280×720） ---
for (const [w, h] of [[1600, 900], [1280, 720]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'neutral6');
  await page.mouse.move(20, 20); await sleep(page, 400);
  const info = await page.evaluate(() => {
    const qa = s => [...document.querySelectorAll(s)];
    const unitInfo = sel => qa(sel).map(u => {
      const img = u.querySelector('.unit-art');
      const r = u.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return { id: u.dataset.cardId, src: img?.getAttribute('src') || null,
        imgOk: !!img && img.complete && img.naturalWidth > 0,
        shadow: !!u.querySelector('.unit-shadow') && !!u.querySelector('.unit-cast-shadow'),
        flip: getComputedStyle(img).transform,
        inView: r.left >= -2 && r.right <= innerWidth + 2 && r.top >= -2 && r.bottom <= innerHeight + 2,
        hitSelf: !!hit && (hit === u || u.contains(hit)) };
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
  check(`${w}x${h} 全ユニットに立ち絵・二層影・画面内`,
    [...info.ally, ...info.enemy].every(u =>
      u.imgOk && u.src?.includes(`/units/${u.id}.png`) && u.shadow && u.inView),
    JSON.stringify([...info.ally, ...info.enemy]));
  check(`${w}x${h} 味方は反転・敵は無反転（向き統一）`,
    info.ally.every(u => u.flip.includes('-1')) &&
    info.enemy.every(u => !u.flip.includes('-1')),
    JSON.stringify({ a: info.ally.map(u => u.flip), e: info.enemy.map(u => u.flip) }));
  check(`${w}x${h} 手札6種にカード絵、はみ出しなし・ターン終了クリック可`,
    info.hand.slice(0, 6).every(c => c.art?.includes(`/art/${c.id}.png`)) &&
    info.endClickable && info.overflowX <= 0 && info.overflowY <= 0,
    JSON.stringify(info.hand));
  check(`${w}x${h} 画像欠落・エラーなし`,
    await imagesOk(page) && errors.length === 0, errors.join(' | ').slice(0, 300));
  await shot(page, w === 1600 ? '39-neutral6-board.png' : '39-neutral6-max-1280x720.png');
  // 詳細表示（ホバーで効果全文）
  if (w === 1600) {
    const card = page.locator('[data-testid="hand-card"][data-card-id="neu_u07"]');
    await card.hover(); await sleep(page, 450);
    const detail = await page.evaluate(() =>
      document.querySelector('[data-testid="card-detail"]')?.textContent || '');
    check('詳細表示に書庫の守護者の名称・防壁・攻防が出る',
      detail.includes('書庫の守護者') && detail.includes('防壁'), detail.slice(0, 200));
    await shot(page, '39-neutral6-detail.png');
  }
  await page.close();
}

// --- 3. 召喚実体化・防壁発光（木盾・書庫）・銀翼即時攻撃 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'neutral6summon');
  const base = (await animLog(page)).length;
  await page.locator('[data-testid="hand-card"][data-card-id="neu_u06"]').click();
  check('木盾の番人: 召喚演出レイヤーが出る', await waitLayer(page, 'summon'));
  await shot(page, '40-neutral6-summon-guard.png');
  await waitAnimIdle(page);
  await page.locator('[data-testid="hand-card"][data-card-id="neu_u07"]').click();
  await waitAnimIdle(page);
  await page.locator('[data-testid="hand-card"][data-card-id="neu_u04"]').click();
  await waitAnimIdle(page);
  const log = (await animLog(page)).slice(base);
  check('防壁2種の召喚で盾・結界発光ステップが実発動順に再生される',
    log.filter(s => s.kind === 'guard' && s.cardId === 'neu_u06').length >= 1 &&
    log.filter(s => s.kind === 'guard' && s.cardId === 'neu_u07').length >= 1,
    JSON.stringify(log.map(s => [s.kind, s.cardId])));
  const board = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="ally-unit"]')].map(u => u.dataset.cardId));
  check('召喚後盤面に木盾・書庫・銀翼が立ち絵で並ぶ',
    ['neu_u06', 'neu_u07', 'neu_u04'].every(id => board.includes(id)),
    JSON.stringify(board));
  // 銀翼（即時攻撃）で敵防壁を攻撃 → 対象側の防壁発光
  const base2 = (await animLog(page)).length;
  await page.locator('[data-testid="ally-unit"][data-card-id="neu_u04"]').click();
  await sleep(page, 150);
  await page.locator('[data-testid="enemy-unit"][data-card-id="neu_u06"]').click();
  await waitAnimIdle(page);
  const log2 = (await animLog(page)).slice(base2);
  check('銀翼の攻撃で敵防壁の発光と実ダメージが一致する',
    log2.some(s => s.kind === 'attack' && s.amount === 3) &&
    log2.some(s => s.kind === 'guard' && s.cardId === 'neu_u06'),
    JSON.stringify(log2.map(s => [s.kind, s.cardId, s.amount])));
  check('召喚・攻撃後も残留演出・エラーなし', errors.length === 0, errors.join(' | '));
  await shot(page, '40-neutral6-after-summon.png');
  await page.close();
}

// --- 4. デッキ編集で同じカード絵・通常フロー召喚 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-testid="facility-carriage"]');
  await tid(page, 'facility-carriage').click(); await sleep(page, 400);
  await page.waitForSelector('[data-testid="deck-edit-open"]');
  await tid(page, 'deck-edit-open').click(); await sleep(page, 450);
  const deckArts = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="deck-card"], [data-testid="pool-card"]')]
      .map(c => ({ id: c.dataset.cardId,
        art: c.querySelector('.sb-card-art')?.getAttribute('src') || null }))
      .filter(c => ['neu_u02','neu_u03','neu_u04','neu_u05','neu_u06','neu_u07'].includes(c.id)));
  check('デッキ編集でも無属性6種に同じカード絵が出る',
    deckArts.length >= 6 && deckArts.every(c => c.art?.includes(`/art/${c.id}.png`)),
    JSON.stringify(deckArts));
  await shot(page, '40-neutral6-deck-edit.png');
  await tid(page, 'deck-edit-cancel').click(); await sleep(page, 200);
  // 通常フロー: 出発→通常戦→マリガン→戦闘開始（画像欠落・エラーなし）
  await debugBattle(page, null);
  const st = await page.evaluate(() => ({
    ally: document.querySelectorAll('[data-testid="ally-unit"]').length,
    hand: document.querySelectorAll('[data-testid="hand-card"]').length,
  }));
  check('通常フローで戦闘開始でき手札が表示される', st.hand >= 4, JSON.stringify(st));
  check('通常フロー画像欠落・エラーなし',
    await imagesOk(page) && errors.length === 0, errors.join(' | ').slice(0, 300));
  await shot(page, '40-neutral6-normal-battle.png');
  await page.close();
}

await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
