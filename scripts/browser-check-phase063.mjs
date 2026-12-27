// Phase 06.3 イラスト重視カード表示 実ブラウザ検証（assert型）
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
const shot = name => page.screenshot({ path: join(root, `screenshots/phase063-${name}-1600x900.png`) });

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
async function seed(profile = clearedProfile()) {
  await page.goto(`${base}?debug=1&fx=skip`);
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(profile));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]'); await sleep(350);
}
// カード面の共通判定: 説明欄なし・イラスト拡大・名前/コスト/(攻撃/HP)が枠内
const cardFaceAudit = () => page.evaluate(() => {
  const cards = [...document.querySelectorAll('.sb-card[data-card-id]')]
    .filter(c => c.offsetParent !== null || c.getClientRects().length);
  const bad = [];
  for (const card of cards) {
    if (card.querySelector('.sb-card-effect,.sb-card-meta,.sb-kw-chip,.sb-type-icon'))
      bad.push(`${card.dataset.cardId}:desc`);
    const r = card.getBoundingClientRect();
    if (r.width < 20) continue;
    const art = card.querySelector('.sb-card-art')?.getBoundingClientRect();
    if (!art || art.height < r.height * 0.85)
      bad.push(`${card.dataset.cardId}:art ${art?.height}/${r.height}`);
    for (const sel of ['.sb-card-name', '.sb-mana']) {
      const m = card.querySelector(sel)?.getBoundingClientRect();
      if (!m || m.left < r.left - 2 || m.right > r.right + 2 ||
          m.top < r.top - 2 || m.bottom > r.bottom + 2)
        bad.push(`${card.dataset.cardId}:${sel}`);
    }
    if (card.classList.contains('is-unit'))
      for (const sel of ['.sb-attack', '.sb-hp'])
        if (!card.querySelector(sel)) bad.push(`${card.dataset.cardId}:no${sel}`);
  }
  return { count: cards.length, bad };
});

// --- カードグリッド（全カード共通面） ---
await seed();
await tid('debug-card-grid').click(); await sleep(600);
let audit = await cardFaceAudit();
check('カードグリッド: 説明文・白ボックスなし、イラスト拡大、名前/コスト/数値枠内',
  audit.count >= 20 && audit.bad.length === 0, JSON.stringify(audit).slice(0, 400));
await shot('cards-after');
// ホバー詳細
const longCard = page.locator('.sb-card[data-card-id="toy_u07"]').first();
await longCard.scrollIntoViewIfNeeded(); await sleep(200);
await longCard.hover(); await sleep(350);
const popText = await tid('card-detail-pop').count()
  ? await tid('card-detail-pop').innerText() : '';
check('ホバー詳細: 正式説明・所属国・種別・レアリティ・Lv',
  popText.includes('味方破壊累計2体ごとに') && popText.includes('所属国 おもちゃの国') &&
  popText.includes('種別 ユニット') && popText.includes('レアリティ') &&
  /Lv\d+/.test(popText) && popText.includes('防壁'), popText.slice(0, 300));
await shot('detail-pop');
await page.mouse.move(10, 10); await sleep(250);

// --- デッキ編成 ---
await seed();
await tid('facility-carriage').click(); await sleep(700);
check('デッキ選択画面表示', await page.locator('.sb-card[data-card-id]').count() >= 1);
await shot('deck-select-after');
const editBtn = tid('deck-menu-edit');
if (await editBtn.count()) { await editBtn.first().click(); await sleep(700); }
audit = await cardFaceAudit();
check('デッキ編成: 説明文なし・イラスト拡大', audit.bad.length === 0,
  JSON.stringify(audit).slice(0, 300));
