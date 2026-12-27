import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, NEUTRAL_CARDS, CARD_MAP, PLAYER_DECK, ENEMY_DECK, getCard } from '../src/data/cards.js';
import { Battle, createBattle, nextBattleConfig } from '../src/engine/engine.js';
import { chooseAction } from '../src/ai/rule-agent.js';
import { playHeadless, runHeadlessSeeds, saveBattle, loadBattle } from '../src/session/session.js';

const started = (cfg = {}) => { const b = createBattle({ seed: 7, ...cfg }); b.apply({ type:'mulligan', indices: [] }); return b; };
// テスト局面用: シャッフルなし・手札/盤面を直接構成する
function scenario(mut, cfg = {}) {
  const b = started({ shuffle: false, ...cfg });
  mut(b);
  return b;
}
const unit = (b, cardId, over = {}) => { const c = getCard(cardId);
  return { uid: b.nextUid++, cardId, atk: c.atk, hp: c.hp, maxHp: c.hp, keywords: [...c.keywords], attacked:false, summonedTurn: 0, ...over }; };

// 1. カードマスター・デッキ
test('1: Beta0.2 無属性24種・ID重複なし・レア度N16/R4/SR4・プレイヤー25枚/敵20枚・同一3枚以内（CARDS全体117種、Phase10限定7＋Phase12限定12＋Phase17魔法38・生成4＋Phase21生成1含む）', () => {
  assert.equal(NEUTRAL_CARDS.length, 24);
  assert.equal(CARDS.length, 163);
  assert.equal(new Set(CARDS.map(c => c.cardId)).size, 163);
  assert.equal(NEUTRAL_CARDS.filter(c => c.rarity === 'N').length, 16);
  assert.equal(NEUTRAL_CARDS.filter(c => c.rarity === 'R').length, 4);
  assert.equal(NEUTRAL_CARDS.filter(c => c.rarity === 'SR').length, 4);
  for (const [deck, size] of [[PLAYER_DECK, 25], [ENEMY_DECK, 20]]) {
    assert.equal(deck.length, size);
    const counts = {}; deck.forEach(id => counts[id] = (counts[id] || 0) + 1);
    assert.ok(Math.max(...Object.values(counts)) <= 3);
  }
  assert.equal(new Set(PLAYER_DECK).size, 16); // Beta0.2初期16種
});
test('1: 存在しないカード・25枚でないデッキ・4枚同一は拒否', () => {
  assert.throws(() => createBattle({ decks: [[...PLAYER_DECK.slice(0,24), 'xxx'], ENEMY_DECK] }), /unknown cardId/);
  assert.throws(() => createBattle({ decks: [PLAYER_DECK.slice(0,24), ENEMY_DECK] }), /25 cards/);
  assert.throws(() => createBattle({ decks: [Array(4).fill('neu_u01').concat(PLAYER_DECK.slice(0,21)), ENEMY_DECK] }), /copies/);
});

// 2. 設定可能性・後攻補償なし
test('2: 異なるデッキ/最大HP/開始HP/先攻を設定でき、後攻HP補償なし', () => {
  const b = createBattle({ seed: 3, firstPlayer: 1, maxHp: [25, 20], startHp: [20, 18] });
  assert.deepEqual(b.maxHp, [25, 20]); assert.deepEqual(b.hp, [20, 18]);
  assert.equal(b.hand[1].length, 4); assert.equal(b.hand[0].length, 5);
  const b2 = createBattle({ seed: 3 });
  assert.deepEqual(b2.hp, [30, 14]); // 後攻(敵)に補償なし
  assert.throws(() => createBattle({ startHp: [0, 14] }), /positive/);
  assert.throws(() => createBattle({ startHp: [31, 14] }), /exceeds/);
});

