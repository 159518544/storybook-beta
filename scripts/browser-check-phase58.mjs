// Phase 58 ロザリアのスキルで夜→王都の使用人／仮面舞踏会の女主人を召喚
// 疾走バッジが付かず吸血バッジのみであること、詳細注記、
// 敵フォロワーへ攻撃可能・敵リーダーへ攻撃不可を実ブラウザで確認する。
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
  { path: join(root, `screenshots/phase58-${name}.png`) });

const indexHtml = readFileSync(root + 'index.html', 'utf8');
const devHtml = readFileSync(root + 'dev.html', 'utf8');
check('通常版に検証ロジック混入なし',
  !indexHtml.includes('ensureRoseliaPlayableForDev') &&
  !indexHtml.includes('dev11-panel'));
check('通常版Phase 58表示',
  indexHtml.includes("BUILD_PHASE_LABEL = 'Phase 58'"));
check('検証版Phase 58表示',
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 58'"));

const DECK = Array(20).fill('moon_n01');
function moonState(hand) {
  const profile = createProfile();
  profile.unlockedLeaders.push('roselia');
  const state = buildCustomBattleState(profile, 'roselia-final-boss', {
    leaderId: 'roselia', leaderLevel: 1,
    player: { hand, deck: DECK, board: [], graveyard: [], destroyed: 0 },
    enemy: { hand: [], deck: DECK, board: ['moon_n06'], graveyard: [],
      destroyed: 0 },
    moon: { phase: 'day', bloodCrystal: [3, 1] }, seed: 7,
  });
  const b = Battle.deserialize(state);
  b.current = 0; b.mana = [8, 8]; b.maxMana = [8, 8];
  b.ownTurns = [8, 8]; b.playerTurns = 16;
  b.skillUsed = [false, false];
  return JSON.stringify(b.serialize());
}
async function loadState(json) {
  const panelHidden = await page.evaluate(() =>
    document.querySelector('[data-testid="dev11-panel"]').hidden);
  if (panelHidden) { await tid('dev11-toggle').click(); await sleep(300); }
  await page.evaluate(j => {
    document.querySelector('[data-testid="dev11-battle-json"]').value = j;
    document.querySelector('[data-testid="dev11-enemy"]').value =
      'roselia-final-boss';
  }, json);
  await page.getByRole('button', { name: '戦闘JSONを読込' }).click();
  await sleep(1400);
  const panelHidden2 = await page.evaluate(() =>
    document.querySelector('[data-testid="dev11-panel"]').hidden);
  if (!panelHidden2) { await tid('dev11-toggle').click(); await sleep(300); }
}

await page.goto('file://' + root + 'dev.html?autotest=1&fx=skip');
await sleep(900);
check('検証パネル表示', await tid('dev11-toggle').count() === 1);
await tid('dev11-toggle').click(); await sleep(300);
await tid('dev11-rich').click(); await sleep(400);

for (const [cardId, label] of [['moon_n05', '王都の使用人'],
    ['moon_sr01', '仮面舞踏会の女主人']]) {
  await loadState(moonState([cardId]));
  // スキル「昼夜の境界」で夜にする
  await tid('leader-skill').click(); await sleep(600);
  check(`${label}: スキルメニュー表示`,
    await tid('roselia-skill-menu').count() === 1);
  await tid('roselia-skill-day-night-boundary').click(); await sleep(1200);
  const phaseText = await page.evaluate(() => document.body.textContent);
  check(`${label}: 夜になった`, phaseText.includes('夜'));
  // 手札から召喚
  await page.locator(`[data-testid="hand-card"][data-card-id="${cardId}"]`)
    .first().click();
  await sleep(1400);
  const unit = page.locator(
    `[data-testid="ally-unit"][data-card-id="${cardId}"]`).first();
  check(`${label}: 盤面に出た`, await unit.count() === 1);
  const badges = await unit.evaluate(el =>
    [...el.querySelectorAll('.unit-badge')].map(b => b.dataset.state));
  check(`${label}: 吸血バッジのみで疾走バッジなし`,
    badges.includes('吸血') && !badges.includes('疾走'),
    JSON.stringify(badges));
  const cls = await unit.evaluate(el => el.className);
  check(`${label}: 攻撃可能表示（吸血の即時攻撃）`,
    cls.includes('attackable'), cls);
  // 詳細注記
  await unit.hover(); await sleep(600);
  const note = await tid('detail-lifesteal-note').textContent()
    .catch(() => '');
  check(`${label}: 詳細に吸血注記（疾走ではない）`,
    (note || '').includes('疾走ではありません'), note || '');
  const kw = await tid('detail-current-keywords').textContent()
    .catch(() => '');
  check(`${label}: 現在の能力は吸血のみ`,
    (kw || '').includes('吸血') && !(kw || '').includes('疾走'), kw || '');
  await shot(cardId === 'moon_n05' ? 'servant-night' : 'hostess-night');
  // 攻撃対象: 敵フォロワーは選べるが敵リーダーは選べない
  await unit.click(); await sleep(600);
  const enemyCls = await tid('enemy-unit').first()
    .evaluate(el => el.className);
  check(`${label}: 敵フォロワーが攻撃対象`, enemyCls.includes('targetable'),
    enemyCls);
  const leaderTargetable = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="enemy-leader"]')]
      .some(el => el.className.includes('targetable')));
  check(`${label}: 敵リーダーは攻撃対象でない`, !leaderTargetable);
  await shot(cardId === 'moon_n05' ? 'servant-targets' : 'hostess-targets');
}

// スマホ横 844x390 はみ出しなし
await page.setViewportSize({ width: 844, height: 390 });
await sleep(700);
const bounds = await page.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth,
  innerW: window.innerWidth }));
check('スマホ横ではみ出しなし', bounds.scrollW <= bounds.innerW + 2,
  JSON.stringify(bounds));
await shot('mobile');
check('ページエラーなし', errors.length === 0, errors.join(' | '));

await browser.close();
console.log(`phase58 browser: ${checks - failures}/${checks}`);
if (failures) process.exit(1);
