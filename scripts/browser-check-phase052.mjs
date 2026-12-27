// Phase 05.2 戦闘画面UI領域分離 実ブラウザ検証（assert型）
// 重なり判定 / 両リーダー技能 / 戦闘情報ポップオーバー / 条件付きカード詳細 /
// 最大手札・最大盤面 / 4画面サイズ / キーボード・タッチ
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile } from '../src/run/run.js';
import { CARDS } from '../src/data/cards.js';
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
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass++; console.log(`ok - ${name}`); }
  else { fail++; console.log(`FAIL - ${name} ${extra}`); }
};
const base = 'file://' + root + 'index.html';

function profileJson(leaderId) {
  const dev = createProfile();
  dev.unlockedCards = CARDS.filter(c => !c.token).map(c => c.cardId);
  dev.ownedCardCounts = Object.fromEntries(dev.unlockedCards.map(id => [id, 3]));
  dev.unlockedLeaders = ['traveler', 'doll-girl'];
  dev.unlockedLaws = ['endless-play'];
  dev.materials = 9999; dev.coins = 9999;
  dev.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  dev.countryProgress.toy.normal.clears = 1;
  dev.countryProgress.toy.normal.firstClear = true;
  dev.leaderId = leaderId;
  return serializeProfile(dev);
}

async function openBattle(page, leaderId = 'traveler', scenario = null) {
  await page.goto(base + '?debug=1&fx=skip');
  await page.evaluate(json => {
    localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json);
  }, profileJson(leaderId));
  await page.reload();
  await page.waitForSelector('[data-testid="debug-start-battle"]');
  await page.locator('[data-testid="debug-start-battle"]').click();
  await page.waitForTimeout(500);
  const mc = page.locator('[data-testid="mulligan-confirm"]');
  if (await mc.count()) { await mc.click(); await page.waitForTimeout(400); }
  if (scenario) {
    const t = page.locator('[data-testid="debug-drawer-toggle"]');
    const drawer = page.locator('[data-testid="debug-drawer"]');
    const isOpen = async () => await drawer.count() &&
      await drawer.evaluate(d => d.open);
    if (await t.count() && !(await isOpen())) await t.click();
    await page.waitForTimeout(150);
    await page.locator(`[data-testid="debug-scenario-${scenario}"]`).click();
    await page.waitForTimeout(350);
    if (await t.count() && await isOpen()) await t.click();
    await page.waitForTimeout(150);
  }
}

// 主人公側UI要素同士の重なりと画面外はみ出しを実測する
async function layoutReport(page) {
  return page.evaluate(() => {
    const sel = s => document.querySelector(s);
    const box = e => {
      if (!e) return null;
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || r.width === 0) return null;
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
    };
    const items = {
      figure: box(sel('[data-testid="ally-leader"]')),
      hp: box(sel('[data-testid="ally-hp-gauge"]')),
      skill: box(sel('[data-testid="leader-skill"]')),
      plate: box(sel('.leader-standee.side-0 .leader-plate')),
      leftInfo: box(sel('.battle-left-info')),
      mana: box(sel('[data-testid="mana-crystals"]')),
      deckLine: box(sel('[data-testid="deck-graveyard-line"]')),
      infoRow: box(sel('.battle-info-row')),
      hand: box(sel('[data-testid="fan-hand"]')),
      ops: box(sel('.battle-ops')),
    };
    const overlap = (a, b) => a && b &&
      a.x < b.right - 1 && b.x < a.right - 1 && a.y < b.bottom - 1 && b.y < a.bottom - 1;
    const pairs = [['plate', 'leftInfo'], ['skill', 'mana'], ['skill', 'deckLine'],
      ['skill', 'infoRow'], ['hp', 'leftInfo'], ['plate', 'hand'], ['leftInfo', 'hand'],
      ['mana', 'hand'], ['skill', 'hand'], ['leftInfo', 'ops']];
    return {
      items,
      overlaps: pairs.filter(([a, b]) => overlap(items[a], items[b])).map(p => p.join('x')),
      scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
      iw: innerWidth, ih: innerHeight,
      skillText: sel('[data-testid="leader-skill"]')?.textContent.trim(),
      skillDisabled: sel('[data-testid="leader-skill"]')?.disabled,
      descVisible: !!box(sel('[data-testid="leader-skill-desc"]')),
      descText: sel('[data-testid="leader-skill-desc"]')?.textContent.trim(),
      condVisible: !!box(sel('[data-testid="battle-condition-status"]')),
      condText: sel('[data-testid="battle-condition-status"]')?.textContent.trim(),
      manaText: sel('[data-testid="mana-crystals"]')?.textContent.trim(),
      deckText: sel('[data-testid="deck-graveyard-line"]')?.textContent.trim(),
      handCount: document.querySelectorAll('[data-testid="hand-card"]').length,
      allyUnits: document.querySelectorAll('[data-testid="ally-unit"]').length,
      enemyUnits: document.querySelectorAll('[data-testid="enemy-unit"]').length,
    };
  });
}

