// Phase 42 国別・チュートリアル表示の整合修正 実ブラウザ検証（assert型）
// 魔法Hard説明（天才魔法少女・準備中）／おもちゃHard説明（人形の少女）／
// 書庫「星の足跡」Hard完成度（おもちゃ1星・魔法準備中）／
// チュートリアル世界選択切符2枚・Normalのみ選択・Hard通知／スマホ横。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, ensureDifficultyProgress,
  ensureProfileFields,
} from '../src/run/run.js';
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
const base = 'file://' + root + 'index.html?fast=1&fx=skip';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase42-${name}.png`) });
const noHOverflow = () => page.evaluate(() =>
  document.documentElement.scrollWidth <= innerWidth + 1);

// 両国Normalクリア済み（おもちゃHard挑戦可能・魔法Hard準備中）
function clearedProfile() {
  const p = createProfile();
  for (const c of ['toy', 'magic']) {
    p.countryProgress[c].normal.clears = 1;
    p.countryProgress[c].normal.firstClear = true;
  }
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl'))
    p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play'))
    p.unlockedLaws.push('endless-play');
  p.tutorial = { ...p.tutorial, status: 'legacy', mode: 'skip',
    stage: 'done' };
  ensureDifficultyProgress(p);
  ensureProfileFields(p);
  return p;
}
async function loadProfile(profile) {
  await page.goto(base);
  await page.evaluate(json => {
    localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json);
    localStorage.removeItem('storybook-phase02-run');
    localStorage.removeItem('storybook-phase03-checkpoint');
  }, serializeProfile(profile));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
}

// 1) 世界選択: Phase 42・おもちゃHard説明・魔法Hard説明
await page.goto(base + '&title=1');
await page.waitForSelector('[data-testid="title-version"]',
  { timeout: 15000 });
check('Phase 42表示',
  (await tid('title-version').innerText()).includes('Phase 42'));
await loadProfile(clearedProfile());
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]'); await sleep(500);
await tid('difficulty-hard').click(); await sleep(400);
const toyInfo = await tid('world-difficulty-info').innerText();
check('おもちゃHard説明は人形の少女・準備中でない',
  toyInfo.includes('人形の少女') && toyInfo.includes('直接対決1戦') &&
  !toyInfo.includes('天才魔法少女') && !toyInfo.includes('現在は準備中です'),
  toyInfo.slice(0, 400));
check('おもちゃHardは挑戦可能で出発可能',
  toyInfo.includes('挑戦可能') && !(await tid('depart').isDisabled()));
await shot('world-toy-hard');
await tid('route-magic').click(); await sleep(500);
await tid('difficulty-hard').click(); await sleep(400);
const magicInfo = await tid('world-difficulty-info').innerText();
check('魔法Hard説明は天才魔法少女・現在は準備中です',
  magicInfo.includes('天才魔法少女') &&
  magicInfo.includes('現在は準備中です') &&
  !magicInfo.includes('人形の少女'), magicInfo.slice(0, 400));
check('魔法Hardは準備中で出発不可',
  magicInfo.includes('準備中') && await tid('depart').isDisabled());
const magicNotice = await page.locator('#message').innerText();
check('魔法Hard選択通知も天才魔法少女・準備中',
  magicNotice.includes('天才魔法少女') && magicNotice.includes('準備中'),
  magicNotice);
await shot('world-magic-hard');

// 2) 時空の記憶書庫「星の足跡」: おもちゃ1星・魔法準備中
await loadProfile(clearedProfile());
await tid('facility-library').click();
await page.waitForSelector('[data-testid="library-stage"]'); await sleep(400);
await tid('library-open-book').click(); await sleep(600);
await tid('library-book-toy').click();
await page.waitForSelector('[data-testid="library-reader"]',
  { timeout: 15000 }); await sleep(400);
await tid('library-chapter-stars').click(); await sleep(600);
const toyStars = await tid('library-pages').innerText();
check('書庫おもちゃ星の足跡はHard完成度 x/1星（最終ボス直接対決）',
  toyStars.includes('Hard完成度：0 / 1星（最終ボス直接対決）') &&
  !toyStars.includes('Hard未実装'), toyStars.slice(0, 500));
await shot('library-toy-stars');
await tid('library-back-select').click(); await sleep(500);
await tid('library-book-magic').click();
await page.waitForSelector('[data-testid="library-reader"]',
  { timeout: 15000 }); await sleep(400);
await tid('library-chapter-stars').click(); await sleep(600);
// 魔法は見開き全面表示で情報欄が pages の外（library-stars-info）
const magicStars = await tid('library-stars-info').innerText();
check('書庫魔法星の足跡はHard準備中表示',
  /Hard完成度：0 \/ \d+星（準備中）/.test(magicStars) &&
  !magicStars.includes('Hard未実装'), magicStars.slice(0, 500));
await shot('library-magic-stars');

// 3) チュートリアル世界選択: 切符2枚・Normalのみ選択・Hard通知
await page.goto(base);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('[data-testid="tutorial-mode-select"]');
await sleep(300);
await tid('tutorial-mode-basic').click();
await tid('tutorial-start').click();
await page.waitForSelector('[data-testid="station-hub"]'); await sleep(600);
await tid('facility-train').click();
await page.waitForSelector('[data-testid="tutorial-destination"]');
await sleep(500);
const tut = await page.evaluate(() => {
  const tickets = [...document.querySelectorAll(
    '[data-testid^="tutorial-difficulty-"]')];
  return {
    ids: tickets.map(e => e.dataset.testid),
    selected: tickets.filter(e => e.classList.contains('selected'))
      .map(e => e.dataset.testid),
    locked: tickets.filter(e => e.classList.contains('locked'))
      .map(e => e.dataset.testid),
    normalText: document.querySelector(
      '[data-testid="ticket-text-normal"]')?.textContent || '',
    hardText: document.querySelector(
      '[data-testid="ticket-text-hard"]')?.textContent || '',
  };
});
check('チュートリアル切符はNormal・Hardの2枚のみ',
  JSON.stringify(tut.ids) === JSON.stringify(
    ['tutorial-difficulty-normal', 'tutorial-difficulty-hard']),
  JSON.stringify(tut));
check('チュートリアル選択中はNormalのみ・Hardはロック',
  JSON.stringify(tut.selected) ===
    JSON.stringify(['tutorial-difficulty-normal']) &&
  JSON.stringify(tut.locked) ===
    JSON.stringify(['tutorial-difficulty-hard']), JSON.stringify(tut));
check('チュートリアル切符文言（練習・Normalのみ）',
  tut.normalText.includes('練習・切符消費なし') &&
  tut.hardText.includes('Hard') &&
  tut.hardText.includes('Normal（練習）のみ') &&
  !tut.hardText.includes('未実装'), JSON.stringify(tut));
await shot('tutorial-destination');
await tid('tutorial-difficulty-hard').click(); await sleep(400);
const tutNotice = await page.locator('#message').innerText();
check('チュートリアルHardクリック通知が正しい',
  tutNotice.includes('はじまりの島はNormal（練習）のみです') &&
  !tutNotice.includes('未実装'), tutNotice);
check('チュートリアルHardクリック後もNormal選択・画面維持',
  await page.evaluate(() =>
    document.querySelector('[data-testid="tutorial-difficulty-normal"]')
      .classList.contains('selected') &&
    !!document.querySelector('[data-testid="tutorial-destination"]')));
await shot('tutorial-hard-notice');

// 4) スマホ横844×390: チュートリアル行き先で重なり・はみ出しなし
await page.setViewportSize({ width: 844, height: 390 }); await sleep(600);
check('スマホ横844×390で横はみ出しなし', await noHOverflow());
const tutLayout = await page.evaluate(() => {
  const tickets = [...document.querySelectorAll(
    '[data-testid^="tutorial-difficulty-"]')]
    .map(e => e.getBoundingClientRect());
  const depart = document.querySelector('[data-testid="tutorial-depart"]')
    ?.getBoundingClientRect();
  const inView = r => r && r.left >= -1 && r.top >= -1 &&
    r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
  const overlap = tickets.length === 2 &&
    tickets[0].left < tickets[1].right &&
    tickets[1].left < tickets[0].right &&
    tickets[0].top < tickets[1].bottom &&
    tickets[1].top < tickets[0].bottom;
  return { ticketsIn: tickets.every(inView), departIn: inView(depart),
    overlap };
});
check('スマホ横で切符2枚・出発ボタンが画面内・切符同士重ならない',
  tutLayout.ticketsIn && tutLayout.departIn && !tutLayout.overlap,
  JSON.stringify(tutLayout));
await shot('tutorial-mobile');
await page.setViewportSize({ width: 1600, height: 900 }); await sleep(400);

// 5) 配布ビルド文字列・ページエラー
const indexHtml = readFileSync(join(root, 'index.html'), 'utf8');
const devHtml = readFileSync(join(root, 'dev.html'), 'utf8');
check('index/devともPhase 42・通常版に検証ロジックなし',
  indexHtml.includes("BUILD_PHASE_LABEL = 'Phase 42'") &&
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 42'") &&
  !indexHtml.includes('storybook-dev11') &&
  devHtml.includes('storybook-dev11'));
check('ページエラーなし', errors.length === 0, errors.join(' / '));
await browser.close();
console.log(`\nPhase 42 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
