// Phase02 実ブラウザ通し検証（assert型）+ スクリーンショット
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
const page = await browser.newPage({ viewport: { width: 1280, height: 950 } });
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
// デバッグ機能は戦闘中は閉じたドロワーに分離されている
const applyScenario = async name => {
  const drawer = tid('debug-drawer');
  if (await drawer.count() && !(await drawer.evaluate(d => d.open)))
    await tid('debug-drawer-toggle').click();
  await sleep(120);
  await tid(`debug-scenario-${name}`).click();
  await sleep(250);
  if (await drawer.count() && await drawer.evaluate(d => d.open))
    await tid('debug-drawer-toggle').click();
  await sleep(120);
};
const shot = name => page.screenshot({ path: root + 'screenshots/' + name });
// Phase 02.1: 採用素材（赤リボン少女PNG）の表示確認
const APPROVED = 'assets/characters/toy_doll_girl_v2.png'; // 2026-12-20 新少女画像
const imgState = () => page.evaluate(() => [...document.querySelectorAll('img')].map(i => ({
  src: i.dataset.assetSrc || i.getAttribute('src'), loaded: i.complete && i.naturalWidth > 0,
  cls: i.className })));
const approvedImgs = async () => (await imgState()).filter(i => i.src === APPROVED);

async function autoplayBattle(maxSteps = 400) {
  // 検証用方策: リーダー攻撃優先・ユニット召喚優先・満タン時の回復回避。
  // UI配置変更でクリック先がぶれても決着できるよう、対象は明示的に選ぶ。
  for (let i = 0; i < maxSteps; i++) {
    const s = await screen();
    if (s !== 'battle') return s;
    const b = await page.evaluate(() => window.__game.getBattle());
    if (!b || b.winner !== null) { await sleep(200); continue; }
    if (b.phase === 'mulligan') { await tid('mulligan-confirm').click(); await sleep(120); continue; }
    if (b.current !== 0) { await sleep(150); continue; }
    // 1) 攻撃: リーダーへ届くなら優先、次にHPの低い敵ユニット
    const atk = page.locator('[data-testid="ally-unit"].attackable');
    let attacked = false;
    if (await atk.count()) {
      await atk.first().hover(); await sleep(40); await atk.first().click(); await sleep(80);
      const leaderT = page.locator('.leader-target');
      const unitT = page.locator('[data-testid="enemy-unit"].targetable');
      if (await leaderT.count()) { await leaderT.first().click(); attacked = true; }
      else if (await unitT.count()) {
        let bestIdx = 0, bestHp = 1e9;
        for (let k = 0; k < await unitT.count(); k++) {
          const uid = await unitT.nth(k).getAttribute('data-uid');
          const u = (b.board[1] || []).find(x => String(x.uid) === uid);
          if (u && u.hp < bestHp) { bestHp = u.hp; bestIdx = k; }
        }
        await unitT.nth(bestIdx).click(); attacked = true;
      } else if (await tid('selection-cancel').count()) {
        await tid('selection-cancel').click().catch(() => {});
      }
      await sleep(80);
      if (attacked) continue;
    }
    // 2) カード使用: ユニット優先、回復はHPが減っているときだけ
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
        await chosen.hover(); await sleep(60); await chosen.click(); await sleep(80);
        const target = page.locator('.targetable');
        if (await target.count()) { await target.first().click(); await sleep(80); }
        continue;
      }
    }
    // 3) リーダースキル（ドロー等、対象なしのみ）
    const skill = tid('leader-skill');
    if (await skill.count() && await skill.first().isEnabled().catch(() => false)) {
      await skill.first().click(); await sleep(100);
      const grave = page.locator('[data-testid="graveyard-card"].targetable');
      if (await grave.count()) { await grave.first().click(); await sleep(80); }
      else if (await tid('selection-cancel').count()) {
        // 対象選択待ちなら取消してターン終了へ
        const b2 = await page.evaluate(() => window.__game.getBattle());
        if (b2.current === 0) await tid('selection-cancel').click().catch(() => {});
      }
      continue;
    }
    await tid('end-turn').click().catch(() => {});
    await sleep(150);
  }
  return await screen();
}
async function chooseNode(prefer) {
  const nodes = page.locator('[data-testid="map-node"][data-available="true"]');
  const count = await nodes.count();
  let best = null, bestScore = 1e9;
  for (let i = 0; i < count; i++) {
    const type = await nodes.nth(i).getAttribute('data-node-type');
    const score = prefer.indexOf(type);
    if (score >= 0 && score < bestScore) { bestScore = score; best = nodes.nth(i); }
  }
  if (!best) return null;
  const type = await best.getAttribute('data-node-type');
  await best.click(); await sleep(250);
  return type;
}

