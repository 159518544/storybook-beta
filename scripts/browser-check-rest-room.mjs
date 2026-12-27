// 旅人の休憩室（Phase 03.3D 正式UI）実ブラウザ検証（assert型）
// 家具選択・リーダー切替と小物・育成4方式・プレビュー無消費・二重消費防止・
// 衣装（メイド仮衣装含む）試着/確定/キャンセル・未解放拒否・鑑賞・会話・
// 再読み込み復元・2解像度・演出省略・戦闘反映
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  createProfile, serializeProfile, grantCards, recordLibraryEncounter,
  selectProfileLeader, queueConversation,
} from '../src/run/run.js';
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
  await tid('rest-room-stage').scrollIntoViewIfNeeded();
  await sleep(350);
  await tid('rest-room-stage').screenshot({ path: root + 'screenshots/' + name });
};
const profile = () => page.evaluate(() => window.__game.getProfile());

function richProfile() {
  const dev = createProfile();
  grantCards(dev, ['toy_u01', 'toy_u02', 'toy_u03', 'toy_u04', 'toy_u05',
    'toy_u06', 'toy_u07', 'toy_s01', 'toy_s02', 'toy_s03']);
  dev.flags.midbossFirst = true;
  recordLibraryEncounter(dev, 'plush-guardian');
  grantCards(dev, ['toy_u08']);
  dev.unlockedLeaders.push('doll-girl');
  dev.unlockedLaws.push('endless-play');
  dev.flags.finalbossFirst = true;
  dev.flags.upperCountry = true;
  dev.countryProgress.toy.normal.clears = 1;
  dev.countryProgress.toy.normal.firstClear = true;
  recordLibraryEncounter(dev, 'forgotten-doll-girl');
  selectProfileLeader(dev, 'traveler');
  dev.memoryFragments = 60;
  queueConversation(dev, 'return-clear', 'traveler');
  return dev;
}
async function loadProfile(query = '?fx=normal') {
  await page.goto(base + query);
  await page.evaluate(json => {
    localStorage.setItem('storybook-phase02-profile', json);
    localStorage.removeItem('storybook-phase02-run');
    localStorage.removeItem('storybook-phase03-checkpoint'); // 03.3F: 旧形式読込を再現
  }, serializeProfile(richProfile()));
  await page.reload();
  await page.waitForSelector('[data-testid="station-hub"]');
  await sleep(400);
  await tid('facility-restroom').click();
  await page.waitForSelector('[data-testid="rest-room-stage"]');
  await sleep(600);
  await tid('rest-room-stage').scrollIntoViewIfNeeded();
}

// A) 初期表示・配置・小物
await loadProfile();
check('個室背景1672x941とリーダー表示', await page.evaluate(() => {
  const bg = document.querySelector('[data-testid="rest-room-bg"]');
  return bg.complete && bg.naturalWidth === 1672 &&
    document.querySelector('[data-testid="rest-status"]')
      .textContent.includes('絵本の旅人');
}));
check('旅人の固有小物4点と記憶の宝箱が表示',
  await tid('rest-prop').count() === 4 &&
  await tid('rest-props').getAttribute('data-leader-id') === 'traveler' &&
  await tid('rest-memory-chest').count() === 1);
check('家具4領域（ベッド/宝箱/クローゼット/鏡）',
  await page.locator('[data-testid^="rest-furniture-"]').count() === 4);
check('立ち絵が画面内に収まり家具と重ならない', await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="rest-room-stage"]')
    .getBoundingClientRect();
  const img = document.querySelector('[data-testid="rest-leader-img"]')
    .getBoundingClientRect();
  return img.top >= stage.top && img.bottom <= stage.bottom + 2 &&
    img.left > stage.left + stage.width * 0.3 &&
    img.right < stage.left + stage.width * 0.72;
}));
check('戻るは左下', await page.evaluate(() => {
  const stage = document.querySelector('[data-testid="rest-room-stage"]')
    .getBoundingClientRect();
  const back = document.querySelector('[data-testid="back-station"]')
    .getBoundingClientRect();
  return back.left - stage.left < stage.width * 0.12 &&
    stage.bottom - back.bottom < stage.height * 0.12;
}));
await shot('107-rest-room-traveler.png');

// B) 会話（帰還後pending優先→通常・連続回避・閉じる）
await tid('rest-leader-standee').click(); await sleep(300);
check('帰還後の状況別会話が表示される',
  await tid('rest-conversation').getAttribute('data-trigger') === 'return-clear');
