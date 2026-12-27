// Phase 02.1 セーブ・報酬・解放条件の整合性監査テスト
// 既存 phase02-run.test.mjs と重複しない観点（再読込を跨ぐ二重獲得、失敗時の
// 原子性、固定報酬の2回目、最終ボス敗北、壊れたセーブの型/構造不整合等）を担う。
import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS } from '../src/data/run-masters.js';
import {
  createProfile, createRun, availableNodes, completeBattle, openChest,
  getEventState, applyEventChoice, restChoice, validateDeckEdit, retreat,
  finishReturn, grantCards, serializeProfile, deserializeProfile,
  serializeRun, deserializeRun,
} from '../src/run/run.js';

// ---- 補助 ----
const nodeOfType = (run, type) => availableNodes(run).find((n) => n.type === type);

function leaveEvent(profile, run) {
  const node = nodeOfType(run, 'event');
  const event = EVENTS.find((e) => e.eventId === node.eventId);
  const choice = event.choices.find((c) => c.id === 'leave' || c.id === 'watch');
  return applyEventChoice(profile, run, node.id, choice.id);
}

// Phase 03.2 星座マップ対応: マス内容はランダム生成のため、
// 目的のマスが第1段階にあるシードを決定的に探す／汎用にマスを確定して進む。
function runWithAvailable(profile, type, startSeed = 1) {
  for (let seed = startSeed; seed < startSeed + 500; seed++) {
    const run = createRun(profile, { seed });
    if (nodeOfType(run, type)) return run;
  }
  throw new Error(`no seed with available ${type}`);
}
function settleGeneric(profile, run, node) {
  if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type))
    return completeBattle(profile, run, node.id,
      { winner: 'player', endHp: Math.max(1, Math.min(run.maxHp, run.hp)) });
  if (node.type === 'event') {
    const event = EVENTS.find((e) => e.eventId === node.eventId);
    const choice = event.choices.find((c) => c.id === 'leave' || c.id === 'watch');
    return applyEventChoice(profile, run, node.id, choice.id);
  }
  if (node.type === 'chest') return openChest(profile, run, node.id);
  if (node.type === 'rest') return restChoice(profile, run, node.id, 'heal');
  throw new Error(`cannot settle ${node.type}`);
}
function advanceToBoss(profile, run, bossType) {
  const order = ['event', 'rest', 'chest', 'battle', 'elite'];
  for (let step = 0; step < 6 && !nodeOfType(run, bossType); step++) {
    const candidates = [...availableNodes(run)]
      .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
    if (!candidates.length) break;
    settleGeneric(profile, run, candidates[0]);
  }
  return nodeOfType(run, bossType);
}

function runWithLinked(profile, firstType, secondType, startSeed = 1) {
  for (let seed = startSeed; seed < startSeed + 1000; seed++) {
    const run = createRun(profile, { seed });
    const first = availableNodes(run).find(n => n.type === firstType &&
      n.links.some(id => run.map.layers[1].find(m => m.id === id)?.type === secondType));
    if (first) return { run, first };
  }
  throw new Error(`no seed with ${firstType} -> ${secondType}`);
}
function runWithAvailableTypes(profile, types, startSeed = 1) {
  for (let seed = startSeed; seed < startSeed + 1000; seed++) {
    const run = createRun(profile, { seed });
    if (types.every(t => nodeOfType(run, t))) return run;
  }
  throw new Error(`no seed with ${types}`);
}
const advanceToMidboss = (profile, run) => advanceToBoss(profile, run, 'midboss');
const advanceToFinalboss = (profile, run) => advanceToBoss(profile, run, 'finalboss');
function clearRun(profile, seed) {
  const run = createRun(profile, { seed });
  const mid = advanceToMidboss(profile, run);
  const midResult = completeBattle(profile, run, mid.id, { winner: 'player', endHp: 20 });
  const fin = advanceToFinalboss(profile, run);
  const finResult = completeBattle(profile, run, fin.id, { winner: 'player', endHp: 15 });
  return { run, midResult, finResult };
}
// 宝箱へ進めるシードを探す（決定的。Phase 03.2星座マップ対応）
function runWithChest() {
  for (let seed = 1; seed <= 500; seed++) {
    const profile = createProfile();
    const run = createRun(profile, { seed });
    const direct = nodeOfType(run, 'chest');
    if (direct) return { profile, run, chest: direct };
    const first = availableNodes(run).find(n =>
      n.links.some(id => run.map.layers[1].find(m => m.id === id)?.type === 'chest'));
    if (!first) continue;
    settleGeneric(profile, run, first);
    const chest = nodeOfType(run, 'chest');
    if (chest) return { profile, run, chest };
  }
  throw new Error('no seed with an available chest found');
}
const profileSnapshot = (p) => ({
  coins: p.coins, materials: p.materials,
  unlockedCards: [...p.unlockedCards],
  unlockedLeaders: [...p.unlockedLeaders],
  unlockedLaws: [...p.unlockedLaws],
  flags: { ...p.flags },
});

