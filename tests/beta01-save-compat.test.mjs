// Closed Beta 0.1 GA4基準版: セーブ互換性検証。
// GA4修正でセーブスキーマ・localStorageキーは変更していないことを、
// 旧beta01形式（スキーマv2 / v1相当 / Phase 03系 / Phase 02）からの
// 移行と恒久進捗の保持で確認する。
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProfile, createRun, availableNodes, buildBattleConfig,
  serializeCheckpoint, deserializeCheckpoint, writeCheckpoint, readCheckpoint,
  prepareResume, serializeProfile, deserializeProfile, grantCards,
  buySummonTickets, performSummon, acknowledgeSummonResult, generateLegacyMap,
  CHECKPOINT_KEY, OLD_PROFILE_KEY, OLD_RUN_KEY, SAVE_BACKUP_KEY,
  SAVE_SCHEMA_VERSION, GAME_VERSION_LABEL, PROFILE_VERSION, RUN_VERSION,
  PHASE033E_PROFILE_VERSION, PREV_PROFILE_VERSION, PHASE033C_PROFILE_VERSION,
  PHASE033B_PROFILE_VERSION, PHASE032_PROFILE_VERSION, PHASE03_PROFILE_VERSION,
  LEGACY_PROFILE_VERSION, LEGACY_RUN_VERSION, PREV_RUN_VERSION,
} from '../src/run/run.js';
import { LIMITED_CARD_ID } from '../src/data/run-masters.js';
import { createBattle, Battle } from '../src/engine/engine.js';
import { ANALYTICS_CONFIG } from '../src/session/analytics.js';

function storageMock(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: k => m.has(k) ? m.get(k) : null,
    setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k),
    dump: () => Object.fromEntries(m) };
}

// 恒久進捗を一通り持つプロフィール（正規API＋検証を通る直接設定）
function richProfile() {
  const p = createProfile();
  p.coins = 1000; p.materials = 456; p.memoryFragments = 7;
  grantCards(p, ['toy_u02', 'toy_u02', 'toy_u02']); // 所持3枚
  grantCards(p, [LIMITED_CARD_ID]); // 限定カード解放と同時
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.unlockedLeaders.push('doll-girl');
  p.unlockedLaws.push('endless-play');
  p.cardLevels = { neu_u01: 5, toy_u02: 3 };
  p.leaderProgress.traveler.exp = 120;
  p.leaderProgress['doll-girl'].exp = 30;
  p.countryProgress.toy.normal =
    { clears: 2, firstClear: true, eliteWins: 12, midbossWins: 2, battlesWon: 17 };
  p.constellation.toy.normal.stars = { 's1-left': true };
  p.constellation.toy.normal.counts = { 's1-left': 2 };
  p.library.encounteredEnemies.push('plush-gatekeeper');
  p.library.experiencedEvents.push('repair-shop');
  p.selectedOutfit['doll-girl'] = 'doll-girl-maid';
  p.claimedRewards.push('elite-wins-10');
  buySummonTickets(p, 10);
  performSummon(p, 'normal', 10, 42);
  acknowledgeSummonResult(p); // 召喚履歴・天井・交換ポイント確定
  p.ticketOffice.tickets.summon += 3;
  return p;
}
function assertRichKept(q, p) {
  assert.equal(q.version, PROFILE_VERSION);
  assert.equal(q.coins, p.coins);
  assert.equal(q.materials, p.materials);
  assert.equal(q.memoryFragments, 7);
  assert.equal(q.ownedCardCounts.toy_u02, 3);
  assert.deepEqual(q.cardLevels, { neu_u01: 5, toy_u02: 3 });
  assert.equal(q.leaderProgress.traveler.exp, 120);
  assert.equal(q.leaderProgress['doll-girl'].exp, 30);
  assert.deepEqual([...q.unlockedLeaders].sort(), ['doll-girl', 'traveler']);
  assert.deepEqual(q.unlockedLaws, ['endless-play']);
  assert.ok(q.unlockedCards.includes(LIMITED_CARD_ID));
  assert.deepEqual(q.deck, p.deck);
  assert.deepEqual(q.deckRoom.decks[0], p.deckRoom.decks[0]);
  assert.equal(q.deckRoom.selectedDeckIdByLeader.traveler,
    p.deckRoom.selectedDeckIdByLeader.traveler);
  assert.deepEqual(q.countryProgress.toy.normal, p.countryProgress.toy.normal);
  assert.deepEqual(q.ticketOffice.routes.unlocked, ['toy', 'magic']); // Phase26 おもちゃクリア済みは魔法も即解放
  assert.equal(q.selectedOutfit['doll-girl'], 'doll-girl-maid'); // 衣装
  assert.ok(q.unlockedOutfits.includes('doll-girl-maid'));
  assert.ok(q.library.encounteredEnemies.includes('plush-gatekeeper')); // 図鑑
  assert.ok(q.library.experiencedEvents.includes('repair-shop'));
  assert.deepEqual(q.constellation.toy.normal.stars, { 's1-left': true }); // 収集
  assert.deepEqual(q.constellation.toy.normal.counts, { 's1-left': 2 });
  const banner = q.ticketOffice.summon.banners.normal;
  assert.equal(banner.totalCount, 10); // 召喚履歴
  assert.equal(banner.history.length, 1);
  assert.equal(banner.pityCounter, p.ticketOffice.summon.banners.normal.pityCounter); // 天井
  assert.equal(q.ticketOffice.exchangePoints.normal,
    p.ticketOffice.exchangePoints.normal);
  assert.equal(q.ticketOffice.tickets.summon, p.ticketOffice.tickets.summon); // 切符
  assert.deepEqual(q.claimedRewards, ['elite-wins-10']);
}

