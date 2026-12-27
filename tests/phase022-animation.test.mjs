// 演出強化テスト: AnimationManager / 固有演出計画 / 不発時の非表示 /
// 省略モード / 同一シード・同一行動列での状態不変性
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getCard } from '../src/data/cards.js';
import { createBattle } from '../src/engine/engine.js';
import {
  CARD_ANIMATION_DEFS, RARITY_ANIMATION, animationDuration,
} from '../src/data/animation-defs.js';
import {
  AnimationManager, planAnimationSteps, createDisabledAnimationManager,
} from '../src/ui/animation-manager.js';

const cardInfo = id => getCard(id);
const started = (cfg = {}) => {
  const b = createBattle({ seed: 7, shuffle: false, ...cfg });
  b.apply({ type: 'mulligan', indices: [] });
  return b;
};
const unit = (b, cardId, over = {}) => {
  const c = getCard(cardId);
  return { uid: b.nextUid++, cardId, atk: c.atk, hp: c.hp, maxHp: c.hp,
    keywords: [...c.keywords], attacked: false, summonedTurn: 0,
    token: !!c.token, deckOrigin: !c.token, generated: !!c.token,
    source: null, ...over };
};
const planFrom = (b, from, opts = {}) =>
  planAnimationSteps(b.publicEvents.slice(from), { cardInfo, ...opts });
const kinds = steps => steps.map(s => s.kind);

test('ANIM-1: レア度別時間目安と3モード', () => {
  assert.ok(RARITY_ANIMATION.N.duration >= 200 && RARITY_ANIMATION.N.duration <= 400);
  assert.ok(RARITY_ANIMATION.R.duration >= 300 && RARITY_ANIMATION.R.duration <= 600);
  assert.ok(RARITY_ANIMATION.SR.duration >= 500 && RARITY_ANIMATION.SR.duration <= 1000);
  assert.ok(RARITY_ANIMATION.UR.duration >= 1000 && RARITY_ANIMATION.UR.duration <= 2000);
  assert.equal(animationDuration('UR', 'skip'), 0);
  assert.ok(animationDuration('UR', 'short') < animationDuration('UR', 'normal'));
  assert.deepEqual(Object.keys(CARD_ANIMATION_DEFS).sort(),
    ['neu_s04', 'neu_u01', 'toy_s02', 'toy_s03', 'toy_u04', 'toy_u06', 'toy_u07']);
  assert.deepEqual(planAnimationSteps(
    [{ seq: 0, type: 'summon', side: 0, uid: 1, cardId: 'neu_u01' }],
    { mode: 'skip', cardInfo }), []);
});

test('ANIM-2: 紙片の兵士 形成・紙の斬撃・折り紙破壊', () => {
  const b = started();
  b.hand[0] = ['neu_u01']; b.mana[0] = 8;
  let from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0, target: null });
  let steps = planFrom(b, from);
  assert.deepEqual(kinds(steps), ['card-use', 'summon']);
  assert.equal(steps[1].motif, 'paper');
  assert.match(steps[1].label, /紙片が集まって形成/);
  // 相打ちで攻撃・破壊
  b.board[1] = [unit(b, 'neu_u02')];
  b.board[0][0].summonedTurn = 0;
  from = b.publicEvents.length;
  b.apply({ type: 'attack', uid: b.board[0][0].uid,
    target: { kind: 'unit', side: 1, uid: b.board[1][0].uid } });
  steps = planFrom(b, from);
  const attack = steps.find(s => s.kind === 'attack');
  assert.equal(attack.motif, 'paper-slash');
  assert.equal(attack.amount, 2); // 実際の与ダメージ
  assert.equal(attack.taken, 3);  // 実際の反撃
  const death = steps.find(s => s.kind === 'death' && s.cardId === 'neu_u01');
  assert.match(death.label, /折り紙がほどけて紙片に/);
});

