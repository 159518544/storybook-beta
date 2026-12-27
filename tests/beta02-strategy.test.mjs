// Closed Beta 0.2 戦略性拡張: 新規24種・共通効果・移行・AI・GA4
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CARDS, COLLECTIBLE_CARDS, DRAW_POOL_CARDS, CARD_MAP, getCard,
  PLAYER_DECK, ENEMY_DECK, DECK_SIZE_CONFIG, TAG_LABELS,
} from '../src/data/cards.js';
import { CARD_POOL, COLLECTIBLE_CARD_IDS, INITIAL_DECK, INITIAL_UNLOCKED_CARDS } from '../src/data/run-masters.js';
import { resolveCard } from '../src/data/growth.js';
import { Battle, createBattle } from '../src/engine/engine.js';
import { chooseAction, chooseActionLegacy } from '../src/ai/rule-agent.js';
import {
  createProfile, serializeProfile, deserializeProfile, BETA01_PROFILE_VERSION,
  GAME_VERSION_LABEL, CHECKPOINT_KEY, SAVE_SCHEMA_VERSION,
} from '../src/run/run.js';
import { ANALYTICS_CONFIG, ANALYTICS_EVENTS, createAnalytics } from '../src/session/analytics.js';
import { planAnimationSteps } from '../src/ui/animation-manager.js';

function battle(mut = () => {}, cfg = {}) {
  const b = createBattle({ seed: 202, shuffle: false, ...cfg });
  b.apply({ type: 'mulligan', indices: [] });
  b.mana[0] = 8; b.maxMana[0] = 8;
  mut(b);
  return b;
}
function unit(b, cardId, over = {}) {
  const c = getCard(cardId);
  return { uid: b.nextUid++, cardId, level: 1, atk: c.atk, hp: c.hp,
    maxHp: c.hp, keywords: [...c.keywords], attacked: false,
    summonedTurn: 0, token: !!c.token, deckOrigin: !c.token,
    generated: !!c.token, source: null, ...over };
}
function setHand(b, side, ids, generated = null) {
  b.hand[side] = [...ids];
  b.handCardLevels[side] = ids.map(() => 1);
  b.handGenerated[side] = generated ? [...generated] : ids.map(() => false);
}
function setGrave(b, side, entries) {
  b.graveyard[side] = entries.map(e => e.cardId);
  b.graveyardInstances[side] = entries.map(e => ({
    uid: e.uid ?? b.nextUid++, cardId: e.cardId, order: b.nextGraveOrder++,
    level: e.level ?? 1, generated: !!e.generated }));
  return b.graveyardInstances[side];
}
const play = (b, handIndex = 0, target = null) =>
  b.apply({ type: 'play', handIndex, target });

test('Beta0.2 マスター: 収集107（無36/玩具33/魔法38、Phase10限定7＋Phase12限定12＋Phase17魔法38含む）・抽選49・トークン9・デッキ25/20設定値', () => {
  assert.equal(COLLECTIBLE_CARDS.length, 151); // Phase17で魔法の国38種追加
  assert.equal(COLLECTIBLE_CARDS.filter(c => c.faction === 'neutral').length, 36);
  assert.equal(COLLECTIBLE_CARDS.filter(c => c.faction === 'toy').length, 33);
  assert.equal(COLLECTIBLE_CARDS.filter(c => c.faction === 'magic').length, 46);
  assert.equal(DRAW_POOL_CARDS.length, 49); // 魔法カードは通常抽選プール外
  assert.equal(CARDS.filter(c => c.token).length, 12); // Phase48 白銀騎士 // おもちゃ4＋魔法生成6（Phase24含む）
  assert.deepEqual(DECK_SIZE_CONFIG, { player: 25, enemy: 20, futurePlayerMax: 30 });
  assert.equal(PLAYER_DECK.length, 25); assert.equal(ENEMY_DECK.length, 20);
  assert.equal(INITIAL_DECK.length, 25); assert.equal(INITIAL_UNLOCKED_CARDS.length, 16);
  assert.equal(CARD_POOL.length, 49); assert.equal(COLLECTIBLE_CARD_IDS.length, 151);
  assert.ok(!CARD_POOL.some(c => c.cardId === 'toy_u08')); // 中ボス報酬は抽選外維持
  const fresh = COLLECTIBLE_CARDS.filter(c => c.provisionalArt);
  assert.equal(fresh.length, 125); // Phase48 月影36（仮素材） // Beta0.2新規24＋Phase10限定7＋Phase12限定12＋Phase17魔法38（仮素材）
  for (const c of CARDS) assert.equal(c.assetId, `card.${c.cardId}`);
  for (const id of ['toy_u09','toy_u13','toy_t01','toy_t04'])
    assert.ok(CARD_MAP[id].tags.includes('doll'), id);
  assert.deepEqual(Object.keys(TAG_LABELS).sort(),
    ['doll','machine','mage','soldier','toy','traveler']);
});

