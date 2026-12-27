// Phase 06.1 オート攻略: 解放・報酬分離・履歴・統計・セーブ互換・GA4
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProfile, createRun, availableNodes, completeBattle, openChest,
  applyEventChoice, restChoice, finishReturn, drawRewards,
  serializeProfile, deserializeProfile, serializeRun, deserializeRun,
  serializeCheckpoint, deserializeCheckpoint,
  autoUnlockStatus, ensureRunControl, markRunAutoUsed, markRunManual,
  beginRunBattleControl, runControlClass, battleControlClass,
  PHASE06_PROFILE_VERSION, PHASE06_RUN_VERSION, PROFILE_VERSION, RUN_VERSION,
  getEventState, pendingExchangeOffers, applyExchange, ensureDeckRoom,
  constellationStatus,
} from '../src/run/run.js';
import { CARD_META, EVENT_MAP } from '../src/data/run-masters.js';
import { AUTO_CONFIG, normalizeAutoSettings } from '../src/data/auto-masters.js';
import { autoBattleAgent, chooseRouteNode, chooseEventChoice, chooseMulligan }
  from '../src/auto/policy.js';
import { runAutoAdventure } from '../src/auto/runner.js';
import { ANALYTICS_EVENTS, sanitizeParams, createAnalytics }
  from '../src/session/analytics.js';
import { Battle } from '../src/engine/engine.js';
import { buildBattleConfig } from '../src/run/run.js';

function unlockedProfile() {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true;
  p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl')) p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play')) p.unlockedLaws.push('endless-play');
  p.skip.firstGrantClaimed.toy.normal = true;
  p.skip.tickets = 30;
  ensureDeckRoom(p);
  return p;
}
function skipOffers(profile, run) {
  for (const o of pendingExchangeOffers(run)) applyExchange(profile, run, o.id, null);
}
// 指定ノード種別まで、勝敗を固定して進める（報酬判定の検証用）
function playUntil(profile, run, targetType, { autoBattleTypes = [] } = {}) {
  let guard = 0;
  while (run.status === 'active' && guard++ < 30) {
    const node = chooseRouteNode(run, { policy: 'balanced' });
    assert.ok(node, 'available node exists');
    if (node.type === targetType) return node;
    resolveNode(profile, run, node, autoBattleTypes.includes(node.type));
  }
  return null;
}
function resolveNode(profile, run, node, auto = false) {
  const control = ensureRunControl(run);
  if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type)) {
    control.mode = auto ? 'auto' : 'manual';
    if (auto) markRunAutoUsed(run, node.id); else markRunManual(run);
    beginRunBattleControl(run, node.id);
    const ret = completeBattle(profile, run, node.id,
      { winner: 'player', endHp: Math.max(1, run.hp) });
    skipOffers(profile, run);
    return ret;
  }
  control.mode = auto ? 'auto' : 'manual';
  if (auto) markRunAutoUsed(run, node.id); else markRunManual(run);
  if (node.type === 'chest') {
    const ret = openChest(profile, run, node.id);
    skipOffers(profile, run);
    return ret;
  }
  if (node.type === 'event') {
    const leave = EVENT_MAP[node.eventId].choices
      .find(c => ['leave', 'watch'].includes(c.id));
    return applyEventChoice(profile, run, node.id, leave.id);
  }
  return restChoice(profile, run, node.id, 'heal');
}
function playToFinal(profile, run, opts = {}) {
  const node = playUntil(profile, run, 'finalboss', opts);
  assert.ok(node, 'final boss reached');
  return resolveNode(profile, run, node, !!opts.autoFinal);
}

test('解放: 未クリアではオート出発不可、手動クリア後は可能・利用料なし', () => {
  const p = createProfile();
  assert.equal(autoUnlockStatus(p).unlocked, false);
  assert.throws(() => createRun(p, { seed: 1, controlMode: 'auto' }), /locked/);
  const q = unlockedProfile();
  const coins = q.coins, tickets = q.skip.tickets;
  const run = createRun(q, { seed: 1, controlMode: 'auto' });
  assert.equal(run.control.mode, 'auto');
  assert.equal(runControlClass(run), 'auto');
  assert.equal(q.coins, coins);
  assert.equal(q.skip.tickets, tickets);
  assert.equal(autoUnlockStatus(q, 'toy', 'hard').unlocked, false);
  assert.equal(autoUnlockStatus(q, 'locked-country-2', 'normal').unlocked, false);
});

