// Phase 03.3G 全体UI・操作性改善 実ブラウザ検証（assert型）
// 共通キーボード操作 / 施設独立化 / 絵本図書 / 解像度 / 二重実行防止
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeCheckpoint } from '../src/run/run.js';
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
const base = 'file://' + root + 'index.html';
const sleep = ms => page.waitForTimeout(ms);
const tid = id => page.locator(`[data-testid="${id}"]`);
const shot = name => page.screenshot({ path: join(root, 'screenshots', name) });
let pass = 0, fail = 0;
function check(name, ok, extra = '') {
  if (ok) { pass++; console.log(`ok - ${name}`); }
  else { fail++; console.log(`FAIL - ${name} ${extra}`); }
}
const screen = () => page.evaluate(() => window.__game.getScreen());
const profile = () => page.evaluate(() => window.__game.getProfile());
const selected = () => page.evaluate(() => {
  const el = document.querySelector('[data-kb-selected]');
  if (!el) return null;
  const d = el.dataset;
  return { testid: d.testid || '', cardId: d.cardId || '', nodeId: d.nodeId || '',
    uid: d.uid || '', facility: d.facility || '', bookId: d.bookId || '',
    cls: el.className?.baseVal || el.className || '',
    text: (el.textContent || '').trim().slice(0, 30) };
});
const sig = s => s ? [s.testid, s.cardId, s.nodeId, s.uid, s.facility, s.bookId, s.text].join('|') : '';
// 矢印キー探索で対象セレクタの要素を選択し、Enterで決定する（キーボードのみ）
async function kbSelect(selector, { max = 220 } = {}) {
  const dirs = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
  const tried = new Map();
  for (let i = 0; i < max; i++) {
    const hit = await page.evaluate(sel =>
      document.querySelector('[data-kb-selected]')?.matches(sel), selector);
    if (hit) return true;
    const s = sig(await selected());
    const n = tried.get(s) || 0;
    tried.set(s, n + 1);
    await page.keyboard.press(dirs[n % 4]);
    await sleep(10);
  }
  // 密集画面ではTab巡回でも到達できることを確認する
  for (let i = 0; i < 160; i++) {
    const hit = await page.evaluate(sel =>
      document.querySelector('[data-kb-selected]')?.matches(sel), selector);
    if (hit) return true;
    await page.keyboard.press('Tab');
    await sleep(10);
  }
  return page.evaluate(sel =>
    document.querySelector('[data-kb-selected]')?.matches(sel), selector);
}
async function kbActivate(selector, { max = 220, key = 'Enter' } = {}) {
  if (!await kbSelect(selector, { max })) return false;
  await page.keyboard.press(key); await sleep(120);
  return true;
}
const kbTestid = (id, opts) => kbActivate(`[data-testid="${id}"]`, opts);

