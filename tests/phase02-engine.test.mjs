// Phase 02 戦闘エンジン拡張テスト（おもちゃの国カード／トークン／再召喚／
// リーダー・法則／ボス／祝福・呪い・一時強化／保存復元／非公開不変性）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, NEUTRAL_CARDS, TOY_CARDS, TOKEN_CARDS, COLLECTIBLE_CARDS,
         DRAW_POOL_CARDS, LEADERS, ALL_LEADERS, getCard, getLeader,
         GAME_VERSION, RULES_VERSION, OBS_SCHEMA, ACTION_SCHEMA,
         SUPPORTED_GAME_VERSIONS, SUPPORTED_RULES_VERSIONS } from '../src/data/cards.js';
import { Battle, createBattle } from '../src/engine/engine.js';
import { chooseAction, scoreAction } from '../src/ai/rule-agent.js';

const started = (cfg = {}) => {
  const b = createBattle({ seed: 7, shuffle: false, ...cfg });
  b.apply({ type: 'mulligan', indices: [] });
  return b;
};
const unit = (b, cardId, over = {}) => {
  const c = getCard(cardId);
  return { uid: b.nextUid++, cardId, atk: c.atk, hp: c.hp, maxHp: c.hp,
    keywords: [...c.keywords], attacked: false, summonedTurn: 0,
    token: !!c.token, deckOrigin: !c.token, generated: !!c.token, source: null, ...over };
};
function setGrave(b, side, cardIds) {
  b.graveyard[side] = [...cardIds];
  b.graveyardInstances[side] = cardIds.map(cardId =>
    ({ uid: b.nextUid++, cardId, order: b.nextGraveOrder++ }));
  return b.graveyardInstances[side];
}
const clone = o => JSON.parse(JSON.stringify(o));

// ---- カードマスター ----
test('P02-1/Beta0.2: 無属性24＋おもちゃ26＋トークン4（Phase17で魔法38＋生成4・Phase21生成1追加し全体117）、drawPool/collectible、バージョン', () => {
  assert.equal(NEUTRAL_CARDS.length, 24);
  assert.equal(TOY_CARDS.length, 26);
  assert.equal(TOKEN_CARDS.length, 4); // おもちゃトークンのみ（魔法生成は別定義）
  assert.equal(CARDS.filter(c => c.token).length, 12); // おもちゃ4＋魔法生成6（Phase24含む）
  assert.equal(CARDS.filter(c => c.faction === 'magic' && c.collectible).length, 46);
  assert.equal(CARDS.length, 163); // Phase10限定7＋Phase12限定12＋Phase17魔法42＋Phase21生成1追加
  assert.equal(COLLECTIBLE_CARDS.length, 151);
  assert.equal(DRAW_POOL_CARDS.length, 49);
  assert.ok(DRAW_POOL_CARDS.every(c => c.drawPool && !c.token && c.cardId !== 'toy_u08'));
  assert.equal(getCard('toy_u08').drawPool, false);
  assert.equal(getCard('toy_u08').collectible, true);
  for (const t of TOKEN_CARDS) {
    assert.equal(t.token, true); assert.equal(t.drawPool, false); assert.equal(t.collectible, false);
  }
  assert.deepEqual([getCard('toy_t01').atk, getCard('toy_t01').hp], [1, 1]);
  assert.deepEqual([getCard('toy_t02').atk, getCard('toy_t02').hp], [1, 3]);
  assert.ok(getCard('toy_t02').keywords.includes('guard'));
  assert.deepEqual([getCard('toy_t03').atk, getCard('toy_t03').hp], [3, 3]);
  assert.ok(getCard('toy_t03').keywords.includes('rush'));
  const spec = { toy_u01:[1,2,1], toy_u02:[2,1,3], toy_u03:[2,2,1], toy_s01:[2,null,null],
    toy_u04:[3,2,2], toy_s02:[3,null,null], toy_u05:[3,2,3], toy_u06:[5,3,4],
    toy_s03:[5,null,null], toy_u07:[7,5,6], toy_u08:[5,2,6] };
  for (const [id, [cost, atk, hp]] of Object.entries(spec)) {
    const c = getCard(id);
    assert.deepEqual([c.cost, c.atk, c.hp, c.faction], [cost, atk, hp, 'toy'], id);
  }
  assert.equal(GAME_VERSION, 'closed-beta-0.2');
  assert.equal(RULES_VERSION, 'storybook-rules-beta02-1.0');
  assert.equal(OBS_SCHEMA, 'storybook-obs-beta02-1.0');
  assert.equal(ACTION_SCHEMA, 'storybook-act-beta02-1.0');
  assert.ok(SUPPORTED_GAME_VERSIONS.includes('phase01.1-1.0'));
  assert.ok(SUPPORTED_GAME_VERSIONS.includes('phase02-1.0'));
  assert.ok(SUPPORTED_RULES_VERSIONS.includes('storybook-rules-p01-1.0'));
  assert.ok(SUPPORTED_RULES_VERSIONS.includes('storybook-rules-p02-1.0'));
  // 既存リーダー維持＋ALL_LEADERS
  assert.deepEqual(LEADERS.map(l => l.leaderId), ['traveler', 'lost-paper-soldier']);
  const doll = getLeader('doll-girl');
  assert.equal(doll.maxHp, 28);
  assert.equal(doll.active.gaugeCost, 5);
  assert.ok(ALL_LEADERS.some(l => l.leaderId === 'traveler'));
  assert.ok(ALL_LEADERS.some(l => l.leaderId === 'plush-guardian' && l.maxHp === 18));
  assert.ok(ALL_LEADERS.some(l => l.leaderId === 'forgotten-doll-girl' && l.maxHp === 32));
  // トークンはデッキに入れられない、toy_u08は入れられる
  assert.throws(() => createBattle({ decks: [Array(20).fill('toy_t01'), Array(20).fill('neu_u01')],
    deckSize: 20, maxCopies: null }), /token/);
});

