// Phase 22/23 魔法陣画像・世界法則「尽きない探求」・最終ボス立ち絵
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Battle, createBattle } from '../src/engine/engine.js';
import { resolveLeader } from '../src/data/growth.js';
import { WORLD_LAWS } from '../src/data/run-masters.js';
import { ENEMY_MAP, MAGIC_FINALBOSS_ENEMY_ID, ENEMY_TACTICS }
  from '../src/data/enemies.js';
import { ASSET_MANIFEST, CHARACTER_ASSET_IDS, magicCircleAssetFile,
  worldLawAssetFile, characterAssetFile } from '../src/data/assets.js';
import { createProfile, ensureProfileFields, setSavedDeckLaw,
  getSelectedSavedDeck, lawUnlockStatus, unlockLawForCountryClear,
  serializeProfile, deserializeProfile } from '../src/run/run.js';
import { createDevProfile, buildDevBattleConfig, devEnemyList }
  from '../src/dev/dev-core.js';

const sha = f => createHash('sha256').update(readFileSync(f)).digest('hex');

function battle(cfg = {}) {
  const b = createBattle({ seed: 22, shuffle: false,
    decks: [Array(25).fill('neu_u01'), Array(20).fill('neu_u02')],
    leaders: [resolveLeader('magic-girl', 1),
      { leaderId: 'lost-paper-soldier', name: '迷子の紙兵', maxHp: 30,
        passive: null, active: null }],
    deckSizes: [25, 20], maxCopies: null, fusionSide: null, ...cfg });
  b.mulligan([]);
  b.mana[0] = 8;
  return b;
}
function setHand(b, side, ids) {
  b.hand[side] = [...ids];
  b.handCardLevels[side] = ids.map(() => 1);
  b.handGenerated[side] = ids.map(() => false);
  b.handCostDelta[side] = ids.map(() => 0);
}
function play(b, cardId) {
  const handIndex = b.hand[0].indexOf(cardId);
  assert.ok(handIndex >= 0, `${cardId} in hand`);
  const a = b.legalActions(0)
    .find(x => x.type === 'play' && x.handIndex === handIndex);
  assert.ok(a, `legal play ${cardId}`);
  b.apply(a);
}

test('phase22: 魔法陣4種・法則アイコン素材（provisional・SHA一致）', () => {
  const manifest = JSON.parse(
    readFileSync('assets/asset_manifest.json', 'utf8'));
  const entry = manifest.phase22_magic_law_boss_20261224;
  assert.ok(entry);
  assert.equal(entry.magicCircles.length, 4);
  for (const [circleId, name] of [['flame', '炎の魔法陣'],
      ['healing', '癒しの魔法陣'], ['knowledge', '知識の魔法陣'],
      ['amplification', '増幅の魔法陣']]) {
    const file = magicCircleAssetFile(circleId);
    assert.ok(file && existsSync(file), circleId);
    const row = entry.magicCircles.find(r => r.circleId === circleId);
    assert.equal(row.name, name);
    assert.equal(row.file, file);
    assert.equal(sha(file), row.sha256, circleId);
    assert.equal(sha(file),
      ASSET_MANIFEST[`magic-circle.${circleId}`].variants.normal.sha256);
    assert.ok(existsSync(row.reference), row.reference);
  }
  const lawFile = worldLawAssetFile('endless-quest');
  assert.ok(lawFile && existsSync(lawFile));
  assert.equal(sha(lawFile), entry.worldLaw.sha256);
  assert.equal(sha(lawFile),
    ASSET_MANIFEST['world-law.endless-quest'].variants.normal.sha256);
});

test('phase22: 法則「尽きない探求」最初のスペルで連鎖+1（1ターン1回）', () => {
  const b = battle({ law: 'endless-quest' });
  setHand(b, 0, ['mgc_n08', 'mgc_n08', 'mgc_n05']);
  play(b, 'mgc_n08'); // 魔力の供給（対象なし）
  assert.equal(b.magic[0].chain, 2); // 通常+1＋法則+1
  assert.equal(b.publicEvents.filter(e => e.type === 'law_trigger' &&
    e.law === 'endless-quest').length, 1);
  play(b, 'mgc_n08');
  assert.equal(b.magic[0].chain, 3); // 2回目は通常分のみ
  assert.equal(b.publicEvents.filter(e => e.type === 'law_trigger').length, 1);
  // 次の自分のターンで再び発動する
  b.apply({ type: 'endTurn' });
  b.apply({ type: 'endTurn' });
  assert.equal(b.current, 0);
  assert.equal(b.magic[0].chain, 0);
  b.mana[0] = 8;
  setHand(b, 0, ['mgc_n08']);
  play(b, 'mgc_n08');
  assert.equal(b.magic[0].chain, 2);
  assert.equal(b.publicEvents.filter(e => e.type === 'law_trigger').length, 2);
});

test('phase22: 法則なしでは連鎖は通常どおり／全リーダー対象', () => {
  const plain = battle();
  setHand(plain, 0, ['mgc_n08']);
  play(plain, 'mgc_n08');
  assert.equal(plain.magic[0].chain, 1);
  // 魔法リーダー以外（絵本の旅人）でも発動する
  const b = battle({ law: 'endless-quest',
    leaders: [resolveLeader('traveler', 1),
      { leaderId: 'lost-paper-soldier', name: '迷子の紙兵', maxHp: 30,
        passive: null, active: null }] });
  setHand(b, 0, ['mgc_n08']);
  play(b, 'mgc_n08');
  assert.equal(b.magic[0].chain, 2);
  assert.equal(WORLD_LAWS['endless-quest'].name, '尽きない探求');
  assert.deepEqual(WORLD_LAWS['endless-quest'].unlock,
    { countryId: 'magic', difficulty: 'normal', condition: 'firstClear' });
});

