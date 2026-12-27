// Phase 09.2 切符ポスト購入導線・オート攻略追加修正・
// チュートリアル既存セーブ誤表示修正
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProfile, serializeProfile, deserializeProfile,
  ensureProfileFields, ensureDeckRoom, purchaseQuestTicket,
  questTicketCount, questTicketShortage, settleQuestBattle,
  recordLastDeparture, lastDepartureOf, createRun, buildBattleConfig,
} from '../src/run/run.js';
import { QUEST_TICKETS, questTicketDef } from '../src/data/quest-masters.js';
import { SPECIAL_TICKETS } from '../src/data/ticket-office.js';
import {
  AUTO_CONFIG, AUTO_STOP_KEYS, normalizeAutoSettings,
} from '../src/data/auto-masters.js';
import { autoBattleAgent, autoStopReasonForNode }
  from '../src/auto/policy.js';
import { chooseAction } from '../src/ai/rule-agent.js';
import { Battle } from '../src/engine/engine.js';
import {
  ensureTutorial, isProgressedProfile, grantTutorialReward,
} from '../src/run/tutorial.js';

function setPink(p, n) { p.ticketOffice.tickets.special.pink = n; }

test('ピンクの切符価格は金貨30に統一され仮価格でない', () => {
  const def = questTicketDef('pink');
  assert.equal(def.priceGold, 30);
  assert.equal(def.provisional, false);
  const special = SPECIAL_TICKETS.find(t => t.ticketId === 'pink');
  assert.equal(special.priceGold, 30);
  assert.equal(special.provisional, false);
  assert.equal(QUEST_TICKETS[0].priceGold, 30);
});

test('切符不足の内訳: 最低不足と予定周回不足を区別する', () => {
  const p = createProfile();
  setPink(p, 0);
  let s = questTicketShortage(p, 'gift-garden', 'normal', 3);
  assert.equal(s.canChallenge, false);
  assert.equal(s.minimumShortage, 1);
  assert.equal(s.plannedCost, 3);
  assert.equal(s.plannedShortage, 3);
  assert.equal(s.purchaseInitialCount, 3);
  setPink(p, 1);
  s = questTicketShortage(p, 'gift-garden', 'normal', 5);
  assert.equal(s.canChallenge, true);
  assert.equal(s.minimumShortage, 0);
  assert.equal(s.plannedShortage, 4);
  assert.equal(s.purchaseInitialCount, 4);
  assert.equal(s.maxWinsByTickets, 1);
  setPink(p, 10);
  s = questTicketShortage(p, 'gift-garden', 'normal', 10);
  assert.equal(s.canChallenge, true);
  assert.equal(s.plannedShortage, 0);
  assert.equal(s.purchaseInitialCount, 1);
});

test('複数購入: 全額一体で消費・付与、金貨不足時は無変更', () => {
  const p = createProfile();
  setPink(p, 0); p.coins = 100;
  const r = purchaseQuestTicket(p, 'pink', 3);
  assert.equal(r.purchased, 3);
  assert.equal(r.totalPrice, 90);
  assert.equal(r.count, 3);
  assert.equal(p.coins, 10);
  assert.equal(questTicketCount(p, 'pink'), 3);
  // 金貨不足: 一部だけ購入されない
  assert.throws(() => purchaseQuestTicket(p, 'pink', 1),
    /not enough coins/);
  assert.equal(p.coins, 10);
  assert.equal(questTicketCount(p, 'pink'), 3);
  p.coins = 1000;
  assert.throws(() => purchaseQuestTicket(p, 'pink', 0), /count invalid/);
  assert.throws(() => purchaseQuestTicket(p, 'pink', 1.5), /count invalid/);
  assert.throws(() => purchaseQuestTicket(p, 'pink', 100), /count invalid/);
  assert.equal(p.coins, 1000);
});

