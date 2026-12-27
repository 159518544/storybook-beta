// Phase 05.4 冒険中デッキ編集 実ブラウザ検証（assert型）
// 報酬画面→C案編集→確定/キャンセル/そのまま進む、ボス前編集、
// 休憩回復専用、保存デッキ分離、再読込で二重取得なし、レイアウト
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, createRun, completeBattle, availableNodes,
  pendingExchangeOffers, applyExchange, openBossPrep, grantCards,
  serializeCheckpoint, listSavedDecks, CHECKPOINT_KEY,
} from '../src/run/run.js';
import { COLLECTIBLE_CARDS } from '../src/data/cards.js';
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
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256')
    .update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  chromiumSandbox: true,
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
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const game = () => page.evaluate(() => ({
  screen: window.__game.getScreen(),
  profile: window.__game.getProfile(),
  run: window.__game.getRun(),
}));

function richProfile() {
  const p = createProfile();
  p.unlockedCards = COLLECTIBLE_CARDS.map(c => c.cardId);
  p.ownedCardCounts = Object.fromEntries(
    p.unlockedCards.map(id => [id, 3]));
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  return p;
}
function goTo(run, node) {
  if (node.layer <= 1) { run.position = null; run.visited = []; return; }
  const prev = run.map.layers[node.layer - 2]
    .find(n => n.links.includes(node.id)) || run.map.layers[node.layer - 2][0];
  // visited/settled整合のため、経路は正規進行で作る代わりに
  // チェックポイント検証を通す目的で直前マスだけを訪問済みにしない。
  // 代わりに呼び出し側で正規進行した run を使う。
  run.position = prev.id;
}
async function loadCheckpoint(json) {
  await page.goto(base + '?debug=1&fx=skip');
  await page.evaluate(([key, value]) => {
    localStorage.clear();
    localStorage.setItem(key, value);
  }, [CHECKPOINT_KEY, json]);
  await page.reload();
  await sleep(600);
}

// 正規進行で強敵報酬（即時交換枠）まで進めたチェックポイントを作る
function exchangeCheckpoint() {
  for (let seed = 1; seed < 200; seed++) {
    const profile = richProfile();
    const run = createRun(profile, { seed });
    let offer = null;
    for (let step = 0; step < 8 && !offer; step++) {
      const nodes = availableNodes(run);
      const elite = nodes.find(n => n.type === 'elite');
      const target = elite ||
        nodes.find(n => ['battle', 'chest', 'event', 'rest']
          .includes(n.type)) || nodes[0];
      if (!target) break;
      if (['battle', 'elite', 'midboss'].includes(target.type)) {
        completeBattle(profile, run, target.id,
          { winner: 'player', endHp: Math.max(1, run.hp) });
      } else break;
      offer = pendingExchangeOffers(run)[0] || null;
      if (!offer && target.type === 'elite') break;
    }
    if (offer) return { profile, run, offer,
      json: serializeCheckpoint(profile, run) };
  }
  throw new Error('no exchange checkpoint');
}

const { profile, run, offer, json } = exchangeCheckpoint();
const savedBefore = JSON.stringify(listSavedDecks(profile, run.leaderId));
const ownedBefore = profile.ownedCardCounts[offer.cardId];
console.log('offer', offer.cardId, 'deck', run.deck.length);

// --- 報酬画面 ---
await loadCheckpoint(json);
check('再読込で報酬（即時交換）画面へ復帰',
  await tid('exchange').count() === 1);
check('「デッキを編集する」がある',
  await tid('exchange-edit-deck').count() === 1);
check('「そのまま進む」がある', await tid('exchange-skip').count() === 1);
await page.screenshot({ path: join(root,
  'screenshots/phase054-reward-1600x900.png') });

// --- キャンセル: 報酬・枠が保持される ---
await tid('exchange-edit-deck').click();
await page.waitForSelector('[data-testid="deck-room-stage"]');
await sleep(300);
check('冒険中編集画面（C案）へ移動',
  (await game()).screen === 'rundeck');
