// Phase 47 ガチャ演出「幻想の絵本」開帳 実ブラウザ検証（assert型）
// 通常版: 画質設定・待機（レアリティ秘匿・動画未読込）・開帳再生・結果・
// 10連・連続召喚・スキップ（開始前/再生中）・完全省略・動画失敗代替・
// スマホ横。検証版: レアリティ指定プレビュー全5種＋検証パネルUI。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile, ensureTicketOffice,
  ensureProfileFields } from '../src/run/run.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs'], { stdio: 'inherit' });
mkdirSync(root + 'screenshots', { recursive: true });

// file:// 配信（既存ブラウザ検証と同方式）。動画リクエストは
// page.on('request') で監視し、1440p失敗は page.route で注入する。
const requests = [];
let fail1440 = false;
const base = 'file://' + root;
const videoRequests = () => requests.filter(r => r.endsWith('.webm'));

const policyPath =
  '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'];
if (existsSync(policyPath)) args.push(
  `--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage(
  { viewport: { width: 1600, height: 900 } });
page.on('request', r => requests.push(r.url()));
await page.route('**/*_1440p.webm', route =>
  fail1440 ? route.abort() : route.continue());
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' &&
  !/fonts\.|net::|Failed to load resource/.test(m.text()))
  errors.push(m.text()); });
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase47-${name}.png`) });
const profile = () => page.evaluate(() => window.__game.getProfile());

function richProfile() {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl'))
    p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play'))
    p.unlockedLaws.push('endless-play');
  p.tutorial = { ...p.tutorial, status: 'legacy', mode: 'skip',
    stage: 'done' };
  ensureTicketOffice(p);
  p.ticketOffice.tickets.summon = 100;
  p.coins = 1000;
  ensureProfileFields(p);
  return p;
}
async function loadNormal({ clearQuality = false } = {}) {
  await page.goto(base + 'index.html?fast=1&fx=normal');
  await page.evaluate(({ json, clearQuality }) => {
    if (clearQuality) { localStorage.clear();
      localStorage.setItem('storybook-beta-analytics-consent-v2', 'denied'); }
    localStorage.setItem('storybook-phase02-profile', json);
  }, { json: serializeProfile(richProfile()), clearQuality });
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
}
async function openSummon() {
  await tid('facility-tickets').click();
  await page.waitForSelector('[data-testid="ticket-office-stage"]');
  await sleep(400);
  await tid('ticket-area-summon').click();
  await page.waitForSelector('[data-testid="ticket-summon"]');
  await sleep(300);
}
async function waitState(state, timeout = 15000) {
  await page.waitForFunction(s =>
    document.querySelector('[data-testid="summon-fx"]')?.dataset.state === s,
    state, { timeout });
}

// 1) Phase 47表示・通常版に検証プレビューなし・画質初期値（PC=高画質）
await page.goto(base + 'index.html?fast=1&fx=normal&title=1');
await page.evaluate(() => { localStorage.clear();
  localStorage.setItem('storybook-beta-analytics-consent-v2', 'denied'); });
await page.reload();
await page.waitForSelector('[data-testid="title-version"]');
check('Phase 47表示',
  (await tid('title-version').innerText()).includes('Phase 47'));
const indexHtml = readFileSync(root + 'index.html', 'utf8');
check('通常版に検証プレビュー・検証キーなし',
  !indexHtml.includes('previewGachaBook') &&
  !indexHtml.includes('storybook-dev11'));
await tid('title-audio').click();
await page.waitForSelector('[data-testid="gacha-quality-settings"]');
check('PC初期画質は高画質1440pが選択状態', await page.evaluate(() =>
  document.querySelector('[data-testid="gacha-quality-1440p"]')
    ?.getAttribute('aria-pressed') === 'true'));
await shot('quality-settings');
await tid('audio-panel-close').click();

// 2) 画質を720pへ変更→保存され再読み込み後も維持
await loadNormal();
await openSummon();
check('召喚画面に画質設定4種', await page.evaluate(() =>
  ['1440p', '1080p', '720p', 'off'].every(q =>
    document.querySelector(`[data-testid="gacha-quality-${q}"]`))));
await tid('gacha-quality-720p').click();
await sleep(300);
check('画質設定が保存される', await page.evaluate(() =>
  localStorage.getItem('storybook-gacha-book-quality-v1') === '720p'));
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(400);
await openSummon();
check('再読み込み後も720p選択が維持', await page.evaluate(() =>
  document.querySelector('[data-testid="gacha-quality-720p"]')
    ?.getAttribute('aria-pressed') === 'true'));

