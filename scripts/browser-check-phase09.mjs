// Phase 09 切符ポスト＋ピンクの切符＋「贈り物の庭」実ブラウザ検証（assert型）
// 境界駅配置・クエスト選択・出発準備・オート3周回・結果・再挑戦条件引継ぎ・
// 切符売り場「特別切符」表示/購入/所持数一致・休憩室導線・手動撤退・
// キーボード到達・PC/スマホ横844x390の重なり/クリック到達性を確認する。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile, ensureDeckRoom }
  from '../src/run/run.js';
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
const ctx = await browser.newContext(
  { viewport: { width: 1600, height: 900 }, hasTouch: true });
const page = await ctx.newPage();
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
  { path: join(root, `screenshots/phase09-${name}.png`) });
const profile = () => page.evaluate(() => window.__game.getProfile());
const pinkCount = async () =>
  (await profile()).ticketOffice.tickets.special.pink;
const clickable = testid => page.evaluate(id => {
  const e = document.querySelector(`[data-testid="${id}"]`);
  if (!e || e.disabled) return false;
  const r = e.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return hit === e || e.contains(hit);
}, testid);

function strongProfile() {
  const p = createProfile();
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.library.encounteredEnemies = ['plush-guardian', 'forgotten-doll-girl'];
  ensureDeckRoom(p);
  p.coins = 999;
  for (const id of Object.keys(p.ownedCardCounts)) p.cardLevels[id] = 10;
  p.leaderProgress.traveler.exp = 9999;
  p.leaderProgress['doll-girl'].exp = 9999;
  p.leaderId = 'doll-girl'; // 休憩室の贈り物メニュー導線確認用
  p.auto.settings.speed = 'skip';
  return p;
}
async function seed() {
  await page.goto(`${base}?debug=1&fast=1&fx=skip`);
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(strongProfile()));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(500);
}

// --- 境界駅配置 ---
await seed();
check('切符ポスト本体画像が表示される',
  await tid('station-ticket-post').count() === 1 &&
  await tid('station-ticket-post').evaluate(
    e => e.complete && e.naturalWidth > 0));
const layout = await page.evaluate(() => {
  const box = sel => {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    return r && { x: r.x, y: r.y, w: r.width, h: r.height,
                  right: r.right, bottom: r.bottom };
  };
  const overlap = (a, b) => a && b && a.x < b.right && b.x < a.right &&
    a.y < b.bottom && b.y < a.bottom;
  const post = box('[data-testid="station-ticket-post"]');
  const stage = box('[data-testid="station-stage"]');
  return {
    post, stage,
    inside: post && stage && post.x >= stage.x && post.right <= stage.right &&
      post.y >= stage.y && post.bottom <= stage.bottom,
    overlapTickets: overlap(post,
      box('[data-testid="facility-tickets"]')),
    overlapTrain: overlap(
      box('[data-testid="facility-ticketpost"]'),
      box('[data-testid="facility-train"]')),
    overlapRest: overlap(
      box('[data-testid="facility-ticketpost"]'),
      box('[data-testid="facility-restroom"]')),
  };
});
check('切符ポストが駅ステージ内・既存施設と重ならない',
  layout.inside && !layout.overlapTickets && !layout.overlapTrain &&
  !layout.overlapRest, JSON.stringify(layout));
await shot('station-1600x900');

// キーボード到達（Tabindex + Enter）
await tid('facility-ticketpost').focus();
await page.keyboard.press('Enter');
await page.waitForSelector('[data-testid="quest-select"]');
await sleep(400);
check('キーボードEnterで切符ポスト入室', true);
check('クエスト一覧は贈り物の庭のみ',
  await page.locator('.quest-item').count() === 1 &&
  (await tid('quest-item-gift-garden').innerText()).includes('贈り物の庭'));
check('花園の管理人立ち絵が表示される',
  await tid('quest-enemy-img').evaluate(
    e => e.complete && e.naturalWidth > 0));
const selectText = await tid('quest-select').innerText();
check('Normalのみ・Hard/Expert非表示・報酬と消費条件表示',
  selectText.includes('Normal') && !selectText.includes('Hard') &&
  !selectText.includes('Expert') && selectText.includes('贈り物×3') &&
  selectText.includes('勝利時のみ'), selectText.slice(0, 300));
check('ピンクの切符所持数3枚（初期配布）',
  await tid('quest-ticket-count').getAttribute('data-count') === '3');