// ---- 報酬二重獲得防止 ----
test('宝箱: 再実行・再読込後の再実行でも報酬は二重に付かない', () => {
  const { profile, run, chest } = runWithChest();
  const first = openChest(profile, run, chest.id);
  assert.equal(first.rewards.length, 1);
  const after = profileSnapshot(profile);
  assert.throws(() => openChest(profile, run, chest.id), /already settled/);
  const restored = deserializeRun(serializeRun(run));
  assert.throws(() => openChest(profile, restored, chest.id), /already settled/);
  assert.deepEqual(profileSnapshot(profile), after);
});

test('戦闘・イベント・休憩: 再読込後もsettledが保持され二重獲得できない', () => {
  const p = createProfile();
  const run = runWithAvailable(p, 'battle', 101);
  const battle = nodeOfType(run, 'battle');
  completeBattle(p, run, battle.id, { winner: 'player', endHp: 20 });
  const afterBattle = profileSnapshot(p);
  let restored = deserializeRun(serializeRun(run));
  assert.throws(
    () => completeBattle(p, restored, battle.id, { winner: 'player', endHp: 20 }),
    /already settled/);
  assert.deepEqual(profileSnapshot(p), afterBattle);

  const p2 = createProfile();
  const { run: run2, first: eventNode } = runWithLinked(p2, 'event', 'rest', 102);
  leaveEvent(p2, run2);
  const rest = nodeOfType(run2, 'rest');
  run2.hp = 10;
  restChoice(p2, run2, rest.id, 'heal');
  const hpAfterHeal = run2.hp;
  restored = deserializeRun(serializeRun(run2));
  assert.throws(() => applyEventChoice(p2, restored, eventNode.id, 'leave'), /already settled/);
  assert.throws(() => restChoice(p2, restored, rest.id, 'heal'), /already settled/);
  assert.equal(restored.hp, hpAfterHeal);
});

test('失敗したcompleteBattle/openChestはノードを消費せず報酬も付かない', () => {
  const p = createProfile();
  const run = runWithAvailable(p, 'battle', 103);
  const battle = nodeOfType(run, 'battle');
  const before = profileSnapshot(p);
  assert.throws(() => completeBattle(p, run, battle.id, { winner: 'nobody', endHp: 10 }));
  assert.throws(() => completeBattle(p, run, battle.id, { winner: 'player', endHp: 0 }));
  assert.throws(() => openChest(p, run, battle.id)); // 戦闘ノードに宝箱操作
  assert.equal(run.settled[battle.id], undefined);
  assert.equal(run.status, 'active');
  assert.deepEqual(profileSnapshot(p), before);
  // その後、正しく完了すれば1回だけ報酬が付く
  const result = completeBattle(p, run, battle.id, { winner: 'player', endHp: 10 });
  assert.equal(result.rewards.length, 1);
  assert.equal(p.coins, before.coins + result.coins);
});

test('grantCards: 不正IDを含むバッチは部分付与されず原子的に拒否される', () => {
  const p = createProfile();
  assert.throws(() => grantCards(p, ['toy_u01', 'toy_t01']), /token/);
  assert.ok(!p.unlockedCards.includes('toy_u01'));
  assert.throws(() => grantCards(p, ['toy_u02', 'nope']), /unknown/);
  assert.ok(!p.unlockedCards.includes('toy_u02'));
  assert.equal(p.materials, 0);
});