test('ANIM-3: 鼓笛隊は実際に強化された味方だけへ音符・波紋と攻撃力上昇', () => {
  const b = started();
  b.board[0] = [unit(b, 'neu_u02'), unit(b, 'neu_u06')];
  const allyUids = b.board[0].map(u => u.uid);
  b.hand[0] = ['toy_u04']; b.mana[0] = 8;
  const from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0, target: null });
  const steps = planFrom(b, from);
  const buff = steps.find(s => s.kind === 'buff-others');
  assert.equal(buff.motif, 'drum');
  assert.deepEqual(buff.targetUids, allyUids); // 自分自身は含まない
  assert.equal(buff.amountAtk, 1);
  assert.equal(buff.perTargetLabel, '攻撃力+1');
  assert.deepEqual(b.board[0].slice(0, 2).map(u => u.atk), [4, 2]);
  // 味方がいなければ強化演出を出さない
  const solo = started();
  solo.hand[0] = ['toy_u04']; solo.mana[0] = 8;
  const f2 = solo.publicEvents.length;
  solo.apply({ type: 'play', handIndex: 0, target: null });
  assert.ok(!planFrom(solo, f2).some(s => s.kind === 'buff-others'));
});

test('ANIM-4: からくり騎士 歯車召喚・防壁・味方破壊で歯車集結と+1/+1同期', () => {
  const b = started();
  b.hand[0] = ['toy_u06']; b.mana[0] = 8;
  let from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0, target: null });
  let steps = planFrom(b, from);
  assert.equal(steps.find(s => s.kind === 'summon').motif, 'gear');
  assert.ok(steps.some(s => s.kind === 'guard' && /防壁の盾/.test(s.label)));
  // 他味方破壊で実際に発動したときだけ
  b.board[0].push(unit(b, 'toy_u03'));
  b.board[1] = [unit(b, 'neu_u02')];
  const knightUid = b.board[0][0].uid;
  from = b.publicEvents.length;
  b.apply({ type: 'attack', uid: b.board[0][1].uid,
    target: { kind: 'unit', side: 1, uid: b.board[1][0].uid } });
  steps = planFrom(b, from);
  const buff = steps.find(s => s.kind === 'buff' && s.uid === knightUid);
  assert.ok(buff);
  assert.equal(buff.motif, 'gear');
  assert.deepEqual([buff.amountAtk, buff.amountHp], [1, 1]);
  assert.equal(buff.perTargetLabel, '+1/+1');
  // 順序: 破壊 → トークン生成 → 騎士強化（実際の効果発動順）
  const idx = k => steps.findIndex(s => s.kind === k);
  assert.ok(idx('death') < idx('token-summon'));
  assert.ok(idx('token-summon') < steps.indexOf(buff));
});

test('ANIM-5: 玩具の王 初回のみカットイン・累計強化値・破壊で小型人形順次', () => {
  const b = started();
  b.destroyedCount[0] = 4; // 累計4体 → +2/+2
  b.hand[0] = ['toy_u07', 'toy_u07']; b.mana[0] = 16;
  const seen = new Set();
  let from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0, target: null });
  let steps = planFrom(b, from, { seenCutins: seen });
  const cutin = steps.find(s => s.kind === 'cutin');
  assert.ok(cutin);
  assert.equal(cutin.amount, 2);
  assert.match(cutin.label, /破壊累計強化 \+2\/\+2/);
  assert.ok(cutin.duration >= 1000 && cutin.duration <= 2000);
  assert.deepEqual([b.board[0][0].atk, b.board[0][0].hp], [7, 8]);
  // 繰り返し召喚ではカットインを避ける
  from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0, target: null });
  steps = planFrom(b, from, { seenCutins: seen });
  assert.ok(!steps.some(s => s.kind === 'cutin'));
  assert.ok(steps.some(s => s.kind === 'summon'));
  // 破壊時は王冠の光が消え、実際に生成される小型人形が順次出現
  const king = b.board[0][0];
  king.hp = 1; king.summonedTurn = 0; // 攻撃可能な状態にする
  b.board[1] = [unit(b, 'neu_u02')];
  from = b.publicEvents.length;
  b.apply({ type: 'attack', uid: king.uid,
    target: { kind: 'unit', side: 1, uid: b.board[1][0].uid } });
  steps = planFrom(b, from, { seenCutins: seen });
  const death = steps.find(s => s.kind === 'death' && s.cardId === 'toy_u07');
  assert.match(death.label, /王冠の光が消える/);
  const tokens = steps.filter(s => s.kind === 'token-summon');
  assert.equal(tokens.length, 3);
  assert.ok(steps.indexOf(death) < steps.indexOf(tokens[0]));
  assert.deepEqual(tokens.map(s => s.seq),
    [...tokens.map(s => s.seq)].sort((a, c) => a - c));
});