test('Beta0.2 既存26種の性能維持と新規24種の指示値', () => {
  const expect = {
    neu_u01:[1,2,1], neu_u09:[6,5,6], neu_s06:[3,null,null],
    toy_u07:[7,5,6], toy_u08:[5,2,6], toy_s03:[5,null,null],
    neu_u10:[1,1,1], neu_u11:[2,1,2], neu_u12:[4,2,4], neu_u13:[4,3,3],
    toy_u09:[1,1,1], toy_u10:[1,1,2], toy_u11:[2,1,2], toy_u12:[2,1,2],
    toy_u13:[2,1,3], toy_u14:[3,2,3], toy_u15:[4,2,4], toy_u16:[5,2,4],
    toy_u17:[5,3,4], toy_t04:[0,3,3],
  };
  for (const [id, [cost, atk, hp]] of Object.entries(expect)) {
    const c = CARD_MAP[id];
    assert.deepEqual([c.cost, c.atk, c.hp], [cost, atk, hp], id);
  }
  assert.ok(CARD_MAP.toy_t04.keywords.includes('guard'));
  assert.equal(CARD_MAP.toy_t04.collectible, false);
});

test('変身: 強い敵を所有陣営・uid・攻撃済み維持で3/3防壁化、破壊扱いなし', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_u17']);
    x.board[1] = [unit(x, 'toy_u07', { atk: 9, hp: 9, maxHp: 9, attacked: true })];
  });
  const target = b.board[1][0];
  play(b, 0, { side: 1, uid: target.uid });
  assert.equal(b.board[1].length, 1);
  assert.equal(b.board[1][0].uid, target.uid);
  assert.equal(b.board[1][0].cardId, 'toy_t04');
  assert.deepEqual([b.board[1][0].atk, b.board[1][0].hp], [3, 3]);
  assert.ok(b.board[1][0].keywords.includes('guard'));
  assert.equal(b.board[1][0].attacked, true);
  assert.deepEqual(b.destroyedCount, [0, 0]);
  assert.deepEqual(b.graveyard, [[], []]);
  assert.equal(b.publicEvents.filter(e => e.type === 'unit_died').length, 0);
  assert.equal(b.ledger.vanished.at(-1).reason, 'transform');
});

test('変身: 弱い味方の強化にも使え、自身は対象にできない', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_u17']);
    x.board[0] = [unit(x, 'toy_t01')];
  });
  const weak = b.board[0][0];
  const legal = b.legalActions(0).filter(a => a.type === 'play');
  assert.ok(legal.some(a => a.target?.uid === weak.uid));
  play(b, 0, { side: 0, uid: weak.uid });
  assert.equal(b.board[0].find(u => u.uid === weak.uid).cardId, 'toy_t04');
  assert.deepEqual(b.destroyedCount, [0, 0]);
});