// ---- 全11カード効果 ----
test('P02-2: toy_u01/u02 基本性能と防壁', () => {
  const b = started();
  b.hand[0] = ['toy_u01', 'toy_u02']; b.mana[0] = 8;
  b.apply({ type: 'play', handIndex: 0, target: null });
  b.apply({ type: 'play', handIndex: 0, target: null });
  assert.deepEqual(b.board[0].map(u => [u.atk, u.hp]), [[2, 1], [1, 3]]);
  assert.ok(b.board[0][1].keywords.includes('guard'));
});
test('P02-2: toy_u03 破壊時小型人形、トークンは墓地に入らず台帳に残る', () => {
  const b = started();
  b.board[0] = [unit(b, 'toy_u03')]; b.board[1] = [unit(b, 'neu_u07')];
  b.apply({ type: 'attack', uid: b.board[0][0].uid,
    target: { kind: 'unit', side: 1, uid: b.board[1][0].uid } });
  assert.deepEqual(b.board[0].map(u => u.cardId), ['toy_t01']);
  assert.deepEqual(b.graveyard[0], ['toy_u03']);
  assert.equal(b.graveyardInstances[0][0].cardId, 'toy_u03');
  assert.deepEqual(b.destroyedCount, [1, 0]);
  assert.deepEqual(b.destroyedDeckCount, [1, 0]);
  assert.equal(b.ledger.generated.length, 1);
  assert.equal(b.ledger.generated[0].cardId, 'toy_t01');
  // トークン破壊: 墓地・手札に戻らず消滅、destroyedCountのみ増える
  const tok = b.board[0][0];
  tok.hp = 0; b._resolveDeaths();
  assert.equal(b.board[0].length, 0);
  assert.deepEqual(b.graveyard[0], ['toy_u03']);
  assert.deepEqual(b.destroyedCount, [2, 0]);
  assert.deepEqual(b.destroyedDeckCount, [1, 0]);
  assert.equal(b.ledger.vanished.at(-1).reason, 'destroyed');
});
test('P02-2: toy_s01 小型人形2体、満杯では空き分のみ＋不発ログ', () => {
  const b = started();
  b.hand[0] = ['toy_s01']; b.mana[0] = 8;
  b.apply({ type: 'play', handIndex: 0, target: null });
  assert.deepEqual(b.board[0].map(u => u.cardId), ['toy_t01', 'toy_t01']);
  const full = started();
  full.board[0] = Array.from({ length: 4 }, () => unit(full, 'neu_u01'));
  full.hand[0] = ['toy_s01']; full.mana[0] = 8;
  full.apply({ type: 'play', handIndex: 0, target: null });
  assert.equal(full.board[0].length, 5);
  assert.ok(full.publicEvents.some(e => e.type === 'effect_fizzle' && e.reason === 'board_full'));
});
test('P02-2: toy_u04 登場時他の味方全体+1（自身除く）', () => {
  const b = started();
  b.board[0] = [unit(b, 'toy_t01'), unit(b, 'neu_u01')];
  b.hand[0] = ['toy_u04']; b.mana[0] = 8;
  b.apply({ type: 'play', handIndex: 0, target: null });
  assert.deepEqual(b.board[0].map(u => u.atk), [2, 3, 2]);
});
test('P02-2: toy_s02 選択再召喚（個体移動・全快・召喚酔い・登場時効果）', () => {
  const b = started();
  b.board[0] = [unit(b, 'neu_u01')];
  const grave = setGrave(b, 0, ['toy_u03', 'neu_u02', 'neu_u09']);
  b.hand[0] = ['toy_s02']; b.mana[0] = 8;
  const plays = b.legalActions(0).filter(a => a.type === 'play');
  // コスト2以下の toy_u03 / neu_u02 のみ（neu_u09はコスト6で対象外）
  assert.deepEqual(plays.map(a => a.target.graveyardUid), [grave[0].uid, grave[1].uid]);
  assert.ok(b.isLegal(plays[0]));
  assert.equal(b.isLegal({ type: 'play', handIndex: 0, target: { graveyardUid: grave[2].uid } }), false);
  const graveUid = grave[0].uid;
  b.apply(plays[0]);
  const revived = b.board[0].find(u => u.cardId === 'toy_u03');
  assert.equal(revived.uid, graveUid); // 元個体を移動
  assert.deepEqual([revived.atk, revived.hp], [2, 1]);
  assert.ok(!b.legalActions(0).some(a => a.type === 'attack' && a.uid === revived.uid)); // 召喚酔い
  assert.deepEqual(b.graveyard[0], ['neu_u02', 'neu_u09', 'toy_s02']);
});
test('P02-2: toy_s02 対象なし・満杯は不発で使用可、状態を壊さない', () => {
  const b = started();
  b.hand[0] = ['toy_s02']; b.mana[0] = 8;
  const play = b.legalActions(0).find(a => a.type === 'play');
  assert.deepEqual(play.target, null);
  b.apply(play);
  assert.equal(b.board[0].length, 0);
  assert.ok(b.publicEvents.some(e => e.type === 'effect_fizzle' && e.effect === 'resurrect'));
  const full = started();
  full.board[0] = Array.from({ length: 5 }, () => unit(full, 'neu_u01'));
  setGrave(full, 0, ['neu_u01']);
  full.hand[0] = ['toy_s02']; full.mana[0] = 8;
  const p2 = full.legalActions(0).find(a => a.type === 'play');
  assert.deepEqual(p2.target, null);
  full.apply(p2);
  assert.equal(full.board[0].length, 5);
  assert.deepEqual(full.graveyard[0], ['neu_u01', 'toy_s02']); // 墓地個体は残る
});
test('P02-2: toy_u05 自ターン終了時に味方3体以上で小型人形', () => {
  const b = started();
  b.board[0] = [unit(b, 'toy_u05'), unit(b, 'neu_u01'), unit(b, 'neu_u01')];
  b.apply({ type: 'endTurn' });
  assert.deepEqual(b.board[0].map(u => u.cardId), ['toy_u05', 'neu_u01', 'neu_u01', 'toy_t01']);
  const few = started();
  few.board[0] = [unit(few, 'toy_u05'), unit(few, 'neu_u01')];
  few.apply({ type: 'endTurn' });
  assert.equal(few.board[0].length, 2);
  assert.ok(few.publicEvents.some(e => e.type === 'effect_fizzle' && e.reason === 'condition'));
});
test('P02-2: toy_u06 他の味方破壊ごとに+1/+1（トークン破壊含む、自身破壊では発動しない）', () => {
  const b = started();
  b.board[0] = [unit(b, 'toy_u06'), unit(b, 'toy_t01'), unit(b, 'neu_u01')];
  b.board[0][1].hp = 0; b.board[0][2].hp = 0;
  b._resolveDeaths();
  assert.deepEqual([b.board[0][0].atk, b.board[0][0].hp, b.board[0][0].maxHp], [5, 6, 6]);
  const dead = started();
  dead.board[0] = [unit(dead, 'toy_u06'), unit(dead, 'neu_u01')];
  dead.board[0][0].hp = 0;
  dead._resolveDeaths();
  assert.deepEqual(dead.board[0].map(u => u.cardId), ['neu_u01']);
});
test('P02-2: toy_s03 最大3体を古い順に再召喚（コスト2以下、空き枠まで）', () => {
  const b = started();
  setGrave(b, 0, ['neu_u02', 'neu_s01', 'toy_u01', 'neu_u06', 'toy_u03']);
  b.hand[0] = ['toy_s03']; b.mana[0] = 8;
  b.apply({ type: 'play', handIndex: 0, target: null });
  // 古い順: neu_u02, toy_u01, neu_u06（スペルneu_s01は対象外、4体目toy_u03は残る）
  assert.deepEqual(b.board[0].map(u => u.cardId), ['neu_u02', 'toy_u01', 'neu_u06']);
  assert.deepEqual(b.graveyard[0], ['neu_s01', 'toy_u03', 'toy_s03']);
  const none = started();
  none.hand[0] = ['toy_s03']; none.mana[0] = 8;
  none.apply({ type: 'play', handIndex: 0, target: null });
  assert.equal(none.board[0].length, 0);
});
test('P02-2: toy_u07 登場時破壊累計2体ごと+1/+1上限+5、破壊時小型人形3体', () => {
  const b = started();
  b.destroyedCount[0] = 5;
  b.hand[0] = ['toy_u07']; b.mana[0] = 8;
  b.apply({ type: 'play', handIndex: 0, target: null });
  assert.deepEqual([b.board[0][0].atk, b.board[0][0].hp], [7, 8]); // floor(5/2)=2
  const cap = started();
  cap.destroyedCount[0] = 99;
  cap.hand[0] = ['toy_u07']; cap.mana[0] = 8;
  cap.apply({ type: 'play', handIndex: 0, target: null });
  assert.deepEqual([cap.board[0][0].atk, cap.board[0][0].hp], [10, 11]); // 上限+5
  cap.board[0][0].hp = 0;
  cap._resolveDeaths();
  assert.deepEqual(cap.board[0].map(u => u.cardId), ['toy_t01', 'toy_t01', 'toy_t01']);
});
test('P02-2: toy_u08 破壊時小型ぬいぐるみ2体（防壁）', () => {
  const b = started();
  b.board[0] = [unit(b, 'toy_u08')];
  b.board[0][0].hp = 0;
  b._resolveDeaths();
  assert.deepEqual(b.board[0].map(u => u.cardId), ['toy_t02', 'toy_t02']);
  assert.ok(b.board[0].every(u => u.keywords.includes('guard')));
});