test('ANIM-6: 癒しのしおり 実際の回復量（上限で頭打ち含む）', () => {
  const b = started();
  b.hp[0] = b.maxHp[0] - 2; // 4回復でも実際は+2
  b.hand[0] = ['neu_s04']; b.mana[0] = 8;
  const from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0, target: null });
  const heal = planFrom(b, from).find(s => s.kind === 'heal');
  assert.equal(heal.motif, 'bookmark');
  assert.equal(heal.amount, 2);
  assert.equal(heal.perTargetLabel, 'HP +2');
});

test('ANIM-7: おもちゃの修理 成立時のみ幻影・糸、不発時は成功演出なし', () => {
  const b = started();
  b.graveyard[0] = ['neu_u01'];
  b.graveyardInstances[0] = [{ uid: b.nextUid++, cardId: 'neu_u01',
    order: b.nextGraveOrder++ }];
  b.hand[0] = ['toy_s02']; b.mana[0] = 8;
  let from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0,
    target: { graveyardUid: b.graveyardInstances[0][0].uid } });
  let steps = planFrom(b, from);
  const phantom = steps.find(s => s.kind === 'repair-phantom');
  assert.ok(phantom);
  assert.equal(phantom.phantomCardId, 'neu_u01');
  assert.ok(steps.some(s => s.kind === 'resummon' && s.motif === 'repair'));
  assert.ok(steps.indexOf(phantom) <
    steps.findIndex(s => s.kind === 'resummon'));
  // 墓地が空なら不発: 幻影も再召喚も出さない
  const empty = started();
  empty.hand[0] = ['toy_s02']; empty.mana[0] = 8;
  from = empty.publicEvents.length;
  empty.apply({ type: 'play', handIndex: 0, target: null });
  steps = planFrom(empty, from);
  assert.ok(!steps.some(s => s.kind === 'repair-phantom'));
  assert.ok(!steps.some(s => s.kind === 'resummon'));
  assert.ok(steps.some(s => s.kind === 'fizzle'));
});

test('ANIM-8: 真夜中の人形劇 照明・糸・順次再召喚、不発時は暗転しない', () => {
  const b = started();
  const grave = ['neu_u01', 'toy_u03', 'neu_u06'];
  b.graveyard[0] = [...grave];
  b.graveyardInstances[0] = grave.map(cardId =>
    ({ uid: b.nextUid++, cardId, order: b.nextGraveOrder++ }));
  b.hand[0] = ['toy_s03']; b.mana[0] = 8;
  let from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0, target: null });
  let steps = planFrom(b, from);
  const dim = steps.find(s => s.kind === 'night-dim');
  assert.ok(dim);
  const resummons = steps.filter(s => s.kind === 'resummon');
  assert.equal(resummons.length, 3);
  assert.deepEqual(dim.targetUids, resummons.map(s => s.uid));
  assert.ok(dim.dimDuration > dim.duration);
  assert.ok(steps.indexOf(dim) < steps.indexOf(resummons[0]));
  assert.deepEqual(resummons.map(s => s.cardId), grave);
  // 対象なしでは暗転・糸を出さない
  const empty = started();
  empty.hand[0] = ['toy_s03']; empty.mana[0] = 8;
  from = empty.publicEvents.length;
  empty.apply({ type: 'play', handIndex: 0, target: null });
  steps = planFrom(empty, from);
  assert.ok(!steps.some(s => s.kind === 'night-dim'));
  assert.ok(!steps.some(s => s.kind === 'resummon'));
});

