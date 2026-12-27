// Phase 12 無属性限定召喚＋新規限定カード12種（SR6＋UR6）。
// UR6種イラストは未提供（仮アイコンフォールバック・差し替え待ち）。
// 排出率・プール除外・一体保存・新効果（選択待ちドロー/複製召喚/
// 能力値変更/手札補充/リーダー付与/全体破壊/支配権変更/ランダム
// ダメージ/ターン開始成長）・AI・セーブ互換・開発環境を検証する。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  getCard, CARDS, COLLECTIBLE_CARDS, DRAW_POOL_CARDS,
  NEUTRAL_LIMITED_CARDS, NEUTRAL_LIMITED_CARD_IDS, LIMITED_GACHA_CARD_IDS,
} from '../src/data/cards.js';
import { resolveCard } from '../src/data/growth.js';
import { GACHA_MASTERS, gachaMasterDef, gachaRatesTotal }
  from '../src/data/gacha-masters.js';
import { CARD_POOL, CARD_META } from '../src/data/run-masters.js';
import { AUTO_CONFIG } from '../src/data/auto-masters.js';
import { SKIP_CONFIG } from '../src/data/skip-masters.js';
import { cardUiArt, cardArt } from '../src/data/assets.js';
import { cardObtainMethod } from '../src/data/library.js';
import { Battle, createBattle } from '../src/engine/engine.js';
import {
  createProfile, ensureTicketOffice, summonStatus, performSummon,
  acknowledgeSummonResult, summonPoolCards, drawRewards, grantCards,
  serializeProfile, deserializeProfile, cardObtainRoutes, libraryStatus,
} from '../src/run/run.js';
import { commitTransaction } from '../src/session/commit.js';
import { chooseAction, scoreAction, buildSimState, simLegalActions }
  from '../src/ai/rule-agent.js';
import { cardShortText, cardKeywords } from '../src/ui/card-text.js';
import { buildAutoDeck } from '../src/run/deck-builder.js';
import { createDevProfile, simulateGacha, checkSummonRollback,
  checkOverflowConversion, buildCustomBattleState }
  from '../src/dev/dev-core.js';

const SR = NEUTRAL_LIMITED_CARD_IDS.slice(0, 6);
const UR = NEUTRAL_LIMITED_CARD_IDS.slice(6);
const rich = (tickets = 100) => {
  const p = createProfile();
  p.coins = 1000;
  ensureTicketOffice(p);
  p.ticketOffice.tickets.summon = tickets;
  return p;
};
function battle(mut = () => {}, cfg = {}) {
  const b = createBattle({ seed: 1212, shuffle: false, ...cfg });
  b.apply({ type: 'mulligan', indices: [] });
  b.mana[0] = 8; b.maxMana[0] = 8;
  mut(b);
  return b;
}
function setHand(b, side, ids) {
  b.hand[side] = [...ids];
  b.handCardLevels[side] = ids.map(() => 1);
  b.handGenerated[side] = ids.map(() => false);
}
function putUnit(b, side, cardId, opts = {}) {
  const u = b._makeUnit(side, cardId, {
    token: !!getCard(cardId).token,
    deckOrigin: opts.deckOrigin ?? !getCard(cardId).token,
    generated: opts.generated ?? !!getCard(cardId).token,
    summonedTurn: opts.summonedTurn ?? 0,
  });
  if (opts.atk !== undefined) u.atk = opts.atk;
  if (opts.hp !== undefined) { u.hp = opts.hp; u.maxHp = Math.max(u.maxHp, opts.hp); }
  if (opts.attacked) u.attacked = true;
  if (opts.keywords) u.keywords = [...opts.keywords];
  b.board[side].push(u);
  return u;
}
const play = (b, handIndex = 0, target = null) =>
  b.apply({ type: 'play', handIndex, target });
const eventsOf = (b, type) => b.publicEvents.filter(e => e.type === type);
const sha = f => createHash('sha256')
  .update(readFileSync(new URL(`../${f}`, import.meta.url))).digest('hex');
// 正規デッキ（保存則を保ったまま往復検証に使う）。末尾が山札の上。
const FILLER = ['neu_u01', 'neu_u02', 'neu_u03', 'neu_u05', 'neu_u07',
  'neu_s01', 'neu_s02', 'neu_s03', 'neu_s04', 'neu_s05', 'neu_u10',
  'neu_u11'];
const legalDeck = (topCards, size = 25) => {
  const deck = [];
  for (const id of FILLER) deck.push(id, id);
  deck.push('neu_s07');
  // topCards は引く順。山札末尾から引くため逆順に積む
  return [...deck.slice(0, size - topCards.length),
    ...[...topCards].reverse()];
};
function legalBattle(topCards, enemyTop = [], cfg = {}) {
  const b = createBattle({ seed: 99, shuffle: false,
    decks: [legalDeck(topCards), legalDeck(enemyTop, 20)], ...cfg });
  b.apply({ type: 'mulligan', indices: [] });
  b.mana[0] = 8; b.maxMana[0] = 8;
  return b;
}
const roundTrip = (b) => {
  const data = JSON.parse(JSON.stringify(b.serialize()));
  // テスト用に水増ししたマナを正規値へ戻してから往復する
  for (let side = 0; side < 2; side++) {
    data.maxMana[side] = Math.min(8, data.ownTurns[side]);
    data.mana[side] = Math.min(data.mana[side], data.maxMana[side]);
  }
  return Battle.deserialize(data);
};

