// 時空魔法工房（Phase 03.3A カード恒久強化）実ブラウザ検証（assert型）
// 一覧/フィルター・プレビュー無変更・1Lv/指定/最大・蓄積Lv・素材不足/未解放/最大Lv拒否・
// 連打防止・演出省略・2解像度・一覧スクロール・天球儀回転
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
const selectCard = async id => {
  await page.locator(`[data-testid="workshop-card"][data-card-id="${id}"] .sb-card`).click();
  await sleep(200);
};
async function loadProfile(mutate, query = '?fx=normal') {
  const dev = createProfile();
  mutate(dev);
  await page.goto(base + query);
  await page.evaluate(json => {
    localStorage.setItem('storybook-phase02-profile', json);
    localStorage.removeItem('storybook-phase02-run');
    localStorage.removeItem('storybook-phase03-checkpoint'); // 03.3F: 旧形式読込を再現
  }, serializeProfile(dev));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
  await tid('facility-workshop').click();
  await page.waitForSelector('[data-testid="workshop-stage"]');
  await sleep(600);
  await tid('workshop-stage').scrollIntoViewIfNeeded();
}

// A) 通常表示・素材・配置
await loadProfile(dev => {
  dev.materials = 5000;
  dev.unlockedCards = CARDS.filter(c => !c.token).map(c => c.cardId);
  dev.unlockedLeaders = ['traveler', 'doll-girl'];
  dev.unlockedLaws = ['endless-play'];
  dev.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  dev.countryProgress.toy.normal.clears = 1;
  dev.countryProgress.toy.normal.firstClear = true;
});
check('工房背景と正式素材が読み込まれる', await page.evaluate(() => {
  const bg = document.querySelector('[data-testid="workshop-bg"]');
  const imgs = [...document.querySelectorAll('[data-testid="workshop-stage"] img')];
  return bg.complete && bg.naturalWidth === 1672 &&
    imgs.length >= 10 && imgs.every(i => i.complete && i.naturalWidth > 0);
}));
check('所持カード26種が書棚に表示', await tid('workshop-card').count() === 26);
const geo = await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="workshop-stage"]')
    .getBoundingClientRect();
  const r = id => document.querySelector(`[data-testid="${id}"]`)
    .getBoundingClientRect();
  const shelf = r('workshop-shelf'), board = r('workshop-detail');
  const pedestal = r('workshop-pedestal'), card = r('workshop-center-card');
  const arm = r('workshop-armillary');
  const inside = b => b.left >= stage.left - 2 && b.right <= stage.right + 2 &&
    b.top >= stage.top - 2 && b.bottom <= stage.bottom + 2;
  return {
    shelfRatio: shelf.width / stage.width,
    allInside: [shelf, board, pedestal, card, arm].every(inside),
    shelfBoardOverlap: shelf.right > board.left,
    cardOverBoard: card.right > board.left,
    armOverBoard: arm.right > board.left + 4,
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
  };
});
check('書棚約25%・全要素がステージ内・掲示板と重ならない',
  geo.shelfRatio > 0.22 && geo.shelfRatio < 0.27 && geo.allInside &&
  !geo.shelfBoardOverlap && !geo.cardOverBoard && !geo.armOverBoard &&
  !geo.overflow, JSON.stringify(geo));
check('天球儀の回転部分にアニメーションが付く', await page.evaluate(() =>
  getComputedStyle(document.querySelector('[data-testid="workshop-armillary-ring"]'))
    .animationName === 'workshop-armillary-spin'));
check('一覧が縦スクロール可能', await page.evaluate(() => {
  const list = document.querySelector('[data-testid="workshop-list"]');
  list.scrollTop = 300;
  return list.scrollHeight > list.clientHeight && list.scrollTop > 0;
}));
await page.evaluate(() => {
  document.querySelector('[data-testid="workshop-list"]').scrollTop = 0;
});
await shot('85-workshop-normal.png');

// B) フィルター・検索・並び替え
await tid('workshop-filter-rarity').selectOption('SR'); await sleep(200);
check('レア度フィルターでSR4種', await tid('workshop-card').count() === 4);
await tid('workshop-filter-rarity').selectOption('all'); await sleep(150);
await tid('workshop-filter-faction').selectOption('toy'); await sleep(200);
check('所属国フィルターでおもちゃ11種', await tid('workshop-card').count() === 11);
await tid('workshop-filter-faction').selectOption('all'); await sleep(150);
await tid('workshop-search').fill('紙片'); await sleep(200);
check('名前検索で1種', await tid('workshop-card').count() === 1);
await tid('workshop-search').fill(''); await sleep(200);
check('検索クリアで26種に戻る', await tid('workshop-card').count() === 26);

// C) プレビュー（無変更）・指定Lv・蓄積Lv
const beforePreview = await profile();
await selectCard('neu_u01');
check('掲示板に強化前後と費用', (await tid('workshop-detail').innerText())
  .includes('必要絵本の欠片 10'));
await selectCard('toy_u07');
await shot('86-workshop-selected.png');
await tid('workshop-mode-target').click(); await sleep(150);
for (let i = 0; i < 3; i++) { await tid('workshop-target-plus').click(); await sleep(120); }
const targetText = await tid('workshop-detail').innerText();
check('指定Lv5の費用が各Lv合計600（Phase 04.1 UR累計）',
  targetText.includes('目標 Lv.5') && targetText.includes('必要絵本の欠片 600'),
  targetText.slice(0, 300));
