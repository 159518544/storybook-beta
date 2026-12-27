// Phase 06.1 オート攻略 実ブラウザ検証（assert型）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile, ensureDeckRoom } from '../src/run/run.js';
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
  ensureDeckRoom(p);
  p.skip.tickets = 30;
  p.skip.firstGrantClaimed.toy.normal = true;
  return p;
}
async function enterWorld(profile) {
  await page.goto(`${base}?debug=1&fx=skip`);
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(profile));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]'); await sleep(300);
  await tid('facility-train').click();
  await page.waitForSelector('[data-testid="world-select"]', { timeout: 5000 });
  await sleep(400);
}
const worldGeo = () => page.evaluate(() => {
  const stage = document.querySelector('.world-stage').getBoundingClientRect();
  const inside = r => r.left >= stage.left - 1 && r.right <= stage.right + 1 &&
    r.top >= stage.top - 1 && r.bottom <= stage.bottom + 1;
  const els = ['depart', 'auto-open', 'skip-open', 'back-station']
    .map(id => document.querySelector(`[data-testid="${id}"]`));
  return { inside: els.every(e => inside(e.getBoundingClientRect())),
    clipped: els.some(e => e.scrollWidth > e.clientWidth + 1),
    detail: els.map(e => { const r = e.getBoundingClientRect();
      return `${e.dataset.testid}:${Math.round(r.left)}-${Math.round(r.right)},${Math.round(r.top)}-${Math.round(r.bottom)}`; })
      .join(' ') + ` stage:${Math.round(stage.left)}-${Math.round(stage.right)},${Math.round(stage.top)}-${Math.round(stage.bottom)}` };
});

// --- 航路室3ボタン・設定画面 ---
await enterWorld(clearedProfile());
check('航路室に通常/オート/回想の3種類',
  (await tid('depart').innerText()).includes('通常攻略') &&
  (await tid('auto-open').innerText()).includes('オート攻略') &&
  await tid('auto-open').getAttribute('data-unlocked') === '1' &&
  (await tid('skip-open').innerText()).includes('回想の旅'));
for (const [w, h] of [[1920, 959], [1920, 1080], [1600, 900], [1280, 720], [844, 390]]) {
  await page.setViewportSize({ width: w, height: h }); await sleep(300);
  const g = await worldGeo();
  check(`航路室3ボタン ${w}x${h} 枠内・文字切れなし`, g.inside && !g.clipped, g.detail);
}
await page.setViewportSize({ width: 1600, height: 900 }); await sleep(300);
await page.screenshot({ path: join(root, 'screenshots', 'phase061-world-1600x900.png') });
await tid('auto-open').click(); await sleep(350);
const setupText = await tid('auto-setup').innerText();
check('設定画面: 国・難易度・デッキ・方針・速度・周回・自動停止・報酬制限',
  setupText.includes('おもちゃの国') && setupText.includes('Normal') &&
  setupText.includes('安全重視') && setupText.includes('演出完全省略') &&
  setupText.includes('10周') && setupText.includes('最終ボス前') &&
  setupText.includes('SR・UR・限定・星座・切符なし'), setupText);
await tid('auto-stage').screenshot(
  { path: join(root, 'screenshots', 'phase061-setup-1600x900.png') });
await tid('auto-policy-safe').click(); await sleep(150);
await tid('auto-speed-choice-normal').click(); await sleep(150);
await tid('auto-count-1').click(); await sleep(150);
await tid('auto-stop-finalboss').click(); await sleep(150);
await tid('auto-stop-event').click(); await sleep(150);
const ticketsBefore = await page.evaluate(() => window.__game.getProfile().skip.tickets);
await tid('auto-start').click();
await page.waitForSelector('[data-testid="auto-bar"]', { timeout: 5000 });
await sleep(500);
let auto = await page.evaluate(() => window.__game.getAutoState());
check('オート出発: AUTO攻略中・完全オート表示',
  auto.driving && auto.control.mode === 'auto' &&
  (await tid('auto-status').innerText()).includes('AUTO'),
  JSON.stringify(auto));

// 一時停止→再開
if (await tid('auto-pause').count()) {
  await tid('auto-pause').click(); await sleep(300);
  auto = await page.evaluate(() => window.__game.getAutoState());
  check('一時停止で駆動停止', !auto.driving && auto.session.paused);
  await tid('auto-resume').click(); await sleep(300);
  auto = await page.evaluate(() => window.__game.getAutoState());
  check('再開で駆動再開', auto.driving);
  await tid('auto-speed').selectOption('skip'); await sleep(300);
} else check('一時停止ボタン存在', false);

