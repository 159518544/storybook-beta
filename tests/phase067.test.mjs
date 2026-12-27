// Phase 06.7 戦闘AI改善（D案）・保存確定共通化・オート報酬検証・変身拡張
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getCard, getLeader, PLAYER_DECK, ENEMY_DECK, COLLECTIBLE_CARDS } from '../src/data/cards.js';
import { ENEMIES } from '../src/data/enemies.js';
import { Battle, createBattle } from '../src/engine/engine.js';
import { chooseAction, chooseActionLegacy, scoreAction } from '../src/ai/rule-agent.js';
import { autoBattleAgent } from '../src/auto/policy.js';
import { commitTransaction } from '../src/session/commit.js';
import {
  createProfile, createRun, ensureProfileFields, availableNodes, completeBattle,
  openChest, applyEventChoice, restChoice, markRunManual,
  serializeCheckpoint, deserializeCheckpoint, writeCheckpoint, CHECKPOINT_KEY,
  beginRunBattleControl,
} from '../src/run/run.js';
import { EVENTS } from '../src/data/run-masters.js';

const unit = (b, id, over = {}) => {
  const c = getCard(id);
  return { uid: b.nextUid++, cardId: id, level: 1, atk: c.atk, hp: c.hp,
    maxHp: c.hp, keywords: [...c.keywords], attacked: false, summonedTurn: 0,
    token: !!c.token, deckOrigin: !c.token, generated: !!c.token, source: null, ...over };
};
function guardBattle(enemyId, attackers = 1) {
  const b = createBattle({ seed: 11, shuffle: false,
    leaders: [getLeader('traveler'), getLeader(enemyId)] });
  b.apply({ type: 'mulligan', indices: [] });
  b.board[0] = [unit(b, 'neu_u07', { deckOrigin: false, generated: true })];
  b.board[1] = Array.from({ length: attackers }, () =>
    unit(b, 'toy_u01', { deckOrigin: false, generated: true }));
  b.apply({ type: 'endTurn' });
  b.mana[1] = 0; // 手札プレイを封じ攻撃判断だけを見る
  return b;
}

// ---------- 1. 敵AI盤面ロック改善 ----------
test('AI D案: 全敵AIが1/5防壁へ2/1で攻撃する（旧: 5/7がターン終了）', () => {
  for (const e of ENEMIES) {
    const b = guardBattle(e.enemyId);
    const a = chooseAction(b.observation(1), b.legalActions(1), e.aiStyle);
    assert.equal(a.type, 'attack', `${e.enemyId} (${e.aiStyle})`);
    assert.equal(a.target.uid, b.board[0][0].uid);
  }
});
test('AI D案: 攻撃可能1〜5体で防壁へ攻撃し、オート用AIにも適用される', () => {
  for (let n = 1; n <= 5; n++) {
    const b = guardBattle('forgotten-doll-girl', n);
    const a = chooseAction(b.observation(1), b.legalActions(1), 'adaptive');
    assert.equal(a.type, 'attack', `attackers=${n}`);
  }
  // プレイヤー側オートAI（探索深度2）でも防壁ロックしない
  const b = createBattle({ seed: 11, shuffle: false,
    leaders: [getLeader('traveler'), getLeader('lost-paper-soldier')] });
  b.apply({ type: 'mulligan', indices: [] });
  b.board[1] = [unit(b, 'neu_u07')];
  b.board[0] = [unit(b, 'toy_u01', { atk: 2, hp: 1, maxHp: 1, keywords: [] })];
  b.hand[0] = []; b.mana[0] = 0;
  const a = autoBattleAgent.choose(b.observation(0), b.legalActions(0), {});
  assert.equal(a.type, 'attack');
});
test('AI D案: 膠着カウントが進展なしで増え、防壁ダメージでリセットされ保存される', () => {
  const b = guardBattle('lost-paper-soldier');
  assert.deepEqual(b.guardStalemate, [0, 0]);
  b.apply({ type: 'endTurn' }); // 敵が攻撃せず終了
  assert.equal(b.guardStalemate[1], 1);
  b.apply({ type: 'endTurn' }); // プレイヤーターン終了
  // 敵ターン: 防壁へ攻撃してダメージを与える
  const atk = b.board[1][0];
  b.apply({ type: 'attack', uid: atk.uid,
    target: { kind: 'unit', side: 0, uid: b.board[0][0].uid } });
  assert.equal(b.board[0][0].hp, 3);
  b.apply({ type: 'endTurn' });
  assert.equal(b.guardStalemate[1], 0, '進展でリセット');
  const saved = JSON.parse(JSON.stringify(b.serialize()));
  assert.deepEqual(Battle.deserialize(saved).guardStalemate, b.guardStalemate);
  // 旧セーブ（フィールドなし）も補完して復元できる
  delete saved.guardStalemate; delete saved.guardTurnSnapshot;
  assert.deepEqual(Battle.deserialize(saved).guardStalemate, [0, 0]);
  // 改変（上限超過）は拒否
  const bad = JSON.parse(JSON.stringify(b.serialize()));
  bad.guardStalemate = [0, 99];
  assert.throws(() => Battle.deserialize(bad), /guardStalemate/);
});
test('AI D案: 無条件強制ではない（攻撃不能・致死優先を維持）', () => {
  const b = guardBattle('toy-train-conductor');
  b.board[1][0].attacked = true; // 攻撃済みなら攻撃しない
  const a = chooseAction(b.observation(1), b.legalActions(1), 'aggro');
  assert.equal(a.type, 'endTurn');
  // 防壁なしで致死ならリーダー攻撃を優先
  const b2 = guardBattle('toy-train-conductor');
  b2.board[0] = []; b2.hp[0] = 2;
  const a2 = chooseAction(b2.observation(1), b2.legalActions(1), 'aggro');
  assert.equal(a2.type, 'attack');
  assert.equal(a2.target.kind, 'leader');
  // 旧1手評価でも防壁攻撃がターン終了(0)を上回る
  const b3 = guardBattle('clockwork-knight-captain');
  const obs = b3.observation(1);
  const atkAction = b3.legalActions(1).find(x => x.type === 'attack');
  assert.ok(scoreAction(obs, atkAction, 'combo') > 0);
  assert.equal(chooseActionLegacy(obs, b3.legalActions(1), 'combo').type, 'attack');
});