test('save-compat: localStorageキーとスキーマv2は不変', () => {
  assert.equal(CHECKPOINT_KEY, 'storybook-phase03-checkpoint');
  assert.equal(OLD_PROFILE_KEY, 'storybook-phase02-profile');
  assert.equal(OLD_RUN_KEY, 'storybook-phase02-run');
  assert.equal(SAVE_BACKUP_KEY, 'storybook-beta-save-backup');
  assert.equal(SAVE_SCHEMA_VERSION, 2);
  assert.equal(GAME_VERSION_LABEL, 'Closed Beta 0.2');
  // 分析用キーはセーブキーと分離（同意設定はセーブに含まれない）
  for (const k of [ANALYTICS_CONFIG.consentKey, ANALYTICS_CONFIG.dedupeKey,
    ANALYTICS_CONFIG.testerNameKey])
    assert.ok(![CHECKPOINT_KEY, OLD_PROFILE_KEY, OLD_RUN_KEY].includes(k));
});

test('save-compat: 旧beta01スキーマv2チェックポイントをそのまま読める', () => {
  const p = richProfile();
  const raw = serializeCheckpoint(p, null, null,
    { savedAt: '2026-12-21T00:00:00.000Z', playSeconds: 999 });
  const data = JSON.parse(raw);
  assert.equal(data.schemaVersion, 2);
  assert.equal(data.gameVersion, 'closed-beta-0.2');
  const restored = deserializeCheckpoint(raw);
  assertRichKept(restored.profile, p);
  assert.equal(restored.playSeconds, 999);
  // 再保存しても恒久進捗が変わらない（往復安定）
  const again = deserializeCheckpoint(serializeCheckpoint(restored.profile));
  assertRichKept(again.profile, p);
});