test('確定破壊: 高HP防壁でも破壊し、破壊時効果と累計は通常処理', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_s06']);
    x.board[1] = [unit(x, 'toy_u09', { hp: 99, maxHp: 99, keywords: ['guard'] })];
  });
  const hp0 = b.hp[0];
  play(b, 0, { side: 1, uid: b.board[1][0].uid });
  assert.equal(b.board[1].length, 0);
  assert.equal(b.destroyedCount[1], 1);
  assert.equal(b.hp[0], hp0 - 1); // いたずら人形の破壊時
  assert.deepEqual(b.graveyard[1], ['toy_u09']);
});

test('犠牲: 味方破壊→破壊時効果→2枚ドロー、累計加算', () => {
  const b = battle(x => {
    setHand(x, 0, ['neu_s09']);
    x.board[0] = [unit(x, 'toy_u09')];
    x.deck[0] = ['neu_u01', 'neu_u02', 'neu_u03'];
    x.deckCardLevels[0] = [1, 1, 1];
  });
  const enemyHp = b.hp[1];
  play(b, 0, { side: 0, uid: b.board[0][0].uid });
  assert.equal(b.board[0].length, 0);
  assert.equal(b.destroyedCount[0], 1);
  assert.equal(b.hp[1], enemyHp - 1);
  assert.equal(b.hand[0].length, 2);
  const types = b.publicEvents.map(e => e.type);
  assert.ok(types.indexOf('sacrifice') < types.indexOf('unit_died'));
});

test('身代わり: 同時破壊後に破壊時効果を決定的順序で解決', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_s05']);
    x.board[0] = [unit(x, 'toy_u03')]; // 破壊時小型人形召喚
    x.board[1] = [unit(x, 'toy_u09')]; // 破壊時プレイヤー1ダメージ
  });
  const [a, e] = [b.board[0][0], b.board[1][0]];
  const hp0 = b.hp[0];
  play(b, 0, { targets: [{ side: 0, uid: a.uid }, { side: 1, uid: e.uid }] });
  assert.deepEqual(b.destroyedCount, [1, 1]);
  assert.equal(b.hp[0], hp0 - 1);
  assert.equal(b.board[0].filter(u => u.cardId === 'toy_t01').length, 1);
  const types = b.publicEvents.map(x => x.type);
  const destroyIdx = types.map((t, i) => t === 'destroy_unit' ? i : -1).filter(i => i >= 0);
  assert.equal(destroyIdx.length, 2);
  assert.ok(Math.max(...destroyIdx) < types.indexOf('unit_died'));
});

test('複数対象: 片方だけの確定は合法手でなく、失敗しても状態不変（キャンセル相当）', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_s05', 'toy_s07']);
    x.board[0] = [unit(x, 'toy_t01'), unit(x, 'toy_t01')];
    x.board[1] = [unit(x, 'toy_u01')];
  });
  const before = JSON.stringify(b.serialize());
  assert.throws(() => play(b, 0, { side: 0, uid: b.board[0][0].uid }), /illegal/);
  assert.throws(() => play(b, 0, { targets: [{ side: 0, uid: b.board[0][0].uid }] }), /illegal/);
  assert.equal(JSON.stringify(b.serialize()), before);
});

test('人形合成カード版: 小型人形2体→3/3疾走、破壊数・破壊時・墓地なし、敵専用と区別', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_s07']);
    x.board[0] = [unit(x, 'toy_t01'), unit(x, 'toy_t01')];
    x.board[1] = [unit(x, 'toy_u01')];
  });
  const dolls = b.board[0].map(u => ({ side: 0, uid: u.uid }));
  play(b, 0, { targets: dolls });
  assert.equal(b.board[0].length, 1);
  const fused = b.board[0][0];
  assert.equal(fused.cardId, 'toy_t03');
  assert.deepEqual([fused.atk, fused.hp], [3, 3]);
  assert.ok(fused.keywords.includes('rush'));
  assert.deepEqual(b.destroyedCount, [0, 0]);
  assert.deepEqual(b.graveyard[0], ['toy_s07']); // スペル自身のみ
  assert.equal(b.publicEvents.filter(e => e.type === 'fuse_dolls').length, 1);
  assert.equal(b.publicEvents.filter(e => e.type === 'doll_fusion').length, 0);
  assert.ok(b.legalActions(0).some(a => a.type === 'attack' && a.uid === fused.uid));
});

