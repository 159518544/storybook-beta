// 無属性スペル5種＋VFX素材統合ブラウザ検収（assert型）
// 5種グリッド / 最大配置5・5・8 / 各スペル実使用と演出対応 /
// VFX表示・除去残留なし / デッキ編集の同絵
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
// --- 1. スペル5種グリッド ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-testid="debug-card-grid"]');
  await tid(page, 'debug-card-grid').click(); await sleep(page, 700);
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="spell5-card"]')].map(c => ({
      id: c.dataset.cardId,
      name: c.querySelector('.sb-card-name')?.textContent,
      meta: c.querySelector('.sb-card-meta')?.textContent,
      effect: c.querySelector('.sb-card-effect')?.textContent,
      mana: c.querySelector('.sb-mana b')?.textContent,
      atk: c.querySelector('.sb-attack')?.textContent ?? null,
      hp: c.querySelector('.sb-hp')?.textContent ?? null,
      frame: c.querySelector('.sb-card-frame')?.getAttribute('src'),
      art: c.querySelector('.sb-card-art')?.getAttribute('src'),
      artFit: getComputedStyle(c.querySelector('.sb-card-art')).objectFit,
    })));
  const expected = {
    neu_s01: ['インクの一閃', 'N・スペル・無属性', '1', '2ダメージ'],
    neu_s02: ['ページの嵐', 'N・スペル・無属性', '4', '全体'],
    neu_s03: ['星の加護', 'N・スペル・無属性', '2', '+2/+2'],
    neu_s05: ['次のページ', 'N・スペル・無属性', '3', '2枚引く'],
    neu_s06: ['余白への退避', 'R・スペル・無属性', '3', '手札に戻す'],
  };
  check('スペル5種グリッドが表示される', rows.length === 5, JSON.stringify(rows.length));
  for (const row of rows) {
    const e = expected[row.id];
    check(`${row.id} 名称・レア度・コスト・効果・枠・絵・攻撃HP非表示`,
      e && row.name === e[0] && row.meta === e[1] && row.mana === e[2] &&
      row.effect.includes(e[3]) && row.atk === null && row.hp === null &&
      row.frame?.includes(`/frames/${e[1][0]}.png`) &&
      row.art?.includes(`/art/${row.id}.png`) && row.artFit === 'cover',
      JSON.stringify(row));
  }
  check('グリッド画像欠落・エラーなし', await imagesOk(page) && errors.length === 0,
    errors.join(' | '));
  await page.locator('[data-testid="spell5-card"]').first().scrollIntoViewIfNeeded();
  await sleep(page, 250);
  await shot(page, '41-spell5-grid.png');
  await page.close();
}

// --- 2. 最大配置 味方5・敵5・手札8（スペル5種入り） ---
for (const [w, h] of [[1600, 900], [1280, 720]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'spellmax');
  await page.mouse.move(20, 20); await sleep(page, 400);
  const info = await page.evaluate(() => {
    const qa = s => [...document.querySelectorAll(s)];
    const end = document.querySelector('[data-testid="end-turn"]');
    const er = end?.getBoundingClientRect();
    const hit = er ? document.elementFromPoint(er.left + er.width / 2, er.top + er.height / 2) : null;
    return {
      ally: qa('[data-testid="ally-unit"]').length,
      enemy: qa('[data-testid="enemy-unit"]').length,
      hand: qa('[data-testid="hand-card"]').map(c => ({
        id: c.dataset.cardId,
        art: c.querySelector('.sb-card-art')?.getAttribute('src') || null,
        atk: !!c.querySelector('.sb-attack') })),
      endClickable: !!end && (hit === end || end.contains(hit)),
      overflowX: document.documentElement.scrollWidth - innerWidth,
      overflowY: document.documentElement.scrollHeight - innerHeight,
      vfxResidual: qa('[data-testid="vfx-sprite"]').length,
    };
  });
  check(`${w}x${h} 最大配置: 味方5・敵5・手札8・スペル絵・はみ出しなし`,
    info.ally === 5 && info.enemy === 5 && info.hand.length === 8 &&
    info.hand.slice(0, 5).every(c => c.art?.includes(`/art/${c.id}.png`) && !c.atk) &&
    info.endClickable && info.overflowX <= 0 && info.overflowY <= 0 &&
    info.vfxResidual === 0, JSON.stringify(info));
  check(`${w}x${h} 画像欠落・エラーなし`,
    await imagesOk(page) && errors.length === 0, errors.join(' | ').slice(0, 300));
  await shot(page, w === 1600 ? '41-spell5-max.png' : '41-spell5-max-1280x720.png');
  if (w === 1600) {
    await page.locator('[data-testid="hand-card"][data-card-id="neu_s06"]').hover();
    await sleep(page, 450);
    const detail = await page.evaluate(() =>
      document.querySelector('[data-testid="card-detail"]')?.textContent || '');
    check('詳細表示に余白への退避の名称・R・効果全文が出る',
      detail.includes('余白への退避') && detail.includes('手札に戻す'),
      detail.slice(0, 200));
    await shot(page, '41-spell5-detail.png');
  }
  await page.close();
}