test('save-compat: 冒険・戦闘途中チェックポイントが復元できる', () => {
  const p = richProfile();
  const r = createRun(p, { seed: 42, leaderId: 'traveler', deck: p.deck });
  const node = availableNodes(r).find(n => ['battle', 'elite'].includes(n.type))
    || r.map.layers.flat().find(n => n.type === 'battle');
  const b = createBattle(buildBattleConfig(p, r, node));
  b.apply({ type: 'mulligan', indices: [] });
  const raw = serializeCheckpoint(p, r, { nodeId: node.id, state: b.serialize() });
  const restored = deserializeCheckpoint(raw);
  assertRichKept(restored.profile, p);
  assert.equal(restored.run.seed, 42);
  assert.equal(restored.run.version, RUN_VERSION);
  assert.deepEqual(restored.run.deck, r.deck);
  assert.equal(restored.battle.nodeId, node.id);
  assert.equal(JSON.stringify(Battle.deserialize(restored.battle.state).serialize()),
    JSON.stringify(b.serialize()));
  assert.equal(prepareResume(restored.profile, restored.run, restored.battle).screen,
    'battle');
});

test('save-compat: スキーマv1相当（{profile,run}）から移行できる', () => {
  const p = richProfile();
  const r = createRun(p, { seed: 7, leaderId: 'traveler', deck: p.deck });
  const legacy = JSON.stringify({ profile: JSON.parse(serializeProfile(p)), run: r });
  const restored = deserializeCheckpoint(legacy);
  assert.equal(restored.schemaVersion, 1);
  assertRichKept(restored.profile, p);
  assert.equal(restored.run.seed, 7);
});

test('save-compat: Phase 03系プロフィール各版から移行し進捗を保持する', () => {
  for (const version of [PHASE033E_PROFILE_VERSION, PREV_PROFILE_VERSION,
    PHASE033C_PROFILE_VERSION, PHASE033B_PROFILE_VERSION,
    PHASE032_PROFILE_VERSION, PHASE03_PROFILE_VERSION]) {
    const p = richProfile();
    const data = JSON.parse(serializeProfile(p));
    data.version = version;
    if (version === PHASE03_PROFILE_VERSION) {
      delete data.constellation; delete data.library;
      delete data.deckRoom; delete data.restRoom; delete data.ticketOffice;
      delete data.ownedCardCounts;
    }
    const q = deserializeProfile(JSON.stringify(data));
    assert.equal(q.version, PROFILE_VERSION, version);
    assert.equal(q.coins, p.coins, version);
    assert.equal(q.materials, p.materials, version);
    assert.deepEqual(q.cardLevels, { neu_u01: 5, toy_u02: 3 }, version);
    assert.equal(q.leaderProgress.traveler.exp, 120, version);
    assert.deepEqual(q.deck, p.deck, version);
    // 新規項目は初期値で補完される
    assert.ok(q.constellation.toy.normal, version);
    assert.ok(q.library.countries, version);
    assert.ok(q.ticketOffice.routes.unlocked.includes('toy'), version);
    assert.ok(q.ownedCardCounts.neu_u01 >= 1, version);
  }
});

test('save-compat: Phase 02形式（旧2キー）から移行し新規項目は初期値', () => {
  const p = createProfile();
  const legacy = JSON.parse(serializeProfile(p));
  legacy.version = LEGACY_PROFILE_VERSION;
  for (const k of ['constellation', 'library', 'memoryFragments', 'cardLevels',
    'leaderProgress', 'countryProgress', 'claimedRewards', 'unlockedOutfits',
    'selectedOutfit', 'restRoom', 'ticketOffice', 'deckRoom', 'ownedCardCounts'])
    delete legacy[k];
  legacy.coins = 77; legacy.materials = 55;
  const storage = storageMock({ [OLD_PROFILE_KEY]: JSON.stringify(legacy) });
  const restored = readCheckpoint(storage);
  const q = restored.profile;
  assert.equal(q.version, PROFILE_VERSION);
  assert.equal(q.coins, 77);
  assert.equal(q.materials, 55);
  assert.deepEqual(q.deck, p.deck);
  assert.equal(q.memoryFragments, 0);
  assert.deepEqual(q.cardLevels, {});
  assert.equal(q.leaderProgress.traveler.exp, 0);
  assert.equal(q.legacyUnknown, true);
  assert.ok(q.ticketOffice.routes.unlocked.includes('toy'));
  // 旧キーは書き換えられない（原本保持）
  assert.equal(storage.getItem(OLD_PROFILE_KEY), JSON.stringify(legacy));
});