check('保存枠グリッドがない', await tid('deck-slot-grid').count() === 0);
check('工房ボタンがない', await tid('deck-to-workshop').count() === 0);
check('リーダー切替がない',
  await tid('deck-leader-select').count() === 0);
await page.screenshot({ path: join(root,
  'screenshots/phase054-run-edit-1600x900.png') });
await tid('deck-back-select').click();
await sleep(300);
check('キャンセルで報酬画面へ戻る', await tid('exchange').count() === 1);
let state = await game();
check('キャンセル後も報酬枠が未消費',
  state.run.pendingExchanges.some(o => o.id === offer.id &&
    !o.used && !o.skipped));
check('キャンセル後も獲得カード所持が保持',
  state.profile.ownedCardCounts[offer.cardId] === ownedBefore);

// --- 編集確定: 獲得カードを編成して冒険へ戻る ---
await tid('exchange-edit-deck').click();
await page.waitForSelector('[data-testid="deck-room-stage"]');
await sleep(300);
// デッキ帯から1枚外し、獲得カードを1枚追加する
const stripRemove = page.locator(
  '[data-testid="deck-current-list"] [data-testid="deck-remove-btn"]')
  .first();
await stripRemove.click();
await sleep(200);
const addOffer = page.locator(
  `[data-testid="deck-owned-card"][data-card-id="${offer.cardId}"] ` +
  '[data-testid="deck-add-btn"]');
if (await addOffer.count()) {
  await addOffer.first().click();
  await sleep(200);
}
const total = Number(await tid('deck-count').getAttribute('data-total'));
check('編集後25枚', total === 25, `total=${total}`);
await tid('deck-save').click();
await sleep(500);
// 残りの報酬枠があれば「そのまま進む」で消化する
for (let i = 0; i < 5 && await tid('exchange-skip').count(); i++) {
  await tid('exchange-skip').click();
  await sleep(400);
}
state = await game();
check('確定後は報酬画面を抜けて冒険へ復帰',
  state.screen !== 'rundeck' && state.screen !== 'exchange',
  state.screen);
check('冒険中デッキに獲得カードが入った',
  state.run.deck.includes(offer.cardId));
check('保存デッキは上書きされていない',
  JSON.stringify(listSavedDecks(state.profile, state.run.leaderId)) ===
    savedBefore);
check('所持枚数は増殖していない',
  state.profile.ownedCardCounts[offer.cardId] === ownedBefore);

// --- 再読込: 二重取得なし ---
await page.reload();
await sleep(600);
state = await game();
check('再読込後も報酬画面へ戻らない', state.screen !== 'exchange',
  state.screen);
check('再読込後も所持枚数が同じ',
  state.profile.ownedCardCounts[offer.cardId] === ownedBefore);

// --- そのまま進む ---
await loadCheckpoint(json);
for (let i = 0; i < 5 && await tid('exchange-skip').count(); i++) {
  await tid('exchange-skip').click();
  await sleep(400);
}
state = await game();
check('そのまま進むで報酬画面を抜ける', state.screen !== 'exchange');
check('そのまま進んでも獲得カード保持',
  state.profile.ownedCardCounts[offer.cardId] === ownedBefore);

