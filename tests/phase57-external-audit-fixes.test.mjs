// Phase 57 外部検証P0/P1修正の回帰テスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Battle } from '../src/engine/engine.js';
import { createProfile } from '../src/run/run.js';
import { buildCustomBattleState } from '../src/dev/dev-core.js';
import { buildSimState, simLegalActions, simApply, chooseAction }
  from '../src/ai/rule-agent.js';

const root = new URL('..', import.meta.url).pathname;
const app = readFileSync(root + 'src/ui/app.js', 'utf8');
const engine = readFileSync(root + 'src/engine/engine.js', 'utf8');
const ai = readFileSync(root + 'src/ai/rule-agent.js', 'utf8');
const DECK = Array(25).fill('moon_n01');

function battle({ hand = [], board = [], enemyBoard = [], moon = {},
  graveyard = [] } = {}) {
  const profile = createProfile();
  if (!profile.unlockedLeaders.includes('roselia'))
    profile.unlockedLeaders.push('roselia');
  const state = buildCustomBattleState(profile, 'roselia-final-boss', {
    leaderId: 'roselia', leaderLevel: 1,
    player: { hand, deck: DECK.slice(0, 20), board, graveyard,
      destroyed: 0 },
    enemy: { hand: [], deck: DECK.slice(0, 20), board: enemyBoard,
      graveyard: [], destroyed: 0 },
    moon, seed: 7,
  });
  const b = Battle.deserialize(state);
  b.current = 0; b.mana = [8, 8]; b.maxMana = [8, 8];
  b.ownTurns = [8, 8]; b.playerTurns = 16;
  b.skillUsed = [false, false];
  b.turnStats = [{ summons: 0, spells: 0 }, { summons: 0, spells: 0 }];
  return b;
}
const playFirst = (b, cardId) => {
  const handIndex = b.hand[0].indexOf(cardId);
  assert.notEqual(handIndex, -1, `${cardId} in hand`);
  const acts = b.legalActions(0)
    .filter(a => a.type === 'play' && a.handIndex === handIndex);
  assert.ok(acts.length, `${cardId} playable`);
  b.apply(acts[0]);
};
const simPlay = (b, cardId) => {
  const st = buildSimState(b.observation(0));
  const handIndex = st.hand.findIndex(e => e.cardId === cardId);
  assert.notEqual(handIndex, -1);
  const act = simLegalActions(st)
    .find(a => a.type === 'play' && a.handIndex === handIndex);
  assert.ok(act, `${cardId} sim playable`);
  return simApply(st, act);
};

test('phase57①: ヴェルリア昼・防壁持ち味方への付与重複なし・保存往復', () => {
  const b = battle({ hand: ['moon_gsr03'], board: ['moon_r02'],
    moon: { phase: 'day', bloodCrystal: [1, 1] } });
  playFirst(b, 'moon_gsr03');
  const knight = b.board[0].find(u => u.cardId === 'moon_r02');
  assert.deepEqual(knight.grantedKeywords, []);
  assert.ok(b.effectiveKeywords(0, knight).includes('guard'));
  const restored = Battle.deserialize(b.serialize());
  assert.deepEqual(restored.board[0]
    .find(u => u.cardId === 'moon_r02').grantedKeywords, []);
});

test('phase57①: 守護姫・吸血の烙印でも基礎キーワードと重複しない', () => {
  const g = battle({ hand: ['moon_gur01'], graveyard: ['moon_r02'],
    moon: { phase: 'day', bloodCrystal: [1, 1] } });
  playFirst(g, 'moon_gur01');
  for (const u of g.board[0].filter(x => x.cardId === 'moon_r02'))
    assert.deepEqual(u.grantedKeywords, []);
  Battle.deserialize(g.serialize());

  // 吸血を基礎で持つ夜形態の使用人へ烙印
  const s = battle({ hand: ['moon_r08'], board: ['moon_n05'],
    moon: { phase: 'night', bloodCrystal: [1, 1] } });
  const target = s.board[0][0];
  const handIndex = s.hand[0].indexOf('moon_r08');
  const act = s.legalActions(0).find(a => a.type === 'play' &&
    a.handIndex === handIndex && a.target?.uid === target.uid);
  s.apply(act);
  // 夜形態の吸血は基礎キーワードではないため永続付与として1つだけ登録
  assert.deepEqual(target.grantedKeywords, ['lifesteal']);
  Battle.deserialize(s.serialize());
  // 付与は共通処理のみ（_grantKeyword内のpushだけ）
  assert.equal((engine.match(/grantedKeywords\.push/g) || []).length, 1);
  assert.equal((ai.match(/grantedKeywords\.push/g) || []).length, 1);
});

