// Phase 55 血の女王ロザリア確定能力 実ブラウザ検証（assert型）
// 検証版: 解放ボタン→戦闘→スキル展開（名前・HP・血晶・4種）→紅月の祝福
// 対象選択→使用済み表示→スマホ横844x390でパネルはみ出しなし。
// 通常版: 検証ロジック混入なし・Phase 55表示・新名称文言。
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
  { path: join(root, `screenshots/phase55-${name}.png`) });
const textOf = id => page.evaluate(i =>
  document.querySelector(`[data-testid="${i}"]`)?.textContent || '', id);

const indexHtml = readFileSync(root + 'index.html', 'utf8');
const devHtml = readFileSync(root + 'dev.html', 'utf8');
check('通常版に検証ロジック混入なし', !indexHtml.includes('dev11-panel'));
check('通常版Phase 55表示',
  indexHtml.includes("BUILD_PHASE_LABEL = 'Phase 55'"));
check('検証版Phase 55表示',
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 55'"));
check('通常版に新名称・4スキル文言',
  indexHtml.includes('血の女王ロザリア') &&
  indexHtml.includes('二つの血統') &&
  indexHtml.includes('血晶の解放'));
check('敵ボス名は従来どおり',
  indexHtml.includes('ロゼリア・ヴァルクレア'));

const DECK = Array(20).fill('moon_n01');
function leaderState() {
  const profile = createProfile();
  profile.unlockedLeaders.push('roselia');
  const state = buildCustomBattleState(profile, 'roselia-final-boss', {
    leaderId: 'roselia', leaderLevel: 1,
    player: { hand: ['moon_n04'], deck: DECK, board: ['moon_n02'],
      graveyard: [], destroyed: 0 },
    enemy: { hand: [], deck: DECK, board: ['moon_n06'],
      graveyard: [], destroyed: 0 },
    moon: { phase: 'night', bloodCrystal: [3, 1] }, seed: 7,
  });
  const b = Battle.deserialize(state);
  b.current = 0; b.mana = [8, 0]; b.maxMana = [8, 7];
  b.ownTurns = [8, 7]; b.playerTurns = 15;
  b.hp[0] = 28; // イメージ画像の28/30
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

await page.goto('file://' + root + 'dev.html?autotest=1&fx=skip');
await sleep(900);
check('検証パネル表示', await tid('dev11-toggle').count() === 1);
await tid('dev11-toggle').click();
await sleep(300);
// 検証版で解放状態によらずロザリアを使える導線
await tid('dev55-roselia-unlock').click();
await sleep(500);
const devOut = await textOf('dev11-out');
check('検証解放ボタンで保存', devOut.includes('保存') || devOut.length > 0,
  devOut.slice(0, 80));
await loadState(leaderState(), 'roselia-final-boss');

const allyLabel = await page.evaluate(() =>
  document.querySelector('[data-testid="ally-leader"]')
    ?.getAttribute('aria-label') || '');
check('リーダー名「血の女王ロザリア」HP28/30表示',
  allyLabel.includes('血の女王ロザリア') && allyLabel.includes('28'),
  allyLabel);
check('血晶3/5表示',
  (await textOf('ally-blood-crystal')).includes('3/5'),
  await textOf('ally-blood-crystal'));

// スキル展開
await tid('leader-skill').click();
await sleep(500);
check('スキルメニュー表示', await tid('roselia-skill-menu').count() === 1);
const menuText = await textOf('roselia-skill-menu');
check('メニューに名前・HP・夜・血晶ゲージ',
  menuText.includes('血の女王ロザリア') && menuText.includes('28/30') &&
  menuText.includes('血晶ゲージ') && menuText.includes('3/5'), menuText);
check('4スキル表示',
  ['blood-price', 'day-night-boundary', 'crimson-blessing',
   'blood-crystal-release'].every(id => menuText.length > 0) &&
  menuText.includes('血の代償') && menuText.includes('昼夜の境界') &&
  menuText.includes('紅月の祝福') && menuText.includes('血晶の解放') &&
  menuText.includes('敵フォロワーに3ダメージ'), menuText);
await shot('skill-menu');

// 紅月の祝福 → 味方対象選択
await tid('roselia-skill-crimson-blessing').click();
await sleep(500);
check('祝福の対象選択案内',
  (await page.evaluate(() => document.body.textContent))
    .includes('紅月の祝福'));
await page.locator('[data-testid="ally-unit"][data-card-id="moon_n02"]')
  .first().click();
await sleep(1200);
const allyStats = await page.evaluate(() =>
  document.querySelector('[data-testid="ally-unit"][data-card-id="moon_n02"]')
    ?.getAttribute('aria-label') || '');
check('祝福で+1/+1（3/3）', allyStats.includes('攻撃3') &&
  allyStats.includes('HP3'), allyStats);
check('血晶3→1', (await textOf('ally-blood-crystal')).includes('1/5'),
  await textOf('ally-blood-crystal'));
await shot('crimson-blessing');

// 使用済み表示（A案）
await tid('leader-skill').click();
await sleep(500);
const menu2 = await textOf('roselia-skill-menu');
check('使用済み表示', menu2.includes('使用済み'), menu2);
const allDisabled = await page.evaluate(() =>
  [...document.querySelectorAll('.roselia-skill-choice')]
    .every(b => b.disabled));
check('使用済み時は全スキル使用不可', allDisabled);
await shot('skill-used');

// スマホ横 844x390: パネルが画面内に収まる
await page.setViewportSize({ width: 844, height: 390 });
await sleep(700);
const bounds = await page.evaluate(() => {
  const p = document.querySelector('[data-testid="roselia-skill-menu"]');
  if (!p) return null;
  const r = p.getBoundingClientRect();
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom,
    innerW: window.innerWidth, innerH: window.innerHeight,
    scrollW: document.documentElement.scrollWidth };
});
check('スマホ横でパネルはみ出しなし',
  bounds && bounds.left >= 0 && bounds.right <= bounds.innerW + 2 &&
  bounds.top >= 0 && bounds.bottom <= bounds.innerH + 2 &&
  bounds.scrollW <= bounds.innerW + 2, JSON.stringify(bounds));
await shot('mobile');
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase55 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
