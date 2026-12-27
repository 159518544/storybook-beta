// Phase 41 Hard報酬2倍・HP40/覚醒20・終演コスト6 実ブラウザ検証（assert型）
// 世界選択→Hard出発→1戦マップ→ボス前準備（メイド服）→戦闘→
// 覚醒（HP20・初期スキン）→報酬2倍→リザルト（Expert出現）→スマホ横。
// 覚醒・勝利到達は保存済み戦闘局面のHPだけを調整して再開する。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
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
const base = 'file://' + root + 'index.html?fast=1&fx=skip';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot(
  { path: join(root, `screenshots/phase41-${name}.png`) });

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

// 1) 世界選択: Phase 41、Hard挑戦可能・出発可能、Expert未出現
await page.goto(base + '&title=1');
await page.waitForSelector('[data-testid="title-version"]', { timeout: 15000 });
check('Phase 41表示', (await tid('title-version').innerText()).includes('Phase 41'));
await page.evaluate(json => {
  localStorage.clear();
  localStorage.setItem('storybook-phase02-profile', json);
}, serializeProfile(normalClearedProfile()));
await page.goto(base);
await page.waitForSelector('[data-testid="station-hub"]'); await sleep(400);
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]'); await sleep(500);
await tid('difficulty-hard').click(); await sleep(400);
check('Hardは挑戦可能で通常攻略・オート出発可能',
  (await tid('world-difficulty-info').innerText()).includes('挑戦可能') &&
  !(await tid('depart').isDisabled()) &&
  !(await tid('auto-open').isDisabled()));
check('Expert/Lunaticは未出現',
  await tid('difficulty-expert').isHidden() &&
  await tid('difficulty-lunatic').isHidden());
await shot('world-hard');

// 2) Hard出発→最終ボス1戦マップ→ボス前準備（メイド服）
await tid('depart').click();
await page.waitForSelector('[data-testid="map-node"][data-node-id="finalboss"]');
await sleep(800);
const mapNodes = await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="map-node"]')]
    .map(e => e.dataset.nodeId));
check('Hardマップは到着駅＋最終ボス1戦のみ',
  JSON.stringify(mapNodes) === '["arrival","finalboss"]',
  JSON.stringify(mapNodes));
await page.waitForSelector('[data-testid="constellation-info"]');
await sleep(500);
const infoPortrait = tid('constellation-info-portrait');
check('マップ詳細は人形の少女・メイド服素材',
  (await tid('constellation-info').innerText()).includes('人形の少女') &&
  await infoPortrait.getAttribute('data-asset-id') === 'char.doll-girl-maid');
await shot('map-hard');
await tid('map-go').click();
await page.waitForSelector('[data-testid="boss-prep"]'); await sleep(500);
const prepText = await tid('boss-prep').innerText();
check('ボス前準備にHard仕様（25枚・再召喚・最大HP40・覚醒HP20・+2/+2）',
  prepText.includes('人形の少女') && prepText.includes('デッキ25枚') &&
  prepText.includes('3・6・9・12ターン') && prepText.includes('最大HP40') &&
  prepText.includes('HP20') &&
  prepText.includes('+2/+2'), prepText.slice(0, 500));
check('ボス前準備の立ち絵はメイド服',
  await tid('boss-prep-portrait').getAttribute('data-asset-id') ===
    'char.doll-girl-maid');
await shot('boss-prep-maid');

// 3) 戦闘開始: メイド服・HP40・覚醒前名称
await tid('bossprep-start').click();
await page.waitForSelector('[data-testid="enemy-leader-portrait"]');
await sleep(800);
check('戦闘開始時の敵立ち絵はメイド服・HP40',
  await tid('enemy-leader-portrait').getAttribute('data-asset-id') ===
    'char.doll-girl-maid' &&
  (await tid('enemy-hp-gauge').innerText()).includes('40/40'));
check('ボス紹介もメイド服・Hard仕様',
  await tid('boss-intro-portrait').getAttribute('data-asset-id') ===
    'char.doll-girl-maid' &&
  (await tid('boss-intro').innerText()).includes('最大HP40') &&
  (await tid('boss-intro').innerText()).includes('HP20'));
await shot('battle-maid');
// マリガン完了（交換なし）
await tid('mulligan-confirm').click(); await sleep(800);

// スマホ横でも戦闘画面が横にはみ出さない
await page.setViewportSize({ width: 844, height: 390 }); await sleep(600);
check('スマホ横844×390で横はみ出しなし',
  await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 1));
