// 時空の記憶書庫（Phase 03.3B コレクション施設）実ブラウザ検証（assert型）
// 初期画面（見開き絵本のみ）・召喚演出・絵本選択・5章・未入手非表示・
// 人物公開条件・星座Normal/Hard・報酬受領と二重取得防止・完全収集版切替・
// 戻る操作・演出省略・2解像度
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  createProfile, serializeProfile, grantCards, recordLibraryEncounter,
  recordLibraryEvent, recordConstellationStar,
} from '../src/run/run.js';
import { collectionTargetCards } from '../src/data/library.js';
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
  await tid('library-stage').scrollIntoViewIfNeeded();
  await sleep(250);
  await tid('library-stage').screenshot({ path: root + 'screenshots/' + name });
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
  await tid('facility-library').click();
  await page.waitForSelector('[data-testid="library-stage"]');
  await sleep(500);
  await tid('library-stage').scrollIntoViewIfNeeded();
}
const summon = async (wait = 1500) => {
  await tid('library-open-book').click();
  await sleep(wait);
};
const openBook = async id => {
  await tid(`library-book-${id}`).click();
  await sleep(1000);
};

// A) 初期画面・召喚・選択（初期プロフィール: 無属性12/15）
await loadProfile(() => {});
check('書庫背景1672x941と施設名が表示', await page.evaluate(() => {
  const bg = document.querySelector('[data-testid="library-bg"]');
  return bg.complete && bg.naturalWidth === 1672 &&
    document.querySelector('[data-testid="library-title"]')
      .textContent.includes('時空の記憶書庫');
}));
check('初期画面は見開き絵本のみで各国絵本なし',
  await tid('library-open-book').count() === 1 &&
  await page.locator('.library-book').count() === 0 &&
  await tid('library-summary').count() === 0);
check('境界駅へ戻るボタンが左下にある', await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="library-stage"]')
    .getBoundingClientRect();
  const b = document.querySelector('[data-testid="back-station"].library-back-station')
    .getBoundingClientRect();
  return b.left - stage.left < stage.width * 0.12 &&
    stage.bottom - b.bottom < stage.height * 0.12;
}));
await tid('library-open-book').hover(); await sleep(300);
await shot('90-library-initial.png');
await tid('library-open-book').click(); await sleep(350);
check('召喚演出（光と星屑）が再生される',
  await tid('library-summon-fx').count() === 1);
await shot('91-library-summoning.png');
await sleep(1200);
check('召喚後に絵本3冊と全体収集・報酬確認が表示',
  await page.locator('.library-book').count() === 3 &&
  (await tid('library-summary').innerText()).includes('12 / 26'));
await shot('92-library-select.png');
await tid('library-book-locked').click(); await sleep(300);
check('未解放絵本は開かず未公開と通知',
  await tid('library-reader').count() === 0 &&
  (await page.locator('body').innerText()).includes('未公開'));
await tid('library-rewards-toggle').click(); await sleep(300);
check('収集報酬パネルに国別・累計段階が表示',
  (await tid('library-rewards').innerText()).includes('累計収集') &&
  await tid('library-claim-total-total-5').count() === 1);
await tid('library-claim-total-total-5').click(); await sleep(400);
check('報酬受領後は受領済みになり二重取得不可',
  await tid('library-claim-total-total-5').count() === 0 &&
  (await tid('library-rewards').innerText()).includes('受領済み'));
await shot('93-library-rewards.png');
await tid('library-rewards-toggle').click(); await sleep(200);
await tid('library-close').click(); await sleep(300);
check('絵本を閉じると初期状態へ戻る',
  await tid('library-open-book').count() === 1 &&
  await page.locator('.library-book').count() === 0);

// B) 閲覧5章（おもちゃの国: 一部入手・遭遇・イベント・星座記録あり）
await loadProfile(dev => {
  grantCards(dev, ['toy_u01', 'toy_u02', 'toy_s01']);
  recordLibraryEncounter(dev, 'plush-gatekeeper');
  recordLibraryEvent(dev, 'repair-shop');
  const fakeRun = { map: { kind: 'constellation' }, country: 'toy',
    difficulty: 'normal' };
  recordConstellationStar(dev, fakeRun, { positionId: 's1-left' });
  recordConstellationStar(dev, fakeRun, { positionId: 's1-center' });
});
await summon();
await openBook('toy');
check('閲覧画面が開き世界の記憶が表示',
  await tid('library-reader').count() === 1 &&
  (await tid('library-pages').innerText()).includes('おもちゃの国'));
await shot('94-library-world.png');
await tid('library-chapter-cards').click(); await sleep(400);
check('魔法のカード見開き8枚（入手3+シルエット5）',
  await tid('library-card').count() === 3 &&
  await tid('library-card-locked').count() === 5);