// 3. 初期手札・マリガン
test('3: 初期手札 先攻4/後攻5、マリガン0/1/複数/全枚、保存則', () => {
  for (const idx of [[], [0], [0, 2], [0, 1, 2, 3]]) {
    const b = createBattle({ seed: 11 });
    assert.equal(b.hand[0].length, 4); assert.equal(b.hand[1].length, 5);
    b.apply({ type:'mulligan', indices: idx });
    assert.equal(b.hand[0].length, 4);
    const all = [...b.deck[0], ...b.hand[0]].sort().join(',');
    assert.equal(all, [...PLAYER_DECK].sort().join(','));
  }
});
test('3: 不正インデックス・重複・二度目の交換・交換中行動は拒否', () => {
  const b = createBattle({ seed: 11 });
  assert.throws(() => b.apply({ type:'play', handIndex:0, target:null }), /not in progress/);
  assert.throws(() => b.mulligan([4]), /bad mulligan/);
  assert.throws(() => b.mulligan([0, 0]), /duplicate/);
  b.mulligan([]);
  assert.throws(() => b.mulligan([]), /already done/);
});
test('3: 交換カードは一時隔離され、同数ドロー後に戻してシャッフル', () => {
  // シャッフルなし: 山札末尾から引く。手札[0]を交換すると隔離カード自体は戻ってこない
  const b = createBattle({ seed: 5, shuffle: false });
  const before = [...b.hand[0]];
  const deckTop = b.deck[0][b.deck[0].length - 1];
  b.mulligan([0]);
  assert.equal(b.hand[0][3], deckTop);
  assert.ok(b.deck[0].includes(before[0]));
  assert.equal(b.deck[0].length, 21); // 25枚デッキ
});

// 4. マナ・上限
test('4: マナ初期1→+1上限8・全回復・持ち越しなし', () => {
  const b = started();
  assert.equal(b.maxMana[0], 1); assert.equal(b.mana[0], 1);
  for (let i = 0; i < 16 && b.winner === null; i++) b.apply({ type:'endTurn' });
  assert.ok(b.maxMana[0] <= 8 && b.maxMana[1] <= 8);
  const b2 = scenario(x => { x.mana[0] = 0; });
  b2.apply({ type:'endTurn' }); b2.apply({ type:'endTurn' });
  assert.equal(b2.mana[0], b2.maxMana[0]); // 全回復（持ち越しで増えない）
});
test('4: マナ不足・盤面満杯・手札上限8と失効', () => {
  const b = scenario(x => { x.hand[0] = ['neu_u09']; x.mana[0] = 1; });
  assert.throws(() => b.apply({ type:'play', handIndex:0, target:null }), /illegal/);
  const full = scenario(x => { x.board[0] = Array.from({length:5}, () => unit(x, 'neu_u01'));
    x.hand[0] = ['neu_u01']; x.mana[0] = 8; });
  assert.throws(() => full.apply({ type:'play', handIndex:0, target:null }), /illegal/);
  const burn = scenario(x => { x.hand[0] = Array(8).fill('neu_u01'); x.deck[0] = ['neu_s06']; });
  burn._draw(0);
  assert.equal(burn.hand[0].length, 8); assert.deepEqual(burn.burned[0], ['neu_s06']);
  const ev = burn.publicEvents.at(-1);
  assert.equal(ev.type, 'burn'); assert.ok(!('cardId' in ev)); // 非公開IDを漏らさない
});

// 5. 攻撃規則
test('5: 召喚酔い・即時攻撃・1ターン1回・防壁優先・スペルは防壁無関係・同時ダメージ', () => {
  const b = scenario(x => { x.hand[0] = ['neu_u01', 'neu_u04']; x.mana[0] = 8; x.board[1] = [unit(x, 'neu_u06')]; });
  b.apply({ type:'play', handIndex:0, target:null });
  const sick = b.board[0][0];
  assert.ok(!b.legalActions(0).some(a => a.type === 'attack' && a.uid === sick.uid));
  b.apply({ type:'play', handIndex:0, target:null });
  const rush = b.board[0][1];
  const atks = b.legalActions(0).filter(a => a.type === 'attack' && a.uid === rush.uid);
  assert.equal(atks.length, 1); assert.equal(atks[0].target.uid, b.board[1][0].uid); // 防壁優先
  assert.throws(() => b.apply({ type:'attack', uid: rush.uid, target:{kind:'leader'} }), /illegal/);
  b.apply(atks[0]);
  assert.equal(b.board[1].length, 0); // 防壁HP3-3=0で死亡・除去
  assert.equal(b.board[0][1].hp, 2); // 同時ダメージ1
  assert.ok(!b.legalActions(0).some(a => a.type === 'attack' && a.uid === rush.uid)); // 1ターン1回
});
test('5: 同時戦闘ダメージと死亡処理、攻撃力0は攻撃不可', () => {
  const b = scenario(x => { x.board[0] = [unit(x, 'neu_u02')]; x.board[1] = [unit(x, 'neu_u02')]; });
  b.apply({ type:'attack', uid: b.board[0][0].uid, target:{ kind:'unit', uid: b.board[1][0].uid } });
  assert.equal(b.board[0].length, 0); assert.equal(b.board[1].length, 0); // 3/2同士相打ち
  assert.deepEqual(b.graveyard[0], ['neu_u02']);
  const z = scenario(x => { x.board[0] = [unit(x, 'neu_u06', { atk: 0 })]; });
  assert.ok(!z.legalActions(0).some(a => a.type === 'attack'));
});

