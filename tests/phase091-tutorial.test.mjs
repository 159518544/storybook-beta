// Phase 09.1 基本チュートリアル: 状態遷移・固定報酬・固定戦闘・保存失敗・旧セーブ互換
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from '../src/engine/engine.js';
import { createProfile, serializeProfile, deserializeProfile,
  ensureProfileFields } from '../src/run/run.js';
import {
  TUTORIAL_MODES, TUTORIAL_REWARD, TUTORIAL_STEPS,
  ensureTutorial, emptyTutorial, isProgressedProfile,
  grantTutorialReward, validateTutorialDeck,
  buildTutorialBattleConfig, nextTutorialEnemyAction,
  applyTutorialGuardAdjustment,
} from '../src/run/tutorial.js';
import { commitTransaction, retrySave, clearPendingSave }
  from '../src/session/commit.js';
import { INITIAL_DECK } from '../src/data/run-masters.js';
import { CARD_MAP } from '../src/data/cards.js';

test('新規プロフィールは案内未選択、3モード定義がある', () => {
  const p = createProfile();
  assert.equal(p.tutorial.status, 'undecided');
  assert.equal(p.tutorial.stage, 'mode-select');
  assert.deepEqual([...TUTORIAL_MODES], ['basic', 'features', 'skip']);
  // 候補「小さな配達人」は初期所持のため報酬は未所持カード
  assert.ok(p.ownedCardCounts.neu_u11 >= 1);
  assert.equal(p.ownedCardCounts[TUTORIAL_REWARD.cardId], undefined);
  assert.equal(CARD_MAP[TUTORIAL_REWARD.cardId].name, '積み木の兵士');
});

test('既存進行済みセーブは強制開始しない（legacy）', () => {
  const p = createProfile();
  delete p.tutorial;
  p.materials = 50;
  assert.equal(isProgressedProfile(p), true);
  ensureProfileFields(p);
  assert.equal(p.tutorial.status, 'legacy');
  assert.equal(p.tutorial.mode, 'skip');
  // Phase 09.2: tutorial項目のない旧セーブは未進行でもlegacy
  // （真の新規のみ案内選択を表示する）
  const q = createProfile();
  delete q.tutorial;
  ensureProfileFields(q);
  assert.equal(q.tutorial.status, 'legacy');
});

test('セーブ往復でチュートリアル状態が保持される', () => {
  const p = createProfile();
  p.tutorial.mode = 'basic'; p.tutorial.status = 'active';
  p.tutorial.stage = 'map'; p.tutorial.attempts = 2;
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(restored.tutorial.mode, 'basic');
  assert.equal(restored.tutorial.stage, 'map');
  assert.equal(restored.tutorial.attempts, 2);
  // 旧形式（tutorialなし）も読める
  const old = JSON.parse(serializeProfile(createProfile()));
  delete old.tutorial; old.materials = 10;
  assert.equal(deserializeProfile(JSON.stringify(old)).tutorial.status,
    'legacy');
});

test('固定報酬は一度だけ付与される（金貨10・欠片5・カード1枚）', () => {
  const p = createProfile();
  const coins = p.coins, mats = p.materials;
  const first = grantTutorialReward(p, 'tutorial');
  assert.equal(first.granted, true);
  assert.equal(p.coins, coins + 10);
  assert.equal(p.materials, mats + 5);
  assert.equal(p.ownedCardCounts[TUTORIAL_REWARD.cardId], 1);
  assert.ok(p.unlockedCards.includes(TUTORIAL_REWARD.cardId));
  const second = grantTutorialReward(p, 'skip-support');
  assert.equal(second.duplicate, true);
  assert.equal(p.coins, coins + 10);
  assert.equal(p.ownedCardCounts[TUTORIAL_REWARD.cardId], 1);
  // 通常クリア回数・実績・解放へ加算しない
  assert.equal(p.countryProgress.toy.normal.clears, 0);
  assert.equal(p.countryProgress.toy.normal.battlesWon, 0);
  assert.deepEqual(p.unlockedLeaders, ['traveler']);
  assert.deepEqual(p.unlockedLaws, []);
});

