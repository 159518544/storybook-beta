// Phase 39 難易度選択UI・新難易度出現演出 実ブラウザ検証（assert型）
// 通常版: 切符2枚表示・Hard準備中・矢印/キー/スワイプ・スマホ横。
// 出現演出: Hardは準備中のため通常版では到達不可。Hard実装後を模し
// playable化した一時HTML＋Hard初回クリア済みセーブで演出・消費を確認する。
import { createRequire } from 'node:module';
import {
  readFileSync, existsSync, mkdirSync, writeFileSync, unlinkSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, ensureDifficultyProgress,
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
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase39-${name}.png`) });

function normalClearedProfile() {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl')) p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play')) p.unlockedLaws.push('endless-play');
  p.tutorial = { ...p.tutorial, status: 'legacy', mode: 'skip', stage: 'done' };
  ensureDifficultyProgress(p);
  return p;
}
async function loadWorld(profileJson, url = base) {
  await page.goto(url + '?fast=1&fx=skip');
  await page.evaluate(json => {
    localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json);
    localStorage.removeItem('storybook-phase02-run');
    localStorage.removeItem('storybook-phase03-checkpoint');
  }, profileJson);
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
  await tid('facility-train').click();
  await page.waitForSelector('[data-testid="world-select"]');
  await sleep(500);
}
const visibleTickets = () => page.evaluate(() =>
  [...document.querySelectorAll('.world-ticket:not([hidden])')]
    .map(e => e.dataset.difficultyId));

// 1) 通常版: Normalクリア済み → Normal・Hardの2枚、Hardは準備中
await page.goto(base); await sleep(700);
check('Phase 39表示', (await page.locator('body').innerText()).includes('Phase 39'));
await loadWorld(serializeProfile(normalClearedProfile()));
check('切符は最大2枚（Normal・Hard）',
  JSON.stringify(await visibleTickets()) === '["normal","hard"]',
  JSON.stringify(await visibleTickets()));
check('Expert/Lunaticは未出現で非表示',
  await tid('difficulty-expert').isHidden() &&
  await tid('difficulty-lunatic').isHidden());
await shot('world-normal-hard');
await tid('difficulty-hard').click(); await sleep(400);
check('Hard選択で準備中表示・出発不可',
  (await tid('ticket-text-hard').innerText()).includes('準備中') &&
  await tid('depart').isDisabled() && await tid('auto-open').isDisabled());
const info = await tid('world-difficulty-info').innerText();
check('右情報欄に解放条件・戦闘形式・準備中',
  info.includes('Hard') && info.includes('準備中') &&
  info.includes('直接対決1戦') && info.includes('解放条件'), info);
await shot('world-hard-preparing');
// キーボード左右キー（切符フォーカス中）
await tid('ticket').focus();
await page.keyboard.press('ArrowLeft'); await sleep(400);
check('左キーでNormalへ戻り出発可能',
  (await tid('ticket').getAttribute('data-selected')) === 'normal' &&
  !(await tid('depart').isDisabled()));
await page.keyboard.press('ArrowRight'); await sleep(400);
check('右キーでHardへ移動',
  (await tid('ticket').getAttribute('data-selected')) === 'hard');
// 矢印ボタン
await tid('difficulty-prev').click(); await sleep(400);
check('左矢印でNormalへ',
  (await tid('ticket').getAttribute('data-selected')) === 'normal');
// スマホ横 + スワイプ
await page.setViewportSize({ width: 844, height: 390 });
await sleep(500);
const box = await tid('ticket').boundingBox();
await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2,
  { steps: 8 });
await page.mouse.up(); await sleep(500);
check('スマホ横スワイプでHardへ移動・横はみ出しなし',
  (await tid('ticket').getAttribute('data-selected')) === 'hard' &&
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 1));
await shot('world-mobile');
await page.setViewportSize({ width: 1600, height: 900 });

// 2) 出現演出（Hard実装後を模した一時HTML）
const simPath = join(root, 'phase39-sim.html');
try {
  const html = readFileSync(join(root, 'index.html'), 'utf8')
    .replace("difficultyId: 'hard', name: 'Hard', playable: false",
      "difficultyId: 'hard', name: 'Hard', playable: true");
  writeFileSync(simPath, html);
  const data = JSON.parse(serializeProfile(normalClearedProfile()));
  data.countryProgress.toy.hard.clears = 1;
  data.countryProgress.toy.hard.firstClear = true;
  data.difficultyProgress.toy.appeared.expert = true;
  data.difficultyProgress.toy.unlocked.expert = true;
  data.difficultyProgress.toy.pendingNew =
    { difficultyId: 'expert', processId: 'difficulty-new:toy:hard:sim' };
  await loadWorld(JSON.stringify(data), 'file://' + simPath);
  // fx=skip のためアニメーションなしでNEW・窓はHard/Expert
  check('Expert出現: 窓はHard・Expert、NEW表示',
    JSON.stringify(await visibleTickets()) === '["hard","expert"]' &&
    await tid('ticket-new-expert').isVisible(),
    JSON.stringify(await visibleTickets()));
  const info2 = await tid('world-difficulty-info').innerText();
  check('出現後の右情報欄にExpert解放条件',
    info2.includes('Expert') && info2.includes('解放条件'), info2);
  await shot('world-expert-appear');
  // 左右移動でNormalまで戻れる（全3枚・窓2枚）
  await tid('difficulty-prev').click(); await sleep(300);
  await tid('difficulty-prev').click(); await sleep(400);
  check('矢印でNormal・Hard窓へ戻る',
    JSON.stringify(await visibleTickets()) === '["normal","hard"]');
} finally {
  if (existsSync(simPath)) unlinkSync(simPath);
}

// 3) 通常版に検証ロジックなし・dev版Phase 39
const indexHtml = readFileSync(join(root, 'index.html'), 'utf8');
const devHtml = readFileSync(join(root, 'dev.html'), 'utf8');
check('通常版に検証ロジックなし・dev版はPhase 39',
  !indexHtml.includes('__STORYBOOK_DEV__=true') &&
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 40'"));
check('左右矢印が表示され到達可能', await page.evaluate(() => {
  for (const id of ['difficulty-prev', 'difficulty-next']) {
    const e = document.querySelector(`[data-testid="${id}"]`);
    if (!e) return false;
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.left < 0 || r.right > innerWidth) return false;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (hit !== e && !e.contains(hit)) return false;
  }
  return true;
}));
check('ページエラーなし', errors.length === 0, errors.join(' / '));
await browser.close();
console.log(`\nPhase 39 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