check('プレビューで素材・Lvが変化しない',
  JSON.stringify(await profile()) === JSON.stringify(beforePreview));
await tid('workshop-mode-one').click(); await sleep(150);
await selectCard('neu_s01');
const accumText = await tid('workshop-detail').innerText();
check('蓄積Lvと次の成長Lvを明示',
  accumText.includes('蓄積Lv（性能変化なし）') &&
  accumText.includes('次に性能が成長するLv：Lv5'), accumText.slice(0, 300));

// D) 1Lv強化（演出・連打防止）
await selectCard('neu_u01');
await tid('workshop-upgrade').click();
await sleep(250);
// 演出中の連打試行（無効化＋busyガードで二重消費にならないこと）
await page.evaluate(() => {
  const b = document.querySelector('[data-testid="workshop-upgrade"]');
  b.click(); b.click();
});
check('強化演出中に欠片が飛ぶ', await page.locator('.workshop-flying-fragment')
  .count() >= 3 && await tid('workshop-upgrade').isDisabled());
await shot('87-workshop-upgrading.png');
await sleep(1800);
const p1 = await profile();
check('連打でも1回だけ消費しLv2',
  p1.materials === 4990 && p1.cardLevels.neu_u01 === 2, JSON.stringify(p1.cardLevels));
check('結果表示と素材所持数が更新',
  (await tid('workshop-result').innerText()).includes('Lv1 → Lv2') &&
  (await tid('workshop-materials').innerText()).includes('4990'));
await shot('88-workshop-after.png');
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(400);
await tid('facility-workshop').click();
await page.waitForSelector('[data-testid="workshop-stage"]');
await sleep(500);
const p1r = await profile();
check('再読み込み後も強化結果が保持され二重消費なし',
  p1r.materials === 4990 && p1r.cardLevels.neu_u01 === 2);

// E) 最大強化と最大Lv拒否
await tid('workshop-stage').scrollIntoViewIfNeeded();
await selectCard('neu_u02');
await tid('workshop-mode-max').click(); await sleep(200);
const maxText = await tid('workshop-detail').innerText();
check('最大方式でLv10・費用300をプレビュー（Phase 04.1 N累計）',
  maxText.includes('Lv. 1 → 10') && maxText.includes('必要絵本の欠片 300'),
  maxText.slice(0, 300));
await tid('workshop-upgrade').click();
await sleep(1800);
const p2 = await profile();
check('一括最大強化でLv10・素材4690',
  p2.cardLevels.neu_u02 === 10 && p2.materials === 4690,
  `${p2.cardLevels.neu_u02} ${p2.materials}`);
check('最大Lvでは実行不可',
  await tid('workshop-upgrade').isDisabled() &&
  (await tid('workshop-detail').innerText()).includes('最大レベルです'));

// F) 未解放・素材不足の拒否
await loadProfile(dev => { dev.materials = 5; });
await selectCard('toy_u07');
check('未解放カードは強化不可',
  await tid('workshop-upgrade').isDisabled() &&
  (await tid('workshop-detail').innerText()).includes('未解放のカードは強化できません'));
await selectCard('neu_u01');
check('素材不足では強化不可',
  await tid('workshop-upgrade').isDisabled() &&
  (await tid('workshop-detail').innerText()).includes('不足'));

// G) 演出省略・解像度・駅へ戻る
await loadProfile(dev => {
  dev.materials = 500;
  dev.unlockedCards = CARDS.filter(c => !c.token).map(c => c.cardId);
  dev.unlockedLeaders = ['traveler', 'doll-girl'];
  dev.unlockedLaws = ['endless-play'];
  dev.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  dev.countryProgress.toy.normal.clears = 1;
  dev.countryProgress.toy.normal.firstClear = true;
}, '?fx=skip');
check('演出省略では静止表示', await page.evaluate(() =>
  document.querySelector('[data-testid="workshop-stage"]').dataset.fxMode === 'still' &&
  getComputedStyle(document.querySelector('[data-testid="workshop-armillary-ring"]'))
    .animationName === 'none'));
await selectCard('neu_u01');
await tid('workshop-upgrade').click(); await sleep(300);
const p3 = await profile();
check('演出省略では即時強化', p3.materials === 490 && p3.cardLevels.neu_u01 === 2);
await page.setViewportSize({ width: 1280, height: 720 });
await sleep(300);
await shot('89-workshop-1280x720.png');
check('1280x720で横はみ出しなし', await page.evaluate(() =>
  document.documentElement.scrollWidth <= innerWidth + 1));
await page.setViewportSize({ width: 1600, height: 900 });
await tid('back-station').click(); await sleep(400);
check('境界駅へ戻れて工房演出が残らない',
  await tid('workshop-stage').count() === 0 &&
  await tid('station-hub').count() === 1);
check('コンソールエラーなし', errors.length === 0, errors.join(' | ').slice(0, 500));
console.log(`\n${checks - failures}/${checks} passed`);
await browser.close();
process.exit(failures ? 1 : 0);
