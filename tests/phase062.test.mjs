// Phase 06.2 不具合修正2件＋結果画面＋カード効果説明分離 テスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createProfile, createRun, ensureDeckRoom, applyExchangeDeckEdit,
  openBossPrep, closeBossPrep, bossPrepDeckEdit, buildBattleConfig,
  serializeCheckpoint, deserializeCheckpoint, getSelectedSavedDeck,
  expandDeckCards, availableNodes, completeBattle, pendingExchangeOffers,
  grantCards, listSavedDecks,
} from '../src/run/run.js';
import { executeSkip } from '../src/run/skip.js';
import { CARDS, CARD_MAP } from '../src/data/cards.js';
import { resolveCard } from '../src/data/growth.js';
import {
  KEYWORD_DEFS, cardKeywords, cardShortText, cardFullText,
} from '../src/ui/card-text.js';

function clearedProfile(tickets = 100) {
  const p = createProfile();
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  if (!p.unlockedCards.includes('toy_u08')) { p.unlockedCards.push('toy_u08'); p.ownedCardCounts.toy_u08 = 1; }
  p.library.encounteredEnemies = ['plush-guardian', 'forgotten-doll-girl'];
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  ensureDeckRoom(p);
  p.skip.tickets = tickets;
  p.skip.firstGrantClaimed.toy.normal = true;
  return p;
}

test('回想の旅: 同一初期状態で固定報酬・切符・抽選回数が周回数に比例', () => {
  const expected = { 1: [6, 10, 1, 30], 3: [18, 30, 3, 90],
    5: [30, 50, 5, 150], 10: [60, 100, 10, 300] };
  for (const n of [1, 3, 5, 10]) {
    const p = clearedProfile();
    const before = { coins: p.coins, mat: p.materials, mem: p.memoryFragments };
    const r = executeSkip(p, { leaderId: 'traveler', runCount: n });
    const [coins, frag, mem, exp] = expected[n];
    assert.equal(r.coins, coins); assert.equal(r.baseFragments, frag);
    assert.equal(r.memory, mem); assert.equal(r.exp, exp);
    assert.equal(r.cardDrawAttempts, n, '抽選は周回ごとに独立実行');
    assert.equal(r.ticketsSpent, n);
    assert.equal(p.coins - before.coins, coins);
    assert.equal(p.materials - before.mat, frag + r.convertedFragments);
    assert.equal(p.memoryFragments - before.mem, mem);
    assert.equal(p.skip.tickets, 100 - n);
    assert.equal(p.skip.totalRuns, n);
    for (const c of r.cards)
      assert.ok(['N', 'R'].includes(CARD_MAP[c.cardId].rarity),
        `高レア排出なし: ${c.cardId}`);
  }
});

test('回想の旅: 10周分の抽選結果が集計され上限超過は素材変換', () => {
  const p = clearedProfile();
  for (const id of p.unlockedCards) p.ownedCardCounts[id] = 3;
  const matBefore = p.materials;
  const r = executeSkip(p, { leaderId: 'traveler', runCount: 10 });
  assert.ok(r.cards.length >= 1);
  for (const c of r.cards) {
    if ((p.ownedCardCounts[c.cardId] ?? 0) >= 3 && c.kind === 'converted')
      assert.ok(c.materials > 0);
  }
  assert.equal(p.materials - matBefore, 100 + r.convertedFragments);
  assert.equal(r.fragments, 100 + r.convertedFragments);
});

test('回想の旅: 確定後チェックポイント往復で二重付与なし', () => {
  const p = clearedProfile(30);
  const r = executeSkip(p, { leaderId: 'traveler', runCount: 10 });
  const restored = deserializeCheckpoint(serializeCheckpoint(p, null, null));
  assert.equal(restored.profile.coins, p.coins);
  assert.equal(restored.profile.skip.tickets, 20);
  assert.equal(restored.profile.skip.totalRuns, 10);
  assert.equal(r.ticketsRemaining, 20);
});