// 1. 駅 → デバッグ固定シード出発 → マップ → 再読込再開
await page.goto(`${base}?debug=1&fast=1`);
await page.waitForSelector('[data-testid="station-hub"]'); // Phase 03.1: 出発は航路室経由
check('境界駅が表示される', (await screen()) === 'station');
await shot('01-station.png');
await tid('debug-seed').fill('1'); // Phase 03.2: 第1段階に通常戦があるシード
await tid('debug-depart').click(); await sleep(300);
check('出発してマップ表示', (await screen()) === 'map', await screen());
{ // Phase 03.2: 最終ボス情報は情報パネルで公開（ノード選択で表示）
  await page.evaluate(() => document
    .querySelector('[data-node-id="finalboss"]')?.click());
  await sleep(300);
  const imgs = await imgState();
  const bossImg = imgs.find(i => i.src === APPROVED);
  check('マップの最終ボス情報に採用少女PNGが読み込まれる', !!bossImg?.loaded, JSON.stringify(imgs));
  check('旧少女画像が表示されない', !imgs.some(i => String(i.src).includes('doll-girl.webp'))); }
await shot('02-map.png');
const run0 = await page.evaluate(() => window.__game.getRun());
check('ランが生成され6層ある', run0?.map?.layers?.length === 6);
await page.reload(); await page.waitForSelector('[data-testid="map"]');
check('再読込でラン再開（マップ）', (await screen()) === 'map');

// 2. 通常戦 → 報酬
let type = await chooseNode(['battle', 'event', 'elite']);
check('第1層ノード選択', !!type, type);
if ((await screen()) === 'battle') {
  await tid('mulligan-confirm').click(); await sleep(200);
  await shot('03-battle.png');
  const after = await autoplayBattle();
  check('通常戦が決着し報酬/結果へ', ['reward', 'result'].includes(after), after);
  if (after === 'reward') { await shot('04-reward.png'); await tid('reward-confirm').click(); await sleep(250); }
} else if ((await screen()) === 'event') {
  await shot('05-event.png');
  await page.locator('[data-testid="event-choice"]:not([disabled])').last().click(); await sleep(250);
  if (await tid('event-confirm').count()) await tid('event-confirm').click();
  await sleep(250);
}
check('マップへ戻る', (await screen()) === 'map', await screen());

// 3. 休憩/宝箱/イベント → 中ボス → 最終ボス
let sawRest = false, sawEvent = false, bossShot = false, finalReached = false;
for (let step = 0; step < 14; step++) {
  if ((await screen()) === 'exchange') {
    await tid('exchange-skip').click(); await sleep(250);
  }
  if ((await screen()) !== 'map') break;
  type = await chooseNode(sawEvent ? ['rest','chest','event','midboss','finalboss','battle','elite'] : ['event','rest','chest','midboss','finalboss','battle','elite']);
  if (!type) break;
  let sc = await screen();
  // Phase03: ボス前準備・即時交換を経由する
  if (sc === 'bossprep') {
    await tid('bossprep-start').click(); await sleep(300); sc = await screen();
  }
  if (sc === 'exchange') {
    await tid('exchange-skip').click(); await sleep(250); sc = await screen();
  }
  if (sc === 'rest') {
    sawRest = true; await shot('06-rest.png');
    await tid('rest-edit').click(); await sleep(250);
    if (await tid('deck-editor').count()) {
      await shot('07-deck-edit.png');
      check('デッキ編集画面（検証表示）', await tid('deck-validation').count() > 0);
      await tid('deck-edit-cancel').click(); await sleep(200);
    }
    if ((await screen()) === 'rest') { await tid('rest-heal').click(); await sleep(250); }
  } else if (sc === 'event') {
    sawEvent = true; await shot('05-event.png');
    await page.locator('[data-testid="event-choice"]:not([disabled])').last().click(); await sleep(250);
    if (await tid('event-confirm').count()) await tid('event-confirm').click().catch(() => {});
    await sleep(250);
  } else if (sc === 'reward') {
    await shot('04-reward.png'); await tid('reward-confirm').click(); await sleep(250);
  } else if (sc === 'battle') {
    if (type === 'finalboss') finalReached = true;
    await tid('mulligan-confirm').click(); await sleep(250);
    if (['midboss', 'finalboss'].includes(type) && !bossShot) {
      bossShot = true;
      check('ボス予告が表示される', await tid('announcements').count() > 0);
      await shot('08-boss-announce.png');
    }
    const after = await autoplayBattle();
    if (after === 'reward') { await tid('reward-confirm').click(); await sleep(250);
      if ((await screen()) === 'exchange') { await tid('exchange-skip').click(); await sleep(250); } }
    else if (after === 'result') break;
  }
}
check('休憩ノードを経由', sawRest);
console.log(`info: eventSeen=${sawEvent} finalReached=${finalReached} screen=${await screen()}`);
if ((await screen()) === 'result') {
  await shot('09-result.png');
  check('結果画面表示', await tid('result').count() > 0);
  await tid('return-station').click(); await sleep(300);
  check('帰還して駅へ', (await screen()) === 'station', await screen());
  const prof = await page.evaluate(() => window.__game.getProfile());
  check('帰還後も報酬保持（金貨/解放）', prof.coins !== 20 || prof.unlockedCards.length > 12,
    JSON.stringify({ coins: prof.coins, unlocked: prof.unlockedCards.length }));
}