// ---------- A) 駅: キーボード選択・施設独立化・マウス併用 ----------
await page.goto(base + '?fx=skip&fast=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(500);
await shot('130-station-1600.png');
await page.keyboard.press('ArrowRight'); await sleep(150);
check('矢印キーで施設選択が表示される',
  (await selected())?.testid?.startsWith('facility-') &&
  await page.evaluate(() => document.body.classList.contains('kb-active')));
const outline = await page.evaluate(() => {
  const el = document.querySelector('[data-kb-selected] .facility-poly');
  return el ? getComputedStyle(el).stroke : '';
});
check('選択中施設に白輪郭', /rgba?\(255, 255, 255/.test(outline), outline);
check('ページ全体の縦スクロールなし', await page.evaluate(() =>
  document.documentElement.scrollHeight <= innerHeight + 1 &&
  getComputedStyle(document.body).overflow === 'hidden'));
for (const [facility, marker] of [
  ['library', 'library-open-book'], ['workshop', 'workshop-stage'],
  ['restroom', 'rest-room-stage'], ['carriage', 'deck-room-stage'],
  ['tickets', 'ticket-office-stage'],
]) {
  check(`キーボードで施設入室: ${facility}`, await kbTestid(`facility-${facility}`));
  await sleep(450);
  check(`施設画面のみ表示（駅の追加表示なし）: ${facility}`,
    await tid(marker).count() >= 1 && await tid('station-stage').count() === 0 &&
    await tid('station-hub').count() === 0);
  if (facility === 'workshop') await shot('131-facility-workshop.png');
  await page.keyboard.press('Escape'); await sleep(400);
  check(`Escで境界駅へ戻る: ${facility}`,
    await tid('station-stage').count() === 1, await screen());
}
// マウスでも全施設入退室
for (const facility of ['library', 'workshop', 'restroom', 'carriage', 'tickets']) {
  await tid(`facility-${facility}`).click(); await sleep(500);
  const inOk = await tid('station-stage').count() === 0;
  await tid('back-station').first().click(); await sleep(350);
  check(`マウス入退室: ${facility}`, inOk && await tid('station-stage').count() === 1);
}

// ---------- B) 絵本図書: 机上配置・状態分離・報酬パネル・閉じる ----------
await tid('facility-library').click(); await sleep(600);
await shot('132-library-initial.png');
const bookGeom = await page.evaluate(() => {
  const stage = document.querySelector('.library-stage').getBoundingClientRect();
  const img = document.querySelector('.library-open-book-img');
  const hint = document.querySelector('.library-open-hint').getBoundingClientRect();
  return { transform: getComputedStyle(img).transform,
    hintBottom: hint.bottom, stageBottom: stage.bottom, hintTop: hint.top };
});
check('初期絵本に遠近変形（机上に寝かせる）',
  bookGeom.transform !== 'none' && bookGeom.transform.includes('matrix3d'),
  bookGeom.transform);
check('下部ヒントが画面内に収まる（切れなし）',
  bookGeom.hintBottom <= bookGeom.stageBottom + 1,
  JSON.stringify(bookGeom));
check('キーボードで絵本を開く', await kbTestid('library-open-book'));
await sleep(900);
check('国別絵本が浮遊出現', await page.locator('.library-book').count() === 3);
await shot('133-library-select.png');
await kbTestid('library-rewards-toggle'); await sleep(300);
const rewardsGeom = await page.evaluate(() => {
  const panel = document.querySelector('[data-testid="library-rewards"]')
    .getBoundingClientRect();
  const books = [...document.querySelectorAll('.library-book')]
    .map(b => b.getBoundingClientRect());
  const overlap = books.some(b => panel.left < b.right && panel.right > b.left &&
    panel.top < b.bottom && panel.bottom > b.top);
  return { overlap, panelTop: panel.top,
    booksBottom: Math.max(...books.map(b => b.bottom)) };
});
check('収集報酬パネルが絵本を隠さない', !rewardsGeom.overlap,
  JSON.stringify(rewardsGeom));
await shot('134-library-rewards.png');
await page.keyboard.press('Escape'); await sleep(300);
check('Escで収集報酬だけ閉じる（絵本選択は維持）',
  await tid('library-rewards').count() === 0 &&
  await page.locator('.library-book').count() === 3);
const closeSize = await tid('library-close').evaluate(el => {
  const r = el.getBoundingClientRect(); return { w: r.width, h: r.height };
});
check('「絵本を閉じる」が大型', closeSize.h >= 48 && closeSize.w >= 150,
  JSON.stringify(closeSize));
check('キーボードで国別絵本を開く',
  await kbActivate('.library-book:not(.locked)'));
await sleep(1000);
check('閲覧画面へ遷移', await tid('library-reader').count() === 1);
await page.keyboard.press('e'); await sleep(250);
await page.keyboard.press('q'); await sleep(250);
check('Q/Eでページ切替しても閲覧維持', await tid('library-reader').count() === 1);
await page.keyboard.press('Escape'); await sleep(400);
check('Escで絵本選択へ戻る', await page.locator('.library-book').count() === 3);
await kbTestid('library-close'); await sleep(400);
check('絵本を閉じると初期画面へ', await tid('library-open-book').count() === 1);
await page.keyboard.press('Escape'); await sleep(400);
check('Escで境界駅へ戻る（図書）', await tid('station-stage').count() === 1);

// ---------- C) 入力欄・ダイアログ・二重消費 ----------
const rich = createProfile();
rich.coins = 500; rich.materials = 500; rich.memoryFragments = 20;
await tid('save-panel-toggle').click(); await sleep(200);
await tid('save-json').fill(serializeCheckpoint(rich));
await tid('save-import').click(); await sleep(500);
await tid('facility-workshop').click(); await sleep(600);
await tid('workshop-search').click();
await page.keyboard.type('q e');
await page.keyboard.press('ArrowLeft');
check('入力欄ではQ/E・矢印を奪わない',
  (await tid('workshop-search').inputValue()) === 'q e' &&
  await tid('workshop-stage').count() === 1);
await page.keyboard.press('Escape'); await sleep(150);
await tid('workshop-search').click();
await page.keyboard.press('Control+a');
await page.keyboard.press('Backspace'); await sleep(300);
await page.evaluate(() => {
  const i = document.querySelector('[data-testid="workshop-search"]');
  i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true }));
});
await sleep(300);
await page.locator('[data-testid="workshop-card"][data-card-id="neu_u01"] .sb-card')
  .first().click(); await sleep(300);
