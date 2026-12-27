// Phase 05.8 編成済みデッキ帯カード拡大＋Lv/枚数表示 実ブラウザ検証（assert型）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  createProfile, serializeProfile, getSelectedSavedDeck, selectProfileLeader,
} from '../src/run/run.js';
import { COLLECTIBLE_CARDS } from '../src/data/cards.js';
import { buildAutoDeck } from '../src/run/deck-builder.js';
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
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, hasTouch: true });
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
const total = async () => Number(await tid('deck-count').getAttribute('data-total'));
const shot = name => tid('deck-room-stage').screenshot({ path: join(root, 'screenshots', name) });

function richProfile() {
  const p = createProfile();
  p.unlockedCards = COLLECTIBLE_CARDS.map(c => c.cardId);
  p.ownedCardCounts = Object.fromEntries(p.unlockedCards.map(id => [id, 3]));
  p.cardLevels = Object.fromEntries(p.unlockedCards.map(id => [id, 1]));
  const some = p.unlockedCards.slice(0, 3);
  p.cardLevels[some[0]] = 10; p.cardLevels[some[1]] = 5;
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.materials = 9999; p.coins = 9999;
  selectProfileLeader(p, 'traveler');
  const first = getSelectedSavedDeck(p, 'traveler');
  first.cards = buildAutoDeck(p, { leaderId: 'traveler', themeId: 'doll-expand' }).counts;
  p.deck = Object.entries(first.cards).flatMap(([id, n]) => Array(n).fill(id));
  return p;
}
await page.goto(base + '?debug=1&fx=skip');
await page.evaluate(json => { localStorage.clear();
  localStorage.setItem('storybook-phase02-profile', json); },
  serializeProfile(richProfile()));
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]'); await sleep(300);
await tid('facility-carriage').click();
await page.waitForSelector('[data-testid="deck-room-stage"]'); await sleep(400);
await tid('deck-slot').first().click(); await sleep(250);
await tid('deck-menu-edit').click(); await sleep(400);
check('保存デッキ編集画面・25枚', await total() === 25);
await shot('phase058-edit-1600x900.png');

// 上下カード幅比・枚数表示UI
const m = await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="deck-room-stage"]').getBoundingClientRect();
  const w = sel => document.querySelector(sel)?.getBoundingClientRect().width || 0;
  const metas = [...document.querySelectorAll('[data-testid="deck-strip-meta"]')];
  const items = [...document.querySelectorAll('[data-testid="deck-card"]')];
  const metaOk = metas.length === items.length && metas.every((meta, i) => {
    const face = items[i].querySelector('.deck53-strip-face').getBoundingClientRect();
    const mb = meta.getBoundingClientRect();
    const lv = meta.querySelector('.deck53-strip-lv')?.textContent || '';
    const cnt = meta.querySelector('.deck53-strip-count')?.textContent || '';
    return mb.top >= face.bottom - 1 && /^Lv\.(\d+|MAX)$/.test(lv) &&
      cnt === `×${items[i].dataset.count}` &&
      Math.abs(mb.width - face.width) < 2;
  });
  return {
    ownedW: w('.deck53-owned-face'), stripW: w('.deck53-strip-face'),
    ratio: w('.deck53-strip-face') / w('.deck53-owned-face'),
    stripCqw: w('.deck53-strip-face') / stage.width * 100,
    ownedCqw: w('.deck53-owned-face') / stage.width * 100,
    badges: document.querySelectorAll('.deck53-strip .count-badge').length,
    metas: metas.length, items: items.length, metaOk,
    stripH: document.querySelector('.deck53-strip').getBoundingClientRect().height / stage.height * 100,
    ownedH: document.querySelector('[data-testid="deck-owned-list"]').getBoundingClientRect().height / stage.height * 100,
  };
});
console.log('measure', m);
check('編成カードが従来6.6cqwより大きい', m.stripCqw > 7.2, String(m.stripCqw));
check('上下カード幅比がほぼ1対1（1.0〜1.25）', m.ratio >= 1.0 && m.ratio <= 1.25, String(m.ratio));
check('大きな重なりバッジなし', m.badges === 0);
check('カード下にLvと×n表示（工房式）', m.metaOk, JSON.stringify(m));
check('配分維持 所持約48%・編成約40%',
  Math.abs(m.ownedH - 48) < 1.5 && Math.abs(m.stripH - 40) < 1.5, JSON.stringify(m));

// Phase 06.7.2: カード本体クリックは詳細ポップアップ（枚数不変）、
// 枚数変更は＋/−ボタンのみ。初期状態では詳細非表示。
check('初期状態で詳細非表示', !(await tid('deck-detail-card').isVisible()));
const firstStrip = tid('deck-card').first();
const firstId = await firstStrip.getAttribute('data-card-id');
await firstStrip.locator('.deck53-strip-face').click(); await sleep(300);
check('編成済みカードクリックで詳細表示・枚数不変',
  await tid('deck-detail-card').isVisible() && await total() === 25);
await tid('deck-detail-close').click(); await sleep(200);
await page.locator(`[data-testid="deck-owned-card"][data-card-id="${firstId}"] [data-testid="deck-owned-face"]`).click();
await sleep(300);
check('所持カードクリックで詳細表示・枚数不変',
  await tid('deck-detail-card').isVisible() && await total() === 25);
