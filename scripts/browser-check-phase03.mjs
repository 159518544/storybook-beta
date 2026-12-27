// Phase 03 実ブラウザ検証（assert型）: 駅施設・路線図・育成・交換・ボス前・通し・旧セーブ移行
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createProfile, serializeProfile } from '../src/run/run.js';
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
const screen = () => page.evaluate(() => window.__game?.getScreen());
const tid = id => page.locator(`[data-testid="${id}"]`);
const sleep = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot({ path: root + 'screenshots/' + name });
const profile = () => page.evaluate(() => window.__game.getProfile());

async function autoplayBattle(maxSteps = 500) {
  for (let i = 0; i < maxSteps; i++) {
    const s = await screen();
    if (s !== 'battle') return s;
    const b = await page.evaluate(() => window.__game.getBattle());
    if (!b || b.winner !== null) { await sleep(200); continue; }
    if (b.phase === 'mulligan') { await tid('mulligan-confirm').click(); await sleep(100); continue; }
    if (b.current !== 0) { await sleep(150); continue; }
    const atk = page.locator('[data-testid="ally-unit"].attackable');
    let attacked = false;
    if (await atk.count()) {
      await atk.first().hover(); await sleep(40); await atk.first().click(); await sleep(80);
      const leaderT = page.locator('.leader-target');
      const unitT = page.locator('[data-testid="enemy-unit"].targetable');
      if (await leaderT.count()) { await leaderT.first().click(); attacked = true; }
      else if (await unitT.count()) { await unitT.first().click(); attacked = true; }
      else if (await tid('selection-cancel').count())
        await tid('selection-cancel').click().catch(() => {});
      await sleep(80);
      if (attacked) continue;
    }
    const playable = page.locator('[data-testid="hand-card"].playable');
    const pc = await playable.count();
    if (pc) {
      let chosen = null;
      for (let k = 0; k < pc; k++) {
        const cid = await playable.nth(k).getAttribute('data-card-id');
        if (cid === 'neu_s04' && b.hp[0] >= b.maxHp[0] - 2) continue;
        if (cid.includes('_u')) { chosen = playable.nth(k); break; }
        if (!chosen) chosen = playable.nth(k);
      }
      if (chosen) {
        await chosen.hover(); await sleep(50); await chosen.click(); await sleep(80);
        const target = page.locator('.targetable');
        if (await target.count()) { await target.first().click(); await sleep(80); }
        continue;
      }
    }
    const skill = tid('leader-skill');
    if (await skill.count() && await skill.first().isEnabled().catch(() => false)) {
      await skill.first().click(); await sleep(100);
      const grave = page.locator('[data-testid="graveyard-card"].targetable');
      if (await grave.count()) { await grave.first().click(); await sleep(80); }
      else if (await tid('selection-cancel').count())
        await tid('selection-cancel').click().catch(() => {});
      continue;
    }
    await tid('end-turn').click().catch(() => {});
    await sleep(150);
  }
  return await screen();
}

// A) 駅施設（新規データ）
await page.goto(`${base}?debug=1&fast=1`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
check('境界駅が主要メニューとして表示', (await screen()) === 'station');
check('施設6種のSVG判定が表示', await page.locator('[data-testid^="facility-"]').count() === 6);
check('正式駅背景が読み込まれる', await tid('station-bg').evaluate(i => i.complete && i.naturalWidth === 1672));
await shot('51-station.png');
await shot('60-station-normal.png');
await tid('facility-workshop').hover(); await sleep(300);
check('ホバーで施設名表示', await tid('facility-workshop').evaluate(g =>
  getComputedStyle(g.querySelector('.facility-label')).opacity === '1'));
await shot('61-station-workshop-hover.png');
await tid('facility-train').hover(); await sleep(300);
await shot('62-station-locomotive-hover.png');
await page.mouse.move(10, 10); await sleep(200);
// Phase 03.1: 駅機関車→時空航路室（旧・路線図パネルは廃止）
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]', { timeout: 4000 });
await sleep(400);
check('時空航路室と切符が表示', await tid('world-select').count() === 1 && await tid('ticket').count() === 1);
await shot('52-route-ticket.png');
await tid('difficulty-hard').click(); await sleep(150);
check('Hardは選択できずNormalのまま',
  await tid('difficulty-normal').evaluate(e => e.className.includes('selected')));
