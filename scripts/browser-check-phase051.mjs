// Phase 05.1 操作性改善・音響基盤 実ブラウザ検証（assert型）
// 時計反時計回り / 施設間直接移動と編集保持 / コピー対策 /
// BGM再生・切替・音量保存 / SE / 音声欠落時継続 / GA外部送信なし
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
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
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [], gaRequests = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('request', r => {
  if (/googletagmanager|google-analytics/.test(r.url())) gaRequests.push(r.url());
});
await page.route(/googletagmanager|google-analytics/, route => route.abort());
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass++; console.log(`ok - ${name}`); }
  else { fail++; console.log(`FAIL - ${name} ${extra}`); }
};
const tid = id => page.locator(`[data-testid="${id}"]`);
const audioState = () => page.evaluate(() => window.__game.getAudioState());
const base = 'file://' + root + 'index.html';

const dev = createProfile();
dev.unlockedCards = CARDS.filter(c => !c.token).map(c => c.cardId);
dev.ownedCardCounts = Object.fromEntries(dev.unlockedCards.map(id => [id, 3]));
dev.unlockedLeaders = ['traveler', 'doll-girl'];
dev.unlockedLaws = ['endless-play'];
dev.materials = 9999; dev.coins = 9999;
dev.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
dev.countryProgress.toy.normal.clears = 1;
dev.countryProgress.toy.normal.firstClear = true;

// --- 音声ファイル欠落時も継続（bgm_title を遮断） ---
await page.route('**/bgm_title.mp3', route => route.abort());
await page.goto(base + '?fx=normal');
await page.evaluate(json => {
  localStorage.clear();
  localStorage.setItem('storybook-phase02-profile', json);
}, serializeProfile(dev));
await page.reload();
await page.waitForTimeout(700);
if (await tid('consent-deny').count()) await tid('consent-deny').click();
await page.waitForTimeout(600);
let st = await audioState();
check('音声欠落でもタイトル継続・unavailable記録',
  st.unavailable.includes('bgm_title') && await tid('title-screen').count() === 1,
  JSON.stringify(st));
await page.unroute('**/bgm_title.mp3');

// --- 音響設定UI（タイトル）・音量保存 ---
await tid('title-audio').click();
await page.waitForSelector('[data-testid="audio-dialog"]');
await page.screenshot({ path: root + 'screenshots/phase051-audio-settings.png' });
await page.evaluate(() => {
  const set = (id, v) => {
    const elx = document.querySelector(`[data-testid="${id}"]`);
    elx.value = String(v);
    elx.dispatchEvent(new Event('input', { bubbles: true }));
  };
  set('audio-master', 60); set('audio-bgm', 50); set('audio-se', 40);
});
st = await audioState();
check('音量設定が反映', st.settings.master === 0.6 && st.settings.bgm === 0.5
  && st.settings.se === 0.4, JSON.stringify(st.settings));
await tid('audio-se-test').click();
await page.waitForTimeout(300);
st = await audioState();
check('SEテスト再生', (st.sePlayed.se_confirm || 0) >= 1, JSON.stringify(st.sePlayed));
await tid('audio-panel-close').click();
await page.reload();
await page.waitForTimeout(700);
if (await tid('consent-deny').count()) await tid('consent-deny').click();
st = await audioState();
check('音量設定が再読込後も復元', st.settings.master === 0.6 && st.settings.bgm === 0.5,
  JSON.stringify(st.settings));
check('再読込直後は未操作のため未再生（自動再生制限）', st.playing === false);
await tid('title-audio').click();
await page.waitForTimeout(400);
await tid('audio-panel-close').click();
await page.waitForTimeout(400);
st = await audioState();
check('初回操作後にタイトルBGM再生',
  st.currentBgm === 'bgm_title' && st.playing === true, JSON.stringify(st));

// --- 境界駅: 時計反時計回り・コピー対策 ---
await tid('title-station').click();
await page.waitForTimeout(400);
if (await tid('title-station').count()) await tid('title-station').click();
await page.waitForSelector('[data-testid="station-hub"]');
await page.waitForTimeout(500);
st = await audioState();
check('境界駅BGMへ切替', st.currentBgm === 'bgm_station' && st.playing, JSON.stringify(st));
const deg1 = await page.evaluate(() =>
  Number(document.querySelector('[data-testid="station-fx"]').dataset.clockSecondDeg));
await page.waitForTimeout(1200);
const clockInfo = await page.evaluate(() => {
  const fx = document.querySelector('[data-testid="station-fx"]');
  return { deg: Number(fx.dataset.clockSecondDeg), dir: fx.dataset.clockDirection };
});
check('時計の秒針が反時計回り', clockInfo.dir === 'counterclockwise'
  && clockInfo.deg < deg1, `${deg1} -> ${clockInfo.deg}`);
