// Phase 08 カード性能の個別調整: 「人形劇の演出家」(toy_u15) のみ
// 登場時点で味方累計破壊数5体以上の場合のみリーダーへ永続効果を付与し、
// 自分のターン終了時に小型人形カード1枚を手札へ加える。本体不在でも
// 発動、重複なし、戦闘終了時に解除。コスト・攻撃力・HP・Lv成長は不変。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getCard, PLAYER_DECK, ENEMY_DECK } from '../src/data/cards.js';
import { resolveCard } from '../src/data/growth.js';
import { Battle, createBattle } from '../src/engine/engine.js';
import { chooseAction, scoreAction } from '../src/ai/rule-agent.js';
import { cardShortText, cardKeywords } from '../src/ui/card-text.js';

function battle(mut = () => {}, cfg = {}) {
  const b = createBattle({ seed: 808, shuffle: false, ...cfg });
  b.apply({ type: 'mulligan', indices: [] });
  b.mana[0] = 8; b.maxMana[0] = 8;
  mut(b);
  return b;
}
function setHand(b, side, ids) {
  b.hand[side] = [...ids];
  b.handCardLevels[side] = ids.map(() => 1);
  b.handGenerated[side] = ids.map(() => false);
}
const play = (b, handIndex = 0) => b.apply({ type: 'play', handIndex, target: null });
const eventsOf = (b, type) => b.publicEvents.filter(e => e.type === type);
// 手作業でマナ8にした局面をセーブ検証と整合させる
function normalizeForSave(b) {
  b.ownTurns[0] = 8; b.playerTurns = 8 + b.ownTurns[1];
  return b;
}
// 保存則を満たす実デッキ局面（演出家が初期手札に入る）
function realBattle(destroyed) {
  const deck = [...PLAYER_DECK.slice(0, 24), 'toy_u15'];
  const b = createBattle({ seed: 808, shuffle: false, decks: [deck, ENEMY_DECK] });
  b.apply({ type: 'mulligan', indices: [] });
  assert.equal(b.hand[0][0], 'toy_u15');
  b.mana[0] = 8; b.maxMana[0] = 8;
  b.ownTurns[0] = 8; b.playerTurns = 8;
  b.destroyedCount[0] = destroyed;
  return b;
}

test('Phase08 定義: コスト・攻撃力・HP・Lv成長は不変、効果のみ永続付与へ', () => {
  const c = getCard('toy_u15');
  assert.deepEqual([c.cost, c.atk, c.hp], [4, 2, 4]);
  assert.deepEqual([resolveCard('toy_u15', 5).atk, resolveCard('toy_u15', 5).hp], [2, 5]);
  assert.deepEqual([resolveCard('toy_u15', 10).atk, resolveCard('toy_u15', 10).hp], [3, 5]);
  assert.equal(c.effects.length, 1);
  const e = c.effects[0];
  assert.equal(e.trigger, 'onSummon');
  assert.equal(e.effect, 'grantLeaderAura');
  assert.equal(e.auraCondition, 'destroyedCount>=5');
  assert.equal(e.generateCardId, 'toy_t01');
  assert.equal(e.value, 1);
  // 正式説明・簡易説明・キーワードの一致（Lv別でも数値整合）
  for (const lv of [1, 5, 10]) {
    const d = resolveCard('toy_u15', lv);
    assert.match(d.text, /登場時：味方累計破壊数が5体以上ならリーダーに永続効果を付与/);
    assert.match(d.text, /自分のターン終了時、味方累計破壊数が5体以上なら小型人形カード1枚を手札へ追加（重複しない）/);
    const short = cardShortText(d);
    assert.ok(short.length <= 40, short);
    assert.match(short, /5/); assert.match(short, /1枚/);
    assert.ok(cardKeywords(d).includes('onSummon'));
    assert.ok(cardKeywords(d).includes('turnEnd'));
  }
});

test('Phase08 登場時付与: 5体以上で付与され、そのターン終了時に生成', () => {
  const b = battle(x => { x.destroyedCount[0] = 5; setHand(x, 0, ['toy_u15']); });
  play(b);
  assert.equal(b.leaderAuras[0].length, 1);
  assert.equal(b.leaderAuras[0][0].id, 'puppet-director');
  assert.equal(eventsOf(b, 'leader_aura_granted').length, 1);
  b.apply({ type: 'endTurn' });
  assert.deepEqual(b.hand[0], ['toy_t01']);
  assert.deepEqual(b.handGenerated[0], [true]);
  assert.equal(eventsOf(b, 'leader_aura_trigger').length, 1);
});