const matBefore = (await profile()).materials;
check('キーボードで強化ボタンへ到達',
  await kbSelect('[data-testid="workshop-upgrade"]', { max: 200 }));
// Enter長押し（repeat）でも1回分しか消費しないことを確認
await page.keyboard.down('Enter'); await sleep(800);
await page.keyboard.up('Enter'); await sleep(600);
const matAfter = (await profile()).materials;
check('Enter長押しでも二重消費しない（1回分のみ）',
  matBefore - matAfter === 10, `${matBefore} -> ${matAfter}`);
await page.keyboard.press('Escape'); await sleep(400);
// デッキ編成室: 未保存ダイアログ中は背後操作禁止
await tid('facility-carriage').click(); await sleep(600);
await page.locator('[data-testid="deck-card"][data-card-id="neu_s05"] ' +
  '[data-testid="deck-remove-btn"]').click(); await sleep(300);
await page.keyboard.press('Escape'); await sleep(400);
check('未保存変更で確認ダイアログ表示', await tid('deck-dialog').isVisible());
const dialogSel = await selected();
check('ダイアログ内だけが選択対象（キャンセル初期選択）',
  dialogSel?.testid === 'deck-dialog-cancel', JSON.stringify(dialogSel));
await page.keyboard.press('ArrowRight'); await sleep(150);
const dialogSel2 = await selected();
check('矢印でもダイアログ外へ出ない',
  ['deck-dialog-cancel','deck-unsaved-save','deck-unsaved-discard'].includes(dialogSel2?.testid), JSON.stringify(dialogSel2));
await page.keyboard.press('Escape'); await sleep(300);
check('Escでダイアログだけ閉じ、編成室に留まる',
  !(await tid('deck-dialog').isVisible()) &&
  await tid('deck-room-stage').count() === 1);
await tid('back-station').click(); await sleep(400);
await tid('deck-unsaved-discard').click(); await sleep(400);
check('破棄して境界駅へ戻れる', await tid('station-stage').count() === 1);

// ---------- D) 世界選択・マップ選択分離・戦闘合法手 ----------
await page.goto(base + '?fx=skip&debug=1');
await page.waitForSelector('[data-testid="station-hub"]'); await sleep(400);
check('キーボードで発着場へ', await kbTestid('facility-train'));
await page.waitForSelector('[data-testid="world-select"]'); await sleep(600);
await page.keyboard.press('e'); await sleep(300);
check('Q/Eで国情報・報酬タブ切替',
  await page.evaluate(() => document.querySelector(
    '[data-testid="world-tab-rewards"]')?.getAttribute('aria-selected') === 'true' ||
    document.querySelector('[data-testid="world-tab-rewards"]')
      ?.classList.contains('selected')));
