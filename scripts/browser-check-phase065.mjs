// Phase 06.5 好感度衣装＋オート再挑戦 実ブラウザ検証（assert型）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, ensureDeckRoom, ensureProfileFields,
} from '../src/run/run.js';
import { cumulativePointsForRank } from '../src/run/affection.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs', '--check'], { stdio: 'inherit' });
mkdirSync(root + 'screenshots', { recursive: true });
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox'];
if (existsSync(policyPath)) args.push(
  `--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox', chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, hasTouch: true });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase065-${name}-1600x900.png`) });

function clearedProfile() {
  const p = createProfile();
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.library.encounteredEnemies = ['plush-guardian', 'forgotten-doll-girl'];
  for (const id of p.unlockedCards) p.cardLevels[id] = 10;
  p.leaderProgress.traveler.exp = 440;
  p.leaderProgress['doll-girl'].exp = 440;
  ensureDeckRoom(p);
  p.skip.tickets = 30;
  p.skip.firstGrantClaimed.toy.normal = true;
  p.coins = 999;
  return p;
}
async function seed(profile, fx = 'skip') {
  await page.goto(`${base}?debug=1&fx=${fx}`);
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(profile));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]'); await sleep(350);
}
const domClick = id => page.evaluate(testid => {
  document.querySelector(`[data-testid="${testid}"]`)?.click();
}, id);
const outfitItem = id => page.locator(
  `[data-testid="outfit-select"][data-outfit-id="${id}"]`);

// --- 衣装: 未解放表示 ---
{
  const p = clearedProfile();
  p.leaderId = 'doll-girl';
  ensureProfileFields(p);
  await seed(p);
  await tid('facility-restroom').click(); await sleep(800);
  await tid('bond-costume').click(); await sleep(600);
  const locked50 = await outfitItem('doll-girl-bond50').innerText();
  const locked100 = await outfitItem('doll-girl-bond100').innerText();
  check('未解放衣装は条件表示（Rank50/100）',
    locked50.includes('未解放') && locked50.includes('Rank50') &&
    locked100.includes('未解放') && locked100.includes('Rank100'),
    `${locked50} / ${locked100}`);
  await shot('costume-locked');
  await outfitItem('doll-girl-bond50').click(); await sleep(400);
  check('未解放衣装は選択不可',
    await page.evaluate(() =>
      window.__game.getProfile().selectedOutfit['doll-girl']) ===
      'doll-girl-default');
}

