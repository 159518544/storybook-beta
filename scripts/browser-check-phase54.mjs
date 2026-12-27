// Phase 54 ロゼリア最終ボス確定仕様 実ブラウザ検証（assert型）
// 検証版: 通常形態表示→8ダメージ攻撃で超過引き継ぎ覚醒（HP20→覚醒後14）
// →覚醒カットイン・覚醒立ち絵・形態名・血晶5・強制夜化→スマホ横844x390。
// 通常版: 検証ロジック混入なし・Phase 54表示。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { Battle } from '../src/engine/engine.js';
import { createProfile } from '../src/run/run.js';
import { buildCustomBattleState } from '../src/dev/dev-core.js';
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
  { path: join(root, `screenshots/phase54-${name}.png`) });
const textOf = id => page.evaluate(i =>
  document.querySelector(`[data-testid="${i}"]`)?.textContent || '', id);

const indexHtml = readFileSync(root + 'index.html', 'utf8');
const devHtml = readFileSync(root + 'dev.html', 'utf8');
check('通常版に検証ロジック混入なし', !indexHtml.includes('dev11-panel'));
check('通常版Phase 54表示',
  indexHtml.includes("BUILD_PHASE_LABEL = 'Phase 54'"));
check('検証版Phase 54表示',
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 54'"));
check('通常版に確定仕様文言', indexHtml.includes('白薔薇の令嬢') &&
  indexHtml.includes('終わらない夜'));

// ボスHP20・攻撃力8の味方フォロワーで超過ダメージ覚醒を起こす局面
const DECK = Array(20).fill('moon_n01');
function bossState() {
  const profile = createProfile();
  profile.unlockedLeaders.push('roselia');
  const state = buildCustomBattleState(profile, 'roselia-final-boss', {
    leaderId: 'roselia', leaderLevel: 30,
    player: { hand: ['moon_n02'], deck: DECK, board: ['moon_r03'],
      graveyard: [], destroyed: 0 },
    enemy: { hand: [], deck: DECK, board: ['moon_n05'],
      graveyard: [], destroyed: 0 },
    moon: { phase: 'day', bloodCrystal: [2, 1] }, seed: 7,
  });
  const b = Battle.deserialize(state);
  b.current = 0; b.mana = [8, 0]; b.maxMana = [8, 7];
  b.ownTurns = [8, 7]; b.playerTurns = 15;
  b.hp[1] = 20;
  b.board[0][0].atk = 8;
  b.board[0][0].attacked = false;
  b.board[0][0].summonedTurn = 0;
  return JSON.stringify(b.serialize());
}
async function loadState(json, enemyId) {
  const panelHidden = await page.evaluate(() =>
    document.querySelector('[data-testid="dev11-panel"]').hidden);
  if (panelHidden) { await tid('dev11-toggle').click(); await sleep(300); }
  await page.evaluate(([j, e]) => {
    document.querySelector('[data-testid="dev11-battle-json"]').value = j;
    document.querySelector('[data-testid="dev11-enemy"]').value = e;
  }, [json, enemyId]);
  await page.getByRole('button', { name: '戦闘JSONを読込' }).click();
  await sleep(1400);
}

await page.goto('file://' + root + 'dev.html?autotest=1&fx=normal');
await sleep(900);
check('検証パネル表示', await tid('dev11-toggle').count() === 1);
await tid('dev11-toggle').click();
await sleep(300);
await tid('dev11-rich').click();
await sleep(400);
await loadState(bossState(), 'roselia-final-boss');

check('通常形態名「白薔薇の令嬢」表示',
  (await textOf('enemy-form-name')).includes('白薔薇の令嬢'),
  await textOf('enemy-form-name'));
const hpBefore = await page.evaluate(() =>
  document.querySelector('[data-testid="enemy-hp-gauge"]')
    ?.getAttribute('aria-label') || '');
check('ボスHP20/32表示', hpBefore.includes('20 / 32'), hpBefore);
check('昼表示', (await textOf('day-night-indicator')).includes('昼'),
  await textOf('day-night-indicator'));
check('血晶1/5表示',
  (await textOf('enemy-blood-crystal')).includes('1/5'),
  await textOf('enemy-blood-crystal'));
await shot('boss-normal-form');

// 攻撃力8でリーダー攻撃 → HP20-8=12 → 超過4 → 覚醒後HP14
await page.locator('[data-testid="ally-unit"][data-card-id="moon_r03"]')
  .first().click();
await sleep(500);
await tid('enemy-leader').click();
// 攻撃演出の後に覚醒カットインが出るためポーリングで捉える
let cutinSeen = false;
for (let i = 0; i < 40 && !cutinSeen; i++) {
  await sleep(150);
  cutinSeen = await tid('anim-awakening-cutin').count() >= 1;
}
check('覚醒カットイン表示', cutinSeen);
await shot('awakening-cutin');
await sleep(2600);
check('覚醒形態名「紅月の吸血姫」表示',
  (await textOf('enemy-form-name')).includes('紅月の吸血姫'),
  await textOf('enemy-form-name'));
const hpAfter = await page.evaluate(() =>
  document.querySelector('[data-testid="enemy-hp-gauge"]')
    ?.getAttribute('aria-label') || '');
check('超過引き継ぎで覚醒後HP14/18', hpAfter.includes('14 / 18'), hpAfter);
check('強制夜化', (await textOf('day-night-indicator')).includes('夜'),
  await textOf('day-night-indicator'));
check('血晶5/5', (await textOf('enemy-blood-crystal')).includes('5/5'),
  await textOf('enemy-blood-crystal'));
const portraitSrc = await page.evaluate(() =>
  document.querySelector('[data-testid="enemy-leader-portrait"]')
    ?.getAttribute('src') || '');
check('覚醒立ち絵（夜形態）へ切替',
  portraitSrc.includes('roselia_night'), portraitSrc);
await shot('boss-awakened-form');

// スマホ横 844x390
await page.setViewportSize({ width: 844, height: 390 });
await sleep(700);
const overflow = await page.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth,
  innerW: window.innerWidth,
}));
check('スマホ横で横はみ出しなし', overflow.scrollW <= overflow.innerW + 2,
  JSON.stringify(overflow));
check('スマホ横でも形態名表示',
  (await textOf('enemy-form-name')).includes('紅月の吸血姫'));
await shot('mobile');
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase54 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