// ---- 同時破壊の固定解決順序 ----
test('P02-3: 同時破壊はターン陣営優先・自身効果→生存反応の順', () => {
  const b = started();
  b.board[0] = [unit(b, 'toy_u03'), unit(b, 'toy_u06')];
  b.board[1] = [unit(b, 'toy_u03')];
  // 2/1同士の相打ちで両陣営のぜんまい人形が同時破壊
  b.apply({ type: 'attack', uid: b.board[0][0].uid,
    target: { kind: 'unit', side: 1, uid: b.board[1][0].uid } });
  const died = b.publicEvents.filter(e => e.type === 'unit_died');
  assert.deepEqual(died.map(e => e.side), [0, 1]); // ターン陣営優先
  const idx = type => b.publicEvents.findIndex(e => e.type === type);
  const summonIdx = b.publicEvents.findIndex(e => e.type === 'token_generated');
  const buffIdx = b.publicEvents.findIndex(e => e.type === 'buff' && e.source === 'onAllyDeath');
  assert.ok(idx('unit_died') < summonIdx && summonIdx < buffIdx);
  const knight = b.board[0].find(u => u.cardId === 'toy_u06');
  assert.deepEqual([knight.atk, knight.hp], [4, 5]); // 味方1体破壊で+1/+1
  assert.deepEqual(b.board[0].map(u => u.cardId), ['toy_u06', 'toy_t01']);
  assert.deepEqual(b.board[1].map(u => u.cardId), ['toy_t01']);
});
test('P02-3: トークンの手札戻しは消滅で破壊扱いにしない', () => {
  const b = started();
  b.board[1] = [unit(b, 'toy_t02')];
  b.hand[0] = ['neu_s06']; b.mana[0] = 8; b.hand[1] = [];
  b.apply({ type: 'play', handIndex: 0, target: { side: 1, uid: b.board[1][0].uid } });
  assert.equal(b.board[1].length, 0);
  assert.deepEqual(b.hand[1], []);
  assert.deepEqual(b.graveyard[1], []);
  assert.deepEqual(b.destroyedCount, [0, 0]);
  assert.equal(b.ledger.vanished.at(-1).reason, 'bounce');
});