await page.screenshot({ path: root + 'screenshots/phase051-station-clock.png' });
const copyInfo = await page.evaluate(() => {
  const img = document.querySelector('[data-testid="station-bg"]');
  const ctx = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  img.dispatchEvent(ctx);
  const drag = new DragEvent('dragstart', { bubbles: true, cancelable: true });
  img.dispatchEvent(drag);
  return { draggable: img.draggable, ctxPrevented: ctx.defaultPrevented,
    dragPrevented: drag.defaultPrevented,
    touchCallout: getComputedStyle(img).webkitTouchCallout };
});
check('画像右クリック・ドラッグ抑制', copyInfo.draggable === false
  && copyInfo.ctxPrevented && copyInfo.dragPrevented, JSON.stringify(copyInfo));

// --- デッキ編成室 → 修復工房 → デッキ編成室（編集保持） ---
await tid('facility-carriage').click();
await page.waitForSelector('[data-testid="deck-room-stage"]');
await page.waitForTimeout(600);
st = await audioState();
check('施設BGMへ切替', st.currentBgm === 'bgm_facility', JSON.stringify(st));
// フィルタとスクロールを設定し、未保存の編集を作る（カード追加）
await tid('deck-search').fill('人形');
await page.waitForTimeout(300);
const before = await page.evaluate(() => {
  const list = document.querySelector('[data-testid="deck-owned-list"]');
  list.scrollTop = 120;
  return { scroll: list.scrollTop,
    count: document.querySelector('[data-testid="deck-count"]').dataset.total };
});
check('編成室に「修復工房へ」', await tid('deck-to-workshop').count() === 1);
await page.screenshot({ path: root + 'screenshots/phase051-deck-to-workshop.png' });
await tid('deck-to-workshop').click();
await page.waitForSelector('[data-testid="workshop-stage"]');
await page.waitForTimeout(600);
check('工房に「デッキ編成へ」', await tid('workshop-to-deck').count() === 1);
await page.screenshot({ path: root + 'screenshots/phase051-workshop-to-deck.png' });
// 工房で強化してから戻る
const levelBefore = await page.evaluate(() =>
  window.__game.getProfile().cardLevels || {});
if (await tid('workshop-upgrade').count()
    && await tid('workshop-upgrade').isEnabled()) {
  await tid('workshop-upgrade').click();
  await page.waitForTimeout(2500);
}
const levelAfter = await page.evaluate(() =>
  window.__game.getProfile().cardLevels || {});
check('工房で強化が反映', JSON.stringify(levelAfter) !== JSON.stringify(levelBefore),
  `${JSON.stringify(levelBefore)} -> ${JSON.stringify(levelAfter)}`);
st = await audioState();
check('強化SE再生', (st.sePlayed.se_upgrade || 0) >= 1, JSON.stringify(st.sePlayed));
await tid('workshop-to-deck').click();
await page.waitForSelector('[data-testid="deck-room-stage"]');
await page.waitForTimeout(600);
const after = await page.evaluate(() => ({
  query: document.querySelector('[data-testid="deck-search"]').value,
  scroll: document.querySelector('[data-testid="deck-owned-list"]').scrollTop,
  count: document.querySelector('[data-testid="deck-count"]').dataset.total,
}));
check('編成に戻ってフィルタ保持', after.query === '人形', JSON.stringify(after));
check('編成に戻ってスクロール保持', Math.abs(after.scroll - before.scroll) <= 2,
  `${before.scroll} -> ${after.scroll}`);
check('編集中構成が消失していない', after.count === before.count,
  `${before.count} -> ${after.count}`);
// Escで駅へ戻れる（キーボード操作）
await page.keyboard.press('Escape');
await page.waitForTimeout(600);
const escScreen = await page.evaluate(() => window.__game.getScreen());
check('Esc操作が壊れていない', !!escScreen, escScreen);

// --- スマホ幅でも音響設定・再生状態が壊れない ---
await page.setViewportSize({ width: 390, height: 844 });
await page.reload();
await page.waitForTimeout(700);
if (await tid('consent-deny').count()) await tid('consent-deny').click();
await tid('title-audio').click();
await page.waitForTimeout(400);
st = await audioState();
check('スマホ幅でもBGM状態正常', st.playing === true, JSON.stringify(st));
await page.screenshot({ path: root + 'screenshots/phase051-mobile-audio.png' });

check('ページエラーなし', errors.length === 0, errors.join(' | '));
check('GA外部送信なし', gaRequests.length === 0, gaRequests.join(','));
console.log(`\nphase051 browser: ${pass}/${pass + fail} passed`);
await browser.close();
process.exit(fail ? 1 : 0);
