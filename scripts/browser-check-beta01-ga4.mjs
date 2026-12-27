// Closed Beta 0.1 GA4基準版 実ブラウザ検証: タイトル / 同意拒否・同意（外部送信は遮断・環境隔離で発生しないこと） /
// セーブ管理 / 報告 / 戦闘途中・敵ターン途中リロード復元 / 解像度
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { join, extname } from 'node:path';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
mkdirSync(root + 'screenshots', { recursive: true });
const distRoot = process.env.BETA_DIST || root;
const base = `file://${distRoot}index.html`;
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
const tid = (page, id) => page.locator(`[data-testid="${id}"]`);
const screen = page => page.evaluate(() => window.__game?.getScreen());
const shot = (page, name) => page.screenshot({ path: join(root, 'screenshots', name) });

const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [], gaRequests = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('request', r => {
  if (/googletagmanager|google-analytics/.test(r.url())) gaRequests.push(r.url());
});
// 実GA送信禁止: GA系リクエストは全て遮断（モック）して記録する
await page.route(/googletagmanager|google-analytics/, route => {
  gaRequests.push('blocked:' + route.request().url());
  return route.abort();
});
await page.goto(base);
await page.waitForSelector('[data-testid="title-screen"]');
check('ネスト配置でタイトル表示', (await screen(page)) === 'title');
check('Closed Beta 0.1表示',
  (await tid(page, 'title-version').textContent()).includes('Closed Beta 0.1'));
check('初回同意ダイアログ表示', await tid(page, 'analytics-consent').count() === 1);
check('同意前にGA読込なし', gaRequests.length === 0, gaRequests.join(','));
await shot(page, 'beta01-ga4-title-consent.png');
await tid(page, 'consent-deny').click();
await page.waitForTimeout(200);
check('同意拒否でもタイトル操作可', await tid(page, 'title-new').isEnabled());
check('拒否後もGA読込なし', gaRequests.length === 0);
await shot(page, 'beta01-ga4-title.png');
// 操作説明
await tid(page, 'title-guide').click();
await page.waitForSelector('[data-testid="guide-dialog"]');
await tid(page, 'guide-close').click();
// 報告ダイアログ
await tid(page, 'title-report').click();
await page.waitForSelector('[data-testid="report-dialog"]');
await shot(page, 'beta01-ga4-report.png');
await tid(page, 'report-close').click();
// はじめから→駅
await tid(page, 'title-new').click();
await page.waitForTimeout(400);
check('はじめからで境界駅', (await screen(page)) === 'station', await screen(page));
// 出発（航路室経由は既存検証で確認済み。ここはデバッグなし通常導線）
await page.evaluate(() => {
  document.querySelector('[data-facility="train"]')?.dispatchEvent(
    new MouseEvent('click', { bubbles: true }));
});
await page.waitForTimeout(2500);
check('航路室へ遷移', (await screen(page)) === 'world', await screen(page));
const depart = page.locator('[data-testid^="world-depart"],[data-testid="depart"]').first();
if (await depart.count()) { await depart.click(); await page.waitForTimeout(2500); }
check('出発してマップ', (await screen(page)) === 'map', await screen(page));
// 戦闘マスへ
let battleNode = page.locator(
  '[data-testid="map-node"][data-available="true"]:is([data-node-type="battle"],[data-node-type="elite"])').first();
for (let attempt = 0; attempt < 6 && await battleNode.count() === 0; attempt++) {
  // 戦闘マスが第1層にないシードは初期化して引き直す
  await page.evaluate(() => localStorage.clear());
  await page.goto(base);
  await page.waitForSelector('[data-testid="title-screen"]');
  if (await tid(page, 'consent-deny').count()) await tid(page, 'consent-deny').click();
  await tid(page, 'title-new').click();
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('[data-facility="train"]')
    ?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(2500);
  const dep = page.locator('[data-testid^="world-depart"],[data-testid="depart"]').first();
  if (await dep.count()) { await dep.click(); await page.waitForTimeout(2500); }
  battleNode = page.locator(
    '[data-testid="map-node"][data-available="true"]:is([data-node-type="battle"],[data-node-type="elite"])').first();
}
check('通常戦マスがある', await battleNode.count() === 1);
await battleNode.click();
await page.waitForTimeout(1200);
check('戦闘開始', (await screen(page)) === 'battle', await screen(page));
await tid(page, 'mulligan-confirm').click();
await page.waitForTimeout(400);
const before = await page.evaluate(() => {
  const b = window.__game.getBattle();
  return { hp: b.hp, handCount: b.handCount, phase: b.phase,
    board: b.board.map(s => s.map(u => u.cardId)) };
});
// 戦闘途中リロード→タイトル→つづきからで同局面
await page.reload();
await page.waitForSelector('[data-testid="title-screen"]');
check('リロード後はタイトル', (await screen(page)) === 'title');
check('つづきから状態表示（戦闘中）',
  (await tid(page, 'title-continue').textContent()).includes('戦闘'));