test('累計破壊境界4/5/6: 壊れた人形の行進は2/2/3体', () => {
  for (const [destroyed, expected] of [[4, 2], [5, 2], [6, 3]]) {
    const b = battle(x => {
      setHand(x, 0, ['toy_s08']);
      x.destroyedCount[0] = destroyed;
    });
    play(b);
    assert.equal(b.board[0].filter(u => u.cardId === 'toy_t01').length, expected,
      `destroyed=${destroyed}`);
  }
});

test('累計破壊5境界: 演出家は登場時付与（Phase 08）、支配者は全体+1/+1（4では不発）', () => {
  // Phase 08: 演出家は登場時点で5体以上の場合のみ永続付与し、
  // 自分のターン終了時に小型人形カードを生成する。支配者は従来どおり。
  const b = battle(x => {
    setHand(x, 0, ['toy_u15']);
    x.board[0] = [unit(x, 'toy_u16'), unit(x, 'toy_t01')];
    x.destroyedCount[0] = 5;
  });
  play(b, 0);
  assert.equal(b.leaderAuras[0].length, 1);
  const atkBefore = b.board[0].map(u => u.atk);
  b.apply({ type: 'endTurn' });
  assert.deepEqual(b.hand[0], ['toy_t01']);
  assert.deepEqual(b.handGenerated[0], [true]);
  assert.deepEqual(b.board[0].map(u => u.atk), atkBefore.map(v => v + 1));
  // 4体では支配者不発。演出家も付与されず、その後5体になっても発動しない
  const d = battle(x => {
    setHand(x, 0, ['toy_u15']);
    x.board[0] = [unit(x, 'toy_u16'), unit(x, 'toy_t01')];
    x.destroyedCount[0] = 4;
  });
  play(d, 0);
  assert.equal(d.leaderAuras[0].length, 0);
  const atkD = d.board[0].map(u => u.atk);
  d.destroyedCount[0] = 5;
  d.hand[0] = []; d.handCardLevels[0] = []; d.handGenerated[0] = [];
  d.apply({ type: 'endTurn' });
  // 支配者は5体で発動するが、演出家の生成は起きない
  assert.deepEqual(d.hand[0], []);
  assert.deepEqual(d.board[0].map(u => u.atk), atkD.map(v => v + 1));
});

test('生成: 手札上限8を超えず、生成カードは恒久所持へ加算されない', () => {
  const p = createProfile();
  const ownedBefore = JSON.stringify(p.ownedCardCounts);
  const b = battle(x => setHand(x, 0,
    ['toy_s09', ...Array(7).fill('neu_u01')]));
  play(b); // 8→7、2枚生成のうち1枚のみ入る
  assert.equal(b.hand[0].length, 8);
  assert.equal(b.handGenerated[0].filter(Boolean).length, 1);
  assert.equal(JSON.stringify(p.ownedCardCounts), ownedBefore);
  const gen = b.hand[0][b.handGenerated[0].findIndex(Boolean)];
  assert.equal(getCard(gen).faction, 'toy');
  assert.ok(getCard(gen).cost <= 2);
});

test('生成小型人形カード: 手札トークンとしてコスト1で召喚でき恒久所持対象外', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_u11']);
  });
  play(b);
  assert.deepEqual(b.hand[0], ['toy_t01']);
  assert.deepEqual(b.handGenerated[0], [true]);
  assert.equal(b.effectiveCost(0, 'toy_t01'), 1); // 既存最低コスト1ルール
  const mana = b.mana[0];
  play(b);
  assert.equal(b.mana[0], mana - 1);
  assert.equal(b.board[0].filter(u => u.cardId === 'toy_t01').length, 1);
  assert.equal(b.board[0].find(u => u.cardId === 'toy_t01').deckOrigin, false);
});