// 3) 単発: 待機（秘匿・動画未読込）→開帳再生→結果
requests.length = 0;
const ticketsBefore = (await profile()).ticketOffice.tickets.summon;
await tid('summon-run-1').click();
await page.waitForSelector('[data-testid="summon-fx"]');
await sleep(600);
check('待機画面: 閉じた絵本表示・動画未読込・レアリティ秘匿',
  await page.evaluate(() => {
    const rootEl = document.querySelector('[data-testid="summon-fx"]');
    const img = document.querySelector('[data-testid="gacha-book-waiting"]');
    const video = document.querySelector('[data-testid="gacha-book-video"]');
    return rootEl.dataset.state === 'waiting' &&
      img.naturalWidth > 0 && !video.getAttribute('src') &&
      !/UR|SR|rarity/.test(rootEl.className) &&
      !rootEl.textContent.includes('UR');
  }) && videoRequests().length === 0,
  videoRequests().join(','));
const p1 = await profile();
check('演出開始前に抽選・消費・pending保存確定済み',
  p1.ticketOffice.tickets.summon === ticketsBefore - 1 &&
  p1.ticketOffice.summon.pending?.results.length === 1);
await shot('waiting');
await tid('gacha-book-open').click();
await waitState('playing');
check('開帳動画が720pで再生中・待機画像は消えている',
  await page.evaluate(() => {
    const video = document.querySelector('[data-testid="gacha-book-video"]');
    const img = document.querySelector('[data-testid="gacha-book-waiting"]');
    return /_n\.webm|_r\.webm|_sr\.webm|_ur\.webm|promotion\.webm/
        .test(video.currentSrc) &&
      !video.currentSrc.includes('_1080p') &&
      !video.currentSrc.includes('_1440p') &&
      !video.paused && img.style.opacity === '0';
  }));
await sleep(700);
await shot('playing');
await page.waitForSelector('[data-testid="summon-result"]',
  { timeout: 15000 });
check('再生終了で結果画面へ・カード1枚・演出ルート除去',
  await page.locator('[data-testid="summon-result-card"]').count() === 1 &&
  await tid('summon-fx').count() === 0);
await sleep(700);
await shot('result-single');
const audio1 = await page.evaluate(() => window.__game.getAudioState());
check('BGMは単一管理・SE再生あり',
  audio1.bgmActive <= 2 && Object.keys(audio1.sePlayed).length > 0,
  JSON.stringify(audio1));
await tid('summon-result-close').click();
await sleep(300);

// 4) 10連: 開く前スキップ→結果10枚。連続召喚→再生中スキップ
await tid('summon-run-10').click();
await page.waitForSelector('[data-testid="summon-fx"]');
await sleep(400);
await tid('summon-fx-skip').click();
await page.waitForSelector('[data-testid="summon-result"]');
check('10連・開始前スキップで結果10枚',
  await page.locator('[data-testid="summon-result-card"]').count() === 10);
await sleep(1000);
await shot('result-ten');
await tid('summon-again-10').click();
await page.waitForSelector('[data-testid="summon-fx"]');
await sleep(400);
await tid('gacha-book-open').click();
await waitState('playing');
await tid('summon-fx-skip').click();
await page.waitForSelector('[data-testid="summon-result"]');
check('連続召喚・再生中スキップで結果10枚・演出終了',
  await page.locator('[data-testid="summon-result-card"]').count() === 10 &&
  await tid('summon-fx').count() === 0);
await tid('summon-result-close').click();
await sleep(300);

// 5) 演出完全省略: 動画なしで直接結果
await tid('gacha-quality-off').click();
await sleep(300);
requests.length = 0;
await tid('summon-run-1').click();
await page.waitForSelector('[data-testid="summon-result"]');
check('演出完全省略は動画リクエストなしで直接結果',
  videoRequests().length === 0 && await tid('summon-fx').count() === 0);
await tid('summon-result-close').click();
await sleep(300);

// 6) 動画失敗代替: 1440pを404にして1080pで再生
await tid('gacha-quality-1440p').click();
await sleep(300);
fail1440 = true;
requests.length = 0;
await tid('summon-run-1').click();
await page.waitForSelector('[data-testid="summon-fx"]');
await tid('gacha-book-open').click();
await waitState('playing');
check('1440p失敗時は1080pへ代替して再生',
  await page.evaluate(() =>
    document.querySelector('[data-testid="gacha-book-video"]')
      .currentSrc.includes('_1080p.webm')) &&
  videoRequests().some(r => r.includes('_1440p.webm')));