test('デッキ入れ替え検証（25枚・所持・同一上限）', () => {
  const p = createProfile();
  grantTutorialReward(p);
  const deck = [...INITIAL_DECK];
  deck.splice(deck.indexOf('neu_s02'), 1);
  assert.equal(deck.length, 24);
  assert.equal(validateTutorialDeck(p, deck).ok, false);
  deck.push(TUTORIAL_REWARD.cardId);
  assert.equal(validateTutorialDeck(p, deck).ok, true);
  const over = [...deck, TUTORIAL_REWARD.cardId];
  assert.equal(validateTutorialDeck(p, over).ok, false);
  const unowned = [...deck];
  unowned[0] = 'toy_u07';
  assert.equal(validateTutorialDeck(p, unowned).ok, false);
});

function playTutorialBattle() {
  const b = new Battle(buildTutorialBattleConfig());
  assert.deepEqual(b.hand[0], ['neu_u05', 'neu_u01', 'neu_s01', 'neu_u02']);
  assert.equal(b.hp[1], 6);
  b.apply({ type: 'mulligan', indices: [0] });
  assert.deepEqual(b.hand[0], ['neu_u01', 'neu_s01', 'neu_u02', 'neu_u06']);
  const play = id => {
    const i = b.hand[0].indexOf(id);
    assert.ok(i >= 0, `${id} in hand`);
    b.apply(b.legalActions(0).find(a => a.type === 'play' && a.handIndex === i));
  };
  const enemyTurn = () => {
    for (let guard = 0; guard < 10 && b.current === 1 &&
        b.phase === 'battle'; guard++) {
      const a = nextTutorialEnemyAction(b);
      assert.ok(a, 'enemy action exists');
      delete a.tutorialGuard;
      b.apply(a);
      applyTutorialGuardAdjustment(b);
    }
  };
  // 1T: 紙片の兵士召喚（召喚酔いで攻撃不可）
  assert.equal(b.mana[0], 1);
  play('neu_u01');
  assert.equal(b.legalActions(0).some(a => a.type === 'attack'), false);
  b.apply({ type: 'endTurn' });
  enemyTurn();
  // 敵は防壁を召喚（練習調整でHP2）
  assert.equal(b.board[1][0].cardId, 'neu_u06');
  assert.equal(b.board[1][0].hp, 2);
  // 2T: マナ2、インクの一閃で防壁突破→リーダー攻撃→追加召喚
  assert.equal(b.ownTurns[0], 2);
  assert.equal(b.mana[0], 2);
  assert.ok(b.hand[0].includes('neu_u01'));
  play('neu_s01');
  assert.equal(b.board[1].length, 0);
  const ally = b.board[0][0];
  b.apply(b.legalActions(0).find(a => a.type === 'attack' && a.uid === ally.uid));
  assert.equal(b.hp[1], 4);
  play('neu_u01');
  b.apply({ type: 'endTurn' });
  enemyTurn();
  // 3T: リーダースキル（2マナ1ドロー）→自由操作で撃破
  assert.equal(b.ownTurns[0], 3);
  assert.equal(b.mana[0], 3);
  const handBefore = b.hand[0].length;
  const skill = b.legalActions(0).find(a => a.type === 'leaderSkill');
  assert.ok(skill);
  b.apply(skill);
  assert.equal(b.mana[0], 1);
  assert.equal(b.hand[0].length, handBefore + 1);
  for (const u of [...b.board[0]]) {
    const atk = b.legalActions(0).find(a => a.type === 'attack' &&
      a.uid === u.uid && a.target?.kind === 'leader');
    if (atk) b.apply(atk);
  }
  assert.equal(b.winner, 0);
  assert.equal(b.hp[1], 0);
  return b;
}

