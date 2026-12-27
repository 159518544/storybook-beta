// Phase 01.1 回帰テスト（検収・修正指示書 P0-1〜P0-4 のエンジン側）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Battle, createBattle } from '../src/engine/engine.js';
import { getCard } from '../src/data/cards.js';

const started = (cfg = {}) => { const b = createBattle({ seed: 7, ...cfg }); b.apply({ type:'mulligan', indices: [] }); return b; };
const unit = (b, cardId, over = {}) => { const c = getCard(cardId);
  return { uid: b.nextUid++, cardId, atk: c.atk, hp: c.hp, maxHp: c.hp, keywords: [...c.keywords], attacked:false, summonedTurn: 0, ...over }; };
const clone = o => JSON.parse(JSON.stringify(o));

// ---- P0-4: マリガン合法手API整合 ----
test('P0-4: マリガン合法手は任意組合せを列挙（先攻16通り/後攻32通り）', () => {
  const first = createBattle({ seed: 11 });
  assert.equal(first.hand[0].length, 4);
  assert.equal(first.legalActions(0).length, 16);
  assert.equal(first.legalActions().length, 16); // 引数なし=操作主体プレイヤー0
  assert.deepEqual(first.legalActions(1), []);
  const second = createBattle({ seed: 11, firstPlayer: 1 });
  assert.equal(second.current, 1);
  assert.equal(second.hand[0].length, 5);
  assert.equal(second.legalActions().length, 32); // 敵先攻でも空にならない
  assert.equal(second.legalActions(0).length, 32);
  assert.deepEqual(second.legalActions(1), []);
  for (const a of second.legalActions(0)) {
    assert.equal(a.type, 'mulligan'); assert.equal(a.side, 0);
    assert.ok(second.isLegal(a, 0));
  }
});
test('P0-4: 0枚・全枚・任意組合せがisLegal/applyと整合（後攻含む）', () => {
  for (const cfg of [{}, { firstPlayer: 1 }]) {
    const probe = createBattle({ seed: 3, ...cfg });
    for (const a of probe.legalActions(0)) {
      const b = createBattle({ seed: 3, ...cfg });
      assert.ok(b.isLegal(a, 0), JSON.stringify(a));
      b.apply(a); // 例外なく適用できる
      assert.equal(b.phase, 'battle');
      assert.equal(b.hand[0].length, cfg.firstPlayer ? 5 : 4);
    }
  }
});
test('P0-4: 不正インデックス・重複・敵側・再交換はisLegal=falseかつapply拒否', () => {
  const b = createBattle({ seed: 11 });
  for (const bad of [
    { type:'mulligan', indices:[999] },
    { type:'mulligan', indices:[4] },
    { type:'mulligan', indices:[-1] },
    { type:'mulligan', indices:[0, 0] },
    { type:'mulligan', indices:[0.5] },
    { type:'mulligan', side:1, indices:[] },
    { type:'mulligan', indices:'x' },
  ]) {
    assert.equal(b.isLegal(bad, 0), false, JSON.stringify(bad));
    assert.throws(() => b.apply(clone(bad)), /illegal mulligan|actor/);
  }
  assert.equal(b.isLegal({ type:'mulligan', indices:[] }, 1), false);
  b.apply({ type:'mulligan', indices:[2, 0] }); // 未ソートも正規化して受理
  assert.equal(b.phase, 'battle');
  assert.equal(b.isLegal({ type:'mulligan', indices:[] }, 0), false); // 再交換不可
  assert.throws(() => b.apply({ type:'mulligan', indices:[] }), /illegal mulligan/);
});

// ---- P0-1: 対象側指定付きアクションスキーマ ----
test('P0-1: 攻撃対象は敵側sideを持ち、自リーダー対象は違法', () => {
  const b = started({ shuffle: false });
  b.board[0] = [unit(b, 'neu_u02')]; b.board[1] = [unit(b, 'neu_u01')];
  const atks = b.legalActions(0).filter(a => a.type === 'attack');
  assert.ok(atks.length >= 2);
  for (const a of atks) assert.equal(a.target.side, 1);
  const uid = b.board[0][0].uid;
  assert.ok(b.isLegal({ type:'attack', uid, target:{ kind:'leader', side:1 } }, 0));
  assert.equal(b.isLegal({ type:'attack', uid, target:{ kind:'leader', side:0 } }, 0), false);
  assert.throws(() => b.apply({ type:'attack', uid, target:{ kind:'leader', side:0 } }), /illegal/);
  assert.equal(b.hp[1], 14); // 自リーダー指定で敵HPが減らない
  // 旧形式（side省略）は敵側として正規化され受理される
  assert.ok(b.isLegal({ type:'attack', uid, target:{ kind:'leader' } }, 0));
});

