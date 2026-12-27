// Phase 06 回想の旅 実ブラウザ検証（assert型）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, ensureDeckRoom,
} from '../src/run/run.js';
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
page.on('console', m => { if (m.type() === 'error' &&
  !/fonts\.|net::|Failed to load resource/.test(m.text())) errors.push(m.text()); });
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => tid('skip-stage').screenshot(
  { path: join(root, 'screenshots', name) });

function clearedProfile(tickets = 30) {
  const p = createProfile();
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.library.encounteredEnemies = ['plush-guardian', 'forgotten-doll-girl'];
  ensureDeckRoom(p);
  p.skip.tickets = tickets;
  p.skip.firstGrantClaimed.toy.normal = true;
  return p;
}
async function enterWorld(profile, fx = 'skip') {
  await page.goto(`${base}?debug=1&fx=${fx}`);
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(profile));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]'); await sleep(300);
  await tid('facility-train').click();
  await page.waitForSelector('[data-testid="world-select"]', { timeout: 5000 });
  await sleep(400);
}
const geoCheck = () => page.evaluate(() => {
  const stage = document.querySelector('[data-testid="skip-stage"]')
    .getBoundingClientRect();
  const panel = document.querySelector('[data-testid="skip-panel"]')
    .getBoundingClientRect();
  const btns = [...document.querySelectorAll('.skip-panel button')]
    .map(e => e.getBoundingClientRect());
  const inside = r => r.left >= stage.left - 1 && r.right <= stage.right + 1 &&
    r.top >= stage.top - 1 && r.bottom <= stage.bottom + 1;
  return { panelInside: inside(panel), btnsInside: btns.every(inside),
    scrollY: document.documentElement.scrollHeight >
      document.documentElement.clientHeight + 2,
    overflowX: document.documentElement.scrollWidth > innerWidth + 1 };
});

// --- 解放済み: 設定→10周実行→演出→結果→もう一度→戻る ---
await enterWorld(clearedProfile(30), 'normal');
check('航路室に通常攻略と回想の旅（切符30枚）',
  (await tid('depart').innerText()).includes('通常攻略') &&
  (await tid('skip-open').innerText()).includes('回想の旅') &&
  (await tid('skip-open').innerText()).includes('30枚') &&
  await tid('skip-open').getAttribute('data-unlocked') === '1');
// 緊急修正回帰: 航路室の出発2ボタンが全解像度でステージ枠内に収まる
const worldGeoCheck = () => page.evaluate(() => {
  const stage = document.querySelector('.world-stage').getBoundingClientRect();
  const inside = r => r.left >= stage.left - 1 && r.right <= stage.right + 1 &&
    r.top >= stage.top - 1 && r.bottom <= stage.bottom + 1;
  const els = ['depart', 'skip-open', 'back-station']
    .map(id => document.querySelector(`[data-testid="${id}"]`));
  const tickets = [...document.querySelectorAll('.world-ticket')];
  return { btnsInside: els.every(e => inside(e.getBoundingClientRect())),
    ticketsInside: tickets.every(e => inside(e.getBoundingClientRect())),
    textClipped: els.some(e => e.scrollWidth > e.clientWidth + 1),
    detail: els.map(e => { const r = e.getBoundingClientRect();
      return `${e.dataset.testid}:${Math.round(r.left)}-${Math.round(r.right)}`; })
      .join(' ') + ` stage:${Math.round(stage.left)}-${Math.round(stage.right)}` };
});
for (const [w, h] of [[1920, 959], [1920, 1080], [1600, 900], [1280, 720], [844, 390]]) {
  await page.setViewportSize({ width: w, height: h });
  await sleep(350);
  const wg = await worldGeoCheck();
  check(`航路室ボタン ${w}x${h} 枠内・文字切れなし`,
    wg.btnsInside && wg.ticketsInside && !wg.textClipped, wg.detail);
}
await page.setViewportSize({ width: 1600, height: 900 }); await sleep(350);
await tid('skip-open').click(); await sleep(350);
check('設定画面: 対象・切符・必要数・固定報酬・抽選確率',
  await tid('skip-setup').count() === 1 &&
  (await tid('skip-tickets').innerText()) === '30枚' &&
  (await tid('skip-need').innerText()) === '1枚' &&
  (await tid('skip-fixed-reward').innerText()).includes('金貨 +6') &&
  (await tid('skip-setup').innerText()).includes('N 35%'));
let geo = await geoCheck();
check('設定画面 1600x900 はみ出し・縦スクロールなし',
  geo.panelInside && geo.btnsInside && !geo.scrollY && !geo.overflowX,
  JSON.stringify(geo));