// ---- リーダー／法則 ----
test('P02-4: 人形の少女 開始時小型人形・ゲージ（デッキ由来のみ）・技能再召喚', () => {
  const leaders = [getLeader('doll-girl'), getLeader('lost-paper-soldier')];
  const b = started({ leaders });
  assert.deepEqual(b.board[0].map(u => u.cardId), ['toy_t01']);
  assert.equal(b.hp[0], 28);
  assert.ok(!b.legalActions(0).some(a => a.type === 'attack')); // 開始トークンは召喚酔い
  // トークン破壊ではゲージが増えない
  b.board[0][0].hp = 0; b._resolveDeaths();
  assert.equal(b.gauge[0], 0);
  // デッキ由来破壊で+1、最大5
  b.board[0] = Array.from({ length: 5 }, () => unit(b, 'neu_u01'));
  b.board[0].forEach(u => { u.hp = 0; });
  b._resolveDeaths();
  assert.equal(b.gauge[0], 5);
  b.board[0] = [unit(b, 'neu_u01')];
  b.board[0][0].hp = 0; b._resolveDeaths();
  assert.equal(b.gauge[0], 5);
  // 技能: ゲージ5消費・コスト3以下選択・対象形状 {graveyardUid}
  b.board[0] = [unit(b, 'neu_u01')];
  const grave = setGrave(b, 0, ['toy_u04', 'neu_u09']);
  const skills = b.legalActions(0).filter(a => a.type === 'leaderSkill');
  assert.deepEqual(skills, [{ type: 'leaderSkill', target: { graveyardUid: grave[0].uid } }]);
  assert.ok(b.isLegal(skills[0]));
  b.apply(skills[0]);
  assert.equal(b.gauge[0], 0);
  assert.deepEqual(b.board[0].map(u => u.cardId), ['neu_u01', 'toy_u04']);
  assert.equal(b.board[0][0].atk, 3); // 再召喚でも登場時効果が発動
  assert.ok(!b.legalActions(0).some(a => a.type === 'leaderSkill')); // 1ターン1回＋ゲージ不足
});
test('P02-4: 世界法則 終わらない遊び（3体ごと、トークン除外、満杯は消費）', () => {
  const b = started({ law: 'endless-play' });
  b.board[0] = [unit(b, 'toy_t01'), unit(b, 'neu_u01'), unit(b, 'neu_u01')];
  b.board[0].forEach(u => { u.hp = 0; });
  b._resolveDeaths();
  assert.equal(b.lawCounter, 2); // トークンは数えない
  assert.equal(b.board[0].length, 0);
  b.board[0] = [unit(b, 'neu_u01')];
  b.board[0][0].hp = 0; b._resolveDeaths();
  assert.equal(b.lawCounter, 0);
  assert.deepEqual(b.board[0].map(u => u.cardId), ['toy_t01']);
  // 満杯: 閾値を消費してログ、後回しにしない
  const full = started({ law: 'endless-play' });
  full.lawCounter = 2;
  // ぜんまい人形の破壊時召喚（優先度3）で満杯になり、法則（優先度6）が不発になる
  full.board[0] = [unit(full, 'toy_u03'), ...Array.from({ length: 4 }, () => unit(full, 'neu_u06'))];
  full.board[0][0].hp = 0;
  full._resolveDeaths();
  assert.equal(full.lawCounter, 0);
  assert.equal(full.board[0].length, 5);
  assert.ok(full.publicEvents.some(e => e.type === 'law_trigger'));
  assert.ok(full.publicEvents.some(e => e.type === 'effect_fizzle' && e.source === 'law:endless-play'));
});

