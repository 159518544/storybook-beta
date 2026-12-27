// カードUI統合ブラウザ検収（assert型）
// 採用7種グリッド / 手札0・1・4・8 / 最大配置＋ボス予告 / 詳細 / 対象選択 /
// 召喚・スペル・墓地再召喚・全体強化・防壁・破壊時効果 / 通常フロー / 裏面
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
  await sleep(page, 100);
}
async function closeDrawer(page) {
  const drawer = tid(page, 'debug-drawer');
  if (await drawer.count() && await drawer.evaluate(d => d.open))
    await tid(page, 'debug-drawer-toggle').click();
  await sleep(page, 100);
}
async function applyScenario(page, scenario) {
  await openDrawer(page);
  await tid(page, `debug-scenario-${scenario}`).click();
  await sleep(page, 220);
  await closeDrawer(page);
}
async function debugBattle(page, enemy, scenario) {
  await page.goto(`file://${root}index.html?debug=1&fast=1`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-testid="debug-enemy"]');
  await tid(page, 'debug-enemy').selectOption(enemy).catch(() => {});
  await tid(page, 'debug-start-battle').click();
  await sleep(page, 280);
  await tid(page, 'mulligan-confirm').click();
  await sleep(page, 180);
  if (scenario) await applyScenario(page, scenario);
}
const battleState = page => page.evaluate(() => window.__game.getBattle());
const imagesOk = page => page.evaluate(() =>
  [...document.images].every(i => i.complete && i.naturalWidth > 0));

// --- 1. 採用7枚グリッド・フォールバック・裏面 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await page.goto(`file://${root}index.html?debug=1&fast=1`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-testid="debug-card-grid"]');
  await tid(page, 'debug-card-grid').click(); await sleep(page, 500);
  const info = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-testid="grid-card"]')];
    return {
      count: cards.length,
      rows: cards.map(c => ({
        id: c.dataset.cardId,
        name: c.querySelector('.sb-card-name')?.textContent,
        meta: c.querySelector('.sb-card-meta')?.textContent,
        effect: c.querySelector('.sb-card-effect')?.textContent,
        mana: c.querySelector('.sb-mana b')?.textContent,
        atk: c.querySelector('.sb-attack b')?.textContent ?? null,
        hp: c.querySelector('.sb-hp b')?.textContent ?? null,
        frame: c.querySelector('.sb-card-frame')?.getAttribute('src'),
        art: c.querySelector('.sb-card-art')?.getAttribute('src'),
        nameOverflow: (() => { const n = c.querySelector('.sb-card-name');
          return n.scrollHeight > n.clientHeight + 2 || n.scrollWidth > n.clientWidth + 2; })(),
        effectOverflow: (() => { const n = c.querySelector('.sb-card-effect');
          return n.scrollHeight > n.clientHeight + 2; })(),
      })),
      fallback: document.querySelector('[data-testid="fallback-card"] .sb-card-art')?.getAttribute('src') || null,
      backs: [...document.querySelectorAll('[data-testid="enemy-card-back"]')].map(b => ({
        cardId: b.dataset.cardId ?? null, text: b.textContent.trim(),
        src: b.querySelector('img')?.getAttribute('src'),
      })),
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  const expected = {
    neu_u01: ['紙片の兵士', 'N・ユニット・無属性', '1', '2', '1'],
    toy_u04: ['鼓笛隊の人形', 'R・ユニット・おもちゃの国', '3', '2', '2'],
    toy_u06: ['からくり騎士', 'SR・ユニット・おもちゃの国', '5', '3', '4'],
    toy_u07: ['忘れられた玩具の王', 'UR・ユニット・おもちゃの国', '7', '5', '6'],
    neu_s04: ['癒しのしおり', 'N・スペル・無属性', '3', null, null],
    toy_s02: ['おもちゃの修理', 'R・スペル・おもちゃの国', '3', null, null],
    toy_s03: ['真夜中の人形劇', 'SR・スペル・おもちゃの国', '5', null, null],
  };
  check('7枚グリッドが表示される', info.count === 7, JSON.stringify(info.count));
  for (const row of info.rows) {
    const e = expected[row.id];
    check(`${row.id} 名称・所属・種別・レア度・コスト・能力値が正しい`,
      e && row.name === e[0] && row.meta === e[1] && row.mana === e[2] &&
      row.atk === e[3] && row.hp === e[4], JSON.stringify(row));
    check(`${row.id} フレーム・イラスト・効果短縮文があり文字が切れない`,
      row.frame?.includes('/frames/') && row.art?.includes(`/art/${row.id}.png`) &&
      row.effect.length > 0 && !row.nameOverflow && !row.effectOverflow,
      JSON.stringify(row));
  }
  check('スペル3種は攻撃/HP非表示、ユニット4種は両数値表示',
    info.rows.filter(r => r.meta.includes('スペル')).every(r => r.atk === null && r.hp === null) &&
    info.rows.filter(r => r.meta.includes('ユニット')).every(r => r.atk && r.hp));
  // 2026-12-21 小型人形に立ち絵が付き、フォールバック例は立ち絵表示になった
  check('トークンは立ち絵でフォールバック表示される',
    info.fallback?.includes('/units/toy_t01.png'), JSON.stringify(info.fallback));
  check('裏面から内容・レア度・IDを識別できない',
    info.backs.length >= 4 && info.backs.every(b => b.cardId === null && b.text === '' &&
      b.src?.includes('card_back.png')), JSON.stringify(info.backs));
  check('グリッド画像欠落・横はみ出し・エラーなし',
    await imagesOk(page) && info.overflow <= 0 && errors.length === 0, errors.join(' | '));
  await shot(page, '26-card-grid-7.png');
  await page.close();
}