test('最大盤面: 生成召喚は5体を超えず不発で状態を壊さない', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_s08']);
    x.board[0] = Array.from({ length: 5 }, () => unit(x, 'toy_t01'));
    x.destroyedCount[0] = 6;
  });
  play(b);
  assert.equal(b.board[0].length, 5);
  assert.ok(b.publicEvents.some(e => e.type === 'effect_fizzle' && e.reason === 'board_full'));
});

test('墓地→手札: 移動のみで複製なし、コスト上限と生成スペル除外', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_u14']);
    setGrave(x, 0, [{ cardId: 'neu_u02' }, { cardId: 'neu_u09' },
                    { cardId: 'toy_s09', generated: true }]);
  });
  const eligible = b.graveyardInstances[0][0];
  const legal = b.legalActions(0).filter(a => a.type === 'play');
  assert.deepEqual(legal.map(a => a.target?.graveyardUid), [eligible.uid]);
  play(b, 0, { graveyardUid: eligible.uid });
  assert.ok(b.hand[0].includes('neu_u02'));
  assert.ok(!b.graveyard[0].includes('neu_u02'));
  assert.equal(b.graveyard[0].length, 2);
});

test('墓地→山札: 選択1枚を移動し、解決中スペル自身は戻らない', () => {
  const b = battle(x => {
    setHand(x, 0, ['neu_s08']);
    setGrave(x, 0, [{ cardId: 'neu_u02' }, { cardId: 'neu_s07' }]);
    x.deck[0] = ['neu_u01']; x.deckCardLevels[0] = [1];
  });
  const target = b.graveyardInstances[0][0];
  play(b, 0, { graveyardUid: target.uid });
  assert.deepEqual([...b.deck[0]].sort(), ['neu_u01', 'neu_u02']);
  assert.deepEqual([...b.graveyard[0]].sort(), ['neu_s07', 'neu_s08']);
});

test('墓地枯渇・山札枯渇: 対象なしスペルは使用不可、ドローは疲労で有限終了', () => {
  const b = battle(x => {
    setHand(x, 0, ['neu_s08', 'neu_s07']);
    x.graveyard[0] = []; x.graveyardInstances[0] = [];
    x.deck[0] = []; x.deckCardLevels[0] = [];
  });
  const legal = b.legalActions(0).filter(a => a.type === 'play').map(a => a.handIndex);
  assert.deepEqual(legal, [1]); // neu_s08は対象なしで不可、neu_s07は疲労ドロー
  const hp = b.hp[0];
  play(b, 1);
  assert.equal(b.hp[0], hp - 1);
  assert.equal(b.fatigue[0], 1);
});

test('無限循環防止: 生成スペルは墓地再利用対象外、自己回収不可', () => {
  const b = battle(x => {
    setHand(x, 0, ['neu_s10'], [true]); // 生成された再編を想定
    setGrave(x, 0, [{ cardId: 'neu_u01' }, { cardId: 'neu_u02' }]);
    x.deck[0] = []; x.deckCardLevels[0] = [];
  });
  play(b);
  assert.ok(b.graveyard[0].includes('neu_s10'));
  assert.equal(b.graveyardInstances[0].find(g => g.cardId === 'neu_s10').generated, true);
  assert.deepEqual([...b.deck[0]].sort(), ['neu_u01', 'neu_u02']);
  // 生成スペルだけが墓地にある場合、選択回収の対象にならない
  const b2 = battle(x => {
    setHand(x, 0, ['neu_s08']);
    setGrave(x, 0, [{ cardId: 'neu_s10', generated: true }]);
  });
  assert.equal(b2.legalActions(0).filter(a => a.type === 'play').length, 0);
});

