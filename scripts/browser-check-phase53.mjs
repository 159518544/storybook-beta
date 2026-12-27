// Phase 53 墓地召喚時の登場時効果確認 実ブラウザ検証（assert型）
// 検証版: 守護姫・昼で墓地の血に飢えた眷属2体を召喚しても自傷しない／
// 詳細の「登場時」用語説明が生成・コピー召喚では不発と明示される／スマホ横。
// 通常版: 検証ロジック混入なし・Phase表示。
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
  { path: join(root, `screenshots/phase53-${name}.png`) });

const indexHtml = readFileSync(root + 'index.html', 'utf8');
const devHtml = readFileSync(root + 'dev.html', 'utf8');
check('通常版に月影DEV操作がない', !indexHtml.includes('dev48-moon'));
check('通常版Phase 53表示',
  indexHtml.includes("BUILD_PHASE_LABEL = 'Phase 53'"));
check('検証版Phase 53表示',
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 53'"));

// 墓地に血に飢えた眷属（登場時：自傷2）だけがある昼の戦闘状態
const DECK = Array(20).fill('moon_n01');
function moonState() {
  const profile = createProfile();
  profile.unlockedLeaders.push('roselia');
  const state = buildCustomBattleState(profile, 'roselia-final-boss', {
    leaderId: 'roselia', leaderLevel: 30,
    player: { hand: ['moon_gur01'], deck: DECK, board: [],
      graveyard: ['moon_n04'], destroyed: 0 },
    enemy: { hand: [], deck: DECK, board: ['moon_n06'],
      graveyard: [], destroyed: 0 },
    moon: { phase: 'day' }, seed: 7,
  });
  const b = Battle.deserialize(state);
  b.current = 0; b.mana = [8, 0]; b.maxMana = [8, 7];
  b.ownTurns = [8, 7]; b.playerTurns = 15;
  return { json: JSON.stringify(b.serialize()), hp: b.hp[0],
    maxHp: b.maxHp[0] };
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

const { json, hp, maxHp } = moonState();
await loadState(json, 'roselia-final-boss');
const hpBefore = await page.evaluate(() =>
  document.querySelector('[data-testid="ally-hp-gauge"]')
    ?.getAttribute('aria-label') || '');
check(`開始時HP${hp}/${maxHp}表示`,
  hpBefore.includes(`${hp} / ${maxHp}`), hpBefore);

// 詳細の「登場時」用語説明（生成・コピー召喚では不発）
await page.locator('[data-testid="hand-card"][data-card-id="moon_gur01"]')
  .first().hover();
await sleep(600);
const detailText = await page.evaluate(() =>
  document.querySelector('[data-testid="card-detail"]')
    ?.textContent || '');
check('詳細に守護姫の墓地召喚・登場時不発の説明',
  detailText.includes('登場時効果は発動しない') &&
  detailText.includes('生成・コピー召喚では不発'),
  detailText.slice(0, 200));
await shot('guardian-detail');

// 守護姫を昼に召喚: 眷属2体が出ても自傷しない
await page.locator('[data-testid="hand-card"][data-card-id="moon_gur01"]')
  .first().click();
await sleep(1800);
check('守護姫が盤面にいる',
  await page.locator('[data-testid="ally-unit"][data-card-id="moon_gur01"]')
    .count() === 1);
check('血に飢えた眷属が2体召喚される',
  await page.locator('[data-testid="ally-unit"][data-card-id="moon_n04"]')
    .count() === 2);
const hpAfter = await page.evaluate(() =>
  document.querySelector('[data-testid="ally-hp-gauge"]')
    ?.getAttribute('aria-label') || '');
check('登場時自傷が発生せずHP不変',
  hpAfter.includes(`${hp} / ${maxHp}`), hpAfter);
await shot('guardian-day-summon');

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
console.log(`phase53 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
