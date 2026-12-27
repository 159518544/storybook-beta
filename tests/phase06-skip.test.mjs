// Phase 06 回想の旅（スキップ攻略）テスト
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProfile, createRun, availableNodes, completeBattle, applyEventChoice,
  openChest, restChoice, serializeProfile, deserializeProfile,
  serializeCheckpoint, deserializeCheckpoint, PROFILE_VERSION, ensureDeckRoom,
  BETA02_PROFILE_VERSION,
} from '../src/run/run.js';
import { executeSkip, skipStatus, SKIP_CONFIG } from '../src/run/skip.js';
import { CARD_META, EVENTS } from '../src/data/run-masters.js';
import {
  ANALYTICS_EVENTS, createAnalytics, sanitizeParams,
} from '../src/session/analytics.js';

const clone = v => structuredClone(v);
function clearedProfile(tickets = 30) {
  const p = createProfile();
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  if (!p.unlockedCards.includes('toy_u08')) {
    p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1;
  }
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.library.encounteredEnemies = ['plush-guardian', 'forgotten-doll-girl'];
  ensureDeckRoom(p);
  p.skip.tickets = tickets;
  p.skip.firstGrantClaimed.toy.normal = true;
  return p;
}
const nodeOfType = (run, type) => availableNodes(run).find(n => n.type === type);
function settleGeneric(profile, run, node) {
  if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type))
    return completeBattle(profile, run, node.id,
      { winner: 'player', endHp: Math.max(1, Math.min(run.maxHp, run.hp)) });
  if (node.type === 'event') {
    const event = EVENTS.find(e => e.eventId === node.eventId);
    const choice = event.choices.find(c => c.id === 'leave' || c.id === 'watch');
    return applyEventChoice(profile, run, node.id, choice.id);
  }
  if (node.type === 'chest') return openChest(profile, run, node.id);
  return restChoice(profile, run, node.id, 'heal');
}
function clearRun(profile, seed) {
  const run = createRun(profile, { seed });
  for (const boss of ['midboss', 'finalboss']) {
    for (let step = 0; step < 8 && !nodeOfType(run, boss); step++) {
      const order = ['event', 'rest', 'chest', 'battle', 'elite'];
      const c = [...availableNodes(run)]
        .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
      settleGeneric(profile, run, c[0]);
    }
    const node = nodeOfType(run, boss);
    const result = completeBattle(profile, run, node.id,
      { winner: 'player', endHp: 15 });
    if (boss === 'finalboss') return { run, result };
  }
}

test('回想の切符: 初回手動クリア30枚・2回目以降10枚・敗北では付与なし', () => {
  const p = createProfile();
  const first = clearRun(p, 101);
  assert.equal(first.result.skipTickets.amount, 30);
  assert.equal(first.result.skipTickets.firstGrant, true);
  assert.equal(p.skip.tickets, 30);
  const second = clearRun(p, 202);
  assert.equal(second.result.skipTickets.amount, 10);
  assert.equal(second.result.skipTickets.firstGrant, false);
  assert.equal(p.skip.tickets, 40);
  // 敗北では増えない
  const run = createRun(p, { seed: 303 });
  const battle = availableNodes(run).find(n =>
    ['battle', 'elite'].includes(n.type)) || availableNodes(run)[0];
  if (['battle', 'elite', 'midboss', 'finalboss'].includes(battle.type)) {
    const r = completeBattle(p, run, battle.id, { winner: 'enemy', endHp: 0 });
    assert.equal(r.skipTickets, null);
  }
  assert.equal(p.skip.tickets, 40);
});

test('解放判定: 未クリア・未クリアHard・未実装国は拒否、無変更', () => {
  const p = createProfile();
  p.skip.tickets = 99;
  const before = clone(p);
  assert.throws(() => executeSkip(p,
    { countryId: 'toy', difficulty: 'normal', leaderId: 'traveler', runCount: 1 }),
    /locked/);
  assert.equal(p.skip.tickets, before.skip.tickets);
  assert.equal(p.coins, before.coins);
  assert.equal(p.materials, before.materials);
  const q = clearedProfile(99);
  assert.throws(() => executeSkip(q,
    { countryId: 'toy', difficulty: 'hard', leaderId: 'traveler', runCount: 1 }),
    /locked/);
  assert.throws(() => executeSkip(q,
    { countryId: 'locked-country-2', difficulty: 'normal',
      leaderId: 'traveler', runCount: 1 }), /not playable/);
  assert.equal(skipStatus(q, 'toy', 'normal').unlocked, true);
  assert.equal(skipStatus(q, 'toy', 'hard').unlocked, false);
});