// --- 衣装: Rank50到達で解放通知→着用→休憩室反映→再読み込み保持 ---
{
  const p = clearedProfile();
  p.leaderId = 'doll-girl';
  ensureProfileFields(p);
  p.affection['doll-girl'].totalPoints = cumulativePointsForRank(50) - 15;
  // 06.6: 衣装解放は第5話読了が条件のため読了済みにしておく
  for (let ep = 1; ep <= 5; ep++)
    p.affectionEvents['doll-girl'].stories[`doll-story-${ep}`] = true;
  p.giftInventory = { 'gift-red-ribbon': 1 };
  await seed(p, 'normal');
  await tid('facility-restroom').click(); await sleep(800);
  await tid('bond-gift').click(); await sleep(500);
  await tid('gift-send').click(); await sleep(600);
  const msg = await page.evaluate(() =>
    document.querySelector('[data-testid="rest-message"]')?.textContent || '');
  check('Rank50到達で衣装解放通知＋演出',
    msg.includes('Rank50') && msg.includes('花咲くお出かけ日和') &&
    msg.includes('解放'), msg);
  check('解放演出 fx_bond_reward',
    await tid('bond-fx').count() === 1 &&
    await tid('bond-fx').getAttribute('data-fx') === 'fx_bond_reward');
  await shot('bond50-unlock');
  await sleep(2800);
  await tid('bond-costume').click(); await sleep(600);
  check('解放後は衣装名表示',
    (await outfitItem('doll-girl-bond50').innerText())
      .includes('花咲くお出かけ日和'));
  await outfitItem('doll-girl-bond50').click(); await sleep(400);
  await shot('costume-bond50');
  await tid('outfit-confirm').click(); await sleep(900);
  check('着用がセーブへ反映', await page.evaluate(() =>
    window.__game.getProfile().selectedOutfit['doll-girl']) ===
    'doll-girl-bond50');
  await tid('bond-costume').click(); await sleep(500);
  const standee = await page.evaluate(() => {
    const b = document.querySelector('[data-testid="rest-leader-standee"]');
    const img = document.querySelector('[data-testid="rest-leader-img"]');
    return { outfitId: b?.dataset.outfitId, src: img?.getAttribute('src') || '',
      natural: img?.naturalWidth || 0 };
  });
  check('休憩室立ち絵に反映（画像読込済み）',
    standee.outfitId === 'doll-girl-bond50' &&
    standee.src.includes('doll_girl_bond50') && standee.natural > 0,
    JSON.stringify(standee));
  await shot('rest-bond50');
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]'); await sleep(400);
  await tid('facility-restroom').click(); await sleep(800);
  check('再読み込み後も着用保持・二重通知なし',
    await page.evaluate(() =>
      window.__game.getProfile().selectedOutfit['doll-girl']) ===
      'doll-girl-bond50' &&
    await tid('bond-fx').count() === 0);
  // スマホ横
  await page.setViewportSize({ width: 844, height: 390 }); await sleep(500);
  await tid('bond-costume').click(); await sleep(500);
  const geo = await page.evaluate(() => {
    const stage = document.querySelector('[data-testid="rest-room-stage"]')
      .getBoundingClientRect();
    const panel = document.querySelector('.rest-costume-panel')
      ?.getBoundingClientRect();
    return { stage, panel,
      overflowX: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  check('スマホ横: 衣装パネル枠内・横はみ出しなし',
    geo.panel && geo.panel.left >= geo.stage.left - 2 &&
    geo.panel.right <= geo.stage.right + 2 && !geo.overflowX,
    JSON.stringify(geo));
  await page.screenshot({ path: join(root,
    'screenshots/phase065-costume-mobile-844x390.png') });
  await page.setViewportSize({ width: 1600, height: 900 });
}

// --- 衣装: 旧セーブで解放済みの衣装は維持される（06.6） ---
{
  const p = clearedProfile();
  p.leaderId = 'doll-girl';
  ensureProfileFields(p);
  p.affection['doll-girl'].totalPoints = cumulativePointsForRank(100);
  p.bondRewards['doll-girl'] = { 50: 'unlocked', 100: 'unlocked' };
  p.unlockedOutfits.push('doll-girl-bond50', 'doll-girl-bond100');
  await seed(p);
  const prof = await page.evaluate(() => window.__game.getProfile());
  check('旧セーブ: 解放済み両衣装を維持（剥奪しない）',
    prof.unlockedOutfits.includes('doll-girl-bond50') &&
    prof.unlockedOutfits.includes('doll-girl-bond100') &&
    prof.bondRewards['doll-girl'][100] === 'unlocked',
    JSON.stringify(prof.unlockedOutfits));
  await tid('facility-restroom').click(); await sleep(800);
  await tid('bond-costume').click(); await sleep(600);
  await outfitItem('doll-girl-bond100').click(); await sleep(400);
  await shot('costume-bond100');
  await tid('outfit-confirm').click(); await sleep(900);
  await tid('bond-costume').click(); await sleep(500);
  const src = await page.evaluate(() =>
    document.querySelector('[data-testid="rest-leader-img"]')
      ?.getAttribute('src') || '');
  check('Rank100衣装を着用・立ち絵反映', src.includes('doll_girl_bond100'), src);
  await shot('rest-bond100');
  check('名前は名付け前に表示しない',
    !(await tid('restroom').innerText()).includes('ルディア'));
}

// --- 再挑戦: オート開始→途中手動切替→終了→再挑戦（オート） ---
async function waitResultFromAuto() {
  for (let i = 0; i < 480; i++) {
    const scr = await page.evaluate(() => window.__game.getScreen());
    if (scr === 'result') return true;
    if (scr === 'auto' && await tid('retry').count()) return true;
    if (i % 40 === 39) console.log('  waitResult', i + 1, scr,
      JSON.stringify(await page.evaluate(() =>
        window.__game.getAutoState())));
    await sleep(500);
  }
  await shot('wait-result-timeout');
  console.log('  timeout screen=',
    await page.evaluate(() => window.__game.getScreen()),
    JSON.stringify(await page.evaluate(() => window.__game.getAutoState())),
    JSON.stringify(await page.evaluate(() => window.__game.getRun()?.status)));
  return false;
}
{
  await seed(clearedProfile());
  await tid('facility-train').click();
  await page.waitForSelector('[data-testid="world-select"]'); await sleep(400);
  await tid('auto-open').click(); await sleep(400);
  await tid('auto-speed-choice-skip').click(); await sleep(200);
  await tid('auto-count-1').click(); await sleep(200);
  await tid('auto-start').click();
  for (let i = 0; i < 40; i++) {
    const st = await page.evaluate(() => window.__game.getAutoState());
    if (st.control?.mode === 'auto') break;
    await sleep(250);
  }
  await sleep(300);
  let prof = await page.evaluate(() => window.__game.getProfile());
  check('出発条件を記録（オート）',
    prof.auto.lastDeparture?.controlMode === 'auto',
    JSON.stringify(prof.auto.lastDeparture));
  // 一時停止→手動切替（最終ボスのみ手動相当）→オート再開して終了まで
  for (let i = 0; i < 20; i++) {
    const st = await page.evaluate(() => window.__game.getAutoState());
    if (st.session?.paused || !st.session) break;
    if (await tid('auto-pause').count()) await domClick('auto-pause');
    await sleep(200);
  }
  for (let i = 0; i < 15; i++) {
    const m = await page.evaluate(() =>
      window.__game.getAutoState().control?.mode);
    if (m === 'manual') break;
    await domClick('auto-toggle'); await sleep(400);
  }
  let auto = await page.evaluate(() => window.__game.getAutoState());
  check('手動へ切替（履歴保持）',
    auto.control.mode === 'manual' && auto.control.usedAuto,
    JSON.stringify(auto.control));
  for (let i = 0; i < 15; i++) { // オート再開
    const m = await page.evaluate(() =>
      window.__game.getAutoState().control?.mode);
    if (m === 'auto') break;
    await domClick('auto-toggle'); await sleep(400);
  }
  check('オート終了後に結果画面へ到達', await waitResultFromAuto());
  await sleep(400);
  const retryText = await tid('retry').innerText();
  check('再挑戦ボタンに（オート）併記（途中手動でも開始時条件）',
    retryText.includes('再挑戦する（オート）'), retryText);
  await shot('retry-auto');
  const coinsBefore = await page.evaluate(() =>
    window.__game.getProfile().coins);
  await tid('retry').click(); await sleep(900);
  auto = await page.evaluate(() => window.__game.getAutoState());
  const run = await page.evaluate(() => window.__game.getRun());
  check('再挑戦でオート復元・新しい冒険',
    auto.control?.mode === 'auto' && run?.control?.startedAuto === true &&
    run?.control?.manualUsed === false && run?.status === 'active',
    JSON.stringify(auto.control));
  check('再挑戦で報酬二重付与なし', await page.evaluate(() =>
    window.__game.getProfile().coins) === coinsBefore);
  check('再挑戦後も結果画面へ到達', await waitResultFromAuto());
  if (await tid('auto-summary-back').count())
    await tid('auto-summary-back').click();
  else await tid('return-station').click();
  await sleep(700);
  check('境界駅へ戻っても自動再開しない',
    await page.evaluate(() => window.__game.getScreen()) === 'station' &&
    await page.evaluate(() => window.__game.getRun()) === null);
  // 再読み込み後も前回条件（オート）を出発画面へ復元
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]'); await sleep(400);
  await tid('facility-train').click();
  await page.waitForSelector('[data-testid="world-select"]'); await sleep(500);
  check('再読み込み後: 前回オート表示',
    (await tid('auto-open').innerText()).includes('（前回）') &&
    await tid('auto-open').getAttribute('data-last-mode') === 'auto',
    JSON.stringify(await page.evaluate(() =>
      window.__game.getProfile().auto.lastDeparture)));
  await shot('world-last-auto');
  // 明示的に手動を選択すると手動が優先される
  await tid('depart').click(); await sleep(900);
  prof = await page.evaluate(() => window.__game.getProfile());
  check('明示手動出発で条件が手動へ更新',
    prof.auto.lastDeparture?.controlMode === 'manual',
    JSON.stringify(prof.auto.lastDeparture));
  for (let i = 0; i < 60; i++) {
    if (await tid('retreat').count()) break;
    if (await page.evaluate(() => window.__game.getScreen()) === 'result') break;
    await sleep(500);
  }
  if (await tid('retreat').count()) {
    await tid('retreat').click(); await sleep(400);
    if (await tid('retreat').count()) {
      await tid('retreat').click(); await sleep(600);
    }
  }
  await page.waitForSelector('[data-testid="result"]', { timeout: 10000 });
  check('手動時は再挑戦する（手動）',
    (await tid('retry').innerText()).includes('再挑戦する（手動）'));
  await tid('retry').click(); await sleep(900);
  const run2 = await page.evaluate(() => window.__game.getRun());
  check('手動再挑戦は手動で開始',
    run2?.control?.mode === 'manual' && run2?.control?.startedAuto === false,
    JSON.stringify(run2?.control));
}

// --- 贈り物交換所: 一括交換・金貨不足 ---
{
  const p = clearedProfile();
  p.coins = 100;
  await seed(p);
  await tid('facility-tickets').click(); await sleep(700);
  await tid('ticket-area-shop').click(); await sleep(600);
  check('贈り物カテゴリ表示',
    await tid('gift-shop-gift-red-ribbon').count() === 1);
  await tid('gift-qty-plus-gift-red-ribbon').click(); await sleep(300);
  await tid('gift-qty-plus-gift-red-ribbon').click(); await sleep(300);
  check('一括交換の合計表示（金貨90）',
    (await tid('gift-buy-gift-red-ribbon').innerText()).includes('金貨90'));
  await tid('gift-buy-gift-red-ribbon').click(); await sleep(600);
  let prof = await page.evaluate(() => window.__game.getProfile());
  check('一括交換で3個・金貨100→10',
    prof.giftInventory['gift-red-ribbon'] === 3 && prof.coins === 10,
    JSON.stringify({ inv: prof.giftInventory, coins: prof.coins }));
  check('金貨不足時は交換不可',
    await tid('gift-buy-gift-star-crystal').isDisabled());
  await shot('gift-shop');
}

check('ページエラーなし', errors.length === 0, errors.join(' | '));
console.log(`phase065 browser: ${checks - failures}/${checks} passed`);
await browser.close();
process.exit(failures ? 1 : 0);