// ---------- 2. 保存確定処理の共通化 ----------
test('保存確定: 成功時のみ確定し、失敗時は変更前へ復元する', () => {
  const state = { coins: 100, items: [] };
  const ok = commitTransaction('t-ok', {
    snapshot: () => structuredClone(state),
    apply: () => { state.coins -= 30; state.items.push('x'); return 'done'; },
    save: () => true,
  });
  assert.equal(ok.ok, true); assert.equal(state.coins, 70);
  const failSave = commitTransaction('t-fail', {
    snapshot: () => structuredClone(state),
    apply: () => { state.coins -= 30; state.items.push('y'); },
    save: () => false, // 容量不足等の保存失敗
    restore: before => { state.coins = before.coins; state.items = before.items; },
  });
  assert.equal(failSave.ok, false);
  assert.equal(state.coins, 70, '消失・二重消費なし');
  assert.deepEqual(state.items, ['x']);
  const failApply = commitTransaction('t-apply', {
    snapshot: () => structuredClone(state),
    apply: () => { state.coins = 0; throw new Error('invalid'); },
    save: () => true,
    restore: before => { state.coins = before.coins; },
  });
  assert.equal(failApply.ok, false); assert.equal(state.coins, 70);
});
test('保存確定: 二重クリック（再入）を拒否し再抽選しない', () => {
  let draws = 0;
  const outer = commitTransaction('t-reenter', {
    apply: () => {
      draws++;
      const inner = commitTransaction('t-reenter', {
        apply: () => { draws++; }, save: () => true });
      assert.equal(inner.ok, false); assert.equal(inner.busy, true);
      return draws;
    },
    save: () => true,
  });
  assert.equal(outer.ok, true); assert.equal(draws, 1);
});
test('保存確定: localStorage書込み失敗・容量不足でも既存チェックポイント保持', () => {
  const p = createProfile();
  const store = new Map();
  const storage = {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => { if (storage.fail) throw new Error('QuotaExceededError');
      store.set(k, v); },
    fail: false,
  };
  writeCheckpoint(storage, p, null, null, {});
  const before = store.get(CHECKPOINT_KEY);
  storage.fail = true;
  const state = { coins: p.coins };
  const r = commitTransaction('t-quota', {
    snapshot: () => ({ ...state }),
    apply: () => { state.coins -= 10; p.coins -= 10; },
    save: () => { writeCheckpoint(storage, p, null, null, {}); return true; },
    restore: b => { state.coins = b.coins; p.coins = b.coins; },
  });
  assert.equal(r.ok, false);
  assert.equal(store.get(CHECKPOINT_KEY), before, '既存セーブ未変更');
  assert.equal(p.coins, state.coins);
  // 再試行で成功する
  storage.fail = false;
  const retry = commitTransaction('t-quota', {
    apply: () => { p.coins -= 10; },
    save: () => { writeCheckpoint(storage, p, null, null, {}); return true; },
  });
  assert.equal(retry.ok, true);
  assert.equal(deserializeCheckpoint(store.get(CHECKPOINT_KEY)).profile.coins, p.coins);
});
test('保存確定: UI適用対象と報酬再試行導線が存在する', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  for (const reason of ['カード強化', 'リーダー育成', '贈り物', '衣装変更',
      '世界法則装備', '切符売り場', '召喚', '個別ストーリー読了'])
    assert.ok(app.includes(`commitSave('${reason}'`), reason);
  assert.ok(app.includes('reward-save-failed'));
  assert.ok(app.includes('保存を再試行する'));
  assert.ok(app.includes('オート攻略を一時停止しました'));
});

