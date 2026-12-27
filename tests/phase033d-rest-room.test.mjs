// Phase 03.3D 旅人の休憩室: 育成・衣装・会話・移行・検証・素材・UI定義
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  createProfile, createRun, serializeProfile, deserializeProfile,
  retreat, finishReturn, useMemoryFragments, selectOutfit,
  selectProfileLeader, grantLeaderExp, queueConversation,
  recordConversationSeen, recordLibraryEncounter,
  PROFILE_VERSION, PREV_PROFILE_VERSION,
} from '../src/run/run.js';
import {
  REST_ROOM_ASSETS, restRoomFile, assetFile, outfitAssetFile,
  ASSET_MANIFEST_VERSION,
} from '../src/data/assets.js';
import {
  REST_ROOM_DEFS, REST_ROOM_FURNITURE, REST_ROOM_PROPS, CONVERSATIONS,
} from '../src/data/rest-room.js';
import {
  planMemoryUse, pickConversation, eligibleTriggers,
  nextLeaderGrowthLevel, leaderGrowthDiff,
} from '../src/ui/rest-room.js';
import {
  resolveLeader, leaderLevelFromExp, LEADER_MAX_EXP, OUTFITS,
} from '../src/data/growth.js';

const sha = f => createHash('sha256')
  .update(readFileSync(new URL(`../${f}`, import.meta.url))).digest('hex');
const unlockDoll = p => {
  p.unlockedLeaders.push('doll-girl');
  p.unlockedLaws.push('endless-play');
  p.flags.finalbossFirst = true;
  p.flags.upperCountry = true;
  recordLibraryEncounter(p, 'forgotten-doll-girl');
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  selectProfileLeader(p, 'traveler');
};

test('初期状態: 休憩室状態・仮衣装解放・通常衣装選択', () => {
  const p = createProfile();
  assert.equal(p.version, 'phase061-profile-1.0'); // Phase 06.1で更新
  assert.deepEqual(p.restRoom.conversation,
    { seen: [], lastLineId: null, pending: [] });
  assert.ok(p.unlockedOutfits.includes('doll-girl-maid'));
  assert.equal(p.selectedOutfit['doll-girl'], 'doll-girl-default');
  const maid = OUTFITS.find(o => o.outfitId === 'doll-girl-maid');
  assert.equal(maid.provisional, true);
  assert.match(maid.name, /仮/);
  assert.match(maid.unlockText, /未確定/);
  assert.equal(outfitAssetFile('doll-girl-maid'),
    'assets/characters/doll_girl_maid_v1.png');
  assert.equal(outfitAssetFile('doll-girl-hard'),
    'assets/characters/doll_girl_hard_v1.png'); // Phase 44 Hard報酬衣装
  assert.equal(outfitAssetFile('doll-girl-default'),
    'assets/characters/toy_doll_girl_v2.png'); // 初期衣装は保持
});

test('育成プレビュー: 1個/個数/目標Lv/最大が既存成長テーブルと一致し無消費', () => {
  const p = createProfile();
  p.memoryFragments = 100;
  const before = structuredClone(p);
  const one = planMemoryUse({ leaderId: 'traveler', exp: 0,
    fragments: 100, mode: 'one' });
  assert.equal(one.count, 1);
  assert.equal(one.expGain, 10);
  assert.equal(one.toLevel, 1); // Lv2はEXP20必要
  assert.equal(one.remaining, 99);
  const count = planMemoryUse({ leaderId: 'traveler', exp: 0,
    fragments: 100, mode: 'count', count: 5 });
  assert.equal(count.expGain, 50);
  assert.equal(count.toLevel, leaderLevelFromExp(50));
  const target = planMemoryUse({ leaderId: 'traveler', exp: 0,
    fragments: 100, mode: 'target', targetLevel: 10 });
  assert.equal(target.toLevel, 10);
  assert.equal(target.count, 44); // Lv10まで合計EXP440
  assert.equal(target.after.maxHp, resolveLeader('traveler', 10).maxHp);
  assert.ok(target.diffs.some(d => d.includes('最大HP')));
  assert.deepEqual(target.milestones, [10]);
  const max = planMemoryUse({ leaderId: 'traveler', exp: 0,
    fragments: 3, mode: 'max' });
  assert.equal(max.count, 3); // 所持範囲まで
  assert.deepEqual(p, before); // プレビューは無消費・無変更
});