// 6. 全15カード効果
test('6: ユニット効果（ドロー/1ダメージ/全体+1/回復/防壁/即時）', () => {
  let b = scenario(x => { x.hand[0] = ['neu_u03']; x.mana[0] = 8; const n = x.hand[0].length; x._n = n; });
  const deckBefore = b.deck[0].length;
  b.apply({ type:'play', handIndex:0, target:null });
  assert.equal(b.hand[0].length, 1); assert.equal(b.deck[0].length, deckBefore - 1);
  b = scenario(x => { x.hand[0] = ['neu_u05']; x.mana[0] = 8; x.board[1] = [unit(x, 'neu_u02')]; });
  b.apply({ type:'play', handIndex:0, target:{ side:1, uid: b.board[1][0].uid } });
  assert.equal(b.board[1][0].hp, 1);
  b = scenario(x => { x.hand[0] = ['neu_u08']; x.mana[0] = 8; x.board[0] = [unit(x, 'neu_u01'), unit(x, 'neu_u02')]; });
  b.apply({ type:'play', handIndex:0, target:null });
  assert.deepEqual(b.board[0].map(u => u.atk), [3, 4, 3]); // 他の味方のみ+1
  b = scenario(x => { x.hand[0] = ['neu_u09']; x.mana[0] = 8; x.hp[0] = 28; });
  b.apply({ type:'play', handIndex:0, target:null });
  assert.equal(b.hp[0], 30); // 回復上限
  assert.ok(b.board[0][0].keywords.includes('guard'));
});
test('6: スペル効果（単体2/全体2/+2+2/回復4/2ドロー/手札戻し）', () => {
  let b = scenario(x => { x.hand[0] = ['neu_s01']; x.mana[0] = 8; x.board[1] = [unit(x, 'neu_u06')]; });
  b.apply({ type:'play', handIndex:0, target:{ side:1, uid: b.board[1][0].uid } });
  assert.equal(b.board[1][0].hp, 1); // 防壁でもスペル対象にできる
  b = scenario(x => { x.hand[0] = ['neu_s02']; x.mana[0] = 8; x.board[1] = [unit(x,'neu_u01'), unit(x,'neu_u07')]; });
  b.apply({ type:'play', handIndex:0, target:null });
  assert.equal(b.board[1].length, 1); assert.equal(b.board[1][0].hp, 3);
  b = scenario(x => { x.hand[0] = ['neu_s03']; x.mana[0] = 8; x.board[0] = [unit(x, 'neu_u01')]; });
  b.apply({ type:'play', handIndex:0, target:{ side:0, uid: b.board[0][0].uid } });
  assert.deepEqual([b.board[0][0].atk, b.board[0][0].hp], [4, 3]);
  b = scenario(x => { x.hand[0] = ['neu_s04']; x.mana[0] = 8; x.hp[0] = 29; });
  b.apply({ type:'play', handIndex:0, target:null }); assert.equal(b.hp[0], 30);
  b = scenario(x => { x.hand[0] = ['neu_s05']; x.mana[0] = 8; });
  b.apply({ type:'play', handIndex:0, target:null }); assert.equal(b.hand[0].length, 2);
  b = scenario(x => { x.hand[0] = ['neu_s06']; x.mana[0] = 8;
    x.board[1] = [unit(x, 'neu_u02', { atk: 7, hp: 1, maxHp: 5 })]; x.hand[1] = []; });
  b.apply({ type:'play', handIndex:0, target:{ side:1, uid: b.board[1][0].uid } });
  assert.equal(b.board[1].length, 0); assert.deepEqual(b.hand[1], ['neu_u02']); // 強化・損傷消去は再召喚時に元数値
});
test('6: 対象なし登場時効果は不発で召喚可、対象なしスペルは使用不可、手札満杯バウンスは失効', () => {
  const b = scenario(x => { x.hand[0] = ['neu_u05', 'neu_s01']; x.mana[0] = 8; x.board[1] = []; });
  assert.ok(b.legalActions(0).some(a => a.type === 'play' && a.handIndex === 0 && a.target === null));
  assert.ok(!b.legalActions(0).some(a => a.type === 'play' && a.handIndex === 1));
  b.apply({ type:'play', handIndex:0, target:null });
  assert.equal(b.board[0].length, 1);
  const full = scenario(x => { x.hand[0] = ['neu_s06']; x.mana[0] = 8; x.hand[1] = Array(8).fill('neu_u01');
    x.board[1] = [unit(x, 'neu_u02')]; });
  full.apply({ type:'play', handIndex:0, target:{ side:1, uid: full.board[1][0].uid } });
  assert.equal(full.board[1].length, 0); assert.deepEqual(full.burned[1], ['neu_u02']);
});