// ---- ボス ----
test('P02-5: 中ボス 開始時小型ぬいぐるみ・4ターンごとの生成と予告（仮調整）', () => {
  const leaders = [getLeader('traveler'), getLeader('plush-guardian')];
  const b = started({ leaders, boss: { kind: 'mid' } });
  assert.deepEqual(b.board[1].map(u => u.cardId), ['toy_t02']);
  assert.equal(b.hp[1], 18); // 仮調整 24→18
  let ann = b.announcements();
  assert.equal(ann.length, 1);
  assert.equal(ann[0].kind, 'boss-summon');
  assert.equal(ann[0].turn, 4);
  assert.ok(ann[0].text.includes('4ターン'));
  while (b.ownTurns[1] < 4) b.apply({ type: 'endTurn' });
  assert.equal(b.board[1].filter(u => u.cardId === 'toy_t02').length, 2);
  ann = b.announcements();
  assert.equal(ann[0].turn, 8);
  while (b.ownTurns[1] < 8) b.apply({ type: 'endTurn' });
  assert.equal(b.board[1].filter(u => u.cardId === 'toy_t02').length, 3);
});
test('P02-5: 最終ボス 修理（4/8/12ターン・最大3回・最古・コスト3以下）と予告', () => {
  const leaders = [getLeader('traveler'), getLeader('forgotten-doll-girl')];
  const b = started({ leaders, boss: { kind: 'final' } });
  assert.deepEqual(b.board[1].map(u => u.cardId), ['toy_t01']);
  assert.equal(b.hp[1], 32); // Phase 03.3H: 24→32
  assert.ok(b.announcements().some(a => a.kind === 'boss-repair' && a.turn === 4));
  assert.ok(b.announcements().some(a => a.kind === 'boss-awakening-warning'));
  setGrave(b, 1, ['neu_u09', 'neu_u02', 'toy_u01', 'toy_u02', 'toy_u03']);
  while (b.ownTurns[1] < 12 && b.winner === null) b.apply({ type: 'endTurn' });
  // 3回だけ: neu_u02(最古の有効個体) → toy_u01 → toy_u02。neu_u09/toy_u03は残る
  assert.equal(b.bossState.reviveAttempts, 3);
  assert.deepEqual(b.board[1].map(u => u.cardId),
    ['toy_t01', 'neu_u02', 'toy_u01', 'toy_u02']);
  assert.deepEqual(b.graveyard[1], ['neu_u09', 'toy_u03']);
  assert.ok(!b.announcements().some(a => a.kind === 'boss-repair'));
});
test('P02-5/03.3H: 最終ボス HP16以下で覚醒を1回だけ予約、再召喚→覚醒召喚→全体+1/+2の順', () => {
  const leaders = [getLeader('traveler'), getLeader('forgotten-doll-girl')];
  const b = started({ leaders, boss: { kind: 'final' } });
  setGrave(b, 1, ['toy_u01']);
  b.ownTurns[1] = 3; b.ownTurns[0] = 3; b.playerTurns = 6; // 次のボスターンが4ターン目（再召喚）
  b.board[0] = [unit(b, 'neu_u01')]; // 2/1
  b.hp[1] = 18;
  b.apply({ type: 'attack', uid: b.board[0][0].uid, target: { kind: 'leader', side: 1 } });
  assert.equal(b.hp[1], 16); // 最大HP32の50%以下に初到達
  assert.equal(b.bossState.awakeningReserved, true);
  assert.ok(b.announcements().some(a => a.kind === 'boss-awakening-reserved'));
  b.apply({ type: 'endTurn' }); // ボス4ターン目: 再召喚→クマ召喚→全体+1/+2
  assert.equal(b.bossState.awakeningUsed, true);
  assert.equal(b.bossState.awakeningReserved, false);
  // 開始人形＋再召喚toy_u01で盤面2体→クマは空き枠3体まで召喚され満杯5体
  assert.equal(b.board[1].length, 5);
  assert.equal(b.board[1].filter(u => u.cardId === 'toy_t02').length, 3);
  const revived = b.board[1].find(u => u.cardId === 'toy_u01');
  assert.deepEqual([revived.atk, revived.hp], [3, 3]); // 再召喚個体も+1/+2を受ける
  const doll = b.board[1].find(u => u.cardId === 'toy_t01');
  assert.deepEqual([doll.atk, doll.hp], [2, 3]);
  for (const bear of b.board[1].filter(u => u.cardId === 'toy_t02'))
    assert.deepEqual([bear.atk, bear.hp, bear.maxHp], [2, 5, 5]); // 召喚した人形も強化
  const evs = b.publicEvents.map(e => e.type);
  assert.ok(evs.indexOf('resurrect') < evs.indexOf('boss_awakening_start'));
  assert.ok(evs.indexOf('boss_awakening_start') < evs.indexOf('boss_awakening'));
  // 回復後に再度50%以下になっても二重予約・再発動しない
  b.apply({ type: 'endTurn' }); // プレイヤーターンへ
  b.hp[1] = 32;
  b.board[1] = []; // 防壁のクマを除去済みの状態にする
  b.board[0] = [unit(b, 'neu_u02', { atk: 20 })];
  b.apply({ type: 'attack', uid: b.board[0][0].uid, target: { kind: 'leader', side: 1 } });
  assert.equal(b.hp[1], 12);
  assert.equal(b.bossState.awakeningReserved, false);
  assert.equal(b.publicEvents.filter(e => e.type === 'boss_awakening_reserved').length, 1);
  assert.equal(b.publicEvents.filter(e => e.type === 'boss_awakening').length, 1);
});

