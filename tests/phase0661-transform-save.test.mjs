// Phase 06.6.1 変身効果の戦闘途中セーブ復元（保存則）回帰テスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYER_DECK, ENEMY_DECK, COLLECTIBLE_CARDS } from '../src/data/cards.js';
import { Battle, createBattle } from '../src/engine/engine.js';

// 正規デッキで紙片の兵士（Lv5）を出し、人形遣いの魔女で変身させる
function transformedBattle() {
  const fillers = PLAYER_DECK.filter(id => id !== 'neu_u01').slice(0, 21);
  // 山札は末尾から引く: 初期手札 neu_u01, toy_u17, neu_u02, neu_u03
  const deck = [...fillers, 'neu_u03', 'neu_u02', 'toy_u17', 'neu_u01'];
  assert.equal(deck.length, 25);
  const b = createBattle({ seed: 60661, shuffle: false,
    decks: [deck, ENEMY_DECK],
    cardLevels: [{ neu_u01: 5 }, {}] });
  b.apply({ type: 'mulligan', indices: [] });
  assert.deepEqual(b.hand[0].slice(0, 2), ['neu_u01', 'toy_u17']);
  b.apply({ type: 'play', handIndex: 0 }); // 紙片の兵士（コスト1）
  const soldier = b.board[0][0];
  assert.equal(soldier.cardId, 'neu_u01');
  // 人形遣いの魔女（コスト5）を出せるまで正規にターンを進める
  while (b.mana[0] < 5) {
    b.apply({ type: 'endTurn' });
    b.apply({ type: 'endTurn' });
  }
  const witchIndex = b.hand[0].indexOf('toy_u17');
  b.apply({ type: 'play', handIndex: witchIndex,
    target: { side: 0, uid: soldier.uid } });
  const transformed = b.board[0].find(u => u.uid === soldier.uid);
  assert.equal(transformed.cardId, 'toy_t04');
  assert.deepEqual([transformed.atk, transformed.hp], [3, 3]);
  return { b, soldierUid: soldier.uid };
}

test('変身: 消滅した元カードのID・レベル・デッキ由来を台帳に記録', () => {
  const { b, soldierUid } = transformedBattle();
  const entry = b.ledger.vanished.find(e => e.reason === 'transform');
  assert.ok(entry);
  assert.equal(entry.uid, soldierUid);
  assert.equal(entry.cardId, 'neu_u01');
  assert.equal(entry.level, 5);
  assert.equal(entry.deckOrigin, true);
  assert.equal(entry.side, 0);
});

test('変身: 戦闘途中セーブ→再読み込み復元が成功し状態一致', () => {
  const { b } = transformedBattle();
  const saved = JSON.parse(JSON.stringify(b.serialize()));
  const restored = Battle.deserialize(saved);
  assert.deepEqual(restored.serialize(), saved);
  assert.equal(restored.board[0].some(u => u.cardId === 'toy_t04'), true);
});

test('変身: 旧セーブ（台帳にレベル・由来なし）も救済して復元', () => {
  const { b } = transformedBattle();
  const saved = JSON.parse(JSON.stringify(b.serialize()));
  for (const e of saved.ledger.vanished) {
    delete e.level; delete e.deckOrigin; delete e.generated;
  }
  const restored = Battle.deserialize(saved);
  assert.equal(restored.board[0].some(u => u.cardId === 'toy_t04'), true);
});

test('変身: トークン変身ではデッキ保存則に数えない', () => {
  const { b } = transformedBattle();
  const saved = JSON.parse(JSON.stringify(b.serialize()));
  // 台帳の変身記録をトークン由来に改変すると元カード不足で拒否される
  const entry = saved.ledger.vanished.find(e => e.reason === 'transform');
  entry.deckOrigin = false;
  assert.throws(() => Battle.deserialize(saved),
    /card conservation violated/);
});

// 他の消滅系効果でも保存則検証漏れがないことの確認
function battleWithDraws(playerDraw, enemyDraw = []) {
  const mkDeck = (base, draw, size) => {
    const counts = {};
    for (const id of draw) counts[id] = (counts[id] ?? 0) + 1;
    const fillers = [];
    for (const c of COLLECTIBLE_CARDS) {
      if (fillers.length >= size - draw.length) break;
      const room = 3 - (counts[c.cardId] ?? 0);
      for (let i = 0; i < Math.min(room, 2)
          && fillers.length < size - draw.length; i++)
        fillers.push(c.cardId);
    }
    void base;
    return [...fillers, ...[...draw].reverse()];
  };
  const b = createBattle({ seed: 60662, shuffle: false,
    decks: [mkDeck(PLAYER_DECK, playerDraw, 25),
      mkDeck(ENEMY_DECK, enemyDraw, 20)] });
  b.apply({ type: 'mulligan', indices: [] });
  return b;
}
const waitMana = (b, n) => { while (b.mana[0] < n) {
  b.apply({ type: 'endTurn' }); b.apply({ type: 'endTurn' }); } };
const roundTrip = b => {
  const saved = JSON.parse(JSON.stringify(b.serialize()));
  assert.deepEqual(Battle.deserialize(saved).serialize(), saved);
};
const playId = (b, id, target = null) => b.apply(
  { type: 'play', handIndex: b.hand[b.current].indexOf(id), target });

test('消滅系: 犠牲（味方破壊）後もセーブ復元できる', () => {
  const b = battleWithDraws(['neu_u01', 'neu_s09', 'neu_u02', 'neu_u03']);
  playId(b, 'neu_u01');
  const soldier = b.board[0][0];
  waitMana(b, 1);
  playId(b, 'neu_s09', { side: 0, uid: soldier.uid });
  assert.equal(b.graveyard[0].includes('neu_u01'), true);
  roundTrip(b);
});

test('消滅系: 確定破壊・バウンス後もセーブ復元できる', () => {
  const b = battleWithDraws(['toy_s06', 'neu_s06', 'neu_u02', 'neu_u03'],
    ['neu_u01', 'neu_u02', 'neu_u03', 'neu_u04', 'neu_u06']);
  b.apply({ type: 'endTurn' }); // 敵ターン
  playId(b, 'neu_u01'); // 敵が紙片の兵士を召喚
  const enemy = b.board[1][0];
  b.apply({ type: 'endTurn' });
  waitMana(b, 3);
  playId(b, 'neu_s06', { side: 1, uid: enemy.uid }); // 手札へ戻す
  assert.equal(b.board[1].length, 0);
  roundTrip(b);
  b.apply({ type: 'endTurn' });
  playId(b, 'neu_u01'); // 敵が再召喚
  const enemy2 = b.board[1][0];
  b.apply({ type: 'endTurn' });
  waitMana(b, 5);
  playId(b, 'toy_s06', { side: 1, uid: enemy2.uid }); // 確定破壊
  assert.equal(b.graveyard[1].includes('neu_u01'), true);
  roundTrip(b);
});

test('消滅系: 人形合成（トークン消滅）後もセーブ復元できる', () => {
  const b = battleWithDraws(['toy_s01', 'toy_s07', 'neu_u02', 'neu_u03']);
  waitMana(b, 2);
  playId(b, 'toy_s01'); // 小型人形2体
  assert.equal(b.board[0].filter(u => u.cardId === 'toy_t01').length, 2);
  waitMana(b, 4);
  const dolls = b.board[0].filter(u => u.cardId === 'toy_t01');
  playId(b, 'toy_s07',
    { targets: dolls.map(u => ({ side: 0, uid: u.uid })) });
  assert.equal(b.board[0].some(u => u.cardId === 'toy_t03'), true);
  roundTrip(b);
});