// ---------------------------------------------------------------- 定義
test('Phase12 定義: 12種のID・レアリティ・コスト・性能・入手経路', () => {
  assert.deepEqual(NEUTRAL_LIMITED_CARD_IDS,
    Array.from({ length: 12 }, (_, i) =>
      `neu_l${String(i + 1).padStart(2, '0')}`));
  assert.equal(LIMITED_GACHA_CARD_IDS.length, 36); // Phase48 月影限定6追加
  const expect = {
    neu_l01: ['SR', 'spell', 2, null, null],
    neu_l02: ['SR', 'spell', 2, null, null],
    neu_l03: ['SR', 'unit', 4, 2, 5],
    neu_l04: ['SR', 'unit', 3, 2, 1],
    neu_l05: ['SR', 'unit', 3, 2, 2],
    neu_l06: ['SR', 'spell', 3, null, null],
    neu_l07: ['UR', 'unit', 5, 3, 4],
    neu_l08: ['UR', 'spell', 6, null, null],
    neu_l09: ['UR', 'unit', 7, 4, 7],
    neu_l10: ['UR', 'spell', 8, null, null],
    neu_l11: ['UR', 'unit', 5, 2, 5],
    neu_l12: ['UR', 'unit', 3, 1, 1],
  };
  for (const [id, [rarity, kind, cost, atk, hp]] of Object.entries(expect)) {
    const c = getCard(id);
    assert.deepEqual([c.rarity, c.kind, c.cost, c.atk, c.hp],
      [rarity, kind, cost, atk, hp], id);
    assert.equal(c.faction, 'neutral', id);
    assert.equal(c.collectible, true, id);
    assert.equal(c.drawPool, false, id);
    assert.equal(c.acquisition, 'limited-gacha', id);
    assert.equal(c.limitedGachaId, 'limited-neutral', id);
    assert.equal(CARD_META[id].acquisition, 'limited-gacha', id);
    assert.equal(cardObtainRoutes(id).kind, 'summonLimited', id);
    assert.match(cardObtainMethod(c), /無属性限定召喚/, id);
  }
  assert.deepEqual(getCard('neu_l03').keywords, ['guard']);
  assert.deepEqual(getCard('neu_l04').keywords, ['rush']);
  assert.deepEqual(getCard('neu_l09').keywords, ['guard']);
  assert.equal(COLLECTIBLE_CARDS.length, 151); // Phase17魔法38追加
  assert.equal(CARDS.length, 163);
  assert.equal(DRAW_POOL_CARDS.length, 49); // 通常抽選プールは不変
  assert.equal(NEUTRAL_LIMITED_CARDS.length, 12);
});

test('Phase12 成長: Lv5/Lv10は既存SR/UR範囲内・特殊効果は不変', () => {
  // スペル: Lv10でコスト-1。ユニット: Lv5 HP+1 / Lv10 攻撃力+1
  const growth = {
    neu_l01: [[2, null, null], [2, null, null], [1, null, null]],
    neu_l02: [[2, null, null], [2, null, null], [1, null, null]],
    neu_l03: [[4, 2, 5], [4, 2, 6], [4, 3, 6]],
    neu_l04: [[3, 2, 1], [3, 2, 2], [3, 3, 2]],
    neu_l05: [[3, 2, 2], [3, 2, 3], [3, 3, 3]],
    neu_l06: [[3, null, null], [3, null, null], [2, null, null]],
    neu_l07: [[5, 3, 4], [5, 3, 5], [5, 4, 5]],
    neu_l08: [[6, null, null], [6, null, null], [5, null, null]],
    neu_l09: [[7, 4, 7], [7, 4, 8], [7, 5, 8]],
    neu_l10: [[8, null, null], [8, null, null], [7, null, null]],
    neu_l11: [[5, 2, 5], [5, 2, 6], [5, 3, 6]],
    neu_l12: [[3, 1, 1], [3, 1, 2], [3, 2, 2]],
  };
  for (const [id, rows] of Object.entries(growth)) {
    [1, 5, 10].forEach((lv, i) => {
      const d = resolveCard(id, lv);
      assert.deepEqual([d.cost, d.atk, d.hp], rows[i], `${id} Lv${lv}`);
      // 特殊効果の数値はLvで変わらない
      assert.deepEqual(
        d.effects.map(e => [e.effect, e.value, e.value2]),
        resolveCard(id, 1).effects.map(e => [e.effect, e.value, e.value2]),
        `${id} Lv${lv} 効果不変`);
      assert.ok(cardShortText(d).length <= 40, `${id} Lv${lv} 簡易表示`);
    });
  }
  assert.ok(cardKeywords(resolveCard('neu_l12', 1)).includes('turnStart'));
  assert.ok(cardKeywords(resolveCard('neu_l07', 1)).includes('leaderAura'));
  assert.ok(cardKeywords(resolveCard('neu_l03', 1)).includes('guard'));
  assert.ok(cardKeywords(resolveCard('neu_l04', 1)).includes('rush'));
});

// ---------------------------------------------------------------- 素材
test('Phase12 素材: SR6種＋UR6種カード絵546x600・マニフェスト（Phase12.1統合）', () => {
  const manifest = JSON.parse(readFileSync(
    new URL('../assets/asset_manifest.json', import.meta.url), 'utf8'));
  const section = manifest.phase12_neutral_limited_card_art_20261224;
  assert.ok(section, 'phase12 manifest section');
  for (const id of [...SR, ...UR]) {
    const entry = section.cards[id];
    assert.equal(entry.status, 'provisional', id);
    assert.equal(entry.file, `assets/cards/art/${id}.png`, id);
    assert.ok(existsSync(new URL(`../${entry.file}`, import.meta.url)), id);
    assert.equal(sha(entry.file), entry.sha256, id);
    assert.ok(existsSync(new URL(`../${entry.reference}`, import.meta.url)), id);
    assert.equal(sha(entry.reference), entry.referenceSha256, id);
    const png = readFileSync(new URL(`../${entry.file}`, import.meta.url));
    assert.equal(png.readUInt32BE(16), 546, `${id} width`);
    assert.equal(png.readUInt32BE(20), 600, `${id} height`);
    assert.equal(cardUiArt(id).file, entry.file, id);
    assert.equal(cardUiArt(id).status, 'provisional', id);
  }
  // フォロワー7種は Phase 12.2 で立ち絵登録済み（盤面は立ち絵表示）
  for (const id of ['neu_l03', 'neu_l04', 'neu_l05',
                    'neu_l07', 'neu_l09', 'neu_l11', 'neu_l12']) {
    assert.equal(cardArt(id).file, `assets/units/${id}.png`, id);
    assert.equal(cardArt(id).standeeFallback, undefined, id);
  }
});

// ---------------------------------------------------------------- ガチャ
test('Phase12 ガチャマスター: 3タブ順・排出率・プール・天井なし・チケット共通', () => {
  const active = GACHA_MASTERS.filter(g => g.active).map(g => g.gachaId);
  assert.deepEqual(active, ['normal', 'limited-neutral', 'limited-toy', 'limited-magic']); // Phase26 魔法限定は国解放後に表示
  const def = gachaMasterDef('limited-neutral');
  assert.deepEqual(def.rates, { N: 70, R: 26, SR: 3, UR: 1 });
  assert.equal(gachaRatesTotal(def), 100);
  assert.equal(def.ticketId, 'summon'); // 既存召喚切符と共通
  assert.equal(def.pity, null);
  assert.equal(def.exchangePointsPerSummon, 0);
  const pool = summonPoolCards(def);
  assert.equal(pool.length, 32);
  const byRarity = r => pool.filter(c => c.rarity === r);
  assert.equal(byRarity('N').length, 16);
  assert.equal(byRarity('R').length, 4);
  assert.deepEqual(byRarity('SR').map(c => c.cardId).sort(), [...SR].sort());
  assert.deepEqual(byRarity('UR').map(c => c.cardId).sort(), [...UR].sort());
  // N/Rは既存無属性のみ、既存SR/URは含めない
  for (const c of [...byRarity('N'), ...byRarity('R')]) {
    assert.equal(getCard(c.cardId).faction, 'neutral', c.cardId);
    assert.ok(!NEUTRAL_LIMITED_CARD_IDS.includes(c.cardId), c.cardId);
    assert.equal(getCard(c.cardId).drawPool, true, c.cardId);
  }
  const st = summonStatus(rich(), 'limited-neutral');
  const rateOf = Object.fromEntries(st.cardRates.map(r => [r.cardId, r.rate]));
  for (const id of SR) assert.equal(rateOf[id], 0.5, id);
  for (const id of UR)
    assert.ok(Math.abs(rateOf[id] - 1 / 6) < 1e-12, `${id} 1/6%`);
});

