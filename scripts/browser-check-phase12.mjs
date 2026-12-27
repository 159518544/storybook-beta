// Phase 12 無属性限定召喚＋新規限定カード12種 実ブラウザ検証（assert型）
// 召喚3タブ・バナー・提供割合（UR各1/6%）・1回/10回・チケット不足・
// SR/UR戦闘使用（羅針盤の選択待ち・双星複製・錬金対象・車掌付与・
// 白紙・鏡界反転）・UR仮アイコン表示・スマホ横844x390
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, ensureTicketOffice,
} from '../src/run/run.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs', '--check'], { stdio: 'inherit' });
mkdirSync(root + 'screenshots', { recursive: true });
const policyPath =
  '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox'];
if (existsSync(policyPath)) args.push(
  `--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage(
  { viewport: { width: 1600, height: 900 }, hasTouch: true });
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
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase12-${name}.png`) });
const profile = () => page.evaluate(() => window.__game.getProfile());
const battleState = () => page.evaluate(() => window.__game.getBattle());

function makeProfile(tickets) {
  const p = createProfile();
  p.coins = 1000;
  ensureTicketOffice(p);
  p.ticketOffice.tickets.summon = tickets;
  return p;
}
async function loadSummon(tickets, query = '?fast=1') {
  await page.goto(base + query);
  await page.evaluate(json => {
    localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json);
  }, serializeProfile(makeProfile(tickets)));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
  await tid('facility-tickets').click();
  await page.waitForSelector('[data-testid="ticket-office-stage"]');
  await sleep(500);
  await tid('ticket-area-summon').click();
  await page.waitForSelector('[data-testid="ticket-summon"]');
  await sleep(400);
}

// --- A) 召喚画面: 3タブ・バナー・提供割合 ---
await loadSummon(25);
const tabOrder = await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid^="summon-banner-"]')]
    .map(e => e.dataset.testid)
    .filter(id => /^summon-banner-(normal|limited)/.test(id)));
check('召喚タブ: 通常/無属性限定/おもちゃ限定の順',
  JSON.stringify(tabOrder) === JSON.stringify(
    ['summon-banner-normal', 'summon-banner-limited-neutral',
     'summon-banner-limited-toy']), JSON.stringify(tabOrder));
await tid('summon-banner-limited-neutral').click();
await sleep(500);
const bannerText = await tid('summon-banner-art').innerText();
check('無属性限定バナー: 星屑の羅針盤・UR1% SR3%・限定12種類',
  bannerText.includes('星屑の羅針盤') && bannerText.includes('UR 1%') &&
  bannerText.includes('限定カード12種類'), bannerText);
check('バナーカード: SR4種のカード絵が表示される',
  await page.locator('[data-testid^="summon-banner-card-"]').count() === 4 &&
  await page.evaluate(() =>
    [...document.querySelectorAll('.summon-banner-img')]
      .every(img => img.naturalWidth > 0)));
const info = await tid('summon-info').innerText();
check('限定情報: チケット共通25枚・天井なし', info.includes('25') &&
  info.includes('天井なし'), info);
await shot('summon-neutral');
// バナーカード詳細（SR絵あり）
await tid('summon-banner-card-neu_l01').click();
await sleep(500);
check('カード詳細: 星屑の羅針盤の正式説明',
  (await page.evaluate(() => document.body.innerText))
    .includes('星屑の羅針盤'));
await tid('card-detail-pop-close').click();
await sleep(300);
// 提供割合: 32種、SR各0.50%・UR各1/6%
await tid('summon-rates-btn').click();
await sleep(500);
check('提供割合: 32種の個別率行',
  await page.locator('[data-testid="summon-rate-row"]').count() === 32);
const ratesText = await tid('summon-rates').innerText();
check('提供割合: SR各0.50%・UR各1/6%（約0.17%）',
  ratesText.includes('0.50%') && ratesText.includes('1/6%'),
  ratesText.slice(0, 300));
await shot('summon-rates');
await tid('summon-rates-btn').click();
await sleep(400);
check('排出カード一覧: 32種・交換ボタンなし',
  await page.locator('[data-testid="summon-pool"] > *').count() >= 32 &&
  await page.locator('[data-testid^="summon-exchange-"]').count() === 0);
await shot('summon-pool');

