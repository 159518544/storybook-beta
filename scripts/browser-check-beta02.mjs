// Closed Beta 0.2 戦略性拡張 実ブラウザ検証（assert型）
// 新規カード使用 / 身代わり2段階+キャンセル / 合成2体 / 変身 / 墓地選択 /
// 生成 / 累計破壊・条件表示 / 図鑑50種 / デッキ25枚 / キーボード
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
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass++; console.log(`ok - ${name}`); }
  else { fail++; console.log(`FAIL - ${name} ${extra}`); }
};
const tid = (page, id) => page.locator(`[data-testid="${id}"]`);
const battle = page => page.evaluate(() => window.__game.getBattle());
const shot = (page, name) => page.screenshot({ path: join(root, 'screenshots', name) });
const handCard = (page, id) =>
  page.locator(`[data-testid="hand-card"][data-card-id="${id}"]`).first();
const unitEl = (page, side, id) =>
  page.locator(`[data-testid="${side === 0 ? 'ally' : 'enemy'}-unit"][data-card-id="${id}"]`).first();

const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [], gaRequests = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('request', r => {
  if (/googletagmanager|google-analytics/.test(r.url())) gaRequests.push(r.url());
});
await page.route(/googletagmanager|google-analytics/, route => route.abort());

// タイトル版表示
await page.goto(`file://${root}index.html?title=1`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('[data-testid="title-screen"]');
check('タイトルにClosed Beta 0.2表示',
  (await tid(page, 'title-version').textContent()).includes('Closed Beta 0.2'));
if (await tid(page, 'consent-deny').count()) await tid(page, 'consent-deny').click();
await shot(page, 'beta02-title.png');

// デバッグ戦闘＋Beta0.2局面
await page.goto(`file://${root}index.html?debug=1&fx=skip`);
await page.waitForSelector('[data-testid="debug-enemy"]');
await tid(page, 'debug-enemy').selectOption('windup-playmate');
await tid(page, 'debug-start-battle').click();
await page.waitForTimeout(500);
const drawer = tid(page, 'debug-drawer');
if (await drawer.count() && !(await drawer.evaluate(d => d.open)))
  await tid(page, 'debug-drawer-toggle').click();
await page.waitForTimeout(150);
await tid(page, 'debug-scenario-beta02').click();
await page.waitForTimeout(300);
if (await drawer.count() && await drawer.evaluate(d => d.open))
  await tid(page, 'debug-drawer-toggle').click();
await page.waitForTimeout(200);

let b = await battle(page);
check('Beta0.2局面: 味方3・敵2・手札5',
  b.board[0].length === 3 && b.board[1].length === 2 && b.handCount[0] === 5,
  JSON.stringify({ board: b.board.map(x => x.map(u => u.cardId)), hand: b.handCount }));
const status = await tid(page, 'battle-condition-status').textContent();
check('累計破壊・条件表示（味方4/敵1・5体まで残り1）',
  status.includes('味方累計破壊数 4体') &&
  status.includes('敵累計破壊数 1体') && status.includes('あと1体'), status);
await shot(page, 'beta02-battle-conditions.png');

// 身代わり: 1段階目選択→キャンセルで状態不変
const before = JSON.stringify((await battle(page)).board);
await handCard(page, 'toy_s05').click();
await page.waitForTimeout(200);
await unitEl(page, 0, 'toy_u09').click();
await page.waitForTimeout(200);
check('身代わり1/2選択表示',
  (await page.locator('body').textContent()).includes('1/2'));
check('1段階目では盤面不変',
  JSON.stringify((await battle(page)).board) === before);
await shot(page, 'beta02-scapegoat-step1.png');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
check('Escキャンセルで盤面・手札不変',
  JSON.stringify((await battle(page)).board) === before &&
  (await battle(page)).handCount[0] === 5);

// 身代わり確定: 味方いたずら人形×敵衛兵を同時破壊
await handCard(page, 'toy_s05').click();
await page.waitForTimeout(150);
await unitEl(page, 0, 'toy_u09').click();
await page.waitForTimeout(150);
await unitEl(page, 1, 'neu_u02').click();
await page.waitForTimeout(600);
b = await battle(page);
check('身代わり確定で両方破壊',
  !b.board[0].some(u => u.cardId === 'toy_u09') &&
  !b.board[1].some(u => u.cardId === 'neu_u02'),
  JSON.stringify(b.board.map(x => x.map(u => u.cardId))));
const status2 = await tid(page, 'battle-condition-status').textContent();
check('累計破壊が味方5へ更新・条件達成表示',
  status2.includes('味方累計破壊数 5体（達成済み）') && !status2.includes('あと0'), status2);
await shot(page, 'beta02-scapegoat-done.png');

// 人形合成カード版: 小型人形2体選択
await handCard(page, 'toy_s07').click();
await page.waitForTimeout(150);
const dolls = page.locator('[data-testid="ally-unit"][data-card-id="toy_t01"]');
check('小型人形2体が選択対象', await dolls.count() === 2);
await dolls.nth(0).click();
await page.waitForTimeout(150);
check('合成1体選択では未確定',
  (await battle(page)).board[0].filter(u => u.cardId === 'toy_t01').length === 2);
await page.locator('[data-testid="ally-unit"][data-card-id="toy_t01"]').nth(1).click();
await page.waitForTimeout(600);
b = await battle(page);
check('合成で3/3疾走の合体人形が誕生',
  b.board[0].some(u => u.cardId === 'toy_t03' && u.atk === 3 && u.hp === 3),
  JSON.stringify(b.board[0].map(u => u.cardId)));
await shot(page, 'beta02-fusion-card.png');

// 変身: 敵の王→防壁人形
await handCard(page, 'toy_u17').click();
await page.waitForTimeout(150);
await unitEl(page, 1, 'toy_u07').click();
await page.waitForTimeout(700);
b = await battle(page);
check('変身で敵が3/3防壁人形になる',
  b.board[1].some(u => u.cardId === 'toy_t04' && u.atk === 3 && u.hp === 3) &&
  !b.board[1].some(u => u.cardId === 'toy_u07'),
  JSON.stringify(b.board[1].map(u => u.cardId)));
await shot(page, 'beta02-transform.png');

// 墓地選択: 記憶の修復で墓地カードを山札へ
const handBeforeGrave = (await battle(page)).handCount[0];
await handCard(page, 'neu_s08').click();
await page.waitForTimeout(250);
const graveCards = page.locator('[data-testid="graveyard-card"]');
check('墓地選択候補が表示される', await graveCards.count() >= 1,
  String(await graveCards.count()));
await shot(page, 'beta02-graveyard-select.png');
await graveCards.first().click();
await page.waitForTimeout(600);
b = await battle(page);
check('墓地→山札で手札が1枚減る', b.handCount[0] === handBeforeGrave - 1,
  `${handBeforeGrave} -> ${b.handCount[0]}`);

// 生成: 不思議なおもちゃ箱で手札+1（-1+2）
const handBeforeGen = (await battle(page)).handCount[0];
await handCard(page, 'toy_s09').click();
await page.waitForTimeout(700);
b = await battle(page);
check('生成で手札が差し引き+1', b.handCount[0] === handBeforeGen + 1,
  `${handBeforeGen} -> ${b.handCount[0]}`);
await shot(page, 'beta02-generate.png');

// キーボード: 矢印で選択が動く
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(200);
check('キーボード選択が表示される',
  await page.evaluate(() => !!document.querySelector('[data-kb-selected]')));

// 図鑑50種・デッキ25枚（駅へ戻る）
await page.goto(`file://${root}index.html?fx=skip&fast=1`);
await page.waitForTimeout(800);
const profile = await page.evaluate(() => window.__game.getProfile());
check('保存デッキ25枚', profile.deck.length === 25, String(profile.deck.length));
await tid(page, 'facility-library').click();
await page.waitForTimeout(600);
await tid(page, 'library-open-book').click();
await page.waitForTimeout(900);
// おもちゃの国の絵本を開く（2冊目想定。開ける本を順に試す）
const books = page.locator('.library-book:not(.locked)');
if (await books.count()) { await books.first().click(); await page.waitForTimeout(900); }
const libText = await page.locator('body').textContent();
check('図鑑に50種の収集表示', /50/.test(libText), libText.slice(0, 200));
await shot(page, 'beta02-library.png');
for (let i = 0; i < 4 && await tid(page, 'facility-carriage').count() === 0; i++) {
  if (await tid(page, 'back-station').count()) {
    await tid(page, 'back-station').first().click();
  } else {
    await page.keyboard.press('Escape');
  }
  await page.waitForTimeout(450);
}
if (await tid(page, 'facility-carriage').count()) {
  await tid(page, 'facility-carriage').click();
  await page.waitForTimeout(700);
  const deckText = await page.locator('body').textContent();
  check('デッキ編成室に25枚表示', deckText.includes('25'), deckText.slice(0, 200));
  await shot(page, 'beta02-deck-room.png');
} else {
  check('デッキ編成室へ入室できる', false, 'facility-carriage not found');
}

check('ページエラーなし', errors.length === 0, errors.join(' | '));
check('GA外部送信なし（環境隔離）', gaRequests.length === 0, gaRequests.join(','));
await browser.close();
console.log(`beta02 browser: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