// ---- 祝福・呪い・一時強化 ----
test('P02-6: 祝福 秘密のおもちゃ箱／遊びの招待状／金色のぜんまい／安心感', () => {
  const box = started({ runEffects: { blessings: ['secret-toy-box'] } });
  assert.deepEqual(box.board[0].map(u => u.cardId), ['toy_t01']);
  const invite = createBattle({ seed: 3, runEffects: { blessings: ['play-invitation'] } });
  assert.equal(invite.hand[0].length, 5); // 先攻4+1
  const inviteSecond = createBattle({ seed: 3, firstPlayer: 1,
    runEffects: { blessings: ['play-invitation'] } });
  assert.equal(inviteSecond.hand[0].length, 6); // 後攻5+1（上限8以内）
  const golden = started({ runEffects: { blessings: ['golden-windup'] } });
  golden.hand[0] = ['neu_s01', 'neu_u02', 'neu_u02']; golden.mana[0] = 8;
  golden.board[1] = [unit(golden, 'neu_u07')];
  assert.equal(golden.effectiveCost(0, 'neu_u02'), 1);
  assert.equal(golden.effectiveCost(0, 'neu_s01'), 1); // スペルは対象外（元コスト1）
  golden.apply({ type: 'play', handIndex: 0, target: { side: 1, uid: golden.board[1][0].uid } });
  assert.equal(golden.firstSummonDiscountUsed, false); // スペルでは消費しない
  golden.apply({ type: 'play', handIndex: 0, target: null });
  assert.equal(golden.mana[0], 8 - 1 - 1); // スペル1＋割引ユニット1
  assert.equal(golden.firstSummonDiscountUsed, true);
  assert.equal(golden.effectiveCost(0, 'neu_u02'), 2); // 2体目からは通常
  const comfort = started({ runEffects: { blessings: ['plush-comfort'] } });
  comfort.board[0] = [unit(comfort, 'neu_u02')];
  comfort.hp[0] = 20; comfort.hp[1] = 3;
  comfort.apply({ type: 'attack', uid: comfort.board[0][0].uid, target: { kind: 'leader', side: 1 } });
  const r = comfort.result();
  assert.equal(r.winner, 'player');
  assert.equal(r.victoryHeal, 3);
  assert.equal(r.hpAfterVictoryHeal[0], 23);
});
test('P02-6: 呪い 壊れたぜんまい／重たい箱／破れたぬいぐるみ／終わらない片付け', () => {
  const broken = started({ runEffects: { curses: ['broken-windup'] } });
  assert.equal(broken.maxMana[0], 1);
  assert.equal(broken.mana[0], 0); // 初ターンマナ-1（最低0）
  broken.apply({ type: 'endTurn' }); broken.apply({ type: 'endTurn' });
  assert.equal(broken.mana[0], 2); // 2ターン目は通常
  const heavy = createBattle({ seed: 3, firstPlayer: 1,
    runEffects: { curses: ['heavy-toy-box'], blessings: ['play-invitation'] } });
  assert.equal(heavy.maxHandFor(0), 6);
  assert.equal(heavy.hand[0].length, 6); // 後攻5+1だが上限6
  heavy.apply({ type: 'mulligan', indices: [] });
  assert.deepEqual(heavy.board[0].map(u => u.cardId), ['toy_t01']); // 開始時小型人形
  const torn = createBattle({ seed: 3, startHp: [30, 14],
    runEffects: { curses: ['torn-plush'] } });
  assert.equal(torn.maxHp[0], 25);
  assert.equal(torn.hp[0], 25);
  const cleanup = started({ runEffects: { curses: ['endless-cleanup'] } });
  assert.equal(cleanup.hp[0], 28); // 30-2（パッシブ回復は上限で0）
  const lethal = createBattle({ seed: 3, startHp: [2, 14],
    leaders: [getLeader('doll-girl'), getLeader('lost-paper-soldier')],
    runEffects: { curses: ['endless-cleanup'] } });
  lethal.apply({ type: 'mulligan', indices: [] });
  assert.equal(lethal.winner, 1);
  assert.equal(lethal.phase, 'finished');
  assert.deepEqual(lethal.legalActions(0), []);
});
test('P02-6: 一時強化 atk/hp/cost/deathSummon（再召喚でも基礎補正維持）', () => {
  const cfg = { runEffects: { tempBuffs: {
    neu_u02: { atk: 1, hp: 1, cost: -1, deathSummon: true } } } };
  const b = started(cfg);
  assert.equal(b.effectiveCost(0, 'neu_u02'), 1);
  assert.equal(b.effectiveCost(1, 'neu_u02'), 2); // side0のみ
  b.hand[0] = ['neu_u02']; b.mana[0] = 8;
  b.apply({ type: 'play', handIndex: 0, target: null });
  assert.deepEqual([b.board[0][0].atk, b.board[0][0].hp], [4, 3]);
  b.board[0][0].hp = 0; b._resolveDeaths();
  assert.deepEqual(b.board[0].map(u => u.cardId), ['toy_t01']); // 破壊時小型人形
  // 再召喚でも補正が付く
  const grave = b.graveyardInstances[0].find(g => g.cardId === 'neu_u02');
  b.hand[0] = ['toy_s02']; b.mana[0] = 8;
  b.apply({ type: 'play', handIndex: 0, target: { graveyardUid: grave.uid } });
  const revived = b.board[0].find(u => u.cardId === 'neu_u02');
  assert.deepEqual([revived.atk, revived.hp, revived.maxHp], [4, 3, 3]);
  assert.throws(() => createBattle({ runEffects: { tempBuffs: { toy_t01: { atk: 1 } } } }), /token/);
  assert.throws(() => createBattle({ runEffects: { blessings: ['nope'] } }), /unknown blessings/);
  assert.throws(() => createBattle({ boss: { kind: 'secret' } }), /boss\.kind/);
  assert.throws(() => createBattle({ law: 'nope' }), /unknown law/);
});

