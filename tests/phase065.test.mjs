// Phase 06.5 好感度衣装（Rank50/100）＋オート再挑戦の攻略条件引継ぎ
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  createProfile, createRun, ensureProfileFields, selectOutfit,
  serializeCheckpoint, deserializeCheckpoint, lastDepartureOf,
  recordLastDeparture, markRunManual, availableNodes, completeBattle,
  openChest, applyEventChoice, restChoice,
} from '../src/run/run.js';
import { EVENTS } from '../src/data/run-masters.js';
import {
  addAffection, bondRewardStatus, cumulativePointsForRank,
  characterDisplayName, syncBondRewardOutfits, rollGiftDrops, buyGift,
  grantGiftCommon,
} from '../src/run/affection.js';
import { BOND_REWARD_SLOTS, GIFT_DROP_TABLE, AFFECTION_CONFIG, GIFTS } from '../src/data/affection-masters.js';
import { OUTFITS } from '../src/data/growth.js';
import { outfitAssetFile } from '../src/data/assets.js';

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

test('衣装定義: Rank50/100報酬枠・仮名provisional・素材接続', () => {
  const s50 = BOND_REWARD_SLOTS.find(s => s.rank === 50);
  const s100 = BOND_REWARD_SLOTS.find(s => s.rank === 100);
  assert.equal(s50.type, 'outfit');
  assert.equal(s50.contentId, 'doll-girl-bond50');
  assert.equal(s100.type, 'outfit');
  assert.equal(s100.contentId, 'doll-girl-bond100');
  for (const [id, rank] of [['doll-girl-bond50', 50], ['doll-girl-bond100', 100]]) {
    const o = OUTFITS.find(x => x.outfitId === id);
    assert.ok(o, id);
    assert.equal(o.bondRank, rank);
    assert.equal(o.provisional, true);
    assert.ok(['花咲くお出かけ日和', '星巡りの衣装'].includes(o.name), o.name);
    assert.match(o.unlockText, new RegExp(`Rank${rank}`));
    const file = outfitAssetFile(id);
    assert.ok(file && existsSync(new URL(`../${file}`, import.meta.url)), file);
  }
});

test('衣装解放: 未到達は選択不可、Rank50/100到達で解放・二重なし', () => {
  const p = dollProfile();
  assert.equal(bondRewardStatus(p, 'doll-girl')
    .find(s => s.rank === 50).state, 'locked');
  assert.throws(() => selectOutfit(p, 'doll-girl', 'doll-girl-bond50'),
    /not unlocked/);
  const r50 = addAffection(p, 'doll-girl',
    cumulativePointsForRank(50), 'test');
  assert.equal(r50.toRank, 50);
  // 06.6: Rank到達だけでは解放されず、第5話読了が条件
  assert.deepEqual(r50.newlyUnlockedOutfits, []);
  assert.ok(!p.unlockedOutfits.includes('doll-girl-bond50'));
  p.affectionEvents['doll-girl'].stories['doll-story-5'] = true;
  assert.deepEqual(syncBondRewardOutfits(p), ['doll-girl-bond50']);
  assert.ok(p.unlockedOutfits.includes('doll-girl-bond50'));
  assert.equal(bondRewardStatus(p, 'doll-girl')
    .find(s => s.rank === 50).state, 'viewed');
  // 追加加算で二重解放しない
  const again = addAffection(p, 'doll-girl', 10, 'test');
  assert.deepEqual(again.newlyUnlockedOutfits, []);
  assert.equal(p.unlockedOutfits
    .filter(id => id === 'doll-girl-bond50').length, 1);
  // 着用と既存衣装への切替
  selectOutfit(p, 'doll-girl', 'doll-girl-bond50');
  assert.equal(p.selectedOutfit['doll-girl'], 'doll-girl-bond50');
  selectOutfit(p, 'doll-girl', 'doll-girl-maid');
  selectOutfit(p, 'doll-girl', 'doll-girl-default');
  // Rank100
  const r100 = addAffection(p, 'doll-girl', 100000, 'test');
  assert.equal(r100.toRank, 100);
  assert.deepEqual(r100.newlyUnlockedOutfits, []);
  p.affectionEvents['doll-girl'].stories['doll-story-10'] = true;
  assert.deepEqual(syncBondRewardOutfits(p), ['doll-girl-bond100']);
  selectOutfit(p, 'doll-girl', 'doll-girl-bond100');
  assert.equal(p.selectedOutfit['doll-girl'], 'doll-girl-bond100');
  // 表示名管理維持（名付け前は本名を出さない）
  assert.equal(characterDisplayName(p, 'doll-girl'), '人形の少女');
});