check('出発準備ボタンがクリック到達可能', await clickable('quest-to-prep'));
await shot('quest-select-1600x900');

// 切符ポストで購入（共通基盤）
const coinsBefore = (await profile()).coins;
await tid('quest-ticket-buy').click();
await sleep(500);
check('切符ポストで購入: 所持4枚・金貨-30（Phase 09.2正式価格）',
  await pinkCount() === 4 && (await profile()).coins === coinsBefore - 30,
  `pink=${await pinkCount()} coins=${(await profile()).coins}`);

// --- 出発準備（オート3周） ---
await tid('quest-to-prep').click();
await page.waitForSelector('[data-testid="quest-prep"]');
await sleep(300);
check('出発準備: リーダー・デッキ・攻略方法・周回数',
  await tid('quest-leader-traveler').count() === 1 &&
  await tid('quest-deck-select').count() === 1 &&
  await tid('quest-control-manual').count() === 1 &&
  await tid('quest-control-auto').count() === 1 &&
  await tid('quest-runs-10').count() === 1);
await tid('quest-control-auto').click(); await sleep(250);
await tid('quest-runs-3').click(); await sleep(250);
const summary = await tid('quest-prep-summary').innerText();
check('予定消費最大3枚・獲得予定最大9個・敗北時文言',
  summary.includes('最大3枚') && summary.includes('最大9個') &&
  summary.includes('敗北時は切符を消費せず、周回を終了します。'), summary);
check('挑戦ボタンがクリック到達可能', await clickable('quest-challenge'));
await shot('quest-prep-1600x900');

// --- オート3周回 → 結果 ---
await tid('quest-challenge').click();
await page.waitForSelector('[data-testid="quest-bar"]', { timeout: 15000 });
await sleep(1200);
check('クエスト戦闘: クエストバー・管理人・周回表示',
  (await tid('quest-progress').innerText()).includes('贈り物の庭') &&
  (await page.locator('.battle-enemy-chip').innerText())
    .includes('花園の管理人'));
await shot('quest-battle-1600x900');
await page.waitForSelector('[data-testid="quest-result"]',
  { timeout: 240000 });
await sleep(500);
const resultText = await tid('quest-result-summary').innerText();
check('結果: 3勝・消費3枚・贈り物9個',
  resultText.includes('勝利数：3 / 3周') &&
  resultText.includes('消費切符：3枚') &&
  resultText.includes('獲得贈り物：9個'), resultText);
check('結果: 贈り物画像グリッド表示',
  await page.locator('.gift-reward-cell').count() >= 1);
check('結果: 残りピンクの切符1枚',
  (await tid('quest-result-tickets').innerText()).includes('1枚') &&
  await pinkCount() === 1);
const afterAuto = await profile();
const gainedIds = Object.keys(afterAuto.giftInventory);
check('オート報酬はNのみ（既存制限と整合）',
  gainedIds.every(id =>
    ['gift-red-ribbon', 'gift-repair-thread'].includes(id)) &&
  Object.values(afterAuto.giftInventory).reduce((s, n) => s + n, 0) === 9,
  JSON.stringify(afterAuto.giftInventory));
check('統計が保存される（3戦3勝・消費3・贈り物9）',
  afterAuto.ticketPost.stats['gift-garden'].normal.wins === 3 &&
  afterAuto.ticketPost.stats['gift-garden'].normal.ticketsSpent === 3 &&
  afterAuto.ticketPost.stats['gift-garden'].normal.giftsGranted === 9);
await shot('quest-result-1600x900');

// 同じ条件で再挑戦（条件引継ぎ）
await tid('quest-result-retry').click();
await page.waitForSelector('[data-testid="quest-prep"]');
await sleep(300);
check('再挑戦: オート・3周の条件を引き継ぐ',
  await tid('quest-control-auto').evaluate(
    e => e.classList.contains('selected')) &&
  await tid('quest-runs-3').evaluate(e => e.classList.contains('selected')));
await tid('quest-prep-back').click(); await sleep(300);
await tid('back-station').click(); await sleep(500);
await page.waitForSelector('[data-testid="station-hub"]');