// 7. リーダー能力
test('7: パッシブは上限超過せず減少HPから回復し1回のみ', () => {
  const b = createBattle({ seed: 2, startHp: [30, 14] }); b.mulligan([]);
  assert.equal(b.hp[0], 30);
  const b2 = createBattle({ seed: 2, startHp: [25, 14] }); b2.mulligan([]);
  assert.equal(b2.hp[0], 27);
  assert.equal(b2.publicEvents.filter(e => e.type === 'heal_leader' && e.source === 'passive').length, 1);
});
test('7: アクティブは2マナ1ドロー・1ターン1回・相手ターン不可', () => {
  const b = scenario(x => { x.mana[0] = 8; });
  const n = b.hand[0].length;
  b.apply({ type:'leaderSkill' });
  assert.equal(b.hand[0].length, n + 1); assert.equal(b.mana[0], 6);
  assert.throws(() => b.apply({ type:'leaderSkill' }), /illegal/);
  const poor = scenario(x => { x.mana[0] = 1; });
  assert.throws(() => poor.apply({ type:'leaderSkill' }), /illegal/);
});

// 8. 疲労・勝敗・安全弁
test('8: 疲労累積1,2,3と疲労死', () => {
  const b = scenario(x => { x.deck[0] = []; x.hp[0] = 10; });
  b._draw(0); assert.equal(b.hp[0], 9);
  b._draw(0); assert.equal(b.hp[0], 7);
  b._draw(0); assert.equal(b.hp[0], 4);
  const dead = scenario(x => { x.deck[0] = []; x.hp[0] = 1; x.fatigue[0] = 2; });
  dead._draw(0); assert.equal(dead.winner, 1);
});
test('8: 勝利/敗北/同時HP0引き分け/終了後操作拒否/80ターン安全弁', () => {
  const win = scenario(x => { x.board[0] = [unit(x, 'neu_u02')]; x.hp[1] = 3; });
  win.apply({ type:'attack', uid: win.board[0][0].uid, target:{kind:'leader'} });
  assert.equal(win.result().winner, 'player');
  assert.throws(() => win.apply({ type:'endTurn' }), /not in progress/);
  const both = scenario(x => { x.hp = [0, 0]; x._checkEnd(); });
  assert.equal(both.result().winner, 'draw');
  const cap = scenario(x => { x.playerTurns = 80; });
  cap.apply({ type:'endTurn' });
  assert.equal(cap.result().winner, 'draw');
});