test('save-compat: 旧ラン形式（Phase 03 / Phase 02）から移行できる', () => {
  const p = richProfile();
  const r = createRun(p, { seed: 11, leaderId: 'traveler', deck: p.deck });
  const prev = structuredClone(r);
  prev.version = PREV_RUN_VERSION;
  prev.map = generateLegacyMap(11); delete prev.map.kind;
  const restoredPrev = deserializeCheckpoint(JSON.stringify({
    schemaVersion: 2, profile: JSON.parse(serializeProfile(p)), run: prev }));
  assert.equal(restoredPrev.run.version, RUN_VERSION);
  assert.equal(restoredPrev.run.map.kind, 'legacy');
  const p0 = createProfile();
  const legacyRun = createRun(p0, { seed: 11, leaderId: 'traveler', deck: p0.deck });
  legacyRun.version = LEGACY_RUN_VERSION;
  delete legacyRun.difficulty; delete legacyRun.growthSnapshot;
  delete legacyRun.pendingExchanges; delete legacyRun.prepNodeId;
  delete legacyRun.earned;
  legacyRun.map = generateLegacyMap(11); delete legacyRun.map.kind;
  const restoredLegacy = deserializeCheckpoint(JSON.stringify({
    profile: JSON.parse(serializeProfile(p0)), run: legacyRun }));
  assert.equal(restoredLegacy.run.version, RUN_VERSION);
  assert.equal(restoredLegacy.run.difficulty, 'normal');
  assert.equal(restoredLegacy.run.growthSnapshot.leaderLevel, 1);
});

test('save-compat: 移行失敗・改変・未来スキーマでは元セーブを保持する', () => {
  const p = richProfile();
  const storage = storageMock();
  writeCheckpoint(storage, p, null);
  const before = storage.getItem(CHECKPOINT_KEY);
  // 未来スキーマは拒否し、データは消えない
  const future = storageMock({ [CHECKPOINT_KEY]:
    JSON.stringify({ schemaVersion: 99, profile: p, run: null }) });
  assert.throws(() => readCheckpoint(future), /unsupported schemaVersion/);
  assert.ok(future.getItem(CHECKPOINT_KEY).includes('99'));
  // 改変（金貨だけ増やす等で整合が崩れる形）は拒否
  const tampered = JSON.parse(before);
  tampered.profile.coins = -5;
  assert.throws(() => deserializeCheckpoint(JSON.stringify(tampered)));
  // 検証失敗する保存は既存チェックポイントに触らない
  const bad = richProfile(); bad.coins = -1;
  assert.throws(() => writeCheckpoint(storage, bad, null));
  assert.equal(storage.getItem(CHECKPOINT_KEY), before);
  // 同意設定はセーブと独立に維持される
  storage.setItem(ANALYTICS_CONFIG.consentKey, 'denied');
  readCheckpoint(storage);
  assert.equal(storage.getItem(ANALYTICS_CONFIG.consentKey), 'denied');
  assert.equal(storage.getItem(CHECKPOINT_KEY), before);
});

test('save-compat: カード・リーダー・国・施設のIDは移行で変わらない', () => {
  const p = richProfile();
  const q = deserializeCheckpoint(serializeCheckpoint(p)).profile;
  assert.deepEqual(q.unlockedCards, p.unlockedCards);
  assert.deepEqual(Object.keys(q.ownedCardCounts).sort(),
    Object.keys(p.ownedCardCounts).sort());
  assert.deepEqual(Object.keys(q.leaderProgress).sort(),
    Object.keys(p.leaderProgress).sort());
  assert.deepEqual(Object.keys(q.countryProgress), ['toy', 'magic', 'moonshadow']); // Phase48
  for (const d of p.deckRoom.decks)
    assert.ok(q.deckRoom.decks.some(x => x.deckId === d.deckId));
  assert.deepEqual(q.ticketOffice.summon.banners.normal.history[0].cardIds,
    p.ticketOffice.summon.banners.normal.history[0].cardIds);
});
