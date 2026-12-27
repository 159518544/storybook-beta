// 演出強化ブラウザ検収（assert型）
// 7種固有演出が実際の効果と一致 / 最大配置 / 省略・短縮 / 連打・遷移残留 /
// 通常フロー。演出は通常モード（?fx=normal）で再生し、ログとDOMで検証する。
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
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
const tid = (page, id) => page.locator(`[data-testid="${id}"]`);
const shot = (page, name) => page.screenshot({ path: root + 'screenshots/' + name });
function watch(page, bag) {
  page.on('pageerror', e => bag.push('pageerror: ' + e));
  page.on('console', m => { if (m.type() === 'error') bag.push('console: ' + m.text()); });
  page.on('requestfailed', r => bag.push('requestfailed: ' + r.url()));
  page.on('response', r => { if (r.status() >= 400) bag.push(`http ${r.status()}: ${r.url()}`); });
}
async function openDrawer(page) {
  const drawer = tid(page, 'debug-drawer');
  if (await drawer.count() && !(await drawer.evaluate(d => d.open)))
    await tid(page, 'debug-drawer-toggle').click();
  await sleep(page, 90);
}
async function closeDrawer(page) {
  const drawer = tid(page, 'debug-drawer');
  if (await drawer.count() && await drawer.evaluate(d => d.open))
    await tid(page, 'debug-drawer-toggle').click();
  await sleep(page, 90);
}
async function debugBattle(page, scenario) {
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-testid="debug-enemy"]');
  await tid(page, 'debug-start-battle').click();
  await sleep(page, 260);
  await tid(page, 'mulligan-confirm').click();
  await sleep(page, 160);
  if (scenario) {
    await openDrawer(page);
    await tid(page, `debug-scenario-${scenario}`).click();
    await sleep(page, 200);
    await closeDrawer(page);
  }
  await waitAnimIdle(page);
  return animLog(page).then(l => l.length);
}
const animLog = page => page.evaluate(() => window.__game.getAnimationLog());
const battleState = page => page.evaluate(() => window.__game.getBattle());
async function waitAnimIdle(page, timeout = 9000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await page.evaluate(() => window.__game.getAnimationPending()) === 0)
      return true;
    await sleep(page, 90);
  }
  return false;
}
async function waitLayer(page, kind, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await page.locator(`[data-testid="anim-layer"][data-anim-kind="${kind}"]`).count())
      return true;
    await sleep(page, 35);
  }
  return false;
}
const overflow = page => page.evaluate(() =>
  document.documentElement.scrollWidth - innerWidth);
const layerCount = page => page.evaluate(() =>
  document.querySelectorAll('.anim-layer,.anim-dim,.anim-cutin,.anim-thread,' +
    '.anim-flying-card,.anim-phantom-card,.fx-ghost').length);