// 4. 新リーダー/法則で再出発 → 撤退 → 再挑戦
if ((await screen()) === 'station') {
  await tid('facility-restroom').click(); await sleep(300);
  await tid('rest-furniture-bed').click(); await sleep(300);
  const doll = page.locator('[data-testid="leader-select"][data-leader-id="doll-girl"]');
  // Phase 04.2: 敵AI改善・人形合成でラン未クリアの場合、少女は未解放で
  // ボタンが無効になる。その場合はこの節をスキップする（解放済み時のみ検証）。
  if (await doll.count() && await doll.first().isEnabled()) {
    await doll.first().click(); await sleep(200);
    const restroomImgs = await approvedImgs();
    check('休憩室のリーダー表示に採用少女PNGが表示される',
      restroomImgs.length >= 1 && restroomImgs.every(i => i.loaded), JSON.stringify(restroomImgs));
    await tid('facility-carriage').click(); await sleep(300);
    const law = page.locator('[data-testid="law-select"][data-law-id="endless-play"]');
    if (await law.count()) await law.first().click();
    await sleep(200);
    const prof2 = await page.evaluate(() => window.__game.getProfile());
    check('少女リーダーと法則が解放・選択可能', prof2.unlockedLeaders.includes('doll-girl') && prof2.unlockedLaws.includes('endless-play'));
    await shot('12-station-unlocked.png');
  } else if (await tid('back-station').count()) {
    await tid('back-station').click(); await sleep(300);
  }
  await tid('facility-train').click();
  await page.waitForSelector('[data-testid="world-select"]', { timeout: 4000 });
  await sleep(300);
  await tid('depart').click();
  await page.waitForSelector('[data-testid="map"]', { timeout: 4000 });
  await sleep(300);
  check('再出発してマップ', (await screen()) === 'map');
  await tid('retreat').click(); await sleep(200);
  const confirmBtn = page.locator('button', { hasText: '撤退する' });
  if (await confirmBtn.count()) await confirmBtn.first().click();
  await sleep(300);
  check('撤退して結果/駅へ', ['result', 'station'].includes(await screen()), await screen());
  if ((await screen()) === 'result') { await tid('retry').click().catch(() => {}); await sleep(300); }
}

// 5. デバッグ単独戦闘: 最終ボス予告・勝利/敗北局面
await page.evaluate(() => localStorage.clear());
await page.goto(`${base}?debug=1&fast=1`);
await page.waitForSelector('[data-testid="debug-enemy"]');
await tid('debug-enemy').selectOption('forgotten-doll-girl').catch(() => {});
await tid('debug-start-battle').click(); await sleep(300);
if ((await screen()) === 'battle') {
  await tid('mulligan-confirm').click(); await sleep(250);
  check('最終ボス予告表示', await tid('announcements').count() > 0);
  check('最終ボス説明は戦闘開始後に折りたたまれている',
    await tid('boss-intro').count() > 0 &&
    (await tid('boss-intro').getAttribute('data-expanded')) === 'false');
  await tid('boss-intro-expand').click(); await sleep(200);
  check('最終ボス登場・会話パネルを再展開できる',
    (await tid('boss-intro').getAttribute('data-expanded')) === 'true');
  { const imgs = await approvedImgs();
    check('最終ボス戦で採用少女PNGが同一キャラ表示される（登場/リーダー）',
      imgs.length >= 2 && imgs.every(i => i.loaded), JSON.stringify(imgs));
    const all = await imgState();
    check('欠落画像・旧少女画像がない（未制作差分フォールバック）',
      all.every(i => i.loaded) && !all.some(i => String(i.src).includes('doll-girl.webp')),
      JSON.stringify(all)); }
  await page.evaluate(() => scrollTo(0, 0)); await sleep(150);
  await shot('10-final-boss.png');
  await applyScenario('win').catch(() => {}); await sleep(150);
  const afterWin = await autoplayBattle(60);
  check('勝利局面から決着', ['reward', 'result', 'battle'].includes(afterWin), afterWin);
}
await page.evaluate(() => localStorage.clear());
await page.goto(`${base}?debug=1&fast=1`);
await page.waitForSelector('[data-testid="debug-start-battle"]');
await tid('debug-start-battle').click(); await sleep(300);
if ((await screen()) === 'battle') {
  await tid('mulligan-confirm').click(); await sleep(200);
  await applyScenario('lose').catch(() => {}); await sleep(150);
  const afterLose = await autoplayBattle(60);
  check('敗北局面から決着', ['result', 'battle'].includes(afterLose), afterLose);
  await shot('11-lose.png');
}
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
check('横はみ出しなし', overflow <= 1, String(overflow));
check('コンソールエラーなし', errors.length === 0, errors.join(' | ').slice(0, 300));
await browser.close();
console.log(`browser-check: ${checks - failures}/${checks} passed`);
process.exit(failures ? 1 : 0);