// 9. AI
test('9: AIは合法手のみ選び、相手非公開情報を変えても判断不変', () => {
  const b = started({ seed: 21 });
  for (let i = 0; i < 12 && b.winner === null; i++) {
    const side = b.current;
    const obs = b.observation(side), legal = b.legalActions(side);
    const a1 = chooseAction(obs, legal);
    assert.ok(legal.some(x => JSON.stringify(x) === JSON.stringify(a1)));
    // 相手手札・山札順だけを変更（枚数は同じ）→ 観測は同一 → 判断不変
    const clone = b.clone();
    const opp = 1 - side;
    clone.hand[opp] = clone.hand[opp].map(() => 'neu_u09');
    clone.deck[opp] = [...clone.deck[opp]].reverse();
    assert.deepEqual(clone.observation(side), obs);
    assert.deepEqual(chooseAction(clone.observation(side), clone.legalActions(side)), a1);
    b.apply(a1);
  }
});
test('9: AIは致死を取る', () => {
  const b = scenario(x => { x.current = 1; x.board[1] = [unit(x, 'neu_u02')]; x.hp[0] = 3; x.board[0] = []; });
  const a = chooseAction(b.observation(1), b.legalActions(1));
  assert.deepEqual(a.target, { kind:'leader', side:0 }); // Phase 01.1: 対象側指定付きスキーマ
});

// 10. 再現性・保存復元
test('10: 同一シード・同一行動列で再現、マリガン中/戦闘中の複製・復元が等価', () => {
  const run = () => { const b = createBattle({ seed: 42 }); b.mulligan([0, 2]);
    for (let i = 0; i < 20 && b.winner === null; i++)
      b.apply(chooseAction(b.observation(b.current), b.legalActions(b.current)));
    return b; };
  assert.deepEqual(run().serialize(), run().serialize());
  const mid = createBattle({ seed: 9 });
  const restoredMid = Battle.deserialize(JSON.parse(JSON.stringify(mid.serialize())));
  mid.mulligan([1]); restoredMid.mulligan([1]);
  assert.deepEqual(restoredMid.serialize(), mid.serialize());
  const b = started({ seed: 9 });
  b.apply(chooseAction(b.observation(0), b.legalActions(0)));
  const restored = loadBattle(saveBattle(b));
  assert.deepEqual(restored.serialize(), b.serialize());
  assert.throws(() => Battle.deserialize({ schema: 'old-save' }), /bad state schema/);
  const tampered = b.serialize(); tampered.hand[0].push('neu_u09');
  assert.throws(() => Battle.deserialize(tampered), /conservation/);
});

// 11. HP引き継ぎ
test('11: 前戦終了HPを次戦へ渡し、手札・盤面・マナは初期化、HP0は進めない', () => {
  const result = { winner:'player', hp:[17, 0], maxHp:[30, 14], playerTurns: 21 };
  const cfg = nextBattleConfig(result);
  const b = createBattle({ seed: 4, ...cfg });
  assert.equal(b.hp[0], 17); assert.equal(b.maxHp[0], 30);
  assert.equal(b.hand[0].length, 4); assert.equal(b.board[0].length, 0);
  b.mulligan([]); assert.equal(b.hp[0], 19); // パッシブ+2のみ。30には戻らない
  assert.equal(b.mana[0], 1);
  assert.throws(() => nextBattleConfig({ winner:'enemy', hp:[0, 5], maxHp:[30,14] }), /cannot advance/);
});

// 12. 連打・リセット耐性（エンジン側）
test('12: 不正行動の連打でも状態が壊れず、再戦は初期化される', () => {
  const b = started({ seed: 13 });
  const before = JSON.stringify(b.serialize());
  for (let i = 0; i < 5; i++) assert.throws(() => b.apply({ type:'attack', uid: 9999, target:{kind:'leader'} }));
  assert.equal(JSON.stringify(b.serialize()), before);
  const fresh = started({ seed: 13 });
  assert.deepEqual(fresh.serialize(), started({ seed: 13 }).serialize());
});

// ヘッドレス30シード
test('headless: 30シードAI対AIが異常終了なく決着する', () => {
  const r = runHeadlessSeeds(Array.from({ length: 30 }, (_, i) => i + 1));
  assert.equal(r.games, 30); assert.equal(r.abnormal, 0);
  assert.equal(r.playerWins + r.enemyWins + r.draws, 30);
});
