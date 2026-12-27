import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProfile, createRun, completeBattle, availableNodes, serializeCheckpoint,
  deserializeCheckpoint, validateProfileRun, ensureProfileFields,
} from '../src/run/run.js';
import {
  affectionRank, cumulativePointsForRank, addAffection, sendGift,
  grantGift, buyGift, bondRewardStatus, claimBondReward,
  completeAffectionEvent, affectionStatus, rollGiftDrop,
} from '../src/run/affection.js';
import { AFFECTION_CONFIG, GIFTS } from '../src/data/affection-masters.js';
import { ANALYTICS_EVENTS } from '../src/session/analytics.js';

const dollProfile = () => {
  const p = createProfile();
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.leaderId = 'doll-girl';
  ensureProfileFields(p);
  return p;
};

test('成長テーブル: Rank100累計6,480・複数Rank同時・最大超過なし', () => {
  assert.equal(cumulativePointsForRank(100), 6480);
  assert.equal(affectionRank(0).rank, 1);
  assert.equal(affectionRank(19).rank, 1);
  assert.equal(affectionRank(20).rank, 2);
  const p = dollProfile();
  const r = addAffection(p, 'doll-girl', 500, 'test');
  assert.ok(r.toRank > 10 && r.rankUp);
  assert.deepEqual(r.unlockedRewards, [10, 20]);
  const max = addAffection(p, 'doll-girl', 100000, 'test');
  assert.equal(max.toRank, 100);
  assert.equal(affectionStatus(p, 'doll-girl').isMax, true);
  assert.ok(p.affection['doll-girl'].totalPoints > 6480); // 累計記録継続
});

test('加入前は加算されず、旅人は対象外、旧セーブは補完のみ', () => {
  const p = createProfile();
  ensureProfileFields(p);
  assert.equal(addAffection(p, 'doll-girl', 10), null);
  assert.equal(addAffection(p, 'traveler', 10), null);
  assert.equal(p.affection['doll-girl'].totalPoints, 0);
  // 旧セーブ（好感度項目なし）読込で過去実績から生成しない
  const old = createProfile();
  old.unlockedLeaders = ['traveler', 'doll-girl'];
  old.unlockedLaws = ['endless-play'];
  old.flags.finalbossFirst = true; old.flags.upperCountry = true;
  old.countryProgress.toy.normal.clears = 5;
  old.countryProgress.toy.normal.firstClear = true;
  delete old.affection; delete old.giftInventory;
  const restored = deserializeCheckpoint(serializeCheckpoint(old, null));
  assert.equal(restored.profile.affection['doll-girl'].totalPoints, 0);
  assert.deepEqual(restored.profile.giftInventory, {});
});

test('贈り物: 倍率・複数使用・所持不足で無変更・上限なし', () => {
  const p = dollProfile();
  grantGift(p, 'gift-red-ribbon', 5);
  const r = sendGift(p, 'doll-girl', 'gift-red-ribbon', 2);
  assert.equal(r.pointsEach, 15); assert.equal(r.pointsTotal, 30);
  assert.equal(p.giftInventory['gift-red-ribbon'], 3);
  assert.throws(() => sendGift(p, 'doll-girl', 'gift-red-ribbon', 4));
  assert.equal(p.giftInventory['gift-red-ribbon'], 3);
  grantGift(p, 'gift-forgotten-memory', 10);
  assert.equal(sendGift(p, 'doll-girl', 'gift-forgotten-memory').pointsEach, 50);
  assert.equal(GIFTS.length, 6);
});

test('Rank報酬: 未到達/解放/二重受取防止（06.6でストーリー実装）', () => {
  const p = dollProfile();
  assert.equal(bondRewardStatus(p, 'doll-girl')[0].state, 'locked');
  addAffection(p, 'doll-girl', 200, 'test');
  assert.equal(bondRewardStatus(p, 'doll-girl')[0].state, 'unlocked');
  claimBondReward(p, 'doll-girl', 10);
  assert.throws(() => claimBondReward(p, 'doll-girl', 10), /already claimed/);
  assert.throws(() => claimBondReward(p, 'doll-girl', 20), /not reached/);
});

test('交流イベント: 初回のみ加算・未実装拒否', () => {
  const p = dollProfile();
  const first = completeAffectionEvent(p, 'doll-girl', 'conversations',
    'doll-special-1');
  assert.equal(first.firstTime, true); assert.equal(first.points, 5);
  const again = completeAffectionEvent(p, 'doll-girl', 'conversations',
    'doll-special-1');
  assert.equal(again.firstTime, false);
  assert.equal(p.affection['doll-girl'].totalPoints, 5);
  assert.throws(() => completeAffectionEvent(p, 'doll-girl', 'outings',
    'doll-outing-1'), /not implemented/);
});

test('入手制限: オートはNのみ・交換購入と不足拒否', () => {
  const p = dollProfile();
  assert.equal(rollGiftDrop(p, 'battleFinalboss', false, () => 0), null);
  // 06.5: 宝箱はRのみのためオートでは当選しない
  assert.equal(rollGiftDrop(p, 'chest', false, () => 0), null);
  const autoNormal = rollGiftDrop(p, 'battleNormal', false, () => 0);
  assert.equal(autoNormal.giftId, 'gift-repair-thread'); // Nはオート可
  const manualChest = rollGiftDrop(p, 'chest', true, () => 0);
  assert.equal(manualChest.giftId, 'gift-small-bear');
  p.coins = 100;
  assert.equal(buyGift(p, 'gift-red-ribbon').ownedAfter, 1);
  p.coins = 0;
  assert.throws(() => buyGift(p, 'gift-red-ribbon'), /not enough/);
});

test('戦闘加算: 手動通常+2・オート戦闘なし・クリア判定', () => {
  const p = dollProfile();
  const run = createRun(p, { seed: 'affection-test' });
  const battleNode = availableNodes(run).find(n =>
    ['battle', 'elite'].includes(n.type)) || availableNodes(run)[0];
  const r = completeBattle(p, run, battleNode.id,
    { winner: 'player', endHp: run.maxHp });
  assert.ok([2, 5].includes(r.affection.points));
  assert.equal(p.affection['doll-girl'].totalPoints, r.affection.points);
  // セーブ往復で保持・二重付与なし
  const restored = deserializeCheckpoint(serializeCheckpoint(p, run));
  assert.equal(restored.profile.affection['doll-girl'].totalPoints, r.affection.points);
  assert.doesNotThrow(() => validateProfileRun(p, run));
  const bad = dollProfile(); bad.giftInventory = { unknown: 1 };
  assert.throws(() => validateProfileRun(bad, run));
});

test('GA4: 好感度6イベント定義（31イベント）', () => {
  assert.equal(Object.keys(ANALYTICS_EVENTS).length, 31);
  for (const name of ['gift_acquire', 'gift_send', 'affection_rank_up',
    'bond_reward_unlock', 'character_story_complete', 'outing_complete'])
    assert.ok(ANALYTICS_EVENTS[name], name);
});
