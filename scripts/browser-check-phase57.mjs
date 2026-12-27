// Phase 57 検証版で血の女王ロザリアを初期状態から通常導線で操作する
// 実ブラウザ検証（assert型）。解放ボタンは押さない。
// タイトル→境界駅→デッキ編成室（リーダー切替・月影カード編集・保存）
// →時空航路室（月影の国Normal）→出発→マップ→通常戦→マリガン
// →血晶ゲージ・スキル展開・血の代償使用→スマホ横844x390。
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
  { path: join(root, `screenshots/phase57-${name}.png`) });
const textOf = id => page.evaluate(i =>
  document.querySelector(`[data-testid="${i}"]`)?.textContent || '', id);
const profile = () => page.evaluate(() => window.__game.getProfile());

const indexHtml = readFileSync(root + 'index.html', 'utf8');
const devHtml = readFileSync(root + 'dev.html', 'utf8');
check('通常版に検証ロジック混入なし',
  !indexHtml.includes('ensureRoseliaPlayableForDev') &&
  !indexHtml.includes('dev11-panel'));
check('通常版Phase 57表示',
  indexHtml.includes("BUILD_PHASE_LABEL = 'Phase 57'"));
check('検証版Phase 57表示',
  devHtml.includes("BUILD_PHASE_LABEL = 'Phase 57'"));

// 新規状態の検証版タイトル（解放ボタンは押さない）
await page.goto('file://' + root + 'dev.html?fx=skip');
await sleep(1200);
check('タイトルPhase 57表示', (await textOf('title-version'))
  .includes('Phase 57'), await textOf('title-version'));
let p = await profile();
check('初期状態でロザリア解放済み',
  p.unlockedLeaders.includes('roselia'), JSON.stringify(p.unlockedLeaders));
check('月影カード所持（moon_ur01×3）',
  p.ownedCardCounts.moon_ur01 === 3);
await shot('title');

// 境界駅→デッキ編成室→リーダー切替
await tid('title-continue').click(); await sleep(1000);
check('境界駅へ遷移', await page.evaluate(() =>
  window.__game.getScreen()) === 'station');
await tid('facility-carriage').click(); await sleep(1200);
const roseliaBtn = page.locator(
  '[data-testid="deck-leader-select"][data-leader-id="roselia"]');
check('編成室にロザリア選択肢（鍵なし）',
  (await roseliaBtn.textContent()).includes('血の女王ロザリア') &&
  !(await roseliaBtn.textContent()).includes('🔒'),
  await roseliaBtn.textContent());
await roseliaBtn.click(); await sleep(1000);
p = await profile();
check('リーダー切替が保存される', p.leaderId === 'roselia');
check('月影デッキ（検証）が使用中',
  (await textOf('deck-panel-name')).includes('月影デッキ（検証）') &&
  (await textOf('deck-panel-in-use')).includes('使用中'),
  await textOf('deck-panel-name'));
await shot('deckroom-roselia');

// 編成編集: 月影カードを入れ替えて保存
await tid('deck-menu-edit').click(); await sleep(1200);
check('編集画面25/25枚', (await textOf('deck-count')).includes('25 / 25'));
await page.locator(
  '[data-testid="deck-remove-btn"][data-card-id="moon_sr05"]').first().click();
await sleep(600);
check('1枚外して24/25枚', (await textOf('deck-count')).includes('24 / 25'),
  await textOf('deck-count'));
await page.locator(
  '[data-testid="deck-add-btn"][data-card-id="moon_ur01"]').first().click();
await sleep(600);
check('紅月の吸血姫を追加して25/25枚',
  (await textOf('deck-count')).includes('25 / 25'),
  await textOf('deck-count'));
await shot('deck-edit');
await tid('deck-save').click(); await sleep(600);
await tid('deck-overwrite-confirm').click(); await sleep(1000);
p = await profile();
const roseliaDeck = p.deckRoom.decks.find(d => d.leaderId === 'roselia');
check('編成保存（moon_ur01入り・25枚）',
  roseliaDeck.cards.moon_ur01 === 1 &&
  Object.values(roseliaDeck.cards).reduce((a, b) => a + b, 0) === 25,
  JSON.stringify(roseliaDeck.cards));