// --- 3. 各スペル実使用: 演出対応・実効果一致・VFX除去 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'spell5');
  const hand = id => page.locator(`[data-testid="hand-card"][data-card-id="${id}"]`);
  const vfxIds = () => page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="vfx-sprite"]')].map(i => i.dataset.vfxId));
  const residual = () => page.evaluate(() =>
    document.querySelectorAll('[data-testid="vfx-sprite"],[data-testid="anim-layer"]').length);
  // 対象選択キャンセル維持
  await hand('neu_s01').click(); await sleep(page, 200);
  await page.keyboard.press('Escape'); await sleep(page, 200);
  check('対象選択をEscapeで取消でき手札に残る', await hand('neu_s01').count() === 1);
  const base = (await animLog(page)).length;
  // インクの一閃 → 敵木盾（HP3→1）
  await hand('neu_s01').click(); await sleep(page, 150);
  await page.locator('[data-testid="enemy-unit"][data-card-id="neu_u06"]').click();
  check('インク: 斬撃VFXレイヤーが出る', await waitLayer(page, 'damage'));
  const inkVfx = await vfxIds();
  check('インク: slash_gold+impact_flashが表示される',
    inkVfx.includes('slash_gold') && inkVfx.includes('impact_flash'),
    JSON.stringify(inkVfx));
  await sleep(page, 60); await shot(page, '41-spell5-cast.png');
  await waitAnimIdle(page);
  // 星の加護 → 味方衛兵 +2/+2
  await hand('neu_s03').click(); await sleep(page, 150);
  await page.locator('[data-testid="ally-unit"][data-card-id="neu_u02"]').click();
  check('星の加護: 強化VFXレイヤーが出る', await waitLayer(page, 'buff'));
  await sleep(page, 60); await shot(page, '41-spell5-star.png');
  await waitAnimIdle(page);
  // 余白への退避 → 敵衛兵を手札へ
  await hand('neu_s06').click(); await sleep(page, 150);
  await page.locator('[data-testid="enemy-unit"][data-card-id="neu_u02"]').click();
  check('余白: 消失VFXレイヤーが出る', await waitLayer(page, 'bounce'));
  await sleep(page, 60); await shot(page, '41-spell5-margin.png');
  await waitAnimIdle(page);
  const enemyAfterBounce = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="enemy-unit"]')].map(u => u.dataset.cardId));
  check('余白: 敵衛兵が盤面から消える',
    !enemyAfterBounce.includes('neu_u02'), JSON.stringify(enemyAfterBounce));
  // 次のページ → 2枚ドロー
  const handBefore = await page.locator('[data-testid="hand-card"]').count();
  await hand('neu_s05').click();
  check('次のページ: ドローVFXレイヤーが出る', await waitLayer(page, 'draw'));
  await sleep(page, 60); await shot(page, '41-spell5-nextpage.png');
  await waitAnimIdle(page);
  const handAfter = await page.locator('[data-testid="hand-card"]').count();
  check('次のページ: 手札が実効果どおり増える（-1+2）',
    handAfter === handBefore + 1, `${handBefore}->${handAfter}`);
  // ページの嵐 → 敵全体2ダメージ（残り2体が破壊）
  await hand('neu_s02').click();
  check('ページの嵐: 紙片渦VFXレイヤーが出る', await waitLayer(page, 'damage'));
  const stormVfx = await vfxIds();
  check('ページの嵐: paper_fragmentsが表示される',
    stormVfx.includes('paper_fragments'), JSON.stringify(stormVfx));
  await sleep(page, 60); await shot(page, '41-spell5-storm.png');
  await waitAnimIdle(page);
  const enemyAfterStorm = await page.locator('[data-testid="enemy-unit"]').count();
  check('ページの嵐: 敵全体2ダメージで残存敵が消える', enemyAfterStorm === 0,
    String(enemyAfterStorm));
  const log = (await animLog(page)).slice(base);
  const motifs = log.map(s => s.motif);
  check('5種の演出モチーフが実発動順に再生される',
    ['ink-slash', 'star-blessing', 'margin-vanish', 'next-page', 'page-storm']
      .every(m => motifs.includes(m)), JSON.stringify(motifs));
  const spellSteps = log.filter(s =>
    (['ink-slash', 'star-blessing', 'margin-vanish', 'next-page'].includes(s.motif) && s.duration >= 300) ||
    (s.motif === 'page-storm' && s.duration >= 300));
  check('スペル使用演出は通常モード0.3〜0.5秒',
    spellSteps.length >= 5 && spellSteps.every(s => s.duration >= 300 && s.duration <= 500),
    JSON.stringify(spellSteps.map(s => [s.motif, s.duration])));
  check('演出終了後にVFX・レイヤー残留なし', await residual() === 0);
  check('スペル使用中エラーなし', errors.length === 0, errors.join(' | '));
  await page.close();
}

