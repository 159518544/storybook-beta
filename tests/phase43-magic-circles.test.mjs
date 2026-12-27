// Phase 43 魔法陣2つ展開・Lv3・Lv+1読み替え・アルカナ/禁書を統べる少女上方修正
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAGIC_SYSTEM, MAGIC_CIRCLES, CARD_MAP } from '../src/data/cards.js';
import { resolveLeader } from '../src/data/growth.js';
import { Battle, createBattle } from '../src/engine/engine.js';

function battle(cfg = {}) {
  const b = createBattle({ seed: 43, shuffle: false,
    decks: [Array(25).fill('neu_u01'), Array(20).fill('neu_u02')],
    leaders: [resolveLeader('magic-girl', 30),
      { leaderId: 'lost-paper-soldier', name: '迷子の紙兵', maxHp: 30,
        passive: null, active: null }],
    deckSizes: [25, 20], maxCopies: null, fusionSide: null, ...cfg });
  b.mulligan([]);
  b.mana[0] = 8; b.maxMana[0] = 8;
  b.magic[0].power = b.magic[0].maxPower;
  return b;
}
function setHand(b, ids) {
  b.hand[0] = [...ids];
  b.handCardLevels[0] = ids.map(() => 1);
  b.handGenerated[0] = ids.map(() => false);
  b.handCostDelta[0] = ids.map(() => 0);
}
function addUnit(b, side, cardId) {
  const u = b._makeUnit(side, cardId,
    { token: !!CARD_MAP[cardId].token,
      deckOrigin: !CARD_MAP[cardId].token,
      generated: !!CARD_MAP[cardId].token, source: 'test' });
  b.board[side].push(u);
  return u;
}
const skillActs = b => b.legalActions(0).filter(a => a.type === 'leaderSkill');

test('phase43: 魔法陣は最大2つ・Lv上限3・効果文Lv3まで', () => {
  assert.equal(MAGIC_SYSTEM.circleSlots, 2);
  assert.equal(MAGIC_SYSTEM.circleMaxLevel, 3);
  for (const c of MAGIC_CIRCLES) assert.equal(c.text.length, 3, c.circleId);
  assert.match(MAGIC_CIRCLES[0].text[2], /\+3/);
  assert.match(MAGIC_CIRCLES[1].text[2], /6回復/);
});

test('phase43: 技能で2つ展開でき、満杯時は入替先を選択する', () => {
  const b = battle();
  let a = skillActs(b).find(x => x.target.circleId === 'flame');
  b.apply(a);
  assert.deepEqual(b.magic[0].circles, [{ circleId: 'flame', level: 1 }]);
  b.skillUsed[0] = false; b.magic[0].power = b.magic[0].maxPower;
  a = skillActs(b).find(x => x.target.circleId === 'knowledge');
  assert.equal(a.target.replaceIndex, null); // 空きへ追加
  b.apply(a);
  assert.equal(b.magic[0].circles.length, 2);
  b.skillUsed[0] = false; b.magic[0].power = b.magic[0].maxPower;
  // 満杯: 新規種は入替先2択、同種は自身の再設置のみ
  const healing = skillActs(b).filter(x => x.target.circleId === 'healing');
  assert.deepEqual(healing.map(x => x.target.replaceIndex), [0, 1]);
  const flame = skillActs(b).filter(x => x.target.circleId === 'flame');
  assert.deepEqual(flame.map(x => x.target.replaceIndex), [0]);
  b.magic[0].circles[0].level = 3;
  b.apply(healing.find(x => x.target.replaceIndex === 1));
  assert.deepEqual(b.magic[0].circles,
    [{ circleId: 'flame', level: 3 }, { circleId: 'healing', level: 1 }]);
});