await page.keyboard.press('Escape'); await sleep(250);
check('Escで詳細だけ閉じる', !(await tid('deck-detail-card').isVisible()));
// ＋/−ボタン
await page.locator(`[data-testid="deck-card"][data-card-id="${firstId}"] [data-testid="deck-remove-btn"]`).click();
await sleep(250);
check('−ボタンで削除', await total() === 24);
await page.locator(`[data-testid="deck-card"][data-card-id="${firstId}"] [data-testid="deck-add-btn"]`).click();
await sleep(250);
check('＋ボタンで追加', await total() === 25);

// 右クリック詳細（編成帯・枚数不変）
await tid('deck-card').first().click({ button: 'right' }); await sleep(300);
check('編成帯右クリックで詳細・枚数不変',
  await tid('deck-detail-card').isVisible() && await total() === 25);
await tid('deck-detail-close').click(); await sleep(200);
// 長押し詳細（編成帯）
await page.evaluate(() => {
  document.querySelector('[data-testid="deck-card"]')
    .dispatchEvent(new PointerEvent('pointerdown',
      { bubbles: true, pointerType: 'touch', pointerId: 9 }));
});
await sleep(800);
check('編成帯長押しで詳細・枚数不変',
  await tid('deck-detail-card').isVisible() && await total() === 25);
await page.evaluate(() => document.querySelector('[data-testid="deck-card"]')
  .dispatchEvent(new PointerEvent('pointerup',
    { bubbles: true, pointerType: 'touch', pointerId: 9 })));
await tid('deck-detail-close').click(); await sleep(200);

// 矢印キー選択＋白発光
await page.keyboard.press('ArrowRight'); await sleep(300);
const sel = await page.evaluate(() => {
  const el = document.querySelector('.kb-selected');
  return el ? { tid: el.dataset.testid,
    outline: getComputedStyle(el).outlineColor } : null;
});
check('矢印キー選択・白発光枠', !!sel &&
  (sel.tid === 'deck-owned-card' || sel.tid === 'deck-card') &&
  /255, 255, 255/.test(sel.outline), JSON.stringify(sel));

// 4解像度レイアウト（情報/操作要素の重なり・はみ出し・縦スクロール）
for (const [w, h] of [[1920, 1080], [1600, 900], [1280, 720], [844, 390]]) {
  await page.setViewportSize({ width: w, height: h }); await sleep(400);
  const r = await page.evaluate(() => {
    const stage = document.querySelector('[data-testid="deck-room-stage"]').getBoundingClientRect();
    const box = sel => { const e = document.querySelector(sel);
      if (!e) return null; const b = e.getBoundingClientRect();
      return { x: b.x, y: b.y, right: b.right, bottom: b.bottom, w: b.width, h: b.height }; };
    const pairs = [['.deck53-edit-head', '.deck53-filter-bar'],
      ['.deck53-filter-bar', '[data-testid="deck-owned-list"]'],
      ['[data-testid="deck-owned-list"]', '.deck53-strip'],
      ['.deck53-strip-head', '[data-testid="deck-current-list"]']];
    const overlaps = pairs.filter(([a, b]) => { const A = box(a), B = box(b);
      return A && B && A.x < B.right - 1 && B.x < A.right - 1 && A.y < B.bottom - 1 && B.y < A.bottom - 1; });
    // 編成帯アイテム内部: カード/メタ/ボタンが帯からはみ出さない・互いに重ならない
    const strip = box('.deck53-strip');
    const item = document.querySelector('[data-testid="deck-card"]');
    const parts = ['.deck53-strip-face', '[data-testid="deck-strip-meta"]', '.deck53-strip-ops']
      .map(s => { const b = item.querySelector(s)?.getBoundingClientRect();
        return b && { x: b.x, y: b.y, right: b.right, bottom: b.bottom }; });
    const itemInside = parts.every(p => p && p.y >= strip.y - 1 && p.bottom <= strip.bottom + 1);
    const itemOverlap = parts.some((p, i) => i > 0 && p && parts[i - 1] && p.y < parts[i - 1].bottom - 1);
    const save = box('[data-testid="deck-save"]');
    const ratio = box('.deck53-strip-face').w / box('.deck53-owned-face').w;
    return { overlaps: overlaps.length, itemInside, itemOverlap, ratio,
      inside: strip.bottom <= stage.bottom + 1 && save.bottom <= stage.bottom + 1 &&
        save.right <= stage.right + 1,
      pageScroll: document.documentElement.scrollHeight > innerHeight + 1 ||
        document.documentElement.scrollWidth > innerWidth + 1 };
  });
  check(`レイアウト ${w}x${h} 重なり・はみ出し・縦スクロールなし・幅比`,
    r.overlaps === 0 && r.inside && r.itemInside && !r.itemOverlap &&
    !r.pageScroll && r.ratio >= 1.0 && r.ratio <= 1.3, JSON.stringify(r));
  await shot(`phase058-edit-${w}x${h}.png`);
}
check('ページエラーなし', errors.length === 0, errors.join(' | '));
console.log(`\n${checks - failures}/${checks} passed`);
await browser.close();
process.exit(failures ? 1 : 0);