// ---- P0-3: deserialize検証強化 ----
test('P0-3: 検収例 rulesVersion="bad" / mana=999 を拒否', () => {
  const b = started();
  const s1 = b.serialize(); s1.rulesVersion = 'bad';
  assert.throws(() => Battle.deserialize(s1), /rulesVersion/);
  const s2 = b.serialize(); s2.mana[0] = 999;
  assert.throws(() => Battle.deserialize(s2), /mana/);
  const s3 = b.serialize(); s3.version = 'phase99-9.9';
  assert.throws(() => Battle.deserialize(s3), /version/);
  // 旧Phase01セーブ（phase01-1.0）は互換リストで受理
  const s4 = b.serialize(); s4.version = 'phase01-1.0';
  assert.deepEqual(Battle.deserialize(clone(s4)).serialize().hp, b.hp);
});
test('P0-3: 型・範囲・上限・整合性の不正データを拒否', () => {
  const b = started();
  b.board[0] = [unit(b, 'neu_u02')];
  // 盤面ユニット追加で保存則が崩れるため、正当セーブは別途作る
  const legit = started(); legit.apply({ type:'endTurn' });
  const base = legit.serialize();
  const cases = [
    ['hp型', s => { s.hp[0] = '30'; }],
    ['hp超過', s => { s.hp[0] = s.maxHp[0] + 1; }],
    ['maxHp不正', s => { s.maxHp[1] = 0; }],
    ['maxMana超過', s => { s.maxMana[0] = 99; }],
    ['mana>maxMana', s => { s.mana[0] = s.maxMana[0] + 1; }],
    ['phase不正', s => { s.phase = 'lobby'; }],
    ['current不正', s => { s.current = 2; }],
    ['winner不整合', s => { s.winner = 0; }],
    ['ターン不整合', s => { s.playerTurns = 50; }],
    ['疲労負数', s => { s.fatigue[0] = -1; }],
    ['skillUsed型', s => { s.skillUsed[0] = 'yes'; }],
    ['未知カード', s => { s.hand[0][0] = 'xxx'; }],
    ['デッキ構成改変', s => { s.config.decks[0][0] = 'neu_u09'; }],
    ['rng欠落', s => { delete s.rngState; }],
    ['rng長さ', s => { s.rngState.mt = [1, 2, 3]; }],
    ['rng値範囲', s => { s.rngState.mt[0] = -1; }],
    ['rng index', s => { s.rngState.index = 9999; }],
    ['イベントseq', s => { s.publicEvents[0].seq = 99; }],
    ['イベント型', s => { s.publicEvents[0].type = 'hack'; }],
    ['seed不一致', s => { s.seed = 12345; }],
    ['firstPlayer不一致', s => { s.firstPlayer = 1 - s.firstPlayer; }],
  ];
  for (const [name, mut] of cases) {
    const s = clone(base); mut(s);
    assert.throws(() => Battle.deserialize(s), /invalid saved state/, name);
  }
});
test('P0-3: 手札・盤面上限、UID重複、nextUid不整合を拒否（保存則は維持）', () => {
  // 手札9枚: 山札から手札へ移して保存則を保ったまま上限超過させる
  const b = started();
  const s = b.serialize();
  while (s.hand[0].length <= 8) s.hand[0].push(s.deck[0].pop());
  assert.throws(() => Battle.deserialize(s), /maxHand/);
  // 盤面6体: 手札/山札のユニットを盤面へ移して保存則を保つ
  const b2 = started({ shuffle: false });
  const s2 = b2.serialize();
  let uid = 100;
  const pool = [...s2.deck[0], ...s2.hand[0]].filter(id => getCard(id).kind === 'unit');
  s2.board[0] = pool.slice(0, 6).map(id => { const c = getCard(id);
    return { uid: uid++, cardId: id, atk: c.atk, hp: c.hp, maxHp: c.hp, keywords: [...c.keywords], attacked: false, summonedTurn: 0 }; });
  const used = s2.board[0].map(u => u.cardId);
  for (const id of used) {
    const di = s2.deck[0].indexOf(id);
    if (di >= 0) s2.deck[0].splice(di, 1); else s2.hand[0].splice(s2.hand[0].indexOf(id), 1);
  }
  s2.nextUid = uid;
  assert.throws(() => Battle.deserialize(s2), /maxBoard/);
  // UID重複
  const s3 = clone(s2); s3.board[0] = s3.board[0].slice(0, 2);
  s3.deck[0].push(...used.slice(2));
  s3.board[0][1].uid = s3.board[0][0].uid;
  assert.throws(() => Battle.deserialize(s3), /duplicate unit uid/);
  // nextUidが既存UID以下
  const s4 = clone(s3); s4.board[0][1].uid = s4.board[0][0].uid + 1; s4.nextUid = s4.board[0][0].uid;
  assert.throws(() => Battle.deserialize(s4), /nextUid/);
});
test('P0-3: 正当セーブ（マリガン中/戦闘中/終了後）は復元可能で等価', () => {
  const m = createBattle({ seed: 9, firstPlayer: 1 });
  assert.deepEqual(Battle.deserialize(clone(m.serialize())).serialize(), m.serialize());
  const b = started({ seed: 9 });
  b.apply({ type:'endTurn' });
  assert.deepEqual(Battle.deserialize(clone(b.serialize())).serialize(), b.serialize());
  const fin = started({ shuffle: false });
  fin.board[0] = [unit(fin, 'neu_u02')];
  // 保存則を保つため山札から同カードを1枚除く
  fin.deck[0].splice(fin.deck[0].indexOf('neu_u02'), 1);
  fin.hp[1] = 3;
  fin.apply({ type:'attack', uid: fin.board[0][0].uid, target:{ kind:'leader', side:1 } });
  assert.equal(fin.phase, 'finished');
  assert.deepEqual(Battle.deserialize(clone(fin.serialize())).serialize(), fin.serialize());
});
