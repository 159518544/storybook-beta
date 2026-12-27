// Phase 03.3F 独立検収パッチ統合 実ブラウザ検証（assert型）
// 一体型チェックポイント・一時強化保持・取込保護・復帰順・デバッグ制限・最大配置・3解像度
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  createProfile, createRun, availableNodes, applyEventChoice, restChoice,
  completeBattle, pendingExchangeOffers, serializeCheckpoint, CHECKPOINT_KEY, grantCards,
} from '../src/run/run.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs', '--check'], { stdio: 'inherit' });
mkdirSync(root + 'screenshots', { recursive: true });
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox'];
if (existsSync(policyPath)) args.push(`--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox', chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const screen = () => page.evaluate(() => window.__game?.getScreen());
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot({ path: root + 'screenshots/' + name });
const profile = () => page.evaluate(() => window.__game.getProfile());
const runState = () => page.evaluate(() => window.__game.getRun());
const overflow = () => page.evaluate(() =>
  document.documentElement.scrollWidth - innerWidth);
async function setCheckpoint(json) {
  await page.evaluate(([k, v]) => {
    localStorage.clear(); localStorage.setItem(k, v);
  }, [CHECKPOINT_KEY, json]);
  await page.reload(); await sleep(500);
}

// --- A) 通常画面: デバッグ開閉なし・各施設移動 ---
await page.goto(base + '?fx=skip');
await page.evaluate(() => localStorage.clear());
await page.reload(); await page.waitForSelector('[data-testid="station-hub"]');
check('通常画面にデバッグ開閉がない', await tid('debug-toggle').count() === 0);
check('副題がPhase 04.1表記',
  (await page.locator('.sub').first().innerText()).includes('Phase 04.1'));
await shot('122-audit-station-1600.png');
for (const [facility, marker] of [
  ['library', 'library-open-book'], ['workshop', 'workshop-stage'],
  ['restroom', 'rest-room-stage'], ['carriage', 'deck-room-stage'],
  ['tickets', 'ticket-office-stage'],
]) {
  await tid(`facility-${facility}`).click(); await sleep(700);
  check(`施設移動: ${facility}`, await tid(marker).count() >= 1, await screen());
  if (await tid('back-station').count()) {
    await tid('back-station').first().click(); await sleep(400);
  }
}
await tid('facility-train').click(); await sleep(700);
check('施設移動: 発着場（時空航路室）', await tid('world-select').count() === 1);
await tid('back-station').first().click(); await sleep(400);
check('境界駅へ戻れる', (await screen()) === 'station');

// --- B) 資源ありプロフィール取込→デッキ編集・カード強化・リーダー育成 ---
const rich = createProfile();
rich.coins = 500; rich.materials = 500; rich.memoryFragments = 20;
await tid('save-panel-toggle').click(); await sleep(200);
await tid('save-json').fill(serializeCheckpoint(rich));
await tid('save-import').click(); await sleep(500);
check('JSON取込で資源が反映', (await profile()).coins === 500);
await tid('facility-carriage').click(); await sleep(700);
await page.locator('[data-testid="deck-card"][data-card-id="neu_s05"] ' +
  '[data-testid="deck-remove-btn"]').click(); await sleep(300);
// Phase 06.7.2: 枚数変更は＋ボタン（カード本体クリックは詳細表示）
await page.locator('[data-testid="deck-owned-card"][data-card-id="neu_s05"] ' +
  '[data-testid="deck-add-btn"]').click(); await sleep(300);
check('デッキ編集（外して再追加で20枚）',
  (await tid('deck-count').innerText()).includes('20 / 20'));
await tid('deck-save').click(); await sleep(400);
await tid('back-station').first().click(); await sleep(400);
await tid('facility-workshop').click(); await sleep(700);
await page.locator('[data-testid="workshop-card"][data-card-id="neu_u01"]')
  .first().click(); await sleep(300);
const matBefore = (await profile()).materials;
await tid('workshop-upgrade').click(); await sleep(1200);
const afterUpgrade = await profile();
check('カード強化でLv上昇・素材消費は1回分',
  (afterUpgrade.cardLevels.neu_u01 || 1) === 2 &&
  afterUpgrade.materials < matBefore,
  JSON.stringify({ lv: afterUpgrade.cardLevels.neu_u01, mat: afterUpgrade.materials }));
await shot('123-audit-workshop.png');
await tid('back-station').first().click(); await sleep(400);
await tid('facility-restroom').click(); await sleep(700);
await tid('rest-memory-chest').click(); await sleep(400);
await tid('memory-use').click(); await sleep(1800);
const afterGrowth = await profile();
check('リーダー育成で記憶の欠片1個消費・EXP+10',
  afterGrowth.memoryFragments === 19 &&
  afterGrowth.leaderProgress.traveler.exp === 10,
  JSON.stringify(afterGrowth.leaderProgress.traveler));
await page.reload(); await sleep(600);
const reloadedProfile = await profile();
check('再読み込み後も育成・強化・資源が保持（二重消費なし）',
  reloadedProfile.memoryFragments === 19 &&
  reloadedProfile.cardLevels.neu_u01 === 2 &&
  reloadedProfile.materials === afterUpgrade.materials);

// --- C) 不正JSON取込で既存データ保護 ---
const storageBefore = await page.evaluate(k => localStorage.getItem(k), CHECKPOINT_KEY);
const badIncoming = createProfile(); badIncoming.coins = 999;
await tid('save-panel-toggle').click(); await sleep(200);
await tid('save-json').fill(JSON.stringify(
  { profile: badIncoming, run: { version: 'invalid' } }));
await tid('save-import').click(); await sleep(400);
check('不正JSON取込で金貨・画面・保存が不変',
  (await profile()).coins === 500 && (await screen()) === 'station' &&
  await page.evaluate(k => localStorage.getItem(k), CHECKPOINT_KEY) === storageBefore);
check('取込失敗が通知される',
  (await page.locator('#message').innerText()).includes('読み込み失敗'));

// --- D) 一時強化: 修理屋→休憩で全枚数外す→再読み込み→ボス前再採用 ---
// 星座マップではseed15が修理屋(第1層)→休憩(第2層)→中ボス前へ辿れる
// （旧マップseed1相当の再現手順を実UIで実施）
await page.goto(base + '?debug=1&fast=1&fx=skip');
// 所持枚数方式: 差し替え先として neu_u08 を1枚所持した状態で出発する
const pBuff = createProfile(); grantCards(pBuff, ['neu_u08']);
await setCheckpoint(serializeCheckpoint(pBuff, null));
await sleep(600);
if (!(await tid('debug-seed').count())) {
  await tid('debug-toggle').click(); await sleep(300);
}
await tid('debug-seed').fill('15');
await tid('debug-depart').click(); await sleep(800);
check('seed15で出発してマップ表示', (await screen()) === 'map', await screen());
await page.locator('[data-testid="map-node"][data-node-id="s1-center"]').click();
await sleep(900);
check('修理屋イベントへ進める', (await screen()) === 'event', await screen());
await page.locator('[data-testid="event-choice"][data-choice-id="buff"]').click();
await sleep(500);
await page.locator('[data-testid="temp-buff"][data-buff-id="toy-repair"]').click();
await sleep(400);
await page.locator('[data-testid="temp-target"][data-card-id="neu_u05"]').click();
await sleep(600);
await tid('event-confirm').click(); await sleep(600);
let runNow = await runState();
check('修理屋でneu_u05に一時強化が付く',
  runNow.tempBuffs['toy-repair'] === 'neu_u05', JSON.stringify(runNow.tempBuffs));
await page.locator('[data-testid="map-node"][data-node-id="s2-center"]').click();
await sleep(900);
check('休憩地点へ進める', (await screen()) === 'rest', await screen());
await tid('rest-edit').click(); await sleep(500);
await page.locator('[data-testid="deck-card"][data-card-id="neu_u05"]').click();
await sleep(300);
await page.locator('[data-testid="pool-card"][data-card-id="neu_u08"]').click();
await sleep(300);
await tid('deck-edit-confirm').click(); await sleep(600);
runNow = await runState();
check('休憩編集で強化対象の全枚数を外して確定できる',
  (await screen()) === 'map' && !runNow.deck.includes('neu_u05') &&
  runNow.tempBuffs['toy-repair'] === 'neu_u05', await screen());
await page.reload(); await sleep(600);
check('冒険途中保存からマップへ復元', (await screen()) === 'map', await screen());
runNow = await runState();
check('一時強化対象をデッキから外しても保存・復元できる',
  runNow.tempBuffs['toy-repair'] === 'neu_u05' &&
  !runNow.deck.includes('neu_u05'));
await shot('124-audit-map-tempbuff.png');
await page.locator('[data-testid="map-node"][data-node-id="midboss"]').click();
await sleep(900);
check('中ボス前準備へ進める', (await screen()) === 'bossprep', await screen());
await tid('bossprep-edit-open').click(); await sleep(400);
await page.locator('[data-testid="deck-card"][data-card-id="neu_u08"]').click();
await sleep(300);
await page.locator('[data-testid="pool-card"][data-card-id="neu_u05"]').click();
await sleep(300);
await tid('deck-edit-confirm').click(); await sleep(500);
runNow = await runState();
check('ボス前再採用で一時強化が保持され効果が戻る',
  runNow.deck.includes('neu_u05') &&
  runNow.tempBuffs['toy-repair'] === 'neu_u05');
await shot('125-audit-bossprep-readopt.png');
await page.reload(); await sleep(600);
check('ボス前準備画面へ復帰する', (await screen()) === 'bossprep', await screen());

// --- E) 交換画面への復帰（JSON取込・再読み込み） ---
const p3 = createProfile(); const r3 = createRun(p3, { seed: 1 });
const elite = availableNodes(r3).find(n => n.type === 'elite');
completeBattle(p3, r3, elite.id, { winner: 'player', endHp: 27 });
check('交換保留状態を用意', pendingExchangeOffers(r3).length > 0);
await setCheckpoint(serializeCheckpoint(p3, r3));
check('再読み込みで交換画面へ復帰', (await screen()) === 'exchange', await screen());
await shot('126-audit-exchange-resume.png');
const coinsBeforeSkip = (await profile()).coins;
for (let i = 0; i < 5 && (await screen()) === 'exchange'; i++) {
  await tid('exchange-skip').click(); await sleep(500);
}
check('交換スキップでマップへ・報酬二重取得なし',
  (await screen()) === 'map' && (await profile()).coins === coinsBeforeSkip);
await page.reload(); await sleep(600);
check('交換解決後は再出現しない', (await screen()) === 'map', await screen());

// --- F) debug=1でデバッグ利用可・最大配置5体/手札8枚 ---
await page.goto(base + '?debug=1&fast=1');
await page.evaluate(() => localStorage.clear());
await page.reload(); await page.waitForSelector('[data-testid="debug-toggle"]');
check('?debug=1でデバッグ開閉が表示される',
  await tid('debug-toggle').count() === 1);
if (!(await tid('debug-start-battle').count())) {
  await tid('debug-toggle').click(); await sleep(300);
}
await tid('debug-start-battle').click(); await sleep(500);
await tid('mulligan-confirm').click(); await sleep(400);
const drawer = tid('debug-drawer');
if (await drawer.count() && !(await drawer.evaluate(d => d.open)))
  await tid('debug-drawer-toggle').click();
await sleep(200);
await tid('debug-scenario-full').click(); await sleep(500);
const boardInfo = await page.evaluate(() => ({
  ally: document.querySelectorAll('[data-testid="ally-unit"]').length,
  enemy: document.querySelectorAll('[data-testid="enemy-unit"]').length,
  hand: document.querySelectorAll('[data-testid="hand-card"]').length,
  overflow: document.documentElement.scrollWidth - innerWidth,
}));
check('双方盤面5体・手札8枚の最大配置',
  boardInfo.ally === 5 && boardInfo.enemy === 5 && boardInfo.hand === 8,
  JSON.stringify(boardInfo));
await shot('127-audit-max-board-1600.png');

// --- G) 1280x720・スマートフォン横画面 ---
await page.setViewportSize({ width: 1280, height: 720 });
await sleep(400);
check('1280x720で横はみ出しなし', await overflow() <= 1);
await shot('128-audit-max-board-1280.png');
await page.setViewportSize({ width: 844, height: 390 });
await sleep(400);
check('スマートフォン横画面で横はみ出しなし', await overflow() <= 1,
  String(await overflow()));
await shot('129-audit-max-board-mobile.png');
await page.goto(base + '?fx=skip');
await sleep(600);
check('スマートフォン横画面で境界駅が表示される',
  await tid('station-hub').count() === 1 && await overflow() <= 1);
await shot('130-audit-station-mobile.png');

check('コンソールエラーなし', errors.length === 0, errors.join(' | '));
console.log(`\n${checks - failures}/${checks} passed`);
await browser.close();
process.exit(failures ? 1 : 0);