// --- ボス前編集 ---
{
  const p2 = richProfile();
  const r2 = createRun(p2, { seed: 9 });
  // 正規進行で中ボス前まで
  let boss = availableNodes(r2).find(n => n.type === 'midboss');
  for (let step = 0; step < 8 && !boss; step++) {
    const node = availableNodes(r2)
      .find(n => ['battle', 'elite'].includes(n.type)) ||
      availableNodes(r2)[0];
    if (!node || !['battle', 'elite'].includes(node.type)) break;
    completeBattle(p2, r2, node.id,
      { winner: 'player', endHp: Math.max(1, r2.hp) });
    for (const o of pendingExchangeOffers(r2))
      applyExchange(p2, r2, o.id, null);
    boss = availableNodes(r2).find(n => n.type === 'midboss');
  }
  check('中ボス前へ到達（検証前提）', !!boss);
  if (boss) {
    openBossPrep(r2, boss.id);
    await loadCheckpoint(serializeCheckpoint(p2, r2));
    check('ボス前準備画面へ復帰', await tid('boss-prep').count() === 1);
    await page.screenshot({ path: join(root,
      'screenshots/phase054-boss-prep-1600x900.png') });
    await tid('bossprep-edit-open').click();
    await page.waitForSelector('[data-testid="deck-room-stage"]');
    await sleep(300);
    check('ボス前もC案編集画面', (await game()).screen === 'rundeck');
    await tid('deck-save').click();
    await sleep(500);
    check('確定でボス前準備へ戻る', await tid('boss-prep').count() === 1);
  }
}

// --- 休憩マス: 回復専用 ---
{
  let p3 = null, r3 = null, rest = null;
  for (let seed = 1; seed < 300 && !rest; seed++) {
    p3 = richProfile();
    r3 = createRun(p3, { seed });
    for (let step = 0; step < 8; step++) {
      rest = availableNodes(r3).find(n => n.type === 'rest');
      if (rest) break;
      const node = availableNodes(r3)
        .find(n => ['battle', 'elite'].includes(n.type));
      if (!node) break;
      completeBattle(p3, r3, node.id,
        { winner: 'player', endHp: Math.max(1, r3.hp) });
      for (const o of pendingExchangeOffers(r3))
        applyExchange(p3, r3, o.id, null);
    }
    if (!rest) { p3 = null; r3 = null; }
  }
  check('休憩マスへ到達（検証前提）', !!rest);
  if (rest) {
    r3.hp = 10;
    await loadCheckpoint(serializeCheckpoint(p3, r3));
    await page.waitForSelector('[data-testid="map-node"]', { timeout: 10000 });
    await sleep(400);
    const restNode = page.locator(
      `[data-testid="map-node"][data-node-id="${rest.id}"]`);
    if (await restNode.count()) {
      await restNode.first().click();
      await sleep(400);
      // Phase 05.6: 選択と決定を分離。「進む」で移動確定
      if (await tid('map-go').count()) await tid('map-go').click();
      await sleep(3000);
    }
    check('休憩画面が表示される', await tid('rest').count() === 1,
      (await game()).screen);
    check('回復ボタンがある', await tid('rest-heal').count() === 1);
    check('デッキ編集ボタンがない', await tid('rest-edit').count() === 0);
    await page.screenshot({ path: join(root,
      'screenshots/phase054-rest-1600x900.png') });
    const hpBefore = (await game()).run.hp;
    await tid('rest-heal').click();
    await sleep(600);
    state = await game();
    check('回復量は最大HP30%切上',
      state.run.hp === Math.min(state.run.maxHp,
        hpBefore + Math.ceil(state.run.maxHp * 0.3)),
      `${hpBefore} -> ${state.run.hp}`);
  }
}

// --- レイアウト（冒険中編集・小画面） ---
await loadCheckpoint(json);
await tid('exchange-edit-deck').click();
await page.waitForSelector('[data-testid="deck-room-stage"]');
for (const [w, h, label] of [[1280, 720, '1280x720'],
    [844, 390, '844x390']]) {
  await page.setViewportSize({ width: w, height: h });
  await sleep(400);
  const layout = await page.evaluate(() => {
    const stage = document.querySelector(
      '[data-testid="deck-room-stage"]');
    const sr = stage.getBoundingClientRect();
    return { stageRight: sr.right, stageBottom: sr.bottom,
      iw: innerWidth, ih: innerHeight,
      scrollH: document.documentElement.scrollHeight };
  });
  check(`${label} ステージが画面内`,
    layout.stageRight <= layout.iw + 2 &&
    layout.stageBottom <= layout.ih + 2, JSON.stringify(layout));
  await page.screenshot({ path: join(root,
    `screenshots/phase054-run-edit-${label}.png`) });
}

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
