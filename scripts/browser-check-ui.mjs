// Phase 02.2 戦闘UI専用ブラウザ検証（assert型）
// 3解像度・最大盤面/手札・扇状手札・詳細・運命の糸（合法対象のみ）・Escape取消・
// 演出速度切替・連打耐性・スクリーンショット（テスト局面と明示）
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
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };
const sleep = (page, ms) => page.waitForTimeout(ms);

async function applyScenario(page, scenario) {
  // デバッグ機能は閉じたドロワーに分離されている。開いて適用し、閉じて戻す。
  const drawer = page.locator('[data-testid="debug-drawer"]');
  if (await drawer.count() && !(await drawer.evaluate(d => d.open)))
    await page.locator('[data-testid="debug-drawer-toggle"]').click();
  await sleep(page, 120);
  await page.locator(`[data-testid="debug-scenario-${scenario}"]`).click();
  await sleep(page, 250);
  if (await drawer.count() && await drawer.evaluate(d => d.open))
    await page.locator('[data-testid="debug-drawer-toggle"]').click();
  await sleep(page, 120);
}
async function debugBattle(page, enemy, scenario) {
  await page.goto(`file://${root}index.html?debug=1&fast=1`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-testid="debug-enemy"]');
  await page.locator('[data-testid="debug-enemy"]').selectOption(enemy).catch(() => {});
  await page.locator('[data-testid="debug-start-battle"]').click();
  await sleep(page, 300);
  await page.locator('[data-testid="mulligan-confirm"]').click();
  await sleep(page, 200);
  if (scenario) await applyScenario(page, scenario);
}