test('phase43: Lv+1カードは2つある場合に選択し、Lv3で止まる', () => {
  const b = battle();
  b.magic[0].circles = [{ circleId: 'flame', level: 2 },
    { circleId: 'knowledge', level: 1 }];
  setHand(b, ['mgc_r09', 'mgc_r09', 'mgc_r09']);
  const acts = b.legalActions(0).filter(a => a.type === 'play' && a.handIndex === 0);
  assert.deepEqual(acts.map(a => a.target.circleIndex), [0, 1]);
  b.apply(acts.find(a => a.target.circleIndex === 0));
  assert.equal(b.magic[0].circles[0].level, 3); // Lv2→Lv3
  // 片方が最大Lvなら選択肢は残り1つ
  const acts2 = b.legalActions(0).filter(a => a.type === 'play' && a.handIndex === 0);
  assert.deepEqual(acts2.map(a => a.target.circleIndex), [1]);
  b.apply(acts2[0]); b.apply(b.legalActions(0)
    .find(a => a.type === 'play' && a.handIndex === 0));
  assert.deepEqual(b.magic[0].circles.map(c => c.level), [3, 3]);
  // 全て最大Lvなら魔法陣の強化は使用不可
  setHand(b, ['mgc_r09']);
  assert.equal(b.legalActions(0)
    .some(a => a.type === 'play' && a.handIndex === 0), false);
});

test('phase43: 旧Lv2化効果はLv+1（支配者・儀式・アルカナ登場時）', () => {
  const b = battle();
  b.magic[0].circles = [{ circleId: 'flame', level: 2 },
    { circleId: 'healing', level: 1 }];
  setHand(b, ['mgc_sr03']);
  const acts = b.legalActions(0).filter(a => a.type === 'play');
  assert.deepEqual(acts.map(a => a.target.circleIndex), [0, 1]);
  b.apply(acts.find(a => a.target.circleIndex === 1));
  assert.deepEqual(b.magic[0].circles.map(c => c.level), [2, 2]);
  // 魔法陣なしでは不発でも召喚可能
  const b2 = battle();
  setHand(b2, ['mgc_sr03']);
  b2.apply(b2.legalActions(0).find(a => a.type === 'play'));
  assert.equal(b2.board[0].length, 1);
  assert.equal(b2.magic[0].circles.length, 0);
});

test('phase43: 炎Lv3はスペルダメージ+3、知識+増幅は両方発動', () => {
  const b = battle();
  b.magic[0].circles = [{ circleId: 'flame', level: 3 },
    { circleId: 'knowledge', level: 2 }];
  const enemy = addUnit(b, 1, 'neu_u02'); enemy.hp = 20; enemy.maxHp = 20;
  setHand(b, ['mgc_n05']); // 敵ユニット2ダメージ
  const a = b.legalActions(0).find(x => x.type === 'play');
  b.apply(a);
  assert.equal(enemy.hp, 15); // 2+3
  assert.equal(b.hand[0].length, 2); // 使用1枚・知識Lv2で2枚引く
  const b2 = battle();
  b2.magic[0].circles = [{ circleId: 'knowledge', level: 1 },
    { circleId: 'amplification', level: 3 }];
  b2.magic[0].power = 0;
  setHand(b2, ['mgc_n05']);
  addUnit(b2, 1, 'neu_u02');
  b2.apply(b2.legalActions(0).find(x => x.type === 'play'));
  assert.ok(b2.magic[0].power >= 3); // 増幅Lv3で魔力+3（パッシブ分含む）
});

test('phase43: 癒しLv3はターン終了時6回復', () => {
  const b = battle();
  b.magic[0].circles = [{ circleId: 'healing', level: 3 }];
  b.hp[0] = 10;
  b.apply({ type: 'endTurn' });
  assert.equal(b.hp[0], 16);
});

test('phase43: アルカナはターン終了時に3×魔法陣数ダメージ', () => {
  const b = battle();
  b.magic[0].circles = [{ circleId: 'flame', level: 1 },
    { circleId: 'knowledge', level: 1 }];
  const e1 = addUnit(b, 1, 'neu_u02'); e1.hp = 20; e1.maxHp = 20;
  const e2 = addUnit(b, 1, 'neu_u02'); e2.hp = 20; e2.maxHp = 20;
  setHand(b, ['mgc_ur03']);
  const hpBefore = [e1.hp, e2.hp];
  b.apply(b.legalActions(0).find(a => a.type === 'play' &&
    a.target?.circleIndex === 0));
  // 登場時・設置時にはダメージなし（旧仕様の設置時発動は廃止）
  assert.deepEqual([e1.hp, e2.hp], hpBefore);
  b.apply({ type: 'endTurn' });
  assert.deepEqual([e1.hp, e2.hp], [14, 14]); // 3×2=6
  // 魔法陣なしでは不発
  const b2 = battle();
  addUnit(b2, 0, 'mgc_ur03');
  const e3 = addUnit(b2, 1, 'neu_u02'); e3.hp = 20; e3.maxHp = 20;
  b2.apply({ type: 'endTurn' });
  assert.equal(e3.hp, 20);
});