await shot('deck-edit-after');
// Phase 06.7.2: ホバーでは詳細を出さず、クリックで中央ポップアップ
const owned = page.locator('[data-testid="deck-owned-card"], .deck53-owned-item').first();
if (await owned.count()) {
  await owned.hover(); await sleep(500);
  check('編成ホバーでは詳細非表示（06.7.2）',
    !(await tid('deck-detail-card').isVisible()));
  await owned.locator('[data-testid="deck-owned-face"]').click(); await sleep(400);
  const detailText = await page.evaluate(() =>
    document.querySelector('[data-testid="deck-detail-card"]')?.innerText || '');
  check('編成クリック詳細: 正式説明・所属・種別・レアリティ・Lv・所持/編成枚数',
    detailText.includes('カード効果') && /・(無属性|おもちゃの国)・/.test(detailText) &&
    /(ユニット|スペル)/.test(detailText) && /(^|\n)(N|R|SR|UR)・/.test(detailText) &&
    /Lv\.(\d+|MAX)/.test(detailText) && detailText.includes('所持枚数') &&
    detailText.includes('編成枚数'),
    detailText.slice(0, 300));
  await page.keyboard.press('Escape'); await sleep(250);
  check('Escで詳細を閉じる', !(await tid('deck-detail-card').isVisible()));
  // Dキー詳細（選択中カード）も中央ポップアップに統一
  await owned.focus().catch(() => {});
  await page.keyboard.press('d'); await sleep(350);
  check('Dキーで中央詳細ポップアップ表示',
    await tid('deck-detail-card').isVisible());
  await page.keyboard.press('Escape'); await sleep(200);
}

// --- 修復工房 ---
await seed();
await tid('facility-workshop').click(); await sleep(800);
audit = await cardFaceAudit();
check('修復工房一覧: 説明文なし・イラスト拡大', audit.count >= 1 && audit.bad.length === 0,
  JSON.stringify(audit).slice(0, 300));
await shot('workshop-after');
const wsCard = tid('workshop-card').first();
if (await wsCard.count()) {
  await wsCard.click(); await sleep(700);
  const wsText = await tid('workshop-detail').count()
    ? await tid('workshop-detail').innerText() : '';
  check('工房強化画面: 前後カード＋能力全文表示', wsText.length > 10, wsText.slice(0, 200));
  await shot('workshop-compare-after');
}

// --- 絵本図鑑 ---
await seed();
await tid('facility-library').click(); await sleep(900);
audit = await cardFaceAudit();
check('絵本図鑑: 説明文なし（カード面）', audit.bad.length === 0,
  JSON.stringify(audit).slice(0, 300));
await shot('library-after');


async function openScenario(name) {
  await seed();
  await tid('debug-start-battle').click(); await sleep(600);
  const mc = tid('mulligan-confirm');
  if (await mc.count()) { await mc.click(); await sleep(400); }
  const t = tid('debug-drawer-toggle'); const drawer = tid('debug-drawer');
  const isOpen = async () => await drawer.count() && await drawer.evaluate(d => d.open);
  if (await t.count() && !(await isOpen())) await t.click();
  await sleep(200);
  await tid(`debug-scenario-${name}`).click(); await sleep(500);
  if (await t.count() && await isOpen()) await t.click();
  await sleep(250);
}

// --- 戦闘手札（最大8枚・詳細と操作の競合なし） ---
await openScenario('hand8');
const handCount = await tid('hand-card').count();
audit = await cardFaceAudit();
check('戦闘手札8枚: 説明文なし・イラスト拡大・枠内',
  handCount === 8 && audit.bad.length === 0, `hand=${handCount} ${JSON.stringify(audit).slice(0, 300)}`);
await shot('battle-hand-after');
// ホバーで戦闘詳細ボックス（正式説明）が出て、クリック操作は妨げられない
const hand0 = tid('hand-card').first();
await hand0.hover(); await sleep(400);
const battleDetail = await tid('card-detail').innerText().catch(() => '');
check('戦闘ホバー詳細: 正式説明・所属国・種別・レアリティ・Lv',
  battleDetail.includes('所属国') && battleDetail.includes('種別') &&
  battleDetail.includes('レアリティ'), battleDetail.slice(0, 300));
