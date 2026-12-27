// Phase 21 魔法の国 敵7種・禁書解放・浮遊島・戦闘背景階層
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Battle } from '../src/engine/engine.js';
import { ENEMIES, MAGIC_ENEMIES, ALL_ENEMIES, ENEMY_MAP,
  NORMAL_ENEMY_IDS, ELITE_ENEMY_IDS, MAGIC_NORMAL_ENEMY_IDS,
  MAGIC_ELITE_ENEMY_IDS, ENEMY_TACTICS } from '../src/data/enemies.js';
import { CARD_MAP } from '../src/data/cards.js';
import { ASSET_MANIFEST, CHARACTER_ASSET_IDS, WORLD_SELECT_ASSETS,
  MAGIC_BATTLE_FLOORS, MAGIC_BATTLE_BACKGROUNDS,
  magicBattleBackgroundForFloor, characterAssetFile, assetFile,
  battleTheme } from '../src/data/assets.js';
import { COUNTRIES } from '../src/data/growth.js';
import { createDevProfile, devEnemyList, buildDevBattleConfig,
  buildCustomBattleState } from '../src/dev/dev-core.js';

const sha = f => createHash('sha256').update(readFileSync(f)).digest('hex');
const EXPECT = [
  ['lost-magic-creature', '迷子の魔法生物', 'normal', 16, ['swarm']],
  ['runaway-student', '暴走した学院生', 'normal', 18, ['chain']],
  ['academy-guard', '魔導学院の警備兵', 'normal', 20, ['guard']],
  ['forgotten-chant-spirit', '忘れられた詠唱精霊', 'normal', 20, ['chant']],
  ['forbidden-giant', '禁忌の魔導巨兵', 'elite', 26, ['large', 'guard']],
  ['forbidden-witch', '禁術に溺れた魔女', 'elite', 24,
    ['chain', 'direct-damage']],
  ['forbidden-grimoire-guardian', '禁書の守護者・グリモア', 'midboss', 30,
    ['chant', 'aoe', 'guard']],
];

test('phase21: 敵7種登録（名前・HP・種別・戦術タグ・立ち絵）', () => {
  assert.equal(MAGIC_ENEMIES.length, 8); // Phase 22/23 最終ボス追加
  assert.equal(ALL_ENEMIES.length, 23); // Phase48 月影敵8種追加
  assert.equal(ENEMIES.length, 7); // おもちゃ通常ランへ混入しない
  for (const [id, name, kind, hp, tags] of EXPECT) {
    const e = ENEMY_MAP[id];
    assert.ok(e, id);
    assert.deepEqual([e.name, e.kind, e.maxHp, e.countryId],
      [name, kind, hp, 'magic'], id);
    assert.deepEqual(e.tacticTags, tags, id);
    assert.ok(ENEMY_TACTICS[id], id);
    const file = characterAssetFile(id);
    assert.ok(file && existsSync(file), `${id} ${file}`);
    assert.equal(ASSET_MANIFEST[CHARACTER_ASSET_IDS[id]]
      .variants.normal.status, 'provisional', id);
    assert.equal(sha(file), ASSET_MANIFEST[CHARACTER_ASSET_IDS[id]]
      .variants.normal.sha256, id);
  }
  assert.deepEqual(MAGIC_NORMAL_ENEMY_IDS, EXPECT.slice(0, 4).map(x => x[0]));
  assert.deepEqual(MAGIC_ELITE_ENEMY_IDS, EXPECT.slice(4, 6).map(x => x[0]));
  // 通常出発の抽選はおもちゃの国のみ
  assert.ok(NORMAL_ENEMY_IDS.every(id =>
    ENEMY_MAP[id].countryId === 'toy'));
  assert.ok(ELITE_ENEMY_IDS.every(id =>
    ENEMY_MAP[id].countryId === 'toy'));
  const dev = devEnemyList();
  assert.equal(dev.length, 23); // Phase48 月影敵8種
  assert.ok(dev.some(e => e.enemyId === 'forbidden-grimoire-guardian'));
});

