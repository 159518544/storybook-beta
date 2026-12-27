// Phase 13 検証モード公開 実ブラウザ検証（assert型）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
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
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, hasTouch: true });
const errors = []; page.on('pageerror', e => errors.push(String(e)));
let checks = 0, failures = 0;
const check = (n, c, d='') => { checks++; if (c) console.log(`ok ${checks} - ${n}`);
  else { failures++; console.error(`FAIL ${checks} - ${n} ${d}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = n => page.screenshot({ path: join(root, `screenshots/phase13-${n}.png`) });

// 通常タイトル
await page.goto('file://' + root + 'index.html?title=1');
await page.evaluate(() => { localStorage.clear();
  localStorage.setItem('storybook-phase03-checkpoint', 'NORMAL-SAVE'); });
await page.reload(); await sleep(900);
check('タイトルに検証モードボタン', await tid('title-dev-mode').count() === 1);
check('通常版にDEVトグルなし', await tid('dev11-toggle').count() === 0);
const verNormal = await tid('title-version').textContent().catch(() => '');
check('通常版バージョン表示', verNormal.includes('Phase 16'), verNormal);
if (await tid('consent-deny').count()) { await tid('consent-deny').click(); await sleep(300); }
await shot('title');
await tid('title-dev-mode').click(); await sleep(300);
check('確認ダイアログ表示', await tid('dev-mode-dialog').isVisible());
const dlg = await tid('dev-mode-dialog').textContent();
check('ダイアログ文面', dlg.includes('開発・動作確認用のモードです') &&
  dlg.includes('通常プレイのデータには影響しません'), dlg);
await shot('dialog');
await tid('dev-mode-cancel').click(); await sleep(300);
check('キャンセルで閉じる', await tid('dev-mode-dialog').count() === 0);
await tid('title-dev-mode').click(); await sleep(200);
await Promise.all([page.waitForURL(/dev\.html/), tid('dev-mode-start').click()]);
await sleep(900);
check('dev.htmlへ移動', page.url().includes('dev.html'), page.url());
check('DEV検証ボタン右上', await tid('dev11-toggle').count() === 1 &&
  (await tid('dev11-toggle').boundingBox()).x > 1200);
check('検証中バッジ常時表示', await tid('dev11-badge').isVisible() &&
  (await tid('dev11-badge').textContent()).includes('Phase 16'));
check('通常版へ戻るボタン', await tid('dev11-back').count() === 1);
await tid('dev11-toggle').click(); await sleep(300);
check('パネルにバージョン', (await tid('dev11-version').textContent()).includes('Phase 16'));
check('立ち絵検証ボタン維持', await tid('dev11-toy-standees').count() === 1);
await shot('dev-panel');
// 全カード付与しても通常に反映なし
await tid('dev11-rich').click(); await sleep(600);
let st = await page.evaluate(() => ({
  normal: localStorage.getItem('storybook-phase03-checkpoint'),
  devKeys: Object.keys(localStorage).filter(k => k.startsWith('storybook-dev11:')),
  cards: Object.values(window.__sbDev.profile.ownedCardCounts).filter(n => n === 3).length,
  coins: window.__sbDev.profile.coins }));
check('全カード付与・通常不変', st.normal === 'NORMAL-SAVE' && st.cards === 69 && st.coins === 99999, JSON.stringify(st));
check('devキー保存', st.devKeys.length > 0);
// 再読み込み維持
await page.reload(); await sleep(900);
st = await page.evaluate(() => ({ coins: window.__sbDev.profile.coins,
  normal: localStorage.getItem('storybook-phase03-checkpoint') }));
check('再読み込み後検証データ維持', st.coins === 99999 && st.normal === 'NORMAL-SAVE', JSON.stringify(st));
// 初期化で通常不変
await tid('dev11-toggle').click(); await sleep(200);
await tid('dev11-clear').click(); await sleep(400);
st = await page.evaluate(() => ({
  normal: localStorage.getItem('storybook-phase03-checkpoint'),
  devKeys: Object.keys(localStorage).filter(k => k.startsWith('storybook-dev11:')) }));
check('検証初期化で通常セーブ不変', st.normal === 'NORMAL-SAVE' && st.devKeys.length === 0, JSON.stringify(st));
// 通常へ戻る
await tid('dev11-back').click();
await page.waitForURL(/index\.html/); await sleep(900);
check('通常版へ復帰', page.url().includes('index.html') && await tid('title-dev-mode').count() === 1);
// スマホ横
await page.setViewportSize({ width: 844, height: 390 }); await sleep(400);
const box = await tid('title-dev-mode').boundingBox();
check('スマホ横でボタン画面内', box && box.x >= 0 && box.x + box.width <= 846, JSON.stringify(box));
await shot('mobile-title');
await tid('title-dev-mode').click(); await sleep(300);
check('スマホ横ダイアログ', await tid('dev-mode-dialog').isVisible());
await shot('mobile-dialog');
check('ページエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`phase13 browser: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
