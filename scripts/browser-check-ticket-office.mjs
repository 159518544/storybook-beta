// 切符売り場・交換所・召喚（Phase 03.3E）実ブラウザ検証（assert型）
// 施設遷移・白輪郭・路線/特別切符ロック・交換所購入と二重購入防止・
// 記念切符・召喚演出/スキップ/再読み込み再抽選なし・2解像度・演出省略・出発
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  createProfile, serializeProfile, grantCards, recordLibraryEncounter,
  selectProfileLeader, ensureTicketOffice,
} from '../src/run/run.js';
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
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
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
const shot = async name => {
  await tid('ticket-office-stage').scrollIntoViewIfNeeded();
  await sleep(350);
  await tid('ticket-office-stage').screenshot({ path: root + 'screenshots/' + name });
};
const profile = () => page.evaluate(() => window.__game.getProfile());

function richProfile() {
  const dev = createProfile();
  grantCards(dev, ['toy_u01', 'toy_u02', 'toy_u03', 'toy_u04', 'toy_u05',
    'toy_u06', 'toy_u07', 'toy_s01', 'toy_s02', 'toy_s03']);
  dev.flags.midbossFirst = true;
  recordLibraryEncounter(dev, 'plush-guardian');
  grantCards(dev, ['toy_u08']);
  dev.unlockedLeaders.push('doll-girl');
  dev.unlockedLaws.push('endless-play');
  dev.flags.finalbossFirst = true;
  dev.flags.upperCountry = true;
  dev.countryProgress.toy.normal.clears = 1;
  dev.countryProgress.toy.normal.firstClear = true;
  recordLibraryEncounter(dev, 'forgotten-doll-girl');
  selectProfileLeader(dev, 'traveler');
  dev.coins = 1000;
  ensureTicketOffice(dev);
  dev.ticketOffice.tickets.summon = 12;
  return dev;
}
async function loadProfile(query = '?fx=normal') {
  await page.goto(base + query);
  await page.evaluate(json => {
    localStorage.setItem('storybook-phase02-profile', json);
    localStorage.removeItem('storybook-phase02-run');
    localStorage.removeItem('storybook-phase03-checkpoint'); // 03.3F: 旧形式読込を再現
  }, serializeProfile(richProfile()));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
  await tid('facility-tickets').click();
  await page.waitForSelector('[data-testid="ticket-office-stage"]');
  await sleep(600);
  await tid('ticket-office-stage').scrollIntoViewIfNeeded();
}

// A) 初期表示・施設配置・通貨
await loadProfile();
check('切符売り場背景と召喚機3部品・通貨表示', await page.evaluate(() => {
  const bg = document.querySelector('[data-testid="ticket-office-bg"]');
  return bg?.naturalWidth === 1672 &&
    !!document.querySelector('[data-testid="summon-machine-body"]') &&
    !!document.querySelector('[data-testid="summon-machine-ring"]') &&
    !!document.querySelector('[data-testid="summon-machine-core"]') &&
    document.querySelector('[data-testid="currency-gold"]')
      ?.textContent.includes('1000') &&
    document.querySelector('[data-testid="currency-summon-ticket"]')
      ?.textContent.includes('12');
}));
check('施設4領域が存在し通常時は輪郭なし', await page.evaluate(() => {
  const areas = document.querySelectorAll('.ticket-area');
  const poly = document.querySelector(
    '[data-testid="ticket-area-summon"] .ticket-area-poly');
  return areas.length === 4 &&
    getComputedStyle(poly).stroke === 'rgba(255, 255, 255, 0)';
}));
await page.hover('[data-testid="ticket-area-shop"]');
await sleep(300);
check('ホバーで白輪郭と施設名が表示される', await page.evaluate(() => {
  const area = document.querySelector('[data-testid="ticket-area-shop"]');
  const poly = area.querySelector('.ticket-area-poly');
  const label = area.querySelector('.ticket-area-label');
  return getComputedStyle(poly).stroke === 'rgb(255, 255, 255)' &&
    Number(getComputedStyle(label).opacity) > 0.9 &&
    label.textContent.includes('交換所');
}));
await page.mouse.move(10, 10);
await shot('114-ticket-office.png');

// B) 路線・特別切符
await tid('ticket-area-routes').click();
await page.waitForSelector('[data-testid="ticket-routes"]');
check('おもちゃの国は解放済み・未制作国はロック・特別切符は未実装',
  await page.evaluate(() => {
    const toy = document.querySelector('[data-testid="route-toy"]');
    const locked = document.querySelector(
      '[data-testid="route-locked-country-2"]');
    const gold = document.querySelector(
      '[data-testid="special-ticket-buy-gold"]');
    return toy.textContent.includes('解放済み') &&
      locked.textContent.includes('未制作') &&
      gold.disabled && gold.textContent.includes('未実装');
  }));
await shot('115-ticket-routes.png');
await tid('ticket-panel-close').click();

// C) 交換所（常設・更新・限定・二重購入防止）
await tid('ticket-area-shop').click();
await page.waitForSelector('[data-testid="ticket-shop"]');
const before = await profile();
await tid('shop-buy-perm-fragments').click();
await sleep(300);
let p = await profile();
check('常設商品購入で金貨と素材が一貫して増減',
  p.coins === before.coins - 10 && p.materials === before.materials + 20,
  `${before.coins}->${p.coins} ${before.materials}->${p.materials}`);
const rotatingId = await page.evaluate(() => {
  const el = document.querySelector('[data-testid^="shop-buy-rot-"]');
  return el?.dataset.testid.replace('shop-buy-', '');
});
await tid(`shop-buy-${rotatingId}`).click();
await sleep(300);
p = await profile();
const rotatingEntry = p.ticketOffice.shop.rotating
  .find(e => e.productId === rotatingId);