fail1440 = false;
await tid('summon-fx-skip').click();
await page.waitForSelector('[data-testid="summon-result"]');
await tid('summon-result-close').click();
await sleep(300);

// 7) スマホ横844×390: 待機画面と操作到達性
await page.setViewportSize({ width: 844, height: 390 });
await loadNormal();
await openSummon();
await tid('gacha-quality-1080p').click();
await sleep(300);
await tid('summon-run-1').click();
await page.waitForSelector('[data-testid="summon-fx"]');
await sleep(500);
check('スマホ横で待機画面・開く/スキップが画面内・横スクロールなし',
  await page.evaluate(() => {
    const inView = id => {
      const r = document.querySelector(`[data-testid="${id}"]`)
        ?.getBoundingClientRect();
      return r && r.left >= 0 && r.right <= innerWidth &&
        r.top >= 0 && r.bottom <= innerHeight;
    };
    return inView('gacha-book-open') && inView('summon-fx-skip') &&
      document.documentElement.scrollWidth <= innerWidth + 1;
  }));
await shot('waiting-mobile');
await tid('summon-fx-skip').click();
await page.waitForSelector('[data-testid="summon-result"]');
await tid('summon-result-close').click();
await page.setViewportSize({ width: 1600, height: 900 });

// 8) 検証版: レアリティ指定プレビュー全5種（抽選・所持不変）
await page.goto(base + 'dev.html?fast=1&fx=normal');
await page.waitForSelector('[data-testid="dev11-badge"]', { timeout: 15000 });
await sleep(600);
const devBefore = await page.evaluate(() => {
  const p = window.__sbDev.profile;
  return { tickets: p.ticketOffice.tickets.summon,
    pending: !!p.ticketOffice.summon.pending,
    owned: p.unlockedCards.length };
});
const kindFile = { N: '01_book_n', R: '02_book_r', SR: '03_book_sr',
  UR: '04_book_ur', PROMOTION: '05_book_promotion' };
for (const kind of Object.keys(kindFile)) {
  await page.evaluate(k => window.__sbDev.previewGachaBook(k, '720p'), kind);
  await page.waitForSelector('[data-testid="summon-fx"]');
  await sleep(300);
  await tid('gacha-book-open').click();
  await waitState('playing');
  const src = await page.evaluate(() =>
    document.querySelector('[data-testid="gacha-book-video"]').currentSrc);
  check(`検証プレビュー ${kind} の開帳動画を再生`,
    src.includes(kindFile[kind] + '.webm'), src);
  if (kind === 'UR') await shot('dev-ur-playing');
  if (kind === 'PROMOTION') await shot('dev-promotion-playing');
  await tid('summon-fx-skip').click();
  await sleep(300);
  check(`検証プレビュー ${kind} 終了で演出ルート除去`,
    await tid('summon-fx').count() === 0);
}
const devAfter = await page.evaluate(() => {
  const p = window.__sbDev.profile;
  return { tickets: p.ticketOffice.tickets.summon,
    pending: !!p.ticketOffice.summon.pending,
    owned: p.unlockedCards.length };
});
check('検証プレビューで抽選・チケット・所持・pending不変',
  JSON.stringify(devBefore) === JSON.stringify(devAfter),
  `${JSON.stringify(devBefore)} -> ${JSON.stringify(devAfter)}`);

// 9) 検証パネルUIからレアリティ・画質指定
await tid('dev11-toggle').click();
await page.waitForSelector('[data-testid="dev47-gacha-preview"]');
await page.selectOption('[data-testid="dev47-gacha-kind"]', 'SR');
await page.selectOption('[data-testid="dev47-gacha-quality"]', '1080p');
await tid('dev47-gacha-preview').click();
await page.waitForSelector('[data-testid="summon-fx"]');
await sleep(300);
await shot('dev-panel-waiting');
await tid('gacha-book-open').click();
await waitState('playing');
check('検証パネル指定 SR・1080p で再生', await page.evaluate(() =>
  document.querySelector('[data-testid="gacha-book-video"]')
    .currentSrc.includes('03_book_sr_1080p.webm')));
await tid('summon-fx-skip').click();
await sleep(300);

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