// ---- 再読込リロール防止 ----
test('戦闘・宝箱の報酬抽選とマップは再読込前後で同一（リロール不可）', () => {
  // 戦闘: 再読込してから完了しても、再読込なしと同一報酬
  const pa = createProfile();
  const runA = runWithAvailable(pa, 'battle', 111);
  const seed111 = runA.seed;
  const battleA = nodeOfType(runA, 'battle');
  const resultA = completeBattle(pa, runA, battleA.id, { winner: 'player', endHp: 20 });

  const pb = createProfile();
  const runB = deserializeRun(serializeRun(createRun(pb, { seed: seed111 })));
  assert.deepEqual(runB.map, createRun(createProfile(), { seed: seed111 }).map);
  const battleB = nodeOfType(runB, 'battle');
  assert.equal(battleB.id, battleA.id);
  const resultB = completeBattle(pb, runB, battleB.id, { winner: 'player', endHp: 20 });
  assert.deepEqual(resultB.rewards, resultA.rewards);
  assert.equal(resultB.coins, resultA.coins);
  assert.deepEqual(profileSnapshot(pb), profileSnapshot(pa));

  // 宝箱: 開ける前に再読込しても中身は同一
  const a = runWithChest();
  const chestA = openChest(a.profile, a.run, a.chest.id);
  const b = runWithChest();
  const restoredB = deserializeRun(serializeRun(b.run));
  const chestB = openChest(b.profile, restoredB, b.chest.id);
  assert.deepEqual(chestB.cardIds, chestA.cardIds);
  assert.deepEqual(profileSnapshot(b.profile), profileSnapshot(a.profile));
});

test('イベント状態全体（箱・候補・招待カード・お茶会結果）は再読込で同一', () => {
  const p = createProfile();
  const run = runWithAvailable(p, 'event', 112);
  const eventNode = nodeOfType(run, 'event');
  const state = getEventState(run, eventNode);
  const restored = deserializeRun(serializeRun(run));
  assert.deepEqual(getEventState(restored, eventNode.id), state);
  // 保存前に状態を生成していなくても、再読込後の生成結果は同一
  const run2 = createRun(createProfile(), { seed: run.seed });
  const restored2 = deserializeRun(serializeRun(run2));
  assert.deepEqual(getEventState(restored2, eventNode.id), state);
});

// ---- Phase 04.2: toy_u08は初回限定を廃止し中ボス撃破のたびに獲得 ----
test('中ボス撃破報酬toy_u08は2回目の討伐でも獲得処理を通る（2枚目）', () => {
  const p = createProfile();
  const first = clearRun(p, 121);
  assert.equal(first.midResult.fixedRewards.length, 1);
  assert.equal(first.midResult.fixedRewards[0].kind, 'new');
  assert.equal(p.ownedCardCounts.toy_u08, 1);

  const run = createRun(p, { seed: 122 });
  const mid = advanceToMidboss(p, run);
  const second = completeBattle(p, run, mid.id, { winner: 'player', endHp: 20 });
  assert.equal(second.fixedRewards.length, 1);
  assert.equal(second.fixedRewards[0].cardId, 'toy_u08');
  assert.equal(second.fixedRewards[0].kind, 'second');
  assert.equal(second.fixedRewards[0].firstTime, false);
  assert.equal(p.ownedCardCounts.toy_u08, 2);
  assert.equal(p.unlockedCards.filter((id) => id === 'toy_u08').length, 1);
});

test('最終ボス固定報酬（少女・法則・上位国）は2回目の討伐で再付与されない', () => {
  const p = createProfile();
  clearRun(p, 123);
  const leadersBefore = [...p.unlockedLeaders];
  const lawsBefore = [...p.unlockedLaws];
  const second = clearRun(p, 124);
  assert.ok(second.finResult.fixedRewards.every(f => f.type==='gift')); // 固定報酬の再付与なし
  assert.deepEqual(p.unlockedLeaders, leadersBefore);
  assert.deepEqual(p.unlockedLaws, lawsBefore);
  assert.equal(p.flags.upperCountry, true);
});