// 冒険中デッキ: 交換編集→ボス前再入場→戦闘参照→セーブ往復で維持され、
// 出発時の保存デッキにも反映される（06.6）
test('冒険中デッキ: 確定変更が再入場・戦闘・セーブ復元で維持される', () => {
  const profile = createProfile();
  const run = createRun(profile, { seed: 8 });
  const savedBefore = JSON.stringify(listSavedDecks(profile, run.leaderId));
  const nodeOf = type => run.map.layers.flat().find(n => n.type === type);
  const goTo = node => {
    if (node.layer <= 1) { run.position = null; run.visited = []; return; }
    const prev = run.map.layers[node.layer - 2]
      .find(n => n.links.includes(node.id)) || run.map.layers[node.layer - 2][0];
    run.position = prev.id;
    if (!run.visited.includes(prev.id)) run.visited.push(prev.id);
  };
  // 即時交換の自由編集で確定
  const elite = nodeOf('elite');
  goTo(elite);
  completeBattle(profile, run, elite.id, { winner: 'player', endHp: run.hp });
  const offer = pendingExchangeOffers(run)[0];
  assert.ok(offer);
  const edited = [...run.deck];
  edited[edited.findIndex(id => id !== offer.cardId)] = offer.cardId;
  applyExchangeDeckEdit(profile, run, offer.id, edited);
  assert.deepEqual(run.deck, edited);
  for (const o of pendingExchangeOffers(run))
    applyExchangeDeckEdit(profile, run, o.id, run.deck);
  // セーブ往復で維持（再読み込み相当）
  const restored = deserializeCheckpoint(serializeCheckpoint(profile, run));
  assert.deepEqual(restored.run.deck, edited);
  // ボス前準備: 編集→閉じる→再入場でも最新確定デッキ、戦闘もそれを参照
  const mid = nodeOf('midboss');
  goTo(mid);
  openBossPrep(run, mid.id);
  grantCards(profile, ['toy_u03']);
  const edited2 = [...run.deck];
  edited2[edited2.findIndex(id => id !== 'toy_u03')] = 'toy_u03';
  bossPrepDeckEdit(profile, run, edited2);
  closeBossPrep(run);
  openBossPrep(run, mid.id);
  assert.deepEqual(run.deck, edited2, '再入場時の初期値は最新確定デッキ');
  assert.deepEqual(buildBattleConfig(profile, run, mid.id).decks[0], edited2);
  closeBossPrep(run);
  // 出発時の保存デッキへ反映され、次回出発デッキになる
  assert.notEqual(JSON.stringify(listSavedDecks(profile, run.leaderId)), savedBefore);
  const saved = listSavedDecks(profile, run.leaderId)
    .find(d => d.deckId === run.growthSnapshot.deckId);
  const counts = {}; for (const id of edited2) counts[id] = (counts[id] || 0) + 1;
  assert.deepEqual(saved.cards, counts);
});

test('カード説明: 全カードLv1/5/10で簡易表示が数値を保持し長さ上限内', () => {
  for (const card of CARDS) {
    for (const lv of [1, 5, 10]) {
      const def = resolveCard(card.cardId, lv);
      const short = cardShortText(def);
      // Phase17魔法カードは複合効果で簡易表示が長く実測最大49字。
      // 既存カードの40字上限は維持し、魔法のみ50字を上限とする。
      const limit = card.faction === 'magic' ? 50
        : card.faction === 'moonshadow' ? 135 : 40; // Phase48 二重形態・契約は複合効果で長い（詳細表示のみ）
      assert.ok(short.length <= limit,
        `${card.cardId} Lv${lv} 簡易表示が長い(${short.length}): ${short}`);
      const nums = s => (s.match(/\d+/g) || []).sort().join(',');
      assert.equal(nums(short), nums(def.text || ''),
        `${card.cardId} Lv${lv} 数値不一致: ${def.text} => ${short}`);
      assert.equal(cardFullText(def), (def.text || '').trim() || '効果なし');
    }
  }
});

test('カード説明: キーワード導出とアイコン定義（参照表8種＋Phase10で3種＋Phase12で1種追加）', () => {
  assert.deepEqual(Object.keys(KEYWORD_DEFS).sort(),
    ['graveyard', 'growth', 'guard', 'guardPierce', 'leaderAura',
     'onDeath', 'onSummon', 'rush', 'spellLink', 'staticGrant', 'turnEnd', 'turnStart']);
  assert.ok(cardKeywords(resolveCard('neu_u06', 1)).includes('guard'));
  assert.ok(cardKeywords(resolveCard('neu_u04', 1)).includes('rush'));
  const king = cardKeywords(resolveCard('toy_u07', 1));
  for (const k of ['guard', 'onSummon', 'onDeath', 'growth'])
    assert.ok(king.includes(k), `toy_u07 ${k}`);
  assert.ok(cardKeywords(resolveCard('neu_u13', 1)).includes('spellLink'));
  assert.ok(cardKeywords(resolveCard('toy_u14', 1)).includes('graveyard'));
  assert.ok(cardKeywords(resolveCard('toy_u15', 1)).includes('turnEnd'));
  for (const d of Object.values(KEYWORD_DEFS)) {
    assert.ok(d.label && d.meaning && d.color && d.path);
  }
});

test('カード説明: Phase 06.3でカード上の効果欄は廃止され詳細表示に集約', () => {
  const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.ok(!css.includes('.sb-card-effect'), '白い説明ボックスのCSSなし');
  assert.ok(!app.includes('sb-card-effect'), 'カード上に効果欄なし');
  assert.ok(!app.includes('cardShortText'), '簡易説明をカードに表示しない');
  for (const marker of ['card-detail-pop', 'skip-result-cards',
      'skip-again', '獲得カードなし', '上限変換'])
    assert.ok(app.includes(marker), `UIマーカー ${marker}`);
});