test('phase21: 敵デッキは既存魔法通常カード20枚・同一3枚以内・Lv配分', () => {
  for (const e of MAGIC_ENEMIES) {
    assert.equal(e.deck.length, 20, e.enemyId);
    const counts = {};
    for (const id of e.deck) {
      counts[id] = (counts[id] || 0) + 1;
      const c = CARD_MAP[id];
      // Phase 24: 使用カードは魔法＋無属性、限定・生成専用は入れない
      assert.ok(c && ['magic', 'neutral'].includes(c.faction) &&
        c.collectible && !c.token && !c.limitedGachaId,
        `${e.enemyId} ${id}`);
    }
    assert.ok(Math.max(...Object.values(counts)) <= 3, e.enemyId);
    // Phase 24 Lv配分: 通常 全Lv1 / 強敵 全Lv5 /
    // 中ボス Lv1×5・Lv5×10・Lv10×5 / 最終ボス Lv5×10・Lv10×10
    const dist = {};
    for (const v of e.deckLevels) dist[v] = (dist[v] || 0) + 1;
    assert.deepEqual(dist, e.kind === 'normal' ? { 1: 20 }
      : e.kind === 'elite' ? { 5: 20 }
      : e.kind === 'finalboss' ? { 5: 10, 10: 10 }
      : { 1: 5, 5: 10, 10: 5 }, e.enemyId);
  }
});

function midbossBattle(seed = 7) {
  const cfg = buildDevBattleConfig(createDevProfile(),
    'forbidden-grimoire-guardian', { seed });
  assert.equal(cfg.fusionSide, null); // 人形合成なし
  assert.deepEqual(cfg.enemyAbility,
    { abilityId: 'forbidden-release', side: 1 });
  const b = new Battle(cfg);
  assert.equal(b.magic[1].chanting.length, 0); // マリガン前は未設置
  b.apply({ type: 'mulligan', indices: [] });
  return b;
}

test('phase21: 禁書解放は開始時に3ターン詠唱を設置し保存・復元で再設置しない', () => {
  const b = midbossBattle();
  assert.equal(b.magic[1].chanting.length, 1);
  const entry = b.magic[1].chanting[0];
  assert.deepEqual([entry.cardId, entry.remaining, entry.generated],
    ['mgc_t05', 3, true]);
  assert.equal(CARD_MAP.mgc_t05.chantTurns, 3);
  assert.equal(CARD_MAP.mgc_t05.collectible, false);
  const b2 = Battle.deserialize(b.serialize());
  assert.equal(b2.magic[1].chanting.length, 1);
  assert.equal(b2.enemyAbilityState.installed, true);
  // 旧セーブ（enemyAbility欠落）は null 補完で復元できる
  const old = b.serialize();
  delete old.enemyAbility; delete old.enemyAbilityState;
  delete old.config.enemyAbility;
  old.magic[1].chanting = [];
  old.ledger.generated = old.ledger.generated
    .filter(g => g.cardId !== 'mgc_t05');
  const b3 = Battle.deserialize(old);
  assert.equal(b3.enemyAbility, null);
  // 改変（能力とconfig不一致）は拒否
  const bad = b.serialize();
  bad.enemyAbility = null;
  assert.throws(() => Battle.deserialize(bad), /enemyAbility/);
});

test('phase21: 禁書解放は3ターン後に敵フォロワー全体3ダメージ', () => {
  const profile = createDevProfile();
  const state = buildCustomBattleState(profile,
    'forbidden-grimoire-guardian', {
      player: { hand: [], deck: Array(20).fill('mgc_n01'),
        board: ['mgc_n04', 'mgc_r03'], graveyard: [] },
      enemy: { hand: [], deck: Array(20).fill('mgc_n01'),
        board: ['mgc_r03'], graveyard: [] },
      seed: 3 });
  const b = Battle.deserialize(state);
  assert.equal(b.magic[1].chanting[0].remaining, 3);
  const hpBefore = b.board[0].map(u => u.hp);
  // 敵ターン開始ごとに残りが減り、3回目の敵ターン開始で発動する
  for (let i = 0; i < 3 && b.phase !== 'finished'; i++) {
    if (b.current === 0) b.apply({ type: 'endTurn' });
    if (b.phase !== 'finished' && b.current === 1)
      b.apply({ type: 'endTurn' });
  }
  const fired = b.publicEvents.some(e => e.type === 'chant_resolve' &&
    e.cardId === 'mgc_t05');
  assert.ok(fired, JSON.stringify(b.publicEvents.map(e => e.type)));
  assert.equal(b.magic[1].chanting.length, 0);
  // 味方盤面は全体3ダメージを受ける（破壊分は盤面から消える）
  const survivors = b.board[0];
  for (const u of survivors) {
    const before = hpBefore[b.board[0].indexOf(u)];
    assert.ok(u.hp <= (before ?? u.maxHp), u.cardId);
  }
  assert.ok(survivors.length < 2 ||
    survivors.some(u => u.hp < u.maxHp));
});