await page.keyboard.press('q'); await sleep(300);
if (!(await tid('debug-seed').count())) {
  await tid('debug-toggle').click(); await sleep(200);
}
await tid('debug-seed').fill('1');
await tid('debug-depart').click();
await page.waitForSelector('[data-testid="map"]'); await sleep(600);
await shot('135-constellation-map.png');
const runBefore = await page.evaluate(() => {
  const r = window.__game.getRun();
  return { current: r.currentNodeId || r.positionId || r.current,
    cleared: JSON.stringify(r.clearedNodeIds || r.cleared || []) };
});
for (const k of ['ArrowRight', 'ArrowDown', 'e', 'q', 'ArrowLeft']) {
  await page.keyboard.press(k); await sleep(180);
}
const runAfterSelect = await page.evaluate(() => {
  const r = window.__game.getRun();
  return { current: r.currentNodeId || r.positionId || r.current,
    cleared: JSON.stringify(r.clearedNodeIds || r.cleared || []) };
});
const mapSel = await page.evaluate(() => {
  const el = document.querySelector('[data-kb-selected]');
  const stage = document.querySelector('[data-testid="map"]')
    .getBoundingClientRect();
  const r = el?.getBoundingClientRect();
  return { testid: el?.dataset.testid, available: el?.dataset.available,
    inside: !!r && r.left >= stage.left - 2 && r.right <= stage.right + 2 &&
      r.top >= stage.top - 2 && r.bottom <= stage.bottom + 2 };
});
check('マップ矢印選択は進行可能マスのみ・画面内',
  mapSel.testid === 'map-node' && mapSel.available === 'true' && mapSel.inside,
  JSON.stringify(mapSel));
check('Enter確定まで冒険状態が変わらない',
  JSON.stringify(runBefore) === JSON.stringify(runAfterSelect),
  `${JSON.stringify(runBefore)} / ${JSON.stringify(runAfterSelect)}`);
check('Enterで移動確定して戦闘へ',
  await kbActivate('[data-testid="map-node"][data-available="true"][data-node-type="battle"]'));
await sleep(900);
check('戦闘画面へ遷移', (await screen()) === 'battle', await screen());
check('キーボードでマリガン確定', await kbTestid('mulligan-confirm'));
await sleep(600);
await page.keyboard.press('ArrowRight'); await sleep(200);
const battleSel = await selected();
check('戦闘選択は合法操作のみ',
  ['hand-card', 'ally-unit', 'end-turn', 'leader-skill']
    .includes(battleSel?.testid), JSON.stringify(battleSel));
await shot('136-battle-keyboard.png');
const played = await kbActivate('[data-testid="hand-card"].playable', { max: 80 });
await sleep(500);
if (await page.locator('.targetable, .leader-target').count())
  await kbActivate('.targetable, .leader-target', { max: 80 });
await sleep(600);
check('キーボードで手札プレイ', played);
await kbTestid('end-turn', { max: 80 });
await sleep(250);
const enemyTurnSel = await page.evaluate(() => {
  const b = window.__game.getBattle();
  return { current: b?.current, phase: b?.phase,
    sel: document.querySelector('[data-kb-selected]')?.dataset.testid || null };
});
await page.keyboard.press('Enter'); await sleep(150);
check('敵ターン中は戦闘操作できない',
  enemyTurnSel.current !== 0 &&
  !['hand-card', 'ally-unit', 'end-turn'].includes(enemyTurnSel.sel),
  JSON.stringify(enemyTurnSel));
await page.waitForFunction(() => {
  const b = window.__game.getBattle();
  return !b || b.current === 0 || b.phase !== 'battle';
}, null, { timeout: 15000 }).catch(() => {});