test('オート専用テーブル: 全種別でN/Rのみ・限定除外・枚数は通常同等', () => {
  for (const kind of ['normal', 'elite', 'midboss', 'finalboss', 'chest']) {
    for (let seed = 0; seed < 200; seed++) {
      const cards = drawRewards(kind, seed, { auto: true });
      const manual = drawRewards(kind, seed);
      assert.equal(cards.length, manual.length, kind);
      for (const id of cards) {
        assert.ok(['N', 'R'].includes(CARD_META[id].rarity), `${kind}:${id}`);
        assert.ok(!AUTO_CONFIG.excludedCardIds.includes(id));
      }
    }
  }
  // 通常テーブルは不変（SRが出る）
  let sawSr = false;
  for (let seed = 0; seed < 200 && !sawSr; seed++)
    sawSr = drawRewards('finalboss', seed)
      .some(id => ['SR', 'UR'].includes(CARD_META[id].rarity));
  assert.ok(sawSr);
});

test('完全手動クリア: 切符30→10・初回報酬は一度だけ', () => {
  const p = createProfile();
  const run1 = createRun(p, { seed: 11 });
  const ret1 = playToFinal(p, run1);
  assert.equal(ret1.skipTickets.amount, 30);
  assert.equal(p.skip.tickets, 30);
  assert.equal(p.countryProgress.toy.normal.clears, 1);
  assert.ok(p.unlockedLeaders.includes('doll-girl'));
  finishReturn(p, run1);
  assert.equal(p.auto.stats.manualRuns, 1);
  assert.equal(p.auto.stats.manualClears, 1);
  const run2 = createRun(p, { seed: 12 });
  const ret2 = playToFinal(p, run2);
  assert.equal(ret2.skipTickets.amount, 10);
  assert.equal(p.skip.tickets, 40);
  assert.equal(ret2.fixedRewards.filter(f => f.type === 'leader').length, 0);
});

test('併用クリア: 最終ボス手動でも切符・初回報酬・手動クリア記録なし', () => {
  const p = createProfile();
  const run = createRun(p, { seed: 21 });
  // 途中の1マスだけオート、最終ボスは完全手動
  resolveNode(p, run, chooseRouteNode(run, { policy: 'balanced' }), true);
  const ret = playToFinal(p, run, { autoFinal: false });
  assert.equal(runControlClass(run), 'mixed');
  assert.equal(ret.controlMode, 'manual');
  assert.equal(ret.skipTickets, null);
  assert.equal(p.skip.tickets, 0);
  assert.equal(p.countryProgress.toy.normal.clears, 0);
  assert.equal(p.flags.finalbossFirst, false);
  assert.ok(!p.unlockedLeaders.includes('doll-girl'));
  finishReturn(p, run);
  assert.equal(p.auto.stats.mixedRuns, 1);
  assert.equal(p.auto.stats.mixedClears, 1);
  // 後日の完全手動クリアで初回分を獲得できる
  const run2 = createRun(p, { seed: 22 });
  const ret2 = playToFinal(p, run2);
  assert.equal(ret2.skipTickets.amount, 30);
});

test('戦闘単位判定: オート使用戦闘は制限、完全手動戦闘は通常報酬', () => {
  const p = unlockedProfile();
  const run = createRun(p, { seed: 31, controlMode: 'auto' });
  const mid = playUntil(p, run, 'midboss');
  const autoRet = resolveNode(p, run, mid, true);
  assert.equal(autoRet.controlMode, 'auto');
  assert.equal(autoRet.fixedRewards.length, 0);
  assert.ok(autoRet.rewards.every(r => ['N', 'R'].includes(CARD_META[r.cardId].rarity)));
  assert.equal(p.flags.midbossFirst, false);
  assert.ok(!p.unlockedCards.includes('toy_u08'));
  assert.equal(autoRet.exchangeOffers.length, 0);
  // 同じ冒険で最終ボスを手動に切り替えても冒険単位報酬は出ない
  const fin = playUntil(p, run, 'finalboss');
  const manualRet = resolveNode(p, run, fin, false);
  assert.equal(manualRet.controlMode, 'manual');
  assert.equal(manualRet.skipTickets, null);
  assert.equal(p.countryProgress.toy.normal.clears, 1); // 既存の手動記録のみ
  finishReturn(p, run);
  assert.equal(p.auto.stats.mixedClears, 1);
});

test('中ボス完全手動: 固定報酬toy_u08と交換候補が出る', () => {
  const p = createProfile();
  const run = createRun(p, { seed: 41 });
  const mid = playUntil(p, run, 'midboss');
  const ret = resolveNode(p, run, mid, false);
  assert.ok(ret.fixedRewards.some(f => f.cardId === 'toy_u08'));
  assert.equal(p.flags.midbossFirst, true);
});