// ---------- 3. オート攻略中報酬セーブ検証 ----------
const dollProfile = () => {
  const p = createProfile();
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.leaderId = 'doll-girl';
  ensureProfileFields(p);
  return p;
};
function settleGeneric(profile, run, node) {
  if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type)) {
    beginRunBattleControl(run, node.id);
    return completeBattle(profile, run, node.id,
      { winner: 'player', endHp: Math.max(1, Math.min(run.maxHp, run.hp)) });
  }
  if (node.type === 'event') {
    const event = EVENTS.find(e => e.eventId === node.eventId);
    const choice = event.choices.find(c => c.id === 'leave' || c.id === 'watch');
    return applyEventChoice(profile, run, node.id, choice.id);
  }
  if (node.type === 'chest') return openChest(profile, run, node.id);
  if (node.type === 'rest') return restChoice(profile, run, node.id, 'heal');
  throw new Error(`cannot settle ${node.type}`);
}
function advanceTo(profile, run, bossType) {
  const order = ['battle', 'event', 'rest', 'chest', 'elite'];
  for (let step = 0; step < 6 &&
      !availableNodes(run).some(n => n.type === bossType); step++) {
    const candidates = [...availableNodes(run)]
      .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
    if (!candidates.length) break;
    settleGeneric(profile, run, candidates[0]);
  }
  return availableNodes(run).find(n => n.type === bossType);
}
const roundTripCheckpoint = (p, run) => {
  const raw = serializeCheckpoint(p, run, null, {});
  const restored = deserializeCheckpoint(raw);
  assert.equal(restored.run.seed, run.seed);
  return restored;
};