// --- 2. 3解像度 × 手札0・1・4・8 ---
for (const [w, h] of [[1280, 720], [1600, 900], [1920, 1080]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'lost-paper-soldier', null);
  for (const n of [0, 1, 4, 8]) {
    await applyScenario(page, `hand${n}`);
    const info = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('[data-testid="hand-card"]')];
      const end = document.querySelector('[data-testid="end-turn"]');
      const er = end?.getBoundingClientRect();
      const hit = er ? document.elementFromPoint(er.left + er.width / 2, er.top + er.height / 2) : null;
      return {
        count: cards.length,
        allSb: cards.every(c => c.classList.contains('sb-card') &&
          c.querySelector('.sb-card-frame') && c.querySelector('.sb-mana')),
        inView: cards.every(c => { const r = c.getBoundingClientRect();
          return r.left >= -2 && r.right <= innerWidth + 2 && r.top >= -2 && r.bottom <= innerHeight + 2; }),
        endClickable: !!end && (hit === end || end.contains(hit)),
        overflowX: document.documentElement.scrollWidth - innerWidth,
        overflowY: document.documentElement.scrollHeight - innerHeight,
      };
    });
    check(`${w}x${h} 手札${n}枚: 共通カード・画面内・ターン終了クリック可・スクロール不要`,
      info.count === n && info.allSb && info.inView && info.endClickable &&
      info.overflowX <= 0 && info.overflowY <= 0, JSON.stringify(info));
  }
  check(`${w}x${h} 画像欠落・コンソールエラーなし`,
    await imagesOk(page) && errors.length === 0, errors.join(' | ').slice(0, 300));
  await page.close();
}

// --- 3. 最大配置＋ボス予告＋詳細＋対象選択 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'forgotten-doll-girl', 'cardfull');
  await page.mouse.move(20, 20); await sleep(page, 400);
  const info = await page.evaluate(() => {
    const q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)];
    const end = q('[data-testid="end-turn"]'), er = end?.getBoundingClientRect();
    const hit = er ? document.elementFromPoint(er.left + er.width / 2, er.top + er.height / 2) : null;
    return {
      ally: qa('[data-testid="ally-unit"]').length,
      enemy: qa('[data-testid="enemy-unit"]').length,
      hand: qa('[data-testid="hand-card"]').length,
      handIds: qa('[data-testid="hand-card"]').map(c => c.dataset.cardId),
      announcements: qa('[data-testid="announcements"] > div').length,
      backs: qa('[data-testid="enemy-card-back"]').length,
      backIds: qa('[data-testid="enemy-card-back"]').map(b => b.dataset.cardId ?? null),
      endClickable: !!end && (hit === end || end.contains(hit)),
      overflowX: document.documentElement.scrollWidth - innerWidth,
      overflowY: document.documentElement.scrollHeight - innerHeight,
      cardsInView: qa('[data-testid="hand-card"]').every(c => {
        const r = c.getBoundingClientRect();
        return r.left >= -2 && r.right <= innerWidth + 2 && r.bottom <= innerHeight + 2; }),
    };
  });
  check('最大配置: 味方5・敵5・手札8・ボス予告・敵裏面が同時表示',
    info.ally === 5 && info.enemy === 5 && info.hand === 8 &&
    info.announcements >= 1 && info.backs >= 1 &&
    info.backIds.every(id => id === null), JSON.stringify(info));
  check('最大配置: はみ出し・縦スクロールなし、ターン終了クリック可',
    info.cardsInView && info.endClickable && info.overflowX <= 0 && info.overflowY <= 0,
    JSON.stringify(info));
  await shot(page, '27-card-max-final-boss.png');
  // ホバー詳細（UR・長い効果全文）
  const king = page.locator('[data-testid="hand-card"][data-card-id="toy_u07"]');
  await king.hover(); await sleep(page, 350);
  const detail = await tid(page, 'card-detail').innerText();
  check('ホバー詳細に共通カード・効果全文・レア度・所属が表示される',
    detail.includes('忘れられた玩具の王') && detail.includes('UR') &&
    detail.includes('おもちゃの国') &&
    detail.includes('味方破壊累計2体ごとに+1/+1（上限+5/+5）') &&
    await page.locator('[data-testid="card-detail"] .detail-card.sb-card').count() === 1,
    detail.slice(0, 300));
  await shot(page, '28-card-hover-detail.png');
  await page.mouse.move(20, 20); await sleep(page, 150);
  check('最大配置で画像欠落・エラーなし',
    await imagesOk(page) && errors.length === 0, errors.join(' | ').slice(0, 300));
  await page.close();
}
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'forgotten-doll-girl', 'cardfull');
  await page.mouse.move(20, 20); await sleep(page, 350);
  await shot(page, '27-card-max-1280x720.png');
  const ok = await page.evaluate(() =>
    document.querySelectorAll('[data-testid="hand-card"]').length === 8 &&
    document.documentElement.scrollHeight <= innerHeight &&
    document.documentElement.scrollWidth <= innerWidth);
  check('1280x720 最大配置でも手札8枚・スクロール不要', ok && errors.length === 0,
    errors.join(' | '));
  await page.close();
}