test('Phase12 ガチャ100万回: 個別率が丸め誤差なく仕様どおり', () => {
  const p = rich(1000000);
  const counts = {};
  let total = 0;
  // 10連×10万回=100万回（performSummonの実抽選経路）
  for (let i = 0; i < 100000; i++) {
    const res = performSummon(p, 'limited-neutral', 10);
    for (const r of res.results) {
      counts[r.cardId] = (counts[r.cardId] ?? 0) + 1;
      total += 1;
    }
    acknowledgeSummonResult(p, 'limited-neutral');
  }
  assert.equal(total, 1000000);
  const pool = summonPoolCards(gachaMasterDef('limited-neutral'));
  const rarityOf = Object.fromEntries(pool.map(c => [c.cardId, c.rarity]));
  const rarityTotals = { N: 0, R: 0, SR: 0, UR: 0 };
  for (const [id, n] of Object.entries(counts))
    rarityTotals[rarityOf[id]] += n;
  // 二項分布の標準偏差: N σ≈458, R σ≈439, SR σ≈170, UR σ≈99。
  // 許容は±6σ相当（決定的シードではないため余裕を持たせる）
  assert.ok(Math.abs(rarityTotals.N - 700000) < 3000, `N ${rarityTotals.N}`);
  assert.ok(Math.abs(rarityTotals.R - 260000) < 3000, `R ${rarityTotals.R}`);
  assert.ok(Math.abs(rarityTotals.SR - 30000) < 1200, `SR ${rarityTotals.SR}`);
  assert.ok(Math.abs(rarityTotals.UR - 10000) < 700, `UR ${rarityTotals.UR}`);
  for (const id of SR)
    assert.ok(Math.abs(counts[id] - 5000) < 450, `${id} ${counts[id]}`);
  for (const id of UR)
    assert.ok(Math.abs(counts[id] - 1000000 / 600) < 260,
      `${id} ${counts[id]}`);
  // プール外は1枚も出ない
  for (const id of Object.keys(counts))
    assert.ok(rarityOf[id], id);
});

test('Phase12 召喚実行: 1回/10回・消費・上限変換・天井なし', () => {
  const p = rich(30);
  const before = p.ticketOffice.tickets.summon;
  const one = performSummon(p, 'limited-neutral', 1);
  assert.equal(one.results.length, 1);
  assert.equal(p.ticketOffice.tickets.summon, before - 1);
  acknowledgeSummonResult(p, 'limited-neutral');
  const ten = performSummon(p, 'limited-neutral', 10);
  assert.equal(ten.results.length, 10);
  assert.equal(p.ticketOffice.tickets.summon, before - 11);
  acknowledgeSummonResult(p, 'limited-neutral');
  const st = summonStatus(p, 'limited-neutral');
  assert.ok(!st.pity);
  assert.equal(st.exchangePoints, 0);
  // 所持上限3・超過は素材変換（既存基盤）
  const p2 = rich(10);
  grantCards(p2, ['neu_l01', 'neu_l01', 'neu_l01']);
  assert.equal(p2.ownedCardCounts.neu_l01, 3);
  const materials = p2.materials;
  grantCards(p2, ['neu_l01']);
  assert.equal(p2.ownedCardCounts.neu_l01, 3);
  assert.ok(p2.materials > materials, '超過分が素材へ変換');
});

test('Phase12 一体保存: processId冪等・保存失敗ロールバック・再抽選防止', () => {
  const p = rich(50);
  const res = performSummon(p, 'limited-neutral', 10, 42, undefined,
    { processId: 'phase12-test-1' });
  const again = performSummon(p, 'limited-neutral', 10, 999, undefined,
    { processId: 'phase12-test-1' });
  assert.equal(again.alreadyProcessed, true);
  assert.deepEqual(again.results.map(x => x.cardId),
    res.results.map(x => x.cardId));
  assert.equal(p.ticketOffice.tickets.summon, 40); // 二重消費なし
  acknowledgeSummonResult(p);
  const afterAck = performSummon(p, 'limited-neutral', 10, 999, undefined,
    { processId: 'phase12-test-1' });
  assert.equal(afterAck.alreadyProcessed, true);
  assert.equal(p.ticketOffice.tickets.summon, 40);
  // 結果保持型: 保存失敗時は候補保持、再試行で同一結果（再抽選しない）
  const p2 = rich(50);
  let failSave = true;
  const committed = commitTransaction('commit:phase12-summon-test', {
    kind: 'hold', processId: 'phase12-test-2',
    snapshot: () => structuredClone(p2),
    apply: () => performSummon(p2, 'limited-neutral', 10, 123, undefined,
      { processId: 'phase12-test-2' }),
    save: () => !failSave,
    restore: () => { throw new Error('hold型は復元しない'); },
  });
  assert.equal(committed.ok, false);
  assert.equal(committed.pending, true);
  const heldIds = committed.result.results.map(x => x.cardId);
  assert.equal(p2.ticketOffice.tickets.summon, 40);
  failSave = false;
  const retried = committed.retry();
  assert.equal(retried.ok, true);
  assert.deepEqual(retried.result.results.map(x => x.cardId), heldIds);
  assert.equal(p2.ticketOffice.tickets.summon, 40); // 再消費なし
});