test('phase57①: 重複した旧セーブは修復して復元できる', () => {
  const b = battle({ board: ['moon_r02'],
    moon: { phase: 'day', bloodCrystal: [1, 1] } });
  const data = b.serialize();
  data.board[0][0].grantedKeywords = ['guard', 'guard', 'rush', 'rush'];
  const restored = Battle.deserialize(data);
  assert.deepEqual(restored.board[0][0].grantedKeywords, ['rush']);
});

test('phase57②: 保存失敗時に進行しない箇所が共通基盤へ接続される', () => {
  // 敵行動・戦闘開始・出発は戻り値確認＋進行停止
  assert.match(app, /if \(!saveCheckpoint\('敵行動'\)\)/);
  assert.match(app, /if \(!saveCheckpoint\('戦闘開始'\)\)/);
  assert.match(app, /if \(!saveCheckpoint\('出発'\)\)/);
  assert.match(app, /if \(!saveCheckpoint\('オート開始'\)\)/);
  assert.match(app, /if \(!saveCheckpoint\('オート再開'\)\)/);
  // 収集報酬・CGは変更復元型commitSave、成功通知は保存後
  assert.match(app, /commitSave\('収集報酬受領'/);
  assert.match(app, /commitSave\('イベントCG解放'/);
  assert.doesNotMatch(app, /saveCheckpoint\('収集報酬受領'\)/);
  assert.doesNotMatch(app, /saveCheckpoint\('イベントCG解放'\)/);
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
});

test('phase57③: AI探索が対象カードで例外なく正しい参照を使う', () => {
  const cases = [
    // 夜の訪れ: 昼→夜＋ドロー
    [{ hand: ['moon_n09'], moon: { phase: 'day', bloodCrystal: [1, 1] } },
      'moon_n09', st => assert.equal(st.dayNight.phase, 'night')],
    // 朝焼けの祈りも同じ参照（全カード洗い出し）
    [{ hand: ['moon_n10'], moon: { phase: 'night', bloodCrystal: [1, 1] } },
      'moon_n10', st => assert.equal(st.dayNight.phase, 'day')],
    // 白銀騎士団の総進撃: 白銀騎士で盤面を埋める
    [{ hand: ['moon_gsr02'], board: ['moon_n02'],
       moon: { phase: 'day', bloodCrystal: [1, 1] } },
      'moon_gsr02', st => {
        assert.equal(st.board[0].length, 5);
        assert.equal(st.board[0].filter(u => u.cardId === 'moon_t01').length, 4);
      }],
    // 永遠の紅月: 夜化
    [{ hand: ['moon_ur04'], board: ['moon_n02'],
       enemyBoard: ['moon_n06'], moon: { phase: 'day', bloodCrystal: [1, 1] } },
      'moon_ur04', st => assert.equal(st.dayNight.phase, 'night')],
    // 白銀の聖女: 昼化
    [{ hand: ['moon_ur02'], enemyBoard: ['moon_n06'],
       moon: { phase: 'night', bloodCrystal: [1, 1] } },
      'moon_ur02', st => assert.equal(st.dayNight.phase, 'day')],
  ];
  for (const [opts, cardId, check] of cases) check(simPlay(battle(opts), cardId));

  // 仮面舞踏会の女主人: ターン終了時に昼は使用人・夜はコウモリ2体
  for (const [phase, summoned, count] of
       [['day', 'moon_n05', 1], ['night', 'moon_n03', 2]]) {
    const b = battle({ board: ['moon_sr01'],
      moon: { phase, bloodCrystal: [1, 1] } });
    const st = buildSimState(b.observation(0));
    simApply(st, { type: 'endTurn' });
    assert.equal(st.board[0].filter(u => u.cardId === summoned).length, count,
      phase);
  }
  // 探索AI本体も例外なく合法手を返す
  const b = battle({ hand: ['moon_n09', 'moon_gsr02'],
    moon: { phase: 'day', bloodCrystal: [1, 1] } });
  const chosen = chooseAction(b.observation(0), b.legalActions(0), 'balanced');
  assert.ok(chosen);
});

test('phase57④: 白銀の制裁はAIでも昼3・夜2', () => {
  for (const [phase, hp] of [['day', 2], ['night', 3]]) {
    const b = battle({ hand: ['moon_r10'], enemyBoard: ['moon_r02'],
      moon: { phase, bloodCrystal: [1, 1] } });
    const st = simPlay(b, 'moon_r10');
    assert.equal(st.board[1][0].hp, hp, phase);
  }
});

test('phase57⑤: 吸血攻撃で血晶獲得・1ターン上限3をAIが計算する', () => {
  const b = battle({ board: ['moon_n05'], enemyBoard: ['moon_n06'],
    moon: { phase: 'night', bloodCrystal: [1, 1],
      bloodCrystalGained: [0, 0] } });
  const st = buildSimState(b.observation(0));
  const atk = st.board[0][0];
  simApply(st, { type: 'attack', uid: atk.uid,
    target: { kind: 'unit', side: 1, uid: st.board[1][0].uid } });
  assert.equal(st.dayNight.bloodCrystal[0], 2);

  // 獲得済み3なら吸血・自傷でも増えない
  const capped = battle({ board: ['moon_n05'], enemyBoard: ['moon_n06'],
    moon: { phase: 'night', bloodCrystal: [1, 1],
      bloodCrystalGained: [3, 0] } });
  const st2 = buildSimState(capped.observation(0));
  simApply(st2, { type: 'attack', uid: st2.board[0][0].uid,
    target: { kind: 'unit', side: 1, uid: st2.board[1][0].uid } });
  assert.equal(st2.dayNight.bloodCrystal[0], 1);
});

test('phase57⑤: 昼夜切替ドロー・自傷の血の契約・夜累計をAIが計算する', () => {
  // 魔女在場で夜の訪れ→切替ドローで手札が増える（使用-1+効果1+反応1）
  const b = battle({ hand: ['moon_n09'], board: ['moon_sr03'],
    moon: { phase: 'day', bloodCrystal: [1, 1] } });
  const before = buildSimState(b.observation(0)).hand.length;
  const st = simPlay(b, 'moon_n09');
  assert.equal(st.hand.length, before + 1);
  assert.equal(st.dayNight.nightTurns[0], 1);
  // 同ターンに昼へ戻して再び夜にしても夜累計は増えない
  const st2 = simPlay(battle({ hand: ['moon_n10'],
    moon: { phase: 'night', bloodCrystal: [1, 1], nightTurns: [1, 0] } }),
    'moon_n10');
  assert.equal(st2.dayNight.nightTurns[0], 1);

  // 原初の血契約: 自傷で敵リーダー1ダメージ
  const c = battle({ hand: ['moon_r07'],
    moon: { phase: 'day', bloodCrystal: [1, 1] } });
  c.leaderAuras[0].push({ id: 'primal-blood-contract',
    kind: 'primalBloodContract', sourceCardId: 'moon_ur05',
    generateCardId: null, value: 2, condition: null, threshold: null,
    lastTriggeredTurn: null, seq: 999 });
  const enemyHp = c.hp[1];
  const st3 = simPlay(c, 'moon_r07');
  assert.equal(st3.hp[1], enemyHp - 1);
});

test('phase57⑤: 擬態の昼夜切替で攻撃可否が実効キーワードに従う', () => {
  // 夜に召喚した使用人（吸血）は昼に戻ると召喚ターン攻撃できない
  const b = battle({ hand: ['moon_n05', 'moon_n10'],
    enemyBoard: ['moon_n06'],
    moon: { phase: 'night', bloodCrystal: [1, 1] } });
  let st = buildSimState(b.observation(0));
  const playAct = id => simLegalActions(st).find(a => a.type === 'play' &&
    st.hand[a.handIndex]?.cardId === id);
  simApply(st, playAct('moon_n05'));
  const servant = st.board[0].find(u => u.cardId === 'moon_n05');
  assert.ok(simLegalActions(st).some(a => a.type === 'attack' &&
    a.uid === servant.uid && a.target.kind === 'unit'));
  assert.ok(!simLegalActions(st).some(a => a.type === 'attack' &&
    a.uid === servant.uid && a.target.kind === 'leader'));
  simApply(st, playAct('moon_n10')); // 昼へ
  assert.ok(!simLegalActions(st).some(a => a.type === 'attack' &&
    a.uid === servant.uid));
});