// ---- 敗北・引分・撤退・帰還 ----
test('最終ボス敗北・引分: 少女/法則/上位国は付かず、中ボス報酬は保持される', () => {
  for (const winner of ['enemy', 'draw']) {
    const p = createProfile();
    const run = createRun(p, { seed: 131 });
    const mid = advanceToMidboss(p, run);
    completeBattle(p, run, mid.id, { winner: 'player', endHp: 20 });
    assert.ok(p.unlockedCards.includes('toy_u08'));
    const fin = advanceToFinalboss(p, run);
    run.blessings.push('secret-toy-box');
    run.curses.push('torn-plush');
    run.tempBuffs.lightening = 'neu_s01';
    run.maxHp = 25;
    run.hp = 20;
    const before = profileSnapshot(p);
    const result = completeBattle(p, run, fin.id, { winner, endHp: 0 });
    assert.deepEqual(result.fixedRewards, []);
    assert.deepEqual(profileSnapshot(p), before);
    assert.ok(!p.unlockedLeaders.includes('doll-girl'));
    assert.ok(!p.unlockedLaws.includes('endless-play'));
    assert.equal(p.flags.finalbossFirst, false);
    assert.equal(p.flags.upperCountry, false);
    // 帰還処理でHP全回復・ラン効果消去、取得済み報酬は保持
    finishReturn(p, run);
    assert.equal(run.hp, 30);
    assert.equal(run.maxHp, 30);
    assert.deepEqual(run.blessings, []);
    assert.deepEqual(run.curses, []);
    assert.deepEqual(run.tempBuffs, {});
    assert.ok(p.unlockedCards.includes('toy_u08'));
  }
});

test('中ボス前・最終ボス前の撤退では固定報酬が付かず、取得済みは保持される', () => {
  const p = createProfile();
  const run = runWithAvailable(p, 'battle', 132);
  const battle = nodeOfType(run, 'battle');
  completeBattle(p, run, battle.id, { winner: 'player', endHp: 18 });
  const before = profileSnapshot(p);
  retreat(run);
  finishReturn(p, run);
  assert.deepEqual(profileSnapshot(p), before);
  assert.equal(p.flags.midbossFirst, false);
  assert.ok(!p.unlockedCards.includes('toy_u08'));
  assert.equal(run.hp, run.maxHp);

  // 中ボス討伐後に撤退しても最終ボス固定報酬は付かない
  const run2 = createRun(p, { seed: 133 });
  const mid = advanceToMidboss(p, run2);
  completeBattle(p, run2, mid.id, { winner: 'player', endHp: 20 });
  advanceToFinalboss(p, run2);
  retreat(run2);
  finishReturn(p, run2);
  assert.ok(p.unlockedCards.includes('toy_u08'));
  assert.ok(!p.unlockedLeaders.includes('doll-girl'));
  assert.equal(p.flags.upperCountry, false);
});

test('finishReturn: 進行中は拒否、帰還後は冪等、クリア後も全回復する', () => {
  const p = createProfile();
  const run = createRun(p, { seed: 134 });
  run.blessings.push('secret-toy-box');
  assert.throws(() => finishReturn(p, run), /still active/);
  assert.deepEqual(run.blessings, ['secret-toy-box']); // 拒否時に消去されない
  retreat(run);
  run.hp = 7;
  finishReturn(p, run);
  assert.equal(run.hp, 30);
  assert.deepEqual(run.blessings, []);
  const deckAfterFirst = [...p.deck];
  finishReturn(p, run); // 2回目は副作用なし
  assert.deepEqual(p.deck, deckAfterFirst);
  assert.equal(run.hp, 30);

  const cleared = clearRun(p, 135);
  assert.throws(() => retreat(cleared.run));
  cleared.run.blessings.push('play-invitation');
  cleared.run.hp = 3;
  finishReturn(p, cleared.run);
  assert.equal(cleared.run.hp, cleared.run.maxHp);
  assert.deepEqual(cleared.run.blessings, []);
});

test('取得済み報酬は撤退・帰還・再読込を跨いで保持される', () => {
  const { profile, run, chest } = runWithChest();
  const chestResult = openChest(profile, run, chest.id);
  retreat(run);
  finishReturn(profile, run);
  const restoredProfile = deserializeProfile(serializeProfile(profile));
  assert.deepEqual(profileSnapshot(restoredProfile), profileSnapshot(profile));
  assert.ok(restoredProfile.unlockedCards.includes(chestResult.cardIds[0]) ||
    chestResult.rewards[0].materials > 0);
});

