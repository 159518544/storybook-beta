// Phase 09 切符ポスト共通施設＋ピンクの切符＋「贈り物の庭」クエスト。
// 共通基盤（データ定義拡張・切符所持/購入/消費・報酬一体確定・
// 二重付与防止・保存失敗時保留/再保存・セーブ互換）を検証する。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  QUEST_CONFIG, QUEST_TICKETS, QUESTS, questDef, questDifficultyDef,
  implementedQuests, expandQuestEnemyDeck, validateQuestMasters,
} from '../src/data/quest-masters.js';
import { SPECIAL_TICKETS } from '../src/data/ticket-office.js';
import { CARD_MAP } from '../src/data/cards.js';
import { GIFT_MAP } from '../src/data/affection-masters.js';
import {
  createProfile, serializeProfile, deserializeProfile,
  ensureTicketPost, purchaseQuestTicket, questTicketCount,
  questChallengeStatus, settleQuestBattle, buildQuestBattleConfig,
  getSelectedSavedDeck,
} from '../src/run/run.js';
import { createBattle } from '../src/engine/engine.js';
import { commitTransaction } from '../src/session/commit.js';
import { ANALYTICS_EVENTS, sanitizeParams } from '../src/session/analytics.js';
import {
  TICKET_POST_ASSETS, ticketPostFile, ticketOfficeFile,
  characterAssetFile, assetInventory,
} from '../src/data/assets.js';

const sha = file => createHash('sha256')
  .update(readFileSync(new URL(`../${file}`, import.meta.url))).digest('hex');
const win = (p, processId, extra = {}) => settleQuestBattle(p, {
  questId: 'gift-garden', difficultyId: 'normal', outcome: 'win',
  processId, ...extra,
});

test('データ定義: ピンクの切符＋贈り物の庭のみ実装・Hard/Expertなし', () => {
  const v = validateQuestMasters({ cardMap: CARD_MAP, giftMap: GIFT_MAP });
  assert.deepEqual(v, { ok: true, errors: [] });
  assert.deepEqual(implementedQuests().map(q => q.questId), ['gift-garden']);
  const quest = questDef('gift-garden');
  assert.deepEqual(quest.difficulties.map(d => d.difficultyId), ['normal']);
  const pink = QUEST_TICKETS.find(t => t.ticketId === 'pink');
  assert.equal(pink.implemented, true);
  // Phase 09.2: 正式価格金貨30に統一（仮価格でない）
  assert.equal(pink.provisional, false);
  assert.equal(pink.priceGold, 30);
  // 切符売り場「特別切符」: ピンク実装済み＋既存5種未実装
  assert.equal(SPECIAL_TICKETS.length, 6);
  assert.equal(SPECIAL_TICKETS[0].ticketId, 'pink');
  assert.equal(SPECIAL_TICKETS[0].implemented, true);
  assert.deepEqual(
    SPECIAL_TICKETS.slice(1).map(t => [t.ticketId, t.implemented]),
    [['gold', false], ['curse', false], ['phantom', false],
     ['reverse', false], ['trial', false]]);
});

test('敵編成: 既存カード20枚・RはLv5・SRはLv1・NはLv1・HP18', () => {
  const d = questDifficultyDef(questDef('gift-garden'), 'normal');
  assert.equal(d.enemy.enemyId, 'garden-keeper');
  assert.equal(d.enemy.name, '花園の管理人');
  assert.equal(d.enemy.maxHp, 18);
  assert.equal(d.ticketCostPerWin, 1);
  const { deck, deckLevels } = expandQuestEnemyDeck(d.enemy);
  assert.equal(deck.length, 20);
  deck.forEach((cardId, i) => {
    const card = CARD_MAP[cardId];
    assert.ok(card && !card.token, cardId);
    if (card.rarity === 'R') assert.equal(deckLevels[i], 5, cardId);
    else if (card.rarity === 'SR') assert.equal(deckLevels[i], 1, cardId);
    else if (card.rarity === 'N') assert.equal(deckLevels[i], 1, cardId);
    else assert.fail(`unexpected rarity ${card.rarity}: ${cardId}`);
  });
  const counts = {};
  for (const id of deck) counts[id] = (counts[id] || 0) + 1;
  assert.ok(Object.values(counts).every(n => n <= 3));
});

test('抽選テーブル: 合計100・手動は6種・オートはNのみ', () => {
  const reward = questDifficultyDef(questDef('gift-garden'), 'normal').reward;
  assert.equal(reward.type, 'gift');
  assert.equal(reward.count, 3);
  assert.equal(reward.tables.manual.length, 6);
  for (const mode of ['manual', 'auto'])
    assert.equal(reward.tables[mode].reduce((s, e) => s + e.weight, 0), 100);
  assert.ok(reward.tables.auto.every(
    e => GIFT_MAP[e.giftId].rarity === 'N'));
  assert.deepEqual(
    reward.tables.manual.map(e => e.giftId).sort(),
    Object.keys(GIFT_MAP).sort());
});