const firstLine = await tid('rest-conversation').getAttribute('data-line-id');
await tid('rest-conversation').click(); await sleep(200);
check('会話をクリックで閉じられる', await tid('rest-conversation').count() === 0);
await tid('rest-leader-standee').click(); await sleep(300);
check('次の会話は未閲覧の攻略後会話で直前と異なる',
  await tid('rest-conversation').getAttribute('data-trigger') === 'country-clear' &&
  await tid('rest-conversation').getAttribute('data-line-id') !== firstLine);
await tid('rest-conversation').click(); await sleep(200);

// C) 育成（宝箱→プレビュー無消費→1個→目標Lv→最大・二重消費防止）
await tid('rest-memory-chest').click(); await sleep(300);
check('宝箱で育成画面が開き素材は減らない',
  await tid('rest-growth-panel').count() === 1 &&
  (await profile()).memoryFragments === 60);
check('育成情報に次Lv・次の性能成長Lv・所持数が表示',
  (await tid('rest-growth-panel').innerText()).includes('次に性能が成長するLv') &&
  (await tid('rest-growth-preview').innerText()).includes('所持 60'));
await shot('108-rest-room-growth.png');
await tid('memory-use').click(); await sleep(300);
check('演出中はボタン無効化（二重消費防止）',
  await tid('memory-use').isDisabled());
await tid('memory-use').click({ force: true }).catch(() => {});
await sleep(1600);
let p = await profile();
check('記憶の欠片1個でEXP+10・二重消費なし',
  p.memoryFragments === 59 && p.leaderProgress.traveler.exp === 10,
  JSON.stringify({ m: p.memoryFragments, exp: p.leaderProgress.traveler.exp }));
await tid('rest-memory-mode-target').click(); await sleep(200);
for (let i = 0; i < 8; i++) { await tid('rest-target-plus').click(); await sleep(60); }
check('目標Lv10のプレビューが必要個数を表示',
  (await tid('rest-growth-preview').getAttribute('data-plan-to-level')) === '10');
await tid('memory-use').click(); await sleep(1700);
p = await profile();
check('目標Lvまで一括育成（Lv10・欠片43個消費）',
  p.leaderProgress.traveler.exp === 440 && p.memoryFragments === 59 - 43,
  JSON.stringify({ m: p.memoryFragments, exp: p.leaderProgress.traveler.exp }));
check('Lv10到達で成長段階会話がキューされる',
  p.restRoom.conversation.pending.some(e => e.trigger === 'level-milestone'));
await tid('rest-panel-close').click(); await sleep(200);

// D) リーダー切替と小物・少女の個室
await tid('rest-furniture-bed').click(); await sleep(300);
check('ベッドでリーダー一覧（2人）', await tid('restroom-leader').count() === 2);
await page.locator('[data-testid="leader-select"][data-leader-id="doll-girl"]')
  .click();
await sleep(500);
check('少女へ切替で立ち絵と小物が同時に変わる',
  await tid('rest-room-stage').getAttribute('data-leader-id') === 'doll-girl' &&
  await tid('rest-props').getAttribute('data-leader-id') === 'doll-girl' &&
  await tid('rest-prop').count() === 4 &&
  (await profile()).leaderId === 'doll-girl');
await shot('109-rest-room-doll-girl.png');

// E) 衣装（クローゼット→試着→キャンセル→メイド確定→未解放拒否）
await tid('rest-furniture-closet').click(); await sleep(350);
check('衣装コレクションに初期・メイド（仮）・未解放が並ぶ',
  await tid('outfit-select').count() === 11 && // Phase 44 新規7種含む
  (await tid('rest-costume-panel').innerText()).includes('メイド衣装（仮）'));
await page.locator('[data-testid="outfit-select"][data-outfit-id="doll-girl-maid"]')
  .click();
await sleep(300);
check('試着プレビューでは恒久セーブが変わらない',
  await tid('rest-costume-mirror').getAttribute('data-outfit-id') === 'doll-girl-maid' &&
  (await profile()).selectedOutfit['doll-girl'] === 'doll-girl-default');
await shot('110-rest-room-costume-maid.png');
await tid('outfit-cancel').click(); await sleep(250);
check('キャンセルで元の衣装に戻る',
  await tid('rest-costume-mirror').getAttribute('data-outfit-id') === 'doll-girl-default');
await page.locator('[data-testid="outfit-select"][data-outfit-id="doll-girl-hard"]')
  .click();
await sleep(250);
check('未解放衣装は使用拒否（シルエット＋条件表示）',
  (await profile()).selectedOutfit['doll-girl'] === 'doll-girl-default' &&
  (await tid('rest-message').innerText()).includes('未解放'));