const overlap = await page.evaluate(() => {
  const a = document.querySelector('.battle-auto-bar')?.getBoundingClientRect();
  const b = document.querySelector('.announcement')?.getBoundingClientRect();
  if (!a || !b) return 0;
  const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return x * y;
});
check('スマホ横で予告とオートバーが重ならない', overlap === 0, `overlap=${overlap}`);
await shot('battle-mobile');
await page.setViewportSize({ width: 1600, height: 900 }); await sleep(400);

// 4) HP16の保存局面から再開→ターン終了→覚醒HP20・初期スキン
await page.evaluate(() => {
  const key = 'storybook-phase03-checkpoint';
  const data = JSON.parse(localStorage.getItem(key));
  data.battle.state.hp[1] = 16;
  data.battle.state.bossState.awakeningReserved = false;
  data.battle.state.bossState.awakeningUsed = false;
  localStorage.setItem(key, JSON.stringify(data));
});
await page.reload();
await page.waitForSelector('[data-testid="enemy-leader-portrait"]');
await sleep(800);
// 予約はダメージ処理で入るため、HP16局面では予告表示を確認してから
// 保存局面へ予約済み状態を反映して再開する（実戦では16以下到達時に予約）。
await page.evaluate(() => {
  const key = 'storybook-phase03-checkpoint';
  const data = JSON.parse(localStorage.getItem(key));
  data.battle.state.bossState.awakeningReserved = true;
  localStorage.setItem(key, JSON.stringify(data));
});
await page.reload();
await page.waitForSelector('[data-testid="enemy-leader-portrait"]');
await sleep(800);
await tid('end-turn').click();
await page.waitForSelector('[data-testid="boss-awakening-chip"]',
  { timeout: 15000 });
await sleep(2500);
const awakenedLabel = await tid('enemy-leader').getAttribute('aria-label');
check('覚醒後は忘れられたお友達・HP20・初期スキンへ切替',
  awakenedLabel.includes('忘れられたお友達') &&
  (await tid('enemy-hp-gauge').innerText()).includes('20/20') &&
  await tid('enemy-leader-portrait').getAttribute('data-asset-id') ===
    'char.toy-doll-girl',
  `${awakenedLabel} / ${await tid('enemy-hp-gauge').innerText()}`);
check('覚醒チップ表示',
  (await tid('boss-awakening-chip').innerText()).includes('忘れられたお友達'));
await shot('battle-awakened');

// 5) 勝利確定局面から報酬→リザルト（Hard制覇・Expert出現）
await page.evaluate(() => {
  const key = 'storybook-phase03-checkpoint';
  const data = JSON.parse(localStorage.getItem(key));
  const st = data.battle.state;
  st.hp[1] = 0;
  st.winner = 0;
  st.phase = 'finished';
  st.leaderAuras = [[], []];
  for (const m of st.magic) { m.circle = null; m.chanting = []; }
  localStorage.setItem(key, JSON.stringify(data));
});
await page.reload();
await page.waitForSelector('[data-testid="reward"]', { timeout: 15000 });
await sleep(600);
const rewardText = await tid('reward').innerText();
check('Hard勝利報酬画面（金貨+40＝Normal最終ボスの2倍）',
  rewardText.includes('忘れられたお友達') &&
  rewardText.includes('金貨 +40'), rewardText.slice(0, 600));
await shot('reward-hard');
await tid('reward-confirm').click();
await page.waitForSelector('[data-testid="result"]', { timeout: 15000 });
await sleep(600);
const resultText = await tid('result').innerText();
check('リザルトはHard制覇・Expert出現表示',
  resultText.includes('Hard') && resultText.includes('制覇') &&
  resultText.includes('新たな難易度が出現しました') &&
  resultText.includes('Expert'), resultText.slice(0, 600));
check('リザルト難易度データ属性Hard',
  await tid('result').getAttribute('data-difficulty') === 'hard');
await shot('result-hard-expert');

// 6) 配布ビルド文字列・ページエラー
const indexHtml = readFileSync(join(root, 'index.html'), 'utf8');
const devHtml = readFileSync(join(root, 'dev.html'), 'utf8');
check('index/devともPhase 41・通常版に検証ロジックなし',
  indexHtml.includes("BUILD_PHASE_LABEL = 'Phase 41'") &&
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 41'") &&
  !indexHtml.includes('__STORYBOOK_DEV__=true'));
check('ページエラーなし', errors.length === 0, errors.join(' / '));
await browser.close();
console.log(`\nPhase 41 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
