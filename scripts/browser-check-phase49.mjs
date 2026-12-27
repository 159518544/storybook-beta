// Phase 49 月影カード絵・ロゼリア立ち絵 実ブラウザ検証（assert型）
// 検証版: 月影カード付与・昼夜設定戦闘・昼夜チップ・血晶・二重形態・
// カード使用（夜の訪れ）・スマホ横。 通常版: 検証ロジック混入なし・Phase表示。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs'], { stdio: 'inherit' });
mkdirSync(root + 'screenshots', { recursive: true });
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
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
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
  { path: join(root, `screenshots/phase49-${name}.png`) });

// 通常版に検証ロジックが混入していない
const indexHtml = readFileSync(root + 'index.html', 'utf8');
check('通常版に月影DEV操作がない', !indexHtml.includes('dev48-moon'));
check('通常版Phase 49表示', indexHtml.includes("BUILD_PHASE_LABEL = 'Phase 49'"));

// 検証版で月影検証戦闘
await page.goto('file://' + root + 'dev.html?autotest=1');
await sleep(900);
check('検証パネル表示', await tid('dev11-toggle').count() === 1);
await tid('dev11-toggle').click();
await sleep(300);
await tid('dev11-rich').click();
await sleep(400);
await tid('dev48-moon-grant').click();
await sleep(400);
const owned = await page.evaluate(() =>
  Object.keys(window.__sbDev.profile.ownedCardCounts)
    .filter(id => id.startsWith('moon_')).length);
check('月影36種付与', owned === 36, String(owned));
await tid('dev48-moon-battle').click();
await sleep(1200);
const chip = await page.evaluate(() =>
  document.querySelector('.day-night-chip')?.textContent || '');
check('昼夜チップ（夜・残り1）', chip.includes('夜') && chip.includes('1'), chip);
const blood = await page.evaluate(() =>
  document.querySelector('.blood-crystal-chip')?.textContent || '');
check('血晶チップ表示', blood.includes('血晶'), blood);
const moonState = await page.evaluate(() => {
  const b = window.__sbDev.battle;
  return b ? { phase: b.moon.phase, selfHarm: b.moon.selfHarmCount[0],
    nightTurns: b.moon.nightTurns[0], blood: b.moon.bloodCrystal[0],
    board: b.board[0].map(u => [u.cardId, u.atk, u.hp]) } : null;
});
check('夜・自傷2・夜累計3・血晶4',
  moonState?.phase === 'night' && moonState.selfHarm === 2 &&
  moonState.nightTurns === 3 && moonState.blood === 4,
  JSON.stringify(moonState));
check('二重形態が夜性能（王都の使用人3/3）',
  moonState?.board.some(([id, atk, hp]) =>
    id === 'moon_n05' && atk === 3 && hp === 3),
  JSON.stringify(moonState?.board));
await shot('moon-night');
// Phase 49: 夜の手札二重形態カードは夜形態カード絵、ロゼリアは覚醒立ち絵
const nightArt = await page.evaluate(() => {
  const card = document.querySelector(
    '[data-testid="hand-card"][data-card-id="moon_n05"] img.sb-card-art');
  const portraits = [...document.querySelectorAll('img')]
    .map(i => i.getAttribute('src') || '');
  return { handArt: card?.getAttribute('src') || '',
    roseliaNight: portraits.some(x => x.includes('roselia_night_v1')),
    moonArtCount: portraits.filter(x =>
      x.includes('assets/cards/art/moon_')).length };
});
check('夜: 王都の使用人は夜形態カード絵',
  nightArt.handArt.includes('moon_n05_night.png'), nightArt.handArt);
check('夜: ロゼリア覚醒立ち絵表示', nightArt.roseliaNight,
  JSON.stringify(nightArt));
check('月影カード絵が表示される', nightArt.moonArtCount >= 2,
  JSON.stringify(nightArt));
// 手札の「朝焼けの祈り」はないため、昼夜切替はDEV再設定で確認。
// 手札カード（moon_n09 夜の訪れ）をクリックして使用できるか確認
const handCard = page.locator('[data-testid="hand-card"][data-card-id="moon_n09"]');
check('手札に夜の訪れ', await handCard.count() >= 1);
if (await handCard.count()) {
  await handCard.first().click();
  await sleep(900);
  const after = await page.evaluate(() => window.__sbDev.battle?.moon.phase);
  check('夜の訪れ使用後も夜（同じ昼夜指定）', after === 'night', String(after));
}
await shot('moon-night-after-play');
// スマホ横 844x390 で重なり・はみ出し
await page.setViewportSize({ width: 844, height: 390 });
await sleep(700);
const overflow = await page.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth,
  innerW: window.innerWidth,
  scrollH: document.documentElement.scrollHeight,
  innerH: window.innerHeight,
}));
check('スマホ横で横はみ出しなし', overflow.scrollW <= overflow.innerW + 2,
  JSON.stringify(overflow));
await shot('moon-mobile');
// 昼設定で再開
await page.setViewportSize({ width: 1600, height: 900 });
await tid('dev11-toggle').click();
await sleep(300);
await page.evaluate(() => {
  document.querySelector('[data-testid="dev48-phase"]').value = 'day';
});
await tid('dev48-moon-battle').click();
await sleep(1200);
const chipDay = await page.evaluate(() =>
  document.querySelector('.day-night-chip')?.textContent || '');
check('昼夜チップ（昼）', chipDay.includes('昼'), chipDay);
const dayBoard = await page.evaluate(() =>
  window.__sbDev.battle.board[0].map(u => [u.cardId, u.atk, u.hp]));
check('二重形態が昼性能（王都の使用人2/3）',
  dayBoard.some(([id, atk, hp]) => id === 'moon_n05' && atk === 2 && hp === 3),
  JSON.stringify(dayBoard));
const dayArt = await page.evaluate(() => {
  const card = document.querySelector(
    '[data-testid="hand-card"][data-card-id="moon_n05"] img.sb-card-art');
  const portraits = [...document.querySelectorAll('img')]
    .map(i => i.getAttribute('src') || '');
  return { handArt: card?.getAttribute('src') || '',
    roseliaDay: portraits.some(x => x.includes('roselia_day_v1')) };
});
check('昼: 王都の使用人は昼形態カード絵',
  dayArt.handArt.includes('moon_n05_day.png'), dayArt.handArt);
check('昼: ロゼリア通常立ち絵表示', dayArt.roseliaDay,
  JSON.stringify(dayArt));
await shot('moon-day');
// 最終ボス ロゼリア戦でボス立ち絵表示
await tid('dev11-toggle').click();
await sleep(300);
await tid('dev48-finalboss-battle').click();
await sleep(1400);
const bossArt = await page.evaluate(() => {
  const img = document.querySelector('[data-testid="boss-intro-portrait"]');
  const portraits = [...document.querySelectorAll('img')]
    .map(i => i.getAttribute('src') || '');
  return { boss: img?.getAttribute('src') || '',
    roseliaDay: portraits.some(x => x.includes('roselia_day_v1')) };
});
check('最終ボス ロゼリア立ち絵表示',
  bossArt.boss.includes('roselia_day_v1') || bossArt.roseliaDay,
  JSON.stringify(bossArt));
await shot('roselia-final-boss');
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase49 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