// ---- JSON往復 ----
test('往復等価: 進行中/帰還直後/クリア後/帰還完了後のランと解放済みプロフィール', () => {
  const p = createProfile();
  const { run } = clearRun(p, 141);
  p.leaderId = 'doll-girl';
  p.lawId = 'endless-play';
  const profileJson = serializeProfile(p);
  assert.deepEqual(deserializeProfile(profileJson), p);
  assert.equal(serializeProfile(deserializeProfile(profileJson)), profileJson);

  const stages = [];
  const p2 = createProfile();
  const active = runWithAvailable(p2, 'battle', 142);
  stages.push(active); // 開始直後
  const battle = nodeOfType(active, 'battle');
  completeBattle(p2, active, battle.id, { winner: 'player', endHp: 17 });
  active.blessings.push('golden-windup');
  active.curses.push('torn-plush');
  active.maxHp = 25;
  active.hp = 17;
  active.tempBuffs['toy-repair'] = 'neu_u01';
  getEventState(active, active.map.layers.flat().find((n) => n.type === 'event'));
  stages.push(active); // 進行中（ラン効果・イベント状態あり）
  retreat(active);
  stages.push(active); // 帰還直後（finishReturn前）
  finishReturn(p2, active);
  stages.push(active); // 帰還完了後
  stages.push(run); // クリア後（finishReturn前）
  for (const stage of stages) {
    const json = serializeRun(stage);
    assert.deepEqual(deserializeRun(json), stage);
    assert.equal(serializeRun(deserializeRun(json)), json);
  }
});

test('deserializeは複製を返し、serializeは入力を変更しない', () => {
  const p = createProfile();
  const run = createRun(p, { seed: 143 });
  const runBefore = structuredClone(run);
  const json = serializeRun(run);
  assert.deepEqual(run, runBefore);
  const restored = deserializeRun(json);
  restored.hp = 1;
  restored.map.layers[0][0].type = 'rest';
  assert.deepEqual(deserializeRun(json), runBefore);
  const profileJson = serializeProfile(p);
  const restoredProfile = deserializeProfile(profileJson);
  restoredProfile.coins = 9999;
  assert.equal(deserializeProfile(profileJson).coins, p.coins);
});

// ---- 壊れたセーブ拒否 ----
function brokenProfileCases() {
  const base = () => JSON.parse(serializeProfile(createProfile()));
  const cases = [
    ['バージョン欠落', (x) => { delete x.version; }],
    ['coins文字列', (x) => { x.coins = '20'; }],
    ['coins小数', (x) => { x.coins = 20.5; }],
    ['materials負数', (x) => { x.materials = -1; }],
    ['materials小数', (x) => { x.materials = 1.5; }],
    ['flags欠落', (x) => { delete x.flags; }],
    ['flags非boolean', (x) => { x.flags.midbossFirst = 'yes'; }],
    ['unlockedCards重複', (x) => { x.unlockedCards.push(x.unlockedCards[0]); }],
    ['unlockedCardsトークン', (x) => { x.unlockedCards.push('toy_t01'); }],
    ['初期解放カード欠落', (x) => {
      x.unlockedCards = x.unlockedCards.filter((id) => id !== 'neu_s05');
    }],
    ['unlockedLeaders重複', (x) => { x.unlockedLeaders.push('traveler'); }],
    ['unlockedLeaders不明', (x) => { x.unlockedLeaders.push('nope'); }],
    ['traveler未解放', (x) => { x.unlockedLeaders = []; }],
    ['unlockedLaws重複/不明', (x) => { x.unlockedLaws.push('nope'); }],
    ['leaderId未解放', (x) => { x.leaderId = 'doll-girl'; }],
    ['leaderId不明', (x) => { x.leaderId = 'nope'; }],
    ['lawId未解放', (x) => { x.lawId = 'endless-play'; }],
    ['lawId不明', (x) => { x.lawId = 'nope'; }],
    ['デッキ未解放カード混入', (x) => { x.deck[0] = 'toy_u07'; }],
    ['デッキ限定カード混入（未討伐）', (x) => { x.deck[0] = 'toy_u08'; }],
    ['デッキトークン混入', (x) => { x.deck[0] = 'toy_t01'; }],
    ['デッキ19枚', (x) => { x.deck = x.deck.slice(0, 19); }],
    ['デッキ同一4枚', (x) => { x.deck = [...Array(4).fill('neu_u01'), ...x.deck.slice(4)]; }],
    ['デッキ非配列', (x) => { x.deck = 'neu_u01'; }],
  ];
  return cases.map(([name, mutate]) => {
    const data = base();
    mutate(data);
    return [name, JSON.stringify(data)];
  });
}