test('phase22: 解放条件・デッキ装備・セーブ往復（旧セーブ補完）', () => {
  const p = createProfile();
  ensureProfileFields(p);
  // 通常プレイでは未解放（魔法の国Normal初回クリア未達）
  assert.deepEqual(lawUnlockStatus(p, 'endless-quest').unlocked, false);
  assert.equal(lawUnlockStatus(p, 'endless-quest').conditionMet, false);
  const deck = getSelectedSavedDeck(p, p.leaderId);
  assert.throws(() => setSavedDeckLaw(p, deck.deckId, 'endless-quest'),
    /not unlocked/);
  // おもちゃクリアでは魔法法則は解放されない（既存法則のみ）／
  // 魔法Normalクリアで一度だけ解放
  const toyProfile = createProfile();
  assert.deepEqual(unlockLawForCountryClear(toyProfile, 'toy', 'normal'),
    ['endless-play']);
  assert.ok(!toyProfile.unlockedLaws.includes('endless-quest'));
  assert.deepEqual(unlockLawForCountryClear(p, 'magic', 'normal'),
    ['endless-quest']);
  assert.deepEqual(unlockLawForCountryClear(p, 'magic', 'normal'), []);
  // Phase26 セーブ整合: 法則解放は魔法クリア・リーダー解放と同時
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl')) p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play')) p.unlockedLaws.push('endless-play');
  p.countryProgress.magic.normal.clears = 1;
  p.countryProgress.magic.normal.firstClear = true;
  if (!p.unlockedLeaders.includes('magic-girl')) p.unlockedLeaders.push('magic-girl');
  setSavedDeckLaw(p, deck.deckId, 'endless-quest');
  assert.equal(getSelectedSavedDeck(p, p.leaderId).lawId, 'endless-quest');
  const restored = deserializeProfile(serializeProfile(p));
  assert.ok(restored.unlockedLaws.includes('endless-quest'));
  assert.equal(getSelectedSavedDeck(restored, restored.leaderId).lawId,
    'endless-quest');
  // 旧セーブ（法則なし）もそのまま読める
  const old = deserializeProfile(serializeProfile(createProfile()));
  assert.deepEqual(old.unlockedLaws, []);
});

test('phase22/23: 最終ボス登録・立ち絵（覚醒前後とも2枚目）・覚醒遷移', () => {
  const e = ENEMY_MAP[MAGIC_FINALBOSS_ENEMY_ID];
  assert.ok(e);
  assert.deepEqual([e.name, e.kind, e.countryId, e.boss],
    ['天才魔法少女', 'finalboss', 'magic', null]); // Phase 24 正式名
  assert.equal(e.deck.length, 20);
  assert.equal(e.maxHp, 36); // Phase 24
  assert.ok(ENEMY_TACTICS[e.enemyId]);
  assert.ok(devEnemyList().some(x => x.enemyId === e.enemyId));
  const manifest = JSON.parse(
    readFileSync('assets/asset_manifest.json', 'utf8'));
  const boss = manifest.phase22_magic_law_boss_20261224.finalBoss;
  assert.equal(boss.variants.length, 2);
  for (const variant of ['normal', 'awakened']) {
    const file = characterAssetFile(e.enemyId, variant);
    assert.ok(file && existsSync(file), variant);
    assert.equal(sha(file),
      ASSET_MANIFEST[CHARACTER_ASSET_IDS[e.enemyId]]
        .variants[variant].sha256, variant);
    const row = boss.variants.find(v => v.variant === variant);
    assert.equal(row.sourceFile, 'image-72e491e0.png'); // 両方2枚目
    assert.equal(sha(file), row.sha256);
  }
  assert.ok(existsSync(boss.unusedSource.reference)); // 1枚目は原本保持
  // DEV戦闘で覚醒遷移（仮条件HP50%以下）と保存・復元
  const cfg = buildDevBattleConfig(createDevProfile(), e.enemyId,
    { seed: 22 });
  assert.deepEqual(cfg.enemyAwakening,
    { awakeningId: 'magic-final-boss-awakening', side: 1 });
  assert.equal(cfg.fusionSide, null);
  const b = new Battle(cfg);
  b.mulligan([]);
  assert.equal(b.enemyAwakeningState.awakened, false);
  b.hp[1] = Math.floor(b.maxHp[1] / 2);
  b._resolve();
  assert.equal(b.enemyAwakeningState.awakened, true);
  assert.ok(b.publicEvents.some(ev => ev.type === 'enemy_awakening'));
  const restored = Battle.deserialize(b.serialize());
  assert.equal(restored.enemyAwakeningState.awakened, true);
  // 改変（覚醒状態の型不正）は拒否
  const tampered = b.serialize();
  tampered.enemyAwakeningState = { awakened: 'yes' };
  assert.throws(() => Battle.deserialize(tampered),
    /enemyAwakeningState/);
});