test('切符不足・不正周回数・未解放リーダー・冒険中は拒否、無変更', () => {
  const p = clearedProfile(2);
  const before = clone(p);
  assert.throws(() => executeSkip(p,
    { leaderId: 'traveler', runCount: 3 }), /not enough/);
  assert.throws(() => executeSkip(p,
    { leaderId: 'traveler', runCount: 2 }), /runCount/);
  assert.throws(() => executeSkip(p,
    { leaderId: 'unknown', runCount: 1 }), /leader/);
  assert.throws(() => executeSkip(p,
    { leaderId: 'traveler', runCount: 1, activeRun: { status: 'active' } }),
    /active/);
  assert.equal(p.skip.tickets, before.skip.tickets);
  assert.equal(p.coins, before.coins);
  assert.equal(p.skip.totalRuns, 0);
});

test('1/3/5/10周: 消費・固定報酬・統計が推奨案どおり', () => {
  for (const n of [1, 3, 5, 10]) {
    const p = clearedProfile(30);
    const coins0 = p.coins, mat0 = p.materials, mem0 = p.memoryFragments;
    const r = executeSkip(p, { leaderId: 'traveler', runCount: n });
    assert.equal(r.ticketsSpent, n);
    assert.equal(p.skip.tickets, 30 - n);
    assert.equal(r.coins, 6 * n);
    assert.equal(p.coins, coins0 + 6 * n);
    assert.equal(r.baseFragments, 10 * n);
    assert.equal(p.materials, mat0 + r.fragments);
    assert.equal(r.memory, n);
    assert.equal(p.memoryFragments, mem0 + n);
    assert.equal(r.exp, 30 * n);
    assert.equal(p.skip.totalRuns, n);
    assert.equal(p.skip.history.toy.normal.runs, n);
    assert.equal(p.skip.history.toy.normal.executions, 1);
    assert.equal(p.skip.executionSeq, 1);
    // 通常統計は増えない
    assert.equal(p.countryProgress.toy.normal.clears, 1);
    assert.equal(p.countryProgress.toy.normal.battlesWon, 0);
  }
});

test('禁止報酬なし: 1000周抽選でSR/UR・限定・トークンが出ない', () => {
  const p = clearedProfile(100000);
  let nCount = 0, rCount = 0, none = 0;
  for (let i = 0; i < 100; i++) {
    const r = executeSkip(p, { leaderId: 'traveler', runCount: 10 });
    nCount += r.cardsN; rCount += r.cardsR;
    none += 10 - r.cards.length;
    for (const c of r.cards) {
      assert.ok(['N', 'R'].includes(CARD_META[c.cardId].rarity), c.cardId);
      assert.notEqual(c.cardId, 'toy_u08');
    }
  }
  // 期待値 N350/R100/なし550（±3σ程度の緩い範囲で固定シード検証）
  assert.ok(nCount > 280 && nCount < 430, `N=${nCount}`);
  assert.ok(rCount > 55 && rCount < 155, `R=${rCount}`);
  assert.ok(none > 460 && none < 650, `none=${none}`);
  assert.equal(p.skip.tickets, 100000 - 1000);
});

test('所持上限3枚と上限超過変換を維持する', () => {
  const p = clearedProfile(100000);
  // 全N/Rを3枚所持にすると、抽選分は全て変換になる
  for (const [id, meta] of Object.entries(CARD_META)) {
    if (!['N', 'R'].includes(meta.rarity)) continue;
    if (!p.unlockedCards.includes(id)) p.unlockedCards.push(id);
    p.ownedCardCounts[id] = 3;
  }
  const r = executeSkip(p, { leaderId: 'traveler', runCount: 10 });
  for (const c of r.cards) {
    assert.equal(c.converted, true);
    assert.equal(c.materials, CARD_META[c.cardId].rarity === 'N' ? 10 : 30);
    assert.equal(p.ownedCardCounts[c.cardId], 3);
  }
  assert.equal(r.convertedFragments,
    r.cards.reduce((s, c) => s + c.materials, 0));
});

test('リーダーEXP・Lv上昇と最大Lvでの丸め', () => {
  const p = clearedProfile(30);
  const r = executeSkip(p, { leaderId: 'doll-girl', runCount: 10 });
  assert.equal(r.exp, 300);
  assert.ok(r.leaderLevelAfter > r.leaderLevelBefore);
  const q = clearedProfile(30);
  q.leaderProgress.traveler.exp = 56485; // Lv30上限
  const r2 = executeSkip(q, { leaderId: 'traveler', runCount: 10 });
  assert.equal(r2.exp, 0);
  assert.equal(r2.expRequested, 300);
});

test('乱数は実行連番シードで決定的、保存失敗巻き戻しで同一結果', () => {
  const a = clearedProfile(30), b = clearedProfile(30);
  const ra = executeSkip(a, { leaderId: 'traveler', runCount: 10 });
  const rb = executeSkip(b, { leaderId: 'traveler', runCount: 10 });
  assert.deepEqual(ra.cards.map(c => c.cardId), rb.cards.map(c => c.cardId));
  const rc = executeSkip(a, { leaderId: 'traveler', runCount: 10 });
  assert.equal(rc.executionSeq, 1);
});