test('育成プレビュー: 最大Lv超過は消費せず余剰EXPを明示・素材不足と最大Lv拒否', () => {
  const nearMax = LEADER_MAX_EXP - 5;
  const plan = planMemoryUse({ leaderId: 'traveler', exp: nearMax,
    fragments: 100, mode: 'count', count: 10 });
  assert.equal(plan.count, 1); // 必要分へ切り上げ
  assert.equal(plan.capped, true);
  assert.equal(plan.expGain, 5);
  assert.equal(plan.wastedExp, 5);
  assert.equal(plan.toLevel, 30);
  const poor = planMemoryUse({ leaderId: 'traveler', exp: 0,
    fragments: 2, mode: 'count', count: 5 });
  assert.equal(poor.ok, false);
  assert.equal(poor.reason, 'not-enough-fragments');
  const maxed = planMemoryUse({ leaderId: 'traveler', exp: LEADER_MAX_EXP,
    fragments: 100, mode: 'one' });
  assert.equal(maxed.ok, false);
  assert.equal(maxed.reason, 'max-level');
  // 実行側も最大Lv・素材不足を拒否し無変更
  const p = createProfile();
  p.memoryFragments = 1;
  assert.throws(() => useMemoryFragments(p, 'traveler', 5), /not enough/);
  assert.equal(p.memoryFragments, 1);
  p.leaderProgress.traveler.exp = LEADER_MAX_EXP;
  assert.throws(() => useMemoryFragments(p, 'traveler', 1), /max level/);
  assert.equal(p.memoryFragments, 1);
});

test('育成実行: プレビューどおり消費され二重消費しない', () => {
  const p = createProfile();
  p.memoryFragments = 50;
  const plan = planMemoryUse({ leaderId: 'traveler', exp: 0,
    fragments: 50, mode: 'target', targetLevel: 5 });
  const r = useMemoryFragments(p, 'traveler', plan.count);
  assert.equal(r.consumed, plan.count);
  assert.equal(p.memoryFragments, 50 - plan.count);
  assert.equal(p.leaderProgress.traveler.exp, plan.expGain);
  assert.equal(r.afterLevel, 5);
  // 同じ計画を再実行しても素材は計画分だけ減る（UI側はbusyで連打防止）
  const r2 = useMemoryFragments(p, 'traveler', 1);
  assert.equal(r2.consumed, 1);
  assert.equal(p.memoryFragments, 49 - plan.count);
});

test('次の性能成長Lv: 性能不変Lvでは偽表示せず到達点を明示', () => {
  // 旅人: Lv1→2はHP+1で成長、Lv2→3は不変、Lv4で回復量が増える
  assert.equal(nextLeaderGrowthLevel('traveler', 1), 2);
  assert.equal(nextLeaderGrowthLevel('traveler', 2), 4);
  assert.deepEqual(leaderGrowthDiff('traveler', 2, 3), []);
  assert.ok(leaderGrowthDiff('traveler', 2, 4).length > 0);
  assert.equal(nextLeaderGrowthLevel('traveler', 30), null);
  const plan = planMemoryUse({ leaderId: 'traveler', exp: 20,
    fragments: 10, mode: 'one' });
  assert.equal(plan.nextGrowthLevel, 4);
});

test('衣装: 仮衣装の選択・未解放拒否・性能不変・会話キュー', () => {
  const p = createProfile();
  unlockDoll(p);
  const before = resolveLeader('doll-girl', 1);
  const r = selectOutfit(p, 'doll-girl', 'doll-girl-maid');
  assert.equal(r.changed, true);
  assert.equal(p.selectedOutfit['doll-girl'], 'doll-girl-maid');
  assert.deepEqual(resolveLeader('doll-girl', 1), before); // 性能不変
  assert.ok(p.restRoom.conversation.pending.some(
    e => e.trigger === 'outfit-change' && e.leaderId === 'doll-girl'));
  assert.throws(() => selectOutfit(p, 'doll-girl', 'doll-girl-hard'),
    /not unlocked/);
  assert.throws(() => selectOutfit(p, 'traveler', 'doll-girl-maid'),
    /not for/);
  // 同じ衣装の再選択では会話を積み直さない
  recordConversationSeen(p, 'doll-outfit-change-1');
  selectOutfit(p, 'doll-girl', 'doll-girl-maid');
  assert.equal(p.restRoom.conversation.pending.length, 0);
});