// 駅へ戻る→時空航路室→月影の国Normal→出発
await tid('back-station').click(); await sleep(800);
await tid('facility-train').click(); await sleep(1200);
await tid('route-moonshadow').click(); await sleep(1000);
check('月影の国Normal挑戦可能',
  (await textOf('world-difficulty-info')).includes('月影の国（挑戦可能）'),
  await textOf('world-difficulty-info'));
await shot('world-moonshadow');
await tid('depart').click(); await sleep(2500);
check('出発してマップへ', await page.evaluate(() =>
  window.__game.getScreen()) === 'map');
const run = await page.evaluate(() => window.__game.getRun());
check('ランはロザリア・月影の国・月影デッキ25枚',
  run.leaderId === 'roselia' && run.country === 'moonshadow' &&
  run.deck.length === 25 &&
  run.deck.every(id => id.startsWith('moon_')),
  JSON.stringify({ leaderId: run.leaderId, country: run.country,
    deck: run.deck?.length }));
await shot('map');

// 通常戦ノード→戦闘→マリガン
await page.locator(
  '[data-testid="map-node"][data-node-type="battle"][data-available="true"]')
  .first().click();
await sleep(1000); // ノード選択後、詳細パネルの「進む」で戦闘へ入る
await page.evaluate(() =>
  document.querySelector('[data-testid="map-go"]')?.click());
await sleep(2500);
check('戦闘画面へ', await page.evaluate(() =>
  window.__game.getScreen()) === 'battle');
const allyLabel = await page.evaluate(() =>
  document.querySelector('[data-testid="ally-leader"]')
    ?.getAttribute('aria-label') || '');
check('味方リーダーは血の女王ロザリア',
  allyLabel.includes('血の女王ロザリア'), allyLabel);
check('血晶ゲージ表示', (await textOf('ally-blood-crystal'))
  .includes('/5'), await textOf('ally-blood-crystal'));
await shot('battle-mulligan');
await tid('mulligan-confirm').click(); await sleep(1800);
const battle = await page.evaluate(() => window.__game.getBattle());
check('マリガン後に自分のターン', battle.phase !== 'mulligan' &&
  battle.current === 0, JSON.stringify(battle));

// スキル展開→血の代償（血晶1・自傷1・1ドロー）
await tid('leader-skill').click(); await sleep(600);
check('スキルメニュー表示', await tid('roselia-skill-menu').count() === 1);
const menuText = await textOf('roselia-skill-menu');
check('メニューに名前・血晶・4スキル',
  menuText.includes('血の女王ロザリア') &&
  menuText.includes('血晶ゲージ') &&
  menuText.includes('血の代償') && menuText.includes('昼夜の境界') &&
  menuText.includes('紅月の祝福') && menuText.includes('血晶の解放'),
  menuText);
await shot('skill-menu');
const hpBefore = battle.hp[0];
const handBefore = battle.handCount[0];
await tid('roselia-skill-blood-price').click(); await sleep(1500);
const battle2 = await page.evaluate(() => window.__game.getBattle());
check('血の代償で自傷1・1ドロー',
  battle2.hp[0] === hpBefore - 1 &&
  battle2.handCount[0] === handBefore + 1,
  JSON.stringify({ hpBefore, hp: battle2.hp[0],
    handBefore, hand: battle2.handCount[0] }));
check('血晶は自傷で戻り1/5', (await textOf('ally-blood-crystal'))
  .includes('1/5'), await textOf('ally-blood-crystal'));
await shot('battle-skill-used');

// セーブ分離: 検証キーのみに保存され通常キーは作られない
const keys = await page.evaluate(() => Object.keys(localStorage));
check('保存は検証キーのみ',
  keys.length > 0 && keys.every(k => k.startsWith('storybook-dev11:')),
  keys.join(','));

// スマホ横 844x390: スキルメニューが画面内に収まる
await tid('leader-skill').click(); await sleep(600);
await page.setViewportSize({ width: 844, height: 390 });
await sleep(700);
const bounds = await page.evaluate(() => {
  const el = document.querySelector('[data-testid="roselia-skill-menu"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom,
    innerW: window.innerWidth, innerH: window.innerHeight,
    scrollW: document.documentElement.scrollWidth };
});
check('スマホ横でスキルメニューのはみ出しなし',
  bounds && bounds.left >= 0 && bounds.right <= bounds.innerW + 2 &&
  bounds.top >= 0 && bounds.bottom <= bounds.innerH + 2 &&
  bounds.scrollW <= bounds.innerW + 2, JSON.stringify(bounds));
await shot('mobile');
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase57 browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
