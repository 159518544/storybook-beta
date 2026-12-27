// Phase 10 おもちゃの国限定召喚＋新規限定カード7種 実ブラウザ検証（assert型）
// 召喚画面切替・バナー・提供割合・1回/10回結果・チケット不足・
// 戦闘での新規カード使用・リーダー付与表示・スマホ横844x390
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, grantCards, ensureTicketOffice,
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
  { path: join(root, `screenshots/phase10-${name}.png`) });
const profile = () => page.evaluate(() => window.__game.getProfile());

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

// --- A) 召喚画面: 切替・バナー・提供割合 ---
await loadSummon(25);
check('召喚タブ: 通常/無属性限定/おもちゃ限定の3種（未開催タブなし）',
  await tid('summon-banner-normal').count() === 1 &&
  await tid('summon-banner-limited-neutral').count() === 1 &&
  await tid('summon-banner-limited-toy').count() === 1 &&
  await tid('summon-banner-limited-card').count() === 0);
await tid('summon-banner-limited-toy').click();
await sleep(500);
check('限定バナー: 終わらない人形劇・UR1% SR3%・限定7種類',
  await tid('summon-banner-art').count() === 1 &&
  (await tid('summon-banner-art').innerText()).includes('終わらない人形劇') &&
  (await tid('summon-banner-art').innerText()).includes('UR 1%') &&
  (await tid('summon-banner-art').innerText()).includes('限定カード7種類'));
check('限定バナー: UR4種のカード絵が表示される',
  await page.locator('[data-testid^="summon-banner-card-"]').count() === 4 &&
  await page.evaluate(() =>
    [...document.querySelectorAll('.summon-banner-img')]
      .every(img => img.naturalWidth > 0)));
const info = await tid('summon-info').innerText();
check('限定情報: チケット共通25枚・天井なし', info.includes('25') &&
  info.includes('天井なし'), info);
await shot('summon-limited');
// バナーカード詳細
await tid('summon-banner-card-toy_u20').click();
await sleep(500);
check('バナーカード詳細: ノクスの正式説明',
  (await page.evaluate(() => document.body.innerText))
    .includes('原初の傀儡・ノクス'));
await tid('card-detail-pop-close').click();
await sleep(300);
// 提供割合
await tid('summon-rates-btn').click();
await sleep(500);
check('提供割合: 24種の個別率行', await tid('summon-rates').count() === 1 &&
  await page.locator('[data-testid="summon-rate-row"]').count() === 24);
const ratesText = await tid('summon-rates').innerText();
check('提供割合: SR各1.00%・UR各0.25%・確定枠なし注記',
  ratesText.includes('1.00%') && ratesText.includes('0.25%') &&
  ratesText.includes('確定枠はありません'), ratesText.slice(0, 200));
await shot('summon-rates');
await tid('summon-rates-btn').click();
await sleep(400);
check('排出カード一覧: 24種・交換ボタンなし',
  await page.locator('[data-testid="summon-pool"] > *').count() >= 24 &&
  await page.locator('[data-testid^="summon-exchange-"]').count() === 0);

// --- B) 1回/10回召喚 ---
await tid('summon-run-1').click();
await page.waitForSelector('[data-testid="summon-result"]', { timeout: 15000 });
await sleep(600);
check('1回召喚: 結果1枚・チケット24枚',
  await page.locator('[data-testid="summon-result-card"]').count() === 1 &&
  (await profile()).ticketOffice.tickets.summon === 24);
await shot('summon-result-1');
await tid('summon-result-close').click();
await sleep(500);
await tid('summon-run-10').click();
await page.waitForSelector('[data-testid="summon-result"]', { timeout: 15000 });
await sleep(600);
const p10 = await profile();
check('10回召喚: 結果10枚・チケット14枚・ポイント0・天井カウンタ0',
  await page.locator('[data-testid="summon-result-card"]').count() === 10 &&
  p10.ticketOffice.tickets.summon === 14 &&
  p10.ticketOffice.exchangePoints['limited-toy'] === 0 &&
  p10.ticketOffice.summon.banners['limited-toy'].pityCounter === 0 &&
  p10.ticketOffice.summon.banners['limited-toy'].totalCount === 11);
check('10回結果: NEW表示または入手ラベルがある',
  (await tid('summon-result').innerText()).length > 0 &&
  await page.locator('[data-testid="summon-result-card"] img').count() >= 10);
await shot('summon-result-10');
await tid('summon-result-close').click();
await sleep(500);

// --- C) チケット不足 ---
await loadSummon(0);
await tid('summon-banner-limited-toy').click();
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

// --- D) 戦闘: 限定7種の使用 ---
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
async function scenario() {
  const t = tid('debug-drawer-toggle'), drawer = tid('debug-drawer');
  const isOpen = async () => await drawer.count() &&
    await drawer.evaluate(d => d.open);
  if (await t.count() && !(await isOpen())) await t.click();
  await sleep(200);
  await tid('debug-scenario-phase10-limited').click(); await sleep(500);
  if (await t.count() && await isOpen()) await t.click();
  await sleep(250);
}
const handIds = () => page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="hand-card"]')]
    .map(e => e.dataset.cardId));
const logText = () => page.evaluate(() =>
  document.querySelector('#log')?.textContent || '');