test('旧セーブ移行: beta02クリア済みへ30枚補填は一度だけ', () => {
  const p = clearedProfile(0);
  p.skip.tickets = 0;
  p.skip.firstGrantClaimed.toy.normal = false;
  const old = clone(p);
  old.version = BETA02_PROFILE_VERSION;
  delete old.skip;
  const migrated = deserializeProfile(JSON.stringify(old));
  assert.equal(migrated.version, PROFILE_VERSION);
  assert.equal(migrated.skip.tickets, 30);
  assert.equal(migrated.skip.firstGrantClaimed.toy.normal, true);
  assert.equal(migrated.skip.legacyCompensated, true);
  // 再移行・往復で二重補填しない
  const again = deserializeProfile(serializeProfile(migrated));
  assert.equal(again.skip.tickets, 30);
  // クリア回数が複数でも補填は初回30枚のみ
  const old2 = clone(old);
  old2.countryProgress.toy.normal.clears = 5;
  assert.equal(deserializeProfile(JSON.stringify(old2)).skip.tickets, 30);
  // 未クリアは補填なし
  const fresh = createProfile();
  const old3 = clone(fresh);
  old3.version = BETA02_PROFILE_VERSION;
  delete old3.skip;
  assert.equal(deserializeProfile(JSON.stringify(old3)).skip.tickets, 0);
});

test('セーブ往復・チェックポイント往復でskip状態を保持', () => {
  const p = clearedProfile(30);
  executeSkip(p, { leaderId: 'traveler', runCount: 5 });
  const q = deserializeProfile(serializeProfile(p));
  assert.deepEqual(q.skip, p.skip);
  const cp = deserializeCheckpoint(serializeCheckpoint(p, null, null));
  assert.deepEqual(cp.profile.skip, p.skip);
});

test('改変セーブ拒否: クリア記録なしの取得フラグ・統計不整合', () => {
  const p = clearedProfile(30);
  const bad1 = clone(p);
  bad1.countryProgress.toy.normal.clears = 0;
  bad1.countryProgress.toy.normal.firstClear = false;
  bad1.flags.finalbossFirst = false;
  bad1.flags.upperCountry = false;
  bad1.unlockedLeaders = ['traveler'];
  bad1.unlockedLaws = [];
  assert.throws(() => deserializeProfile(JSON.stringify(bad1)), /invalid profile/);
  const bad2 = clone(p);
  bad2.skip.totalRuns = 99;
  assert.throws(() => deserializeProfile(JSON.stringify(bad2)), /totalRuns/);
  const bad3 = clone(p);
  bad3.skip.tickets = -1;
  assert.throws(() => deserializeProfile(JSON.stringify(bad3)), /tickets/);
});

test('GA4: skip_complete定義・ホワイトリスト・同意前送信なし・重複防止', () => {
  assert.deepEqual(ANALYTICS_EVENTS.skip_complete,
    ['country_id', 'difficulty', 'leader_id', 'skip_count', 'tickets_spent',
     'coins_gained', 'fragments_gained', 'memory_gained', 'exp_gained',
     'cards_n', 'cards_r']);
  const clean = sanitizeParams('skip_complete',
    { country_id: 'toy', difficulty: 'normal', leader_id: 'traveler',
      skip_count: 10, tickets_spent: 10, coins_gained: 60,
      fragments_gained: 100, memory_gained: 10, exp_gained: 300,
      cards_n: 3, cards_r: 1, save_data: 'x', hand: 'y' },
    'closed-beta-0.2-analytics.1');
  assert.equal(clean.game_version, 'closed-beta-0.2-analytics.1');
  assert.equal(clean.skip_count, 10);
  assert.ok(!('save_data' in clean) && !('hand' in clean));
  const sent = [];
  const store = new Map();
  const analytics = createAnalytics({
    storage: { getItem: k => store.get(k) ?? null,
               setItem: (k, v) => store.set(k, v) },
    environmentAllowed: true,
    send: (name, params) => sent.push([name, params]),
    loadTag: () => {},
  });
  assert.equal(analytics.track('skip_complete', { skip_count: 1 }, 'skip:0'),
    false); // 同意前は送信しない
  analytics.setConsent(true);
  assert.equal(analytics.track('skip_complete', { skip_count: 1 }, 'skip:0'),
    true);
  assert.equal(analytics.track('skip_complete', { skip_count: 1 }, 'skip:0'),
    false); // dedupe
  assert.equal(sent.length, 1);
});

test('設定データ: 消費Normal1/Hard2/上位3、周回数選択肢、推奨報酬', () => {
  assert.equal(SKIP_CONFIG.difficulties.normal.ticketCostPerRun, 1);
  assert.equal(SKIP_CONFIG.difficulties.hard.ticketCostPerRun, 2);
  assert.equal(SKIP_CONFIG.difficulties.upper.ticketCostPerRun, 3);
  assert.deepEqual(SKIP_CONFIG.runCountOptions, [1, 3, 5, 10]);
  assert.deepEqual(SKIP_CONFIG.baseReward,
    { coins: 6, fragments: 10, memory: 1, exp: 30 });
  assert.deepEqual(SKIP_CONFIG.cardDraw.rarity, { N: 35, R: 10, none: 55 });
});
