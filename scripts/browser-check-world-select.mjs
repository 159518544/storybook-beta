// 時空航路室（Phase 03.1 世界選択）実ブラウザ検証（assert型）
// 5枠重なりなし・ランク切替・未解放/Hard出発不可・Normal出発・連打防止・
// 駅へ戻る・セーブ維持・2解像度・演出省略
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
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
  await page.evaluate(() => document.querySelector('[data-testid="world-select"]')
    ?.scrollIntoView({ block: 'start' }));
  await sleep(250);
  await page.screenshot({ path: root + 'screenshots/' + name });
};
const screen = () => page.evaluate(() => window.__game?.getScreen());

// A) 駅機関車 → 大時計演出 → 時空航路室
await page.goto(`${base}?fx=normal`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(700);
const profileBefore = await page.evaluate(() => window.__game.getProfile());
await tid('facility-train').click();
await sleep(450);
check('入室時に大時計演出が再生される',
  await page.evaluate(() =>
    document.querySelector('[data-testid="station-fx"]')?.dataset.departing === '1'));
await page.waitForSelector('[data-testid="world-select"]', { timeout: 4000 });
await sleep(600);
check('時空航路室が表示され駅演出が残らない',
  (await screen()) === 'world' && await tid('station-fx').count() === 0);
check('正式背景と素材6種が読み込まれる', await page.evaluate(() => {
  const imgs = [...document.querySelectorAll('[data-testid="world-select"] img')];
  return imgs.length >= 8 && imgs.every(i => i.complete && i.naturalWidth > 0);
}));
check('浮遊島5枠が表示される', await page.locator('.world-island').count() === 5);
const geo = await page.evaluate(() => {
  const win = document.querySelector('[data-testid="world-window"]').getBoundingClientRect();
  const islands = [...document.querySelectorAll('.world-island')]
    .map(e => e.getBoundingClientRect());
  let overlap = false;
  for (let i = 0; i < islands.length; i++)
    for (let j = i + 1; j < islands.length; j++) {
      const a = islands[i], b = islands[j];
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 4 && oy > 4) overlap = true;
    }
  const inside = islands.every(r =>
    r.left >= win.left - 2 && r.right <= win.right + 2 &&
    r.top >= win.top - 2 && r.bottom <= win.bottom + 2);
  return { overlap, inside,
    overflow: document.documentElement.scrollWidth > innerWidth + 1 };
});
check('5枠が重ならず窓枠内・横はみ出しなし',
  !geo.overlap && geo.inside && !geo.overflow, JSON.stringify(geo));
check('おもちゃの国が選択され掲示板に国の情報',
  (await tid('world-board-body').innerText()).includes('おもちゃの国') &&
  (await tid('world-board-body').innerText()).includes('忘れられた人形の少女'));
await shot('72-world-select.png');
await tid('world-tab-rewards').click(); await sleep(250);
check('報酬タブに初回報酬・入手カード・衣装',
  (await tid('world-board-body').innerText()).includes('ぬいぐるみの守護者') &&
  (await tid('world-board-body').innerText()).includes('限定衣装'));
await shot('73-world-rewards.png');
await tid('world-tab-info').click(); await sleep(200);

// B) 未解放国・Hardは出発不可
await tid('route-locked-country-2').click(); await sleep(250);
check('未解放国は未公開表示で出発不可',
  (await tid('world-board-body').innerText()).includes('未公開') &&
  await tid('depart').isDisabled());
await tid('route-toy').click(); await sleep(250);
await tid('difficulty-hard').click(); await sleep(250);
check('Hardは選択できずNormalのまま出発可能',
  await tid('difficulty-normal').evaluate(e => e.className.includes('selected')) &&
  !(await tid('depart').isDisabled()));

// C) ランク切替（ボタン・ダイヤル・スワイプ）と針回転
const angle1 = await tid('rank-needle').getAttribute('data-angle');
await shot('74-world-rank1.png');
await tid('rank-next').click(); await sleep(700);
check('Rank IIへ切替わり針が回転・全枠未解放',
  (await tid('world-rank-label').innerText()) === 'Rank II' &&
  (await tid('rank-needle').getAttribute('data-angle')) !== angle1 &&
  await page.locator('.world-island.locked').count() === 5 &&
  await tid('depart').isDisabled());
await shot('75-world-rank2.png');
await tid('rank-dial').click(); await sleep(700);
check('ダイヤル操作でRank IIIへ',
  (await tid('world-rank-label').innerText()) === 'Rank III');
const winBox = await tid('world-window').boundingBox();
await page.mouse.move(winBox.x + winBox.width * 0.3, winBox.y + winBox.height * 0.5);
await page.mouse.down();
await page.mouse.move(winBox.x + winBox.width * 0.75, winBox.y + winBox.height * 0.5,
  { steps: 8 });
await page.mouse.up(); await sleep(700);
check('スワイプでRank IIへ戻る',
  (await tid('world-rank-label').innerText()) === 'Rank II');
await tid('rank-prev').click(); await sleep(700);
check('Rank Iへ戻りおもちゃの国が選択される',
  (await tid('world-rank-label').innerText()) === 'Rank I' &&
  (await tid('world-board-body').innerText()).includes('おもちゃの国'));

// D) 解像度 1280x720
await page.setViewportSize({ width: 1280, height: 720 });
await sleep(500);
check('1280x720で表示崩れ・横はみ出しなし', await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="world-select"]').getBoundingClientRect();
  return Math.abs(stage.width / stage.height - 1672 / 941) < 0.02 &&
    document.documentElement.scrollWidth <= innerWidth + 1;
}));
await shot('76-world-select-1280x720.png');
await page.setViewportSize({ width: 1600, height: 900 });
await sleep(400);

// E) 駅へ戻る → 再入室 → Normal出発（連打で二重生成なし）
await tid('back-station').click(); await sleep(400);
check('境界駅へ戻れる', (await screen()) === 'station' &&
  await tid('station-hub').count() === 1);
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]', { timeout: 4000 });
await sleep(500);
await tid('depart').click();
await sleep(350);
check('出発時に列車が航路上を移動する',
  await page.evaluate(() =>
    document.querySelector('[data-testid="world-train"]')?.classList.contains('departing')));
await shot('77-world-depart.png');
await tid('depart').click({ force: true }).catch(() => {});
await page.waitForSelector('[data-testid="map"]', { timeout: 4000 });
await sleep(400);
const run = await page.evaluate(() => window.__game.getRun());
check('Normalから既存冒険が開始しランは1つだけ',
  (await screen()) === 'map' && run?.country === 'toy' &&
  run?.difficulty === 'normal' && run?.map?.layers?.length === 6);
check('既存セーブ（プロフィール）が維持される', await page.evaluate((before) => {
  const p = window.__game.getProfile();
  return p.coins === before.coins && p.materials === before.materials &&
    JSON.stringify(p.unlockedCards) === JSON.stringify(before.unlockedCards);
}, profileBefore));

// F) 演出省略: 静止・即時遷移
await page.evaluate(() => localStorage.clear());
await page.goto(`${base}?fx=skip`);
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(500);
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]', { timeout: 3000 });
await sleep(400);
check('省略モードは航路室演出が静止する',
  await tid('world-select').getAttribute('data-fx-mode') === 'still' &&
  await page.evaluate(() =>
    getComputedStyle(document.querySelector('.world-island')).animationName === 'none'));
await shot('78-world-select-skip.png');
await tid('depart').click();
await page.waitForSelector('[data-testid="map"]', { timeout: 3000 });
check('省略モードは列車演出なしで即時遷移', (await screen()) === 'map');

check('コンソールエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\nworld-select browser check: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