// --- 切符売り場「特別切符」 ---
await tid('facility-tickets').click();
await page.waitForSelector('[data-testid="ticket-office-stage"]');
await sleep(600);
await tid('ticket-area-routes').click();
await page.waitForSelector('[data-testid="special-ticket-pink"]');
await sleep(400);
const pinkRow = await tid('special-ticket-pink').innerText();
check('特別切符: ピンク実装済み表示（用途・所持1枚・購入可）',
  pinkRow.includes('ピンクの切符') && pinkRow.includes('贈り物の庭') &&
  pinkRow.includes('所持 1枚') &&
  await tid('special-ticket-buy-pink').isEnabled(), pinkRow);
for (const id of ['gold', 'curse', 'phantom', 'reverse', 'trial']) {
  const row = await tid(`special-ticket-${id}`).innerText();
  check(`特別切符 ${id} は未実装表示のまま`,
    row.includes('未実装') &&
    await tid(`special-ticket-buy-${id}`).isDisabled(), row);
}
await shot('special-tickets-1600x900');
await tid('special-ticket-buy-pink').click();
await sleep(600);
check('切符売り場で購入: 所持2枚',
  await pinkCount() === 2 &&
  (await tid('special-ticket-pink').innerText()).includes('所持 2枚'));
await tid('ticket-panel-close').click(); await sleep(300);
await tid('back-station').click(); await sleep(500);
await tid('facility-ticketpost').click();
await page.waitForSelector('[data-testid="quest-select"]');
await sleep(400);
check('切符ポストと切符売り場の所持数が一致（2枚）',
  await tid('quest-ticket-count').getAttribute('data-count') === '2');
await tid('back-station').click(); await sleep(500);

// --- 休憩室導線 → 出発準備 → 手動撤退 ---
await tid('facility-restroom').click();
await sleep(900);
await tid('bond-gift').click();
await page.waitForSelector('[data-testid="gift-panel"]');
await sleep(400);
check('贈り物メニューに「贈り物の庭へ」導線',
  await tid('gift-quest-link').count() === 1);
await shot('restroom-gift-link-1600x900');
await tid('gift-quest-link').click();
await page.waitForSelector('[data-testid="quest-prep"]');
await sleep(400);
check('休憩室から出発準備へ直接移動', true);
await tid('quest-control-manual').click(); await sleep(250);
await tid('quest-runs-1').click(); await sleep(250);
const pinkBeforeRetreat = await pinkCount();
await tid('quest-challenge').click();
await page.waitForSelector('[data-testid="quest-bar"]', { timeout: 15000 });
await sleep(600);
const mulligan = tid('mulligan-confirm');
if (await mulligan.count()) { await mulligan.click(); await sleep(600); }
await tid('quest-retreat').click(); await sleep(300);
await tid('quest-retreat').click();
await page.waitForSelector('[data-testid="quest-result"]', { timeout: 15000 });
await sleep(400);
const retreatText = await tid('quest-result-summary').innerText();
check('撤退: 消費なし・報酬なしで周回終了',
  retreatText.includes('消費切符：0枚') &&
  retreatText.includes('獲得贈り物：0個') &&
  await pinkCount() === pinkBeforeRetreat, retreatText);
await tid('quest-result-back').click(); await sleep(300);
await tid('back-station').click(); await sleep(500);

// --- スマホ横 844x390 ---
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
check('スマホ横: 切符ポスト表示',
  await tid('station-ticket-post').count() === 1);
await shot('station-844x390');
await tid('facility-ticketpost').click();
await page.waitForSelector('[data-testid="quest-select"]');
await sleep(500);
const mobile = await page.evaluate(() => {
  const panel = document.querySelector('.quest-panel')
    ?.getBoundingClientRect();
  return {
    panelInside: !!panel && panel.x >= 0 && panel.right <= 846 &&
      panel.y >= 0 && panel.bottom <= 392,
    noHScroll: document.documentElement.scrollWidth <= 846,
  };
});
check('スマホ横: クエスト選択パネルが画面内・横スクロールなし',
  mobile.panelInside && mobile.noHScroll, JSON.stringify(mobile));
check('スマホ横: 出発準備ボタン到達可能', await clickable('quest-to-prep'));
await shot('quest-select-844x390');
await tid('quest-to-prep').click();
await page.waitForSelector('[data-testid="quest-prep"]');
await sleep(400);
check('スマホ横: 挑戦ボタン到達可能', await clickable('quest-challenge'));
await shot('quest-prep-844x390');

check('コンソール/ページエラーなし', errors.length === 0,
  errors.slice(0, 5).join(' | '));
console.log(`\nPhase 09 browser checks: ${checks - failures}/${checks} passed`);
await browser.close();
process.exit(failures ? 1 : 0);