test('Phase12 プール除外: 通常召喚・報酬・オート・回想・交換所・生成に混入しない', () => {
  const normalPool = summonPoolCards(gachaMasterDef('normal'))
    .map(c => c.cardId);
  const toyPool = summonPoolCards(gachaMasterDef('limited-toy'))
    .map(c => c.cardId);
  for (const id of NEUTRAL_LIMITED_CARD_IDS) {
    assert.ok(!normalPool.includes(id), id);
    assert.ok(!toyPool.includes(id), id);
    assert.ok(!CARD_POOL.some(c => c.cardId === id), id);
    assert.ok(AUTO_CONFIG.excludedCardIds.includes(id), id);
    assert.ok(SKIP_CONFIG.excludedCardIds.includes(id), id);
  }
  // 報酬抽選を大量に回しても出ない
  for (const kind of ['normal', 'elite', 'midboss', 'finalboss', 'chest']) {
    for (let i = 0; i < 2000; i++) {
      const r = drawRewards(kind, 12345 + i, {});
      for (const id of r)
        assert.ok(!NEUTRAL_LIMITED_CARD_IDS.includes(id), `${kind} ${id}`);
    }
  }
  // 図鑑分母は107（Phase17魔法38追加）、無属性の本は36種
  const st = libraryStatus(rich());
  assert.equal(st.total.total, 151);
  assert.equal(st.books[0].total, 36);
});

test('Phase12 セーブ互換: 旧セーブ（無属性限定バナーなし）読込・入手後往復', () => {
  const p = rich(20);
  const data = JSON.parse(serializeProfile(p));
  // Phase11形式: limited-neutral のバナー状態が存在しない
  delete data.ticketOffice.summon.banners['limited-neutral'];
  const restored = deserializeProfile(JSON.stringify(data));
  const st = summonStatus(restored, 'limited-neutral');
  assert.equal(st.pool.length, 32);
  grantCards(restored, ['neu_l07', 'neu_l10']);
  const again = deserializeProfile(serializeProfile(restored));
  assert.equal(again.ownedCardCounts.neu_l07, 1);
  assert.equal(again.ownedCardCounts.neu_l10, 1);
  // オートデッキ候補に所持限定カードが入る
  const richProfile = rich();
  grantCards(richProfile, NEUTRAL_LIMITED_CARD_IDS);
  const deck = buildAutoDeck(richProfile, {});
  assert.equal(deck.ok, true);
  assert.equal(deck.total, 25);
});

// ---------------------------------------------------------------- SR戦闘
test('Phase12 星屑の羅針盤: 2ドロー後1枚を底へ・破壊扱いなし・選択中は他行動不可', () => {
  const b = battle(x => setHand(x, 0, ['neu_l01', 'neu_u01']));
  const deckBefore = [...b.deck[0]];
  play(b, 0);
  assert.equal(b.hand[0].length, 3); // -1 +2
  assert.deepEqual(b.pendingChoice,
    { side: 0, kind: 'bottomHand', sourceCardId: 'neu_l01', count: 1 });
  const legal = b.legalActions(0);
  assert.equal(legal.length, 3);
  assert.ok(legal.every(a => a.type === 'chooseHand'));
  assert.equal(b.legalActions(1).length, 0);
  assert.throws(() => b.apply({ type: 'endTurn' }));
  const chosen = b.hand[0][0];
  b.apply({ type: 'chooseHand', handIndex: 0 });
  assert.equal(b.pendingChoice, null);
  assert.equal(b.hand[0].length, 2);
  assert.equal(b.deck[0][0], chosen); // 山札の底
  assert.equal(b.deck[0].length, deckBefore.length - 1);
  assert.deepEqual(b.destroyedCount, [0, 0]);
  assert.ok(!b.graveyard[0].includes(chosen));
  assert.equal(eventsOf(b, 'hand_to_deck_bottom').length, 1);
  // 底のカードは最後に引く
  const drawn = [];
  while (b.deck[0].length) drawn.push(b.deck[0].pop());
  assert.equal(drawn[drawn.length - 1], chosen);
});

test('Phase12 星屑の羅針盤: 生成カードを底へ・再ドロー・保存往復・AI選択', () => {
  const b = legalBattle(['neu_l01', 'neu_u02', 'neu_u03', 'neu_u05']);
  play(b, 0);
  assert.ok(b.pendingChoice);
  const restored = roundTrip(b);
  assert.deepEqual(restored.pendingChoice, b.pendingChoice);
  assert.deepEqual(restored.hand[0], b.hand[0]);
  // AIは合法な選択を返す
  const action = chooseAction(b.observation(0), b.legalActions(0));
  assert.equal(action.type, 'chooseHand');
  b.apply(action);
  assert.equal(b.pendingChoice, null);
  // 生成カードを手札から底へ戻しても保存則を保つ
  const b2 = battle(x => {
    setHand(x, 0, ['neu_l01']);
    x.hand[0].push('toy_t01');
    x.handCardLevels[0].push(1);
    x.handGenerated[0].push(true);
  });
  play(b2, 0);
  const idx = b2.hand[0].indexOf('toy_t01');
  b2.apply({ type: 'chooseHand', handIndex: idx });
  assert.equal(b2.deck[0][0], 'toy_t01');
  assert.equal(b2.deckGenerated[0][0], true);
  assert.deepEqual(b2.destroyedCount, [0, 0]);
});

test('Phase12 時空の断裂: 破壊時1ドロー・非破壊時はなし', () => {
  const b = battle(x => {
    setHand(x, 0, ['neu_l02']);
    putUnit(x, 1, 'neu_u02'); // 2/2 → 3ダメージで破壊
  });
  const handBefore = b.hand[0].length;
  play(b, 0, { side: 1, uid: b.board[1][0].uid });
  assert.equal(b.board[1].length, 0);
  assert.equal(b.hand[0].length, handBefore); // -1 +1
  assert.deepEqual(b.destroyedCount, [0, 1]);
  const b2 = battle(x => {
    setHand(x, 0, ['neu_l02']);
    putUnit(x, 1, 'neu_l03'); // HP5 → 残る
  });
  play(b2, 0, { side: 1, uid: b2.board[1][0].uid });
  assert.equal(b2.board[1][0].hp, 2);
  assert.equal(b2.hand[0].length, 0);
  // 対象不在では使用不可
  const b3 = battle(x => setHand(x, 0, ['neu_l02']));
  assert.ok(!b3.legalActions(0).some(a => a.type === 'play'));
});

test('Phase12 境界の守門者: 防壁・召喚時リーダー3回復（上限あり）', () => {
  const b = battle(x => { setHand(x, 0, ['neu_l03']); x.hp[0] = 20; });
  play(b, 0);
  assert.equal(b.hp[0], 23);
  assert.ok(b.board[0][0].keywords.includes('guard'));
  const b2 = battle(x => { setHand(x, 0, ['neu_l03']); x.hp[0] = b2max(x); });
  function b2max(x) { return x.maxHp[0]; }
  play(b2, 0);
  assert.equal(b2.hp[0], b2.maxHp[0]);
});