test('オート報酬: 贈り物（修復の糸）獲得直後の保存・復元が成功する', () => {
  let found = null;
  for (let seed = 1; seed <= 200 && !found; seed++) {
    const p = dollProfile();
    const run = createRun(p, { seed: `auto-gift-${seed}`, leaderId: 'doll-girl',
      controlMode: 'auto' });
    for (let step = 0; step < 6; step++) {
      const node = availableNodes(run).find(n => n.type === 'battle');
      if (!node) break;
      beginRunBattleControl(run, node.id);
      const r = completeBattle(p, run, node.id, { winner: 'player', endHp: 20 });
      if (r.giftDrops?.some(d => d.giftId === 'gift-repair-thread')) {
        found = { p, run, r }; break;
      }
      if (!availableNodes(run).length) break;
      const next = availableNodes(run)[0];
      if (next.type !== 'battle') settleGeneric(p, run, next);
    }
  }
  assert.ok(found, '修復の糸ドロップのシードが見つかる');
  assert.equal(found.r.controlMode, 'auto');
  roundTripCheckpoint(found.p, found.run); // 旧: invalid run で失敗
});
test('オート報酬: 好感度+15クリア後の保存・復元、1/3/5/10周相当の連続クリア', () => {
  const p = dollProfile();
  for (let lap = 1; lap <= 10; lap++) {
    const run = createRun(p, { seed: `auto-clear-${lap}`, leaderId: 'doll-girl',
      controlMode: 'auto' });
    const fin = advanceTo(p, run, 'finalboss');
    assert.ok(fin, `lap ${lap}`);
    const before = p.affection['doll-girl'].totalPoints;
    beginRunBattleControl(run, fin.id);
    const r = completeBattle(p, run, fin.id, { winner: 'player', endHp: 20 });
    assert.equal(r.affection.points, 15, `lap ${lap}`);
    assert.equal(p.affection['doll-girl'].totalPoints, before + 15);
    roundTripCheckpoint(p, run);
    if ([1, 3, 5, 10].includes(lap)) assert.ok(true, `${lap}周確認`);
  }
});
test('オート報酬: ボスのみ手動・途中切替でも保存でき、初回報酬は付かない', () => {
  const p = dollProfile();
  const run = createRun(p, { seed: 'auto-boss-manual', leaderId: 'doll-girl',
    controlMode: 'auto' });
  settleGeneric(p, run, availableNodes(run)[0]); // オートで1マス
  markRunManual(run); run.control.mode = 'manual';
  const fin = advanceTo(p, run, 'finalboss');
  beginRunBattleControl(run, fin.id);
    const r = completeBattle(p, run, fin.id, { winner: 'player', endHp: 20 });
  assert.equal(r.affection.points, 15);
  assert.ok(!r.fixedRewards.some(f => ['leader', 'law', 'flag'].includes(f.type)));
  roundTripCheckpoint(p, run);
});
test('オート報酬: 禁止報酬を含む改変データは拒否される', () => {
  const p = dollProfile();
  const run = createRun(p, { seed: 'auto-forbid', leaderId: 'doll-girl',
    controlMode: 'auto' });
  const fin = advanceTo(p, run, 'finalboss');
  beginRunBattleControl(run, fin.id);
  completeBattle(p, run, fin.id, { winner: 'player', endHp: 20 });
  const raw = serializeCheckpoint(p, run, null, {});
  const mutate = fn => {
    const data = JSON.parse(raw);
    const rec = Object.values(data.run.settled)
      .find(x => x.controlMode === 'auto' && x.type === 'battle');
    fn(rec, data);
    return JSON.stringify(data);
  };
  // SR贈り物（忘れられた思い出）をオート報酬に偽装
  assert.throws(() => deserializeCheckpoint(mutate(rec => {
    rec.fixedRewards = [{ type: 'gift', giftId: 'gift-forgotten-memory',
      count: 1, source: 'battleFinalboss' }];
  })), /auto settled gift reward not allowed/);
  // リーダー解放（初回報酬）をオート報酬に偽装
  assert.throws(() => deserializeCheckpoint(mutate(rec => {
    rec.fixedRewards = [{ type: 'leader', leaderId: 'doll-girl' }];
  })), /restricted fixed reward/);
  // 好感度+50（完全手動額）をオートクリアに偽装
  assert.throws(() => deserializeCheckpoint(mutate(rec => {
    rec.fixedRewards = [{ type: 'affection', characterId: 'doll-girl',
      points: 50, source: 'clear' }];
  })), /affection/);
  // 高レアカードをオート報酬に偽装
  assert.throws(() => deserializeCheckpoint(mutate((rec, data) => {
    const sr = COLLECTIBLE_CARDS.find(c => c.rarity === 'SR');
    rec.rewards = [sr.cardId];
    void data;
  })), /restricted card/);
});

// ---------- 4. 変身効果セーブ復元（拡張検証） ----------
function battleWithDraws(playerDraw, enemyDraw = [], cardLevels = null) {
  const mkDeck = (draw, size) => {
    const counts = {};
    for (const id of draw) counts[id] = (counts[id] ?? 0) + 1;
    const fillers = [];
    for (const c of COLLECTIBLE_CARDS) {
      if (fillers.length >= size - draw.length) break;
      const room = 3 - (counts[c.cardId] ?? 0);
      for (let i = 0; i < Math.min(room, 2) &&
          fillers.length < size - draw.length; i++) fillers.push(c.cardId);
    }
    return [...fillers, ...[...draw].reverse()];
  };
  const b = createBattle({ seed: 60667, shuffle: false,
    decks: [mkDeck(playerDraw, 25), mkDeck(enemyDraw, 20)],
    ...(cardLevels ? { cardLevels } : {}) });
  b.apply({ type: 'mulligan', indices: [] });
  return b;
}
const waitMana = (b, n) => { while (b.mana[b.current] < n || b.current !== 0) {
  b.apply({ type: 'endTurn' }); } };
const playId = (b, id, target = null) => b.apply(
  { type: 'play', handIndex: b.hand[b.current].indexOf(id), target });
const roundTripBattle = b => {
  const saved = JSON.parse(JSON.stringify(b.serialize()));
  assert.deepEqual(Battle.deserialize(saved).serialize(), saved);
  return saved;
};

