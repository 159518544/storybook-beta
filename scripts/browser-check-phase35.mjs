// Phase 35 ターン終了時出現順・AIデッキ除外 実ブラウザ簡易検証（assert型）
// 編成（魔法46種・新規カード詳細）／工房／戦闘立ち絵／スマホ横844x390／通常版分離。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile, ensureTicketOffice }
  from '../src/run/run.js';
import { COLLECTIBLE_CARDS } from '../src/data/cards.js';
import { createDevProfile, buildCustomBattleState } from '../src/dev/dev-core.js';
import { MAGIC_ENEMIES } from '../src/data/enemies.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs'], { stdio: 'inherit' });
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
  { path: join(root, `screenshots/phase35-${name}.png`) });
const ownedIds = () => page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="deck-owned-card"]')]
    .map(e => e.dataset.cardId));

await page.goto(base);
await sleep(800);
const titleText = await page.locator('body').innerText();
check('通常版タイトル・Phase 35表示',
  titleText.includes('境界列車と幻想の絵本') &&
  titleText.includes('Phase 35'), titleText.slice(0, 200));
check('通常版に検証ロジックなし',
  !/storybook-dev11|__sbDev/.test(readFileSync(root + 'index.html', 'utf8')));

const p = createProfile();
p.coins = 9999;
p.flags.midbossFirst = true;
p.unlockedCards = COLLECTIBLE_CARDS.map(c => c.cardId);
p.ownedCardCounts = Object.fromEntries(
  COLLECTIBLE_CARDS.map(c => [c.cardId, 3]));
ensureTicketOffice(p);
await page.goto(base + '?fast=1');
await page.evaluate(json => {
  localStorage.clear();
  localStorage.setItem('storybook-phase02-profile', json);
}, serializeProfile(p));
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(500);
if (await tid('consent-deny').count()) {
  await tid('consent-deny').click(); await sleep(300);
}
await tid('facility-carriage').click(); await sleep(700);
await tid('deck-menu-edit').click(); await sleep(900);
await tid('deck-filter-faction').selectOption('magic');
await sleep(600);
let ids = await ownedIds();
check('編成: 魔法フィルターで魔法46種のみ表示',
  ids.length === 46 && ids.every(id => id.startsWith('mgc_')),
  `${ids.length}`);
check('編成: 守護騎士含む新規3種が手動編成に表示される',
  ['mgc_sr13','mgc_r13','mgc_r14']
    .every(id => ids.includes(id)));
check('編成: 生成専用は表示されない', !ids.includes('mgc_t07'));
await shot('deck-filter-magic');

// 新規カード詳細（魔力の連弾）
await page.locator(
  '[data-testid="deck-owned-card"][data-card-id="mgc_sr13"]').click();
await sleep(700);
let body = await page.locator('body').innerText();
check('詳細: 魔力の連弾の名称・効果表示',
  body.includes('魔力の連弾') && body.includes('召喚順'));
await shot('card-detail-sr13');
await page.keyboard.press('Escape'); await sleep(400);

// 工房
await page.goto(base + '?fast=1');
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(500);
await tid('facility-carriage').click(); await sleep(700);
await tid('deck-menu-edit').click(); await sleep(900);
await tid('deck-to-workshop').click(); await sleep(900);
await tid('workshop-filter-faction').selectOption('magic');
await sleep(700);
const wsIds = await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="workshop-list"] [data-card-id]')]
    .map(e => e.dataset.cardId));
check('工房: 魔法46種のみ表示',
  new Set(wsIds).size === 46 && wsIds.every(id => id.startsWith('mgc_')),
  `${wsIds.length}`);
await shot('workshop-filter-magic');

// スマホ横
await page.goto(base + '?fast=1');
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(500);
await tid('facility-carriage').click(); await sleep(700);
await tid('deck-menu-edit').click(); await sleep(900);
await page.setViewportSize({ width: 844, height: 390 });
await sleep(600);
await tid('deck-filter-faction').selectOption('magic');
await sleep(600);
ids = await ownedIds();
check('スマホ横844x390: 魔法46種・横スクロールなし',
  ids.length === 46 && await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 2),
  `${ids.length}`);
await shot('deck-filter-magic-mobile');

// 戦闘立ち絵（検証版へカスタム戦闘状態を注入）
await page.setViewportSize({ width: 1600, height: 900 });
const devProfile = createDevProfile('rich');
const enemy = MAGIC_ENEMIES[0];
const battleState = buildCustomBattleState(devProfile, enemy.enemyId, {
  leaderId: 'magic-girl', leaderLevel: 30,
  player: { hand: ['mgc_sr13'],
    deck: Array(20).fill('mgc_n01'), board: ['mgc_r13', 'mgc_r14'],
    graveyard: [], destroyed: 0 },
  enemy: { hand: [], deck: Array(20).fill('mgc_n02'),
    board: ['mgc_n02'], graveyard: [], destroyed: 0 },
  magic: { player: { power: 5, chain: 0 } }, seed: 35 });
await page.goto('file://' + root + 'dev.html?fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await sleep(1000);
await page.evaluate(([state, foe]) => {
  window.__sbDev.setBattleState(state, foe);
}, [battleState, enemy]);
await sleep(1000);
const unitImgs = await page.evaluate(() =>
  [...document.querySelectorAll('img')].map(i => i.getAttribute('src') || ''));
check('戦闘: 新規フォロワー立ち絵2種が表示される',
  unitImgs.some(src => src.includes('mgc_r13')) &&
  unitImgs.some(src => src.includes('mgc_r14')),
  unitImgs.filter(src => src.includes('mgc_')).join(','));
const battleText = await page.locator('body').innerText();
check('戦闘: 魔力の連弾が手札に表示される', battleText.includes('魔力の連弾'));
await shot('battle-standees');

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