test('スペル連携と回数制限: インクの精霊ターン1回、星詠みの魔女ターン2回', () => {
  const b = battle(x => {
    setHand(x, 0, ['neu_s07', 'neu_s07', 'neu_s07']);
    x.board[0] = [unit(x, 'neu_u10'), unit(x, 'neu_u13')];
    x.deck[0] = Array(6).fill('neu_u01'); x.deckCardLevels[0] = Array(6).fill(1);
  });
  const enemyHp = b.hp[1];
  play(b, 0); play(b, 0); play(b, 0);
  assert.equal(b.board[0][0].atk, 2); // +1のみ
  assert.equal(b.hp[1], enemyHp - 2); // 2回まで
  assert.equal(b.turnStats[0].spells, 3);
});

test('同一ターン召喚数・手札/盤面条件: 行進隊長・記憶の収集者・人形たちの行進', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_t01', 'toy_t01', 'toy_s04'], [true, true, false]);
    x.board[0] = [unit(x, 'toy_u13'), unit(x, 'neu_u12')];
    x.deck[0] = Array(5).fill('neu_u01'); x.deckCardLevels[0] = Array(5).fill(1);
  });
  play(b, 0); play(b, 0); // 召喚2回、盤面4体
  assert.equal(b.turnStats[0].summons, 2);
  const handBefore = b.hand[0].length;
  play(b, 0); // 味方3体以上で2枚ドロー
  assert.equal(b.hand[0].length, handBefore + 1); // -1+2
  // 手札を2枚以下にしてターン終了
  setHand(b, 0, ['neu_u01']);
  const captain = b.board[0].find(u => u.cardId === 'toy_u13');
  const [atk, hp] = [captain.atk, captain.hp];
  b.apply({ type: 'endTurn' });
  assert.deepEqual([captain.atk, captain.hp], [atk + 1, hp + 1]);
  assert.equal(b.hand[0].length, 2); // 収集者ドロー
});

test('破壊時ドロー・人形破壊時ドロー（ターン1回）・修理回復', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_u10']);
    x.board[0] = [unit(x, 'neu_u11', { hp: 1 }), unit(x, 'toy_u12'),
                  unit(x, 'toy_t01'), unit(x, 'toy_t01')];
    x.deck[0] = Array(5).fill('neu_u02'); x.deckCardLevels[0] = Array(5).fill(1);
  });
  const hurt = b.board[0][0];
  play(b, 0, { side: 0, uid: hurt.uid }); // 修理見習い登場時1回復
  assert.equal(hurt.hp, 2);
  // 小型人形2体を犠牲相当に直接破壊処理へ（効果経路は身代わりで検証済み）
  for (const doll of b.board[0].filter(u => u.cardId === 'toy_t01')) doll.hp = 0;
  b._resolveDeaths();
  assert.equal(b.hand[0].length, 1); // 糸操りはターン1回のみ
  hurt.hp = 0; b._resolveDeaths();
  assert.equal(b.hand[0].length, 2); // 配達人の破壊時ドロー
});

test('成長Lv10: 回復追加・コスト-1・戻す枚数+1、ドロー/生成個数は増えない', () => {
  assert.equal(resolveCard('neu_s07', 10).effects[1].value, 1);
  assert.equal(resolveCard('neu_s09', 10).effects[1].value, 1);
  assert.equal(resolveCard('toy_s04', 10).cost, 1);
  assert.equal(resolveCard('toy_s05', 10).cost, 1);
  assert.equal(resolveCard('toy_s06', 10).cost, 4);
  assert.equal(resolveCard('toy_s07', 10).cost, 1);
  assert.equal(resolveCard('toy_s09', 10).cost, 2);
  assert.equal(resolveCard('neu_s08', 10).effects[0].value, 2);
  assert.equal(resolveCard('neu_s10', 10).effects[0].value, 4);
  assert.equal(resolveCard('neu_s11', 10).effects[0].value, 6);
  assert.equal(resolveCard('neu_s11', 10).effects[1].value, 2);
  assert.equal(resolveCard('toy_s08', 10).effects[0].value2, 4);
  assert.equal(resolveCard('toy_u10', 10).effects[0].value, 2);
  assert.equal(resolveCard('toy_u14', 10).effects[0].maxCost, 3);
  for (const id of ['neu_s07','neu_u11','toy_u11','toy_s09'])
    assert.equal(resolveCard(id, 10).effects[0].value,
      resolveCard(id, 1).effects[0].value, id);
});