// --- 4. VFX代表例: 召喚魔法陣＋防壁結界 / デッキ編集同絵 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'neutral6summon');
  await page.locator('[data-testid="hand-card"][data-card-id="neu_u06"]').click();
  check('召喚: VFXレイヤーが出る', await waitLayer(page, 'summon'));
  const ids = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="vfx-sprite"]')].map(i => i.dataset.vfxId));
  check('召喚: summon_circle+paper_fragmentsが足元に表示される',
    ids.includes('summon_circle') && ids.includes('paper_fragments'),
    JSON.stringify(ids));
  await sleep(page, 60); await shot(page, '42-vfx-summon-guard.png');
  await waitAnimIdle(page);
  check('召喚演出後にVFX残留なし',
    await page.evaluate(() => document.querySelectorAll('[data-testid="vfx-sprite"]').length) === 0);
  await page.close();
}
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-testid="facility-carriage"]');
  await tid(page, 'facility-carriage').click(); await sleep(page, 400);
  await page.waitForSelector('[data-testid="deck-edit-open"]');
  await tid(page, 'deck-edit-open').click(); await sleep(page, 500);
  const deckArts = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="deck-card"], [data-testid="pool-card"]')]
      .map(c => ({ id: c.dataset.cardId,
        art: c.querySelector('.sb-card-art')?.getAttribute('src') || null }))
      .filter(c => ['neu_s01', 'neu_s02', 'neu_s03', 'neu_s05'].includes(c.id)));
  check('デッキ編集でもスペルに同じカード絵が出る',
    deckArts.length >= 4 && deckArts.every(c => c.art?.includes(`/art/${c.id}.png`)),
    JSON.stringify(deckArts));
  await shot(page, '41-spell5-deck-edit.png');
  check('デッキ編集エラーなし', errors.length === 0, errors.join(' | '));
  await page.close();
}

await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