// --- 3解像度: 最大盤面・最大手札・横はみ出し・主要要素の視認性 ---
const scaleRatios = [];
for (const [w, h] of [[1280, 720], [1600, 900], [1920, 1080]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await debugBattle(page, 'lost-paper-soldier', 'full');
  const info = await page.evaluate(() => {
    const q = s => document.querySelector(s);
    const qa = s => [...document.querySelectorAll(s)];
    const rect = e => e ? e.getBoundingClientRect() : null;
    const ally = rect(q('[data-testid="ally-leader"]'));
    const enemy = rect(q('[data-testid="enemy-leader"]'));
    return {
      stage: !!q('[data-testid="battle-stage"]'),
      allyUnits: qa('[data-testid="ally-unit"]').length,
      enemyUnits: qa('[data-testid="enemy-unit"]').length,
      hand: qa('[data-testid="hand-card"]').length,
      allyLeft: ally && enemy ? ally.left < enemy.left : false,
      endTurn: !!q('[data-testid="end-turn"]'),
      fanAngles: qa('[data-testid="hand-card"]').map(c =>
        parseFloat(getComputedStyle(c).getPropertyValue('--fan-angle')) || 0),
      overflow: document.documentElement.scrollWidth - innerWidth,
      bgLoaded: (() => { const a = q('.book-arena');
        return a && getComputedStyle(a).backgroundImage.includes('toy_kingdom_popup_book_battle'); })(),
      vOverflow: document.documentElement.scrollHeight - innerHeight,
      stageRect: rect(q('[data-testid="battle-stage"]')),
      bookRatio: rect(q('.book-arena')).width / innerWidth,
      headerHidden: getComputedStyle(document.querySelector('#app > header')).display === 'none' &&
        getComputedStyle(document.querySelector('#message')).display === 'none',
      manaFilled: qa('.mana-crystal[data-filled="true"]').length,
      manaTotal: qa('.mana-crystal').length,
      hpGauges: qa('.hp-gauge').length,
      turnPill: !!q('[data-testid="turn-indicator"]'),
      drawerClosed: (() => { const d = q('[data-testid="debug-drawer"]');
        return !!d && !d.open; })(),
      inViewport: [...qa('.unit-standee'), ...qa('[data-testid="hand-card"]'),
        q('[data-testid="end-turn"]')].every(e => { const r = rect(e);
          return r.left >= -1 && r.top >= -1 &&
            r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
      outOfViewport: [...qa('.unit-standee'), ...qa('[data-testid="hand-card"]'),
        q('[data-testid="end-turn"]')].map(e => { const r = rect(e);
          return { id: e.dataset.testid, l: Math.round(r.left), t: Math.round(r.top),
            r: Math.round(r.right), b: Math.round(r.bottom) }; })
        .filter(r => r.l < -1 || r.t < -1 || r.r > innerWidth + 1 || r.b > innerHeight + 1),
    };
  });
  check(`${w}x${h}: ステージ・両陣営5体・手札8枚・左右リーダー・ターン終了`,
    info.stage && info.allyUnits === 5 && info.enemyUnits === 5 && info.hand === 8 &&
    info.allyLeft && info.endTurn, JSON.stringify(info));
  check(`${w}x${h}: 扇の傾きが±18度以内で左右対称方向`,
    info.fanAngles.every(a => Math.abs(a) <= 18) &&
    info.fanAngles[0] < 0 && info.fanAngles[info.fanAngles.length - 1] > 0,
    JSON.stringify(info.fanAngles));
  check(`${w}x${h}: 背景画像適用・横はみ出しなし・エラーなし`,
    info.bgLoaded && info.overflow <= 1 && errors.length === 0,
    `overflow=${info.overflow} errors=${errors.join('|')}`);
  check(`${w}x${h}: 没入型フルスクリーン（縦スクロールなし・絵本88%・タイトル非表示）`,
    info.vOverflow <= 1 && info.bookRatio >= 0.85 && info.bookRatio <= 0.90 &&
    info.headerHidden && info.turnPill &&
    Math.abs(info.stageRect.width - w) <= 1 &&
    Math.abs(info.stageRect.height - h) <= 1,
    JSON.stringify({ v: info.vOverflow, ratio: info.bookRatio,
      stage: info.stageRect && [info.stageRect.width, info.stageRect.height] }));
  check(`${w}x${h}: マナ結晶・小型HPゲージ・デバッグ分離・画面外はみ出しなし`,
    info.manaFilled === 8 && info.manaTotal === 8 && info.hpGauges === 2 &&
    info.drawerClosed && info.inViewport,
    JSON.stringify({ mana: [info.manaFilled, info.manaTotal],
      gauges: info.hpGauges, drawer: info.drawerClosed, in: info.inViewport, out: info.outOfViewport }));
  // 最大配置の幾何検証: 詳細表示中でもプレート・リーダー・詳細が重ならない
  await page.locator('[data-testid="hand-card"]').nth(4).hover();
  await sleep(page, 200);
  const geom = await page.evaluate(() => {
    const qa = s => [...document.querySelectorAll(s)];
    const R = e => { const r = e.getBoundingClientRect();
      return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    const hit = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 &&
      Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2;
    const units = qa('.unit-standee');
    const unitRects = units.map(R);
    const plateRects = units.map(u => R(u.querySelector('.unit-plate')));
    const leaderRects = qa('.leader-standee').map(R);
    const detailRect = R(document.querySelector('[data-testid="card-detail"]'));
    let plateHits = 0, leaderHits = 0, detailHits = 0;
    plateRects.forEach((a, i) => plateRects.forEach((b, j) => {
      if (j > i && hit(a, b)) plateHits++; }));
    unitRects.forEach(a => leaderRects.forEach(b => { if (hit(a, b)) leaderHits++; }));
    unitRects.forEach(a => { if (hit(a, detailRect)) detailHits++; });
    const clickable = units.map(u => {
      const plate = u.querySelector('.unit-plate').getBoundingClientRect();
      const fig = u.querySelector('.unit-figure').getBoundingClientRect();
      const at = (x, y) => document.elementFromPoint(x, y)
        ?.closest('.unit-standee') === u;
      return at(plate.left + plate.width / 2, plate.top + plate.height / 2) &&
        at(fig.left + fig.width / 2, fig.top + fig.height / 2);
    });
    const stage = R(document.querySelector('[data-testid="battle-stage"]'));
    const frontFig = R(units[3].querySelector('.unit-figure'));
    const blockers = units.map(u => {
      const plate = u.querySelector('.unit-plate').getBoundingClientRect();
      const fig = u.querySelector('.unit-figure').getBoundingClientRect();
      const at = (x, y) => { const e = document.elementFromPoint(x, y);
        return e ? (e.dataset.testid || e.className) : null; };
      return [at(plate.left + plate.width / 2, plate.top + plate.height / 2),
        at(fig.left + fig.width / 2, fig.top + fig.height / 2)];
    });
    return { plateHits, leaderHits, detailHits, clickable, blockers,
      namePlates: qa('.unit-plate .unit-name').length,
      plateTexts: units.map(u => u.querySelector('.unit-plate').innerText),
      scaleRatio: frontFig.w / stage.w };
  });
  scaleRatios.push(geom.scaleRatio);
  check(`${w}x${h}: 最大配置でプレート同士・リーダー領域・詳細表示が重ならない`,
    geom.plateHits === 0 && geom.leaderHits === 0 && geom.detailHits === 0,
    JSON.stringify(geom));
  check(`${w}x${h}: 名前は常時表示されず、全ユニットが遮蔽なくクリックできる`,
    geom.namePlates === 0 && geom.clickable.every(Boolean) &&
    geom.plateTexts.every(t => /⚔\d+/.test(t) && /♥\d+/.test(t)),
    JSON.stringify(geom));
  await page.mouse.move(5, 5);
  await page.evaluate(() => scrollTo(0, 0));
  await sleep(page, 150);
  await page.screenshot({ path: `${root}screenshots/13-full-board-${w}x${h}.png` });
  await page.screenshot({ path: `${root}screenshots/23-max-layout-${w}x${h}.png` });
  await page.screenshot({ path: `${root}screenshots/24-fullscreen-max-${w}x${h}.png` });
  await page.close();
}
check('画面サイズに応じて盤面とUIが一体的に拡大縮小する（比率一定）',
  Math.max(...scaleRatios) / Math.min(...scaleRatios) < 1.02 &&
  scaleRatios[0] > 0, JSON.stringify(scaleRatios));

// --- 操作: 詳細表示・糸（合法対象のみ）・Escape・防壁 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await debugBattle(page, 'lost-paper-soldier', 'full');
  // 手札ホバーで詳細全文
  const hand = page.locator('[data-testid="hand-card"]');
  await hand.nth(4).hover(); await sleep(page, 200);
  const detail = await page.locator('[data-testid="card-detail"]').innerText();
  check('カード詳細に効果全文・レア度・所属が表示される',
    detail.includes('小型人形を2体召喚') && detail.includes('N') && detail.includes('おもちゃの国'),
    detail.slice(0, 120));
  await page.screenshot({ path: root + 'screenshots/14-fan-hand-detail.png' });
  // 攻撃可能ユニット選択 → 防壁がいる間、敵リーダーは対象にならない
  const atk = page.locator('[data-testid="ally-unit"].attackable');
  check('最大盤面で攻撃可能ユニットが識別できる', await atk.count() > 0);
  if (await atk.count()) {
    await atk.first().click(); await sleep(page, 200);
    const leaderTarget = await page.locator('.leader-target').count();
    const enemyTargets = page.locator('[data-testid="enemy-unit"].targetable');
    check('防壁存在時は敵リーダーが対象にならず、防壁等のみ対象',
      leaderTarget === 0 && await enemyTargets.count() > 0,
      `leaderTarget=${leaderTarget}`);
    // 合法対象ホバーで糸、非合法（自リーダー）ホバーでは糸なし
    await enemyTargets.first().hover(); await sleep(page, 200);
    const thread = page.locator('[data-testid="fate-thread"]');
    check('合法対象ホバーで運命の糸（攻撃）が表示される',
      await thread.count() === 1 &&
      (await thread.first().getAttribute('data-thread-kind')) === 'attack');
    await page.screenshot({ path: root + 'screenshots/15-fate-thread.png' });
    await page.locator('[data-testid="ally-leader"]').hover(); await sleep(page, 150);
    check('非合法対象（自リーダー）には糸を引かない',
      await page.locator('[data-testid="fate-thread"]').count() === 0);
    await page.keyboard.press('Escape'); await sleep(page, 150);
    check('Escapeで選択取消・糸消去',
      await page.locator('[data-testid="selection-cancel"]').count() === 0 &&
      await page.locator('[data-testid="fate-thread"]').count() === 0);
    // 最大配置: 全ての攻撃可能ユニットを選択でき、名前は詳細で確認できる
    let selectable = 0;
    const atkCount = await page.locator('[data-testid="ally-unit"].attackable').count();
    for (let i = 0; i < atkCount; i++) {
      await page.locator('[data-testid="ally-unit"].attackable').nth(i).click();
      await sleep(page, 120);
      if (await page.locator('[data-testid="selection-cancel"]').count() === 1) selectable++;
      const detailText = await page.locator('[data-testid="card-detail"]').innerText();
      if (i === 0) check('ユニット選択時の詳細に名前が表示される',
        detailText.includes('木盾の番人'), detailText.slice(0, 80));
      await page.keyboard.press('Escape'); await sleep(page, 80);
    }
    check('最大配置で全ての攻撃可能ユニットが遮蔽なく選択できる',
      atkCount === 5 && selectable === atkCount, `atk=${atkCount} sel=${selectable}`);
    // 最大配置: 全ての合法対象へホバーで糸が引ける（対象選択の遮蔽なし）
    await page.locator('[data-testid="ally-unit"].attackable').first().click();
    await sleep(page, 150);
    let threaded = 0;
    const tgtCount = await page.locator('[data-testid="enemy-unit"].targetable').count();
    for (let i = 0; i < tgtCount; i++) {
      await page.locator('[data-testid="enemy-unit"].targetable').nth(i).hover();
      await sleep(page, 120);
      if (await page.locator('[data-testid="fate-thread"]').count() === 1) threaded++;
    }
    check('最大配置で全ての合法対象へ運命の糸が引ける',
      tgtCount > 0 && threaded === tgtCount, `tgt=${tgtCount} thread=${threaded}`);
    await page.keyboard.press('Escape'); await sleep(page, 100);
  }
  // 演出速度切替と連打耐性
  await page.locator('[data-testid="fx-speed"]').selectOption('normal');
  const end = page.locator('[data-testid="end-turn"]');
  await end.click(); await end.click({ force: true }).catch(() => {});
  await sleep(page, 2500);
  const b = await page.evaluate(() => window.__game.getBattle());
  check('演出通常速度＋ターン終了連打でも二重処理・入力不能なし',
    b && (b.current === 0 || b.winner !== null), JSON.stringify(b && { current: b.current }));
  check('コンソールエラーなし', errors.length === 0, errors.join(' | ').slice(0, 200));
  await page.close();
}

// --- ボス予告・勝敗スクリーンショット（テスト局面） ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await debugBattle(page, 'forgotten-doll-girl', null);
  check('最終ボス説明は戦闘開始後に折りたたまれ、再展開できる',
    await page.locator('[data-testid="announcements"]').count() > 0 &&
    (await page.locator('[data-testid="boss-intro"]').getAttribute('data-expanded')) === 'false' &&
    await page.locator('[data-testid="boss-intro-expand"]').count() === 1);
  await page.locator('[data-testid="boss-intro-expand"]').click(); await sleep(page, 200);
  check('再展開でボス登場パネルが表示される',
    (await page.locator('[data-testid="boss-intro"]').getAttribute('data-expanded')) === 'true');
  const dollImgs = await page.evaluate(() =>
    [...document.querySelectorAll('img')].filter(i =>
      (i.dataset.assetSrc || '').includes('toy_doll_girl_v2'))
      .map(i => i.complete && i.naturalWidth > 0));
  check('赤リボン少女が読み込まれ表示される', dollImgs.length >= 2 && dollImgs.every(Boolean),
    JSON.stringify(dollImgs));
  await page.evaluate(() => scrollTo(0, 0)); await sleep(page, 150);
  await page.screenshot({ path: root + 'screenshots/16-final-boss-ui.png' });
  await applyScenario(page, 'win').catch(() => {});
  await sleep(page, 250);
  await page.screenshot({ path: root + 'screenshots/17-win-scenario.png' });
  await page.close();
}
// --- クマ兵士・接地影・前後関係・立ち上がり（Phase 02.2微調整、テスト局面） ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await debugBattle(page, 'plush-guardian', 'full');
  const info = await page.evaluate(() => {
    const qa = s => [...document.querySelectorAll(s)];
    const bearImgs = qa('img').filter(i =>
      (i.dataset.assetSrc || i.getAttribute('src') || '').includes('plush_bear_soldier'));
    const slots = qa('.unit-slot');
    const zOf = d => slots.filter(s => s.dataset.depth === d)
      .map(s => Number(getComputedStyle(s).zIndex));
    const scaleOf = d => slots.filter(s => s.dataset.depth === d)
      .map(s => parseFloat(getComputedStyle(s).getPropertyValue('--slot-scale')));
    const shadows = qa('.unit-standee .unit-shadow, .leader-figure .unit-shadow');
    const shadowStyle = shadows.length ? getComputedStyle(shadows[0]) : null;
    return {
      bearLoaded: bearImgs.map(i => i.complete && i.naturalWidth > 0),
      bearCount: bearImgs.length,
      units: qa('.unit-standee').length,
      shadows: shadows.length,
      shadowBlur: shadowStyle ? shadowStyle.filter : '',
      backZ: zOf('back'), frontZ: zOf('front'),
      backScale: scaleOf('back'), frontScale: scaleOf('front'),
      allyFlip: (() => { const img = document.querySelector(
        '[data-testid="ally-unit"][data-card-id="toy_u02"] .unit-art');
        return img ? getComputedStyle(img).transform : ''; })(),
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  // 2026-12-20 守護者専用画像へ差し替え: クマ兵士は小型ぬいぐるみのみ1点
  check('クマ兵士が小型ぬいぐるみに表示され読み込まれる',
    info.bearCount >= 1 && info.bearLoaded.every(Boolean), JSON.stringify(info));
  check('全ユニットと両リーダーに接地影がある',
    info.shadows >= info.units + 2 && info.shadowBlur.includes('blur'),
    JSON.stringify(info));
  check('手前ユニットが奥より前に描画され、奥は小さく手前は大きい',
    Math.min(...info.frontZ) > Math.max(...info.backZ) &&
    Math.max(...info.backScale) < Math.min(...info.frontScale),
    JSON.stringify(info));
  check('味方ぬいぐるみは敵側を向く（左右反転）・横はみ出しなし',
    info.allyFlip.includes('-1') && info.overflow <= 1, JSON.stringify(info));
  await page.evaluate(() => scrollTo(0, 0)); await sleep(page, 150);
  await page.screenshot({ path: root + 'screenshots/18-bear-unit.png' });
  // 立ち上がり演出: 中盤局面でユニットを召喚し fx-rising を確認
  await applyScenario(page, 'mid');
  await sleep(page, 250);
  await page.locator('[data-testid="fx-speed"]').selectOption('normal');
  const summonCard = page.locator('[data-testid="hand-card"][data-card-id="neu_u03"].playable');
  let rising = false;
  if (await summonCard.count()) {
    await summonCard.first().click();
    for (let i = 0; i < 20 && !rising; i++) {
      await sleep(page, 120);
      rising = await page.evaluate(() =>
        document.querySelectorAll('.unit-standee.fx-rising').length > 0);
    }
  }
  check('召喚時にユニットが立ち上がる演出が再生される', rising);
  await sleep(page, 600);
  check('演出後も入力可能でエラーなし',
    await page.locator('[data-testid="end-turn"]').count() > 0 && errors.length === 0,
    errors.join(' | ').slice(0, 200));
  await page.close();
}
// --- 2.5D強化: 紙兵・守護者で立体表現を検証（変更後スクリーンショット） ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  // 紙兵（通常戦・中盤局面）
  await debugBattle(page, 'lost-paper-soldier', 'mid');
  const info = await page.evaluate(() => {
    const qa = s => [...document.querySelectorAll(s)];
    const fig = document.querySelector('.unit-figure');
    const leader = document.querySelector('[data-testid="enemy-leader"] .leader-full, [data-testid="enemy-leader"] .leader-silhouette');
    const plate = document.querySelector('.unit-plate');
    const detail = document.querySelector('[data-testid="card-detail"]');
    return {
      bg: getComputedStyle(document.querySelector('.book-arena')).backgroundImage,
      units: qa('.unit-standee').length,
      castShadows: qa('.unit-standee .unit-cast-shadow, .leader-figure .unit-cast-shadow').length,
      contactShadows: qa('.unit-standee .unit-shadow, .leader-figure .unit-shadow').length,
      unitH: fig ? parseFloat(getComputedStyle(fig).height) : 0, // 奥スロットは遠近で縮小表示
      leaderH: leader ? leader.getBoundingClientRect().height : 0,
      plateH: plate ? plate.getBoundingClientRect().height : 0,
      idleAnim: fig ? getComputedStyle(fig).animationName : '',
      detailW: detail ? detail.getBoundingClientRect().width : 0,
      detailEmpty: detail ? detail.classList.contains('is-empty') : false,
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  check('新フィールド背景が適用され、二層影が全ユニット・リーダーにある',
    info.bg.includes('toy_kingdom_popup_book_battle') &&
    info.castShadows >= info.units + 2 && info.contactShadows >= info.units + 2,
    JSON.stringify(info));
  check('ユニットが大型化し、リーダーはユニットより大きく、プレートはコンパクト',
    info.unitH >= 140 && info.leaderH > info.unitH * 1.6 && info.plateH <= 52,
    JSON.stringify(info));
  check('待機アニメーションが動き、詳細パネルは未表示時に盤面を遮らない',
    info.idleAnim.includes('unitIdle') && info.detailEmpty && info.detailW < 200 &&
    info.overflow <= 1, JSON.stringify(info));
  await page.evaluate(() => scrollTo(0, 0)); await sleep(page, 200);
  await page.screenshot({ path: root + 'screenshots/20-after-paper-soldier.png' });
  await page.screenshot({ path: root + 'screenshots/24-fullscreen-battle.png' });
  // 攻撃・被弾アニメーション
  await page.locator('[data-testid="fx-speed"]').selectOption('normal');
  const atk = page.locator('[data-testid="ally-unit"].attackable');
  let attackFx = false;
  if (await atk.count()) {
    await atk.first().click(); await sleep(page, 150);
    const tgt = page.locator('[data-testid="enemy-unit"].targetable');
    if (await tgt.count()) {
      await tgt.first().click();
      for (let i = 0; i < 25 && !attackFx; i++) {
        await sleep(page, 60);
        attackFx = await page.evaluate(() =>
          document.querySelectorAll('.unit-standee.fx-attacking').length > 0 &&
          document.querySelectorAll('.unit-standee.fx-hit').length > 0);
      }
    }
  }
  check('攻撃で攻撃側が前進し、被弾側に被弾アニメーションが出る', attackFx);
  await sleep(page, 700);
  // 撃破ゴースト（インクの一閃で紙片の兵士を倒す）
  let ghostFx = false;
  const spell = page.locator('[data-testid="hand-card"][data-card-id="neu_s01"].playable');
  if (await spell.count()) {
    await spell.first().click(); await sleep(page, 150);
    const tgt = page.locator('[data-testid="enemy-unit"][data-card-id="neu_u01"].targetable');
    if (await tgt.count()) {
      await tgt.first().click();
      for (let i = 0; i < 25 && !ghostFx; i++) {
        await sleep(page, 60);
        ghostFx = await page.evaluate(() =>
          document.querySelectorAll('[data-testid="fx-ghost"]').length > 0);
      }
    }
  }
  check('撃破時にゴーストが倒れる演出が再生される', ghostFx);
  await sleep(page, 700);
  check('演出後も入力可能でエラーなし（紙兵戦）',
    await page.locator('[data-testid="end-turn"]').count() > 0 && errors.length === 0,
    errors.join(' | ').slice(0, 200));
  // 最大盤面（変更後）
  await applyScenario(page, 'full'); await sleep(page, 150);
  const full = await page.evaluate(() => ({
    ally: document.querySelectorAll('[data-testid="ally-unit"]').length,
    enemy: document.querySelectorAll('[data-testid="enemy-unit"]').length,
    hand: document.querySelectorAll('[data-testid="hand-card"]').length,
    overflow: document.documentElement.scrollWidth - innerWidth,
  }));
  check('最大盤面・手札8枚でも横はみ出しなし（変更後）',
    full.ally === 5 && full.enemy === 5 && full.hand === 8 && full.overflow <= 1,
    JSON.stringify(full));
  await page.evaluate(() => scrollTo(0, 0)); await sleep(page, 200);
  await page.screenshot({ path: root + 'screenshots/22-after-full-board.png' });
  await page.close();
}
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await debugBattle(page, 'plush-guardian', 'full');
  const info = await page.evaluate(() => {
    const boss = document.querySelector('.leader-standee.is-boss .leader-full');
    const unit = document.querySelector('.unit-figure');
    return {
      bossH: boss ? boss.getBoundingClientRect().height : 0,
      unitH: Math.max(...[...document.querySelectorAll('.unit-figure')].map(f => f.getBoundingClientRect().height)),
      introExpanded: document.querySelector('[data-testid="boss-intro"]')?.dataset.expanded,
      bear: [...document.querySelectorAll('img')].filter(i =>
        (i.dataset.assetSrc || i.getAttribute('src') || '').includes('plush_bear_soldier'))
        .every(i => i.complete && i.naturalWidth > 0),
    };
  });
  check('守護者（ボス）は通常ユニットより大きく、説明は折りたたまれている',
    info.bossH > info.unitH * 1.8 && info.introExpanded === 'false' && info.bear,
    JSON.stringify(info));
  await page.evaluate(() => scrollTo(0, 0)); await sleep(page, 200);
  await page.screenshot({ path: root + 'screenshots/21-after-guardian.png' });
  await page.close();
}
await browser.close();
console.log(`browser-check-ui: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