const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [], gaRequests = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('request', r => {
  if (/googletagmanager|google-analytics/.test(r.url())) gaRequests.push(r.url());
});
await page.route(/googletagmanager|google-analytics/, r => r.abort());
const tid = id => page.locator(`[data-testid="${id}"]`);

// --- 旅人: Beta0.2局面（マナ上限・累計破壊4） ---
await openBattle(page, 'traveler', 'beta02');
let r = await layoutReport(page);
check('旅人: 主人公側UIに重なりなし', r.overlaps.length === 0, r.overlaps.join(','));
check('旅人: HPは立ち絵足元・技能はHP直下',
  r.items.hp.y >= r.items.figure.bottom - 2 && r.items.skill.y >= r.items.hp.bottom - 1,
  JSON.stringify({ fig: r.items.figure, hp: r.items.hp, skill: r.items.skill }));
check('旅人: 技能ボタンにコスト表示', /ページをめくる[\s\S]*2マナ/.test(r.skillText), r.skillText);
check('条件情報は常時表示されない', !r.condVisible);
check('疲労0は表示しない', !/疲労/.test(r.deckText), r.deckText);
await page.screenshot({ path: join(root, 'screenshots/phase052-after-beta02-1600x900.png') });

// 技能説明ホバー（ボタンを隠さない）
await tid('leader-skill').hover();
await page.waitForTimeout(200);
r = await layoutReport(page);
check('技能説明がホバーで表示', r.descVisible && r.descText.includes('2マナ：1枚引く'), r.descText);
const descOverlap = await page.evaluate(() => {
  const a = document.querySelector('[data-testid="leader-skill"]').getBoundingClientRect();
  const b = document.querySelector('[data-testid="leader-skill-desc"]').getBoundingClientRect();
  return a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
});
check('技能説明がボタンを隠さない', !descOverlap);
await page.screenshot({ path: join(root, 'screenshots/phase052-after-skill-desc.png') });

// 技能発動とマナ消費（16→14、手札+1）
const handBefore = r.handCount;
await tid('leader-skill').click();
await page.waitForTimeout(400);
r = await layoutReport(page);
check('技能発動でマナ2消費・1ドロー',
  r.manaText.includes('14/8') && r.handCount === handBefore + 1,
  JSON.stringify({ mana: r.manaText, hand: [handBefore, r.handCount] }));
check('技能使用後はボタン無効', r.skillDisabled === true);

// 戦闘情報ポップオーバー
await tid('battle-info-toggle').click();
await page.waitForTimeout(200);
r = await layoutReport(page);
check('戦闘情報で条件確認可能', r.condVisible &&
  r.condText.includes('味方累計破壊数 4体') && r.condText.includes('あと1体') &&
  r.condText.includes('味方盤面 3体（達成済み）'), r.condText);
check('「残り0体」「あと0」表現なし', !/残り0|あと0/.test(r.condText), r.condText);
await page.screenshot({ path: join(root, 'screenshots/phase052-after-battle-info.png') });
await tid('battle-info-toggle').click();
await page.waitForTimeout(150);

// 条件付きカード詳細（人形劇の演出家 toy_u15 は手札にないため beta02 手札の
// 条件なしカードでは条件行が出ないことを確認し、条件付きは最大盤面局面で確認）
await page.locator('[data-testid="hand-card"]').first().hover();
await page.waitForTimeout(200);
check('条件なしカード詳細に条件行なし',
  await tid('detail-condition-status').count() === 0);