// 自動停止 or まとめまで待つ（最大180秒）
let stoppedOrDone = false;
for (let i = 0; i < 360; i++) {
  const state = await page.evaluate(() => ({
    screen: window.__game.getScreen(),
    auto: window.__game.getAutoState(),
    status: document.querySelector('[data-testid="auto-status"]')?.textContent || '',
  }));
  if (state.screen === 'auto' || state.status.includes('自動停止')) {
    stoppedOrDone = true;
    console.log('  reached:', state.screen, state.status);
    break;
  }
  await sleep(500);
}
check('自動停止またはまとめへ到達', stoppedOrDone);
await page.screenshot({ path: join(root, 'screenshots', 'phase061-running-1600x900.png') });
if (await tid('auto-toggle').count() &&
    (await tid('auto-status').innerText()).includes('自動停止')) {
  await tid('auto-toggle').click(); await sleep(400);
  auto = await page.evaluate(() => window.__game.getAutoState());
  check('自動停止からAUTO再開', auto.driving, JSON.stringify(auto));
  for (let i = 0; i < 360; i++) {
    const screen = await page.evaluate(() => window.__game.getScreen());
    if (screen === 'auto') break;
    await sleep(500);
  }
}
check('まとめ画面表示', await tid('auto-summary').count() === 1,
  await page.evaluate(() => window.__game.getScreen()));
if (await tid('auto-summary').count()) {
  const summary = await tid('auto-summary').innerText();
  check('まとめ: 周回・報酬・N/Rのみ表示',
    summary.includes('完了周回') && summary.includes('SR・UR・限定なし'), summary);
  await tid('auto-stage').screenshot(
    { path: join(root, 'screenshots', 'phase061-summary-1600x900.png') });
}
let prof = await page.evaluate(() => window.__game.getProfile());
check('統計分離: autoRuns記録・切符/手動クリア不変',
  prof.auto.stats.autoRuns + prof.auto.stats.mixedRuns >= 1 &&
  prof.skip.tickets === ticketsBefore &&
  prof.countryProgress.toy.normal.clears === 1,
  JSON.stringify(prof.auto.stats));

// --- 手動出発→初回切替通知→併用→解除 ---
await enterWorld(clearedProfile());
await tid('depart').click();
await page.waitForSelector('[data-testid="auto-bar"]', { timeout: 5000 });
await sleep(400);
await tid('auto-toggle').click(); await sleep(300);
check('初回切替で切符条件の通知（まだ手動）',
  (await tid('auto-toggle').innerText()).includes('再クリック') &&
  (await page.evaluate(() => window.__game.getRun().control.mode)) === 'manual');
await tid('auto-toggle').click(); await sleep(600);
auto = await page.evaluate(() => window.__game.getAutoState());
check('再クリックでAUTO開始・併用分類',
  auto.driving && auto.control.usedAuto &&
  (await tid('auto-class').innerText()).includes('併用'), JSON.stringify(auto));
await page.screenshot({ path: join(root, 'screenshots', 'phase061-map-auto-1600x900.png') });
// 戦闘画面のAUTOボタン確認（戦闘に入るまで待つ）
for (let i = 0; i < 120; i++) {
  const screen = await page.evaluate(() => window.__game.getScreen());
  if (screen === 'battle') break;
  await sleep(500);
}
check('戦闘画面にAUTOバー', await page.evaluate(() =>
  window.__game.getScreen()) === 'battle' && await tid('auto-bar').count() >= 1);
await page.screenshot({ path: join(root, 'screenshots', 'phase061-battle-auto-1600x900.png') });
await tid('auto-toggle').first().click(); await sleep(400);
auto = await page.evaluate(() => window.__game.getAutoState());
check('戦闘途中解除: 手動復帰・履歴保持・予約処理なし',
  !auto.driving && auto.control.mode === 'manual' && auto.control.usedAuto,
  JSON.stringify(auto));
const battleBefore = await page.evaluate(() => window.__game.getBattle());
await sleep(1500);
const battleAfter = await page.evaluate(() => window.__game.getBattle());
check('解除後にAI行動が追加実行されない（敵ターン中を除く）',
  battleBefore.current === 1 || JSON.stringify(battleBefore.handCount) ===
    JSON.stringify(battleAfter.handCount));

// --- 再読み込みで勝手に再開しない ---
await tid('auto-toggle').first().click(); await sleep(500);
await page.reload(); await sleep(800);
auto = await page.evaluate(() => window.__game.getAutoState());
check('再読み込み後: 自動再開なし・履歴保持',
  !auto.driving && auto.control?.mode === 'manual' && auto.control?.usedAuto,
  JSON.stringify(auto));

// --- 未解放 ---
await enterWorld(createProfile());
check('未解放表示', (await tid('auto-open').innerText()).includes('未解放'));
await tid('auto-open').click(); await sleep(300);
check('未解放は開始ボタン無効＋条件表示',
  await tid('auto-start').isDisabled() &&
  (await tid('auto-setup').innerText()).includes('手動で1回クリア'));

// --- スマホ横 設定画面 ---
await page.setViewportSize({ width: 844, height: 390 }); await sleep(350);
const geo = await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="auto-stage"]').getBoundingClientRect();
  const panel = document.querySelector('[data-testid="auto-panel"]').getBoundingClientRect();
  return { inside: panel.left >= stage.left - 1 && panel.right <= stage.right + 1 &&
      panel.top >= stage.top - 1 && panel.bottom <= stage.bottom + 1,
    overflowX: document.documentElement.scrollWidth > innerWidth + 1 };
});
check('スマホ横844x390 設定パネル枠内・横はみ出しなし', geo.inside && !geo.overflowX,
  JSON.stringify(geo));
await tid('auto-stage').screenshot(
  { path: join(root, 'screenshots', 'phase061-setup-844x390.png') });

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