test('衣装解放: 旧セーブで解放済みは維持・未読未所持は解放しない', () => {
  const p = dollProfile();
  p.affection['doll-girl'].totalPoints = cumulativePointsForRank(100);
  p.bondRewards['doll-girl'] = { 50: 'unimplemented', 100: 'unimplemented' };
  // 旧版で解放済み（所持あり）は読了前でも剥奪しない
  if (!p.unlockedOutfits.includes('doll-girl-bond50'))
    p.unlockedOutfits.push('doll-girl-bond50');
  p.unlockedOutfits = p.unlockedOutfits
    .filter(id => id !== 'doll-girl-bond100');
  assert.deepEqual(syncBondRewardOutfits(p), []);
  assert.ok(p.unlockedOutfits.includes('doll-girl-bond50'));
  assert.ok(!p.unlockedOutfits.includes('doll-girl-bond100'));
  // 第10話読了で解放
  p.affectionEvents['doll-girl'].stories['doll-story-10'] = true;
  assert.deepEqual(syncBondRewardOutfits(p), ['doll-girl-bond100']);
  assert.deepEqual(syncBondRewardOutfits(p), []);
  ensureProfileFields(p);
  assert.equal(p.unlockedOutfits
    .filter(id => id === 'doll-girl-bond50').length, 1);
});

test('衣装セーブ: 往復保持・未到達衣装の改変は拒否', () => {
  const p = dollProfile();
  addAffection(p, 'doll-girl', cumulativePointsForRank(50), 'test');
  p.affectionEvents['doll-girl'].stories['doll-story-5'] = true;
  syncBondRewardOutfits(p);
  selectOutfit(p, 'doll-girl', 'doll-girl-bond50');
  const restored = deserializeCheckpoint(serializeCheckpoint(p, null, null));
  assert.equal(restored.profile.selectedOutfit['doll-girl'],
    'doll-girl-bond50');
  assert.ok(restored.profile.unlockedOutfits.includes('doll-girl-bond50'));
  // Rank未到達なのに解放済みへ改変したセーブは拒否
  const q = dollProfile();
  q.unlockedOutfits.push('doll-girl-bond100');
  assert.throws(
    () => deserializeCheckpoint(serializeCheckpoint(q, null, null)),
    /outfit cannot be unlocked/);
});

test('再挑戦条件: 出発時に記録し途中切替で変わらない', () => {
  const p = dollProfile();
  const run = createRun(p, { seed: 12345, leaderId: 'doll-girl',
    controlMode: 'auto',
    autoSettings: { policy: 'reward', speed: 'x4', runCount: 3,
      stopOnDefeat: false,
      autoStops: { finalboss: true } } });
  const d = lastDepartureOf(p);
  assert.equal(d.controlMode, 'auto');
  assert.equal(d.country, 'toy');
  assert.equal(d.difficulty, 'normal');
  assert.equal(d.leaderId, 'doll-girl');
  assert.ok(d.deckId);
  assert.equal(d.settings.policy, 'reward');
  assert.equal(d.settings.runCount, 3);
  assert.equal(d.settings.autoStops.finalboss, true);
  // 最終ボスのみ手動へ切り替えても開始時のオートが残る
  run.control.mode = 'manual';
  markRunManual(run);
  assert.equal(lastDepartureOf(p).controlMode, 'auto');
  // セーブ往復（再読み込み）でも保持
  const restored = deserializeCheckpoint(serializeCheckpoint(p, null, null));
  assert.deepEqual(lastDepartureOf(restored.profile), d);
});

test('再挑戦条件: 明示的な手動出発が優先される', () => {
  const p = dollProfile();
  createRun(p, { seed: 1, leaderId: 'doll-girl', controlMode: 'auto' });
  assert.equal(lastDepartureOf(p).controlMode, 'auto');
  createRun(p, { seed: 2, leaderId: 'doll-girl', controlMode: 'manual' });
  assert.equal(lastDepartureOf(p).controlMode, 'manual');
});