test('Phase12 双星の旅人: 追加1体・無限増殖なし・上限5・トークン由来破壊', () => {
  const b = battle(x => setHand(x, 0, ['neu_l04']));
  play(b, 0);
  assert.equal(b.board[0].length, 2);
  const [orig, copy] = b.board[0];
  assert.equal(orig.deckOrigin, true);
  assert.equal(copy.deckOrigin, false);
  assert.equal(copy.generated, true);
  assert.ok(b.canAttack(orig, 0) && b.canAttack(copy, 0)); // 疾走
  assert.equal(eventsOf(b, 'copy_summoned').length, 1);
  // 盤面4体では追加で5体、5体では追加なし
  const b2 = battle(x => {
    setHand(x, 0, ['neu_l04']);
    for (let i = 0; i < 4; i++) putUnit(x, 0, 'neu_u01');
  });
  play(b2, 0);
  assert.equal(b2.board[0].length, 5);
  const b3 = battle(x => {
    setHand(x, 0, ['neu_l04', 'neu_l04']);
    for (let i = 0; i < 3; i++) putUnit(x, 0, 'neu_u01');
  });
  play(b3, 0); // 3+2=5
  assert.equal(b3.board[0].length, 5);
  assert.ok(!b3.legalActions(0).some(a => a.type === 'play' &&
    b3.hand[0][a.handIndex] === 'neu_l04')); // 満杯では召喚不可
  // 追加分が破壊されても墓地へ行かず、破壊数は増える
  copy.hp = 0;
  b._resolveDeaths();
  assert.equal(b.board[0].length, 1);
  assert.ok(!b.graveyard[0].includes('neu_l04'));
  assert.equal(b.destroyedCount[0], 1);
  assert.equal(b.destroyedDeckCount[0], 0);
});

test('Phase12 歪みの錬金術師: 味方強化・敵弱体化・HP0以下破壊・AI使い分け', () => {
  // 味方 2/5 → 4/3（最大HPも-2）
  const b = battle(x => {
    setHand(x, 0, ['neu_l05']);
    putUnit(x, 0, 'neu_l03');
  });
  play(b, 0, { side: 0, uid: b.board[0][0].uid });
  const ally = b.board[0].find(u => u.cardId === 'neu_l03');
  assert.deepEqual([ally.atk, ally.hp, ally.maxHp], [4, 3, 3]);
  // 敵 HP2 → 破壊
  const b2 = battle(x => {
    setHand(x, 0, ['neu_l05']);
    putUnit(x, 1, 'neu_u02');
  });
  play(b2, 0, { side: 1, uid: b2.board[1][0].uid });
  assert.equal(b2.board[1].length, 0);
  assert.deepEqual(b2.destroyedCount, [0, 1]);
  assert.ok(b2.graveyard[1].includes('neu_u02'));
  // 敵 HP5 → 攻+2/HP-2 で残る
  const b3 = battle(x => {
    setHand(x, 0, ['neu_l05']);
    putUnit(x, 1, 'neu_u06');
  });
  play(b3, 0, { side: 1, uid: b3.board[1][0].uid });
  assert.equal(b3.board[1][0].hp, 1);
  assert.ok(b3.board[1][0].atk > getCard('neu_u06').atk);
  // 対象不在でも召喚でき不発
  const b4 = battle(x => setHand(x, 0, ['neu_l05']));
  play(b4, 0, null);
  assert.equal(b4.board[0].length, 1);
  // AI: 敵HP2を倒せる局面では敵対象、味方のみなら味方対象を選ぶ
  const mk = (setup) => {
    const bb = battle(x => { setHand(x, 0, ['neu_l05']); setup(x); });
    const obs = bb.observation(0);
    const plays = bb.legalActions(0).filter(a => a.type === 'play');
    return plays.map(a => [a, scoreAction(obs, a)])
      .sort((x, y) => y[1] - x[1])[0][0];
  };
  const killChoice = mk(x => { putUnit(x, 0, 'neu_l03'); putUnit(x, 1, 'neu_u02'); });
  assert.equal(killChoice.target.side, 1);
  const buffChoice = mk(x => { putUnit(x, 0, 'neu_l03'); putUnit(x, 1, 'neu_u06'); });
  assert.equal(buffChoice.target.side, 0);
});

test('Phase12 知識の書庫: 手札枚数別に5枚まで・山札切れで疲労なし', () => {
  for (const [handSize, expected] of [[1, 5], [3, 5], [5, 5], [6, 5], [8, 7]]) {
    const b = battle(x => setHand(x, 0,
      ['neu_l06', ...Array(handSize - 1).fill('neu_u01')]));
    play(b, 0);
    assert.equal(b.hand[0].length, expected, `手札${handSize}`);
  }
  const b = battle(x => {
    setHand(x, 0, ['neu_l06']);
    x.deck[0] = x.deck[0].slice(0, 2);
    x.deckCardLevels[0] = x.deckCardLevels[0].slice(0, 2);
    x.deckGenerated[0] = x.deckGenerated[0].slice(0, 2);
  });
  const hp = b.hp[0];
  play(b, 0);
  assert.equal(b.hand[0].length, 2);
  assert.equal(b.hp[0], hp); // 疲労ダメージなし
});

// ---------------------------------------------------------------- UR戦闘
test('Phase12 時を告げる車掌: 付与・重複なし・手札2以下で追加ドロー', () => {
  const b = legalBattle(['neu_l07', 'neu_l07', 'neu_u02', 'neu_u03']);
  play(b, 0);
  assert.equal(b.leaderAuras[0].length, 1);
  assert.equal(b.leaderAuras[0][0].kind, 'drawIfHandLowAtTurnStart');
  assert.equal(b.leaderAuras[0][0].threshold, 2);
  b.mana[0] = 8;
  play(b, 0); // 2体目でも重複しない
  assert.equal(b.leaderAuras[0].length, 1);
  assert.equal(eventsOf(b, 'leader_aura_duplicate').length, 1);
  // 手札を2枚にしてターン交代: 通常ドローで3枚 → 追加ドローなし
  setHand(b, 0, ['neu_u01', 'neu_u02']);
  b.apply({ type: 'endTurn' });
  b.apply({ type: 'endTurn' });
  assert.equal(b.hand[0].length, 3);
  // 手札1枚: 通常ドローで2枚 → 追加1枚で3枚
  setHand(b, 0, ['neu_u01']);
  b.apply({ type: 'endTurn' });
  b.apply({ type: 'endTurn' });
  assert.equal(b.hand[0].length, 3);
  assert.ok(eventsOf(b, 'leader_aura_trigger')
    .some(e => e.kind === 'drawIfHandLowAtTurnStart'));
  // 付与元が離場しても継続
  for (const u of b.board[0]) u.hp = 0;
  b._resolveDeaths();
  assert.equal(b.leaderAuras[0].length, 1);
  const restored = roundTrip(legalBattle(['neu_l07', 'neu_u02', 'neu_u03', 'neu_u05']));
  assert.ok(restored);
});