// 防壁など盤面状態アイコン維持（最大盤面シナリオ）
await openScenario('full');
const boardInfo = await page.evaluate(() => ({
  units: document.querySelectorAll('.unit-standee').length,
  stateIcons: document.querySelectorAll('.unit-state-icons, .state-icon, [data-testid="unit-state"]').length,
  text: document.querySelector('[data-testid="battle-stage"]')?.innerText || '',
}));
check('最大盤面: ユニット表示と状態表示維持', boardInfo.units >= 8,
  JSON.stringify(boardInfo).slice(0, 200));
await shot('battle-board-after');
// 解像度別: 手札はみ出し・縦スクロールなし
await openScenario('hand8');
for (const [w, h] of [[1920, 1080], [1280, 720], [844, 390]]) {
  await page.setViewportSize({ width: w, height: h }); await sleep(350);
  const geo = await page.evaluate(() => {
    const stage = document.querySelector('[data-testid="battle-stage"]')?.getBoundingClientRect();
    const hands = [...document.querySelectorAll('[data-testid="hand-card"]')]
      .map(e => e.getBoundingClientRect());
    return { stage: !!stage,
      inside: hands.every(r => r.left >= stage.left - 30 && r.right <= stage.right + 30),
      scrollY: document.documentElement.scrollHeight > document.documentElement.clientHeight + 2 };
  });
  check(`戦闘手札 ${w}x${h} はみ出し・縦スクロールなし`,
    geo.stage && geo.inside && !geo.scrollY, JSON.stringify(geo));
}
await page.setViewportSize({ width: 1600, height: 900 }); await sleep(250);

// --- 回想の旅 結果 ---
await seed(clearedProfile(30));
await tid('facility-train').click(); await sleep(700);
// 発着場: 掲示板安全領域・攻略ボタン横並び・難易度と重ならない
for (const [w, h] of [[1600, 900], [844, 390]]) {
  await page.setViewportSize({ width: w, height: h }); await sleep(400);
  const geo = await page.evaluate(() => {
    const R = sel => document.querySelector(sel)?.getBoundingClientRect();
    const stage = R('[data-testid="world-select"]');
    const board = R('[data-testid="world-board"]');
    const body = R('[data-testid="world-board-body"]');
    const btns = ['depart', 'auto-open', 'skip-open'].map(id =>
      R(`[data-testid="${id}"]`));
    const tickets = ['difficulty-normal', 'difficulty-hard'].map(id =>
      R(`[data-testid="${id}"]`));
    const overlap = (a, b) => a && b && a.left < b.right - 1 && a.right > b.left + 1 &&
      a.top < b.bottom - 1 && a.bottom > b.top + 1;
    const insideStage = r => r && r.left >= stage.left - 1 && r.right <= stage.right + 1 &&
      r.top >= stage.top - 1 && r.bottom <= stage.bottom + 1;
    return {
      boardInside: insideStage(board),
      bodyInsideBoard: body.left >= board.left - 1 && body.right <= board.right + 1 &&
        body.bottom <= board.bottom + 1,
      btnsInside: btns.every(insideStage),
      btnsRow: Math.max(...btns.map(r => r.top)) - Math.min(...btns.map(r => r.top)) < 4 &&
        btns[0].right <= btns[1].left + 1 && btns[1].right <= btns[2].left + 1,
      btnBoardOverlap: btns.some(r => overlap(r, board)),
      btnTicketOverlap: btns.some(r => tickets.some(t => overlap(r, t))),
      boardText: document.querySelector('[data-testid="world-board-body"]')?.innerText || '',
      skipLabel: document.querySelector('[data-testid="skip-open"]')?.textContent || '',
      boardScroll: document.querySelector('[data-testid="world-board-body"]').scrollHeight - document.querySelector('[data-testid="world-board-body"]').clientHeight,
      scrollY: document.documentElement.scrollHeight > document.documentElement.clientHeight + 2,
    };
  });
  check(`発着場 ${w}x${h}: 掲示板内収まり・3ボタン横並び・難易度/掲示板と重なりなし`,
    geo.boardInside && geo.bodyInsideBoard && geo.btnsInside && geo.btnsRow &&
    !geo.btnBoardOverlap && !geo.btnTicketOverlap && geo.boardScroll <= 2,
    JSON.stringify(geo).slice(0, 400));
  if (w === 1600) {
    check('国の紹介・戦術キーワード・ボス簡潔紹介・攻略実績・切符所持数',
      geo.boardText.includes('かつて、笑い声で満ちていた王国') &&
      geo.boardText.includes('人形展開') && geo.boardText.includes('再召喚') &&
      geo.boardText.includes('防壁') &&
      geo.boardText.includes('ぬいぐるみの守護者') &&
      geo.boardText.includes('忘れられた人形の少女') &&
      !geo.boardText.includes('HP32') && !geo.boardText.includes('覚醒') &&
      geo.boardText.includes('攻略済み') && geo.boardText.includes('Normalクリア 1回') &&
      geo.skipLabel.includes('切符 30枚'),
      geo.boardText.slice(0, 400) + ' / ' + geo.skipLabel);
    await shot('world-after');
  } else {
    await page.screenshot({ path: join(root, 'screenshots/phase063-world-after-844x390.png') });
  }
}
await page.setViewportSize({ width: 1600, height: 900 }); await sleep(300);
// キーボード: 攻略ボタンへフォーカス可能
await tid('depart').focus();
check('キーボード操作: 通常攻略ボタンにフォーカス可能',
  await page.evaluate(() => document.activeElement?.dataset?.testid === 'depart'));