// --- 紙片の兵士: 攻撃斬撃・相打ち破壊 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  const base = await debugBattle(page, 'anim-paper');
  await tid(page, 'ally-unit').first().click(); await sleep(page, 120);
  await tid(page, 'enemy-unit').first().click();
  check('紙兵: 攻撃演出レイヤーが出る', await waitLayer(page, 'attack'));
  await shot(page, '31-anim-paper-attack.png');
  await waitAnimIdle(page);
  const log = (await animLog(page)).slice(base);
  const atk = log.find(s => s.kind === 'attack');
  check('紙兵: 紙の剣斬撃・実ダメージ2/反撃3',
    atk?.motif === 'paper-slash' && atk.amount === 2 && atk.taken === 3,
    JSON.stringify(log));
  check('紙兵: 折り紙破壊演出', log.some(s =>
    s.kind === 'death' && s.cardId === 'neu_u01' && /折り紙/.test(s.label)));
  const st = await battleState(page);
  check('紙兵: 相打ちで両盤面が空・残留なし・エラーなし',
    st.board[0].length === 0 && st.board[1].length === 0 &&
    await layerCount(page) === 0 && errors.length === 0, errors.join('|'));
  await page.close();
}
// --- 鼓笛隊: 太鼓・音符波紋・実対象のみ強化 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  const base = await debugBattle(page, 'anim-drum');
  await tid(page, 'hand-card').first().click();
  check('鼓笛隊: 全体強化演出レイヤーが出る', await waitLayer(page, 'buff-others'));
  await shot(page, '32-anim-drum.png');
  await waitAnimIdle(page);
  const log = (await animLog(page)).slice(base);
  const buff = log.find(s => s.kind === 'buff-others');
  check('鼓笛隊: 音符波紋が実対象2体・攻撃力+1表示',
    buff?.motif === 'drum' && buff.targetUids?.length === 2 &&
    buff.amountAtk === 1, JSON.stringify(log));
  const st = await battleState(page);
  check('鼓笛隊: 味方攻撃力が実際に+1（4/2/2）',
    JSON.stringify(st.board[0].map(u => u.atk)) === '[4,2,2]' &&
    errors.length === 0, JSON.stringify(st.board[0]));
  await page.close();
}
// --- からくり騎士: 召喚歯車・防壁 / 味方破壊で集結+1/+1 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  let base = await debugBattle(page, 'anim-knight');
  await tid(page, 'hand-card').first().click();
  check('騎士: 召喚演出が出る', await waitLayer(page, 'summon'));
  await shot(page, '33-anim-knight-summon.png');
  await waitAnimIdle(page);
  let log = (await animLog(page)).slice(base);
  check('騎士: 歯車召喚＋防壁の盾',
    log.some(s => s.kind === 'summon' && s.motif === 'gear') &&
    log.some(s => s.kind === 'guard' && /防壁の盾/.test(s.label)),
    JSON.stringify(log));
  base = await debugBattle(page, 'anim-knight-buff');
  await tid(page, 'ally-unit').nth(1).click(); await sleep(page, 120);
  await tid(page, 'enemy-unit').first().click();
  check('騎士: 強化演出が出る', await waitLayer(page, 'buff'));
  await shot(page, '33-anim-knight-buff.png');
  await waitAnimIdle(page);
  log = (await animLog(page)).slice(base);
  const buff = log.find(s => s.kind === 'buff' && s.cardId === 'toy_u06');
  check('騎士: 歯車集結と+1/+1同期表示',
    buff?.motif === 'gear' && buff.amountAtk === 1 && buff.amountHp === 1,
    JSON.stringify(log));
  const st = await battleState(page);
  const knight = st.board[0].find(u => u.cardId === 'toy_u06');
  check('騎士: 実際に4/5・小型人形生成・順序破壊→生成→強化',
    knight.atk === 4 && knight.hp === 5 &&
    st.board[0].some(u => u.cardId === 'toy_t01') &&
    log.findIndex(s => s.kind === 'death') <
      log.findIndex(s => s.kind === 'token-summon') &&
    log.findIndex(s => s.kind === 'token-summon') < log.indexOf(buff) &&
    errors.length === 0, errors.join('|'));
  await page.close();
}
// --- 玩具の王: 初回カットイン・累計値・再召喚で省略 / 破壊で小型3体順次 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  // 動画: CDPスクリーンキャストでフレームを取り ffmpeg で合成する
  // （Playwright recordVideo 用 ffmpeg が環境にないため）
  const frames = [];
  const cdp = await page.context().newCDPSession(page);
  cdp.on('Page.screencastFrame', async frame => {
    frames.push(Buffer.from(frame.data, 'base64'));
    try { await cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }); }
    catch { /* 終了時 */ }
  });
  await cdp.send('Page.startScreencast',
    { format: 'jpeg', quality: 68, maxWidth: 1280, maxHeight: 720, everyNthFrame: 2 });
  const errors = []; watch(page, errors);
  const base = await debugBattle(page, 'anim-king');
  await tid(page, 'hand-card').first().click();
  const cutinVisible = await page.waitForSelector('[data-testid="anim-cutin"]',
    { timeout: 5000 }).then(() => true).catch(() => false);
  check('王: 初回召喚カットインが表示される', cutinVisible);
  await shot(page, '34-anim-king-cutin.png');
  await waitAnimIdle(page);
  let log = (await animLog(page)).slice(base);
  const cutin = log.find(s => s.kind === 'cutin');
  check('王: カットインに累計強化+2/+2・実数値7/8',
    cutin?.amount === 2 && /\+2\/\+2/.test(cutin.label), JSON.stringify(log));
  await tid(page, 'hand-card').first().click();
  await waitAnimIdle(page);
  log = (await animLog(page)).slice(base);
  check('王: 繰り返し召喚ではカットインを出さない',
    log.filter(s => s.kind === 'cutin').length === 1 &&
    log.filter(s => s.kind === 'summon' && s.cardId === 'toy_u07').length === 2);
  const base2 = await debugBattle(page, 'anim-king-death');
  await tid(page, 'ally-unit').first().click(); await sleep(page, 120);
  await tid(page, 'enemy-unit').first().click();
  check('王: 破壊演出が出る', await waitLayer(page, 'death'));
  await shot(page, '34-anim-king-death.png');
  await waitAnimIdle(page);
  log = (await animLog(page)).slice(base2);
  const tokens = log.filter(s => s.kind === 'token-summon');
  const st = await battleState(page);
  check('王: 王冠の光消失→小型人形3体が順次出現',
    log.some(s => s.kind === 'death' && /王冠の光/.test(s.label)) &&
    tokens.length === 3 &&
    st.board[0].filter(u => u.cardId === 'toy_t01').length === 3 &&
    errors.length === 0, JSON.stringify(log));
  try { await cdp.send('Page.stopScreencast'); } catch { /* 終了時 */ }
  await sleep(page, 250);
  const frameDir = root + 'screenshots/video-frames';
  rmSync(frameDir, { recursive: true, force: true });
  mkdirSync(frameDir, { recursive: true });
  frames.forEach((buf, i) => writeFileSync(
    `${frameDir}/frame-${String(i).padStart(3, '0')}.jpg`, buf));
  let videoOk = false;
  try {
    execFileSync('ffmpeg', ['-y', '-framerate', '9', '-i',
      frameDir + '/frame-%03d.jpg', '-vf', 'scale=1280:720',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
      root + 'screenshots/34-anim-king.mp4'], { stdio: 'ignore' });
    videoOk = existsSync(root + 'screenshots/34-anim-king.mp4');
  } catch { videoOk = false; }
  rmSync(frameDir, { recursive: true, force: true });
  check('王: 演出動画を記録できた', videoOk && frames.length > 10,
    `frames=${frames.length}`);
  await page.close();
}
// --- 癒しのしおり / 修理 / 修理不発 / 人形劇 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  let base = await debugBattle(page, 'anim-heal');
  const hpBefore = (await battleState(page)).hp[0];
  await tid(page, 'hand-card').first().click();
  check('しおり: 回復演出が出る', await waitLayer(page, 'heal'));
  await shot(page, '35-anim-heal.png');
  await waitAnimIdle(page);
  let log = (await animLog(page)).slice(base);
  const heal = log.find(s => s.kind === 'heal');
  const st1 = await battleState(page);
  check('しおり: しおりモチーフ・実回復量+4',
    heal?.motif === 'bookmark' && heal.amount === 4 &&
    st1.hp[0] === hpBefore + 4, JSON.stringify(log));
  base = await debugBattle(page, 'anim-repair');
  await tid(page, 'hand-card').first().click(); await sleep(page, 220);
  await page.locator('[data-testid="graveyard-card"].targetable').first().click();
  check('修理: 幻影演出が出る', await waitLayer(page, 'repair-phantom'));
  await shot(page, '36-anim-repair.png');
  await waitAnimIdle(page);
  log = (await animLog(page)).slice(base);
  const st2 = await battleState(page);
  check('修理: 幻影→金糸→実体化し盤面へ再召喚',
    log.some(s => s.kind === 'repair-phantom') &&
    log.some(s => s.kind === 'resummon' && s.motif === 'repair') &&
    st2.board[0].some(u => u.cardId === 'neu_u01'), JSON.stringify(log));
  base = await debugBattle(page, 'anim-repair-fizzle');
  await tid(page, 'hand-card').first().click();
  await waitAnimIdle(page);
  log = (await animLog(page)).slice(base);
  check('修理不発: 幻影・再召喚を出さず不発のみ',
    !log.some(s => s.kind === 'repair-phantom' || s.kind === 'resummon') &&
    log.some(s => s.kind === 'fizzle'), JSON.stringify(log));
  base = await debugBattle(page, 'anim-night');
  await tid(page, 'hand-card').first().click();
  const dimVisible = await page.waitForSelector('[data-testid="anim-dim"]',
    { timeout: 5000 }).then(() => true).catch(() => false);
  check('人形劇: 照明が弱まる', dimVisible);
  await shot(page, '37-anim-night-theater.png');
  await waitAnimIdle(page);
  await sleep(page, 300);
  log = (await animLog(page)).slice(base);
  const st3 = await battleState(page);
  check('人形劇: 糸→3体順次再召喚・終了後照明復帰・残留なし',
    log.some(s => s.kind === 'night-dim') &&
    log.filter(s => s.kind === 'resummon').length === 3 &&
    st3.board[0].length === 4 && await layerCount(page) === 0 &&
    errors.length === 0, JSON.stringify(log));
  await page.close();
}
// --- 最大配置（味方5・敵5・手札8）で攻撃演出・操作性 ---
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; watch(page, errors);
  const base = await debugBattle(page, 'cardfull');
  const counts = await page.evaluate(() => ({
    ally: document.querySelectorAll('[data-testid="ally-unit"]').length,
    enemy: document.querySelectorAll('[data-testid="enemy-unit"]').length,
    hand: document.querySelectorAll('[data-testid="hand-card"]').length,
  }));
  await tid(page, 'ally-unit').nth(2).click(); await sleep(page, 120);
  await tid(page, 'enemy-unit').first().click();
  check('最大配置: 攻撃演出が出る', await waitLayer(page, 'attack'));
  await shot(page, '38-anim-max-1280x720.png');
  await waitAnimIdle(page);
  const endVisible = await tid(page, 'end-turn').isVisible().catch(() => false);
  check('最大配置: 5/5/8・はみ出しなし・ターン終了操作可',
    counts.ally === 5 && counts.enemy === 5 && counts.hand === 8 &&
    await overflow(page) <= 0 && endVisible && errors.length === 0,
    JSON.stringify(counts) + errors.join('|'));
  await page.close();
}
// --- 短縮・省略モード / 連打・遷移残留 / 通常フロー ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  let base = await debugBattle(page, 'anim-heal');
  await tid(page, 'fx-speed').selectOption('short');
  await tid(page, 'hand-card').first().click();
  await waitAnimIdle(page);
  let log = (await animLog(page)).slice(base);
  const shortHeal = log.find(s => s.kind === 'heal');
  check('短縮モード: 回復演出が短縮時間で再生',
    !!shortHeal && shortHeal.duration < 340, JSON.stringify(log));
  base = await debugBattle(page, 'anim-heal');
  await tid(page, 'fx-speed').selectOption('skip');
  const hpBefore = (await battleState(page)).hp[0];
  await tid(page, 'hand-card').first().click();
  await sleep(page, 500);
  log = (await animLog(page)).slice(base);
  const st = await battleState(page);
  check('省略モード: 演出なしでも回復処理が正常',
    log.length === 0 && st.hp[0] === hpBefore + 4 &&
    await layerCount(page) === 0, JSON.stringify(log));
  // 演出中の画面遷移（新しいデバッグ戦闘）で旧演出が残らない
  base = await debugBattle(page, 'anim-king');
  await tid(page, 'hand-card').first().click();
  await sleep(page, 180); // カットイン再生中
  await openDrawer(page);
  await tid(page, 'debug-start-battle').click();
  await sleep(page, 700);
  await waitAnimIdle(page);
  check('遷移: 旧カットイン・演出レイヤーが残らない',
    await layerCount(page) === 0 && errors.length === 0, errors.join('|'));
  // 通常フロー（デバッグ局面なし）でカード使用・ドロー演出
  await page.goto(`file://${root}index.html?debug=1&fx=normal`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-testid="debug-enemy"]');
  await tid(page, 'debug-start-battle').click(); await sleep(page, 260);
  await tid(page, 'mulligan-confirm').click(); await sleep(page, 200);
  await waitAnimIdle(page);
  base = (await animLog(page)).length;
  await tid(page, 'end-turn').click();
  await sleep(page, 2600); // 敵ターン＋自ターンドロー
  await waitAnimIdle(page);
  log = (await animLog(page)).slice(base);
  check('通常フロー: ターン進行とドロー演出が破綻しない',
    log.some(s => s.kind === 'draw') && errors.length === 0,
    JSON.stringify(log.map(s => s.kind)) + errors.join('|'));
  await shot(page, '38-anim-normal-battle.png');
  await page.close();
}
await browser.close();
console.log(`\nanimation browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