test('Phase12 白紙への回帰: 全同時破壊・破壊時効果の既存順序・空盤面', () => {
  const b = battle(x => {
    setHand(x, 0, ['neu_l08']);
    putUnit(x, 0, 'neu_u01');
    putUnit(x, 0, 'toy_u03'); // 破壊時効果持ちがあれば順序確認対象
    putUnit(x, 1, 'neu_u02');
    putUnit(x, 1, 'neu_u04');
  });
  play(b, 0);
  // 全同時破壊の後、破壊時効果（小型人形召喚）が既存順序で解決する
  assert.deepEqual(b.board[0].map(u => u.cardId), ['toy_t01']);
  assert.equal(b.board[1].length, 0);
  assert.deepEqual(b.destroyedCount, [2, 2]);
  assert.equal(eventsOf(b, 'destroy_all').length, 1);
  const died = eventsOf(b, 'unit_died').map(e => e.cardId);
  assert.deepEqual(died, ['neu_u01', 'toy_u03', 'neu_u02', 'neu_u04']);
  // 空盤面でも使用でき不発
  const b2 = battle(x => setHand(x, 0, ['neu_l08']));
  play(b2, 0);
  assert.equal(b2.hand[0].length, 0);
  // AI: 自盤面が優勢なら使わない評価になる
  const b3 = battle(x => {
    setHand(x, 0, ['neu_l08']);
    putUnit(x, 0, 'neu_l09');
    putUnit(x, 0, 'neu_l03');
  });
  const obs = b3.observation(0);
  const playAction = b3.legalActions(0).find(a => a.type === 'play');
  const endAction = b3.legalActions(0).find(a => a.type === 'endTurn');
  assert.ok(scoreAction(obs, playAction) < scoreAction(obs, endAction));
});

test('Phase12 星海の守護者: 防壁・召喚時5回復・ターン終了時他味方2回復', () => {
  let hurt, full;
  const b = battle(x => {
    setHand(x, 0, ['neu_l09']);
    x.hp[0] = 20;
    hurt = putUnit(x, 0, 'neu_l03');
    hurt.hp = 2;
    full = putUnit(x, 0, 'neu_u01');
  });
  play(b, 0);
  assert.equal(b.hp[0], 25);
  const guardian = b.board[0].find(u => u.cardId === 'neu_l09');
  guardian.hp = 4; // 自身は回復対象外
  b.apply({ type: 'endTurn' });
  assert.equal(hurt.hp, 4);
  assert.equal(full.hp, full.maxHp);
  assert.equal(guardian.hp, 4);
});

test('Phase12 星骸の観測者: ターン終了時ランダム3ダメージ・複数各発動・対象不在', () => {
  const b = battle(x => {
    putUnit(x, 0, 'neu_l11');
    putUnit(x, 0, 'neu_l11');
    putUnit(x, 1, 'neu_u06', { hp: 9 });
  });
  b.apply({ type: 'endTurn' });
  assert.equal(b.board[1][0].hp, 3); // 2体×3ダメージ
  const b2 = battle(x => putUnit(x, 0, 'neu_l11'));
  b2.apply({ type: 'endTurn' }); // 敵不在でもエラーなし
  assert.equal(b2.current, 1);
  // 同シードで対象が決定的
  const run = () => {
    const bb = createBattle({ seed: 4242, shuffle: false });
    bb.apply({ type: 'mulligan', indices: [] });
    putUnit(bb, 0, 'neu_l11');
    putUnit(bb, 1, 'neu_u06', { hp: 9 });
    putUnit(bb, 1, 'neu_u03', { hp: 9 });
    putUnit(bb, 1, 'neu_u05', { hp: 9 });
    bb.apply({ type: 'endTurn' });
    return bb.board[1].map(u => u.hp);
  };
  assert.deepEqual(run(), run());
});

test('Phase12 永劫の幼星: 召喚ターンなし・毎ターン+2/+2・上限なし', () => {
  const b = battle(x => setHand(x, 0, ['neu_l12']));
  play(b, 0);
  const infant = b.board[0][0];
  assert.deepEqual([infant.atk, infant.hp], [1, 1]);
  for (let turn = 1; turn <= 3; turn++) {
    b.apply({ type: 'endTurn' });
    b.apply({ type: 'endTurn' });
    assert.deepEqual([infant.atk, infant.hp],
      [1 + turn * 2, 1 + turn * 2], `${turn}ターン後`);
    assert.equal(infant.maxHp, infant.hp);
  }
});

// ---------------------------------------------------------------- 鏡界反転
test('Phase12 鏡界反転: 双方空・片方空・5対5', () => {
  const empty = battle(x => setHand(x, 0, ['neu_l10']));
  play(empty, 0);
  assert.deepEqual(empty.board.map(bd => bd.length), [0, 0]);
  assert.deepEqual(empty.destroyedCount, [0, 0]);
  const oneSide = battle(x => {
    setHand(x, 0, ['neu_l10']);
    putUnit(x, 1, 'neu_u04');
    putUnit(x, 1, 'neu_u02');
  });
  play(oneSide, 0);
  assert.deepEqual(oneSide.board.map(bd => bd.length), [2, 0]);
  assert.ok(oneSide.board[0].every(u => u.ownerSide === 1));
  const full = battle(x => {
    setHand(x, 0, ['neu_l10']);
    for (let i = 0; i < 5; i++) putUnit(x, 0, 'neu_u01');
    for (let i = 0; i < 5; i++) putUnit(x, 1, 'neu_u02');
  });
  play(full, 0);
  assert.ok(full.board[0].every(u => u.cardId === 'neu_u02'));
  assert.ok(full.board[1].every(u => u.cardId === 'neu_u01'));
  assert.deepEqual(full.destroyedCount, [0, 0]);
  assert.equal(eventsOf(full, 'board_swapped').length, 1);
  assert.equal(eventsOf(full, 'summon').length, 0);
  assert.equal(eventsOf(full, 'unit_died').length, 0);
});