test('再挑戦条件: 旧セーブ補完・改変拒否', () => {
  const p = dollProfile();
  delete p.auto.lastDeparture;
  ensureProfileFields(p);
  assert.equal(lastDepartureOf(p), null);
  const restored = deserializeCheckpoint(serializeCheckpoint(p, null, null));
  assert.equal(lastDepartureOf(restored.profile), null);
  // 手動クリアなしでオート出発条件を捏造したセーブは拒否
  const q = createProfile();
  ensureProfileFields(q);
  recordLastDeparture(q, { controlMode: 'auto', country: 'toy',
    difficulty: 'normal', leaderId: 'traveler', deckId: null,
    settings: {} });
  assert.throws(
    () => deserializeCheckpoint(serializeCheckpoint(q, null, null)),
    /lastDeparture auto without manual clear/);
});

test('UI構造: 再挑戦ボタン併記・確認画面・初期設定復元', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.match(app, /再挑戦する（\$\{modeLabel\}）/);
  assert.match(app, /retry-confirm/);
  assert.match(app, /現在の設定で再挑戦/);
  assert.match(app, /function restoreLastDepartureToWorld\(\)/);
  assert.match(app, /controlMode: 'auto', autoSettings: session\.settings/);
  // 境界駅へ戻る操作で自動再開しない（station遷移のみ）
  assert.match(app, /restoreLastDepartureToWorld\(\);\s*if \(!saveCheckpoint\('帰還'\)\)/); // Phase 06.7.1 保存成功前に帰還確定しない
});

// ---- Phase 06.5 追加: 贈り物入手経路＋クリア時好感度 ----
const nodeOfType065 = (run, type) => availableNodes(run).find(n => n.type === type);
function settleGeneric065(profile, run, node) {
  if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type))
    return completeBattle(profile, run, node.id,
      { winner: 'player', endHp: Math.max(1, Math.min(run.maxHp, run.hp)) });
  if (node.type === 'event') {
    const event = EVENTS.find(e => e.eventId === node.eventId);
    const choice = event.choices.find(c => c.id === 'leave' || c.id === 'watch');
    return applyEventChoice(profile, run, node.id, choice.id);
  }
  if (node.type === 'chest') return openChest(profile, run, node.id);
  if (node.type === 'rest') return restChoice(profile, run, node.id, 'heal');
  throw new Error(`cannot settle ${node.type}`);
}
function advance065(profile, run, bossType) {
  const order = ['event', 'rest', 'chest', 'battle', 'elite'];
  for (let step = 0; step < 6 && !nodeOfType065(run, bossType); step++) {
    const candidates = [...availableNodes(run)]
      .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
    if (!candidates.length) break;
    settleGeneric065(profile, run, candidates[0]);
  }
  return nodeOfType065(run, bossType);
}

test('贈り物抽選テーブル: 指定確率・複数当選・オートNのみ・加入前獲得', () => {
  assert.deepEqual(GIFT_DROP_TABLE.battleNormal,
    [{ giftId: 'gift-repair-thread', rate: 0.25, count: 1 }]);
  assert.deepEqual(GIFT_DROP_TABLE.chest,
    [{ giftId: 'gift-small-bear', rate: 0.30, count: 1 }]);
  assert.deepEqual(GIFT_DROP_TABLE.battleElite.map(e => [e.giftId, e.rate]),
    [['gift-music-box', 0.20], ['gift-star-crystal', 0.20]]);
  assert.deepEqual(GIFT_DROP_TABLE.event.map(e => [e.giftId, e.rate]),
    [['gift-red-ribbon', 0.50], ['gift-music-box', 0.20]]);
  assert.deepEqual(GIFT_DROP_TABLE.battleFinalboss,
    [{ giftId: 'gift-forgotten-memory', rate: 0.30, count: 1 }]);
  const p = createProfile(); // 人形の少女未加入でも獲得・保存可
  const elite = rollGiftDrops(p, 'battleElite', true, () => 0);
  assert.equal(elite.length, 2); // 複数当選
  assert.equal(p.giftInventory['gift-music-box'], 1);
  assert.equal(p.giftInventory['gift-star-crystal'], 1);
  assert.deepEqual(rollGiftDrops(p, 'battleElite', false, () => 0), []); // オートR不可
  assert.deepEqual(rollGiftDrops(p, 'event', false, () => 0)
    .map(d => d.giftId), ['gift-red-ribbon']); // オートNのみ
  assert.deepEqual(rollGiftDrops(p, 'battleNormal', true, () => 0.99), []);
  // 共通獲得処理（実績・ストーリー等から共用可能）
  assert.equal(grantGiftCommon(p, 'gift-red-ribbon', 2, 'achievement').ownedAfter, 3);
});