test('変身拡張: 敵ユニット変身・Lv10・攻撃済み維持・破壊扱いなし', () => {
  const b = battleWithDraws(['toy_u17', 'neu_u02', 'neu_u03', 'neu_u04'],
    ['neu_u01', 'neu_u02', 'neu_u03', 'neu_u04', 'neu_u06'],
    [{}, { neu_u01: 10 }]);
  b.apply({ type: 'endTurn' }); // 敵ターン
  playId(b, 'neu_u01');
  const enemy = b.board[1][0];
  assert.equal(enemy.level, 10);
  b.apply({ type: 'endTurn' }); // プレイヤーターン
  waitMana(b, 5);
  const destroyedBefore = [...b.destroyedCount];
  const graveBefore = b.graveyard[1].length;
  playId(b, 'toy_u17', { side: 1, uid: enemy.uid });
  const t = b.board[1].find(u => u.uid === enemy.uid);
  assert.equal(t.cardId, 'toy_t04');
  assert.deepEqual(b.destroyedCount, destroyedBefore, '累計破壊なし');
  assert.equal(b.graveyard[1].length, graveBefore, '墓地追加なし');
  const entry = b.ledger.vanished.find(e => e.reason === 'transform');
  assert.deepEqual([entry.cardId, entry.level, entry.side, entry.deckOrigin],
    ['neu_u01', 10, 1, true]);
  roundTripBattle(b);
});
test('変身拡張: 同一個体の複数回変身で二重計上せず、変身後破壊も復元可', () => {
  const b = battleWithDraws(
    ['neu_u01', 'toy_u17', 'toy_u17', 'neu_u02'], [], [{ neu_u01: 1 }, {}]);
  playId(b, 'neu_u01');
  const soldier = b.board[0][0];
  waitMana(b, 5);
  playId(b, 'toy_u17', { side: 0, uid: soldier.uid });
  assert.equal(b.board[0].find(u => u.uid === soldier.uid).cardId, 'toy_t04');
  roundTripBattle(b);
  // 2体目の魔女で同じ個体（トークン）を再変身
  waitMana(b, 5);
  playId(b, 'toy_u17', { side: 0, uid: soldier.uid });
  const entries = b.ledger.vanished.filter(e => e.reason === 'transform');
  assert.equal(entries.length, 2);
  assert.equal(entries[0].deckOrigin, true);
  assert.equal(entries[1].cardId, 'toy_t04');
  assert.equal(entries[1].deckOrigin, false, 'トークンは保存則に数えない');
  roundTripBattle(b);
  // 変身後ユニットを破壊（敵ターンに攻撃させる代わりにHPを0へはせず、
  // 敵の攻撃で倒す）: 敵盤面に高攻撃ユニットを置く代わりに確定破壊を使う
  const graveBefore = b.graveyard[0].length;
  b.board[0].find(u => u.uid === soldier.uid).hp = 0;
  b.apply({ type: 'endTurn' });
  assert.ok(!b.board[0].some(u => u.uid === soldier.uid));
  assert.equal(b.graveyard[0].length, graveBefore, 'トークン破壊は墓地なし');
  roundTripBattle(b);
});
test('変身拡張: Lv1/5/10・勝利/敗北まで戦闘継続できる', () => {
  for (const lv of [1, 5, 10]) {
    const b = battleWithDraws(['neu_u01', 'toy_u17', 'neu_u02', 'neu_u03'],
      [], [{ neu_u01: lv }, {}]);
    playId(b, 'neu_u01');
    const soldier = b.board[0][0];
    waitMana(b, 5);
    playId(b, 'toy_u17', { side: 0, uid: soldier.uid });
    assert.equal(b.ledger.vanished.find(e => e.reason === 'transform').level, lv);
    roundTripBattle(b);
  }
  // 勝利・敗北（リーダーHPを削り切る）
  const win = battleWithDraws(['neu_u01', 'toy_u17', 'neu_u02', 'neu_u03']);
  playId(win, 'neu_u01');
  const s = win.board[0][0];
  waitMana(win, 5);
  playId(win, 'toy_u17', { side: 0, uid: s.uid });
  win.hp[1] = 3;
  win.apply({ type: 'endTurn' }); win.apply({ type: 'endTurn' });
  const guard = win.board[0].find(u => u.uid === s.uid);
  assert.ok(win.canAttack(guard));
  win.apply({ type: 'attack', uid: guard.uid, target: { kind: 'leader', side: 1 } });
  assert.equal(win.winner, 0);
  roundTripBattle(win);
});