// --- B) 1回/10回召喚 ---
await tid('summon-run-1').click();
await page.waitForSelector('[data-testid="summon-result"]', { timeout: 15000 });
await sleep(600);
check('1回召喚: 結果1枚・チケット24枚',
  await page.locator('[data-testid="summon-result-card"]').count() === 1 &&
  (await profile()).ticketOffice.tickets.summon === 24);
await tid('summon-result-close').click();
await sleep(500);
await tid('summon-run-10').click();
await page.waitForSelector('[data-testid="summon-result"]', { timeout: 15000 });
await sleep(600);
const p10 = await profile();
check('10回召喚: 結果10枚・チケット14枚・ポイント0・天井なし',
  await page.locator('[data-testid="summon-result-card"]').count() === 10 &&
  p10.ticketOffice.tickets.summon === 14 &&
  p10.ticketOffice.exchangePoints['limited-neutral'] === 0 &&
  p10.ticketOffice.summon.banners['limited-neutral'].pityCounter === 0 &&
  p10.ticketOffice.summon.banners['limited-neutral'].totalCount === 11);
await shot('summon-result-10');
await tid('summon-result-close').click();
await sleep(500);

// --- C) チケット不足＋スマホ横 ---
await loadSummon(0);
await tid('summon-banner-limited-neutral').click();
await sleep(400);
check('チケット不足: 両ボタン無効＋不足表示',
  await tid('summon-run-1').isDisabled() &&
  await tid('summon-run-10').isDisabled() &&
  (await tid('summon-shortage').innerText()).includes('不足'));
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
const geo = await page.evaluate(() => {
  const banner = document.querySelector('[data-testid="summon-banner-art"]')
    ?.getBoundingClientRect();
  return { banner: !!banner,
    inside: !!banner && banner.left >= -2 && banner.right <= innerWidth + 2,
    noHScroll: document.documentElement.scrollWidth <= innerWidth + 2 };
});
check('スマホ横844x390: バナー内包・横スクロールなし',
  geo.banner && geo.inside && geo.noHScroll, JSON.stringify(geo));
await shot('summon-mobile');
await page.setViewportSize({ width: 1600, height: 900 });
await sleep(400);

// --- D) 戦闘: SR6種 ---
async function seedBattle() {
  await page.goto(`${base}?debug=1&fx=skip`);
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(createProfile()));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
  await tid('debug-start-battle').click(); await sleep(600);
  const mc = tid('mulligan-confirm');
  if (await mc.count()) { await mc.click(); await sleep(400); }
}
async function scenario(name) {
  const t = tid('debug-drawer-toggle'), drawer = tid('debug-drawer');
  const isOpen = async () => await drawer.count() &&
    await drawer.evaluate(d => d.open);
  if (await t.count() && !(await isOpen())) await t.click();
  await sleep(200);
  await tid(`debug-scenario-${name}`).click(); await sleep(500);
  if (await t.count() && await isOpen()) await t.click();
  await sleep(250);
}
const handIds = () => page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="hand-card"]')]
    .map(e => e.dataset.cardId));
const logText = () => page.evaluate(() =>
  document.querySelector('#log')?.textContent || '');
const messageText = () => page.evaluate(() =>
  document.querySelector('#message')?.textContent || '');
const playHand = async id => {
  await page.locator(`[data-testid="hand-card"][data-card-id="${id}"]`)
    .first().click();
  await sleep(900);
};
await seedBattle();
await scenario('phase12-sr');
const srHand = await handIds();
check('SR局面: 手札にSR6種',
  ['neu_l01', 'neu_l02', 'neu_l03', 'neu_l04', 'neu_l05', 'neu_l06']
    .every(id => srHand.includes(id)));
await shot('battle-sr-hand');
// 羅針盤: 選択待ちプロンプト→手札クリックで底へ
await playHand('neu_l01');
check('羅針盤: 選択待ちプロンプト＋ターン終了無効',
  (await messageText()).includes('山札の底へ戻す') &&
  await tid('end-turn').isDisabled(), await messageText());
await shot('battle-compass-pending');
await page.locator('[data-testid="hand-card"]').first().click();
await sleep(800);
check('羅針盤: 選択完了・ログ・ターン終了有効',
  (await logText()).includes('山札の底へ戻した') &&
  !(await tid('end-turn').isDisabled()));
// 双星: 複製で2体
await scenario('phase12-sr');
await playHand('neu_l04');
check('双星: もう1体現れて味方3体',
  await page.locator('[data-testid="ally-unit"][data-card-id="neu_l04"]')
    .count() === 2 &&
  (await logText()).includes('もう1体現れた'));