test('初期配布: 新規3枚・ensure冪等・二重配布なし', () => {
  const p = createProfile();
  assert.equal(questTicketCount(p, 'pink'), 3);
  ensureTicketPost(p);
  ensureTicketPost(p);
  assert.equal(questTicketCount(p, 'pink'), 3);
  assert.equal(p.ticketPost.initialGrantClaimed.pink, true);
});

test('購入共通基盤: 金貨消費と所持数増加・不足時は無変更', () => {
  const p = createProfile();
  p.coins = 200;
  const price = QUEST_TICKETS[0].priceGold;
  const r = purchaseQuestTicket(p, 'pink');
  assert.equal(r.priceGold, price);
  assert.equal(r.count, 4);
  assert.equal(p.coins, 200 - price);
  // 切符売り場側の正本と同一
  assert.equal(p.ticketOffice.tickets.special.pink, 4);
  p.coins = price - 1;
  assert.throws(() => purchaseQuestTicket(p, 'pink'), /not enough coins/);
  assert.equal(questTicketCount(p, 'pink'), 4);
  assert.equal(p.coins, price - 1);
  assert.throws(() => purchaseQuestTicket(p, 'gold'),
    /unknown quest ticket/);
});

test('勝利確定: 切符1枚消費＋贈り物×3を一体付与・統計整合', () => {
  const p = createProfile();
  const before = { ...p.giftInventory };
  const r = win(p, 'p09-win-1');
  assert.equal(r.duplicate, false);
  assert.equal(r.ticketsSpent, 1);
  assert.equal(r.giftTotal, 3);
  assert.equal(r.ticketCountAfter, 2);
  assert.equal(questTicketCount(p, 'pink'), 2);
  const gained = Object.entries(p.giftInventory)
    .reduce((s, [id, n]) => s + n - (before[id] || 0), 0);
  assert.equal(gained, 3);
  const stats = p.ticketPost.stats['gift-garden'].normal;
  assert.deepEqual(stats, { attempts: 1, wins: 1, losses: 0, draws: 0,
    retreats: 0, ticketsSpent: 1, giftsGranted: 3 });
});

test('二重付与防止: 同一processIdの再確定は無変更', () => {
  const p = createProfile();
  win(p, 'p09-dup');
  const snapshot = JSON.stringify(p);
  const r = win(p, 'p09-dup');
  assert.equal(r.duplicate, true);
  assert.equal(r.ticketsSpent, 0);
  assert.equal(r.giftTotal, 0);
  assert.equal(JSON.stringify(p), snapshot);
});

test('敗北・引き分け・撤退: 切符消費なし・報酬なし・統計のみ', () => {
  const p = createProfile();
  for (const [i, outcome] of ['lose', 'draw', 'retreat'].entries()) {
    const r = settleQuestBattle(p, {
      questId: 'gift-garden', difficultyId: 'normal', outcome,
      processId: `p09-${outcome}-${i}`,
    });
    assert.equal(r.ticketsSpent, 0);
    assert.equal(r.giftTotal, 0);
  }
  assert.equal(questTicketCount(p, 'pink'), 3);
  assert.deepEqual(p.giftInventory, {});
  const stats = p.ticketPost.stats['gift-garden'].normal;
  assert.equal(stats.attempts, 3);
  assert.equal(stats.losses + stats.draws + stats.retreats, 3);
});

test('連続周回: 勝利が続く限り消費・付与、切符不足で勝利確定不可', () => {
  const p = createProfile(); // 初期配布3枚
  for (let i = 1; i <= 3; i++) win(p, `p09-loop-${i}`);
  assert.equal(questTicketCount(p, 'pink'), 0);
  const stats = p.ticketPost.stats['gift-garden'].normal;
  assert.equal(stats.wins, 3);
  assert.equal(stats.ticketsSpent, 3);
  assert.equal(stats.giftsGranted, 9);
  const status = questChallengeStatus(p, 'gift-garden', 'normal');
  assert.equal(status.canChallenge, false);
  assert.equal(status.shortage, 1);
  assert.throws(() => win(p, 'p09-loop-4'), /not enough/);
  assert.equal(p.ticketPost.stats['gift-garden'].normal.wins, 3);
});

