// Phase 52 月影不具合修正＋おもちゃHard確認 実ブラウザ検証（assert型）
// 検証版: 守護姫・夜で敵2体を選択して破壊／吸血姫・夜で味方に吸血バッジ／
// おもちゃHardボスHP40表示／スマホ横。通常版: 検証ロジック混入なし・Phase表示。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { Battle } from '../src/engine/engine.js';
import { createProfile, createRun, buildBattleConfig,
  ensureDifficultyProgress } from '../src/run/run.js';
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
  { path: join(root, `screenshots/phase52-${name}.png`) });

const indexHtml = readFileSync(root + 'index.html', 'utf8');
const devHtml = readFileSync(root + 'dev.html', 'utf8');
check('通常版に月影DEV操作がない', !indexHtml.includes('dev48-moon'));
check('通常版Phase 52表示',
  indexHtml.includes("BUILD_PHASE_LABEL = 'Phase 52'"));
check('検証版Phase 52表示',
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 52'"));

// 戦闘状態JSONを組み立てて検証版へ読み込む
const DECK = Array(20).fill('moon_n01');
function moonState({ hand, board, enemyBoard, phase }) {
  const profile = createProfile();
  profile.unlockedLeaders.push('roselia');
  const state = buildCustomBattleState(profile, 'roselia-final-boss', {
    leaderId: 'roselia', leaderLevel: 30,
    player: { hand, deck: DECK, board, graveyard: [], destroyed: 0 },
    enemy: { hand: [], deck: DECK, board: enemyBoard, graveyard: [],
      destroyed: 0 },
    moon: { phase }, seed: 7,
  });
  const b = Battle.deserialize(state);
  b.current = 0; b.mana = [8, 0]; b.maxMana = [8, 7];
  b.ownTurns = [8, 7]; b.playerTurns = 15;
  for (const u of b.board[0]) { u.summonedTurn = 0; u.attacked = false; }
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

await page.goto('file://' + root + 'dev.html?autotest=1');
await sleep(900);
check('検証パネル表示', await tid('dev11-toggle').count() === 1);
await tid('dev11-toggle').click();
await sleep(300);
await tid('dev11-rich').click();
await sleep(400);

// 1. 守護姫・夜: 敵3体から2体を選択して破壊（1体目で即確定しない）
await loadState(moonState({ hand: ['moon_gur01'], board: [],
  enemyBoard: ['moon_n01', 'moon_n02', 'moon_n03'], phase: 'night' }),
  'roselia-final-boss');
check('敵3体表示', await tid('enemy-unit').count() === 3);
await page.locator('[data-testid="hand-card"][data-card-id="moon_gur01"]')
  .first().click();
await sleep(500);
await tid('enemy-unit').nth(0).click();
await sleep(500);
check('1体目選択ではまだ破壊されない',
  await tid('enemy-unit').count() === 3);
const msg = await page.evaluate(() =>
  document.body.textContent.includes('最大2体選んでください（1/2'));
check('選択中メッセージ（1/2）', msg);
await shot('guardian-select');
await tid('enemy-unit').nth(1).click();
await sleep(1600);
check('2体破壊されて敵1体', await tid('enemy-unit').count() === 1,
  `count=${await tid('enemy-unit').count()}`);
check('守護姫が盤面にいる',
  await page.locator('[data-testid="ally-unit"][data-card-id="moon_gur01"]')
    .count() === 1);
await shot('guardian-destroyed');

// 2. 吸血姫・夜: 味方フォロワーに吸血バッジ表示
await loadState(moonState({ hand: ['moon_ur01'],
  board: ['moon_n01', 'moon_n02'], enemyBoard: ['moon_n06'],
  phase: 'day' }), 'roselia-final-boss');
await page.locator('[data-testid="hand-card"][data-card-id="moon_ur01"]')
  .first().click();
await sleep(500);
await tid('day-night-choice-night').click();
await sleep(1600);
const badges = await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="ally-unit"]')].map(el => [
    el.dataset.cardId,
    [...el.querySelectorAll('.unit-badge')].map(b => b.dataset.state)]));
check('味方全員に吸血バッジ',
  badges.length === 3 && badges.every(([, bs]) => bs.includes('吸血')),
  JSON.stringify(badges));
await shot('lifesteal-badges');
// 詳細パネルでも現在の能力に吸血が出る
await page.locator('[data-testid="ally-unit"][data-card-id="moon_n01"]')
  .first().hover();
await sleep(600);
const detail = await tid('detail-current-keywords').textContent()
  .catch(() => '');
check('詳細に現在の能力：吸血', (detail || '').includes('吸血'), detail);

// 3. おもちゃHardボスHP40表示
{
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl'))
    p.unlockedLeaders.push('doll-girl');
  ensureDifficultyProgress(p);
  const run = createRun(p, { seed: 40, difficulty: 'hard' });
  const b = new Battle(buildBattleConfig(p, run, 'finalboss'));
  b.mulligan([]);
  await loadState(JSON.stringify(b.serialize()), 'forgotten-doll-girl');
  const hpText = await page.evaluate(() =>
    document.querySelector('[data-testid="enemy-hp-gauge"]')
      ?.getAttribute('aria-label') || '');
  check('HardボスHP40/40表示', hpText.includes('40 / 40'), hpText);
  await shot('toy-hard-boss');
}

// スマホ横 844x390
await page.setViewportSize({ width: 844, height: 390 });
await sleep(700);
const overflow = await page.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth,
  innerW: window.innerWidth,
}));
check('スマホ横で横はみ出しなし', overflow.scrollW <= overflow.innerW + 2,
  JSON.stringify(overflow));
await shot('mobile');
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase52 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