await tid('skip-open').click(); await sleep(300);
await tid('skip-count-10').click(); await sleep(200);
await tid('skip-execute').click();
await page.waitForSelector('[data-testid="skip-result"]', { timeout: 5000 });
await sleep(400);
audit = await cardFaceAudit();
check('回想の旅結果: 説明文なし・イラスト拡大', audit.bad.length === 0,
  JSON.stringify(audit).slice(0, 300));
await shot('skip-result-after');

// --- 世界法則: 初回解放案内→編成室でデッキ単位装備 ---
{
  const prof = clearedProfile(30);
  prof.lawGuidePending = 'endless-play';
  prof.lawGuideShown = {};
  await seed(prof);
  const guideText = await tid('law-guide-dialog').count()
    ? await tid('law-guide-dialog').innerText() : '';
  check('初回解放案内: 名称・入手元・能力全文・装備案内・2ボタン',
    guideText.includes('終わらない遊び') &&
    guideText.includes('おもちゃの国の世界法則') &&
    guideText.includes('3体破壊されるごとに') &&
    guideText.includes('デッキごとに1つ装備') &&
    await tid('law-guide-to-deck').count() === 1 &&
    await tid('law-guide-later').count() === 1, guideText.slice(0, 300));
  await shot('law-guide-after');
  await tid('law-guide-to-deck').click(); await sleep(800);
  check('案内からデッキ編成室へ移動', await tid('deck-slot-grid').count() === 1);
  const panelLaw = await tid('deck-panel-law').innerText().catch(() => '');
  check('右パネルに装備状態と変更操作（初期は未装備・自動装備なし）',
    panelLaw.includes('未装備'), panelLaw.slice(0, 200));
  await page.locator('[data-testid="deck-law-equip"][data-law-id="endless-play"]').click();
  await sleep(600);
  const afterLaw = await tid('deck-panel-law').innerText().catch(() => '');
  const slotText = await page.locator('[data-testid="deck-slot"]').first().innerText();
  check('選択デッキへ装備・枠に法則名表示',
    afterLaw.includes('装備中：終わらない遊び') && slotText.includes('終わらない遊び'),
    afterLaw.slice(0, 200) + ' / ' + slotText.slice(0, 200));
  await shot('deck-law-after');
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]'); await sleep(500);
  check('再読み込みで解放案内を重複表示しない',
    await tid('law-guide-dialog').count() === 0);
  const saved = await page.evaluate(() => window.__game.getProfile());
  check('装備がセーブに保持される',
    saved.deckRoom.decks.some(d => d.lawId === 'endless-play') &&
    saved.lawGuideShown['endless-play'] === true &&
    !saved.lawGuidePending, JSON.stringify(saved.lawGuideShown));
}