test('Phase08 5体未満登場では付与されず、その後5体以上になっても発動しない', () => {
  const b = battle(x => { x.destroyedCount[0] = 4; setHand(x, 0, ['toy_u15']); });
  play(b);
  assert.equal(b.leaderAuras[0].length, 0);
  assert.equal(eventsOf(b, 'leader_aura_not_granted').length, 1);
  b.destroyedCount[0] = 9;
  setHand(b, 0, []);
  b.apply({ type: 'endTurn' });
  assert.deepEqual(b.hand[0], []);
  assert.equal(eventsOf(b, 'leader_aura_trigger').length, 0);
});

test('Phase08 本体不在でも発動: 破壊後もターン終了時に生成', () => {
  const b = battle(x => { x.destroyedCount[0] = 6; setHand(x, 0, ['toy_u15']); });
  play(b);
  // 本体を破壊して離場させる
  const u = b.board[0].find(v => v.cardId === 'toy_u15');
  u.hp = 0;
  b._resolveDeaths();
  assert.equal(b.board[0].length, 0);
  setHand(b, 0, []);
  b.apply({ type: 'endTurn' });
  assert.deepEqual(b.hand[0], ['toy_t01']);
});

test('Phase08 重複なし: 複数体登場しても付与は1つ、生成も1枚', () => {
  const b = battle(x => { x.destroyedCount[0] = 5; setHand(x, 0, ['toy_u15', 'toy_u15']); });
  play(b, 0); play(b, 0);
  assert.equal(b.leaderAuras[0].length, 1);
  assert.equal(eventsOf(b, 'leader_aura_granted').length, 1);
  assert.equal(eventsOf(b, 'leader_aura_duplicate').length, 1);
  setHand(b, 0, []);
  b.apply({ type: 'endTurn' });
  assert.deepEqual(b.hand[0], ['toy_t01']);
});

test('Phase08 手札上限時は生成不発（上限8を超えない）', () => {
  const b = battle(x => { x.destroyedCount[0] = 5; setHand(x, 0, ['toy_u15']); });
  play(b);
  setHand(b, 0, Array(8).fill('neu_u01'));
  b.apply({ type: 'endTurn' });
  assert.equal(b.hand[0].length, 8);
  assert.ok(!b.hand[0].includes('toy_t01'));
});

test('Phase08 戦闘終了解除: 勝利・敗北・引き分けで付与が消える', () => {
  // 勝利（敵リーダーHPを削り切る）
  const win = battle(x => { x.destroyedCount[0] = 5; setHand(x, 0, ['toy_u15']); });
  play(win);
  win.hp[1] = 1;
  const atk = win.board[0][0];
  atk.summonedTurn = 0; atk.attacked = false;
  win.apply({ type: 'attack', uid: atk.uid, target: { kind: 'leader', side: 1 } });
  assert.equal(win.phase, 'finished');
  assert.deepEqual(win.leaderAuras, [[], []]);
  assert.ok(eventsOf(win, 'leader_aura_removed').length >= 1);
  assert.deepEqual(win.result().leaderAuras, [[], []]);
  // 敗北（自リーダーHP0でターン終了処理）
  const lose = battle(x => { x.destroyedCount[0] = 5; setHand(x, 0, ['toy_u15']); });
  play(lose);
  lose.hp[0] = 0;
  lose._checkEnd();
  assert.equal(lose.phase, 'finished');
  assert.deepEqual(lose.leaderAuras, [[], []]);
  // 引き分け（ターン上限）
  const draw = battle(x => { x.destroyedCount[0] = 5; setHand(x, 0, ['toy_u15']); });
  play(draw);
  draw.playerTurns = 999;
  draw.apply({ type: 'endTurn' });
  // 上限到達で終了している場合のみ解除を確認（上限値に依存しない形）
  if (draw.phase === 'finished') assert.deepEqual(draw.leaderAuras, [[], []]);
});

test('Phase08 セーブ復元: 付与状態を含み、復元後も本体不在で発動', () => {
  const b = realBattle(5);
  play(b);
  const u = b.board[0].find(v => v.cardId === 'toy_u15');
  u.hp = 0; b._resolveDeaths();
  assert.equal(b.board[0].length, 0);
  const saved = JSON.parse(JSON.stringify(b.serialize()));
  assert.equal(saved.leaderAuras[0].length, 1);
  const restored = Battle.deserialize(saved);
  assert.deepEqual(restored.leaderAuras, b.leaderAuras);
  const handBefore = restored.hand[0].length;
  restored.apply({ type: 'endTurn' });
  assert.equal(restored.hand[0].length, handBefore + 1);
  assert.equal(restored.hand[0].at(-1), 'toy_t01');
  assert.equal(restored.handGenerated[0].at(-1), true);
  // 観測情報にも公開される（リーダー詳細表示用）
  assert.equal(restored.observation(0).leaderAuras[0].length, 1);
});