test('勝利時のみ消費・敗北時は消費なし（既存仕様維持）', () => {
  const p = createProfile();
  setPink(p, 2);
  const lose = settleQuestBattle(p, {
    questId: 'gift-garden', difficultyId: 'normal', outcome: 'lose',
    processId: 'p092-lose',
  });
  assert.equal(lose.ticketsSpent, 0);
  assert.equal(questTicketCount(p, 'pink'), 2);
  const win = settleQuestBattle(p, {
    questId: 'gift-garden', difficultyId: 'normal', outcome: 'win',
    usedAuto: true, processId: 'p092-win',
  });
  assert.equal(win.ticketsSpent, 1);
  assert.equal(questTicketCount(p, 'pink'), 1);
  assert.equal(win.giftTotal, 3);
});

test('自動停止設定: 新規は全項目OFF、明示ONは尊重される', () => {
  for (const key of AUTO_STOP_KEYS)
    assert.equal(AUTO_CONFIG.defaultSettings.autoStops[key], false, key);
  const fresh = normalizeAutoSettings();
  for (const key of AUTO_STOP_KEYS)
    assert.equal(fresh.autoStops[key], false, key);
  // 既存プレイヤーの明示ONを勝手にOFFにしない
  const explicit = normalizeAutoSettings({
    autoStops: { finalboss: true, elite: true },
  });
  assert.equal(explicit.autoStops.finalboss, true);
  assert.equal(explicit.autoStops.elite, true);
  assert.equal(explicit.autoStops.midboss, false);
});

test('ボス前自動停止: 設定OFFでは停止せず、ONの項目だけ停止する', () => {
  for (const type of ['elite', 'midboss', 'finalboss', 'event'])
    assert.equal(autoStopReasonForNode({ type }, {}), null, type);
  assert.equal(autoStopReasonForNode({ type: 'finalboss' },
    { autoStops: { finalboss: true } }), '最終ボスの前');
  assert.equal(autoStopReasonForNode({ type: 'midboss' },
    { autoStops: { finalboss: true } }), null);
  assert.equal(autoStopReasonForNode({ type: 'battle' },
    { autoStops: { elite: true, midboss: true, finalboss: true } }), null);
});

test('オート設定保持: セーブ往復・再挑戦条件で前回設定を保持', () => {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  if (!p.unlockedLeaders.includes('doll-girl')) p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play')) p.unlockedLaws.push('endless-play');
  p.skip.firstGrantClaimed.toy.normal = true;
  p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
  p.library.encounteredEnemies = ['plush-guardian', 'forgotten-doll-girl'];
  ensureDeckRoom(p);
  p.auto.settings = normalizeAutoSettings({
    policy: 'reward', speed: 'x4', runCount: 5, stopOnDefeat: false,
    autoStops: { finalboss: true },
  });
  recordLastDeparture(p, {
    controlMode: 'auto', country: 'toy', difficulty: 'normal',
    leaderId: 'traveler', deckId: null, settings: p.auto.settings,
  });
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(restored.auto.settings.policy, 'reward');
  assert.equal(restored.auto.settings.runCount, 5);
  assert.equal(restored.auto.settings.stopOnDefeat, false);
  assert.equal(restored.auto.settings.autoStops.finalboss, true);
  assert.equal(restored.auto.settings.autoStops.elite, false);
  const dep = lastDepartureOf(restored);
  assert.equal(dep.controlMode, 'auto');
  assert.equal(dep.settings.autoStops.finalboss, true);
  assert.equal(dep.settings.runCount, 5);
});