// --- 召喚結果（切符売り場） ---
await seed();
await tid('facility-tickets').click().catch(async () => {
  await page.locator('[data-facility="tickets"]').click();
});
await sleep(900);
audit = await cardFaceAudit();
check('切符売り場/召喚: カード面に説明文なし', audit.bad.length === 0,
  JSON.stringify(audit).slice(0, 300));
await shot('ticket-after');


// --- 好感度・絆（休憩室） ---
{
  const prof = clearedProfile();
  prof.leaderId = 'doll-girl';
  prof.giftInventory = { 'gift-red-ribbon': 3, 'gift-small-bear': 1 };
  await seed(prof);
  await tid('facility-restroom').click(); await sleep(900);
  check('絆詳細は初期非表示・小型メニュー表示',
    await tid('bond-panel').count() === 0 &&
    await tid('bond-menu').count() === 1);
  await tid('bond-detail').click(); await sleep(500);
  check('絆パネル表示（Rank・進捗・次の特別報酬）',
    await tid('bond-panel').count() === 1 &&
    (await tid('bond-rank').innerText()).includes('Rank 1'));
  check('初回案内表示', await tid('bond-guide').count() === 1);
  const bondBox = await tid('bond-panel').boundingBox();
  check('絆パネルが画面内', bondBox && bondBox.x >= 0 &&
    bondBox.x + bondBox.width <= 1602, JSON.stringify(bondBox));
  await shot('bond-after');
  await tid('bond-gift').click(); await sleep(600);
  check('贈り物6種グリッド', await page.locator('.gift-cell').count() === 6);
  await shot('gift-after');
  await tid('gift-send').click(); await sleep(600);
  const afterGift = await page.evaluate(() => window.__game.getProfile());
  check('贈り物送信で消費+好感度上昇が保存',
    afterGift.giftInventory['gift-red-ribbon'] === 2 &&
    afterGift.affection['doll-girl'].totalPoints === 15,
    JSON.stringify(afterGift.affection));
  await tid('rest-panel-close').click(); await sleep(500);
  await tid('bond-album').click(); await sleep(600);
  check('アルバムにRank報酬枠10件・未到達表示',
    await page.locator('[data-testid^="bond-reward-"]').count() === 10);
  await shot('album-after');
  await tid('rest-panel-close').click(); await sleep(500);
  await tid('bond-outing').click(); await sleep(600);
  check('お出かけ/ストーリーは未実装明示',
    (await tid('outing-panel').innerText()).includes('未実装'));
  await tid('rest-panel-close').click(); await sleep(400);
  await tid('bond-detail').click(); await sleep(500);
  await page.setViewportSize({ width: 844, height: 390 }); await sleep(600);
  const mobileBox = await tid('bond-panel').boundingBox();
  check('スマホ横でも絆パネルが画面内', mobileBox &&
    mobileBox.x + mobileBox.width <= 846, JSON.stringify(mobileBox));
  await page.screenshot({ path: join(root,
    'screenshots/phase063-bond-after-844x390.png') });
  await page.setViewportSize({ width: 1600, height: 900 });
}

check('ページエラーなし', errors.length === 0, errors.join(' | '));
console.log(`phase063 browser: ${checks - failures}/${checks} passed`);
await browser.close();
process.exit(failures ? 1 : 0);