test('オート勝利はNのみ・手動はR/SR抽選可（決定的抽選）', () => {
  const p = createProfile();
  p.ticketOffice.tickets.special.pink = 100;
  for (let i = 0; i < 30; i++) {
    const r = win(p, `p09-auto-${i}`, { usedAuto: true });
    assert.ok(r.gifts.every(g => g.rarity === 'N'), JSON.stringify(r.gifts));
  }
  const rarities = new Set();
  for (let i = 0; i < 60; i++) {
    const r = win(p, `p09-manual-${i}`);
    for (const g of r.gifts) rarities.add(g.rarity);
  }
  assert.ok(rarities.has('R'));
  // 同一processIdからは同一抽選（再抽選なしの根拠）
  const p2 = createProfile();
  const a = win(p2, 'p09-fixed');
  const p3 = createProfile();
  const b = win(p3, 'p09-fixed');
  assert.deepEqual(a.gifts, b.gifts);
});

test('保存失敗時保留・再保存: 候補保持で再抽選・二重付与なし（stop型）', () => {
  const p = createProfile();
  let applyCount = 0, saveCount = 0, result = null;
  const key = 'commit:クエスト結果確定-test';
  const first = commitTransaction(key, {
    kind: 'stop', processId: 'p09-save-1',
    apply: () => {
      applyCount++;
      result = win(p, 'p09-save-1');
      return result;
    },
    save: () => { saveCount++; return saveCount >= 2; }, // 初回失敗
  });
  assert.equal(first.ok, false);
  assert.equal(first.pending, true);
  assert.equal(first.stopped, true);
  const giftsAfterFirst = JSON.stringify(p.giftInventory);
  const retried = first.retry();
  assert.equal(retried.ok, true);
  assert.equal(applyCount, 1); // apply再実行なし＝再抽選なし
  assert.equal(JSON.stringify(p.giftInventory), giftsAfterFirst);
  assert.equal(questTicketCount(p, 'pink'), 2); // 消費は1回だけ
  // 確定済みprocessIdの再実行は冪等
  const again = commitTransaction(key, {
    kind: 'stop', processId: 'p09-save-1',
    apply: () => { applyCount++; return null; },
    save: () => true,
  });
  assert.equal(again.duplicate, true);
  assert.equal(applyCount, 1);
});

test('セーブ互換: 往復・旧セーブ移行で初期配布・既存値保持', () => {
  const p = createProfile();
  p.coins = 123;
  win(p, 'p09-save-roundtrip');
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(restored.coins, 123);
  assert.equal(questTicketCount(restored, 'pink'), 2);
  assert.equal(restored.ticketPost.stats['gift-garden'].normal.wins, 1);
  // Phase 08形式（ticketPostなし・special.pinkなし）からの移行
  const old = JSON.parse(serializeProfile(createProfile()));
  delete old.ticketPost;
  delete old.ticketOffice.tickets.special.pink;
  old.coins = 77;
  const migrated = deserializeProfile(JSON.stringify(old));
  assert.equal(migrated.coins, 77);
  assert.equal(questTicketCount(migrated, 'pink'), 3); // 初期配布
  assert.equal(migrated.ticketOffice.tickets.special.gold, 0);
  // 移行後にもう一度往復しても二重配布しない
  const again = deserializeProfile(serializeProfile(migrated));
  assert.equal(questTicketCount(again, 'pink'), 3);
});

test('改変セーブ拒否: 統計不整合・処理ID重複・未知クエスト', () => {
  const base = () => {
    const p = createProfile();
    win(p, 'p09-tamper');
    return JSON.parse(serializeProfile(p));
  };
  const tamperedStats = base();
  tamperedStats.ticketPost.stats['gift-garden'].normal.giftsGranted = 99;
  assert.throws(
    () => deserializeProfile(JSON.stringify(tamperedStats)), /invalid profile/);
  const dupIds = base();
  dupIds.ticketPost.settledProcessIds.push('p09-tamper');
  assert.throws(
    () => deserializeProfile(JSON.stringify(dupIds)), /invalid profile/);
  const unknownQuest = base();
  unknownQuest.ticketPost.stats['unknown-quest'] = { normal: {
    attempts: 0, wins: 0, losses: 0, draws: 0, retreats: 0,
    ticketsSpent: 0, giftsGranted: 0 } };
  assert.throws(
    () => deserializeProfile(JSON.stringify(unknownQuest)), /invalid profile/);
  const negative = base();
  negative.ticketOffice.tickets.special.pink = -1;
  assert.throws(
    () => deserializeProfile(JSON.stringify(negative)), /invalid profile/);
});