test('ANIM-9: 共通演出 ドロー・防壁被攻撃・強化・回復の計画', () => {
  const b = started();
  b.board[0] = [unit(b, 'neu_u02')];
  b.board[1] = [unit(b, 'neu_u06')]; // 防壁
  b.hand[0] = ['neu_s03', 'neu_s05']; b.mana[0] = 8;
  let from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0,
    target: { side: 0, uid: b.board[0][0].uid } });
  let steps = planFrom(b, from);
  const buff = steps.find(s => s.kind === 'buff');
  assert.deepEqual([buff.amountAtk, buff.amountHp], [2, 2]);
  from = b.publicEvents.length;
  b.apply({ type: 'play', handIndex: 0, target: null }); // 2枚ドロー
  steps = planFrom(b, from);
  assert.equal(steps.filter(s => s.kind === 'draw').length, 2);
  const guardUid = b.board[1][0].uid;
  from = b.publicEvents.length;
  b.apply({ type: 'attack', uid: b.board[0][0].uid,
    target: { kind: 'unit', side: 1, uid: guardUid } });
  steps = planFrom(b, from);
  assert.ok(steps.some(s => s.kind === 'guard' && s.uid === guardUid));
});

test('ANIM-10: AnimationManager 順序再生・世代キャンセル・省略・無効化', async () => {
  const played = [];
  const mgr = new AnimationManager({
    mode: 'normal',
    playStep: async step => { played.push(step.kind); },
  });
  mgr.reset(1);
  const n = mgr.enqueue([
    { seq: 0, type: 'card_played', side: 0, cardId: 'neu_u01' },
    { seq: 1, type: 'summon', side: 0, uid: 5, cardId: 'neu_u01', source: 'hand' },
  ], { generation: 1, cardInfo });
  assert.equal(n, 2);
  await new Promise(r => setTimeout(r, 30));
  assert.deepEqual(played, ['card-use', 'summon']);
  assert.equal(mgr.log.length, 2);
  // キャンセル後は旧世代のキューが再生されない
  mgr.enqueue([{ seq: 2, type: 'draw', side: 0, reason: 'turn' }],
    { generation: 1, cardInfo });
  mgr.cancel();
  await new Promise(r => setTimeout(r, 30));
  assert.equal(mgr.pending, 0);
  // 省略モード・無効化マネージャは描画しない
  const disabled = createDisabledAnimationManager();
  assert.equal(disabled.enabled, false);
  assert.equal(disabled.enqueue(
    [{ seq: 0, type: 'summon', side: 0, uid: 1, cardId: 'toy_u07' }],
    { cardInfo }), 0);
  assert.equal(disabled.log.length, 0);
});

test('ANIM-11: 同一シード・同一行動列で演出計画の有無が最終状態を変えない', () => {
  const run = withAnim => {
    const b = started({ seed: 42 });
    const mgr = withAnim
      ? new AnimationManager({ mode: 'normal', playStep: async () => {} })
      : createDisabledAnimationManager();
    mgr.reset(1);
    let seen = 0;
    const sync = () => {
      mgr.enqueue(b.publicEvents.slice(seen), { generation: 1, cardInfo });
      seen = b.publicEvents.length;
    };
    sync();
    for (let i = 0; i < 40 && b.winner === null; i++) {
      const legal = b.legalActions(b.current);
      const action = legal.find(a => a.type === 'play') ||
        legal.find(a => a.type === 'attack') ||
        legal.find(a => a.type === 'endTurn');
      b.apply(action);
      sync();
    }
    return b;
  };
  const a = run(true), c = run(false);
  assert.equal(JSON.stringify(a.serialize()), JSON.stringify(c.serialize()));
  // 計画関数は入力イベントを変更しない
  const events = a.publicEvents.slice(-8);
  const before = JSON.stringify(events);
  planAnimationSteps(events, { cardInfo });
  assert.equal(JSON.stringify(events), before);
});