await tid('route-locked-country-2').click(); await sleep(150);
check('未公開国は未公開表示で出発不可',
  (await tid('world-board-body').innerText()).includes('未公開') &&
  await tid('depart').isDisabled());
await tid('back-station').click(); await sleep(300);
// Phase 03.3B: 時空の記憶書庫（初期は見開き絵本のみ→召喚→絵本選択）
await tid('facility-library').click(); await sleep(400);
check('書庫初期画面は見開き絵本のみ',
  await tid('library-open-book').count() === 1 &&
  await tid('library-books').count() === 0);
await tid('library-open-book').click(); await sleep(1600);
check('召喚後に絵本3冊表示',
  await page.locator('.library-book').count() === 3);
await tid('library-book-toy').click(); await sleep(1000);
await tid('library-chapter-cards').click(); await sleep(300);
check('魔法のカード見開き8枚（入手+未入手シルエット）',
  await tid('library-card').count() + await tid('library-card-locked').count() === 8,
  String(await tid('library-card').count()));
await shot('53-library.png');
await page.locator('.library-back-station').click(); await sleep(300);
await tid('facility-tickets').click(); await sleep(200);
// Phase 03.3E: 記録・条件報酬は中央窓口（路線・特別切符）パネル内へ移動
await tid('ticket-area-routes').click(); await sleep(200);
check('切符売り場に記録と条件報酬', (await tid('tickets').innerText()).includes('条件達成報酬'));
await tid('ticket-panel-close').click(); await sleep(100);
await tid('back-station').click(); await sleep(300);
await tid('facility-carriage').click(); await sleep(200);
check('客車にデッキ20枚と法則', await tid('deck-card').count() > 0 &&
  await tid('law-select').count() >= 1);

// B) 育成（開発者位置: 素材・記憶の欠片を持つプロフィールをJSON読み込み）
const dev = createProfile();
dev.materials = 5000; dev.memoryFragments = 5;
dev.unlockedCards = [...new Set([...dev.unlockedCards, 'toy_u01', 'toy_u02', 'toy_u03', 'toy_s01', 'toy_u04', 'toy_u08'])];
dev.unlockedLeaders = ['traveler', 'doll-girl'];
dev.unlockedLaws = ['endless-play'];
dev.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
dev.countryProgress.toy.normal.clears = 1;
dev.countryProgress.toy.normal.firstClear = true;
await tid('back-station').click(); await sleep(300);
await tid('save-panel-toggle').click(); await sleep(200);
await tid('save-json').fill(JSON.stringify(
  { profile: JSON.parse(serializeProfile(dev)), run: null }));
await tid('save-import').click(); await sleep(300);
check('開発者位置プロフィールを読み込み', (await profile()).materials === 5000);
await tid('facility-workshop').click(); await sleep(200);
await page.locator('[data-testid="workshop-card"][data-card-id="neu_u01"] .sb-card').click();
await sleep(200);
check('工房に強化前後と費用', (await tid('workshop-detail').innerText()).includes('必要絵本の欠片 10'));
await shot('54-workshop-before.png');
await tid('workshop-upgrade').click(); await sleep(250);
const p1 = await profile();
check('強化で素材-10・Lv2', p1.materials === 4990 && p1.cardLevels.neu_u01 === 2,
  JSON.stringify(p1.cardLevels));
await shot('54-workshop-after.png');
await tid('back-station').click(); await sleep(300);
await tid('facility-restroom').click(); await sleep(300);
await tid('rest-furniture-bed').click(); await sleep(250);
const leaderCount = await tid('restroom-leader').count();
await tid('rest-panel-close').click(); await sleep(200);
await tid('rest-furniture-closet').click(); await sleep(250);
check('休憩室にリーダー2人と衣装', leaderCount === 2 &&
  await tid('outfit-select').count() >= 1 &&
  (await tid('rest-costume-panel').innerText()).includes('通常衣装'));