test('星座: オート解決マスは記録されず、手動解決のみ記録', () => {
  const p1 = unlockedProfile();
  const r1 = createRun(p1, { seed: 51, controlMode: 'auto' });
  const n1 = availableNodes(r1)[0];
  resolveNode(p1, r1, n1, true);
  assert.equal(constellationStatus(p1).count, 0);
  const p2 = unlockedProfile();
  const r2 = createRun(p2, { seed: 51 });
  const n2 = availableNodes(r2)[0];
  resolveNode(p2, r2, n2, false);
  assert.equal(constellationStatus(p2).count, 1);
});

test('イベント: オート解決カードはN/Rのみ（事前生成SRを使わない）', () => {
  // seed137: 初手イベント「忘れられたぬいぐるみ」の招待カードがSR
  const p = unlockedProfile();
  const run = createRun(p, { seed: 137, controlMode: 'auto' });
  const node = availableNodes(run).find(n => n.type === 'event');
  assert.ok(node);
  const state = getEventState(run, node);
  assert.ok(['SR', 'UR'].includes(CARD_META[state.inviteCardId].rarity));
  const ret = applyEventChoice(p, run, node.id, 'invite');
  assert.equal(ret.controlMode, 'auto');
  assert.ok(ret.rewards.length >= 1);
  assert.ok(ret.rewards.every(r => ['N', 'R'].includes(CARD_META[r.cardId].rarity)));
  assert.equal(constellationStatus(p).count, 0);
  assert.ok(!p.library.experiencedEvents.includes(node.eventId));
});

test('履歴保持: 手動復帰でも消えず、セーブ往復で保持される', () => {
  const p = unlockedProfile();
  const run = createRun(p, { seed: 61 });
  const node = availableNodes(run).find(n =>
    ['battle', 'elite'].includes(n.type)) || availableNodes(run)[0];
  ensureRunControl(run).mode = 'auto';
  markRunAutoUsed(run, node.id);
  beginRunBattleControl(run, node.id);
  assert.equal(battleControlClass(run, node.id), 'auto');
  run.control.mode = 'manual';
  markRunManual(run);
  assert.equal(run.control.usedAuto, true);
  assert.equal(runControlClass(run), 'mixed');
  const restored = deserializeCheckpoint(serializeCheckpoint(p, run));
  assert.equal(restored.run.control.usedAuto, true);
  assert.equal(restored.run.control.currentBattle.usedAuto, true);
  assert.equal(runControlClass(restored.run), 'mixed');
});

test('旧セーブ互換: Phase06プロフィール/ランから移行し履歴を捏造しない', () => {
  const p = unlockedProfile();
  const oldProfile = JSON.parse(serializeProfile(p));
  delete oldProfile.auto;
  oldProfile.version = PHASE06_PROFILE_VERSION;
  const migrated = deserializeProfile(JSON.stringify(oldProfile));
  assert.equal(migrated.version, PROFILE_VERSION);
  assert.deepEqual(migrated.auto.stats, createProfile().auto.stats);
  assert.equal(migrated.skip.tickets, p.skip.tickets);

  const run = createRun(p, { seed: 71 });
  const node = availableNodes(run)[0];
  resolveNode(p, run, node, false);
  const oldRun = JSON.parse(serializeRun(run));
  delete oldRun.control;
  for (const rec of Object.values(oldRun.settled)) delete rec.controlMode;
  oldRun.version = PHASE06_RUN_VERSION;
  const migratedRun = deserializeRun(JSON.stringify(oldRun));
  assert.equal(migratedRun.version, RUN_VERSION);
  assert.equal(migratedRun.control.usedAuto, false);
  assert.equal(runControlClass(migratedRun), 'manual');
});

test('改変セーブ拒否: オート戦闘のSR報酬・未解放オート使用', () => {
  const p = unlockedProfile();
  const run = createRun(p, { seed: 81, controlMode: 'auto' });
  const node = availableNodes(run)[0];
  resolveNode(p, run, node, true);
  const tampered = JSON.parse(serializeRun(run));
  const settled = Object.values(tampered.settled)[0];
  if (settled.rewards) {
    settled.rewards = ['neu_s01']; // SR想定（レア度はマスター参照）
    const rarity = CARD_META.neu_s01.rarity;
    if (['SR', 'UR'].includes(rarity))
      assert.throws(() => deserializeRun(JSON.stringify(tampered)), /restricted/);
  }
  const p2 = createProfile();
  const r2 = createRun(p2, { seed: 82 });
  r2.control.usedAuto = true;
  r2.control.mode = 'auto';
  assert.throws(() => serializeCheckpoint(p2, r2), /without manual clear/);
});