// --- 4. 操作: 対象選択・キャンセル・召喚・全体強化・回復・再召喚・防壁・破壊時 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await debugBattle(page, 'lost-paper-soldier', 'cardactions');
  const handCard = id => page.locator(`[data-testid="hand-card"][data-card-id="${id}"]`);
  // スペル対象選択 → 糸 → Escape取消 → 再選択して確定
  await handCard('neu_s01').click(); await sleep(page, 180);
  const targets = page.locator('[data-testid="enemy-unit"].targetable');
  check('スペル選択で合法対象のみが対象化される', await targets.count() >= 1);
  await targets.first().hover(); await sleep(page, 180);
  check('対象ホバーで運命の糸が表示される',
    await page.locator('.fate-thread-layer').count() === 1);
  await shot(page, '29-card-target-thread.png');
  await page.keyboard.press('Escape'); await sleep(page, 150);
  check('Escapeで対象選択と糸が取消される',
    await page.locator('.fate-thread-layer').count() === 0 &&
    await page.locator('[data-testid="enemy-unit"].targetable').count() === 0);
  const hpBefore = (await battleState(page)).board[1].map(u => u.hp);
  await handCard('neu_s01').click(); await sleep(page, 150);
  await page.locator('[data-testid="enemy-unit"].targetable').first().click();
  await sleep(page, 220);
  const hpAfter = (await battleState(page)).board[1].map(u => u.hp);
  check('対象スペルが確定しダメージが入る',
    hpAfter.some((hp, i) => hp < hpBefore[i]), `${hpBefore} -> ${hpAfter}`);
  // 召喚 → 全体強化（鼓笛隊）
  await applyScenario(page, 'cardactions');
  await handCard('neu_u01').click(); await sleep(page, 220);
  let st = await battleState(page);
  check('ユニット召喚が盤面へ反映される',
    st.board[0].some(u => u.cardId === 'neu_u01'), JSON.stringify(st.board[0]));
  const atkBefore = Object.fromEntries(st.board[0].map(u => [u.uid, u.atk]));
  await handCard('toy_u04').click(); await sleep(page, 220);
  st = await battleState(page);
  check('鼓笛隊の登場時全体強化が他味方へ入る',
    st.board[0].filter(u => u.cardId !== 'toy_u04')
      .every(u => u.atk === atkBefore[u.uid] + 1), JSON.stringify(st.board[0]));
  // 回復スペル
  await applyScenario(page, 'cardactions');
  const leaderHp = (await battleState(page)).hp[0];
  await handCard('neu_s04').click(); await sleep(page, 220);
  check('回復スペルでリーダーHPが回復する',
    (await battleState(page)).hp[0] === leaderHp + 4,
    `${leaderHp} -> ${(await battleState(page)).hp[0]}`);
  // 墓地選択 → 再召喚（おもちゃの修理）
  await applyScenario(page, 'cardactions');
  await handCard('toy_s02').click(); await sleep(page, 220);
  const grave = page.locator('[data-testid="graveyard-card"].targetable');
  check('修理スペルで墓地候補が選択可能になる', await grave.count() >= 1);
  await grave.first().click(); await sleep(page, 250);
  st = await battleState(page);
  check('墓地から再召喚される', st.board[0].length === 2, JSON.stringify(st.board[0]));
  // 全体再召喚（真夜中の人形劇）
  await applyScenario(page, 'cardactions');
  await handCard('toy_s03').click(); await sleep(page, 300);
  st = await battleState(page);
  check('人形劇で墓地ユニットが最大3体まで再召喚される',
    st.board[0].length === 3, JSON.stringify(st.board[0]));
  // 防壁: 攻撃選択時に敵リーダーは対象にならない
  await applyScenario(page, 'cardactions');
  await page.locator('[data-testid="ally-unit"].attackable').first().click();
  await sleep(page, 180);
  check('防壁存在時は敵リーダーが攻撃対象にならない',
    await page.locator('.leader-target').count() === 0 &&
    await page.locator('[data-testid="enemy-unit"].targetable').count() >= 1);
  await page.keyboard.press('Escape'); await sleep(page, 120);
  // 破壊時効果: 相打ちで小型人形が残る
  await applyScenario(page, 'carddeath');
  await page.locator('[data-testid="ally-unit"].attackable').first().click();
  await sleep(page, 150);
  await page.locator('[data-testid="enemy-unit"].targetable').first().click();
  await sleep(page, 350);
  st = await battleState(page);
  check('破壊時効果で小型人形が召喚される',
    st.board[0].some(u => u.cardId === 'toy_t01'), JSON.stringify(st.board[0]));
  check('操作検証でエラーなし', errors.length === 0, errors.join(' | ').slice(0, 300));
  await page.close();
}