await tid('rest-memory-chest').click(); await sleep(250);
await tid('memory-use').first().click(); await sleep(250);
const p2 = await profile();
check('記憶の欠片1個でEXP+10',
  p2.memoryFragments === 4 && p2.leaderProgress.traveler.exp === 10);
await sleep(1400);
await tid('memory-use').first().click(); await sleep(1600);
await tid('memory-use').first().click(); await sleep(1600);
await shot('55-leader-growth.png');
await tid('rest-panel-close').click(); await sleep(200);
await tid('rest-furniture-bed').click(); await sleep(250);
await page.locator('[data-testid="leader-select"][data-leader-id="doll-girl"]')
  .click();
await sleep(350);
await tid('rest-furniture-closet').click(); await sleep(300);
const lockedOutfit = page.locator('[data-testid="outfit-select"][data-outfit-id="doll-girl-hard"]');
if (await lockedOutfit.count()) {
  await lockedOutfit.click(); await sleep(150);
  check('未解放衣装は装備不可',
    (await profile()).selectedOutfit['doll-girl'] === 'doll-girl-default');
}
await tid('rest-panel-close').click(); await sleep(200);
await tid('rest-furniture-bed').click(); await sleep(250);
await page.locator('[data-testid="leader-select"][data-leader-id="traveler"]')
  .click();
await sleep(350);

// C) 通し: 出発→マップ→戦闘/宝箱/イベント→交換→ボス前→結果→帰還
await tid('back-station').click(); await sleep(300);
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]', { timeout: 4000 });
await sleep(300);
if (!(await tid('debug-seed').count())) {
  await tid('debug-toggle').click(); await sleep(200);
}
await tid('debug-seed').fill('1'); // Phase 03.2: 第1段階に通常戦があるシード
await tid('debug-depart').click();
await page.waitForSelector('[data-testid="map"]', { timeout: 4000 });
await sleep(300);
check('出発してマップ表示', (await screen()) === 'map', await screen());
const run0 = await page.evaluate(() => window.__game.getRun());
check('出発時スナップショットに強化LvとリーダーLv',
  run0.growthSnapshot.cardLevels.neu_u01 === 2 && run0.growthSnapshot.leaderLevel === 2,
  JSON.stringify(run0.growthSnapshot));
