// Phase 05.5 修復工房UI刷新 実ブラウザ検証（assert型）
// A案一覧・B案比較・C案演出3段階・素材不足・最大Lv・編成室往復・4解像度
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createProfile, serializeProfile } from '../src/run/run.js';
import { CARDS } from '../src/data/cards.js';
import { cardUpgradeTotalCost } from '../src/data/growth.js';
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
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = async name => {
  await tid('workshop-stage').scrollIntoViewIfNeeded();
  await sleep(200);
  await tid('workshop-stage').screenshot({ path: root + 'screenshots/' + name });
};
const profile = () => page.evaluate(() => window.__game.getProfile());
async function loadProfile(mutate, query = '?debug=1&fx=normal') {
  const dev = createProfile();
  mutate(dev);
  await page.goto(base + query);
  await page.evaluate(json => {
    localStorage.setItem('storybook-phase02-profile', json);
    localStorage.removeItem('storybook-phase02-run');
    localStorage.removeItem('storybook-phase03-checkpoint');
  }, serializeProfile(dev));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
  await tid('facility-workshop').click();
  await page.waitForSelector('[data-testid="workshop-stage"]');
  await sleep(500);
  await tid('workshop-stage').scrollIntoViewIfNeeded();
}
const rich = dev => {
  dev.materials = 5000;
  dev.unlockedCards = CARDS.filter(c => c.collectible).map(c => c.cardId);
  dev.ownedCardCounts = Object.fromEntries(
    dev.unlockedCards.map(id => [id, 3]));
  dev.unlockedLeaders = ['traveler', 'doll-girl'];
  dev.unlockedLaws = ['endless-play'];
  dev.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  dev.countryProgress.toy.normal.clears = 1;
  dev.countryProgress.toy.normal.firstClear = true;
};

// A) 一覧画面
await loadProfile(rich);
check('一覧が初期画面', await page.evaluate(() =>
  document.querySelector('[data-testid="workshop-stage"]').dataset.view === 'list'));
check('全50種が一覧に表示', await tid('workshop-card').count() === 50,
  String(await tid('workshop-card').count()));
check('強化可能マーク表示', await tid('workshop-up-mark').count() === 50);
check('一覧に説明文・費用の常時表示なし', await page.evaluate(() =>
  !document.querySelector('.ws55-grid').textContent.includes('必要')));
await shot('phase055-list-1600x900.png');
// フィルタ
await tid('workshop-filter-faction').selectOption('toy');
await sleep(200);
const toyCount = await tid('workshop-card').count();
check('国フィルタ', toyCount > 0 && toyCount < 50, String(toyCount));
await tid('workshop-filter-faction').selectOption('all');
await tid('workshop-search').fill('兵士');
await sleep(200);
check('名前検索', await tid('workshop-card').count() >= 1);
await tid('workshop-search').fill('');
await sleep(200);
await tid('workshop-filter-detail-toggle').click();
await sleep(200);
check('詳細フィルタ展開', await tid('workshop-filter-detail').count() === 1);
await tid('workshop-filter-rarity').selectOption('UR');
await sleep(200);
check('レア度フィルタ', await tid('workshop-card').count() >= 1 &&
  await tid('workshop-card').count() < 50);
await tid('workshop-filter-rarity').selectOption('all');
await sleep(200);

// B) 強化画面（比較）
const firstId = await page.evaluate(() =>
  document.querySelector('[data-testid="workshop-card"]').dataset.cardId);
await page.locator(`[data-testid="workshop-card"][data-card-id="${firstId}"]`).click();
await sleep(300);
check('強化画面へ遷移', await page.evaluate(() =>
  document.querySelector('[data-testid="workshop-stage"]').dataset.view === 'detail'));
check('強化前後カード同サイズ', await page.evaluate(() => {
  const a = document.querySelector('[data-testid="workshop-before-card"]')
    .getBoundingClientRect();
  const b = document.querySelector('[data-testid="workshop-after-card"]')
    .getBoundingClientRect();
  return Math.abs(a.width - b.width) < 2 && Math.abs(a.height - b.height) < 2;
}));
check('強化方法3種', await page.evaluate(() =>
  document.querySelectorAll('.ws55-mode').length === 3));
await shot('phase055-compare-1600x900.png');
// +1Lv強化（通常演出）
const before = await profile();
await tid('workshop-upgrade').click();
await sleep(400);
check('通常演出が表示', await page.evaluate(() =>
  document.querySelector('[data-testid="workshop-fx-main"]')?.dataset.tier === 'normal'));
await shot('phase055-fx-normal.png');
await sleep(1800);
const after1 = await profile();
check('+1Lv反映・素材消費', after1.cardLevels[firstId] === 2 &&
  after1.materials < before.materials,
  `${JSON.stringify(after1.cardLevels[firstId])} ${before.materials}->${after1.materials}`);
// Lv5到達（金色演出）: band選択
await tid('workshop-mode-band').click();
await sleep(200);
check('性能帯ボタンがLv.5', await page.evaluate(() =>
  document.querySelector('[data-testid="workshop-mode-band"]').dataset.toLevel === '5'));
await tid('workshop-upgrade').click();
await sleep(400);
check('Lv5金色演出', await page.evaluate(() =>
  document.querySelector('[data-testid="workshop-fx-main"]')?.dataset.tier === 'gold'));