check('未入手カードの名称・レア度がDOMに漏れない', await page.evaluate(() => {
  const locked = [...document.querySelectorAll(
    '[data-testid="library-card-locked"]')];
  return locked.every(e => !e.dataset.cardId &&
    e.textContent.includes('未入手') && !e.title);
}));
await shot('95-library-cards.png');
await page.locator('[data-testid="library-card"] .sb-card').first().click();
await sleep(350);
check('入手済みカード詳細に入手方法とLvが表示',
  (await tid('library-card-detail').innerText()).includes('入手方法'));
await tid('library-card-detail-close').click(); await sleep(200);
await tid('library-page-next').click(); await sleep(400);
check('カード2ページ目へめくれる（残り3枚シルエット）',
  await tid('library-card-locked').count() === 3 &&
  (await tid('library-pages').innerText()).includes('未入手'));
await tid('library-chapter-people').click(); await sleep(400);
check('未解放リーダーは？？？表示', await page.evaluate(() =>
  document.querySelector('[data-testid="library-pages"]')
    .textContent.includes('？？？')));
await tid('library-person-2').click(); await sleep(300);
check('遭遇済み敵の情報が公開される',
  (await tid('library-pages').innerText()).includes('ぬいぐるみの門番'));
await shot('96-library-people.png');
await tid('library-chapter-stars').click(); await sleep(400);
check('星の足跡: Normal点灯2・Hard分離表示', await page.evaluate(() => {
  const lit = document.querySelectorAll(
    '[data-testid="library-star"][data-lit="1"]').length;
  const text = document.querySelector('[data-testid="library-pages"]')
    .textContent;
  return lit === 2 && text.includes('Normal完成度：2 / 14') &&
    text.includes('Hard完成度：0 / 14');
}));
await shot('97-library-stars.png');
await tid('library-chapter-story').click(); await sleep(400);
check('忘れられた物語に経験済みイベントが記録',
  await tid('library-story').count() === 1);
await shot('98-library-story.png');
await tid('library-back-select').click(); await sleep(300);
check('閲覧から絵本選択へ戻れる',
  await page.locator('.library-book').count() === 3);
await page.locator('.library-back-station').click(); await sleep(400);
check('境界駅へ戻れる', await tid('library-stage').count() === 0 &&
  await tid('station-stage').count() === 1);

// C) 完全収集版表紙切替（演出→完全版表紙で選択画面表示）
await loadProfile(dev => {
  dev.flags.midbossFirst = true;
  recordLibraryEncounter(dev, 'plush-guardian');
  grantCards(dev, collectionTargetCards('toy').map(c => c.cardId));
});
await summon(600);
await sleep(700);
check('完全収集演出が再生される',
  await tid('library-complete-fx').count() === 1);
await shot('99-library-complete-fx.png');
await tid('library-complete-close').click(); await sleep(400);
check('完全収集版表紙へ切り替わり完全収集表示', await page.evaluate(() => {
  const book = document.querySelector('[data-testid="library-book-toy"]');
  return book.classList.contains('complete') &&
    book.querySelector('img').src.includes('book_toy_complete') &&
    book.textContent.includes('完全収集');
}));
await shot('100-library-complete-cover.png');
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(400);
await tid('facility-library').click(); await sleep(500);
await summon();
check('再読込後も完全版表紙が保持され演出は再生されない',
  await tid('library-complete-fx').count() === 0 &&
  await page.evaluate(() => document
    .querySelector('[data-testid="library-book-toy"] img')
    .src.includes('book_toy_complete')));

// D) 演出省略・1280x720
await page.setViewportSize({ width: 1280, height: 720 });
await loadProfile(dev => {
  grantCards(dev, collectionTargetCards('toy').map(c => c.cardId)
    .filter(id => id !== 'toy_u08'));
}, '?fx=skip');
check('演出省略でも初期画面は見開き絵本のみ',
  await tid('library-open-book').count() === 1);
await tid('library-open-book').click(); await sleep(250);
check('演出省略で即座に絵本選択へ',
  await page.locator('.library-book').count() === 3 &&
  await tid('library-summon-fx').count() === 0);
await tid('library-book-neutral').click(); await sleep(250);
await tid('library-chapter-cards').click(); await sleep(250);
check('1280x720でカード見開きがステージ内に収まる', await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="library-stage"]')
    .getBoundingClientRect();
  const items = [...document.querySelectorAll('.library-card-item')];
  return items.length === 8 && items.every(e => {
    const r = e.getBoundingClientRect();
    return r.left >= stage.left - 2 && r.right <= stage.right + 2 &&
      r.top >= stage.top - 2 && r.bottom <= stage.bottom + 2;
  });
}));
await shot('101-library-1280x720.png');

check('コンソールエラーなし', errors.length === 0, errors.join(' / '));
await browser.close();
console.log(`\nlibrary browser checks: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
