// Phase 09.3 チュートリアル調整実ブラウザ検証（assert型）
// 基本モード通し（選択→駅→島→マリガン→戦闘3T→報酬→編成→帰還）、
// 省略モード、本作のみモード、途中スキップ導線なし、敗北・再挑戦、
// 各段階再読み込み、既存セーブ非強制、PC1600x900・スマホ横844x390・
// キーボード、重なり/はみ出しを確認する。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createProfile, serializeProfile } from '../src/run/run.js';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = new URL('..', import.meta.url).pathname;
execFileSync('node', [root + 'scripts/build.mjs', '--check'],
  { stdio: 'inherit' });
mkdirSync(root + 'screenshots', { recursive: true });
const policyPath =
  '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox'];
if (existsSync(policyPath)) args.push(
  `--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox',
  chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const base = 'file://' + root + 'index.html?fast=1&fx=skip';
let checks = 0, failures = 0;
const check = (name, cond, detail = '') => { checks++;
  if (cond) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.error(`FAIL ${checks} - ${name} ${detail}`); } };

async function newPage(viewport = { width: 1600, height: 900 }) {
  const ctx = await browser.newContext({ viewport, hasTouch: true });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  return { ctx, page };
}
const tid = (page, id) => page.locator(`[data-testid="${id}"]`);
const sleep = (page, ms) => page.waitForTimeout(ms);
const shot = (page, name) =>
  page.screenshot({ path: join(root, `screenshots/phase093-${name}.png`) });
const profile = page => page.evaluate(() => window.__game.getProfile());
const battle = page => page.evaluate(() => window.__game.getBattle());
const guideStep = page => page.evaluate(() =>
  document.querySelector('[data-testid="tutorial-guide"]')?.dataset.step || null);
async function fresh(page) {
  await page.goto(base);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-testid="tutorial-mode-select"]');
  await sleep(page, 300);
}
async function guideLayout(page, label) {
  const layout = await page.evaluate(() => {
    const panel = document.querySelector('[data-testid="tutorial-guide-panel"]');
    const target = document.querySelector('.tutorial-target');
    if (!panel) return null;
    const p = panel.getBoundingClientRect();
    const t = target?.getBoundingClientRect();
    return { panelIn: p.x >= 0 && p.y >= 0 && p.right <= innerWidth &&
        p.bottom <= innerHeight,
      overlap: t ? (p.x < t.right && t.x < p.right &&
        p.y < t.bottom && t.y < p.bottom) : false,
      hasTarget: !!target };
  });
  check(`${label}: 説明パネルが画面内`, !!layout?.panelIn, JSON.stringify(layout));
  check(`${label}: 説明パネルが対象を覆わない`, layout && !layout.overlap,
    JSON.stringify(layout));
}
async function waitPlayerTurn(page) {
  await page.waitForFunction(() => {
    const b = window.__game.getBattle();
    return b && (b.phase === 'finished' || b.current === 0);
  }, null, { timeout: 15000 });
  await sleep(page, 250);
}
// 基本モードの勝利手順（案内あり/なし共通）
async function winBattle(page, { guided, stopAtFree = false }) {
  await page.waitForSelector('[data-testid="mulligan-confirm"]');
  await page.locator('[data-testid="hand-card"][data-card-id="neu_u05"]').click();
  await sleep(page, 250);
  if (guided) check('マリガン確定へ案内が進む',
    await guideStep(page) === 'mulligan-confirm');
  await tid(page, 'mulligan-confirm').click();
  await sleep(page, 350);
  if (guided) {
    check('マナ説明ステップ', await guideStep(page) === 't1-mana');
    await shot(page, 'battle-t1-mana');
    await tid(page, 'tutorial-next').click(); await sleep(page, 200);
    check('召喚ステップ', await guideStep(page) === 't1-summon');
  }
  await page.locator('[data-testid="hand-card"][data-card-id="neu_u01"]')
    .first().click();
  await sleep(page, 350);
  if (guided) {
    check('召喚酔い説明ステップ', await guideStep(page) === 't1-sick');
    await tid(page, 'tutorial-next').click(); await sleep(page, 200);
  }
  await tid(page, 'end-turn').click();
  await waitPlayerTurn(page);
  const b2 = await battle(page);
  check('敵が防壁を召喚している',
    b2.board[1].some(u => u.keywords.includes('guard')), JSON.stringify(b2.board));
  if (guided) {
    check('防壁説明ステップ', await guideStep(page) === 't2-guard');
    await shot(page, 'battle-t2-guard');
    await tid(page, 'tutorial-next').click(); await sleep(page, 200);
  }
  await page.locator('[data-testid="hand-card"][data-card-id="neu_s01"]').click();
  await sleep(page, 300);
  await tid(page, 'enemy-unit').first().click();
  await sleep(page, 350);
  check('インクの一閃で防壁突破',
    (await battle(page)).board[1].length === 0);
  await tid(page, 'ally-unit').first().click();
  await sleep(page, 250);
  await tid(page, 'enemy-leader').first().click();
  await sleep(page, 350);
  check('敵リーダーへ攻撃（HP6→4）', (await battle(page)).hp[1] === 4,
    JSON.stringify((await battle(page)).hp));
  await page.locator('[data-testid="hand-card"][data-card-id="neu_u01"]')
    .first().click();
  await sleep(page, 350);
  await tid(page, 'end-turn').click();
  await waitPlayerTurn(page);
  if (guided) check('リーダースキルステップ',
    await guideStep(page) === 't3-skill', await guideStep(page));
  await shot(page, guided ? 'battle-t3-skill' : 'features-battle-t3');
  await tid(page, 'leader-skill').click();
  await sleep(page, 400);
  if (guided) check('自由操作ステップ', await guideStep(page) === 't3-free');
  if (stopAtFree) return;
  // 味方2体で敵リーダーを攻撃して撃破
  for (let i = 0; i < 2; i++) {
    const allies = page.locator('[data-testid="ally-unit"]');
    await allies.nth(i).click(); await sleep(page, 250);
    await tid(page, 'enemy-leader').first().click(); await sleep(page, 400);
    if ((await battle(page))?.winner === 0) break;
  }
  await page.waitForSelector('[data-testid="reward"]', { timeout: 15000 });
  await sleep(page, 400);
}
async function deckSwap(page) {
  await tid(page, 'tutorial-deck-edit').click();
  await page.waitForSelector('[data-testid="deck-room"]');
  await sleep(page, 500);
  await page.locator(
    '[data-testid="deck-remove-btn"][data-card-id="neu_s02"]').first().click();
  await sleep(page, 400);
  check('デッキ25→24枚',
    (await tid(page, 'deck-count').innerText()).includes('24'));
  await shot(page, 'deck-remove');
  const addBtn = page.locator(
    '[data-testid="deck-add-btn"][data-card-id="toy_u01"]').first();
  await addBtn.scrollIntoViewIfNeeded();
  await addBtn.click();
  await sleep(page, 400);
  check('デッキ24→25枚',
    (await tid(page, 'deck-count').innerText()).includes('25'));
  await shot(page, 'deck-add');
  await tid(page, 'deck-save').click();
  await page.waitForSelector('[data-testid="tutorial-map"]');
  await sleep(page, 400);
}

// ===== 基本モード通し =====
{
  const { ctx, page } = await newPage();
  await fresh(page);
  check('3モード選択モーダル表示',
    await tid(page, 'tutorial-mode-basic').count() === 1 &&
    await tid(page, 'tutorial-mode-features').count() === 1 &&
    await tid(page, 'tutorial-mode-skip').count() === 1);
  const modalText = await tid(page, 'tutorial-mode-select').innerText();
  check('モーダル文言（約3〜5分/経験者向け/設定変更可）',
    modalText.includes('旅を始める前に') && modalText.includes('約3〜5分') &&
    modalText.includes('経験者向け') &&
    modalText.includes('設定画面で変更できます'));
  await shot(page, 'mode-select');
  await tid(page, 'tutorial-mode-basic').click();
  await tid(page, 'tutorial-start').click();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(page, 600);
  check('駅で列車乗車口を案内', await guideStep(page) === 'station-train');
  await guideLayout(page, '駅');
  await shot(page, 'station-guide');
  // 誤操作: 客車（デッキ編成）は案内中ブロックされる
  await tid(page, 'facility-carriage').click({ force: true });
  await sleep(page, 400);
  check('案内中は客車へ入らず進行不能にならない',
    await page.evaluate(() => window.__game.getScreen()) === 'station');
  // キーボードで乗車口を選択
  await tid(page, 'facility-train').focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-testid="tutorial-destination"]');
  await sleep(page, 500);
  check('行き先選択（はじまりの島）',
    (await tid(page, 'tutorial-island').innerText()).includes('はじまりの島'));
  // Phase 09.3: 通常航路室と同じ構成・島は1つだけ・途中スキップなし
  const dest = await page.evaluate(() => {
    const q = id => document.querySelector(`[data-testid="${id}"]`);
    return {
      islands: document.querySelectorAll('.world-island').length,
      lockedCountries: document.querySelectorAll('.world-island.locked').length,
      islandSelected: q('tutorial-island')?.classList.contains('selected'),
      islandImg: q('tutorial-island')?.querySelector('img')?.getAttribute('src') || '',
      tabs: [q('tutorial-tab-info')?.textContent, q('tutorial-tab-rewards')?.textContent],
      board: q('world-board-body')?.textContent || '',
      rank: q('world-rank-label')?.textContent,
      normal: q('ticket-text-normal')?.textContent || '',
      hard: q('ticket-text-hard')?.textContent || '',
      depart: q('tutorial-depart')?.textContent,
      autoDisabled: q('tutorial-auto-open')?.disabled,
      autoText: q('tutorial-auto-open')?.textContent,
      memoryDisabled: q('tutorial-memory-open')?.disabled,
      memoryText: q('tutorial-memory-open')?.textContent,
      back: q('tutorial-back')?.textContent,
      skipBtns: document.querySelectorAll(
        '[data-testid="tutorial-skip"],[data-testid="tutorial-skip-result"]').length,
      guideText: q('tutorial-guide-panel')?.textContent || '',
    };
  });
  check('行き先: 島は1つだけ浮いて選択中', dest.islands === 1 &&
    dest.lockedCountries === 0 && dest.islandSelected &&
    dest.islandImg.includes('beginning_island_icon'), JSON.stringify(dest));
  check('行き先: 国の情報/報酬タブ・島紹介・特徴',
    dest.tabs.join('/') === '国の情報/報酬' &&
    dest.board.includes('はじまりの島') && dest.board.includes('戦術的特徴') &&
    dest.board.includes('迷子の紙兵'), dest.board.slice(0, 200));
  check('行き先: Rank I・Normal/Hard切符・通常攻略出発',
    dest.rank === 'Rank I' && dest.normal.includes('Normal') &&
    dest.normal.includes('はじまりの島') && dest.hard.includes('Hard（未実装）') &&
    dest.depart === '通常攻略' && dest.back.includes('境界駅へ戻る'),
    JSON.stringify(dest));
  check('行き先: オート/回想は未解放で操作不可',
    dest.autoDisabled && dest.autoText.includes('未解放') &&
    dest.memoryDisabled && dest.memoryText.includes('未解放'));
  check('行き先: 途中スキップ導線なし',
    dest.skipBtns === 0 && !dest.guideText.includes('スキップ'));
  await guideLayout(page, '行き先');
  await shot(page, 'destination');
  await tid(page, 'tutorial-tab-rewards').click(); await sleep(page, 300);
  check('行き先: 報酬タブ表示',
    (await tid(page, 'world-board-body').innerText()).includes('金貨10枚'));
  await shot(page, 'destination-rewards');
  await tid(page, 'tutorial-tab-info').click(); await sleep(page, 300);
  await tid(page, 'tutorial-island').click(); await sleep(page, 300);
  check('行き先: 島クリックで選択維持',
    await page.evaluate(() => document
      .querySelector('[data-testid="tutorial-island"]')
      .classList.contains('selected')));
  await tid(page, 'tutorial-back').click();
  await page.waitForSelector('[data-testid="station-hub"]'); await sleep(page, 400);
  check('行き先: 境界駅へ戻ると駅案内へ復帰',
    await guideStep(page) === 'station-train');
  await tid(page, 'facility-train').click();
  await page.waitForSelector('[data-testid="tutorial-destination"]');
  await sleep(page, 500);
  await tid(page, 'tutorial-depart').click();
  await page.waitForSelector('[data-testid="tutorial-map"]');
  await sleep(page, 500);
  check('一本道マップ案内', await guideStep(page) === 'map-to-battle');
  await shot(page, 'map');
  // マップ段階で再読み込み→同じ段階から再開
  await page.reload();
  await page.waitForSelector('[data-testid="tutorial-map"]');
  check('マップ段階の再読み込み再開', true);
  await tid(page, 'tutorial-node-battle').click();
  await page.waitForSelector('[data-testid="mulligan-confirm"]');
  await sleep(page, 400);
  check('マリガン案内', await guideStep(page) === 'mulligan-select');
  await shot(page, 'mulligan');
  // 戦闘途中（マリガン）で再読み込み→戦闘復元
  await page.reload();
  await page.waitForSelector('[data-testid="mulligan-confirm"]');
  check('戦闘段階の再読み込み再開', true);
  await winBattle(page, { guided: true });
  const rewardText = await tid(page, 'reward').innerText();
  check('固定報酬表示（金貨10・欠片5・積み木の兵士）',
    rewardText.includes('金貨 +10') && rewardText.includes('積み木の兵士'),
    rewardText.slice(0, 300));
  await shot(page, 'reward');
  // 報酬段階で再読み込み→報酬画面再開・二重付与なし
  const coinsBefore = (await profile(page)).coins;
  await page.reload();
  await page.waitForSelector('[data-testid="reward"]');
  check('報酬段階の再読み込みで二重付与なし',
    (await profile(page)).coins === coinsBefore);
  await deckSwap(page);
  check('終着駅案内', await guideStep(page) === 'final-node');
  await shot(page, 'final-map');
  await tid(page, 'tutorial-node-final').click();
  await page.waitForSelector('[data-testid="tutorial-info"]');
  await sleep(page, 400);
  await shot(page, 'complete-info');
  await tid(page, 'tutorial-info-close').click();
  await sleep(page, 400);
  const p = await profile(page);
  check('完了保存・報酬一度限り・デッキ反映',
    p.tutorial.status === 'completed' && p.tutorial.rewardGranted &&
    p.tutorial.deckConfirmed && p.coins === 30 &&
    p.deck.includes('toy_u01') && !p.deck.includes('neu_s02') &&
    p.deck.length === 25, JSON.stringify(p.tutorial));
  check('通常クリア・実績・解放へ加算なし',
    p.countryProgress.toy.normal.clears === 0 &&
    p.countryProgress.toy.normal.battlesWon === 0 &&
    p.unlockedLeaders.length === 1 && p.unlockedLaws.length === 0);
  check('基本モード: ページエラーなし', page.errors.length === 0,
    page.errors.join(' | '));
  await ctx.close();
}

// ===== 省略モード＋設定変更 =====
{
  const { ctx, page } = await newPage();
  await fresh(page);
  await tid(page, 'tutorial-mode-skip').click();
  await tid(page, 'tutorial-start').click();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(page, 500);
  const p = await profile(page);
  check('省略モード: 旅立ち支援を一度だけ付与',
    p.tutorial.status === 'skipped' && p.coins === 30 &&
    p.ownedCardCounts.toy_u01 === 1);
  check('省略モード: 案内なし',
    await tid(page, 'tutorial-guide').count() === 0);
  await shot(page, 'skip-mode');
  // 設定画面で基本モードへ変更→再練習開始、報酬は二重付与なし
  await tid(page, 'save-panel-toggle').click();
  await page.waitForSelector('[data-testid="tutorial-settings"]');
  await shot(page, 'settings');
  await tid(page, 'tutorial-setting-basic').click();
  await sleep(page, 600);
  check('設定変更で基本案内を再開',
    await guideStep(page) === 'station-train');
  check('再練習でも報酬二重付与なし', (await profile(page)).coins === 30);
  check('再練習中も途中スキップ導線なし・二重付与なし',
    await tid(page, 'tutorial-skip').count() === 0 &&
    (await profile(page)).tutorial.status === 'active' &&
    (await profile(page)).coins === 30);
  check('省略モード: ページエラーなし', page.errors.length === 0,
    page.errors.join(' | '));
  await ctx.close();
}

// ===== 本作の機能のみモード =====
{
  const { ctx, page } = await newPage();
  await fresh(page);
  await tid(page, 'tutorial-mode-features').click();
  await tid(page, 'tutorial-start').click();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(page, 600);
  check('機能のみ: 駅案内', await guideStep(page) === 'feat-station');
  await tid(page, 'facility-train').click();
  await page.waitForSelector('[data-testid="tutorial-destination"]');
  await sleep(page, 400);
  check('機能のみ: 世界法則案内',
    (await tid(page, 'tutorial-guide-panel').innerText()).includes('世界法則'));
  await tid(page, 'tutorial-depart').click();
  await page.waitForSelector('[data-testid="tutorial-map"]');
  await sleep(page, 400);
  await tid(page, 'tutorial-node-battle').click();
  await page.waitForSelector('[data-testid="mulligan-confirm"]');
  await sleep(page, 400);
  check('機能のみ: 戦闘操作説明は省略（概要のみ）',
    await guideStep(page) === 'feat-battle');
  await tid(page, 'tutorial-next').click();
  await sleep(page, 300);
  await winBattle(page, { guided: false });
  await deckSwap(page);
  await tid(page, 'tutorial-node-final').click();
  await page.waitForSelector('[data-testid="tutorial-info"]');
  const info = await tid(page, 'tutorial-info').innerText();
  check('機能のみ: 工房・オート/回想・絆・切符ポスト案内',
    info.includes('修復') && info.includes('オート攻略') &&
    info.includes('回想の旅') && info.includes('切符ポスト'));
  await tid(page, 'tutorial-info-close').click();
  check('機能のみ: 完了保存',
    (await profile(page)).tutorial.status === 'completed');
  check('機能のみ: ページエラーなし', page.errors.length === 0,
    page.errors.join(' | '));
  await ctx.close();
}

// ===== 戦闘途中スキップなし→敗北→再挑戦 =====
{
  const { ctx, page } = await newPage();
  await fresh(page);
  await tid(page, 'tutorial-start').click();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(page, 500);
  await tid(page, 'facility-train').click();
  await page.waitForSelector('[data-testid="tutorial-depart"]');
  await tid(page, 'tutorial-depart').click();
  await page.waitForSelector('[data-testid="tutorial-node-battle"]');
  await tid(page, 'tutorial-node-battle').click();
  await page.waitForSelector('[data-testid="mulligan-confirm"]');
  await sleep(page, 400);
  check('戦闘中も途中スキップ導線なし',
    await tid(page, 'tutorial-skip').count() === 0 &&
    await tid(page, 'tutorial-guide').count() === 1);
  await shot(page, 'battle-no-skip');
  // 案内どおり進めて自由操作まで到達し、その後はターンを回して敗北する
  await winBattle(page, { guided: true, stopAtFree: true });
  let defeated = false;
  for (let i = 0; i < 160; i++) {
    if (await tid(page, 'tutorial-retry').count()) { defeated = true; break; }
    const b = await battle(page);
    if (!b || b.phase === 'finished') { await sleep(page, 600); continue; }
    if (b.current === 0 && await tid(page, 'end-turn').count()) {
      await tid(page, 'end-turn').click().catch(() => {});
    }
    await sleep(page, 450);
  }
  check('敗北して再挑戦導線が出る', defeated);
  await shot(page, 'defeat-retry');
  const coins = (await profile(page)).coins;
  await tid(page, 'tutorial-retry').click();
  await page.waitForSelector('[data-testid="mulligan-confirm"]');
  check('再挑戦で練習戦闘を再開・ペナルティなし',
    (await profile(page)).coins === coins &&
    (await battle(page)).hp[1] === 6);
  check('敗北・再挑戦: ページエラーなし', page.errors.length === 0,
    page.errors.join(' | '));
  await ctx.close();
}

// ===== 既存進行済みセーブは強制しない =====
{
  const { ctx, page } = await newPage();
  const p = createProfile();
  delete p.tutorial;
  p.materials = 50; p.coins = 200;
  await page.goto(base);
  await page.evaluate(json => { localStorage.clear();
    localStorage.setItem('storybook-phase02-profile', json); },
    serializeProfile(p));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(page, 600);
  check('既存セーブ: モーダル・案内を強制表示しない',
    await tid(page, 'tutorial-mode-select').count() === 0 &&
    await tid(page, 'tutorial-guide').count() === 0 &&
    (await profile(page)).tutorial.status === 'legacy');
  await shot(page, 'legacy-save');
  await ctx.close();
}

// ===== スマホ横 844x390 =====
{
  const { ctx, page } = await newPage({ width: 844, height: 390 });
  await fresh(page);
  await shot(page, 'mobile-mode-select');
  const modalIn = await page.evaluate(() => {
    const r = document.querySelector('[data-testid="tutorial-mode-select"]')
      .getBoundingClientRect();
    return r.x >= 0 && r.right <= innerWidth && r.bottom <= innerHeight + 1;
  });
  check('スマホ横: モーダルが画面内', modalIn);
  await tid(page, 'tutorial-start').click();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(page, 600);
  await guideLayout(page, 'スマホ横・駅');
  await shot(page, 'mobile-station');
  await tid(page, 'facility-train').click();
  await page.waitForSelector('[data-testid="tutorial-destination"]');
  await sleep(page, 500);
  await guideLayout(page, 'スマホ横・行き先');
  await shot(page, 'mobile-destination');
  await tid(page, 'tutorial-depart').click();
  await page.waitForSelector('[data-testid="tutorial-map"]');
  await sleep(page, 500);
  await guideLayout(page, 'スマホ横・マップ');
  await shot(page, 'mobile-map');
  check('スマホ横: ページエラーなし', page.errors.length === 0,
    page.errors.join(' | '));
  await ctx.close();
}

await browser.close();
console.log(`\nphase093 browser: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