// --- 5. 通常フロー（実デッキ）・デッキ編集 ---
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = []; watch(page, errors);
  await page.goto(`file://${root}index.html?debug=1&fast=1`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForSelector('[data-testid="facility-carriage"]');
  await tid(page, 'facility-carriage').click(); await sleep(page, 400);
  await page.waitForSelector('[data-testid="deck-edit-open"]');
  await tid(page, 'deck-edit-open').click(); await sleep(page, 350);
  const deckInfo = await page.evaluate(() => ({
    cards: document.querySelectorAll('[data-testid="deck-card"].sb-card').length,
    pool: document.querySelectorAll('[data-testid="pool-card"].sb-card').length,
  }));
  check('デッキ編集でも共通カードコンポーネントを使う',
    deckInfo.cards >= 1 && deckInfo.pool >= 1, JSON.stringify(deckInfo));
  await shot(page, '30-card-deck-edit.png');
  await tid(page, 'deck-edit-cancel').click(); await sleep(page, 200);
  await tid(page, 'debug-seed').fill('1'); // Phase 03.2: 第1段階に通常戦があるシード
  await tid(page, 'debug-depart').click(); await sleep(page, 300);
  const nodes = page.locator('[data-testid="map-node"][data-available="true"]');
  let battleNode = null;
  for (let i = 0; i < await nodes.count(); i++) {
    if (await nodes.nth(i).getAttribute('data-node-type') === 'battle') {
      battleNode = nodes.nth(i); break;
    }
  }
  check('通常フローで通常戦ノードを選べる', !!battleNode);
  if (battleNode) {
    await battleNode.click(); await sleep(page, 350);
    await tid(page, 'mulligan-confirm').click(); await sleep(page, 300);
    const hand = await page.evaluate(() =>
      [...document.querySelectorAll('[data-testid="hand-card"]')].map(c => ({
        id: c.dataset.cardId, sb: c.classList.contains('sb-card'),
        name: c.querySelector('.sb-card-name')?.textContent,
      })));
    check('通常戦の実デッキ手札が共通カードで表示される',
      hand.length >= 4 && hand.every(c => c.sb && c.name), JSON.stringify(hand));
    await shot(page, '30-card-normal-battle.png');
    const playable = page.locator('[data-testid="hand-card"].playable');
    if (await playable.count()) {
      await playable.first().hover(); await sleep(page, 200);
      await playable.first().click(); await sleep(page, 200);
      const target = page.locator('.targetable');
      if (await target.count()) await target.first().click();
      await sleep(page, 250);
      check('通常戦でカード使用操作が進む',
        (await page.evaluate(() => window.__game.getScreen())) === 'battle');
    }
  }
  check('通常フローで画像欠落・エラーなし',
    await imagesOk(page) && errors.length === 0, errors.join(' | ').slice(0, 300));
  await page.close();
}

await browser.close();
console.log(`\ncard-ui browser checks: ${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