// ---------- E) キーボードだけで出発→冒険→帰還 ----------
await page.goto(base + '?fx=skip&fast=1');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]'); await sleep(500);
check('キーボードのみ: 発着場', await kbTestid('facility-train'));
await page.waitForSelector('[data-testid="world-select"]'); await sleep(700);
check('キーボードのみ: 出発', await kbTestid('depart', { max: 80 }));
await page.waitForSelector('[data-testid="map"]'); await sleep(700);
let returned = false;
for (let step = 0; step < 240 && !returned; step++) {
  const scr = await screen();
  if (scr === 'station' && await tid('station-stage').count()) {
    returned = true; break;
  }
  if (scr === 'map') {
    await kbActivate('[data-testid="map-node"][data-available="true"]', { max: 60 });
    await sleep(700);
  } else if (scr === 'battle') {
    const phase = await page.evaluate(() => window.__game.getBattle()?.phase);
    if (phase === 'mulligan') { await kbTestid('mulligan-confirm'); await sleep(400); }
    else {
      // 戦闘の合法操作はDで検証済み。通し確認ではターン終了で進行させる
      if (await page.locator('.targetable, .leader-target').count())
        await page.keyboard.press('Escape');
      await kbTestid('end-turn', { max: 60 }); await sleep(400);
    }
  } else if (scr === 'reward') {
    await kbTestid('reward-confirm', { max: 40 }); await sleep(500);
  } else if (scr === 'exchange') {
    await kbTestid('exchange-skip', { max: 60 }); await sleep(500);
  } else if (scr === 'bossprep') {
    await kbTestid('bossprep-start', { max: 80 }); await sleep(700);
  } else if (scr === 'event') {
    const ok = await kbActivate(
      '[data-testid="event-confirm"], [data-testid="event-choice"], [data-testid="temp-target"]',
      { max: 80 });
    if (!ok) await kbTestid('temp-buff-alternative', { max: 40 });
    await sleep(500);
  } else if (scr === 'rest') {
    await kbTestid('rest-heal', { max: 60 }); await sleep(500);
  } else if (scr === 'result') {
    await kbActivate('[data-testid="return-station"], [data-testid="retry"]',
      { max: 60 });
    await sleep(700);
  } else {
    await sleep(600);
  }
}
check('キーボードだけで出発→冒険・戦闘→帰還', returned, await screen());

// ---------- F) 解像度: 1280×720 / スマホ横 ----------
for (const [w, h, name, file] of [
  [1280, 720, '1280x720', '137-station-1280x720.png'],
  [844, 390, 'スマホ横', '138-station-mobile-landscape.png'],
]) {
  await page.setViewportSize({ width: w, height: h });
  await sleep(500);
  const geom = await page.evaluate(() => ({
    hOverflow: document.documentElement.scrollWidth > innerWidth + 1,
    pageScroll: document.documentElement.scrollHeight > innerHeight + 1,
    stage: (() => {
      const r = document.querySelector('.station-stage')?.getBoundingClientRect();
      return r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null;
    })(),
  }));
  check(`${name}: 横はみ出し・ページ縦スクロールなし`,
    !geom.hOverflow && !geom.pageScroll, JSON.stringify(geom));
  check(`${name}: 駅ステージが画面内`,
    geom.stage && geom.stage.bottom <= h + 1 && geom.stage.right <= w + 1,
    JSON.stringify(geom.stage));
  await shot(file);
  // 図書初期画面も同解像度で確認
  await tid('facility-library').click(); await sleep(600);
  const lib = await page.evaluate(() => {
    const stage = document.querySelector('.library-stage').getBoundingClientRect();
    const hint = document.querySelector('.library-open-hint')
      .getBoundingClientRect();
    return { hintIn: hint.bottom <= stage.bottom + 1 && hint.top >= stage.top,
      stageIn: stage.bottom <= innerHeight + 1 };
  });
  check(`${name}: 図書初期ヒント切れなし`, lib.hintIn && lib.stageIn,
    JSON.stringify(lib));
  await shot(file.replace('station', 'library'));
  await tid('back-station').first().click(); await sleep(400);
}

check('ページエラーなし', errors.length === 0, errors.join(' / '));
console.log(`\nkeyboard-ui: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