test('交換所: 指定価格・一括交換・金貨不足で無変更・回数制限なし', () => {
  const price = id => GIFTS.find(g => g.giftId === id).exchange;
  assert.deepEqual(price('gift-red-ribbon'), { currency: 'coins', price: 30 });
  assert.deepEqual(price('gift-repair-thread'), { currency: 'coins', price: 20 });
  assert.deepEqual(price('gift-star-crystal'), { currency: 'coins', price: 80 });
  const p = createProfile();
  p.coins = 200;
  const r = buyGift(p, 'gift-red-ribbon', 3);
  assert.equal(r.totalPrice, 90);
  assert.equal(r.ownedAfter, 3);
  assert.equal(p.coins, 110);
  buyGift(p, 'gift-star-crystal', 1);
  assert.equal(p.coins, 30);
  assert.throws(() => buyGift(p, 'gift-star-crystal', 1), /not enough/);
  assert.equal(p.coins, 30); // 不足時は無変更
  assert.equal(p.giftInventory['gift-star-crystal'], 1);
  p.coins = 10000;
  buyGift(p, 'gift-repair-thread', 10); // 上限なし（カード3枚と別管理）
  assert.equal(p.giftInventory['gift-repair-thread'], 10);
});

test('クリア好感度: 完全手動+50・初回特典一度のみ・二重付与なし', () => {
  assert.equal(AFFECTION_CONFIG.awards.clearManual, 50);
  assert.equal(AFFECTION_CONFIG.awards.clearAutoOrMixed, 15);
  const p = dollProfile();
  const run = createRun(p, { seed: 'gift-clear-1', leaderId: 'doll-girl' });
  const fin = advance065(p, run, 'finalboss');
  const before = p.affection['doll-girl'].totalPoints;
  const giftsBefore = p.giftInventory['gift-forgotten-memory'] || 0;
  const r = completeBattle(p, run, fin.id, { winner: 'player', endHp: 20 });
  assert.equal(r.affection.points, 50); // 最終ボス戦闘加算なし＋クリア50
  assert.equal(p.affection['doll-girl'].totalPoints, before + 50);
  assert.ok(run.affectionLog.some(a => a.clear && a.points === 50));
  // dollProfileは初回クリア済みのため初回特典は出ない
  assert.ok(!r.giftDrops.some(d => d.source === 'first-clear'));
  assert.throws(() => completeBattle(p, run, fin.id,
    { winner: 'player', endHp: 20 })); // 二重確定不可
  assert.equal(p.affection['doll-girl'].totalPoints, before + 50);
  assert.ok((p.giftInventory['gift-forgotten-memory'] || 0) >= giftsBefore);
});

test('初回手動クリア特典: 忘れられた思い出100%・一度のみ・加入前でも保存', () => {
  const p = createProfile();
  const run = createRun(p, { seed: 'gift-first-1' });
  const fin = advance065(p, run, 'finalboss');
  const r = completeBattle(p, run, fin.id, { winner: 'player', endHp: 20 });
  assert.ok(r.giftDrops.some(d => d.source === 'first-clear' &&
    d.giftId === 'gift-forgotten-memory' && d.count === 1));
  assert.ok((p.giftInventory['gift-forgotten-memory'] || 0) >= 1);
  const run2 = createRun(p, { seed: 'gift-first-2', leaderId: 'doll-girl' });
  const fin2 = advance065(p, run2, 'finalboss');
  const r2 = completeBattle(p, run2, fin2.id, { winner: 'player', endHp: 20 });
  assert.ok(!r2.giftDrops.some(d => d.source === 'first-clear'));
});

test('混合クリア+15: オート使用後は最後だけ手動でも完全手動扱いにならない', () => {
  const p = dollProfile();
  const run = createRun(p, { seed: 'gift-mixed-1', leaderId: 'doll-girl',
    controlMode: 'auto' });
  const first = availableNodes(run)[0];
  settleGeneric065(p, run, first); // オートで1マス解決
  markRunManual(run); run.control.mode = 'manual'; // 最終ボスだけ手動でも混合扱い
  const fin = advance065(p, run, 'finalboss');
  const r = completeBattle(p, run, fin.id, { winner: 'player', endHp: 20 });
  assert.equal(r.affection.points, 15);
  assert.equal(r.adventureClass, 'mixed');
});

test('報酬UI構造: 贈り物グリッド定義と交換所一括UIが存在する', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('function giftGridEl('));
  assert.ok(app.includes("gift-reward-grid"));
  assert.ok(app.includes('贈り物カテゴリ（好感度・回数制限なし）'));
  assert.ok(app.includes('gift-qty-plus-'));
});