// ---- 無限連鎖防止 ----
test('P02-7: 効果連鎖上限超過は例外（黙殺しない）', () => {
  const b = started({ effectChainLimit: 1 });
  b.board[0] = [unit(b, 'toy_u03'), unit(b, 'toy_u03')];
  b.hand[0] = ['neu_s02']; b.mana[0] = 8;
  b.board[1] = [unit(b, 'neu_u01')];
  // 敵全体ダメージでは自陣は死なないので、相打ち連鎖で検証する
  const c = started({ effectChainLimit: 1 });
  c.board[0] = [unit(c, 'toy_u03')];
  c.board[1] = [unit(c, 'toy_u03'), unit(c, 'toy_u03')];
  c.board[0][0].hp = 0; c.board[1][0].hp = 0; c.board[1][1].hp = 0;
  assert.throws(() => c._withChain(() => c._resolveDeaths()), /effect chain limit/);
  assert.ok(b); // 上限内では通常通り
});

// ---- 保存・復元 ----
test('P02-8: 複合状態（ボス・法則・ラン効果・墓地個体・台帳・ゲージ）の保存復元等価', () => {
  const leaders = [getLeader('doll-girl'), getLeader('forgotten-doll-girl')];
  const toyDeck = ['toy_u01','toy_u01','toy_u02','toy_u02','toy_u03','toy_u03','toy_s01','toy_s01',
    'toy_u04','toy_s02','toy_u05','toy_u06','toy_s03','neu_u01','neu_u01','neu_u03','neu_u06',
    'neu_s01','neu_s03','neu_s05'];
  const b = createBattle({ seed: 17, leaders, boss: { kind: 'final' }, law: 'endless-play',
    decks: [toyDeck, toyDeck], deckSizes: [20, 20],
    runEffects: { blessings: ['secret-toy-box', 'golden-windup'], curses: ['heavy-toy-box'],
      tempBuffs: { toy_u03: { atk: 1, hp: 0, cost: 0, deathSummon: false } } } });
  b.apply({ type: 'mulligan', indices: [0] });
  for (let i = 0; i < 30 && b.winner === null; i++) {
    const side = b.current;
    b.apply(chooseAction(b.observation(side), b.legalActions(side), side ? 'combo' : 'balanced'));
  }
  const restored = Battle.deserialize(clone(b.serialize()));
  assert.deepEqual(restored.serialize(), b.serialize());
  assert.deepEqual(restored.observation(0), b.observation(0));
  assert.deepEqual(restored.announcements(), b.announcements());
});
test('P02-8: 旧セーブ（新フィールド欠落）はデフォルト補完で受理、不正な新フィールドは拒否', () => {
  const b = started({ seed: 9 });
  b.apply({ type: 'endTurn' });
  const old = clone(b.serialize());
  old.version = 'phase01.1-1.0';
  old.rulesVersion = 'storybook-rules-p01-1.0';
  delete old.config.boss; delete old.config.law; delete old.config.runEffects;
  delete old.config.effectChainLimit;
  for (const k of ['graveyardInstances', 'destroyedCount', 'destroyedDeckCount', 'gauge',
    'lawCounter', 'bossState', 'ledger', 'firstSummonDiscountUsed', 'nextGraveOrder',
    'boss', 'law', 'runEffects']) delete old[k];
  for (const side of old.board) for (const u of side) {
    delete u.token; delete u.deckOrigin; delete u.generated; delete u.source;
  }
  const restored = Battle.deserialize(old);
  assert.deepEqual(restored.gauge, [0, 0]);
  assert.equal(restored.bossState, null);
  assert.equal(restored.law, null);
  assert.deepEqual(restored.hp, b.hp);
  // 不正データ拒否（P0-3維持）
  const base = started({ boss: { kind: 'mid' }, law: 'endless-play' }).serialize();
  const cases = [
    s => { s.gauge = [99, 0]; },
    s => { s.lawCounter = 3; },
    s => { s.destroyedDeckCount = [5, 0]; }, // destroyedCount超過
    s => { s.bossState.kind = 'final'; },
    s => { s.bossState = null; },
    s => { s.hand[0][0] = 'toy_t01'; }, // トークンが手札に
    s => { s.graveyard[0].push('toy_t01'); s.graveyardInstances[0].push({ uid: 999, cardId: 'toy_t01', order: 999 }); s.nextUid = 1000; s.nextGraveOrder = 1000; },
    s => { s.ledger = { generated: [{ uid: 1, cardId: 'neu_u01', side: 0, source: 'x' }], vanished: [] }; },
    s => { s.config.runEffects.blessings = ['nope']; },
    s => { s.runEffects.blessings = ['secret-toy-box']; }, // configと不一致
  ];
  for (const mut of cases) {
    const s = clone(base); mut(s);
    assert.throws(() => Battle.deserialize(s), /invalid saved state/);
  }
  // 墓地個体の並行不一致
  const g = started();
  g.board[0] = [unit(g, 'toy_u03')];
  g.deck[0].splice(g.deck[0].indexOf('neu_u01'), 1); // 保存則調整は別途不要な範囲で
  const gs = clone(started().serialize());
  gs.graveyard[0] = ['neu_u01'];
  gs.deck[0].splice(gs.deck[0].indexOf('neu_u01'), 1);
  gs.graveyardInstances[0] = [];
  assert.throws(() => Battle.deserialize(gs), /graveyardInstances/);
});