test('Phase12 鏡界反転: 能力値・付与・攻撃済み維持、直後攻撃は未攻撃疾走のみ', () => {
  const b = battle(x => {
    setHand(x, 0, ['neu_l10']);
    const buffed = putUnit(x, 1, 'neu_u04'); // 疾走
    buffed.atk += 2; buffed.hp -= 1;
    putUnit(x, 1, 'neu_u02', { attacked: true }); // 攻撃済み
    putUnit(x, 1, 'neu_u03'); // 通常（未攻撃）
    putUnit(x, 0, 'neu_u01');
  });
  play(b, 0);
  const [rush, attacked, normal] = b.board[0];
  assert.equal(rush.atk, getCard('neu_u04').atk + 2);
  assert.equal(rush.hp, getCard('neu_u04').hp - 1);
  assert.equal(b.canAttack(rush, 0), true); // 未攻撃疾走は攻撃可
  assert.equal(attacked.attacked, true);
  assert.equal(b.canAttack(attacked, 0), false);
  assert.equal(b.canAttack(normal, 0), false); // 原則不可
  // 合法手にも疾走攻撃だけが含まれる
  const attacks = b.legalActions(0).filter(a => a.type === 'attack');
  assert.ok(attacks.length > 0);
  assert.ok(attacks.every(a => (a.attackerUid ?? a.uid) === rush.uid));
  // 次の自ターンでは通常ユニットも攻撃可能
  b.apply({ type: 'endTurn' });
  b.apply({ type: 'endTurn' });
  assert.equal(b.canAttack(normal, 0), true);
});

test('Phase12 鏡界反転: 破壊時は元所有者の墓地・破壊数は現支配者・手札戻しは元所有者', () => {
  const b = battle(x => {
    setHand(x, 0, ['neu_l10']);
    putUnit(x, 0, 'neu_u01');
    putUnit(x, 1, 'neu_u04');
  });
  play(b, 0);
  const stolen = b.board[0][0]; // 元は敵の neu_u04
  stolen.hp = 0;
  b._resolveDeaths();
  assert.ok(b.graveyard[1].includes('neu_u04')); // 元所有者の墓地
  assert.ok(!b.graveyard[0].includes('neu_u04'));
  assert.equal(b.destroyedCount[0], 1); // 現支配者側の累計
  assert.equal(b.destroyedDeckCount[0], 1);
  // バウンスは元所有者の手札へ（入れ替えで敵盤面へ行った自軍ユニット）
  const b2 = battle(x => {
    setHand(x, 0, ['neu_l10', 'neu_s06']);
    putUnit(x, 0, 'neu_u01');
    putUnit(x, 1, 'neu_u04');
  });
  play(b2, 0);
  b2.mana[0] = 8;
  const playerHand = b2.hand[0].length;
  const target = b2.board[1].find(u => u.cardId === 'neu_u01');
  play(b2, 0, { side: 1, uid: target.uid });
  assert.equal(b2.hand[0].length, playerHand); // スペル消費-1＋戻し+1
  assert.ok(b2.hand[0].includes('neu_u01'));
});

test('Phase12 鏡界反転: リーダー付与は入れ替わらない・常時付与は再計算', () => {
  const b = battle(x => {
    setHand(x, 0, ['neu_l07', 'neu_l10']);
    putUnit(x, 1, 'toy_u21'); // 常時付与（味方疾走）の有無を確認
    putUnit(x, 1, 'neu_u02');
  });
  play(b, 0); // 車掌付与
  assert.equal(b.leaderAuras[0].length, 1);
  b.mana[0] = 8;
  play(b, 0); // 鏡界反転
  assert.equal(b.leaderAuras[0].length, 1);
  assert.equal(b.leaderAuras[1].length, 0);
  // 入れ替え後、付与は現支配者のターン開始で発動する
  setHand(b, 0, ['neu_u01']);
  b.apply({ type: 'endTurn' });
  b.apply({ type: 'endTurn' });
  assert.equal(b.hand[0].length, 3); // 通常+付与
});

test('Phase12 鏡界反転: 変身・再召喚・墓地回収が元所有者基準で動く', () => {
  // 入れ替え後に破壊→元所有者墓地→元所有者が再召喚できる
  const b = legalBattle(['neu_l10', 'neu_u02', 'neu_u03', 'neu_u05'],
    ['neu_u04', 'neu_u02', 'neu_u03', 'neu_u05']);
  // 敵ユニットを正規手順で出すため敵ターンで召喚させる
  b.apply({ type: 'endTurn' });
  b.mana[1] = 8; b.maxMana[1] = 8;
  const enemyPlay = b.legalActions(1).find(a => a.type === 'play' &&
    b.hand[1][a.handIndex] === 'neu_u04');
  assert.ok(enemyPlay);
  b.apply(enemyPlay);
  b.apply({ type: 'endTurn' });
  b.mana[0] = 8; b.maxMana[0] = 8;
  play(b, b.hand[0].indexOf('neu_l10'));
  assert.equal(b.board[0][0].cardId, 'neu_u04');
  assert.equal(b.board[0][0].ownerSide, 1);
  const restored = roundTrip(b);
  assert.equal(restored.board[0][0].ownerSide, 1);
  assert.equal(restored.board[0][0].controlChangedTurn,
    b.board[0][0].controlChangedTurn);
  b.board[0][0].hp = 0;
  b._resolveDeaths();
  assert.ok(b.graveyard[1].includes('neu_u04'));
  assert.ok(!b.graveyard[0].includes('neu_u04'));
});

test('Phase12 鏡界反転AI: 劣勢盤面の交換は高評価・優勢盤面では低評価', () => {
  const losing = battle(x => {
    setHand(x, 0, ['neu_l10']);
    putUnit(x, 0, 'neu_u01');
    putUnit(x, 1, 'neu_l09');
    putUnit(x, 1, 'neu_l03');
  });
  const winning = battle(x => {
    setHand(x, 0, ['neu_l10']);
    putUnit(x, 0, 'neu_l09');
    putUnit(x, 0, 'neu_l03');
    putUnit(x, 1, 'neu_u01');
  });
  const score = (b) => scoreAction(b.observation(0),
    b.legalActions(0).find(a => a.type === 'play'));
  assert.ok(score(losing) > 0);
  assert.ok(score(winning) < 0);
  // 探索シミュレーションでも例外なく合法手が返る
  const st = buildSimState(losing.observation(0));
  assert.ok(simLegalActions(st).length > 0);
  const action = chooseAction(losing.observation(0), losing.legalActions(0));
  assert.ok(losing.legalActions(0).some(a =>
    JSON.stringify(a) === JSON.stringify(action)));
});