test('最終ボス覚醒後もオートで戦闘を完遂できる', () => {
  let awakenedBattles = 0;
  for (let seed = 1; seed <= 12 && awakenedBattles < 1; seed++) {
    const p = createProfile();
    p.countryProgress.toy.normal.clears = 1;
    p.countryProgress.toy.normal.firstClear = true;
    ensureDeckRoom(p);
    for (const id of Object.keys(p.ownedCardCounts)) p.cardLevels[id] = 10;
    p.leaderProgress.traveler.exp = 9999;
    const run = createRun(p, {
      seed, controlMode: 'auto', autoSettings: normalizeAutoSettings(),
    });
    const node = run.map.layers.flat().find(n => n.type === 'finalboss');
    assert.ok(node);
    const config = buildBattleConfig(p, run, node);
    const battle = new Battle(config);
    let actions = 0;
    while (battle.winner === null) {
      assert.ok(++actions <= 2000, 'auto battle action limit');
      const side = battle.phase === 'mulligan' ? 0 : battle.current;
      const legal = battle.legalActions(side);
      assert.ok(legal.length, 'legal actions exist');
      const action = side === 0
        ? autoBattleAgent.choose(battle.observation(0), legal,
            normalizeAutoSettings())
        : chooseAction(battle.observation(1), legal,
            config.aiStyle ?? 'balanced');
      assert.ok(action);
      battle.apply(action);
    }
    assert.notEqual(battle.winner, null);
    if (battle.bossState?.[1]?.awakeningUsed ||
        battle.bossState?.[0]?.awakeningUsed ||
        JSON.stringify(battle.bossState || {}).includes('"awakeningUsed":true'))
      awakenedBattles++;
  }
  assert.ok(awakenedBattles >= 1,
    '覚醒が発生した最終ボス戦をオートで完遂した');
});

test('チュートリアル: 真の新規のみ未選択、旧セーブはlegacy', () => {
  const fresh = createProfile();
  assert.equal(fresh.tutorial.status, 'undecided');
  assert.equal(isProgressedProfile(fresh), false);
  ensureProfileFields(fresh);
  assert.equal(fresh.tutorial.status, 'undecided');
  // Phase 09.1以前のセーブ（tutorial項目なし）は進行状態によらずlegacy
  for (const mutate of [
    () => {},
    p => { p.coins = 30; p.materials = 5; },
    p => { p.coins = 0; },
  ]) {
    const old = JSON.parse(serializeProfile(createProfile()));
    delete old.tutorial;
    mutate(old);
    const restored = deserializeProfile(JSON.stringify(old));
    assert.equal(restored.tutorial.status, 'legacy');
    assert.equal(restored.tutorial.mode, 'skip');
  }
});

test('チュートリアル: 進行済み未選択セーブはlegacy化する', () => {
  // 公開版確認の再現ケース（金貨30・絵本の欠片5）
  const p = createProfile();
  p.coins = 30; p.materials = 5;
  assert.equal(isProgressedProfile(p), true);
  assert.equal(ensureTutorial(p).status, 'legacy');
  // 金貨のみ初期値と異なる場合も進行済み
  const q = createProfile();
  q.coins = 21;
  assert.equal(ensureTutorial(q).status, 'legacy');
  // 育成・所持・統計マーカー
  for (const mutate of [
    x => { x.cardLevels.neu_u01 = 5; },
    x => { x.ownedCardCounts.toy_u01 = 1; },
    x => { x.countryProgress.toy.normal.battlesWon = 1; },
    x => { x.leaderProgress.traveler.exp = 10; },
    x => { x.ticketOffice.tickets.special.pink = 5; },
  ]) {
    const x = createProfile();
    mutate(x);
    assert.equal(ensureTutorial(x).status, 'legacy');
  }
});

test('チュートリアル: 省略選択済み・支援受取済みは二重付与しない', () => {
  const p = createProfile();
  const first = grantTutorialReward(p, 'skip-support');
  assert.equal(first.granted, true);
  const coins = p.coins, mats = p.materials;
  // 支援受取済みのまま未選択状態で復元されてもダイアログを出さない
  p.tutorial.status = 'undecided'; p.tutorial.mode = null;
  p.tutorial.stage = 'mode-select';
  const restored = deserializeProfile(serializeProfile(p));
  assert.notEqual(restored.tutorial.status, 'undecided');
  const second = grantTutorialReward(restored, 'skip-support');
  assert.equal(second.duplicate, true);
  assert.equal(restored.coins, coins);
  assert.equal(restored.materials, mats);
  // 09.1で省略選択済みのセーブはそのまま保持される
  const q = createProfile();
  grantTutorialReward(q, 'skip-support');
  q.tutorial.mode = 'skip'; q.tutorial.status = 'skipped';
  q.tutorial.stage = 'done';
  const q2 = deserializeProfile(serializeProfile(q));
  assert.equal(q2.tutorial.status, 'skipped');
  assert.equal(grantTutorialReward(q2, 'skip-support').duplicate, true);
});