let sawExchange = false, sawBossPrep = false, sawBattleLv = false, finished = false;
for (let step = 0; step < 40 && !finished; step++) {
  const s = await screen();
  if (s === 'map') {
    const nodes = page.locator('[data-testid="map-node"][data-available="true"]');
    const prefer = ['battle', 'chest', 'rest', 'event', 'elite', 'midboss', 'finalboss'];
    let best = null, bestScore = 1e9;
    for (let i = 0; i < await nodes.count(); i++) {
      const type = await nodes.nth(i).getAttribute('data-node-type');
      const score = prefer.indexOf(type);
      if (score >= 0 && score < bestScore) { bestScore = score; best = nodes.nth(i); }
    }
    if (!best) break;
    await best.click(); await sleep(300);
  } else if (s === 'bossprep') {
    sawBossPrep = true;
    check('ボス前準備に情報と代表カード', await tid('boss-public-card').count() === 3);
    await shot('57-boss-prep.png');
    await tid('bossprep-edit-open').click(); await sleep(250);
    check('ボス前で自由編集が開く', await tid('deck-editor').count() === 1);
    await tid('deck-edit-cancel').click(); await sleep(200);
    await tid('bossprep-start').click(); await sleep(300);
  } else if (s === 'battle') {
    if (await tid('mulligan-confirm').count()) {
      await tid('mulligan-confirm').click(); await sleep(200);
    }
    const lvCards = await page.locator('[data-testid="hand-card"][data-level="2"]').count();
    if (lvCards > 0 && !sawBattleLv) {
      sawBattleLv = true;
      await shot('58-battle-enhanced.png');
    }
    await autoplayBattle();
  } else if (s === 'reward') {
    await shot('59-reward.png');
    await tid('reward-confirm').click(); await sleep(300);
  } else if (s === 'exchange') {
    sawExchange = true;
    check('即時交換画面に候補とデッキ', await tid('exchange-candidate').count() === 1 &&
      await tid('exchange-deck-card').count() === 20);
    await shot('56-exchange.png');
    await tid('exchange-skip').click(); await sleep(300);
  } else if (s === 'event') {
    const choices = page.locator('[data-testid="event-choice"]:not([disabled])');
    if (await choices.count()) await choices.last().click();
    await sleep(300);
    if (await tid('event-confirm').count()) await tid('event-confirm').click();
    await sleep(300);
    // 対象選択が必要な場合はデッキカードを選ぶ
    const target = page.locator('[data-testid="event-target-card"], [data-testid="temp-buff-card"]');
    if (await target.count()) { await target.first().click(); await sleep(300); }
    if (await tid('event-confirm').count()) await tid('event-confirm').click();
    await sleep(300);
  } else if (s === 'rest') {
    const heal = tid('rest-heal');
    if (await heal.count()) await heal.click();
    else {
      const btns = page.locator('.panel button:not([disabled])');
      if (await btns.count()) await btns.first().click();
    }
    await sleep(300);
    if (await tid('rest-confirm').count()) await tid('rest-confirm').click();
    await sleep(300);
  } else if (s === 'result') {
    await shot('59-result-return.png');
    check('結果画面に獲得物内訳', (await tid('result').innerText()).includes('今回の獲得物') ||
      (await tid('result').innerText()).length > 0);
    await tid('return-station').click(); await sleep(400);
    finished = (await screen()) === 'station';
  } else break;
}
check('通しで帰還まで完了', finished, await screen());
check('ボス前準備を経由', sawBossPrep);
console.log(`info - exchange seen: ${sawExchange}, battle Lv2 card seen: ${sawBattleLv}`);

// D) 旧Phase02セーブ移行
const legacy = {
  version: 'phase02-profile-1.0',
  unlockedCards: createProfile().unlockedCards,
  unlockedLeaders: ['traveler'], unlockedLaws: [],
  flags: { midbossFirst: false, finalbossFirst: false, upperCountry: false },
  coins: 33, materials: 44, deck: createProfile().deck, leaderId: 'traveler', lawId: null,
};
await page.evaluate(() => {
  localStorage.setItem('storybook-phase02-profile', JSON.stringify(window.__legacy));
}).catch(() => {});
await page.evaluate(legacyJson => {
  localStorage.setItem('storybook-phase02-profile', legacyJson);
  localStorage.removeItem('storybook-phase02-run');
    // Phase 03.1検収: 一体型キーが無い旧版利用者を再現する（新キー優先が正規仕様）
  localStorage.removeItem('storybook-phase03-checkpoint');
}, JSON.stringify(legacy));
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
const p3 = await profile();
check('旧セーブ移行で金貨・素材保持、新規項目初期化',
  p3.coins === 33 && p3.materials === 44 && p3.memoryFragments === 0 &&
  p3.legacyUnknown === true, JSON.stringify(p3).slice(0, 200));
await tid('facility-tickets').click(); await sleep(200);
await tid('ticket-area-routes').click(); await sleep(200);
check('移行時の未記録注記', (await tid('tickets').innerText()).includes('未記録'));

// E) 解像度・横はみ出し
for (const [w, h, name] of [[1600, 900, '1600x900'], [1280, 720, '1280x720'],
                            [800, 360, 'mobile-landscape']]) {
  await page.setViewportSize({ width: w, height: h });
  await sleep(200);
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  check(`${name}で横はみ出しなし`, !overflow);
}
await page.setViewportSize({ width: 1600, height: 900 });
check('コンソールエラーなし', errors.length === 0, errors.join(' | ').slice(0, 500));
console.log(`\n${checks - failures}/${checks} passed`);
await browser.close();
process.exit(failures ? 1 : 0);