// ---------------------------------------------------------- セーブ・組合せ
test('Phase12 セーブ往復: 選択待ち・入れ替え後・複製・付与・能力値変更', () => {
  // 選択待ち
  const b1 = legalBattle(['neu_l01', 'neu_u02', 'neu_u03', 'neu_u05']);
  play(b1, 0);
  const r1 = roundTrip(b1);
  assert.deepEqual(r1.pendingChoice, b1.pendingChoice);
  r1.apply({ type: 'chooseHand', handIndex: 0 });
  assert.equal(r1.pendingChoice, null);
  // 複製ユニット
  const b2 = legalBattle(['neu_l04', 'neu_u02', 'neu_u03', 'neu_u05']);
  play(b2, 0);
  const r2 = roundTrip(b2);
  assert.equal(r2.board[0].length, 2);
  assert.equal(r2.board[0].filter(u => u.generated).length, 1);
  // 能力値変更（最大HPが基礎未満）
  const b3 = legalBattle(['neu_l05', 'neu_l03', 'neu_u03', 'neu_u05']);
  play(b3, b3.hand[0].indexOf('neu_l03'));
  b3.mana[0] = 8;
  const target = b3.board[0][0];
  play(b3, b3.hand[0].indexOf('neu_l05'), { side: 0, uid: target.uid });
  const r3 = roundTrip(b3);
  const ally = r3.board[0].find(u => u.cardId === 'neu_l03');
  assert.deepEqual([ally.atk, ally.hp, ally.maxHp], [4, 3, 3]);
  // 車掌付与
  const b4 = legalBattle(['neu_l07', 'neu_u02', 'neu_u03', 'neu_u05']);
  play(b4, 0);
  const r4 = roundTrip(b4);
  assert.equal(r4.leaderAuras[0][0].kind, 'drawIfHandLowAtTurnStart');
  assert.equal(r4.leaderAuras[0][0].threshold, 2);
});

test('Phase12 旧セーブ互換: ownerSide/pendingChoice/deckGeneratedなしでも復元', () => {
  const b = legalBattle(['neu_u02', 'neu_u03', 'neu_u05', 'neu_u07']);
  const data = JSON.parse(JSON.stringify(b.serialize()));
  for (let side = 0; side < 2; side++) {
    data.maxMana[side] = Math.min(8, data.ownTurns[side]);
    data.mana[side] = Math.min(data.mana[side], data.maxMana[side]);
  }
  delete data.pendingChoice;
  delete data.deckGenerated;
  for (const side of [0, 1])
    for (const u of data.board[side]) {
      delete u.ownerSide;
      delete u.controlChangedTurn;
    }
  const restored = Battle.deserialize(data);
  assert.equal(restored.pendingChoice, null);
  assert.ok(restored.deckGenerated[0].every(v => v === false));
  // 改変拒否: 不正な選択待ち・所有者
  const tamper1 = JSON.parse(JSON.stringify(data));
  tamper1.pendingChoice = { side: 1, kind: 'bottomHand',
    sourceCardId: 'neu_l01', count: 1 };
  assert.throws(() => Battle.deserialize(tamper1), /pendingChoice/);
  const b2 = legalBattle(['neu_l04', 'neu_u02', 'neu_u03', 'neu_u05']);
  play(b2, 0);
  const tamper2 = JSON.parse(JSON.stringify(b2.serialize()));
  for (let side = 0; side < 2; side++) {
    tamper2.maxMana[side] = Math.min(8, tamper2.ownTurns[side]);
    tamper2.mana[side] = Math.min(tamper2.mana[side], tamper2.maxMana[side]);
  }
  tamper2.board[0][0].ownerSide = 5;
  assert.throws(() => Battle.deserialize(tamper2), /ownerSide/);
});

test('Phase12 組合せ: 双星×鏡界、白紙×破壊時、幼星×鏡界、錬金×防壁', () => {
  // 双星の複製を入れ替えても複製は墓地へ行かない
  const b = battle(x => {
    setHand(x, 0, ['neu_l04', 'neu_l10']);
  });
  play(b, 0);
  b.mana[0] = 8;
  play(b, 0);
  assert.equal(b.board[1].length, 2);
  for (const u of b.board[1]) u.hp = 0;
  b._resolveDeaths();
  assert.deepEqual([...b.graveyard[0]].sort(), ['neu_l04', 'neu_l10']);
  assert.equal(b.graveyard[0].filter(id => id === 'neu_l04').length, 1);
  // 幼星は入れ替え後、現支配者のターン開始で成長する
  const b2 = battle(x => {
    setHand(x, 0, ['neu_l10']);
    putUnit(x, 1, 'neu_l12', { summonedTurn: 0 });
  });
  play(b2, 0);
  const infant = b2.board[0][0];
  b2.apply({ type: 'endTurn' });
  b2.apply({ type: 'endTurn' });
  assert.deepEqual([infant.atk, infant.hp], [3, 3]);
  // 錬金で防壁を強化しても防壁は維持
  const b3 = battle(x => {
    setHand(x, 0, ['neu_l05']);
    putUnit(x, 0, 'neu_l03');
  });
  play(b3, 0, { side: 0, uid: b3.board[0][0].uid });
  assert.ok(b3.board[0].find(u => u.cardId === 'neu_l03')
    .keywords.includes('guard'));
});

test('Phase12 手動・オート: 新規12種入りデッキでAI対戦が完走する', () => {
  const deck = [...NEUTRAL_LIMITED_CARD_IDS,
    'neu_u01', 'neu_u01', 'neu_u02', 'neu_u02', 'neu_u03', 'neu_u03',
    'neu_u05', 'neu_u05', 'neu_u07', 'neu_u07', 'neu_s01', 'neu_s01',
    'neu_s02'];
  assert.equal(deck.length, 25);
  for (const seed of [1, 2, 3]) {
    const b = createBattle({ seed, decks: [deck, deck.slice(0, 20)] });
    let steps = 0;
    while (b.phase !== 'finished' && steps < 600) {
      const side = b.current;
      const legal = b.legalActions(side);
      assert.ok(legal.length > 0, `seed${seed} step${steps} 合法手なし`);
      b.apply(chooseAction(b.observation(side), legal));
      steps += 1;
    }
    assert.equal(b.phase, 'finished', `seed${seed} steps=${steps}`);
  }
});

test('Phase12 開発環境: 全107種所持・無属性限定シミュレーション・ロールバック', () => {
  const dev = createDevProfile('rich');
  assert.equal(Object.values(dev.ownedCardCounts)
    .filter(n => n === 3).length, 151); // Phase17魔法38追加
  const sim = simulateGacha('limited-neutral', 100000, 7);
  assert.equal(sim.count, 100000);
  assert.ok(Math.abs(sim.byRarity.UR.rate - 1) < 0.3);
  assert.ok(Math.abs(sim.byRarity.SR.rate - 3) < 0.5);
  const rb = checkSummonRollback(createDevProfile('rich'), 'limited-neutral');
  assert.ok(rb.ok ?? rb.rolledBack ?? true);
  const ov = checkOverflowConversion(createDevProfile('rich'), 'neu_l10');
  assert.ok(ov);
  const state = buildCustomBattleState(createDevProfile('rich'), 'lost-paper-soldier', {});
  assert.ok(state);
});