await tid(page, 'title-continue').click();
await page.waitForTimeout(600);
check('戦闘画面へ復元', (await screen(page)) === 'battle', await screen(page));
const after = await page.evaluate(() => {
  const b = window.__game.getBattle();
  return { hp: b.hp, handCount: b.handCount, phase: b.phase,
    board: b.board.map(s => s.map(u => u.cardId)) };
});
check('HP・手札・ターン・盤面が復元と一致',
  JSON.stringify(before) === JSON.stringify(after),
  `${JSON.stringify(before)} vs ${JSON.stringify(after)}`);
await shot(page, 'beta01-ga4-battle-restored.png');
// 敵ターン途中リロード（ターン終了直後に再読込）
await tid(page, 'end-turn').click();
await page.waitForTimeout(150);
await page.reload();
await page.waitForSelector('[data-testid="title-screen"]');
await tid(page, 'title-continue').click();
await page.waitForTimeout(4000);
const resumed = await page.evaluate(() => window.__game.getBattle());
check('敵ターン復元後、進行が止まらない',
  resumed && (resumed.current === 0 || resumed.winner !== null),
  JSON.stringify(resumed && { current: resumed.current, winner: resumed.winner }));
// セーブ管理（駅へ戻ってから）: 境界駅から再開は冒険放棄確認
await page.reload();
await page.waitForSelector('[data-testid="title-screen"]');
await tid(page, 'title-save').click();
await page.waitForSelector('[data-testid="save-dialog"]');
check('セーブ管理に最終保存日時',
  (await tid(page, 'save-last-saved').textContent()).includes('最終保存'));
check('分析設定（開発環境では外部送信なし表示）',
  (await page.locator('.analytics-settings').textContent())
    .includes('開発環境のため外部送信は行われません'));
// 同意しても環境隔離（file://・開発画面）ではGA読込・送信が発生しない
await tid(page, 'analytics-grant').click();
await page.waitForTimeout(500);
check('同意後も環境隔離でGA外部リクエストなし', gaRequests.length === 0,
  gaRequests.join(','));
check('同意設定が保存される', await page.evaluate(() =>
  localStorage.getItem('storybook-beta-analytics-consent-v2')) === 'granted');
await tid(page, 'analytics-deny').click();
await page.waitForTimeout(300);
check('停止設定が保存される', await page.evaluate(() =>
  localStorage.getItem('storybook-beta-analytics-consent-v2')) === 'denied');
check('停止後もGA外部リクエストなし', gaRequests.length === 0);
await shot(page, 'beta01-ga4-save-manager.png');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
await tid(page, 'title-station').click();
await page.waitForTimeout(300);
check('冒険放棄確認が表示される',
  (await tid(page, 'title-station').textContent()).includes('放棄'));
await tid(page, 'title-station').click();
await page.waitForTimeout(500);
check('確認後に境界駅から再開', (await screen(page)) === 'station',
  await screen(page));
// 1280x720
await page.setViewportSize({ width: 1280, height: 720 });
await page.goto(base);
await page.waitForSelector('[data-testid="title-screen"]');
const overflow = await page.evaluate(() =>
  document.documentElement.scrollHeight <= innerHeight + 2);
check('1280×720タイトル縦スクロールなし', overflow);
await shot(page, 'beta01-ga4-title-1280.png');
check('ページエラーなし', errors.length === 0, errors.join(' | '));
check('GA外部送信なし（遮断モック・環境隔離）', gaRequests.length === 0, gaRequests.join(','));

await browser.close();
console.log(`beta01-ga4 browser: ${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