await page.locator('[data-testid="outfit-select"][data-outfit-id="doll-girl-maid"]')
  .click();
await sleep(250);
await tid('outfit-confirm').click(); await sleep(1100);
p = await profile();
check('メイド衣装を確定でき立ち絵に反映',
  p.selectedOutfit['doll-girl'] === 'doll-girl-maid' &&
  await tid('rest-leader-standee').getAttribute('data-outfit-id') === 'doll-girl-maid' &&
  (await tid('rest-leader-img').getAttribute('src')).includes('doll_girl_maid'));
await tid('rest-panel-close').click(); await sleep(250);
await shot('111-rest-room-maid.png');

// F) 鑑賞（鏡→拡大縮小・衣装一時切替・UI非表示・戻る）
await tid('rest-furniture-mirror').click(); await sleep(350);
check('鑑賞モードで全身表示',
  await tid('rest-appreciate').count() === 1 &&
  await tid('rest-appreciate-img').count() === 1);
await tid('rest-zoom-in').click(); await sleep(200);
check('拡大できる', (await tid('rest-zoom-value').innerText()) === '120%');
await page.locator('[data-testid="rest-appreciate-outfit"][data-outfit-id="doll-girl-default"]')
  .click();
await sleep(250);
check('鑑賞中の一時切替は選択衣装を変えない',
  (await profile()).selectedOutfit['doll-girl'] === 'doll-girl-maid');
await shot('112-rest-room-appreciate.png');
await tid('rest-ui-toggle').click(); await sleep(200);
check('UI非表示にできる', await tid('rest-ui-show').count() === 1);
await tid('rest-ui-show').click(); await sleep(200);
await tid('rest-appreciate-back').click(); await sleep(250);
check('通常画面へ戻れる', await tid('rest-appreciate').count() === 0);

// G) 再読み込み復元・編成室/戦闘への衣装反映
await page.reload();
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(400);
p = await profile();
check('再読み込み後も衣装・育成・会話記録が復元',
  p.selectedOutfit['doll-girl'] === 'doll-girl-maid' &&
  p.leaderProgress.traveler.exp === 440 &&
  p.restRoom.conversation.seen.length >= 2);
await tid('facility-carriage').click(); await sleep(600);
check('編成室の立ち絵にもメイド衣装が反映',
  (await tid('deck-leader-portrait').getAttribute('src'))
    .includes('doll_girl_maid'));
await tid('back-station').click(); await sleep(400);
await tid('facility-restroom').click(); await sleep(500);
await tid('back-station').click(); await sleep(400);
check('左下から境界駅へ戻れる',
  await tid('rest-room-stage').count() === 0);
// 戦闘画面にもメイド衣装が反映される（性能は不変）
await page.goto(base + '?fx=skip&debug=1');
await page.waitForSelector('[data-testid="station-hub"]');
await sleep(400);
await tid('facility-train').click();
await page.waitForSelector('[data-testid="world-select"]');
await sleep(300);
if (!(await tid('debug-seed').count())) {
  await tid('debug-toggle').click(); await sleep(200);
}
await tid('debug-seed').fill('1');
await tid('debug-depart').click();
await page.waitForSelector('[data-testid="map"]');
await sleep(400);
await page.locator('[data-testid="map-node"][data-available="true"][data-node-type="battle"]')
  .first().click();
await sleep(600);
const battleImg = page.locator('[data-testid="ally-leader"] img.leader-full');
check('戦闘画面の味方リーダーにもメイド衣装が反映',
  await battleImg.count() === 1 &&
  (await battleImg.getAttribute('src')).includes('doll_girl_maid'));

// H) 1280x720・演出省略・未解放リーダー拒否
await page.setViewportSize({ width: 1280, height: 720 });
await loadProfile('?fx=skip');
check('演出省略モードで静止表示',
  await tid('rest-room-stage').getAttribute('data-fx-mode') === 'still');
await shot('113-rest-room-1280.png');
await tid('rest-memory-chest').click(); await sleep(250);
await tid('rest-memory-mode-max').click(); await sleep(200);
check('最大方式のプレビューが所持範囲内',
  Number(await tid('rest-growth-preview').getAttribute('data-plan-count')) <= 60);
await tid('memory-use').click(); await sleep(400);
p = await profile();
check('演出省略でも育成が即時反映', p.memoryFragments === 0,
  JSON.stringify({ m: p.memoryFragments }));
check('コンソールエラーなし', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