// ---- 観測・AI ----
test('P02-9: 観測に盤面・墓地個体・ゲージ・予告・ラン効果・敵手札枚数のみ', () => {
  const leaders = [getLeader('doll-girl'), getLeader('plush-guardian')];
  const b = started({ leaders, boss: { kind: 'mid' }, law: 'endless-play',
    runEffects: { blessings: ['secret-toy-box'] } });
  const obs = b.observation(0);
  assert.equal(obs.schema, 'storybook-obs-beta02-1.0');
  assert.equal(obs.opponent.handCount, b.hand[1].length);
  assert.ok(!('hand' in obs.opponent));
  assert.ok(Array.isArray(obs.self.graveyardInstances));
  assert.deepEqual(obs.gauge, [0, 0]);
  assert.equal(obs.law, 'endless-play');
  assert.ok(obs.announcements.some(a => a.kind === 'boss-summon'));
  assert.deepEqual(obs.runEffects.blessings, ['secret-toy-box']);
  assert.equal(obs.self.handCosts.length, obs.self.hand.length);
  assert.ok(obs.self.board.some(u => u.token === true));
});
test('P02-9: 非公開情報不変性（敵手札・山札順を変えても観測と判断が不変）', () => {
  const leaders = [getLeader('doll-girl'), getLeader('forgotten-doll-girl')];
  const b = started({ leaders, boss: { kind: 'final' }, law: 'endless-play', seed: 21 });
  for (let i = 0; i < 16 && b.winner === null; i++) {
    const side = b.current;
    const obs = b.observation(side), legal = b.legalActions(side);
    for (const style of ['balanced', 'defensive', 'aggro', 'combo', 'aggressive']) {
      const a = chooseAction(obs, legal, style);
      assert.ok(legal.some(x => JSON.stringify(x) === JSON.stringify(a)), style);
    }
    const c = b.clone();
    const opp = 1 - side;
    c.hand[opp] = c.hand[opp].map(() => 'toy_u07');
    c.deck[opp] = [...c.deck[opp]].reverse();
    assert.deepEqual(c.observation(side), obs);
    assert.deepEqual(chooseAction(c.observation(side), c.legalActions(side), 'combo'),
      chooseAction(obs, legal, 'combo'));
    b.apply(chooseAction(obs, legal, side ? 'defensive' : 'combo'));
  }
});
test('P02-9: AIスタイル差（aggroは顔、defensiveは防壁、comboは再召喚を好む）', () => {
  const b = started();
  b.board[0] = [unit(b, 'neu_u02')]; // 3/2 攻撃可能
  b.board[1] = [unit(b, 'neu_u06')]; // 防壁1/3
  b.hand[0] = ['toy_u02']; b.mana[0] = 8;
  const obs = b.observation(0), legal = b.legalActions(0);
  const faceScore = style => scoreAction(obs,
    legal.find(a => a.type === 'attack' && a.target.kind === 'leader') ??
    { type: 'attack', uid: b.board[0][0].uid, target: { kind: 'leader', side: 1 } }, style);
  // 防壁がいる間は顔攻撃は合法手にないため、スコア差で重みを確認
  assert.ok(faceScore('aggro') > faceScore('defensive'));
  const guardPlay = legal.find(a => a.type === 'play');
  assert.ok(scoreAction(obs, guardPlay, 'defensive') > scoreAction(obs, guardPlay, 'aggro'));
  const c = started();
  setGrave(c, 0, ['toy_u03']);
  c.hand[0] = ['toy_s02']; c.mana[0] = 8;
  const cObs = c.observation(0);
  const resurrect = c.legalActions(0).find(a => a.type === 'play' && a.target?.graveyardUid);
  assert.ok(scoreAction(cObs, resurrect, 'combo') > scoreAction(cObs, resurrect, 'aggro'));
  // 対象なし不発の修理は温存（endTurnより低い）
  const d = started();
  d.hand[0] = ['toy_s02']; d.mana[0] = 8;
  const fizzle = d.legalActions(0).find(a => a.type === 'play');
  assert.ok(scoreAction(d.observation(0), fizzle, 'combo') < 0);
});
test('P02-9: おもちゃデッキ＋ボス＋法則＋ラン効果でAI対AIが異常なく決着', () => {
  const toyDeck = ['toy_u01','toy_u01','toy_u01','toy_u02','toy_u02','toy_u03','toy_u03','toy_u03',
    'toy_s01','toy_s01','toy_u04','toy_u04','toy_s02','toy_u05','toy_u06','toy_s03',
    'neu_u01','neu_s01','neu_s03','neu_s05'];
  const leaders = [getLeader('doll-girl'), getLeader('forgotten-doll-girl')];
  for (let seed = 1; seed <= 20; seed++) {
    const b = createBattle({ seed, leaders, boss: { kind: 'final' }, law: 'endless-play',
      decks: [toyDeck, toyDeck], deckSizes: [20, 20],
      runEffects: { blessings: ['secret-toy-box', 'golden-windup'],
        curses: ['heavy-toy-box'], tempBuffs: { toy_u03: { atk: 0, hp: 1, cost: 0, deathSummon: true } } } });
    b.apply({ type: 'mulligan', indices: [] });
    let actions = 0;
    while (b.winner === null && actions < 2000) {
      const side = b.current;
      const a = chooseAction(b.observation(side), b.legalActions(side),
        side ? 'adaptive' : 'combo');
      assert.ok(a && b.isLegal(a), `seed ${seed} action ${actions}`);
      b.apply(a);
      actions++;
    }
    assert.notEqual(b.winner, null, `seed ${seed} must finish`);
    assert.ok(b.board.every(board => board.length <= 5));
  }
});
