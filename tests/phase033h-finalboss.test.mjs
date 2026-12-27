// Phase 03.3H: 最終ボス「忘れられた人形の少女」覚醒強化テスト
// 最大HP32・HP16以下で覚醒予約・次の自身ターン開始時に小型ぬいぐるみ
// 最大3体召喚＋味方全体+1/+2（1回のみ）。再召喚との同時発動順序は
// 再召喚 → 覚醒召喚 → 全体強化。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { getCard, getLeader } from '../src/data/cards.js';
import { getEnemy, BOSS_PUBLIC_INFO } from '../src/data/enemies.js';
import { Battle, createBattle } from '../src/engine/engine.js';
import { chooseAction } from '../src/ai/rule-agent.js';
import { ASSET_MANIFEST, assetFile, characterAssetFile } from '../src/data/assets.js';
import { planAnimationSteps } from '../src/ui/animation-manager.js';

const root = new URL('..', import.meta.url).pathname;
const started = (cfg = {}) => {
  const b = createBattle({ seed: 7, shuffle: false,
    leaders: [getLeader('traveler'), getLeader('forgotten-doll-girl')],
    boss: { kind: 'final' }, ...cfg });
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
function setGrave(b, side, cardIds) {
  b.graveyard[side] = [...cardIds];
  b.graveyardInstances[side] = cardIds.map(cardId =>
    ({ uid: b.nextUid++, cardId, order: b.nextGraveOrder++ }));
}
// プレイヤーターン中にボスHPを指定値まで削って覚醒予約させる
function reserveAt(b, hp) {
  b.hp[1] = hp + 2;
  b.board[0] = [unit(b, 'neu_u01')]; // 2/1
  b.apply({ type: 'attack', uid: b.board[0][0].uid,
    target: { kind: 'leader', side: 1 } });
  assert.equal(b.hp[1], hp);
}

test('03.3H: 最大HP32・公開情報に覚醒仕様と処理順序が明記される', () => {
  assert.equal(getEnemy('forgotten-doll-girl').maxHp, 32);
  assert.equal(getLeader('forgotten-doll-girl').maxHp, 32);
  const info = BOSS_PUBLIC_INFO['forgotten-doll-girl'];
  const text = [...info.abilities, ...info.hints].join('\n');
  assert.match(text, /最大HP32/);
  assert.match(text, /HP16以下/);
  assert.match(text, /小型ぬいぐるみ.*最大3体/);
  assert.match(text, /\+1\/\+2/);
  assert.match(text, /再召喚→覚醒召喚→全体強化/);
  const b = started();
  assert.equal(b.hp[1], 32);
  assert.equal(b.maxHp[1], 32);
});

test('03.3H: HP17では予約されず、HP16で予約され次の自身ターンに発動', () => {
  const b = started();
  reserveAt(b, 17);
  assert.equal(b.bossState.awakeningReserved, false);
  assert.equal(b.publicEvents.filter(e => e.type === 'boss_awakening_reserved').length, 0);
  // さらに1ダメージ（手作業でHPを下げてから攻撃で到達させる）
  b.board[0] = [unit(b, 'neu_u01', { atk: 1 })];
  b.apply({ type: 'attack', uid: b.board[0][0].uid,
    target: { kind: 'leader', side: 1 } });
  assert.equal(b.hp[1], 16);
  assert.equal(b.bossState.awakeningReserved, true);
  assert.equal(b.bossState.awakeningUsed, false); // まだ発動していない
  assert.equal(b.board[1].filter(u => u.cardId === 'toy_t02').length, 0);
  b.apply({ type: 'endTurn' }); // ボスターン開始で発動
  assert.equal(b.bossState.awakeningUsed, true);
  assert.equal(b.board[1].filter(u => u.cardId === 'toy_t02').length, 3);
});

test('03.3H: 盤面0〜5体の各状態で召喚数と全体+1/+2が正しい', () => {
  for (let n = 0; n <= 5; n++) {
    const b = started();
    b.board[1] = Array.from({ length: n }, () => unit(b, 'toy_u01')); // 2/1
    reserveAt(b, 16);
    b.apply({ type: 'endTurn' });
    const bears = b.board[1].filter(u => u.cardId === 'toy_t02');
    const expectBears = Math.min(3, 5 - n);
    assert.equal(bears.length, expectBears, `盤面${n}体`);
    assert.equal(b.board[1].length, n + expectBears, `盤面${n}体`);
    assert.ok(b.board[1].length <= 5);
    for (const u of b.board[1].filter(x => x.cardId === 'toy_u01'))
      assert.deepEqual([u.atk, u.hp, u.maxHp], [3, 3, 3], `盤面${n}体の既存`);
    for (const bear of bears)
      assert.deepEqual([bear.atk, bear.hp, bear.maxHp], [2, 5, 5], `盤面${n}体のクマ`);
    const ev = b.publicEvents.find(e => e.type === 'boss_awakening');
    assert.equal(ev.summonedUids.length, expectBears);
    assert.equal(ev.units.length, n + expectBears);
    assert.deepEqual([ev.amountAtk, ev.amountHp], [1, 2]);
    assert.equal(b.bossState.awakeningUsed, true);
  }
});

test('03.3H: 予約後の回復でも発動し、発動後の回復・再低下で再発動しない', () => {
  const b = started();
  reserveAt(b, 10);
  b.hp[1] = 32; // 発動前に全快しても予約は維持される
  b.apply({ type: 'endTurn' });
  assert.equal(b.bossState.awakeningUsed, true);
  assert.equal(b.publicEvents.filter(e => e.type === 'boss_awakening').length, 1);
  b.apply({ type: 'endTurn' }); // プレイヤーターン
  b.hp[1] = 32;
  b.board[1] = []; // 防壁を除去済みにする
  reserveAt(b, 4); // 再度50%以下
  assert.equal(b.bossState.awakeningReserved, false);
  b.apply({ type: 'endTurn' });
  assert.equal(b.publicEvents.filter(e => e.type === 'boss_awakening').length, 1);
  assert.equal(b.publicEvents.filter(e => e.type === 'boss_awakening_reserved').length, 1);
});

test('03.3H: 再召喚との同時発動は再召喚→覚醒召喚→全体強化、回数・対象条件維持', () => {
  const b = started();
  // 墓地: コスト4（対象外）が最古、次にコスト3以下2体
  setGrave(b, 1, ['neu_u09', 'toy_u03', 'toy_u01']);
  b.ownTurns[1] = 3; b.ownTurns[0] = 3; b.playerTurns = 6;
  b.board[1] = [unit(b, 'toy_u01'), unit(b, 'toy_u01'), unit(b, 'toy_u01')];
  reserveAt(b, 16);
  b.apply({ type: 'endTurn' }); // ボス4ターン目
  assert.equal(b.bossState.reviveAttempts, 1);
  // 再召喚で4体→クマは空き1体のみ→全員+1/+2
  assert.equal(b.board[1].length, 5);
  assert.equal(b.board[1].filter(u => u.cardId === 'toy_t02').length, 1);
  assert.ok(b.board[1].some(u => u.cardId === 'toy_u03')); // 最古の対象（コスト2）
  assert.deepEqual(b.graveyard[1], ['neu_u09', 'toy_u01']); // 対象外と未使用が残る
  const evs = b.publicEvents.map(e => e.type);
  assert.ok(evs.indexOf('resurrect') < evs.indexOf('boss_awakening_start'));
  assert.ok(evs.indexOf('boss_awakening_start') < evs.indexOf('boss_awakening'));
  const bearSummon = b.publicEvents.findIndex(e =>
    e.type === 'summon' && e.source === 'boss:awakening');
  assert.ok(evs.indexOf('boss_awakening_start') < bearSummon);
  assert.ok(bearSummon < evs.indexOf('boss_awakening'));
  // 8・12ターンでも再召喚は最大3回まで（覚醒は再発動しない）
  while (b.ownTurns[1] < 16 && b.winner === null) {
    b.board[1] = []; // 盤面を空けて再召喚条件だけを見る
    b.apply({ type: 'endTurn' });
  }
  assert.equal(b.bossState.reviveAttempts, 3);
  assert.equal(b.publicEvents.filter(e => e.type === 'boss_awakening').length, 1);
});

test('03.3H: 盤面満杯で再召喚が不発でも覚醒の全体強化は発動する', () => {
  const b = started();
  setGrave(b, 1, ['toy_u01']);
  b.ownTurns[1] = 3; b.ownTurns[0] = 3; b.playerTurns = 6;
  b.board[1] = Array.from({ length: 5 }, () => unit(b, 'toy_u01'));
  reserveAt(b, 16);
  b.apply({ type: 'endTurn' });
  assert.equal(b.bossState.reviveAttempts, 1); // 試行回数は消費（従来仕様）
  assert.ok(b.publicEvents.some(e => e.type === 'effect_fizzle' &&
    e.effect === 'resurrect' && e.reason === 'board_full'));
  assert.equal(b.board[1].filter(u => u.cardId === 'toy_t02').length, 0);
  for (const u of b.board[1]) assert.deepEqual([u.atk, u.hp], [3, 3]);
  assert.equal(b.bossState.awakeningUsed, true);
});

test('03.3H: セーブ・復元後も覚醒の予約／使用状態を維持する', () => {
  const b = started();
  b.hp[1] = 16;
  b.bossState.awakeningReserved = true; // 予約済み状態を保存する
  const restored = Battle.deserialize(JSON.parse(JSON.stringify(b.serialize())));
  assert.equal(restored.bossState.awakeningReserved, true);
  assert.equal(restored.bossState.awakeningUsed, false);
  restored.apply({ type: 'endTurn' });
  assert.equal(restored.bossState.awakeningUsed, true);
  assert.equal(restored.board[1].filter(u => u.cardId === 'toy_t02').length, 3);
  const again = Battle.deserialize(JSON.parse(JSON.stringify(restored.serialize())));
  assert.equal(again.bossState.awakeningUsed, true);
  assert.equal(again.bossState.awakeningReserved, false);
  // observation / result にも状態が含まれる
  assert.equal(again.observation(0).bossState.awakeningUsed, true);
  assert.equal(again.result().bossState.awakeningUsed, true);
});

test('03.3H: 旧セーブの buffReserved/buffUsed を覚醒状態へ移行し、矛盾は拒否', () => {
  const b = started();
  const data = JSON.parse(JSON.stringify(b.serialize()));
  delete data.bossState.awakeningReserved;
  delete data.bossState.awakeningUsed;
  data.bossState.buffReserved = true;
  data.bossState.buffUsed = false;
  const restored = Battle.deserialize(data);
  assert.equal(restored.bossState.awakeningReserved, true);
  assert.equal(restored.bossState.awakeningUsed, false);
  assert.equal('buffReserved' in restored.bossState, false);
  const bad = JSON.parse(JSON.stringify(b.serialize()));
  bad.bossState.buffReserved = true; // awakeningReserved=false と矛盾
  assert.throws(() => Battle.deserialize(bad), /inconsistent/);
  const both = JSON.parse(JSON.stringify(b.serialize()));
  both.bossState.awakeningReserved = true;
  both.bossState.awakeningUsed = true;
  assert.throws(() => Battle.deserialize(both), /both set/);
});

test('03.3H: 覚醒後の満杯盤面でも既存AIが合法手のみを選ぶ', () => {
  const b = started();
  b.board[1] = [unit(b, 'toy_u01'), unit(b, 'toy_u01')];
  reserveAt(b, 16);
  b.apply({ type: 'endTurn' }); // 覚醒して満杯5体、ボスターン
  assert.equal(b.board[1].length, 5);
  assert.equal(b.current, 1);
  for (let i = 0; i < 40 && b.current === 1 && b.winner === null; i++) {
    const legal = b.legalActions(1);
    const a = chooseAction(b.observation(1), legal, 'adaptive');
    assert.ok(legal.some(x => JSON.stringify(x) === JSON.stringify(a)),
      `AIが合法手以外を選択: ${JSON.stringify(a)}`);
    b.apply(a);
  }
});

test('03.3H: 覚醒演出ステップ計画（予告→暗転セリフ→クマ→全体強化）と省略', () => {
  const b = started();
  b.board[1] = [unit(b, 'toy_u01')];
  const from = b.publicEvents.length;
  reserveAt(b, 16);
  b.apply({ type: 'endTurn' });
  const events = b.publicEvents.slice(from);
  const steps = planAnimationSteps(events, { cardInfo: id => getCard(id) });
  const kinds = steps.map(s => s.kind);
  assert.equal(kinds[0], 'attack');
  assert.ok(kinds.includes('boss-awakening-warning'));
  assert.ok(kinds.indexOf('boss-awakening-warning') <
    kinds.indexOf('boss-awakening-start'));
  assert.equal(kinds.filter(k => k === 'token-summon').length, 3);
  assert.ok(kinds.indexOf('boss-awakening-start') <
    kinds.indexOf('token-summon'));
  assert.equal(kinds[kinds.length - 1], 'boss-awakening-buff');
  const start = steps.find(s => s.kind === 'boss-awakening-start');
  assert.match(start.label, /もう、ひとりにはなりたくない/);
  assert.ok(start.dimDuration > start.duration); // 暗転は強化まで維持
  const buff = steps.find(s => s.kind === 'boss-awakening-buff');
  assert.equal(buff.perTargetLabel, '+1/+2');
  assert.equal(buff.targetUids.length, 4);
  // 省略モードではステップなし（結果はエンジン側で確定済み）
  assert.deepEqual(planAnimationSteps(events,
    { mode: 'skip', cardInfo: id => getCard(id) }), []);
  // 短縮モードは通常より短い
  const short = planAnimationSteps(events,
    { mode: 'short', cardInfo: id => getCard(id) });
  const total = arr => arr.reduce((a, s) => a + s.duration, 0);
  assert.ok(total(short) < total(steps));
});

test('03.3H: 演出の有無で勝敗・乱数・能力効果が変わらない', () => {
  const run = withFx => {
    const b = started({ seed: 42, shuffle: true });
    reserveAt(b, 16);
    const from = b.publicEvents.length;
    b.apply({ type: 'endTurn' });
    if (withFx) planAnimationSteps(b.publicEvents.slice(from),
      { cardInfo: id => getCard(id) });
    // 以後も同一行動列（両者AI）で最後まで進める
    let guard = 0;
    while (b.winner === null && guard++ < 400) {
      const side = b.current;
      const a = chooseAction(b.observation(side), b.legalActions(side),
        side === 1 ? 'adaptive' : 'balanced');
      b.apply(a);
    }
    return { winner: b.winner, hp: b.hp, turns: b.playerTurns,
      events: b.publicEvents.length, rng: b.rng.getState() };
  };
  assert.deepEqual(run(true), run(false));
});

test('03.3H: 覚醒後立ち絵差分が登録され通常状態と区別できる', () => {
  const entry = ASSET_MANIFEST['char.toy-doll-girl'].variants.awakened;
  assert.equal(entry.status, 'provisional');
  assert.ok(existsSync(root + entry.file));
  const sha = createHash('sha256')
    .update(readFileSync(root + entry.file)).digest('hex');
  assert.equal(sha, entry.sha256);
  assert.equal(assetFile('char.toy-doll-girl', 'awakened'), entry.file);
  assert.notEqual(entry.file, assetFile('char.toy-doll-girl', 'normal'));
  // 解放リーダー・通常差分は従来素材のまま
  assert.equal(characterAssetFile('doll-girl', 'normal'),
    'assets/characters/toy_doll_girl_v2.png');
  assert.ok(existsSync(root +
    'assets/characters/source/forgotten_doll_girl_awakened_source_20261221.png'));
  // UIが覚醒状態で差分とチップを表示する
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  for (const marker of ['is-awakened', 'is-awakening-reserved',
    'boss-awakening-chip', 'anim-awakening-cutin', 'anim-book-close',
    'boss-entrance', 'thread-awakening'])
    assert.ok(app.includes(marker), marker);
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  for (const marker of ['.leader-standee.is-awakened',
    '.anim-awakening-cutin', '.anim-book-close', '@keyframes bossEntrance'])
    assert.ok(css.includes(marker), marker);
});

test('03.3H: 最終ボス敗北イベントで敗北演出ステップが計画される', () => {
  const b = started();
  b.hp[1] = 2;
  b.board[0] = [unit(b, 'neu_u01')];
  const from = b.publicEvents.length;
  b.apply({ type: 'attack', uid: b.board[0][0].uid,
    target: { kind: 'leader', side: 1 } });
  assert.equal(b.winner, 0);
  const steps = planAnimationSteps(b.publicEvents.slice(from),
    { cardInfo: id => getCard(id) });
  assert.ok(steps.some(s => s.kind === 'boss-defeat'));
  assert.deepEqual(planAnimationSteps(b.publicEvents.slice(from),
    { mode: 'skip', cardInfo: id => getCard(id) }), []);
});