test('phase43: 禁書を統べる少女は連鎖2以上で全体3ダメージ', () => {
  const card = CARD_MAP.mgc_ur01;
  const e = card.effects.find(x => x.effect === 'chainBlast');
  assert.equal(e.value, 3);
  assert.equal(e.condition, 'chain>=2');
  assert.match(card.text, /魔力連鎖2以上なら敵リーダーと敵ユニット全体に3ダメージ/);
  const b = battle();
  addUnit(b, 0, 'mgc_ur01');
  const enemy = addUnit(b, 1, 'neu_u02'); enemy.hp = 20; enemy.maxHp = 20;
  b.magic[0].chain = 2;
  const leaderHp = b.hp[1];
  b.apply({ type: 'endTurn' });
  assert.equal(enemy.hp, 17);
  assert.equal(b.hp[1], leaderHp - 3);
  const b2 = battle();
  addUnit(b2, 0, 'mgc_ur01');
  const enemy2 = addUnit(b2, 1, 'neu_u02'); enemy2.hp = 20; enemy2.maxHp = 20;
  b2.magic[0].chain = 1;
  b2.apply({ type: 'endTurn' });
  assert.equal(enemy2.hp, 20);
});

test('phase43: セーブ互換（旧circle移行・2つ保存・改変拒否）', () => {
  const b = battle();
  b.magic[0].circles = [{ circleId: 'flame', level: 3 },
    { circleId: 'knowledge', level: 2 }];
  for (let s2 = 0; s2 < 2; s2++) {
    b.maxMana[s2] = Math.min(8, b.ownTurns[s2]);
    b.mana[s2] = Math.min(b.mana[s2], b.maxMana[s2]);
  }
  const restored = Battle.deserialize(b.serialize());
  assert.deepEqual(restored.magic[0].circles, b.magic[0].circles);
  // 旧形式（単一circle・Lv2）から移行
  const old = b.serialize();
  old.magic[0] = { ...old.magic[0], circle: { circleId: 'healing', level: 2 } };
  delete old.magic[0].circles;
  assert.deepEqual(Battle.deserialize(old).magic[0].circles,
    [{ circleId: 'healing', level: 2 }]);
  // 改変: 3つ・同種重複・Lv4は拒否
  for (const circles of [
    [{ circleId: 'flame', level: 1 }, { circleId: 'healing', level: 1 },
     { circleId: 'knowledge', level: 1 }],
    [{ circleId: 'flame', level: 1 }, { circleId: 'flame', level: 2 }],
    [{ circleId: 'flame', level: 4 }],
  ]) {
    const bad = b.serialize();
    bad.magic[0].circles = circles;
    assert.throws(() => Battle.deserialize(bad), /circles invalid/);
  }
});

test('phase43: 敵魔法陣破壊は最高Lvを破壊し、覚醒でLv+1', () => {
  const b = battle({ enemyCircle: { circleId: 'knowledge', side: 1, level: 2 },
    enemyAwakening: 'magic-final-boss-awakening' });
  assert.deepEqual(b.magic[1].circles, [{ circleId: 'knowledge', level: 2 }]);
  b.hp[1] = 10; // HP50%以下で覚醒
  b._maybeEnemyAwakening();
  assert.equal(b.magic[1].circles[0].level, 3); // Lv2→Lv3
  b.magic[1].circles.push({ circleId: 'flame', level: 1 });
  assert.equal(b._destroyCircle(1, 'test'), true);
  assert.deepEqual(b.magic[1].circles, [{ circleId: 'flame', level: 1 }]);
});

test('phase43: UI文字列（Phase 43・2つ表示・入替/強化選択）', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(app.includes('magic-circle-enhance-choice-'));
  assert.ok(app.includes('-replace-'));
  assert.ok(app.includes('入れ替える既存の魔法陣を選んでください'));
  assert.ok(app.includes('Lvを上げる魔法陣を選んでください'));
});