test('壊れたプロフィールセーブは型不正・未解放混入を含め拒否される', () => {
  for (const json of ['null', '[]', '"profile"', '42', '', '{"version":']) {
    assert.throws(() => deserializeProfile(json), /invalid profile/, json);
  }
  for (const [name, json] of brokenProfileCases()) {
    assert.throws(() => deserializeProfile(json), /invalid profile/, name);
  }
});

test('初回固定報酬フラグと解放が片方だけのプロフィールは拒否される', () => {
  const base = () => JSON.parse(serializeProfile(createProfile()));
  const mutations = [
    (x) => { x.unlockedCards.push('toy_u08'); }, // 限定カードだけ先行解放
    (x) => { x.flags.midbossFirst = true; }, // フラグだけ（再付与防止の裏返し）
    (x) => { x.unlockedLeaders.push('doll-girl'); },
    (x) => { x.unlockedLaws.push('endless-play'); },
    (x) => { x.flags.upperCountry = true; },
    (x) => { x.flags.finalbossFirst = true; },
    (x) => { // 最終ボス解放一式のうち法則だけ欠落
      x.flags.finalbossFirst = true;
      x.flags.upperCountry = true;
      x.unlockedLeaders.push('doll-girl');
    },
  ];
  for (const mutate of mutations) {
    const data = base();
    mutate(data);
    assert.throws(() => deserializeProfile(JSON.stringify(data)), /invalid profile/);
  }
  // 正規に解放一式が揃ったセーブは受理される
  const p = createProfile();
  clearRun(p, 151);
  assert.deepEqual(deserializeProfile(serializeProfile(p)), p);
});

function brokenRunCases() {
  const base = () => JSON.parse(serializeRun(createRun(createProfile(), { seed: 161 })));
  const cases = [
    ['バージョン不一致', (x) => { x.version = 'phase01-run'; }],
    ['seedオブジェクト', (x) => { x.seed = {}; }],
    ['seed null', (x) => { x.seed = null; }],
    ['country不明', (x) => { x.country = 'nope'; }],
    ['hp文字列', (x) => { x.hp = '10'; }],
    ['hp小数', (x) => { x.hp = 10.5; }],
    ['hp負数', (x) => { x.hp = -1; }],
    ['hp0で進行中', (x) => { x.hp = 0; }],
    ['maxHp改変', (x) => { x.maxHp = 99; x.hp = 99; }],
    ['baseMaxHp改変', (x) => { x.baseMaxHp = 99; x.maxHp = 99; x.hp = 99; }],
    ['破れたぬいぐるみなしでmaxHp-5', (x) => { x.maxHp = 25; x.hp = 25; }],
    ['破れたぬいぐるみありでmaxHp据置', (x) => { x.curses = ['torn-plush']; }],
    ['デッキトークン', (x) => { x.deck[0] = 'toy_t01'; }],
    ['デッキ不明カード', (x) => { x.deck[0] = 'nope'; }],
    ['デッキ19枚', (x) => { x.deck = x.deck.slice(0, 19); }],
    ['デッキ同一4枚', (x) => { x.deck = [...Array(4).fill('neu_u01'), ...x.deck.slice(4)]; }],
    ['leaderId不明', (x) => { x.leaderId = 'nope'; }],
    ['lawId不明', (x) => { x.lawId = 'nope'; }],
    ['blessings不明', (x) => { x.blessings = ['nope']; }],
    ['curses不明', (x) => { x.curses = ['nope']; }],
    ['curses重複', (x) => { x.curses = ['broken-windup', 'broken-windup']; }],
    ['tempBuffs不明', (x) => { x.tempBuffs = { nope: 'neu_u01' }; }],
    ['tempBuffs対象が未知カード', (x) => { x.tempBuffs = { lightening: 'nope' }; }], // Phase 03.1検収: デッキ外保持は正規（phase033f-auditで検証）
    ['ユニット専用強化をスペルへ', (x) => { x.tempBuffs = { 'toy-repair': 'neu_s01' }; }],
    ['status不明', (x) => { x.status = 'nope'; }],
    ['returnReason型不正', (x) => { x.returnReason = 42; }],
    ['進行中なのにreturnReasonあり', (x) => { x.returnReason = 'retreat'; }],
    ['進行中なのにreturnFinished', (x) => { x.returnFinished = true; }],
    ['returnFinished欠落', (x) => { delete x.returnFinished; }],
    ['coinsEarned小数', (x) => { x.coinsEarned = 1.5; }],
    ['materialsEarned負数', (x) => { x.materialsEarned = -1; }],
    ['history非配列', (x) => { x.history = {}; }],
    ['history要素不正', (x) => { x.history = ['x']; }],
    ['rewardsLog要素不正', (x) => { x.rewardsLog = [{ source: 'x', cardId: 'nope', isNew: true, materials: 0 }]; }],
    ['eventStates非オブジェクト', (x) => { x.eventStates = []; }],
    ['visited不明ノード', (x) => { x.visited = ['L9-9']; }],
    ['settled配列', (x) => { x.settled = []; }],
  ];
  return cases.map(([name, mutate]) => {
    const data = base();
    mutate(data);
    return [name, JSON.stringify(data)];
  });
}

