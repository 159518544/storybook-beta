// Phase 03.3I 所持枚数方式 実ブラウザ検証
// 編成室の所持/編成枚数と編成上限、図書の所持表示、召喚結果の
// 獲得区別（3枚目/上限変換）、再読み込み後の所持枚数保持
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  createProfile, serializeProfile, grantCards,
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
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);

// 所持状態: toy_u01×2、toy_u02×3、無属性は neu_u01×2以外を上限3に
const dev = createProfile();
grantCards(dev, ['toy_u01', 'toy_u01', 'toy_u02', 'toy_u02', 'toy_u02',
  'toy_u03', 'toy_s01']);
for (const id of Object.keys(dev.ownedCardCounts))
  if (id.startsWith('neu_') && id !== 'neu_u01')
    while (dev.ownedCardCounts[id] < 3) grantCards(dev, [id]);
grantCards(dev, ['neu_u08', 'neu_u08', 'neu_u08',
  'neu_u09', 'neu_u09', 'neu_u09', 'neu_s06', 'neu_s06', 'neu_s06']);
dev.coins = 1000;
dev.ticketOffice.tickets.summon = 10;

await page.goto(base + '?fx=skip');
await page.evaluate(json => {
  localStorage.setItem('storybook-phase02-profile', json);
  localStorage.removeItem('storybook-phase02-run');
  localStorage.removeItem('storybook-phase03-checkpoint');
}, serializeProfile(dev));
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(500);
check('駅に所持カード種類数が表示',
  (await page.locator('body').innerText()).includes('所持カード'));

// --- 編成室: 所持/編成枚数と上限 ---
await tid('facility-carriage').click();
await page.waitForSelector('[data-testid="deck-room-stage"]');
await sleep(600);
const ownedRow = id => page.locator(
  `[data-testid="deck-owned-card"][data-card-id="${id}"]`);
check('編成室: toy_u01 所持×2・編成×0/2 表示',
  (await ownedRow('toy_u01').innerText()).includes('所持×2') &&
  (await ownedRow('toy_u01').innerText()).includes('編成×0/2'));
check('編成室: neu_u01 所持×2・編成×2/2 で追加ボタン無効',
  (await ownedRow('neu_u01').innerText()).includes('編成×2/2') &&
  await ownedRow('neu_u01').locator('[data-testid="deck-add-btn"]')
    .isDisabled());
// デッキから2枚外して toy_u01 を2枚追加、3枚目は追加不可
// Phase 06.7.2: 枚数変更は−ボタン（カード本体クリックは詳細表示）
await page.locator('[data-testid="deck-card"][data-card-id="neu_s05"] ' +
  '[data-testid="deck-remove-btn"]').first().click();
await sleep(300);
await page.locator('[data-testid="deck-card"][data-card-id="neu_s04"] ' +
  '[data-testid="deck-remove-btn"]').first().click();
await sleep(300);
await ownedRow('toy_u01').locator('[data-testid="deck-add-btn"]').click();
await sleep(300);
await ownedRow('toy_u01').locator('[data-testid="deck-add-btn"]').click();
await sleep(300);
check('編成室: toy_u01を所持2枚まで編成でき3枚目は不可',
  (await ownedRow('toy_u01').innerText()).includes('編成×2/2') &&
  await ownedRow('toy_u01').locator('[data-testid="deck-add-btn"]')
    .isDisabled());
await tid('deck-room-stage').screenshot(
  { path: root + 'screenshots/146-deck-room-owned.png' });
await page.reload(); // 未保存編成を破棄して駅へ
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(500);

// --- 図書: 所持枚数表示 ---
await tid('facility-library').click();
await page.waitForSelector('[data-testid="library-stage"]');
await sleep(600);
await tid('library-open-book').click();
await sleep(800);
await tid('library-book-toy').click();
await sleep(600);
await tid('library-chapter-cards').click();
await sleep(600);
const libText = await tid('library-pages').innerText();
check('図書: カードに所持×nが表示される', /所持×[123]/.test(libText),
  libText.slice(0, 200));
await tid('library-stage').screenshot(
  { path: root + 'screenshots/147-library-owned.png' });
await tid('back-station').click();
await sleep(500);

// --- 召喚: 獲得区別表示（3枚目 or 上限変換） ---
await tid('facility-tickets').click();
await sleep(600);
await tid('ticket-area-summon').click();
await sleep(600);
const poolText = await tid('summon-pool').innerText();
check('召喚プールに所持×n表示', /所持×[23]/.test(poolText));
await tid('summon-run-10').click();
await page.waitForSelector('[data-testid="summon-result"]', { timeout: 15000 });
await sleep(500);
const resultText = await tid('summon-result').innerText();
check('召喚結果: 3枚目/上限変換を区別表示',
  resultText.includes('所持上限（3枚）') ||
  resultText.includes('3枚目を獲得'), resultText.slice(0, 300));
check('召喚結果: 旧「重複→変換」表示が残っていない',
  !resultText.includes('重複→'));
await page.screenshot({ path: root + 'screenshots/145-summon-owned-result.png' });
await tid('summon-result-close').click();
await sleep(500);

// --- 再読み込みで所持枚数保持 ---
const before = await page.evaluate(() => {
  const raw = localStorage.getItem('storybook-phase03-checkpoint');
  return JSON.parse(raw).profile.ownedCardCounts;
});
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(500);
const after = await page.evaluate(() => {
  const raw = localStorage.getItem('storybook-phase03-checkpoint');
  return raw ? JSON.parse(raw).profile.ownedCardCounts : null;
});
check('再読み込み後も所持枚数が不変',
  JSON.stringify(before) === JSON.stringify(after));
check('コンソールエラーなし', errors.length === 0, errors.join('; '));

await browser.close();
console.log(`browser-check-owned: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