await shot('phase06-setup-1600x900.png');
await tid('skip-count-10').click(); await sleep(250);
check('10周選択で必要10枚・消費後20枚・固定報酬10倍',
  (await tid('skip-need').innerText()) === '10枚' &&
  (await tid('skip-after').innerText()) === '20枚' &&
  (await tid('skip-fixed-reward').innerText()).includes('金貨 +60'));
await tid('skip-leader-doll-girl').click(); await sleep(250);
const coinsBefore = await page.evaluate(() =>
  window.__game.getProfile().coins);
await tid('skip-execute').click(); await sleep(450);
check('演出表示（ページめくり）', await tid('skip-fx').count() === 1);
await shot('phase06-fx-1600x900.png');
// 演出中の連打・Escで二重実行しない
await page.keyboard.press('Escape'); await sleep(200);
check('演出中Escで画面が壊れない', await tid('skip-fx').count() === 1);
await page.waitForSelector('[data-testid="skip-result"]', { timeout: 4000 });
await sleep(300);
const resultText = await tid('skip-result').innerText();
check('結果画面: 周回数・消費・報酬・残り切符',
  resultText.includes('10周') && resultText.includes('金貨') &&
  resultText.includes('+60') &&
  (await tid('skip-tickets-remaining').innerText()).includes('20枚'), resultText);
await shot('phase06-result-1600x900.png');
let prof = await page.evaluate(() => window.__game.getProfile());
check('確定済み: 切符20枚・金貨+60・累計10周・通常統計不変',
  prof.skip.tickets === 20 && prof.coins === coinsBefore + 60 &&
  prof.skip.totalRuns === 10 &&
  prof.countryProgress.toy.normal.clears === 1 &&
  prof.countryProgress.toy.normal.battlesWon === 0,
  JSON.stringify(prof.skip));
// 再読み込みで二重付与なし
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]'); await sleep(350);
prof = await page.evaluate(() => window.__game.getProfile());
check('再読み込み後も切符・累計が不変（二重付与なし）',
  prof.skip.tickets === 20 && prof.skip.totalRuns === 10 &&
  prof.coins === coinsBefore + 60);
// もう一度→設定へ戻り、Escで航路室へ
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]'); await sleep(400);
await tid('skip-open').click(); await sleep(300);
await tid('skip-count-1').click(); await sleep(200);
await tid('skip-execute').click();
await page.waitForSelector('[data-testid="skip-result"]', { timeout: 5000 });
await tid('skip-back').click(); await sleep(300);
check('戻るで航路室へ戻る', await tid('world-select').count() === 1);
await tid('skip-open').click(); await sleep(300);
check('再入場で切符19枚', (await tid('skip-tickets').innerText()) === '19枚');
await page.keyboard.press('Escape'); await sleep(350);
check('Escで航路室へ戻る', await tid('world-select').count() === 1);

// --- 未解放: 実行不可で理由表示 ---
await enterWorld(createProfile());
check('未解放表示', (await tid('skip-open').innerText()).includes('未解放') &&
  await tid('skip-open').getAttribute('data-unlocked') === '0');
await tid('skip-open').click(); await sleep(300);
check('未解放は実行ボタン無効＋解放条件表示',
  await tid('skip-execute').isDisabled() &&
  (await tid('skip-setup').innerText()).includes('手動で1回クリア'));

// --- 切符不足: 不足数表示・実行不可 ---
await enterWorld(clearedProfile(2));
await tid('skip-open').click(); await sleep(300);
await tid('skip-count-3').click(); await sleep(250);
check('切符不足は実行不可＋不足数表示',
  await tid('skip-execute').isDisabled() &&
  (await tid('skip-setup').innerText()).includes('1枚不足'));
check('切符不足時の消費後所持数は負数でなく0枚＋不足枚数',
  (await tid('skip-after').innerText()) === '0枚（1枚不足）',
  await tid('skip-after').innerText());

// --- 4解像度 ---
for (const [w, h] of [[1920, 1080], [1600, 900], [1280, 720], [844, 390]]) {
  await page.setViewportSize({ width: w, height: h });
  await sleep(350);
  geo = await geoCheck();
  check(`設定画面 ${w}x${h} はみ出し・縦スクロールなし`,
    geo.panelInside && geo.btnsInside && !geo.scrollY && !geo.overflowX,
    JSON.stringify(geo));
  await shot(`phase06-res-${w}x${h}.png`);
}
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase06 browser: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