test('壊れたランセーブは型不正・HP/呪い不整合を含め拒否される', () => {
  for (const json of ['null', '[]', '"run"', '42', '']) {
    assert.throws(() => deserializeRun(json), /invalid run/, json);
  }
  for (const [name, json] of brokenRunCases()) {
    assert.throws(() => deserializeRun(json), /invalid run/, name);
  }
});

test('進行構造の改変セーブ（テレポート・settled不整合・終端偽装）は拒否される', () => {
  const fresh = () => JSON.parse(serializeRun(createRun(createProfile(), { seed: 162 })));
  const mutations = [
    (x) => { x.position = x.map.layers[2][0].id; }, // 中ボスへテレポート
    (x) => { x.position = x.map.layers[5][0].id; }, // 最終ボスへテレポート
    (x) => { // 最終ボス討伐済みを偽装しつつ進行中
      const fin = x.map.layers[5][0].id;
      x.visited = [fin];
      x.position = fin;
      x.settled = { [fin]: { type: 'battle', winner: 'player', rewards: [], coins: 20 } };
    },
    (x) => { x.status = 'cleared'; x.returnReason = 'cleared'; }, // 未進行でクリア偽装
    (x) => { x.status = 'returned'; x.returnReason = 'defeat'; }, // 敗北記録なし
    (x) => { x.status = 'returned'; x.returnReason = 'bogus'; },
    (x) => { // visited重複
      const id = x.map.layers[0][0].id;
      x.visited = [id, id];
      x.position = id;
      x.settled = { [id]: { type: 'event', eventId: 'repair-shop', choiceId: 'leave' } };
    },
    (x) => { // リンクで辿れない経路（第1層→中ボス直行を偽装）
      const first = x.map.layers[0][0];
      const mid = x.map.layers[2][0];
      x.visited = [first.id, mid.id];
      x.position = mid.id;
      x.settled = {
        [first.id]: { type: first.type === 'event' ? 'event' : first.type,
          ...(first.type === 'event' ? { eventId: first.eventId, choiceId: 'leave' } : {}),
          ...(first.type === 'rest' ? { choice: 'heal' } : {}),
          ...(['battle', 'elite'].includes(first.type) ? { type: 'battle', winner: 'player', rewards: [] } : {}),
          ...(first.type === 'chest' ? { rewards: [] } : {}) },
        [mid.id]: { type: 'battle', winner: 'player', rewards: [], coins: 15 },
      };
    },
  ];
  for (const mutate of mutations) {
    const data = fresh();
    mutate(data);
    assert.throws(() => deserializeRun(JSON.stringify(data)), /invalid run/);
  }

  // settledレコードの種別改変・イベント状態の改変（箱の中身差し替え）
  const p = createProfile();
  const run = runWithAvailable(p, 'battle', 163);
  const battle = nodeOfType(run, 'battle');
  completeBattle(p, run, battle.id, { winner: 'player', endHp: 20 });
  const tamperedRecord = JSON.parse(serializeRun(run));
  tamperedRecord.settled[battle.id].type = 'chest';
  assert.throws(() => deserializeRun(JSON.stringify(tamperedRecord)), /invalid run/);

  const p2 = createProfile();
  const run2 = runWithAvailable(p2, 'event', 164);
  const eventNode = nodeOfType(run2, 'event');
  getEventState(run2, eventNode);
  const tamperedState = JSON.parse(serializeRun(run2));
  tamperedState.eventStates[eventNode.id].boxes =
    tamperedState.eventStates[eventNode.id].boxes.map((box) =>
      box.contents === 'card' ? { ...box, cardId: 'toy_u07' } : box);
  tamperedState.eventStates[eventNode.id].inviteCardId = 'toy_u07';
  assert.throws(() => deserializeRun(JSON.stringify(tamperedState)), /invalid run/);
  const wrongNodeState = JSON.parse(serializeRun(run2));
  // Phase 03.2: 位置IDはラン間で共通のため、同一ラン内の非イベント地点を使う
  const nonEventId = run2.map.layers.flat().find(n => n.type !== 'event').id;
  wrongNodeState.eventStates[nonEventId] = wrongNodeState.eventStates[eventNode.id];
  delete wrongNodeState.eventStates[eventNode.id];
  assert.throws(() => deserializeRun(JSON.stringify(wrongNodeState)), /invalid run/);
});

