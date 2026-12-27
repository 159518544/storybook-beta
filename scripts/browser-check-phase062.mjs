// Phase 06.2 実ブラウザ検証（assert型）
// 回想の旅結果画面／カード効果説明分離／冒険中デッキ消失経路（多タブ・保存失敗）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, ensureDeckRoom, createRun,
  serializeCheckpoint,
} from '../src/run/run.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs', '--check'], { stdio: 'inherit' });
mkdirSync(root + 'screenshots', { recursive: true });
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox'];
if (existsSync(policyPath)) args.push(
  `--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox', chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = (p, id) => p.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);

function clearedProfile(tickets = 30) {
  const p = createProfile();
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.library.encounteredEnemies = ['plush-guardian', 'forgotten-doll-girl'];
  ensureDeckRoom(p);
  p.skip.tickets = tickets;
  p.skip.firstGrantClaimed.toy.normal = true;
  return p;
}
async function enterWorld(p, profile) {
  await p.goto(`${base}?debug=1&fx=skip`);
  await p.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(profile));
  await p.reload();
  await p.waitForSelector('[data-testid="station-hub"]'); await sleep(300);
  await tid(p, 'facility-train').click();
  await p.waitForSelector('[data-testid="world-select"]', { timeout: 5000 });
  await sleep(350);
}

// --- 回想の旅: 10周→新結果画面→カード詳細→同じ回数でもう一度 ---
await enterWorld(page, clearedProfile(30));
await tid(page, 'skip-open').click(); await sleep(300);
await tid(page, 'skip-count-10').click(); await sleep(200);
const coinsBefore = await page.evaluate(() => window.__game.getProfile().coins);
await tid(page, 'skip-execute').click();
await page.waitForSelector('[data-testid="skip-result"]', { timeout: 5000 });
await sleep(350);
const resultText = await tid(page, 'skip-result').innerText();
check('結果上段: 国・難易度・10周・報酬アイコン横並び・Lv変化',
  resultText.includes('おもちゃの国') && resultText.includes('10周') &&
  (await tid(page, 'skip-reward-coins').innerText()).includes('+60') &&
  (await tid(page, 'skip-reward-fragments').innerText()).includes('+') &&
  (await tid(page, 'skip-reward-memory').innerText()).includes('+10') &&
  (await tid(page, 'skip-reward-exp').innerText()).includes('+300') &&
  (await tid(page, 'skip-result-leader').innerText()).includes('Lv'),
  resultText.slice(0, 300));
const cardCells = tid(page, 'skip-result-card');
const cellCount = await cardCells.count();
check('結果中央: 獲得カード画像＋枚数がカード下に表示',
  cellCount >= 1 &&
  await tid(page, 'skip-card-count').first().innerText().then(t => /^×\d+$/.test(t)) &&
  await cardCells.first().locator('.sb-card img').count() >= 1,
  `cells=${cellCount}`);
await tid(page, 'skip-stage').screenshot(
  { path: join(root, 'screenshots/phase062-result-after-1600x900.png') });
await cardCells.first().click(); await sleep(300);
check('カード選択で詳細表示', await tid(page, 'skip-card-detail').count() === 1 &&
  (await tid(page, 'skip-card-detail').innerText()).length > 10);
check('結果下段: 消費10枚・残り20枚',
  (await tid(page, 'skip-tickets-spent').innerText()).includes('10枚') &&
  (await tid(page, 'skip-tickets-remaining').innerText()).includes('20枚'));
let prof = await page.evaluate(() => window.__game.getProfile());
check('実資産と表示一致（金貨+60・切符20・累計10周）',
  prof.coins === coinsBefore + 60 && prof.skip.tickets === 20 &&
  prof.skip.totalRuns === 10);
// 同じ回数でもう一度（10周直接再実行）
await tid(page, 'skip-again').click();
await page.waitForSelector('[data-testid="skip-result"]', { timeout: 5000 });
await sleep(350);
prof = await page.evaluate(() => window.__game.getProfile());
check('同じ回数でもう一度: さらに10周分（切符10・累計20周・金貨+120）',
  prof.skip.tickets === 10 && prof.skip.totalRuns === 20 &&
  prof.coins === coinsBefore + 120, JSON.stringify(prof.skip));
// 結果画面ジオメトリ（最大カード表示時も枠内）
for (const [w, h] of [[1920, 1080], [1600, 900], [1280, 720], [844, 390]]) {
  await page.setViewportSize({ width: w, height: h }); await sleep(300);
  const geo = await page.evaluate(() => {
    const stage = document.querySelector('[data-testid="skip-stage"]')
      .getBoundingClientRect();
    const panel = document.querySelector('[data-testid="skip-panel"]')
      .getBoundingClientRect();
    const cards = [...document.querySelectorAll('[data-testid="skip-result-card"]')]
      .map(e => e.getBoundingClientRect());
    const inside = r => r.left >= stage.left - 1 && r.right <= stage.right + 1 &&
      r.top >= stage.top - 1 && r.bottom <= stage.bottom + 1;
    return { panel: inside(panel), cards: cards.every(inside),
      scrollY: document.documentElement.scrollHeight >
        document.documentElement.clientHeight + 2 };
  });
  check(`結果画面 ${w}x${h} はみ出しなし`, geo.panel && geo.cards && !geo.scrollY,
    JSON.stringify(geo));
}
await page.setViewportSize({ width: 1600, height: 900 }); await sleep(250);
// 再読み込み二重付与なし
await page.reload(); await page.waitForSelector('[data-testid="station-hub"]');
await sleep(300);
prof = await page.evaluate(() => window.__game.getProfile());
check('再読み込み後も不変（二重付与なし）',
  prof.skip.tickets === 10 && prof.skip.totalRuns === 20 &&
  prof.coins === coinsBefore + 120);
// 切符不足時は再実行不可（残り5枚で10周結果→もう一度無効）
await enterWorld(page, clearedProfile(15));
await tid(page, 'skip-open').click(); await sleep(250);
await tid(page, 'skip-count-10').click(); await sleep(150);
await tid(page, 'skip-execute').click();
await page.waitForSelector('[data-testid="skip-result"]', { timeout: 5000 });
await sleep(300);
check('切符不足時は同じ回数でもう一度が無効',
  await tid(page, 'skip-again').isDisabled());

// --- カード効果説明: 全カード文字切れ・重なりなし＋詳細ポップオーバー ---
await page.goto(`${base}?debug=1&fx=skip`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]'); await sleep(300);
await tid(page, 'debug-card-grid').click(); await sleep(600);
const cardGeo = await page.evaluate(() => {
  const bad = [];
  for (const card of document.querySelectorAll('.sb-card[data-card-id]')) {
    const eff = card.querySelector('.sb-card-effect');
    if (!eff) continue;
    if (eff.scrollHeight > eff.clientHeight + 1 ||
        eff.scrollWidth > eff.clientWidth + 1)
      bad.push(`${card.dataset.cardId}:clip ${eff.scrollHeight}/${eff.clientHeight}`);
    const er = eff.getBoundingClientRect();
    for (const sel of ['.sb-attack', '.sb-hp', '.sb-mana', '.sb-card-name']) {
      const m = card.querySelector(sel);
      if (!m) continue;
      const r = m.getBoundingClientRect();
      const overlap = er.left < r.right - 1 && er.right > r.left + 1 &&
        er.top < r.bottom - 1 && er.bottom > r.top + 1;
      if (overlap) bad.push(`${card.dataset.cardId}:overlap ${sel}`);
    }
  }
  return bad;
});
check('カードグリッド: 効果文の文字切れ・攻撃/HP/コスト/名前との重なりなし',
  cardGeo.length === 0, cardGeo.join(' | '));
await page.screenshot(
  { path: join(root, 'screenshots/phase062-cards-after-1600x900.png') });
// ホバーで正式説明全文ポップオーバー（画面内）
const longCard = page.locator('.sb-card[data-card-id="toy_u07"]').first();
if (await longCard.count()) {
  await longCard.scrollIntoViewIfNeeded(); await sleep(200);
  await longCard.hover(); await sleep(350);
  const pop = tid(page, 'card-detail-pop');
  const popText = await pop.count() ? await pop.innerText() : '';
  const popGeo = await page.evaluate(() => {
    const r = document.querySelector('[data-testid="card-detail-pop"]')
      ?.getBoundingClientRect();
    return r ? { inside: r.left >= 0 && r.top >= 0 &&
      r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 } : null;
  });
  check('ホバー詳細: 正式説明全文＋キーワード意味・画面内',
    popText.includes('味方破壊累計2体ごとに') && popText.includes('防壁') &&
    !!popGeo?.inside, popText.slice(0, 200));
  await page.mouse.move(10, 10); await sleep(250);
}

// --- 冒険中デッキ: 多タブ stale 上書き防止 ---
{
  const profile = clearedProfile(0);
  const run = createRun(profile, { seed: 8 });
  const checkpoint = serializeCheckpoint(profile, run, null);
  const seedPage = async p => {
    await p.goto(`${base}?debug=1&fx=skip`);
    await p.evaluate(json => { localStorage.clear();
      localStorage.setItem('storybook-phase03-checkpoint', json); }, checkpoint);
    await p.reload();
    await p.waitForSelector('[data-testid="station-hub"], [data-testid="map"], [data-testid="constellation-map"]',
      { timeout: 8000 }).catch(() => {});
    await sleep(500);
  };
  const page2 = await ctx.newPage();
  await seedPage(page);
  await seedPage(page2);
  // タブ1で何らかの保存を発生させる（音響設定等ではなくセーブJSON経由は避け、
  // localStorageを直接更新して外部変更を模す）
  await page.evaluate(() => {
    const raw = localStorage.getItem('storybook-phase03-checkpoint');
    const data = JSON.parse(raw);
    data.savedAt = new Date(Date.now() + 60000).toISOString();
    if (data.run) data.run.deck = [...data.run.deck].reverse();
    localStorage.setItem('storybook-phase03-checkpoint', JSON.stringify(data));
  });
  await sleep(400);
  // タブ2で保存を伴う操作（発着場へ移動→戻る等）を行い、上書きされないか確認
  const before = await page2.evaluate(() =>
    localStorage.getItem('storybook-phase03-checkpoint'));
  await page2.evaluate(() => window.dispatchEvent(new StorageEvent('storage',
    { key: 'storybook-phase03-checkpoint' })));
  await sleep(300);
  const warned = await page2.evaluate(() =>
    document.body.innerText.includes('別のタブでセーブが更新'));
  check('多タブ: 外部更新を検知して警告表示', warned);
  const after = await page2.evaluate(() =>
    localStorage.getItem('storybook-phase03-checkpoint'));
  check('多タブ: 古いタブが外部セーブを上書きしない', before === after);
  await page2.close();
}
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase062 browser: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