test('セーブ往復: 生成手札・累計・ターン統計・回数制限を保持し改変を拒否', () => {
  const deck = [...PLAYER_DECK.slice(0, 21), 'neu_u01', 'neu_u02', 'neu_u03', 'toy_u11'];
  const b = battle(() => {}, { decks: [deck, ENEMY_DECK] });
  play(b, b.hand[0].indexOf('toy_u11')); // 生成小型人形が手札へ
  b.ownTurns[0] = 8; b.playerTurns = 8; // マナ8局面と整合させる
  const data = b.serialize();
  const restored = Battle.deserialize(structuredClone(data));
  assert.deepEqual(restored.hand[0], b.hand[0]);
  assert.deepEqual(restored.handGenerated[0], b.handGenerated[0]);
  assert.deepEqual(restored.destroyedCount, b.destroyedCount);
  assert.deepEqual(restored.turnStats, b.turnStats);
  const tampered = structuredClone(data);
  tampered.hand[0].push('neu_u09');
  tampered.handCardLevels[0].push(1);
  tampered.handGenerated[0].push(false);
  assert.throws(() => Battle.deserialize(tampered));
});

test('旧20枚戦闘セーブ: deckSize20は両陣営20として旧ルール継続', () => {
  const deck20 = PLAYER_DECK.slice(0, 20);
  const b = createBattle({ seed: 9, shuffle: false, deckSize: 20,
    decks: [deck20, ENEMY_DECK] });
  b.apply({ type: 'mulligan', indices: [] });
  assert.deepEqual(b.config.deckSizes, [20, 20]);
  const restored = Battle.deserialize(b.serialize());
  assert.deepEqual(restored.config.deckSizes, [20, 20]);
});

test('Beta0.1プロフィール移行: 20→25枚・不足補完・二重取得なし・素材不変', () => {
  const p = createProfile();
  const old = JSON.parse(serializeProfile(p));
  old.version = BETA01_PROFILE_VERSION;
  delete old.beta02DeckMigration;
  // Beta0.1相当へ戻す: 新規5枚分を外し20枚デッキにする
  old.deck = old.deck.slice(0, 20);
  for (const id of ['neu_u10','neu_u11','neu_s07','neu_s08']) {
    old.ownedCardCounts[id] = 0;
    old.unlockedCards = old.unlockedCards.filter(x => x !== id);
  }
  if (old.deckRoom?.decks?.[0]) {
    old.deckRoom.decks[0].cards = {};
    for (const id of old.deck)
      old.deckRoom.decks[0].cards[id] = (old.deckRoom.decks[0].cards[id] || 0) + 1;
  }
  const materials = old.materials;
  const migrated = deserializeProfile(JSON.stringify(old));
  assert.equal(migrated.deck.length, 25);
  assert.deepEqual(migrated.deck.slice(0, 20), old.deck);
  assert.equal(migrated.ownedCardCounts.neu_s07, 2);
  assert.equal(migrated.beta02DeckMigration, true);
  assert.equal(migrated.materials, materials);
  const again = deserializeProfile(serializeProfile(migrated));
  assert.equal(again.deck.length, 25);
  assert.equal(again.ownedCardCounts.neu_s07, 2);
  assert.equal(again.materials, materials);
});

test('新規プロフィール: 25枚・初期16種・二重付与なし、版表示と保存キー維持', () => {
  const p = createProfile();
  assert.equal(p.deck.length, 25);
  assert.equal(p.beta02DeckMigration, true);
  assert.equal(GAME_VERSION_LABEL, 'Closed Beta 0.2');
  assert.equal(CHECKPOINT_KEY, 'storybook-phase03-checkpoint');
  assert.equal(SAVE_SCHEMA_VERSION, 2);
});

