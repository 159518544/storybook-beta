// Phase 16 ボスまで完全オート 実ブラウザ検証（assert型）
// 既存セーブで自動停止全ON（最終ボス前含む）→プリセットで全OFF保存→
// 強敵・中ボス・最終ボスまで停止せず完走。保存失敗ロールバック、
// 敗北時設定保持、スマホ横844×390も確認する。
// 最終ボス通過検出の安定化: 100ms間隔で visited/settled の両方を蓄積し、
// まとめ画面のクリア記録とオート履歴でも裏付ける
// （オートクリアは手動クリア数 countryProgress.clears を増やさない仕様）
// （Phase 09.2 の500msポーリングでは高速完走時に通過を見逃すことがあった）。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile, ensureDeckRoom, saveSavedDeck }
  from '../src/run/run.js';
import { COLLECTIBLE_CARDS } from '../src/data/cards.js';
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
  { path: join(root, `screenshots/phase16-${name}.png`) });
const profile = () => page.evaluate(() => window.__game.getProfile());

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
  // 検証安定化: 全収集カード所持3枚・Lv10＋限定UR中心デッキ
  // （ランダムシードでも最終ボスまで到達しやすい構成）
  for (const c of COLLECTIBLE_CARDS) {
    if (!p.unlockedCards.includes(c.cardId)) p.unlockedCards.push(c.cardId);
    p.ownedCardCounts[c.cardId] = 3;
    p.cardLevels[c.cardId] = 10;
  }
  saveSavedDeck(p, p.deckRoom.decks[0].deckId, { cards: {
    neu_l09: 3, toy_u20: 3, toy_u22: 3, toy_u19: 3, neu_l11: 3,
    neu_l07: 3, neu_l12: 3, toy_u21: 3, neu_l03: 1,
  } });
  p.leaderProgress.traveler.exp = 9999;
  p.leaderProgress['doll-girl'].exp = 9999;
  p.skip.tickets = 30;
  p.skip.firstGrantClaimed.toy.normal = true;
  p.auto.settings.speed = 'skip';
  p.auto.settings.stopOnDefeat = false; // 敗北時「続行する」を保持するか確認
  Object.assign(p.auto.settings.autoStops, {
    elite: true, midboss: true, finalboss: true,
    event: true, newCard: true,
  });
  return p;
}
async function seed() {
  await page.goto(base + '?debug=1&fast=1&fx=skip');
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(strongProfile()));
  await page.reload();
  await sleep(600);
  await page.waitForSelector('[data-testid="station-hub"]');
  await tid('facility-train').click();
  await page.waitForSelector('[data-testid="world-select"]');
  await sleep(400);
  await tid('auto-open').click();
  await page.waitForSelector('[data-testid="auto-setup"]');
  await sleep(400);
}

// ---------- 既存ONセーブ: 状態表示とプリセット ----------
await seed();
const setupBefore = await tid('auto-setup').innerText();
check('既存ON: 最終ボス前ONと状態表示が見える',
  setupBefore.includes('■ 最終ボス前') &&
  (await tid('auto-stop-status').innerText())
    .includes('自動停止: 強敵前・中ボス前・最終ボス前・イベント前・未入手カード獲得時で停止'),
  setupBefore.slice(0, 600));
check('プリセットボタン表示',
  (await tid('auto-full-preset').innerText())
    .includes('ボスまで完全オート（自動停止を全OFF）'));
await shot('auto-setup-before-1600x900');

// 保存失敗: プリセットがロールバックしONのまま
await page.evaluate(() => {
  window.__origSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
});
await tid('auto-full-preset').click();
await sleep(700);
check('保存失敗: 自動停止はONのまま・共通ダイアログ',
  (await profile()).auto.settings.autoStops.finalboss === true &&
  await tid('save-failure-dialog').count() === 1);
await page.evaluate(() => { localStorage.setItem = window.__origSetItem; });
await tid('save-failure-retry').click();
await sleep(600);
check('保存復旧: ダイアログ解消・未変更のまま設定画面',
  await tid('save-failure-dialog').count() === 0 &&
  (await profile()).auto.settings.autoStops.finalboss === true &&
  await tid('auto-full-preset').count() === 1);

// プリセット成功: 全OFF保存・敗北時設定保持・状態表示更新
await tid('auto-full-preset').click();
await sleep(600);
const profPreset = await profile();
check('プリセット: 自動停止全OFFが保存される',
  Object.values(profPreset.auto.settings.autoStops)
    .every(v => v === false),
  JSON.stringify(profPreset.auto.settings));
check('プリセット: 敗北時「続行する」・速度を保持',
  profPreset.auto.settings.stopOnDefeat === false &&
  profPreset.auto.settings.speed === 'skip');