test('データ定義拡張性: ダミークエスト追加で共通処理が動く', () => {
  const dummyQuests = [...QUESTS, {
    questId: 'dummy-quest', name: 'ダミー', ticketId: 'pink',
    implemented: true, backgroundAssetId: 'quest.gift-garden.bg',
    description: '', difficulties: [{
      difficultyId: 'normal', name: 'Normal', implemented: true,
      ticketCostPerWin: 2,
      enemy: questDifficultyDef(questDef('gift-garden'), 'normal').enemy,
      reward: { type: 'gift', count: 2, tables: {
        manual: [{ giftId: 'gift-red-ribbon', weight: 100 }],
        auto: [{ giftId: 'gift-repair-thread', weight: 100 }] } },
    }],
  }];
  const v = validateQuestMasters({
    quests: dummyQuests, cardMap: CARD_MAP, giftMap: GIFT_MAP });
  assert.deepEqual(v, { ok: true, errors: [] });
  const p = createProfile();
  const r = settleQuestBattle(p, {
    questId: 'dummy-quest', difficultyId: 'normal', outcome: 'win',
    processId: 'p09-dummy', quests: dummyQuests,
  });
  assert.equal(r.ticketsSpent, 2);
  assert.equal(r.giftTotal, 2);
  assert.equal(questTicketCount(p, 'pink'), 1);
});

test('クエスト戦闘config: 既存エンジン共通・25対20・人形合成なし', () => {
  const p = createProfile();
  const deck = getSelectedSavedDeck(p, 'traveler');
  const deckCards = Object.entries(deck.cards)
    .flatMap(([id, n]) => Array(n).fill(id));
  const config = buildQuestBattleConfig(p, {
    questId: 'gift-garden', difficultyId: 'normal', leaderId: 'traveler',
    deckCards, lawId: deck.lawId ?? null, seed: 909,
  });
  assert.equal(config.decks[0].length, 25);
  assert.equal(config.decks[1].length, 20);
  assert.equal(config.deckLevels[1].length, 20);
  assert.equal(config.fusionSide, null);
  assert.equal(config.boss, null);
  assert.equal(config.leaders[1].name, '花園の管理人');
  assert.equal(config.maxHp[1], 18);
  const battle = createBattle(config);
  battle.apply({ type: 'mulligan', indices: [] });
  assert.equal(battle.phase, 'battle');
});

test('素材: provisional登録・SHA一致・原本保持', () => {
  for (const [id, asset] of Object.entries(TICKET_POST_ASSETS)) {
    assert.equal(asset.status, 'provisional', id);
    assert.ok(existsSync(new URL(`../${asset.file}`, import.meta.url)), id);
    assert.equal(sha(asset.file), asset.sha256, id);
    assert.equal(ticketPostFile(id), asset.file);
  }
  assert.equal(ticketOfficeFile('ticket.pink'),
    'assets/ticket-post/ticket_pink.webp');
  assert.equal(characterAssetFile('garden-keeper'),
    'assets/ticket-post/garden_keeper.webp');
  for (const ref of [
    'ticket_post_source_20261223.png', 'ticket_pink_source_20261223.png',
    'gift_garden_bg_source_20261223.png',
    'garden_keeper_source_20261223.jpg', 'station_layout_mock_20261223.png',
    'quest_flow_mock_20261223.png', 'quest_prep_mock_20261223.png',
    'quest_select_mock_20261223.jpg', 'quest_result_mock_20261223.jpg',
    'special_tickets_mock_20261223.png'])
    assert.ok(existsSync(new URL(
      `../assets/ticket-post/reference/${ref}`, import.meta.url)), ref);
  const inventory = assetInventory();
  assert.ok(inventory.some(r => r.assetId === 'facility.ticket-post' &&
    r.status === 'provisional'));
});

test('UI文字列: 切符ポスト・導線・特別切符説明・Hard/Expert非表示', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  for (const text of [
    '切符ポスト', '贈り物の庭', '勝利時のみ', '出発準備', '挑戦する',
    '敗北時は切符を消費せず、周回を終了します。', '同じ条件で再挑戦',
    'gift-quest-link', 'station-ticket-post', 'quest-ticket-count',
    '贈り物の庭への切符', 'ピンクの切符は切符ポストのクエスト',
  ]) assert.ok(app.includes(text) ||
    readFileSync(new URL('../src/data/quest-masters.js', import.meta.url),
      'utf8').includes(text), text);
  assert.ok(!app.includes('Expert'));
});

test('GA4: quest_complete追加（31イベント・集計値のみ）', () => {
  assert.equal(Object.keys(ANALYTICS_EVENTS).length, 31);
  assert.deepEqual(ANALYTICS_EVENTS.quest_complete,
    ['quest_id', 'difficulty', 'leader_id', 'control_mode', 'result',
     'wins', 'tickets_spent', 'gifts_gained']);
  const sanitized = sanitizeParams('quest_complete', {
    quest_id: 'gift-garden', wins: 3, hand: ['neu_u01'],
    save: 'secret', player_name: 'x',
  }, 'test');
  assert.equal(sanitized.quest_id, 'gift-garden');
  assert.equal(sanitized.wins, 3);
  assert.ok(!('hand' in sanitized) && !('save' in sanitized));
  assert.equal(QUEST_CONFIG.runCountOptions.join(','), '1,3,5,10');
});