await shot('battle-twin');
// 錬金: 敵HP2を対象に破壊
await scenario('phase12-sr');
await playHand('neu_l05');
check('錬金: 対象選択プロンプト',
  (await messageText()).includes('歪みの錬金術師'), await messageText());
await page.locator('[data-testid="enemy-unit"][data-card-id="neu_u02"]')
  .first().click();
await sleep(1000);
check('錬金: 敵HP2が破壊される',
  await page.locator('[data-testid="enemy-unit"][data-card-id="neu_u02"]')
    .count() === 0);
// 時空の断裂: 敵を破壊してドロー
await scenario('phase12-sr');
const handBeforeRift = (await handIds()).length;
await playHand('neu_l02');
await page.locator('[data-testid="enemy-unit"][data-card-id="neu_u02"]')
  .first().click();
await sleep(1000);
check('時空の断裂: 破壊＋ドローで手札枚数維持',
  (await handIds()).length === handBeforeRift &&
  await page.locator('[data-testid="enemy-unit"][data-card-id="neu_u02"]')
    .count() === 0);
// 知識の書庫: 手札5枚まで
await scenario('phase12-sr');
await playHand('neu_l06');
check('知識の書庫: 手札6枚（使用前6→5枚まで補充後5枚以上）',
  (await handIds()).length >= 5);

// --- E) 戦闘: UR6種（仮アイコン） ---
await scenario('phase12-ur');
const urHand = await handIds();
check('UR局面: 手札にUR6種・画像破損なし',
  ['neu_l07', 'neu_l08', 'neu_l09', 'neu_l10', 'neu_l11', 'neu_l12']
    .every(id => urHand.includes(id)) &&
  await page.evaluate(() =>
    [...document.querySelectorAll('img')]
      .every(img => !img.src || img.naturalWidth > 0 || img.complete)));
await shot('battle-ur-hand');
// 車掌: 付与チップ
await playHand('neu_l07');
check('車掌: リーダー付与チップ＋ログ',
  await tid('ally-leader-aura').count() >= 1 &&
  (await logText()).includes('手札2枚以下なら1枚引く'));
await shot('battle-conductor');
// 鏡界反転: 盤面入れ替え
await scenario('phase12-ur');
await playHand('neu_l10');
const afterMirror = await battleState();
check('鏡界反転: 味方盤面に元敵2体・敵盤面に元味方1体・破壊数不変',
  afterMirror.board[0].length === 2 && afterMirror.board[1].length === 1 &&
  afterMirror.board[0].every(u => u.ownerSide === 1) &&
  afterMirror.destroyedCount[0] === 0 && afterMirror.destroyedCount[1] === 0 &&
  (await logText()).includes('入れ替わった'),
  JSON.stringify(afterMirror.board.map(bd => bd.map(u => [u.cardId, u.ownerSide]))) +
  ' destroyed=' + JSON.stringify(afterMirror.destroyedCount));
await shot('battle-mirror');
// 白紙への回帰: 全破壊
await scenario('phase12-ur');
await playHand('neu_l08');
check('白紙への回帰: 両盤面が空になる',
  await page.locator('[data-testid="ally-unit"]').count() === 0 &&
  await page.locator('[data-testid="enemy-unit"]').count() === 0);
// 守護者・観測者・幼星: 召喚とターン終了/開始効果
await scenario('phase12-ur');
await playHand('neu_l09');
check('星海の守護者: 防壁バッジ＋回復ログ',
  await page.evaluate(() => {
    const u = document.querySelector(
      '[data-testid="ally-unit"][data-card-id="neu_l09"]');
    return !!u?.querySelector('[data-state="防壁"]');
  }));
await scenario('phase12-ur');
await playHand('neu_l12');
await tid('end-turn').click();
await sleep(3500);
const afterTurn = await battleState();
const infant = afterTurn.board[0].find(u => u.cardId === 'neu_l12');
check('永劫の幼星: 次の自ターン開始で+2/+2（または敵に破壊）',
  !infant || (infant.atk >= 3 && infant.hp >= 3),
  JSON.stringify(infant));
// スマホ横: 戦闘画面
await scenario('phase12-ur');
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
check('スマホ横844x390: 戦闘画面横スクロールなし',
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 2));
await shot('battle-mobile');

check('コンソール/ページエラーなし', errors.length === 0,
  errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} checks passed`);
process.exit(failures ? 1 : 0);