const setupAfter = await tid('auto-setup').innerText();
check('プリセット後: 全項目OFF表示・完全オート状態表示',
  setupAfter.includes('□ 最終ボス前') &&
  (await tid('auto-stop-status').innerText())
    .includes('自動停止: なし（ボスまで完全オート）') &&
  (await tid('auto-stop-status').innerText()).includes('敗北時は「続行する」'),
  setupAfter.slice(0, 600));
await shot('auto-setup-full-1600x900');

// ---------- 完全オートで最終ボスまで完走 ----------
// 出発シードはランダムで敗北する場合があるため、まとめ画面の
// 「再挑戦する（オート）」で最大3回まで試行し、その全試行で
// 自動停止が起きないことと、少なくとも1回のクリアを確認する。
const autoRunsBefore = (await profile()).auto.stats?.autoRuns || 0;
await tid('auto-count-1').click(); await sleep(200);
let sawAutoStop = false, sawBarFull = false, attempts = 0;
const seenTypes = new Set();
async function pollToSummary() {
  await page.waitForSelector('[data-testid="auto-bar"]', { timeout: 10000 });
  for (let i = 0; i < 2400; i++) {
    const state = await page.evaluate(() => {
      const run = window.__game.getRun();
      const types = [];
      if (run) {
        const byId = new Map(run.map.layers.flat().map(n => [n.id, n.type]));
        for (const id of run.visited || []) types.push(byId.get(id));
        for (const rec of Object.values(run.settled || {}))
          types.push(rec.type);
        if (run.position) types.push(byId.get(run.position));
      }
      return {
        screen: window.__game.getScreen(),
        status: document.querySelector('[data-testid="auto-status"]')
          ?.textContent || '',
        stopStatus: document.querySelector(
          '[data-testid="auto-stop-status"]')?.textContent || '',
        types,
      };
    });
    if (state.status.includes('自動停止')) sawAutoStop = true;
    if (state.stopStatus.includes('ボスまで完全オート')) sawBarFull = true;
    for (const t of state.types) if (t) seenTypes.add(t);
    if (state.screen === 'auto') return;
    await sleep(100);
  }
}
await tid('auto-start').click();
attempts++;
await pollToSummary();
let summaryText = await tid('auto-summary').innerText();
while (!summaryText.includes('クリア 1回') && attempts < 3 &&
       await tid('retry').count() === 1) {
  await tid('retry').click();
  attempts++;
  await pollToSummary();
  summaryText = await tid('auto-summary').innerText();
}
console.log(`完全オート試行回数: ${attempts}`);
check('完全オート: 自動停止なしでまとめまで到達',
  !sawAutoStop && await tid('auto-summary').count() === 1);
check('完全オート: オートバーに完全オート状態表示', sawBarFull);
check('完全オート: 中ボス・最終ボスを通過',
  seenTypes.has('midboss') && seenTypes.has('finalboss'),
  [...seenTypes].join(','));
check('完全オート: クリア記録・オート履歴に記録',
  summaryText.includes('クリア 1回') &&
  summaryText.includes('完全オート') &&
  ((await profile()).auto.stats?.autoRuns || 0) ===
    autoRunsBefore + attempts &&
  ((await profile()).auto.stats?.autoClears || 0) >= 1,
  summaryText.slice(0, 300));
await shot('auto-summary-1600x900');
const profAfter = await profile();
check('帰還後も全OFF・敗北時設定保持',
  Object.values(profAfter.auto.settings.autoStops)
    .every(v => v === false) &&
  profAfter.auto.settings.stopOnDefeat === false);

// ---------- スマホ横844×390 ----------
await page.setViewportSize({ width: 844, height: 390 });
await seed();
const box = await tid('auto-full-preset').boundingBox();
check('スマホ横: プリセットボタンが画面内・到達可能',
  !!box && box.x >= 0 && box.x + box.width <= 846 &&
  await tid('auto-full-preset').isEnabled(),
  JSON.stringify(box));
await tid('auto-full-preset').click();
await sleep(600);
check('スマホ横: プリセットで全OFF・状態表示・横スクロールなし',
  Object.values((await profile()).auto.settings.autoStops)
    .every(v => v === false) &&
  (await tid('auto-stop-status').innerText())
    .includes('ボスまで完全オート') &&
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= 846));
await shot('auto-setup-full-844x390');

check('コンソール/ページエラーなし', errors.length === 0,
  errors.slice(0, 5).join(' | '));
console.log(`\nPhase 16 browser checks: ${checks - failures}/${checks} passed`);
await browser.close();
process.exit(failures ? 1 : 0);