// --- 最大盤面5v5・手札8・マナ上限 ---
await openBattle(page, 'traveler', 'beta022');
r = await layoutReport(page);
check('最大盤面5v5・手札8', r.allyUnits === 5 && r.enemyUnits === 5 && r.handCount === 8,
  JSON.stringify({ a: r.allyUnits, e: r.enemyUnits, h: r.handCount }));
check('最大配置でも重なりなし', r.overlaps.length === 0, r.overlaps.join(','));
check('縦横スクロールなし', r.scrollW <= r.iw && r.scrollH <= r.ih,
  JSON.stringify(r));
await page.screenshot({ path: join(root, 'screenshots/phase052-after-max-1600x900.png') });
// 条件付きカード（人形劇の演出家/支配者）が盤面にいる局面で詳細条件表示を確認
const condUnit = page.locator('[data-testid="ally-unit"][data-card-id="toy_u13"]').first();
if (await condUnit.count()) {
  await condUnit.hover();
  await page.waitForTimeout(250);
  const ct = await tid('detail-condition-status').first().textContent().catch(() => '');
  check('条件付きカード詳細に関連条件のみ表示',
    /このターンの召喚数/.test(ct) && !/累計破壊|手札/.test(ct), ct);
} else check('条件付きカード詳細に関連条件のみ表示', false, 'toy_u13 not on board');

// --- 人形の少女 ---
await openBattle(page, 'doll-girl', 'beta02');
r = await layoutReport(page);
check('人形の少女: 重なりなし', r.overlaps.length === 0, r.overlaps.join(','));
check('人形の少女: 技能ボタンにゲージ表示',
  /もう一度、一緒に[\s\S]*ゲージ5/.test(r.skillText), r.skillText);
await tid('leader-skill').hover();
await page.waitForTimeout(200);
r = await layoutReport(page);
check('人形の少女: 長い技能説明が表示され折り返す',
  r.descVisible && r.descText.includes('修理ゲージ5消費') &&
  r.descText.includes('小型人形1体を召喚'), r.descText);
await page.screenshot({ path: join(root, 'screenshots/phase052-after-doll-girl.png') });

// キーボード: 技能ボタンへフォーカスで説明表示
await page.evaluate(() => document.querySelector('[data-testid="leader-skill"]').focus());
await page.waitForTimeout(200);
r = await layoutReport(page);
check('キーボードフォーカスで技能説明表示', r.descVisible);

// --- 画面サイズ ---
for (const [w, h, label] of [[1920, 1080, '1920x1080'], [1280, 720, '1280x720'],
    [844, 390, 'phone-landscape']]) {
  await page.setViewportSize({ width: w, height: h });
  await openBattle(page, 'traveler', 'beta022');
  r = await layoutReport(page);
  check(`${label}: 重なり・スクロールなし`,
    r.overlaps.length === 0 && r.scrollW <= r.iw + 1 && r.scrollH <= r.ih + 1,
    JSON.stringify({ overlaps: r.overlaps, sw: r.scrollW, iw: r.iw, sh: r.scrollH, ih: r.ih }));
  await page.screenshot({ path: join(root, `screenshots/phase052-after-${label}.png`) });
}

// --- タッチ ---
const touchCtx = await browser.newContext({
  viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
const tp = await touchCtx.newPage();
tp.on('pageerror', e => errors.push(String(e)));
await tp.route(/googletagmanager|google-analytics/, r2 => r2.abort());
await openBattle(tp, 'traveler', 'beta02');
await tp.locator('[data-testid="battle-info-toggle"]').tap();
await tp.waitForTimeout(250);
const tr = await layoutReport(tp);
check('タッチ: 戦闘情報を開ける', tr.condVisible, tr.condText);
check('タッチ: 重なりなし', tr.overlaps.length === 0, tr.overlaps.join(','));
await tp.screenshot({ path: join(root, 'screenshots/phase052-after-touch.png') });
await touchCtx.close();

check('ページエラーなし', errors.length === 0, errors.join(' | '));
check('GA外部送信なし', gaRequests.length === 0, gaRequests.join(','));
console.log(`\nphase052 browser check: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