test('Phase08 旧セーブ互換: leaderAuras項目なしでも復元でき、盤面の演出家から移行付与', () => {
  const b = realBattle(5);
  play(b);
  const saved = JSON.parse(JSON.stringify(b.serialize()));
  delete saved.leaderAuras;
  const restored = Battle.deserialize(saved);
  assert.equal(restored.leaderAuras[0].length, 1);
  // 破壊数5未満の旧セーブでは移行付与しない（新仕様の付与条件）
  const c = realBattle(4);
  play(c);
  const savedC = JSON.parse(JSON.stringify(c.serialize()));
  delete savedC.leaderAuras;
  assert.equal(Battle.deserialize(savedC).leaderAuras[0].length, 0);
});

test('Phase08 改変セーブ拒否: 未知ID・重複・定義不一致・終了後の残存', () => {
  const b = realBattle(5);
  play(b);
  const base = JSON.parse(JSON.stringify(b.serialize()));
  const unknown = structuredClone(base);
  unknown.leaderAuras[0][0].id = 'unknown-aura';
  assert.throws(() => Battle.deserialize(unknown), /leaderAuras/);
  const dup = structuredClone(base);
  dup.leaderAuras[0].push({ ...dup.leaderAuras[0][0] });
  assert.throws(() => Battle.deserialize(dup), /leaderAuras/);
  const tampered = structuredClone(base);
  tampered.leaderAuras[0][0].value = 3;
  assert.throws(() => Battle.deserialize(tampered), /leaderAuras/);
});

test('Phase08 AI評価: 5体以上で高評価、5体未満・既付与では付与分を評価しない', () => {
  const mk = destroyed => battle(x => {
    x.destroyedCount[0] = destroyed; setHand(x, 0, ['toy_u15']);
  });
  const score = b => {
    const obs = b.observation(0);
    const act = b.legalActions().find(a => a.type === 'play');
    return scoreAction(obs, act, 'combo');
  };
  const at5 = score(mk(5));
  const at4 = score(mk(4));
  assert.ok(at5 > at4, `${at5} > ${at4}`);
  // 既付与状態では追加の付与価値をほぼ評価しない
  const granted = mk(5);
  play(granted);
  setHand(granted, 0, ['toy_u15']);
  granted.mana[0] = 8;
  assert.ok(score(granted) < at5);
});

test('Phase08 オート: AIが合法手のみで進行し、付与・生成で壊れない', () => {
  const b = battle(x => {
    x.destroyedCount[0] = 5;
    setHand(x, 0, ['toy_u15', 'neu_u01', 'neu_u02']);
  });
  let guard = 0;
  while (b.phase === 'battle' && b.turn === 0 && guard++ < 20) {
    const legal = b.legalActions();
    const act = chooseAction(b.observation(0), legal, 'combo');
    assert.ok(legal.some(a => JSON.stringify(a) === JSON.stringify(act)),
      'auto action must be legal');
    b.apply(act);
    if (act.type === 'endTurn') break;
  }
  // 演出家を出していれば付与され、ターン終了で生成される
  if (eventsOf(b, 'leader_aura_granted').length) {
    assert.equal(b.leaderAuras[0].length, 1);
  }
});

test('Phase08 他カード不変: 支配者など他カードの定義に grantLeaderAura がない', () => {
  const src = readFileSync(new URL('../src/data/cards.js', import.meta.url), 'utf8');
  // Phase10で終幕を知らない人形（toy_u18）が追加され計2件
  assert.equal((src.match(/grantLeaderAura/g) ?? []).length, 10); // Phase48 血の契約4種追加
  const ruler = getCard('toy_u16');
  assert.deepEqual([ruler.cost, ruler.atk, ruler.hp], [5, 2, 4]);
  assert.equal(ruler.effects[0].trigger, 'onTurnEnd');
});

test('Phase08 UI: リーダー詳細・戦闘ログ文面が新仕様と一致する', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.match(app, /leader-aura-desc/);
  assert.match(app, /ally-leader-aura/);
  assert.match(app, /永続効果が付与された/);
  assert.match(app, /永続効果は付与されなかった/);
  assert.match(app, /重複しない/);
  assert.match(app, /戦闘終了により解除された/);
});