test('敵AI: 新規カード局面でも合法手のみ返し、非公開手札を参照しない', () => {
  const b = battle(x => {
    x.current = 1; x.mana[1] = 8; x.maxMana[1] = 8;
    setHand(x, 1, ['toy_s05', 'toy_s06', 'toy_u17', 'neu_s09']);
    x.board[0] = [unit(x, 'toy_u07', { atk: 5, hp: 6 })];
    x.board[1] = [unit(x, 'toy_t01'), unit(x, 'toy_t01')];
    setHand(x, 0, ['neu_u09', 'toy_u07']); // 非公開
  });
  const obs = b.observation(1);
  assert.equal(obs.opponent.hand, undefined);
  assert.equal(obs.opponent.handCount, 2);
  const legal = b.legalActions(1);
  for (const choose of [chooseAction, chooseActionLegacy]) {
    const a = choose(structuredClone(obs), legal, 'balanced', { search: true });
    assert.ok(legal.some(x => JSON.stringify(x) === JSON.stringify(a)),
      JSON.stringify(a));
  }
  // 相手手札を入れ替えても観測（枚数以外）は同一
  setHand(b, 0, ['neu_s01', 'neu_s02']);
  const obs2 = b.observation(1);
  assert.equal(obs2.opponent.handCount, obs.opponent.handCount);
  assert.deepEqual(obs2.opponent.board, obs.opponent.board);
});

test('GA4: game_version更新・31イベント・同意キー維持・重複送信防止', () => {
  assert.equal(ANALYTICS_CONFIG.gameVersion, 'closed-beta-0.2-analytics.1');
  assert.equal(ANALYTICS_CONFIG.consentKey, 'storybook-beta-analytics-consent-v2');
  assert.equal(Object.keys(ANALYTICS_EVENTS).length, 31);
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  const sent = [];
  const a = createAnalytics({ storage, environmentAllowed: true,
    loadTag: () => {}, send: (name, params) => sent.push([name, params]) });
  assert.equal(a.track('card_play', { card_id: 'toy_u17' }, 'battle1:1'), false); // 未同意
  a.setConsent(true);
  assert.equal(a.track('card_play', { card_id: 'toy_u17', rarity: 'SR', cost: 5 }, 'battle1:1'), true);
  assert.equal(a.track('card_play', { card_id: 'toy_u17', rarity: 'SR', cost: 5 }, 'battle1:1'), false);
  assert.equal(sent.length, 1);
  assert.equal(sent[0][1].game_version, 'closed-beta-0.2-analytics.1');
  assert.equal(sent[0][1].card_id, 'toy_u17');
});

test('演出計画: 新規イベントがステップ化され、省略時は空', () => {
  const events = [
    { type: 'transform', side: 1, uid: 5, fromCardId: 'toy_u07', toCardId: 'toy_t04' },
    { type: 'destroy_unit', side: 1, uid: 6, cardId: 'toy_u01' },
    { type: 'sacrifice', side: 0, uid: 7, cardId: 'toy_t01' },
    { type: 'generate_card', side: 0, cardId: 'toy_t01' },
    { type: 'return_to_deck', side: 0, count: 2 },
    { type: 'fuse_dolls', side: 0, uid: 9, materialUids: [3, 4] },
  ];
  const steps = planAnimationSteps(events, { mode: 'normal', cardInfo: id => CARD_MAP[id] });
  assert.ok(steps.length >= 5, JSON.stringify(steps.map(s => s.kind)));
  assert.deepEqual(planAnimationSteps(events, { mode: 'skip' }), []);
});

test('UI静的確認: 25枚・図鑑50・累計表示・2段階選択の実装痕跡', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.match(app, /battle-condition-status/);
  assert.match(app, /partialTargets/);
  assert.match(app, /PLAYER_DECK_SIZE/);
  assert.doesNotMatch(app, /20枚/);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /Closed Beta 0\.2/);
});