test('会話: pending優先・未閲覧特殊・通常の順で選び連続を避ける', () => {
  const p = createProfile();
  // 通常会話（連続回避）
  const first = pickConversation(p, 'traveler', 0);
  assert.equal(first.trigger, 'normal');
  recordConversationSeen(p, first.line.lineId);
  const second = pickConversation(p, 'traveler', 0);
  assert.notEqual(second.line.lineId, first.line.lineId);
  // pending（敗北帰還）が通常より優先される
  queueConversation(p, 'return-defeat', 'traveler');
  const pending = pickConversation(p, 'traveler', 0);
  assert.equal(pending.trigger, 'return-defeat');
  assert.equal(pending.fromPending, true);
  recordConversationSeen(p, pending.line.lineId);
  assert.equal(p.restRoom.conversation.pending.length, 0);
  // 状態から判定できる特殊会話（解放・攻略・Lv10）
  unlockDoll(p);
  const triggers = eligibleTriggers(p, 'doll-girl');
  assert.ok(triggers.has('leader-unlocked'));
  assert.ok(triggers.has('country-clear'));
  const special = pickConversation(p, 'doll-girl', 0);
  assert.equal(special.trigger, 'leader-unlocked');
  p.leaderProgress.traveler.exp = 440; // Lv10
  assert.ok(eligibleTriggers(p, 'traveler').has('level-milestone'));
  // 全台詞が仮台詞として明示されている
  assert.ok(CONVERSATIONS.every(c => c.provisional));
});

test('会話キュー: 成長段階・帰還で積まれ重複しない', () => {
  const p = createProfile();
  grantLeaderExp(p, null, 'traveler', 440, 'test'); // Lv10到達
  assert.ok(p.restRoom.conversation.pending.some(
    e => e.trigger === 'level-milestone'));
  queueConversation(p, 'level-milestone', 'traveler');
  assert.equal(p.restRoom.conversation.pending
    .filter(e => e.trigger === 'level-milestone').length, 1);
  // 撤退帰還で敗北側会話が積まれる
  const run = createRun(p, { seed: 7 });
  retreat(run);
  finishReturn(p, run);
  assert.ok(p.restRoom.conversation.pending.some(
    e => e.trigger === 'return-defeat' && e.leaderId === 'traveler'));
  // 二重の帰還確定では積み直さない
  finishReturn(p, run);
  assert.equal(p.restRoom.conversation.pending
    .filter(e => e.trigger === 'return-defeat').length, 1);
});

test('旧セーブ移行: 03.3Cから育成・衣装・デッキ・星座を保持し休憩室を追加', () => {
  const p = createProfile();
  unlockDoll(p);
  p.memoryFragments = 12;
  p.leaderProgress.traveler.exp = 100;
  p.coins = 345;
  const data = JSON.parse(serializeProfile(p));
  // 03.3C形式へ戻す（休憩室なし・仮衣装未解放）
  data.version = PREV_PROFILE_VERSION;
  delete data.restRoom;
  data.unlockedOutfits = data.unlockedOutfits
    .filter(id => id !== 'doll-girl-maid');
  const migrated = deserializeProfile(JSON.stringify(data));
  assert.equal(migrated.version, PROFILE_VERSION);
  assert.equal(migrated.memoryFragments, 12);
  assert.equal(migrated.leaderProgress.traveler.exp, 100);
  assert.equal(migrated.coins, 345);
  assert.ok(migrated.unlockedOutfits.includes('doll-girl-maid'));
  assert.deepEqual(migrated.restRoom.conversation.seen, []);
  assert.deepEqual(migrated.deck, p.deck);
  assert.deepEqual(migrated.constellation, p.constellation);
  // 再読み込みで復元（衣装選択・会話記録含む）
  selectOutfit(migrated, 'doll-girl', 'doll-girl-maid');
  recordConversationSeen(migrated, 'doll-normal-1');
  const restored = deserializeProfile(serializeProfile(migrated));
  assert.equal(restored.selectedOutfit['doll-girl'], 'doll-girl-maid');
  assert.deepEqual(restored.restRoom.conversation.seen, ['doll-normal-1']);
  assert.equal(restored.restRoom.conversation.lastLineId, 'doll-normal-1');
});

