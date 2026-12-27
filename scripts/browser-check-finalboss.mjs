// Phase 03.3H 最終ボス覚醒 実ブラウザ検証（assert型）
// ボス登場 / HP32 / 覚醒予告 / 覚醒演出 / 覚醒後盤面 / 敗北演出 /
// マウス・キーボード / 演出省略 / 二重操作防止
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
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
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass++; console.log(`ok - ${name}`); }
  else { fail++; console.log(`FAIL - ${name} ${extra}`); }
};
const sleep = (page, ms) => page.waitForTimeout(ms);
const tid = (page, id) => page.locator(`[data-testid="${id}"]`);
const battle = page => page.evaluate(() => window.__game.getBattle());
const shot = (page, name) => page.screenshot({ path: join(root, 'screenshots', name) });

async function startFinalBoss(page, fx) {
  await page.goto(`file://${root}index.html?debug=1&fx=${fx}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-testid="debug-enemy"]');
  await page.locator('[data-testid="debug-enemy"]')
    .selectOption('forgotten-doll-girl');
  await page.locator('[data-testid="debug-start-battle"]').click();
  await sleep(page, 450);
}
async function applyScenario(page, scenario) {
  const drawer = tid(page, 'debug-drawer');
  if (await drawer.count() && !(await drawer.evaluate(d => d.open)))
    await tid(page, 'debug-drawer-toggle').click();
  await sleep(page, 150);
  await tid(page, `debug-scenario-${scenario}`).click();
  await sleep(page, 250);
  if (await drawer.count() && await drawer.evaluate(d => d.open))
    await tid(page, 'debug-drawer-toggle').click();
  await sleep(page, 150);
}
async function attackLeader(page) {
  await page.locator('[data-testid="ally-unit"][data-card-id="neu_u01"]').first().click();
  await sleep(page, 200);
  await tid(page, 'enemy-leader').click();
  await sleep(page, 250);
}

// ---------- A) 登場・予告・覚醒（通常演出、マウス＋キーボード） ----------
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await startFinalBoss(page, 'normal');
  const intro = await page.evaluate(() => ({
    expanded: document.querySelector('[data-testid="boss-intro"]')?.dataset.expanded,
    text: document.querySelector('[data-testid="boss-intro"]')?.textContent || '',
    gauge: document.querySelector('[data-testid="enemy-hp-gauge"]')?.textContent || '',
    announcements: document.querySelector('[data-testid="announcements"]')?.textContent || '',
  }));
  check('ボス登場パネル展開・最大HP32・覚醒仕様表示',
    intro.expanded === 'true' && intro.text.includes('最大HP32') &&
    intro.text.includes('忘れられたお友達') && intro.gauge.includes('32/32'),
    JSON.stringify(intro));
  check('覚醒予告（HP16以下）がアナウンス表示される',
    intro.announcements.includes('HPが16以下') &&
    intro.announcements.includes('+1/+2'), intro.announcements);
  await shot(page, '139-finalboss-entrance.png');
  await tid(page, 'mulligan-confirm').click();
  await sleep(page, 300);
  await applyScenario(page, 'boss-awakening');
  let b = await battle(page);
  check('覚醒検証局面: ボスHP18・敵盤面1体',
    b.hp[1] === 18 && b.board[1].length === 1, JSON.stringify(b.hp));
  await attackLeader(page); // 2ダメージでHP16→予約
  b = await battle(page);
  check('HP16到達で覚醒予約（まだ未発動）',
    b.hp[1] === 16 && b.bossState.awakeningReserved === true &&
    b.bossState.awakeningUsed === false, JSON.stringify(b.bossState));
  const chip = await tid(page, 'boss-awakening-chip').textContent().catch(() => '');
  check('覚醒予告チップ表示', chip.includes('覚醒予告'), chip);
  await sleep(page, 650); // 攻撃→予告演出
  await shot(page, '140-finalboss-awakening-warning.png');
  // キーボードでターン終了を選択してEnter（連打しても二重発動しない）
  let kbOk = false;
  const dirs = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
  const tried = new Map();
  for (let i = 0; i < 240 && !kbOk; i++) {
    const sel = await page.evaluate(() => {
      const el = document.querySelector('[data-kb-selected]');
      return el ? (el.dataset.testid || '') + '|' + (el.dataset.cardId || '') +
        '|' + (el.dataset.uid || '') : '';
    });
    kbOk = sel.startsWith('end-turn');
    if (!kbOk) {
      const n = tried.get(sel) || 0;
      tried.set(sel, n + 1);
      await page.keyboard.press(i % 17 === 16 ? 'Tab' : dirs[n % 4]);
      await sleep(page, 25);
    }
  }
  check('キーボードでターン終了を選択できる', kbOk);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter'); // 連打
  await page.keyboard.press('Enter');
  // 覚醒カットインを捉える
  const cutin = await page.waitForSelector('[data-testid="anim-awakening-cutin"]',
    { timeout: 8000 }).then(() => true).catch(() => false);
  check('覚醒演出カットイン（暗転・セリフ・覚醒差分）表示', cutin);
  if (cutin) {
    const line = await tid(page, 'anim-awakening-cutin').textContent();
    check('専用セリフ表示', line.includes('もう、ひとりにはなりたくない'), line);
    await shot(page, '141-finalboss-awakening-cutin.png');
  }
  // 敵ターン終了まで待つ
  for (let i = 0; i < 60; i++) {
    b = await battle(page);
    if (b.current === 0 || b.winner !== null) break;
    await sleep(page, 300);
  }
  await sleep(page, 600);
  b = await battle(page);
  const bears = b.board[1].filter(u => u.cardId === 'toy_t02');
  check('覚醒発動: クマ3体召喚・全体+1/+2・1回のみ',
    b.bossState.awakeningUsed === true && bears.length === 3 &&
    bears.every(u => u.atk === 2 && u.hp === 5) &&
    b.board[1].length >= 4, JSON.stringify(b.board[1])); // 敵ターン中にAIが追加展開する場合あり
  const awakenedUi = await page.evaluate(() => {
    const wrap = document.querySelector('.leader-standee.side-1');
    const img = wrap?.querySelector('img.leader-full');
    return { awakened: wrap?.dataset.awakened,
      chip: document.querySelector('[data-testid="boss-awakening-chip"]')?.textContent || '',
      imgSrc: img?.dataset.assetSrc || img?.getAttribute('src') || '',
      imgLoaded: !!img && img.complete && img.naturalWidth > 0 };
  });
  check('覚醒後立ち絵差分＋覚醒チップで通常状態と区別',
    awakenedUi.awakened === 'true' && awakenedUi.chip.includes('覚醒') &&
    awakenedUi.imgSrc.includes('forgotten_doll_girl_awakened') &&
    awakenedUi.imgLoaded, JSON.stringify(awakenedUi));
  const log = await page.evaluate(() => window.__game.getAnimationLog());
  const kinds = log.map(s => s.kind);
  check('演出ログに予告→覚醒開始→全体強化が順に記録',
    kinds.includes('boss-awakening-warning') &&
    kinds.indexOf('boss-awakening-start') > kinds.indexOf('boss-awakening-warning') &&
    kinds.indexOf('boss-awakening-buff') > kinds.indexOf('boss-awakening-start') &&
    kinds.filter(k => k === 'boss-awakening-start').length === 1,
    kinds.join(','));
  await shot(page, '142-finalboss-awakened-board.png');
  await page.setViewportSize({ width: 1280, height: 720 });
  await sleep(page, 400);
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - innerWidth);
  check('1280×720で横はみ出しなし', overflow <= 1, `overflow=${overflow}`);
  await shot(page, '143-finalboss-awakened-1280x720.png');
  check('コンソールエラーなし', errors.length === 0, errors.join(' | '));
  await page.close();
}

// ---------- B) 敗北演出（通常）と演出省略 ----------
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await startFinalBoss(page, 'normal');
  await tid(page, 'mulligan-confirm').click();
  await sleep(page, 300);
  await applyScenario(page, 'boss-defeat');
  await attackLeader(page);
  const bookClose = await page.waitForSelector('[data-testid="anim-book-close"]',
    { timeout: 5000 }).then(() => true).catch(() => false);
  check('ボス敗北時に絵本を閉じる演出表示', bookClose);
  if (bookClose) { await sleep(page, 420); await shot(page, '144-finalboss-defeat-book-close.png'); }
  const b = await battle(page);
  check('敗北演出中も勝敗は確定している', b.winner === 0, JSON.stringify(b.winner));
  await sleep(page, 1800);
  const screen = await page.evaluate(() => window.__game.getScreen());
  check('敗北演出後に結果画面へ遷移', screen === 'result', screen);
  check('コンソールエラーなし（敗北）', errors.length === 0, errors.join(' | '));
  await page.close();
}
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await startFinalBoss(page, 'skip');
  await tid(page, 'mulligan-confirm').click();
  await sleep(page, 250);
  await applyScenario(page, 'boss-awakening');
  await attackLeader(page);
  let b = await battle(page);
  check('演出省略でも覚醒予約は同じ', b.bossState.awakeningReserved === true);
  await tid(page, 'end-turn').click();
  for (let i = 0; i < 60; i++) {
    b = await battle(page);
    if (b.current === 0 || b.winner !== null) break;
    await sleep(page, 250);
  }
  b = await battle(page);
  const bears = b.board[1].filter(u => u.cardId === 'toy_t02');
  const fxNodes = await page.evaluate(() =>
    document.querySelectorAll('.anim-awakening-cutin, .anim-book-close, .anim-dim').length);
  check('演出省略でも覚醒結果（クマ3体・+1/+2）は同じで演出DOMなし',
    b.bossState.awakeningUsed === true && bears.length === 3 &&
    bears.every(u => u.atk === 2 && u.hp === 5) && fxNodes === 0,
    JSON.stringify({ bears: bears.length, fxNodes }));
  await page.close();
}

await browser.close();
console.log(`\nfinalboss browser check: ${pass}/${pass + fail} passed`);
if (fail) process.exit(1);