test('練習戦闘は固定手札・固定敵行動で3ターン撃破が成立する', () => {
  playTutorialBattle();
  // 再現性: 同じ手順で同じ結果
  const b2 = playTutorialBattle();
  assert.equal(b2.winner, 0);
});

test('戦闘途中状態を serialize/deserialize で復元できる', () => {
  const b = new Battle(buildTutorialBattleConfig());
  b.apply({ type: 'mulligan', indices: [0] });
  const i = b.hand[0].indexOf('neu_u01');
  b.apply(b.legalActions(0).find(a => a.type === 'play' && a.handIndex === i));
  const restored = Battle.deserialize(
    JSON.parse(JSON.stringify(b.serialize())));
  assert.deepEqual(restored.hand[0], b.hand[0]);
  assert.equal(restored.board[0][0].cardId, 'neu_u01');
  assert.equal(restored.config.mulliganShuffle, false);
});

test('保存失敗: 結果保持型は同一候補で再試行し二重付与しない', () => {
  const p = createProfile();
  let failSave = true;
  let applied = 0;
  const key = 'test:tutorial-reward';
  const res = commitTransaction(key, {
    kind: 'hold', processId: 'test-tutorial-reward-1',
    apply: () => { applied++; return grantTutorialReward(p, 'tutorial'); },
    save: () => !failSave,
  });
  assert.equal(res.ok, false);
  assert.equal(applied, 1);
  failSave = false;
  const retried = retrySave(key);
  assert.equal(retried.ok, true);
  assert.equal(applied, 1); // apply再実行なし
  assert.equal(p.coins, 30);
  // 同一processIdの再実行は冪等
  const dup = commitTransaction(key, {
    kind: 'hold', processId: 'test-tutorial-reward-1',
    apply: () => { applied++; }, save: () => true,
  });
  assert.equal(dup.duplicate, true);
  assert.equal(applied, 1);
  clearPendingSave(key);
});

test('保存失敗: 変更復元型はモード選択を巻き戻す', () => {
  const p = createProfile();
  const before = structuredClone(p.tutorial);
  const res = commitTransaction('test:tutorial-mode', {
    kind: 'restore',
    snapshot: () => structuredClone(p.tutorial),
    apply: () => { p.tutorial.mode = 'basic'; p.tutorial.status = 'active'; },
    save: () => false,
    restore: snap => { p.tutorial = snap; },
  });
  assert.equal(res.ok, false);
  assert.deepEqual(p.tutorial, before);
});

test('ステップ定義はデータ駆動で対象セレクタを持つ（固定座標なし）', () => {
  assert.ok(TUTORIAL_STEPS.length >= 20);
  for (const step of TUTORIAL_STEPS) {
    assert.ok(step.id && step.text && step.target, step.id);
    assert.ok(step.target.includes('data-testid'), step.id);
    assert.ok(!/\d+px/.test(step.target), step.id);
  }
  const texts = TUTORIAL_STEPS.map(s => s.text).join('\n');
  for (const phrase of ['まずは境界列車に乗ってみましょう',
    'この島で冒険の基本を学びましょう',
    '金色に光っているマスが、次に進める場所です',
    '最初の手札は一度だけ交換できます',
    'カードを使うにはマナが必要です',
    '防壁を持つ敵がいる間は攻撃先が制限されます',
    'リーダーには固有の能力があります',
    '基本の操作はこれで完了です',
    '冒険の準備ができました'])
    assert.ok(texts.includes(phrase), phrase);
});

test('ensureTutorial は欠けた項目を補完する', () => {
  const p = createProfile();
  p.tutorial = { version: 1, mode: 'basic', status: 'active', stage: 'map' };
  const t = ensureTutorial(p);
  assert.deepEqual(t.ackSteps, []);
  assert.equal(t.rewardGranted, false);
  assert.equal(emptyTutorial('legacy').stage, 'done');
});