test('改変セーブ拒否: 会話記録・キュー・衣装の不正を弾く', () => {
  const base = () => JSON.parse(serializeProfile(createProfile()));
  const badSeen = base();
  badSeen.restRoom.conversation.seen = ['unknown-line'];
  assert.throws(() => deserializeProfile(JSON.stringify(badSeen)),
    /invalid profile/);
  const badPending = base();
  badPending.restRoom.conversation.pending =
    [{ trigger: 'leader-unlocked', leaderId: 'doll-girl' }]; // 未解放
  assert.throws(() => deserializeProfile(JSON.stringify(badPending)),
    /invalid profile/);
  const dupPending = base();
  dupPending.restRoom.conversation.pending = [
    { trigger: 'return-clear', leaderId: 'traveler' },
    { trigger: 'return-clear', leaderId: 'traveler' }];
  assert.throws(() => deserializeProfile(JSON.stringify(dupPending)),
    /invalid profile/);
  const badOutfit = base();
  badOutfit.unlockedOutfits.push('doll-girl-hard'); // Hardクリア記録なしで解放不可
  assert.throws(() => deserializeProfile(JSON.stringify(badOutfit)),
    /invalid profile/);
  const noMaid = base();
  noMaid.unlockedOutfits = noMaid.unlockedOutfits
    .filter(id => id !== 'doll-girl-maid');
  assert.throws(() => deserializeProfile(JSON.stringify(noMaid)),
    /invalid profile/);
  const noRoom = base();
  delete noRoom.restRoom;
  assert.throws(() => deserializeProfile(JSON.stringify(noRoom)),
    /invalid profile/);
});

test('休憩室素材12点が登録されSHA一致・原本保持（メイド衣装はprovisional）', () => {
  assert.equal(ASSET_MANIFEST_VERSION, 'phase03-assets-3.9-finalboss-awakening');
  assert.equal(assetFile('bg.traveler-room'),
    'assets/backgrounds/traveler_room_v1.png');
  assert.equal(sha('assets/backgrounds/traveler_room_v1.png'),
    '0ec9c4f8ffc601bcfae006b9914ddb38356ce882470221b169c842b2f35ad756');
  const ids = ['item.memory-fragment', 'room.memory-chest',
    'room.costume-frame', 'room.traveler.suitcase', 'room.traveler.lantern',
    'room.traveler.compass', 'room.traveler.journal', 'room.doll.bear',
    'room.doll.doll', 'room.doll.toybox', 'room.doll.ribbon'];
  for (const id of ids) {
    const asset = REST_ROOM_ASSETS[id];
    assert.equal(asset.status, 'approved', id);
    assert.equal(restRoomFile(id), asset.file);
    assert.ok(existsSync(new URL(`../${asset.file}`, import.meta.url)), id);
    assert.equal(sha(asset.file), asset.sha256, id);
  }
  assert.equal(sha('assets/characters/doll_girl_maid_v1.png'),
    'bf79912dc65524312500e11c760a214756601334d5b326c1ca8ca9d683c9c94f');
  // 原本保持
  for (const f of ['assets/cards/reference/rest_room_sheet_20261221.png',
      'assets/cards/reference/rest_room_props_sheet_20261221.jpg',
      'assets/characters/source/doll_girl_maid_source_20261221.png'])
    assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), f);
});

test('配置定義: 家具4領域・固有小物が操作を妨げない配置', () => {
  assert.equal(REST_ROOM_DEFS.stage.width, 1672);
  assert.equal(REST_ROOM_DEFS.stage.height, 941);
  assert.deepEqual(REST_ROOM_FURNITURE.map(f => f.id),
    ['bed', 'chest', 'closet', 'mirror']);
  for (const leaderId of ['traveler', 'doll-girl']) {
    assert.equal(REST_ROOM_PROPS[leaderId].length, 4);
    for (const prop of REST_ROOM_PROPS[leaderId]) {
      assert.ok(REST_ROOM_ASSETS[prop.assetId], prop.assetId);
      // クローゼット（66%〜）・鏡（82%〜）の操作領域に大きく被らない
      assert.ok(prop.left + prop.width / 2 < 76, prop.assetId);
    }
  }
});

test('UI文字列: 休憩室・育成・衣装・鑑賞・会話が存在する', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  for (const needle of ['rest-room-stage', 'rest-furniture-',
      'rest-memory-chest', 'rest-leader-standee', 'rest-conversation',
      'rest-growth-panel', 'rest-costume-panel', 'rest-appreciate',
      'outfit-confirm', 'outfit-cancel', 'memory-use', 'leader-select',
      'back-station', '仮台詞', '試着中', '性能に影響しません'])
    assert.ok(app.includes(needle), needle);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('Phase 03.3D'));
  assert.ok(html.includes('rest-room-stage'));
});