const playHand = async id => {
  await page.locator(`[data-testid="hand-card"][data-card-id="${id}"]`)
    .first().click();
  await sleep(900);
};
await seedBattle();
await scenario();
const initialHand = await handIds();
check('戦闘局面: 手札に限定7種',
  ['toy_s10', 'toy_u18', 'toy_u19', 'toy_u20', 'toy_u21', 'toy_u22', 'toy_s11']
    .every(id => initialHand.includes(id)), JSON.stringify(initialHand));
await shot('battle-hand');
// 終幕: リーダー付与チップ
await playHand('toy_u18');
check('終幕: リーダー付与チップ＋ログ',
  await tid('ally-leader-aura').count() >= 1 &&
  (await logText()).includes('永続効果が付与された'));
await shot('battle-aura');
// カウントダウン: 継続ダメージ付与
await scenario();
await playHand('toy_s11');
const chipText = await tid('ally-leader-aura').first().innerText()
  .catch(() => '');
check('カウントダウン: 継続ダメージ付与チップ＋全体ダメージログ',
  await tid('ally-leader-aura').count() >= 1 &&
  chipText.includes('継続') &&
  (await logText()).includes('敵ユニット全体に5ダメージ'),
  `chip=${chipText} log=${(await logText()).slice(-300)}`);
const hpBefore = await page.evaluate(() => window.__game.getBattle().hp[1]);
await tid('end-turn').click();
await sleep(3000);
check('カウントダウン: 敵ターン開始時に継続ダメージ発動ログ',
  (await logText()).includes('終演へのカウントダウン') &&
  (await page.evaluate(() => window.__game.getBattle().hp[1])) <= hpBefore - 2);
// レクイエム: 防壁貫通でリーダー攻撃＋全体3ダメージ
await scenario();
await playHand('toy_u22');
check('レクイエム: 疾走・防壁貫通バッジ',
  await page.evaluate(() => {
    const u = document.querySelector(
      '[data-testid="ally-unit"][data-card-id="toy_u22"]');
    return !!u && !!u.querySelector('[data-state="疾走"]') &&
      !!u.querySelector('[data-state="防壁貫通"]');
  }));
const hpReq = await page.evaluate(() => window.__game.getBattle().hp[1]);
await page.locator('[data-testid="ally-unit"][data-card-id="toy_u22"]')
  .first().click();
await sleep(400);
await tid('enemy-leader').first().click();
await sleep(1200);
check('レクイエム: 防壁越しにリーダー攻撃＋攻撃時効果ログ',
  (await page.evaluate(() => window.__game.getBattle().hp[1])) === hpReq - 5 &&
  (await logText()).includes('攻撃時効果が発動'));
await shot('battle-requiem');
// ほどかれた運命: 2段階対象
await scenario();
const handBefore = (await handIds()).length;
await playHand('toy_s10');
const prompt = await page.evaluate(() => document.querySelector('#message')?.textContent || '');
check('ほどかれた運命: 1/2プロンプト', prompt.includes('ほどかれた運命（1/2）'), prompt.slice(0,400));
await page.locator('[data-testid="ally-unit"][data-card-id="neu_u01"]')
  .first().click();
await sleep(400);
check('ほどかれた運命: 2/2プロンプト',
  (await page.evaluate(() =>
    document.querySelector('#message')?.textContent || ''))
    .includes('ほどかれた運命（2/2）'));
await page.locator('[data-testid="enemy-unit"][data-card-id="neu_u02"]')
  .first().click();
await sleep(1200);
check('ほどかれた運命: 両破壊＋2ドロー（手札+1）',
  (await handIds()).length === handBefore + 1 &&
  await page.locator('[data-testid="ally-unit"][data-card-id="neu_u01"]')
    .count() === 0);
// 騎兵: 常時付与で味方が疾走
await scenario();
await playHand('toy_u21');
check('騎兵: ほかの味方に疾走バッジ',
  await page.evaluate(() => {
    const u = document.querySelector(
      '[data-testid="ally-unit"][data-card-id="neu_u01"]');
    return !!u?.querySelector('[data-state="疾走"]');
  }));
// 永遠の人形劇: 盤面充填
await scenario();
await playHand('toy_u19');
check('永遠の人形劇: 盤面5体・小型人形に疾走バッジ',
  await page.locator('[data-testid="ally-unit"]').count() === 5 &&
  await page.evaluate(() =>
    [...document.querySelectorAll(
      '[data-testid="ally-unit"][data-card-id="toy_t01"]')]
      .every(u => u.querySelector('[data-state="疾走"]'))));
await shot('battle-eternal');
// ノクス: 覚醒（破壊10で攻撃10・疾走・敵全体破壊）
await scenario();
await playHand('toy_u20');
check('ノクス: 攻撃力10・疾走・敵盤面一掃',
  await page.evaluate(() => {
    const u = document.querySelector(
      '[data-testid="ally-unit"][data-card-id="toy_u20"]');
    return !!u && u.textContent.includes('⚔10') &&
      !!u.querySelector('[data-state="疾走"]');
  }) &&
  await page.locator('[data-testid="enemy-unit"]').count() === 0);
await shot('battle-nox');
// スマホ横: 戦闘画面のはみ出しなし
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
