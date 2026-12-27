// Phase 09.2 切符購入導線・オート攻略追加修正・チュートリアル既存セーブ
// 実ブラウザ検証（assert型）
// 切符0/一部不足/十分・金貨不足・購入キャンセル・複数購入・保存失敗・
// クエストオート（自動停止ONでも適用なし）・通常オートでボスまで・
// チュートリアル選択の新規/既存/選択済みを確認する。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile, ensureDeckRoom }
  from '../src/run/run.js';
import { grantTutorialReward } from '../src/run/tutorial.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs', '--check'],
  { stdio: 'inherit' });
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
page.on('console', m => { if (m.type() === 'error' &&
  !/fonts\.|net::|Failed to load resource/.test(m.text()))
  errors.push(m.text()); });
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase092-${name}.png`) });
const profile = () => page.evaluate(() => window.__game.getProfile());
const pinkCount = async () =>
  (await profile()).ticketOffice.tickets.special.pink;

function strongProfile({ pink = 0, coins = 200, stops = {} } = {}) {
  const p = createProfile();
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.library.encounteredEnemies = ['plush-guardian', 'forgotten-doll-girl'];
  ensureDeckRoom(p);
  p.coins = coins;
  p.ticketOffice.tickets.special.pink = pink;
  for (const id of Object.keys(p.ownedCardCounts)) p.cardLevels[id] = 10;
  p.leaderProgress.traveler.exp = 9999;
  p.leaderProgress['doll-girl'].exp = 9999;
  p.skip.tickets = 30;
  p.skip.firstGrantClaimed.toy.normal = true;
  p.auto.settings.speed = 'skip';
  Object.assign(p.auto.settings.autoStops, stops);
  return p;
}
async function seed(p, query = '?debug=1&fast=1&fx=skip') {
  await page.goto(base + query);
  await page.evaluate(json => { localStorage.clear();
    if (json) localStorage.setItem('storybook-phase02-profile', json); },
    p ? serializeProfile(p) : null);
  await page.reload();
  await sleep(600);
}

// ---------- チュートリアル選択ダイアログ ----------
await seed(null, '?fast=1&fx=skip');
await page.waitForSelector('[data-testid="tutorial-mode-select"]',
  { timeout: 10000 });
check('真の新規: 3モード選択ダイアログ表示',
  await tid('tutorial-mode-basic').count() === 1 &&
  await tid('tutorial-mode-features').count() === 1 &&
  await tid('tutorial-mode-skip').count() === 1);
await shot('tutorial-new-1600x900');

// 進行済み既存セーブ（金貨30・絵本の欠片5・未選択状態）
{
  const p = createProfile();
  p.coins = 30; p.materials = 5;
  await seed(p, '?fast=1&fx=skip');
  await page.waitForSelector('[data-testid="station-hub"]',
    { timeout: 10000 });
  check('進行済み既存セーブ: ダイアログ非表示・legacy',
    await tid('tutorial-mode-select').count() === 0 &&
    (await profile()).tutorial.status === 'legacy',
    JSON.stringify((await profile()).tutorial));
  await shot('tutorial-legacy-1600x900');
}
// Phase 09.1以前のセーブ（tutorial項目なし）
{
  const raw = JSON.parse(serializeProfile(createProfile()));
  delete raw.tutorial;
  await page.goto(base + '?fast=1&fx=skip');
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    JSON.stringify(raw));
  await page.reload(); await sleep(600);
  await page.waitForSelector('[data-testid="station-hub"]',
    { timeout: 10000 });
  check('09.1以前セーブ: ダイアログ非表示・legacy',
    await tid('tutorial-mode-select').count() === 0 &&
    (await profile()).tutorial.status === 'legacy');
}
// 09.1で省略選択済み・支援受取済み
{
  const p = createProfile();
  grantTutorialReward(p, 'skip-support');
  p.tutorial.mode = 'skip'; p.tutorial.status = 'skipped';
  p.tutorial.stage = 'done';
  const coins = p.coins;
  await seed(p, '?fast=1&fx=skip');
  await page.waitForSelector('[data-testid="station-hub"]',
    { timeout: 10000 });
  check('省略選択済み: ダイアログ非表示・支援二重付与なし',
    await tid('tutorial-mode-select').count() === 0 &&
    (await profile()).coins === coins &&
    (await profile()).tutorial.rewardGranted === true);
}

// ---------- 切符不足→購入導線 ----------
await seed(strongProfile({ pink: 0, coins: 200 }));
await page.waitForSelector('[data-testid="station-hub"]');
await tid('facility-ticketpost').click();
await page.waitForSelector('[data-testid="quest-select"]');
await sleep(400);
check('切符ポスト購入ボタンは金貨30・仮価格表記なし',
  (await tid('quest-ticket-buy').innerText()).includes('金貨30') &&
  !(await tid('quest-ticket-buy').innerText()).includes('仮価格'));
await tid('quest-to-prep').click();
await page.waitForSelector('[data-testid="quest-prep"]');
await sleep(300);
await tid('quest-control-auto').click(); await sleep(200);
await tid('quest-runs-3').click(); await sleep(300);
check('切符0枚: 最低不足と予定不足を区別表示',
  await tid('quest-shortage-minimum').count() === 1 &&
  (await tid('quest-shortage-minimum').innerText())
    .includes('最低1枚に対して') &&
  (await tid('quest-shortage-minimum').innerText())
    .includes('予定3周分では3枚不足'));
check('切符0枚: 挑戦ボタンなし・購入ボタン表示',
  await tid('quest-challenge').count() === 0 &&
  await tid('quest-buy-ticket').count() === 1 &&
  (await tid('quest-buy-ticket').innerText()).includes('切符を購入する'));
await shot('prep-shortage-1600x900');

// 購入画面へ直接移動→キャンセルで戻る（設定維持）
await tid('quest-buy-ticket').click();
await page.waitForSelector('[data-testid="special-ticket-pink"]');
await sleep(400);
check('購入画面へ直接移動・不足分3枚が初期値・バナー表示',
  await tid('quest-purchase-banner').count() === 1 &&
  (await tid('special-ticket-qty-pink').innerText()) === '3' &&
  (await tid('special-ticket-buy-pink').innerText()).includes('金貨90'));
await shot('purchase-1600x900');
await tid('quest-purchase-cancel').click();
await page.waitForSelector('[data-testid="quest-prep"]');
await sleep(300);
check('キャンセルで出発準備へ戻り設定維持（オート・3周）・未購入',
  await tid('quest-control-auto').evaluate(
    e => e.classList.contains('selected')) &&
  await tid('quest-runs-3').evaluate(e => e.classList.contains('selected')) &&
  await pinkCount() === 0 && (await profile()).coins === 200);

// 再度購入→完了で出発準備へ戻り挑戦可能（自動出発なし）
await tid('quest-buy-ticket').click();
await page.waitForSelector('[data-testid="special-ticket-buy-pink"]');
await sleep(400);
await tid('special-ticket-buy-pink').click();
await page.waitForSelector('[data-testid="quest-prep"]');
await sleep(400);
check('複数購入完了: 3枚購入・金貨-90・出発準備へ復帰',
  await pinkCount() === 3 && (await profile()).coins === 110);
check('購入後: 挑戦可否再評価で挑戦ボタン有効・自動出発なし',
  await tid('quest-challenge').isEnabled() &&
  await tid('quest-prep').count() === 1 &&
  await tid('quest-shortage-minimum').count() === 0);

// 一部不足（予定周回分のみ不足）
await tid('quest-runs-5').click(); await sleep(300);
check('一部不足: 挑戦可能だが予定不足を表示',
  await tid('quest-shortage-planned').count() === 1 &&
  (await tid('quest-shortage-planned').innerText())
    .includes('予定5周分には') &&
  (await tid('quest-shortage-planned').innerText()).includes('2枚不足') &&
  await tid('quest-challenge').isEnabled());
await tid('quest-buy-ticket').click();
await page.waitForSelector('[data-testid="special-ticket-qty-pink"]');
await sleep(400);
check('一部不足: 購入初期値は不足2枚',
  (await tid('special-ticket-qty-pink').innerText()) === '2');
await tid('quest-purchase-cancel').click();
await page.waitForSelector('[data-testid="quest-prep"]');
await sleep(300);

// ---------- 金貨不足・保存失敗 ----------
await seed(strongProfile({ pink: 0, coins: 50 }));
await page.waitForSelector('[data-testid="station-hub"]');
await tid('facility-ticketpost').click();
await page.waitForSelector('[data-testid="quest-select"]');
await tid('quest-to-prep').click();
await page.waitForSelector('[data-testid="quest-prep"]');
await sleep(300);
await tid('quest-runs-3').click(); await sleep(300);
await tid('quest-buy-ticket').click();
await page.waitForSelector('[data-testid="special-ticket-buy-pink"]');
await sleep(400);
check('金貨不足: 3枚分90金貨の購入ボタン無効',
  await tid('special-ticket-buy-pink').isDisabled());
await tid('special-ticket-qty-minus-pink').click(); await sleep(200);
await tid('special-ticket-qty-minus-pink').click(); await sleep(300);
check('数量を1枚に減らすと購入可能（金貨30）',
  (await tid('special-ticket-qty-pink').innerText()) === '1' &&
  await tid('special-ticket-buy-pink').isEnabled());
// 保存失敗注入: 購入がロールバックし遷移しない
await page.evaluate(() => {
  window.__origSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
});
await tid('special-ticket-buy-pink').click();
await sleep(700);
check('保存失敗: 購入ロールバック・共通ダイアログ・遷移なし',
  await pinkCount() === 0 && (await profile()).coins === 50 &&
  await tid('save-failure-dialog').count() === 1 &&
  await tid('quest-prep').count() === 0);
await page.evaluate(() => {
  localStorage.setItem = window.__origSetItem; });
await tid('save-failure-retry').click();
await sleep(600);
check('保存復旧: ダイアログ解消・未購入のまま購入画面',
  await tid('save-failure-dialog').count() === 0 &&
  await pinkCount() === 0 &&
  await tid('special-ticket-buy-pink').count() === 1);
await tid('special-ticket-buy-pink').click();
await page.waitForSelector('[data-testid="quest-prep"]');
await sleep(400);
check('再購入成功: 1枚購入し出発準備へ復帰・挑戦可能',
  await pinkCount() === 1 && (await profile()).coins === 20 &&
  await tid('quest-challenge').isEnabled());

// ---------- クエストオート（自動停止ONでも適用なし・連続周回） ----------
await seed(strongProfile({
  pink: 3, coins: 200,
  stops: { elite: true, midboss: true, finalboss: true,
           event: true, newCard: true },
}));
await page.waitForSelector('[data-testid="station-hub"]');
await tid('facility-ticketpost').click();
await page.waitForSelector('[data-testid="quest-select"]');
await tid('quest-to-prep').click();
await page.waitForSelector('[data-testid="quest-prep"]');
await sleep(300);
await tid('quest-control-auto').click(); await sleep(200);
await tid('quest-runs-3').click(); await sleep(300);
await tid('quest-challenge').click();
await page.waitForSelector('[data-testid="quest-result"]',
  { timeout: 240000 });
await sleep(500);
const questResult = await tid('quest-result-summary').innerText();
check('クエストオート: 自動停止全ONでも3周完遂・消費3枚',
  questResult.includes('勝利数：3 / 3周') &&
  questResult.includes('消費切符：3枚'), questResult);
await shot('quest-auto-result-1600x900');

// ---------- 通常攻略オート: ボスまで停止せず完走 ----------
await seed(strongProfile({ pink: 3, coins: 200 }));
await page.waitForSelector('[data-testid="station-hub"]');
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]');
await sleep(400);
await tid('auto-open').click(); await sleep(400);
const setupText = await tid('auto-setup').innerText();
check('オート設定: 自動停止は全項目OFF表示',
  setupText.includes('□ 強敵前') && setupText.includes('□ 中ボス前') &&
  setupText.includes('□ 最終ボス前') && setupText.includes('□ イベント前') &&
  setupText.includes('□ 未入手カード獲得時'), setupText.slice(0, 500));
await shot('auto-setup-1600x900');
await tid('auto-count-1').click(); await sleep(200);
await tid('auto-start').click();
await page.waitForSelector('[data-testid="auto-bar"]', { timeout: 10000 });
let sawAutoStop = false, sawFinalBoss = false, sawMidboss = false;
for (let i = 0; i < 480; i++) {
  const state = await page.evaluate(() => {
    const run = window.__game.getRun();
    const visitedTypes = run
      ? run.map.layers.flat()
          .filter(n => run.visited.includes(n.id)).map(n => n.type)
      : [];
    return {
      screen: window.__game.getScreen(),
      status: document.querySelector('[data-testid="auto-status"]')
        ?.textContent || '',
      visitedTypes,
    };
  });
  if (state.status.includes('自動停止')) sawAutoStop = true;
  if (state.visitedTypes.includes('finalboss')) sawFinalBoss = true;
  if (state.visitedTypes.includes('midboss')) sawMidboss = true;
  if (state.screen === 'auto') break;
  await sleep(500);
}
check('通常オート: 自動停止なしでまとめまで到達', !sawAutoStop &&
  await tid('auto-summary').count() === 1);
check('通常オート: 中ボス・最終ボス戦を通過', sawMidboss && sawFinalBoss,
  `mid=${sawMidboss} final=${sawFinalBoss}`);
const summaryText = await tid('auto-summary').innerText();
check('通常オート: クリア記録', summaryText.includes('クリア 1回'),
  summaryText.slice(0, 300));
await shot('auto-summary-1600x900');
// 設定保持: 帰還後も前回設定（速度skip・停止全OFF）が保持される
const profAfter = await profile();
check('帰還後もオート設定保持',
  profAfter.auto.settings.speed === 'skip' &&
  Object.values(profAfter.auto.settings.autoStops).every(v => v === false) &&
  profAfter.auto.lastDeparture?.controlMode === 'auto',
  JSON.stringify(profAfter.auto.settings));

// スマホ横: 購入画面
await page.setViewportSize({ width: 844, height: 390 });
await seed(strongProfile({ pink: 0, coins: 200 }));
await page.waitForSelector('[data-testid="station-hub"]');
await tid('facility-ticketpost').click();
await page.waitForSelector('[data-testid="quest-select"]');
await tid('quest-to-prep').click();
await page.waitForSelector('[data-testid="quest-prep"]');
await sleep(400);
check('スマホ横: 購入ボタン到達可能',
  await tid('quest-buy-ticket').count() === 1);
await shot('prep-shortage-844x390');
await tid('quest-buy-ticket').click();
await page.waitForSelector('[data-testid="special-ticket-pink"]');
await sleep(500);
const mobile = await page.evaluate(() => ({
  noHScroll: document.documentElement.scrollWidth <= 846,
}));
check('スマホ横: 購入画面で横スクロールなし', mobile.noHScroll);
await shot('purchase-844x390');

check('コンソール/ページエラーなし', errors.length === 0,
  errors.slice(0, 5).join(' | '));
console.log(`\nPhase 09.2 browser checks: ${checks - failures}/${checks} passed`);
await browser.close();
process.exit(failures ? 1 : 0);