test('ヘッドレス完全オート1周: 統計分離・切符/手動記録不変・N/Rのみ', () => {
  const p = unlockedProfile();
  const before = {
    clears: p.countryProgress.toy.normal.clears,
    tickets: p.skip.tickets,
    battlesWon: p.countryProgress.toy.normal.battlesWon,
  };
  const { run, summary } = runAutoAdventure(p,
    { seed: 91, settings: { policy: 'balanced', speed: 'skip' } });
  assert.equal(summary.adventureClass, 'auto');
  assert.equal(summary.cards.SR + summary.cards.UR, 0);
  assert.equal(p.countryProgress.toy.normal.clears, before.clears);
  assert.equal(p.skip.tickets, before.tickets);
  assert.equal(p.countryProgress.toy.normal.battlesWon, before.battlesWon);
  assert.equal(p.auto.stats.autoRuns, 1);
  assert.ok(p.auto.stats.autoBattles >= 1);
  assert.equal(run.control.statsRecorded, true);
  // 二重記録防止
  finishReturn(p, run);
  assert.equal(p.auto.stats.autoRuns, 1);
});

test('方針: ルート/イベント/マリガン/AI合法手', () => {
  const p = unlockedProfile();
  const run = createRun(p, { seed: 101, controlMode: 'auto' });
  for (const policy of ['safe', 'balanced', 'reward', 'battle']) {
    const node = chooseRouteNode(run, { policy });
    assert.ok(availableNodes(run).some(n => n.id === node.id), policy);
  }
  const eventNode = { id: 'x', type: 'event', eventId: 'repair-shop' };
  p.coins = 0;
  const choice = chooseEventChoice(p, run, eventNode, EVENT_MAP['repair-shop'],
    { policy: 'safe' });
  assert.notEqual(choice.choiceId, 'heal'); // 資源不足を避ける
  const node = availableNodes(run).find(n => n.type === 'battle')
    || availableNodes(run)[0];
  beginRunBattleControl(run, node.id);
  const battle = new Battle(buildBattleConfig(p, run, node));
  const legal = battle.legalActions(0);
  const mulligan = chooseMulligan(battle.observation(0), legal);
  assert.ok(legal.some(a => JSON.stringify(a) === JSON.stringify(mulligan)));
  battle.apply(mulligan);
  let guard = 0;
  while (battle.winner === null && guard++ < 500) {
    const side = battle.current;
    const actions = battle.legalActions(side);
    const action = side === 0
      ? autoBattleAgent.choose(battle.observation(0), actions, {})
      : actions.find(a => a.type === 'endTurn');
    assert.ok(actions.some(a => JSON.stringify(a) === JSON.stringify(action)));
    battle.apply(action);
  }
  assert.notEqual(battle.winner, null);
});

test('設定正規化: 不正値は初期値へ', () => {
  const s = normalizeAutoSettings({ policy: 'x', speed: 'y', runCount: 7,
    autoStops: { elite: 'yes' } });
  assert.equal(s.policy, 'balanced');
  assert.equal(s.speed, 'x2');
  assert.equal(s.runCount, 1);
  assert.equal(s.autoStops.elite, false);
});

test('GA4: auto_complete定義・control_mode許可・同意前送信なし', () => {
  assert.ok(ANALYTICS_EVENTS.auto_complete.includes('control_mode'));
  assert.ok(ANALYTICS_EVENTS.run_end.includes('control_mode'));
  const clean = sanitizeParams('auto_complete',
    { control_mode: 'mixed', policy: 'safe', hand: 'secret', coins_gained: 10 },
    'v');
  assert.equal(clean.control_mode, 'mixed');
  assert.equal(clean.hand, undefined);
  const sent = [];
  const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const analytics = createAnalytics({ storage, send: (n, p) => sent.push([n, p]),
    environmentAllowed: true, loadTag: () => {} });
  assert.equal(analytics.track('auto_complete', { control_mode: 'auto' }), false);
  analytics.setConsent(true);
  assert.equal(analytics.track('auto_complete', { control_mode: 'auto' }, 'auto:1'), true);
  assert.equal(analytics.track('auto_complete', { control_mode: 'auto' }, 'auto:1'), false);
  assert.equal(sent.length, 1);
});
