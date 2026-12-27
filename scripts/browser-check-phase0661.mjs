// Phase 06.6.1 ノベル画面UI調整 実ブラウザ検証（assert型）
// 立ち絵中央配置・文字タッチ統一・はみ出し/重なりなしを確認する。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, ensureDeckRoom, ensureProfileFields,
} from '../src/run/run.js';
import { cumulativePointsForRank } from '../src/run/affection.js';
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
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase0661-${name}.png`) });
const domClick = id => page.evaluate(testid => {
  document.querySelector(`[data-testid="${testid}"]`)?.click();
}, id);

function profileAt(rank) {
  const p = createProfile();
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.library.encounteredEnemies = ['plush-guardian', 'forgotten-doll-girl'];
  ensureDeckRoom(p);
  p.leaderId = 'doll-girl';
  ensureProfileFields(p);
  p.affection['doll-girl'].totalPoints = cumulativePointsForRank(rank);
  return p;
}
async function seed(profile) {
  await page.goto(`${base}?debug=1&fx=skip`);
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(profile));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
}
async function openAlbum() {
  await tid('facility-restroom').click(); await sleep(700);
  await tid('bond-album').click(); await sleep(500);
}
async function skipFinish() {
  await domClick('novel-skip'); await sleep(300);
  await tid('novel-stage').click(); await sleep(500);
  await domClick('novel-finish-close'); await sleep(500);
}
// 立ち絵中央・はみ出し・操作到達性の共通判定
const layoutProbe = () => page.evaluate(() => {
  const r = sel => document.querySelector(sel)?.getBoundingClientRect();
  const stage = r('[data-testid="novel-stage"]');
  const standee = r('[data-testid="novel-standee"]');
  const box = r('[data-testid="novel-box"]');
  const title = r('.novel-title');
  const tools = r('.novel-tools');
  const tool = document.querySelector('[data-testid="novel-auto"]');
  const tr = tool?.getBoundingClientRect();
  const hit = tr && document.elementFromPoint(
    tr.left + tr.width / 2, tr.top + tr.height / 2);
  return {
    centerDelta: standee
      ? Math.abs((standee.left + standee.right) / 2
          - (stage.left + stage.right) / 2) / stage.width : null,
    standeeInside: !!standee && standee.left >= stage.left - 1
      && standee.right <= stage.right + 1
      && standee.top >= stage.top - 1
      && standee.bottom <= stage.bottom + 1,
    boxInside: box.left >= stage.left && box.right <= stage.right
      && box.bottom <= stage.bottom + 1,
    titleInside: title.left >= stage.left && title.right <= stage.right
      && title.top >= stage.top,
    toolsInside: tools.right <= stage.right + 1
      && tools.top >= stage.top,
    toolReachable: !!hit && (hit === tool || tool.contains(hit)),
    noScroll: document.documentElement.scrollHeight <= innerHeight + 1,
  };
});

await seed(profileAt(100));
await openAlbum();
await domClick('story-episode-1'); await sleep(700);
// 地の文表示（話者名なし）→ 台詞まで進めて話者名を確認
await tid('novel-stage').click(); await sleep(300);
await tid('novel-stage').click(); await sleep(300);
const layout = await layoutProbe();
check('第1話: 立ち絵が中央配置（中心ずれ<2%）',
  layout.centerDelta !== null && layout.centerDelta < 0.02,
  JSON.stringify(layout));
check('第1話: 立ち絵・テキスト枠・タイトル・ボタンが枠内',
  layout.standeeInside && layout.boxInside && layout.titleInside
    && layout.toolsInside && layout.noScroll, JSON.stringify(layout));
check('第1話: 操作ボタンが立ち絵に覆われず到達可能',
  layout.toolReachable);
const fonts = await page.evaluate(() => {
  const cs = sel => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const s = getComputedStyle(e);
    return { font: s.fontFamily, color: s.color, weight: s.fontWeight,
      shadow: s.textShadow };
  };
  return { title: cs('.novel-title'), name: cs('.novel-name'),
    text: cs('[data-testid="novel-text"]'),
    tool: cs('[data-testid="novel-auto"]') };
});
const serif = f => /Noto Serif JP|Hiragino Mincho|Yu Mincho/.test(f.font);
const sans = f => /Noto Sans JP|Hiragino Kaku Gothic|Yu Gothic/.test(f.font);
check('文字タッチ: タイトル・話者名は明朝系で共通',
  serif(fonts.title) && serif(fonts.name)
    && fonts.title.font === fonts.name.font, JSON.stringify(fonts));
check('文字タッチ: 本文・操作ボタンはゴシック系で共通',
  sans(fonts.text) && sans(fonts.tool)
    && fonts.text.font === fonts.tool.font, JSON.stringify(fonts));
check('文字タッチ: 文字色が共通トークン色で一致',
  fonts.title.color === fonts.name.color
    && fonts.name.color === fonts.text.color
    && fonts.text.color === fonts.tool.color, JSON.stringify(fonts));
check('文字タッチ: 影が共通', fonts.title.shadow === fonts.text.shadow
  && fonts.text.shadow === fonts.tool.shadow, JSON.stringify(fonts));
await shot('after-novel-ep1-1600x900');
await skipFinish();

// CG話では立ち絵非表示（従来通り）
await domClick('story-episode-2'); await sleep(600);
for (let i = 0; i < 40; i++) {
  const cg = await page.evaluate(() =>
    document.querySelector('[data-testid="novel-stage"]').dataset.cg);
  if (cg) break;
  await tid('novel-stage').click(); await sleep(120);
}
check('CG①表示・立ち絵非表示', await page.evaluate(() =>
  document.querySelector('[data-testid="novel-stage"]').dataset.cg ===
    'cg1-new-ribbon' &&
  !document.querySelector('[data-testid="novel-standee"]')));
await shot('after-novel-cg1-1600x900');
await skipFinish();

// スマホ横844×390
await page.setViewportSize({ width: 844, height: 390 });
await sleep(400);
await domClick('story-episode-3'); await sleep(700);
const mobile = await layoutProbe();
check('スマホ横: 立ち絵中央・はみ出しなし・ボタン到達可能',
  mobile.centerDelta !== null && mobile.centerDelta < 0.02
    && mobile.standeeInside && mobile.boxInside && mobile.titleInside
    && mobile.toolsInside && mobile.toolReachable && mobile.noScroll,
  JSON.stringify(mobile));
await shot('after-novel-mobile-844x390');
await page.keyboard.press('Escape'); await sleep(400);
check('Escでノベルを閉じる', await tid('novel').count() === 0);
check('ページエラーなし', errors.length === 0, errors.join(' | '));

await browser.close();
console.log(`\nphase0661 browser: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