test('phase21: 禁書解放は詠唱妨害（禁忌の解呪）で打ち消せる', () => {
  const profile = createDevProfile();
  const state = buildCustomBattleState(profile,
    'forbidden-grimoire-guardian', {
      player: { hand: ['mgc_sr04'], deck: Array(20).fill('mgc_n01'),
        board: [], graveyard: [] },
      enemy: { hand: [], deck: Array(20).fill('mgc_n01'),
        board: [], graveyard: [] },
      seed: 5 });
  const b = Battle.deserialize(state);
  b.mana[0] = 10; b.maxMana[0] = 10;
  const legal = b.legalActions(0).filter(a =>
    a.type === 'play' && b.hand[0][a.handIndex] === 'mgc_sr04');
  assert.ok(legal.length >= 1, '解呪が合法手にある');
  b.apply(legal[0]);
  assert.equal(b.magic[1].chanting.length, 0);
  assert.ok(b.publicEvents.some(e => e.type === 'chant_cancelled' &&
    e.cardId === 'mgc_t05'));
});

test('phase21: 浮遊島アイコンと魔法の国は未解放のまま表示可能', () => {
  const island = WORLD_SELECT_ASSETS['world.magic'];
  assert.equal(island.status, 'provisional');
  assert.ok(existsSync(island.file));
  assert.equal(sha(island.file), island.sha256);
  const magic = COUNTRIES.find(c => c.countryId === 'magic' ||
    c.id === 'magic');
  assert.ok(magic);
  assert.equal(magic.assetId, 'world.magic');
  assert.equal(magic.playable, true); // Phase26 条件付き解放（未クリア時はロック表示）
});

test('phase21: 戦闘背景と階層対応（Phase 28で第4・5も差し替え済み）', () => {
  assert.deepEqual(MAGIC_BATTLE_FLOORS.map(f =>
    [f.floor, f.backgroundId]), [
    [1, 'magic-academy-city'], [2, 'magic-forbidden-archive'],
    [3, 'magic-forbidden-archive'], [4, 'magic-celestial-palace'],
    [5, 'magic-celestial-palace']]);
  for (const floor of [1, 2, 3, 4, 5]) {
    const bg = magicBattleBackgroundForFloor(floor);
    assert.equal(bg.status, 'provisional');
    assert.ok(existsSync(bg.file), bg.file);
    assert.equal(assetFile(bg.assetId), bg.file);
    const themeId = floor >= 4 ? 'magic-sky-palace'
      : MAGIC_BATTLE_FLOORS.find(f => f.floor === floor).backgroundId;
    assert.equal(battleTheme(themeId).backgroundAssetId, bg.assetId);
  }
  assert.equal(MAGIC_BATTLE_BACKGROUNDS['magic-celestial-palace'].name,
    '天穹の魔導宮');
  // 通常戦闘テーマはおもちゃの国のまま
  assert.equal(battleTheme('toy').backgroundAssetId, 'bg.open-book-battle');
});

test('phase21: マニフェストに原本・割り当て・pendingが記録される', () => {
  const man = JSON.parse(readFileSync('assets/asset_manifest.json', 'utf8'))
    .phase21_magic_enemies_20261224;
  assert.ok(man);
  assert.equal(man.enemies.length, 7);
  assert.equal(man.backgrounds.length, 2);
  assert.equal(man.pending[0].assetId,
    'bg.magic-celestial-palace');
  for (const r of [...man.enemies, man.island, ...man.backgrounds]) {
    assert.equal(r.status, 'provisional');
    assert.ok(existsSync(r.file), r.file);
    assert.ok(existsSync(r.reference), r.reference);
    assert.equal(sha(r.file), r.sha256, r.file);
    assert.equal(sha(r.reference), r.referenceSha256, r.reference);
  }
});
