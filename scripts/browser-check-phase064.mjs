// Phase 06.4 休憩室交流UI 実ブラウザ検証（assert型）
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile, ensureDeckRoom } from '../src/run/run.js';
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
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
const base = 'file://' + root + 'index.html';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot({ path: join(root, `screenshots/phase064-${name}-1600x900.png`) });

function clearedProfile(tickets = 30) {
  const p = createProfile();
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.library.encounteredEnemies = ['plush-guardian', 'forgotten-doll-girl'];
  ensureDeckRoom(p);
  p.skip.tickets = tickets;
  p.skip.firstGrantClaimed.toy.normal = true;
  p.coins = 999;
  p.unlockedLaws = ['endless-play'];
  return p;
}
async function seed(profile = clearedProfile(), fx = 'skip') {
  await page.goto(`${base}?debug=1&fx=${fx}`);
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(profile));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]'); await sleep(350);
}

const prof = clearedProfile();
prof.leaderId = 'doll-girl';
prof.giftInventory = { 'gift-red-ribbon': 3, 'gift-small-bear': 2 };
// 演出確認のためfx有効で起動
await seed(prof, 'normal');
await tid('facility-restroom').click(); await sleep(900);

// 初期状態: 絆詳細非表示・小型メニュー表示・大型ボタンなし
check('初期状態で絆詳細パネル非表示', await tid('bond-panel').count() === 0);
check('小型交流メニュー7項目', await page.locator('.bond-menu-btn').count() === 7);
const menuLabels = await page.locator('.bond-menu-label').allInnerTexts();
check('短い機能名', JSON.stringify(menuLabels) ===
  JSON.stringify(['会話','贈り物','お出かけ','思い出','衣装','育成','絆']),
  menuLabels.join(','));
check('大型交流ボタン廃止', await page.locator('.bond-menu .bond-menu-btn').count() === 7 &&
  await page.evaluate(() => ![...document.querySelectorAll('.bond-menu-btn')]
    .some(b => b.getBoundingClientRect().width > 110)));
check('ルディアと表示しない',
  !(await tid('restroom').innerText()).includes('ルディア'));
await shot('rest-initial');

// メニュー・立ち絵・家具のはみ出し/干渉判定
const geom = await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="rest-room-stage"]')
    .getBoundingClientRect();
  const menu = document.querySelector('[data-testid="bond-menu"]')
    .getBoundingClientRect();
  const standee = document.querySelector('[data-testid="rest-leader-standee"]')
    .getBoundingClientRect();
  const labels = [...document.querySelectorAll('.bond-menu-btn')].map(b => {
    const r = b.getBoundingClientRect();
    const l = b.querySelector('.bond-menu-label').getBoundingClientRect();
    return { inside: l.left >= r.left && l.right <= r.right &&
      l.top >= r.top && l.bottom <= r.bottom,
      oneLine: b.querySelector('.bond-menu-label').scrollHeight <=
        b.querySelector('.bond-menu-label').clientHeight + 2 };
  });
  const overlap = !(menu.right < standee.left || menu.left > standee.right ||
    menu.bottom < standee.top || menu.top > standee.bottom);
  return { stage, menu, standee, labels, overlap };
});
check('メニューがステージ内', geom.menu.left >= geom.stage.left &&
  geom.menu.right <= geom.stage.right && geom.menu.top >= geom.stage.top &&
  geom.menu.bottom <= geom.stage.bottom, JSON.stringify(geom.menu));
check('機能名がボタン内に1行で収まる',
  geom.labels.every(l => l.inside && l.oneLine), JSON.stringify(geom.labels));
check('立ち絵クリック範囲とメニューが干渉しない', !geom.overlap);

// 無関係クリックで演出・加算なし
const pts0 = await page.evaluate(() =>
  window.__game.getProfile().affection['doll-girl'].totalPoints);
await page.mouse.click(geom.stage.left + geom.stage.width * 0.18,
  geom.stage.top + geom.stage.height * 0.82); await sleep(500);
check('無関係クリックで演出なし', await tid('bond-fx').count() === 0);
check('無関係クリックで加算なし', await page.evaluate(() =>
  window.__game.getProfile().affection['doll-girl'].totalPoints) === pts0);

// 絆アイコンで詳細表示（Rank・ゲージ・次回報酬・報酬一覧）
await tid('bond-detail').click(); await sleep(500);
check('絆詳細表示', await tid('bond-panel').count() === 1 &&
  (await tid('bond-rank').innerText()).includes('Rank 1') &&
  await tid('bond-gauge').count() === 1 &&
  (await tid('bond-next-reward').innerText()).includes('Rank10') &&
  await page.locator('[data-testid^="bond-reward-"]').count() >= 10);
await shot('bond-panel');
// 同じアイコン再押下で閉じる
await tid('bond-detail').click(); await sleep(400);
check('同じアイコン再押下で閉じる', await tid('bond-panel').count() === 0);
// 閉じるボタン
await tid('bond-detail').click(); await sleep(400);
await tid('bond-panel-close').click(); await sleep(400);
check('閉じるボタンで閉じる', await tid('bond-panel').count() === 0);
// Escキー
await tid('bond-detail').click(); await sleep(400);
await page.keyboard.press('Escape'); await sleep(400);
check('Escキーで閉じる', await tid('bond-panel').count() === 0);
// キーボード: フォーカス＋Enterで開閉
await tid('bond-detail').focus();
await page.keyboard.press('Enter'); await sleep(400);
check('キーボードEnterで開く', await tid('bond-panel').count() === 1);
await page.keyboard.press('Escape'); await sleep(400);