await shot('phase055-fx-lv5.png');
await sleep(1800);
check('Lv5到達', (await profile()).cardLevels[firstId] === 5);
// Lv10到達（虹色演出）
await tid('workshop-mode-lv10').click();
await sleep(200);
await tid('workshop-upgrade').click();
await sleep(400);
check('Lv10虹色演出', await page.evaluate(() =>
  document.querySelector('[data-testid="workshop-fx-main"]')?.dataset.tier === 'rainbow'));
await shot('phase055-fx-lv10.png');
await sleep(1800);
check('Lv10到達・MAX表示', (await profile()).cardLevels[firstId] === 10 &&
  await page.evaluate(() => document.body.textContent.includes('MAX')));
check('最大Lvで強化ボタンなし', await tid('workshop-upgrade').count() === 0);
// 前後カード移動とEsc
await tid('workshop-next-card').click();
await sleep(200);
check('次のカードへ移動', await page.evaluate(() =>
  document.querySelector('[data-testid="workshop-stage"]').dataset.view === 'detail'));
await page.keyboard.press('Escape');
await sleep(300);
check('Escで一覧へ戻る', await page.evaluate(() =>
  document.querySelector('[data-testid="workshop-stage"]').dataset.view === 'list'));

// C) 素材不足
await loadProfile(dev => { rich(dev); dev.materials = 1; });
await tid('workshop-card').first().click();
await sleep(300);
await tid('workshop-mode-lv10').click();
await sleep(200);
check('素材不足でボタン無効＋不足数表示', await page.evaluate(() => {
  const b = document.querySelector('[data-testid="workshop-upgrade"]');
  return b.disabled && Number(b.dataset.shortage) > 0 &&
    b.textContent.includes('不足');
}));
check('強化可能マークなし（素材不足）', await page.evaluate(async () => {
  document.querySelector('[data-testid="workshop-back-list"]').click();
  await new Promise(r => setTimeout(r, 300));
  return document.querySelectorAll('[data-testid="workshop-up-mark"]').length === 0;
}));

// D) 編成室連携: 詳細から直接強化→戻る
await loadProfile(rich);
await page.locator('.ws55-footer [data-testid="workshop-to-deck"]').click();
await sleep(500);
check('編成室へ移動', await tid('deck-room').count() === 1);
await tid('deck-slot').first().click();
await sleep(300);
// メニューから編集
const editBtn = page.locator('[data-testid="deck-menu-edit"]');
if (await editBtn.count()) { await editBtn.click(); await sleep(400); }
check('編集画面表示', await tid('deck-owned-card').count() > 0);
await tid('deck-detail-btn').first().click();
await sleep(300);
check('詳細に強化ボタン', await tid('deck-to-workshop-card').count() === 1);
const detailCardId = await page.evaluate(() =>
  document.querySelector('[data-testid="deck-to-workshop-card"]').dataset.cardId);
await tid('deck-to-workshop-card').click();
await sleep(400);
check('選択カードの強化画面へ直接移動', await page.evaluate(id =>
  document.querySelector('[data-testid="workshop-stage"]')?.dataset.view === 'detail' &&
  document.querySelector('[data-testid="workshop-before-card"]')?.dataset.cardId === id,
  detailCardId));
await tid('workshop-upgrade').click();
await sleep(2000);
await tid('workshop-back-list').click();
await sleep(500);
check('編成画面へ戻り編集内容保持', await tid('deck-owned-card').count() > 0 &&
  (await profile()).cardLevels[detailCardId] === 2);

// E) 解像度・重なり
for (const [w, h, name] of [[1920, 1080, '1920x1080'], [1280, 720, '1280x720'],
  [844, 390, '844x390']]) {
  await page.setViewportSize({ width: w, height: h });
  await loadProfile(rich);
  const geo = await page.evaluate(() => {
    const stage = document.querySelector('[data-testid="workshop-stage"]');
    const sr = stage.getBoundingClientRect();
    const els = [...stage.querySelectorAll(
      '.ws55-head,.ws55-filter-bar,.ws55-footer')];
    const inside = els.every(e => {
      const r = e.getBoundingClientRect();
      return r.left >= sr.left - 1 && r.right <= sr.right + 1 &&
        r.top >= sr.top - 1 && r.bottom <= sr.bottom + 1;
    });
    return { inside, scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth };
  });
  check(`${name} 一覧はみ出し・横スクロールなし`,
    geo.inside && geo.scrollW <= geo.innerW + 1, JSON.stringify(geo));
  await tid('workshop-card').first().click();
  await sleep(300);
  const geo2 = await page.evaluate(() => {
    const stage = document.querySelector('[data-testid="workshop-stage"]');
    const sr = stage.getBoundingClientRect();
    const els = [...stage.querySelectorAll(
      '.ws55-head,.ws55-compare,.ws55-bottom,.ws55-footer')];
    return els.every(e => {
      const r = e.getBoundingClientRect();
      return r.left >= sr.left - 1 && r.right <= sr.right + 1 &&
        r.top >= sr.top - 1 && r.bottom <= sr.bottom + 1;
    });
  });
  check(`${name} 強化画面はみ出しなし`, geo2);
  if (name === '844x390') await shot('phase055-compare-844x390.png');
  if (name === '1920x1080') await shot('phase055-compare-1920x1080.png');
}

check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase055 browser: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