check('更新商品は購入済みになり再購入ボタンが無効',
  rotatingEntry?.purchased === true &&
  await tid(`shop-buy-${rotatingId}`).isDisabled());
const coinsBeforeLimited = p.coins;
await tid('shop-buy-limited-first-clear').click();
await sleep(300);
p = await profile();
check('限定商品（条件達成済み）を購入でき購入済みになる',
  p.coins === coinsBeforeLimited - 20 &&
  p.ticketOffice.shop.limitedPurchased.includes('limited-first-clear'));
check('限定カード枠は未制作で購入不可',
  await tid('shop-buy-limited-card-slot').isDisabled());
await shot('116-ticket-shop.png');
// 開き直しても更新商品は変わらない
const rotatingBefore = JSON.stringify(p.ticketOffice.shop.rotating);
await tid('ticket-panel-close').click();
await tid('ticket-area-shop').click();
await page.waitForSelector('[data-testid="ticket-shop"]');
p = await profile();
check('開き直しても更新商品は更新されない',
  JSON.stringify(p.ticketOffice.shop.rotating) === rotatingBefore &&
  p.ticketOffice.shop.refreshCount === 0);
await tid('ticket-panel-close').click();

// D) 記念切符
await tid('ticket-area-memorial').click();
await page.waitForSelector('[data-testid="ticket-memorial"]');
check('初回攻略の記念切符は入手済み・Hardはシルエット',
  await page.evaluate(() => {
    const got = document.querySelector(
      '[data-testid="memorial-memorial-toy-normal"]');
    const locked = document.querySelector(
      '[data-testid="memorial-memorial-toy-hard"]');
    return got.dataset.obtained === 'true' &&
      locked.dataset.obtained === 'false' &&
      locked.textContent.includes('？？？');
  }));
await tid('memorial-memorial-toy-hard').click();
await sleep(200);
check('記念切符選択で獲得条件が表示される',
  (await tid('memorial-detail').textContent()).includes('Hard'));
await shot('117-ticket-memorial.png');
await tid('ticket-panel-close').click();

// E) 召喚（購入・10回・演出・再読み込み再抽選なし・結果確認）
await tid('ticket-area-summon').click();
await page.waitForSelector('[data-testid="ticket-summon"]');
check('召喚情報（切符・ポイント・天井・確率仮値）が表示される',
  await page.evaluate(() => {
    const info = document.querySelector('[data-testid="summon-info"]');
    const panel = document.querySelector('[data-testid="ticket-summon"]');
    return info.textContent.includes('召喚切符 12枚') &&
      info.textContent.includes('天井まであと 80回') &&
      panel.textContent.includes('N 70%') &&
      panel.textContent.includes('課金機能はありません');
  }));
await shot('118-ticket-summon.png');
await tid('summon-run-10').click();
await page.waitForSelector('[data-testid="summon-fx"]');
await sleep(800);
check('召喚演出（線路背景・列車・召喚機・切符投入）が表示される',
  await page.evaluate(() =>
    !!document.querySelector('[data-testid="summon-train"]') &&
    !!document.querySelector('[data-testid="summon-insert-ticket"]') &&
    !!document.querySelector('[data-testid="summon-machine"]')));
await shot('119-ticket-summon-fx.png');
p = await profile();
const pendingIds = p.ticketOffice.summon.pending.results.map(r => r.cardId);
check('演出前に結果確定・切符消費・ポイント付与済み',
  pendingIds.length === 10 && p.ticketOffice.tickets.summon === 2 &&
  p.ticketOffice.exchangePoints.normal === 10);
// 演出中に再読み込みしても結果は変わらない
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(400);
await tid('facility-tickets').click();
await page.waitForSelector('[data-testid="ticket-office-stage"]');
await tid('ticket-area-summon').click();
await page.waitForSelector('[data-testid="summon-pending-show"]');
p = await profile();
check('再読み込み後も召喚結果は同一（再抽選・二重付与なし）',
  JSON.stringify(p.ticketOffice.summon.pending.results.map(r => r.cardId)) ===
    JSON.stringify(pendingIds) &&
  p.ticketOffice.tickets.summon === 2 &&
  p.ticketOffice.summon.banners.normal.totalCount === 10);
await tid('summon-pending-show').click();
await page.waitForSelector('[data-testid="summon-result"]');
check('召喚結果10枚が一覧表示される',
  await page.locator('[data-testid="summon-result-card"]').count() === 10);
await shot('120-ticket-summon-result.png');
await tid('summon-result-close').click();
await sleep(300);
p = await profile();
check('結果確認でpendingが消え履歴が残る',
  p.ticketOffice.summon.pending === null &&
  p.ticketOffice.summon.banners.normal.history.length === 1);
check('交換ポイント不足では指定交換できない',
  await page.evaluate(() =>
    document.querySelector('[data-testid^="summon-exchange-"]').disabled));
await tid('ticket-panel-close').click();

// F) 左下から境界駅へ戻り、出発できる
await tid('back-station').click();
await page.waitForSelector('[data-testid="station-stage"]');
check('左下から境界駅へ戻れる', true);
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]', { timeout: 8000 });
await sleep(500);
check('発着場の世界選択へ遷移できる', true);

// G) 1280x720・演出省略
await page.setViewportSize({ width: 1280, height: 720 });
await loadProfile('?fx=skip');
check('演出省略で静止表示になる', await page.evaluate(() =>
  document.querySelector('[data-testid="ticket-office-stage"]')
    .dataset.fxMode === 'still'));
await shot('121-ticket-office-1280.png');
check('コンソールエラーなし', errors.length === 0, errors.join(' | '));

await browser.close();
console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