test('serialize側も改変されたメモリ上の状態を拒否する', () => {
  const p = createProfile();
  p.unlockedCards.push('toy_u08'); // フラグなし先行解放
  assert.throws(() => serializeProfile(p), /invalid profile/);
  const run = createRun(createProfile(), { seed: 165 });
  run.position = run.map.layers[2][0].id; // テレポート状態
  assert.throws(() => serializeRun(run), /invalid run/);
});

// ---- 解放条件 ----
test('未解放リーダー/法則がプロフィールに設定されていても出発は拒否される', () => {
  const p = createProfile();
  p.leaderId = 'doll-girl';
  assert.throws(() => createRun(p, { seed: 171 }), /not unlocked/);
  p.leaderId = 'traveler';
  // Phase 06.3: 法則はデッキ単位装備が正本。未解放法則を装備した
  // デッキ（改変）での出発は拒否される。
  p.deckRoom.decks[0].lawId = 'endless-play';
  assert.throws(() => createRun(p, { seed: 171 }), /not unlocked/);
  p.deckRoom.decks[0].lawId = null;
  assert.throws(() => createRun(p, { seed: 171, leaderId: 'nope' }), /unknown leaderId/);
  assert.throws(() => createRun(p, { seed: 171, lawId: 'nope' }), /unknown lawId/);
  // 未解放カード混入デッキでも出発できない
  p.deck[0] = 'toy_u08';
  assert.throws(() => createRun(p, { seed: 171 }), /invalid profile deck/);
});

test('限定カードtoy_u08は中ボス討伐前はデッキ編集不可、討伐後は可能', () => {
  const p = createProfile();
  const withLimited = [...p.deck];
  withLimited[0] = 'toy_u08';
  const check = validateDeckEdit(p, withLimited);
  assert.equal(check.ok, false);
  assert.ok(check.errors.some((e) => e.includes('not unlocked')));

  const { run } = runWithLinked(p, 'event', 'rest', 172);
  leaveEvent(p, run);
  const rest = nodeOfType(run, 'rest');
  // Phase 05.4: 休憩でのデッキ変更は廃止（回復専用）
  assert.throws(() => restChoice(p, run, rest.id, 'edit', withLimited),
    /rest choice must be 'heal'/);
  assert.equal(run.settled[rest.id], undefined); // 休憩は消費されない
  restChoice(p, run, rest.id, 'heal');
  const mid = nodeOfType(run, 'midboss');
  completeBattle(p, run, mid.id, { winner: 'player', endHp: 20 });
  assert.equal(validateDeckEdit(p, withLimited).ok, true);
});