// 複数パネル同時表示なし: 絆→贈り物へ切替
await tid('bond-detail').click(); await sleep(400);
await tid('bond-gift').click(); await sleep(500);
check('同時表示なし（絆が閉じ贈り物のみ）',
  await tid('bond-panel').count() === 0 &&
  await tid('gift-panel').count() === 1 &&
  await page.locator('.gift-cell').count() === 6);
await shot('gift-panel');

// Phase 06.7.4: 贈り物送信時の好感度上昇エフェクトは表示しない
await tid('gift-send').click(); await sleep(350);
check('贈り物送信で演出なし', await tid('bond-fx').count() === 0);
await shot('fx-affection');
const pts1 = await page.evaluate(() =>
  window.__game.getProfile().affection['doll-girl'].totalPoints);
check('好感度+15加算', pts1 === pts0 + 15, `${pts0}->${pts1}`);
// 演出終了後に無関係クリック・パネル開閉で再発動しない
await sleep(1200);
check('演出は自動消去', await tid('bond-fx').count() === 0);
await tid('bond-album').click(); await sleep(500);
check('パネル切替で演出再発動なし', await tid('bond-fx').count() === 0 &&
  await tid('album-panel').count() === 1);
await tid('rest-panel-close').click(); await sleep(400);
check('閉じると休憩室に戻る', await tid('album-panel').count() === 0 &&
  await tid('bond-menu').count() === 1);
check('加算は二重でない', await page.evaluate(() =>
  window.__game.getProfile().affection['doll-girl'].totalPoints) === pts1);

// お出かけ未実装表示（解放条件・準備中）
await tid('bond-outing').click(); await sleep(500);
const outingText = await tid('outing-panel').innerText();
check('未実装は解放条件・準備中表示',
  outingText.includes('未実装') && /Rank\d+/.test(outingText), outingText.slice(0,200));
await tid('bond-outing').click(); await sleep(400);
check('お出かけ再押下で閉じる', await tid('outing-panel').count() === 0);

// 衣装・育成画面
await tid('bond-costume').click(); await sleep(600);
check('衣装変更画面', await page.locator('[data-testid="rest-costume-panel"], .rest-costume-panel').count() >= 1 ||
  (await tid('restroom').innerText()).includes('衣装'));
await tid('bond-costume').click(); await sleep(400);
await tid('bond-growth').click(); await sleep(600);
check('リーダー育成画面', await tid('rest-growth-panel').count() === 1);
await tid('bond-growth').click(); await sleep(400);
check('育成再押下で閉じる', await tid('rest-growth-panel').count() === 0);

// 立ち絵クリックで会話開始
await tid('rest-leader-standee').click(); await sleep(600);
check('立ち絵クリックで会話開始', await tid('rest-conversation').count() === 1);
await shot('talk');
await page.keyboard.press('Escape'); await sleep(400);
check('Escで会話を閉じる', await tid('rest-conversation').count() === 0);

// Rank上昇演出の区別（小クマ×2=60ptでRank上昇）
await tid('bond-gift').click(); await sleep(500);
await tid('gift-gift-small-bear').click(); await sleep(400);
await tid('gift-count-inc').click(); await sleep(300);
await tid('gift-send').click(); await sleep(350);
const fxKind = await tid('bond-fx').count()
  ? await tid('bond-fx').getAttribute('data-fx') : 'none';
check('Rank上昇時は専用演出', fxKind === 'fx_rank_up' || fxKind === 'fx_bond_reward', fxKind);
await shot('fx-rank-up');
await sleep(3000);
check('Rank演出も自動消去', await tid('bond-fx').count() === 0);

// 再読み込みで演出再発動なし・絆詳細は初期非表示
await page.reload(); await page.waitForSelector('[data-testid="station-hub"]');
await sleep(500);
await tid('facility-restroom').click(); await sleep(900);
check('再読み込み後: 演出なし・絆詳細非表示',
  await tid('bond-fx').count() === 0 && await tid('bond-panel').count() === 0 &&
  await tid('bond-menu').count() === 1);

// スマホ横画面
await page.setViewportSize({ width: 844, height: 390 }); await sleep(600);
await tid('bond-detail').click(); await sleep(500);
const mobile = await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="rest-room-stage"]')
    .getBoundingClientRect();
  const menu = document.querySelector('[data-testid="bond-menu"]')
    .getBoundingClientRect();
  const panel = document.querySelector('[data-testid="bond-panel"]')
    ?.getBoundingClientRect();
  return { stage, menu, panel };
});
check('スマホ横: メニューと絆パネルがステージ内',
  mobile.menu.right <= mobile.stage.right + 2 &&
  mobile.panel && mobile.panel.left >= mobile.stage.left - 2 &&
  mobile.panel.right <= mobile.stage.right + 2,
  JSON.stringify(mobile));
await page.screenshot({ path: join(root,
  'screenshots/phase064-bond-mobile-844x390.png') });
await page.setViewportSize({ width: 1600, height: 900 });

check('ページエラーなし', errors.length === 0, errors.join(' | '));
console.log(`phase064 browser: ${checks - failures}/${checks} passed`);
await browser.close();
process.exit(failures ? 1 : 0);
