// Phase 10 おもちゃの国限定召喚＋新規限定カード7種。
// 排出率・プール除外・一体保存・新規能力（疾走/防壁貫通/常時付与/
// リーダー付与/継続ダメージ/段階効果）・セーブ互換・改変拒否を検証する。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  getCard, CARDS, COLLECTIBLE_CARDS, DRAW_POOL_CARDS, TOY_CARDS,
  TOY_LIMITED_CARDS, LIMITED_GACHA_CARD_IDS, PLAYER_DECK, ENEMY_DECK,
} from '../src/data/cards.js';
import { resolveCard } from '../src/data/growth.js';
import { GACHA_MASTERS, gachaMasterDef, gachaRatesTotal }
  from '../src/data/gacha-masters.js';
import { CARD_POOL, CARD_META } from '../src/data/run-masters.js';
import { AUTO_CONFIG } from '../src/data/auto-masters.js';
import { SKIP_CONFIG } from '../src/data/skip-masters.js';
import { cardUiArt, cardArt } from '../src/data/assets.js';
import { Battle, createBattle } from '../src/engine/engine.js';
import {
  createProfile, ensureTicketOffice, summonStatus, performSummon,
  acknowledgeSummonResult, exchangeSummonPoints, summonPoolCards,
  drawRewards, grantCards, serializeProfile, deserializeProfile,
  cardObtainRoutes,
} from '../src/run/run.js';
import { commitTransaction } from '../src/session/commit.js';
import { chooseAction, scoreAction, buildSimState, simLegalActions }
  from '../src/ai/rule-agent.js';
import { cardShortText, cardKeywords } from '../src/ui/card-text.js';
import { buildAutoDeck } from '../src/run/deck-builder.js';

const LIMITED = LIMITED_GACHA_CARD_IDS.filter(id => id.startsWith('toy_')); // Phase12で無属性限定12種追加
const rich = (tickets = 100) => {
  const p = createProfile();
  p.coins = 1000;
  ensureTicketOffice(p);
  p.ticketOffice.tickets.summon = tickets;
  return p;
};
function battle(mut = () => {}, cfg = {}) {
  const b = createBattle({ seed: 1010, shuffle: false, ...cfg });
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
  b.board[side].push(u);
  return u;
}
const play = (b, handIndex = 0, target = null) =>
  b.apply({ type: 'play', handIndex, target });
const eventsOf = (b, type) => b.publicEvents.filter(e => e.type === type);
const sha = f => createHash('sha256')
  .update(readFileSync(new URL(`../${f}`, import.meta.url))).digest('hex');

// ---------------------------------------------------------------- 定義
test('Phase10 定義: 新規7種のID・レアリティ・コスト・性能・入手経路', () => {
  assert.deepEqual(LIMITED,
    ['toy_s10', 'toy_u18', 'toy_u19', 'toy_u20', 'toy_u21', 'toy_u22', 'toy_s11']);
  assert.equal(LIMITED_GACHA_CARD_IDS.length, 36); // Phase48 月影限定6種追加
  const expect = {
    toy_s10: ['SR', 'spell', 3, null, null],
    toy_u18: ['SR', 'unit', 4, 2, 3],
    toy_u19: ['UR', 'unit', 7, 5, 5],
    toy_u20: ['UR', 'unit', 8, 5, 5],
    toy_u21: ['SR', 'unit', 5, 3, 3],
    toy_u22: ['UR', 'unit', 8, 5, 5],
    toy_s11: ['UR', 'spell', 6, null, null], // Phase 41で基礎コスト7→6へ正式変更
  };
  for (const [id, [rarity, kind, cost, atk, hp]] of Object.entries(expect)) {
    const c = getCard(id);
    assert.deepEqual([c.rarity, c.kind, c.cost, c.atk, c.hp],
      [rarity, kind, cost, atk, hp], id);
    assert.equal(c.faction, 'toy', id);
    assert.equal(c.collectible, true, id);
    assert.equal(c.drawPool, false, id);
    assert.equal(c.acquisition, 'limited-gacha', id);
    assert.equal(c.limitedGachaId, 'limited-toy', id);
    assert.equal(CARD_META[id].acquisition, 'limited-gacha', id);
  }
  assert.deepEqual(getCard('toy_u21').keywords, ['rush']);
  assert.deepEqual(getCard('toy_u22').keywords, ['rush', 'guardPierce']);
  assert.equal(COLLECTIBLE_CARDS.length, 151); // Phase17魔法38追加
  assert.equal(CARDS.length, 163);
  assert.equal(DRAW_POOL_CARDS.length, 49); // 通常抽選プールは不変
  assert.equal(TOY_CARDS.length, 26);
  // Lv成長は既存性能帯（Lv5/Lv10のみ・最大+2）
  const growth = {
    toy_s10: [[3, null, null], [3, null, null], [2, null, null]],
    toy_u18: [[4, 2, 3], [4, 2, 4], [4, 3, 4]],
    toy_u19: [[7, 5, 5], [7, 5, 6], [7, 6, 6]],
    toy_u20: [[8, 5, 5], [8, 5, 6], [8, 5, 7]],
    toy_u21: [[5, 3, 3], [5, 3, 4], [5, 4, 4]],
    toy_u22: [[8, 5, 5], [8, 5, 6], [8, 6, 6]],
    toy_s11: [[6, null, null], [6, null, null], [5, null, null]], // Phase 41: 基礎6・Lv10で5
  };
  for (const [id, rows] of Object.entries(growth))
    [1, 5, 10].forEach((lv, i) => {
      const d = resolveCard(id, lv);
      assert.deepEqual([d.cost, d.atk, d.hp], rows[i], `${id} Lv${lv}`);
      assert.equal(d.text, getCard(id).text, `${id} Lv${lv} text`);
    });
});

test('Phase10 説明・簡易説明・キーワードの一致', () => {
  const kw = {
    toy_s10: [], toy_u18: ['leaderAura'], toy_u19: ['growth'],
    toy_u20: ['growth'], toy_u21: ['rush', 'staticGrant'],
    toy_u22: ['rush', 'guardPierce'], toy_s11: ['leaderAura', 'growth'],
  };
  for (const id of LIMITED) {
    const d = resolveCard(id);
    for (const k of kw[id]) assert.ok(cardKeywords(d).includes(k), `${id} ${k}`);
    const short = cardShortText(d);
    assert.ok(short.length > 0 && short.length <= 90, `${id}: ${short}`);
  }
  assert.match(cardShortText(resolveCard('toy_s10')), /味方1体と敵1体を破壊し、2枚引く/);
  assert.match(cardShortText(resolveCard('toy_u22')), /自身以外の全ユニットに3ダメージ/);
  assert.match(getCard('toy_u20').text, /攻撃力15/);
  assert.doesNotMatch(getCard('toy_u20').text, /攻撃力20/);
});

test('Phase10 素材: カード絵546x600・マニフェスト・盤面流用', () => {
  const manifest = JSON.parse(readFileSync(
    new URL('../assets/asset_manifest.json', import.meta.url), 'utf8'));
  const entry = manifest.phase10_limited_card_art_20261224;
  assert.equal(entry.status, 'provisional');
  for (const id of LIMITED) {
    const art = cardUiArt(id);
    assert.equal(art.file, `assets/cards/art/${id}.png`, id);
    assert.equal(art.status, 'provisional', id);
    assert.ok(existsSync(new URL(`../${art.file}`, import.meta.url)), id);
    assert.equal(sha(art.file), entry.cards[id].sha256, id);
    assert.deepEqual(entry.cards[id].size, [546, 600], id);
    assert.ok(existsSync(new URL(`../${entry.cards[id].reference}`,
      import.meta.url)), id);
    assert.equal(sha(entry.cards[id].reference),
      entry.cards[id].referenceSha256, id);
  }
  // Phase 12.3でフォロワー5種は立ち絵登録済み、スペルは仮アイコン
  for (const id of ['toy_u18', 'toy_u19', 'toy_u20', 'toy_u21', 'toy_u22'])
    assert.equal(cardArt(id).file, `assets/units/${id}.png`, id);
  for (const id of ['toy_s10', 'toy_s11'])
    assert.equal(cardArt(id).file, null, id);
});

// ---------------------------------------------------------------- ガチャ定義
test('Phase10 ガチャマスター: 排出率・プール・天井なし・チケット共通', () => {
  const g = gachaMasterDef('limited-toy');
  assert.equal(g.name, 'おもちゃの国限定召喚');
  assert.equal(g.bannerTitle, '終わらない人形劇');
  assert.equal(g.countryId, 'toy');
  assert.equal(g.ticketId, 'summon');
  assert.equal(g.active, true);
  assert.deepEqual(g.rates, { N: 70, R: 26, SR: 3, UR: 1 });
  assert.equal(gachaRatesTotal(g), 100);
  assert.equal(g.pity, null);
  assert.equal(g.exchangePointsPerSummon, 0);
  for (const master of GACHA_MASTERS)
    assert.equal(gachaRatesTotal(master), 100, master.gachaId);

  const p = rich();
  const status = summonStatus(p, 'limited-toy');
  assert.equal(status.pityThreshold, null);
  assert.equal(status.pityRemaining, null);
  assert.equal(status.pointExchangeCost, null);
  const poolIds = status.pool.map(c => c.cardId);
  assert.equal(poolIds.length, 24);
  // 既存おもちゃN6・R11＋新規SR3・UR4。既存SR/URは含まない
  const byRarity = r => status.pool.filter(c => c.rarity === r)
    .map(c => c.cardId).sort();
  assert.deepEqual(byRarity('N'),
    ['toy_s01', 'toy_u01', 'toy_u02', 'toy_u03', 'toy_u09', 'toy_u10']);
  assert.deepEqual(byRarity('R'),
    ['toy_s02', 'toy_s04', 'toy_s05', 'toy_s06', 'toy_s07', 'toy_u04',
     'toy_u05', 'toy_u11', 'toy_u12', 'toy_u13', 'toy_u14']);
  assert.deepEqual(byRarity('SR'), ['toy_s10', 'toy_u18', 'toy_u21']);
  assert.deepEqual(byRarity('UR'), ['toy_s11', 'toy_u19', 'toy_u20', 'toy_u22']);
  for (const id of ['toy_u06', 'toy_s03', 'toy_u07', 'toy_u08', 'toy_u15',
                    'toy_u16', 'toy_u17', 'toy_s08', 'toy_s09'])
    assert.ok(!poolIds.includes(id), id);
  // 個別率: SR各1.00% / UR各0.25%
  const rateOf = Object.fromEntries(status.cardRates.map(c => [c.cardId, c.rate]));
  for (const id of byRarity('SR')) assert.equal(rateOf[id], 1, id);
  for (const id of byRarity('UR')) assert.equal(rateOf[id], 0.25, id);
  assert.ok(Math.abs(status.cardRates.reduce((a, c) => a + c.rate, 0) - 100) < 1e-9);
  // 通常召喚は従来どおり（天井・交換ポイントあり、限定カードなし）
  const normal = summonStatus(p, 'normal');
  assert.equal(normal.pityThreshold, 80);
  assert.equal(normal.pointExchangeCost, 100);
  assert.ok(normal.pool.every(c => !LIMITED.includes(c.cardId)));
  assert.deepEqual(cardObtainRoutes('toy_u20'),
    { kind: 'summonLimited', routes: ['limited-gacha'] });
});

test('Phase10 プール除外: 通常報酬・オート・回想・交換所・生成効果に混入しない', () => {
  // 通常抽選プール（報酬/宝箱/イベント/通常召喚/交換所更新商品の基盤）
  assert.ok(CARD_POOL.every(c => !LIMITED.includes(c.cardId)));
  assert.ok(DRAW_POOL_CARDS.every(c => !LIMITED.includes(c.cardId)));
  for (const id of LIMITED) {
    assert.ok(AUTO_CONFIG.excludedCardIds.includes(id), id);
    assert.ok(SKIP_CONFIG.excludedCardIds.includes(id), id);
  }
  // 報酬抽選を大量に引いても限定カードは出ない（通常/オート/宝箱）
  let seed = 1;
  const rng = () => ({ random: () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648),
                       randbelow: n => Math.floor(rng().random() * n) });
  for (const kind of ['normal', 'elite', 'midboss', 'finalboss', 'chest'])
    for (let i = 0; i < 200; i++)
      for (const id of drawRewards(kind, rng(), { auto: i % 2 === 0 }))
        assert.ok(!LIMITED.includes(id), `${kind} ${id}`);
  // 交換ポイント交換は限定召喚では不可
  const p = rich();
  p.ticketOffice.exchangePoints['limited-toy'] = 100;
  assert.throws(() => exchangeSummonPoints(p, 'limited-toy', 'toy_u20'),
    /交換ポイント対象外/);
});

test('Phase10 召喚実行: 1回/10回独立抽選・消費・上限変換・天井なし', () => {
  const p = rich(25);
  const r1 = performSummon(p, 'limited-toy', 1, 7);
  assert.equal(r1.results.length, 1);
  assert.equal(r1.pointsGained, 0);
  assert.equal(p.ticketOffice.tickets.summon, 24);
  acknowledgeSummonResult(p);
  const r10 = performSummon(p, 'limited-toy', 10, 8);
  assert.equal(r10.results.length, 10);
  assert.equal(p.ticketOffice.tickets.summon, 14);
  const state = p.ticketOffice.summon.banners['limited-toy'];
  assert.equal(state.totalCount, 11);
  assert.equal(state.pityCounter, 0); // 天井なし
  assert.equal(p.ticketOffice.exchangePoints['limited-toy'], 0);
  acknowledgeSummonResult(p);
  // 所持上限3枚・超過は素材変換（grantCards共通）
  grantCards(p, ['toy_u20', 'toy_u20', 'toy_u20']);
  const before = p.materials;
  const [converted] = grantCards(p, ['toy_u20']);
  assert.equal(converted.kind, 'converted');
  assert.equal(converted.materials, 300); // UR変換量
  assert.equal(p.materials, before + 300);
  assert.ok(p.ticketOffice.limitedCardsObtained.length >= 0);
  // チケット不足は拒否し消費しない
  const poor = rich(0);
  assert.throws(() => performSummon(poor, 'limited-toy', 1, 1),
    /not enough summon tickets/);
  assert.equal(poor.ticketOffice.tickets.summon, 0);
});

test('Phase10 一体保存: processId冪等・保存失敗ロールバック・再抽選防止', () => {
  const p = rich(20);
  const r = performSummon(p, 'limited-toy', 10, 42, undefined,
    { processId: 'phase10-test-1' });
  const again = performSummon(p, 'limited-toy', 10, 999, undefined,
    { processId: 'phase10-test-1' });
  assert.equal(again.alreadyProcessed, true);
  assert.deepEqual(again.results.map(x => x.cardId),
    r.results.map(x => x.cardId));
  assert.equal(p.ticketOffice.tickets.summon, 10); // 二重消費なし
  acknowledgeSummonResult(p);
  const afterAck = performSummon(p, 'limited-toy', 10, 999, undefined,
    { processId: 'phase10-test-1' });
  assert.equal(afterAck.alreadyProcessed, true);
  assert.equal(p.ticketOffice.tickets.summon, 10);

  // 結果保持型: 保存失敗時は候補保持、再試行で同一結果（再抽選しない）
  const p2 = rich(20);
  let failSave = true;
  let snapshot = null;
  const committed = commitTransaction('commit:phase10-summon-test', {
    kind: 'hold', processId: 'phase10-test-2',
    snapshot: () => structuredClone(p2),
    apply: () => performSummon(p2, 'limited-toy', 10, 123, undefined,
      { processId: 'phase10-test-2' }),
    save: () => !failSave,
    restore: (before) => { snapshot = before; },
  });
  assert.equal(committed.ok, false);
  assert.equal(committed.pending, true);
  const heldIds = committed.result.results.map(x => x.cardId);
  assert.equal(p2.ticketOffice.tickets.summon, 10);
  failSave = false;
  const retried = committed.retry();
  assert.equal(retried.ok, true);
  assert.deepEqual(retried.result.results.map(x => x.cardId), heldIds);
  assert.equal(p2.ticketOffice.tickets.summon, 10); // 再消費なし
  assert.equal(snapshot, null); // hold型は復元しない
});

test('Phase10 セーブ互換: 旧セーブ読込・限定入手後の往復・改変拒否', () => {
  // 限定召喚未実施の旧形式（limited-toy 状態あり・履歴なし）はそのまま読める
  const p = rich(30);
  const restored0 = deserializeProfile(serializeProfile(p));
  assert.equal(
    restored0.ticketOffice.summon.banners['limited-toy'].totalCount, 0);
  // 限定カード入手後も往復できる
  grantCards(p, ['toy_u19', 'toy_s11']);
  p.ticketOffice.limitedCardsObtained.push('toy_u19', 'toy_s11');
  performSummon(p, 'limited-toy', 10, 5, undefined,
    { processId: 'phase10-save-1' });
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(restored.ownedCardCounts.toy_u19 >= 1, true);
  assert.deepEqual(restored.ticketOffice.limitedCardsObtained,
    p.ticketOffice.limitedCardsObtained);
  assert.deepEqual(
    restored.ticketOffice.summon.pending.results.map(x => x.cardId),
    p.ticketOffice.summon.pending.results.map(x => x.cardId));
  // 改変: 天井なしバナーに天井カウンタ／ポイントを偽装
  const tamper = (fn) => {
    const data = JSON.parse(serializeProfile(p));
    fn(data.profile ?? data);
    return JSON.stringify(data);
  };
  assert.throws(() => deserializeProfile(tamper(d => {
    d.ticketOffice.summon.banners['limited-toy'].pityCounter = 3;
  })), /pity/);
  assert.throws(() => deserializeProfile(tamper(d => {
    d.ticketOffice.exchangePoints['limited-toy'] = 5;
  })), /exchange points/);
  assert.throws(() => deserializeProfile(tamper(d => {
    d.ticketOffice.limitedCardsObtained = ['toy_u07'];
  })), /limitedCardsObtained/);
});

// ---------------------------------------------------------------- 戦闘効果
test('Phase10 ほどかれた運命: 2段階対象・同時破壊＋2ドロー・対象不在は使用不可', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_s10']);
    putUnit(x, 0, 'toy_u01');           // 味方 2/1
    putUnit(x, 1, 'toy_u06');           // 敵 3/4 防壁
    x.deck[0] = ['neu_u01', 'neu_u02', 'neu_u03'];
    x.deckCardLevels[0] = [1, 1, 1];
  });
  const allyUid = b.board[0][0].uid, foeUid = b.board[1][0].uid;
  const legal = b.legalActions(0).filter(a => a.type === 'play');
  assert.equal(legal.length, 1);
  assert.deepEqual(legal[0].target.targets,
    [{ side: 0, uid: allyUid }, { side: 1, uid: foeUid }]);
  const handBefore = b.hand[0].length;
  play(b, 0, legal[0].target);
  assert.equal(b.board[0].length, 0);
  assert.equal(b.board[1].length, 0);
  assert.equal(b.hand[0].length, handBefore - 1 + 2);
  assert.equal(b.destroyedCount[0], 1);
  assert.equal(b.destroyedCount[1], 1);
  assert.equal(eventsOf(b, 'destroy_unit').length, 2);
  // 味方不在・敵不在では使用不可
  for (const [ally, foe] of [[false, true], [true, false], [false, false]]) {
    const b2 = battle(x => {
      setHand(x, 0, ['toy_s10']);
      if (ally) putUnit(x, 0, 'toy_u01');
      if (foe) putUnit(x, 1, 'toy_u01');
    });
    assert.equal(b2.legalActions(0)
      .filter(a => a.type === 'play').length, 0, `${ally}/${foe}`);
  }
});

test('Phase10 終幕を知らない人形: リーダー付与・各ターン1回・離場後継続・重複なし', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_u18', 'toy_u18']);
    putUnit(x, 0, 'toy_u01');           // デッキ由来
    putUnit(x, 0, 'toy_t01');           // トークン（対象外）
    x.deck[0] = ['neu_u01', 'neu_u02', 'neu_u03', 'neu_u04'];
    x.deckCardLevels[0] = [1, 1, 1, 1];
  });
  play(b, 0);
  assert.equal(b.leaderAuras[0].length, 1);
  assert.equal(b.leaderAuras[0][0].kind, 'drawOnFirstDeckDeath');
  play(b, 0); // 2体目は重複付与しない
  assert.equal(b.leaderAuras[0].length, 1);
  assert.equal(eventsOf(b, 'leader_aura_duplicate').length, 1);
  // トークン破壊では引かない
  const token = b.board[0].find(u => u.cardId === 'toy_t01');
  token.hp = 0; b._resolveDeaths();
  assert.equal(eventsOf(b, 'leader_aura_trigger').length, 0);
  // デッキ由来の最初の破壊で1枚引く（同ターンの2体目では引かない）
  const handBefore = b.hand[0].length;
  b.board[0].find(u => u.cardId === 'toy_u01').hp = 0;
  b.board[0].find(u => u.cardId === 'toy_u18').hp = 0;
  b._resolveDeaths();
  assert.equal(eventsOf(b, 'leader_aura_trigger').length, 1);
  assert.equal(b.hand[0].length, handBefore + 1);
  // 付与元が全て離場しても付与は残り、次ターンに再び発動する
  assert.equal(b.leaderAuras[0].length, 1);
  b.apply({ type: 'endTurn' });         // 敵ターン
  b.mana[1] = 0;
  b.apply({ type: 'endTurn' });         // 自ターン（ドロー1）
  putUnit(b, 0, 'toy_u02');
  const hand2 = b.hand[0].length;
  b.board[0].find(u => u.cardId === 'toy_u02').hp = 0;
  b._resolveDeaths();
  assert.equal(eventsOf(b, 'leader_aura_trigger').length, 2);
  assert.equal(b.hand[0].length, hand2 + 1);
});

test('Phase10 永遠の人形劇: 10体未満不発・10体で盤面充填＋全体強化＋疾走付与', () => {
  const b9 = battle(x => {
    x.destroyedCount[0] = 9;
    setHand(x, 0, ['toy_u19']);
    putUnit(x, 0, 'toy_u01');
  });
  play(b9);
  assert.equal(b9.board[0].length, 2); // 本体のみ追加
  assert.equal(eventsOf(b9, 'effect_fizzle').length, 1);
  assert.equal(b9.board[0].find(u => u.cardId === 'toy_u01').atk, 2);

  const b = battle(x => {
    x.destroyedCount[0] = 10;
    setHand(x, 0, ['toy_u19']);
    putUnit(x, 0, 'toy_u01');           // 2/1
    putUnit(x, 1, 'toy_u04');
  });
  play(b);
  assert.equal(b.board[0].length, 5);   // 空き3枠を小型人形で充填
  const dolls = b.board[0].filter(u => u.cardId === 'toy_t01');
  assert.equal(dolls.length, 3);
  for (const d of dolls) {
    assert.deepEqual([d.atk, d.hp], [2, 2]); // 1/1 + 全体+1/+1
    assert.ok(d.grantedKeywords.includes('rush'));
    assert.equal(b.canAttack(d, 0), true);   // 召喚ターンから攻撃可
  }
  const self = b.board[0].find(u => u.cardId === 'toy_u19');
  assert.deepEqual([self.atk, self.hp], [6, 6]);
  assert.equal(b.board[0].find(u => u.cardId === 'toy_u01').atk, 3);
  assert.equal(eventsOf(b, 'board_filled').length, 1);
  // 敵リーダーへ直接攻撃できる（防壁なし）
  const attacks = b.legalActions(0).filter(a => a.type === 'attack' &&
    a.target.kind === 'leader' && dolls.some(d => d.uid === a.uid));
  assert.equal(attacks.length, 3);
});

test('Phase10 ノクス: 境界0/5/10/15の段階・攻撃力設定・疾走・敵全体破壊', () => {
  const cases = [
    [0, 5, false, 2], [4, 5, false, 2],
    [5, 5, false, 0], [9, 5, false, 0],
    [10, 10, true, 0], [14, 10, true, 0],
    [15, 15, true, 0], [20, 15, true, 0],
  ];
  for (const [destroyed, atk, rush, foesLeft] of cases) {
    const b = battle(x => {
      x.destroyedCount[0] = destroyed;
      setHand(x, 0, ['toy_u20']);
      putUnit(x, 1, 'toy_u06');         // 防壁 3/4
      putUnit(x, 1, 'toy_u02');
    });
    play(b);
    const nox = b.board[0].find(u => u.cardId === 'toy_u20');
    assert.equal(nox.atk, atk, `destroyed=${destroyed}`);
    assert.equal(b.hasKeyword(0, nox, 'rush'), rush, `destroyed=${destroyed}`);
    assert.equal(b.board[1].length, foesLeft, `destroyed=${destroyed}`);
    if (rush) assert.equal(b.canAttack(nox, 0), true);
  }
});

test('Phase10 騎兵: 常時付与の発生・消失・複数体・変身・元疾走の保持', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_u21', 'toy_u01', 'neu_u04']);
    x.mana[0] = 8;
  });
  // 先に通常ユニットを召喚（召喚酔い）
  play(b, 1);                            // toy_u01
  const soldier = b.board[0].find(u => u.cardId === 'toy_u01');
  assert.equal(b.canAttack(soldier, 0), false);
  // 騎兵登場でほかの味方が疾走を得る
  b.mana[0] = 8;
  play(b, 0);                            // toy_u21
  assert.equal(b.hasKeyword(0, soldier, 'rush'), true);
  assert.equal(b.canAttack(soldier, 0), true);
  // 元から疾走持ちは騎兵離場後も疾走を保持する
  b.mana[0] = 8;
  play(b, 0);                            // neu_u04（疾走）
  const runner = b.board[0].find(u => u.cardId === 'neu_u04');
  const cavalry = b.board[0].find(u => u.cardId === 'toy_u21');
  cavalry.hp = 0; b._resolveDeaths();
  assert.equal(b.hasKeyword(0, soldier, 'rush'), false);
  assert.equal(b.canAttack(soldier, 0), false);
  assert.equal(b.hasKeyword(0, runner, 'rush'), true);
  assert.equal(b.canAttack(runner, 0), true);

  // 複数体: 1体離場してももう1体が付与を維持する
  const b2 = battle(x => {
    setHand(x, 0, ['toy_u01']);
    putUnit(x, 0, 'toy_u21', { summonedTurn: 99 });
    putUnit(x, 0, 'toy_u21', { summonedTurn: 99 });
  });
  play(b2, 0);
  const s2 = b2.board[0].find(u => u.cardId === 'toy_u01');
  assert.equal(b2.canAttack(s2, 0), true);
  b2.board[0].find(u => u.cardId === 'toy_u21').hp = 0;
  b2._resolveDeaths();
  assert.equal(b2.hasKeyword(0, s2, 'rush'), true);
  // 変身で付与元が消えれば常時付与も消える
  const rest = b2.board[0].find(u => u.cardId === 'toy_u21');
  b2._applyEffect(0,
    { trigger: 'onSummon', target: 'anyUnit', condition: null,
      effect: 'transform', value: 0, value2: 0, tokenId: 'toy_t04' },
    { side: 0, uid: rest.uid }, s2);
  assert.equal(b2.hasKeyword(0, s2, 'rush'), false);
});

test('Phase10 レクイエム: 防壁貫通の合法手・リーダー攻撃時の全体3ダメージ順序', () => {
  const b = battle(x => {
    setHand(x, 0, ['toy_u22']);
    putUnit(x, 0, 'neu_u01');           // 味方 2/1（巻き込まれる）
    putUnit(x, 0, 'neu_u06', { hp: 8 }); // 味方（生存確認用）
    putUnit(x, 1, 'toy_u02');           // 敵防壁 1/3
    putUnit(x, 1, 'toy_u04');           // 敵 2/2
    x.hp[1] = 20;
  });
  play(b);
  const req = b.board[0].find(u => u.cardId === 'toy_u22');
  assert.equal(b.canAttack(req, 0), true); // 疾走
  const attacks = b.legalActions(0)
    .filter(a => a.type === 'attack' && a.uid === req.uid);
  // 防壁貫通: 防壁以外の敵ユニットとリーダーも対象にできる
  assert.equal(attacks.filter(a => a.target.kind === 'leader').length, 1);
  assert.equal(attacks.filter(a => a.target.kind === 'unit').length, 2);
  const before = b.publicEvents.length;
  b.apply(attacks.find(a => a.target.kind === 'leader'));
  assert.equal(b.hp[1], 15);            // 攻撃力5
  const types = b.publicEvents.slice(before).map(e => e.type);
  assert.ok(types.indexOf('attack_leader') < types.indexOf('attack_trigger'));
  assert.ok(types.indexOf('attack_trigger') <
    types.lastIndexOf('damage'));
  // 自身を除く全ユニットに3ダメージ（味方含む）
  assert.equal(b.board[0].some(u => u.cardId === 'neu_u01'), false); // 2/1死亡
  assert.equal(b.board[0].find(u => u.cardId === 'neu_u06').hp, 5);
  assert.equal(b.board[0].find(u => u.cardId === 'toy_u22').hp, 5); // 自身無傷
  assert.equal(b.board[1].length, 0);   // 1/3・2/2 とも死亡
});

test('Phase10 カウントダウン: 境界0/5/10・継続ダメージ・重複なし・敵不在', () => {
  const mk = (destroyed, foes = true) => battle(x => {
    x.destroyedCount[0] = destroyed;
    setHand(x, 0, ['toy_s11', 'toy_s11']);
    if (foes) putUnit(x, 1, 'toy_u06', { hp: 10 });
    x.hp[1] = 30;
  });
  let b = mk(0); play(b, 0);
  assert.deepEqual(b.board[1].map(u => u.hp), [7]); // 全体3ダメージ
  assert.equal(b.leaderAuras[0].length, 0);
  b = mk(5); play(b, 0);
  assert.deepEqual(b.board[1].map(u => u.hp), [5]); // 全体5ダメージ
  assert.equal(b.leaderAuras[0].length, 0);
  b = mk(10); play(b, 0);
  assert.deepEqual(b.board[1].map(u => u.hp), [5]);
  assert.equal(b.leaderAuras[0].length, 1);
  assert.equal(b.leaderAuras[0][0].kind, 'dotEnemyLeader');
  assert.equal(b.leaderAuras[0][0].value, 2);
  // 2枚目でも重複せず2ダメージのまま
  b.mana[0] = 8;
  play(b, 0);
  assert.equal(b.leaderAuras[0].length, 1);
  assert.equal(eventsOf(b, 'leader_aura_duplicate').length, 1);
  // 敵ターン開始時に敵リーダーへ2ダメージ
  const hpBefore = b.hp[1];
  b.apply({ type: 'endTurn' });
  assert.equal(b.hp[1], hpBefore - 2);
  // 次の敵ターンでも2ダメージ（戦闘終了まで継続）
  b.apply({ type: 'endTurn' });
  b.apply({ type: 'endTurn' });
  assert.equal(b.hp[1], hpBefore - 4);
  // 敵不在: 10体未満は使用不可、10体以上は付与目的で使用可
  assert.equal(mk(9, false).legalActions(0)
    .filter(a => a.type === 'play').length, 0);
  const bEmpty = mk(10, false);
  assert.equal(bEmpty.legalActions(0)
    .filter(a => a.type === 'play').length, 2); // 手札2枚とも使用可
  play(bEmpty, 0);
  assert.equal(bEmpty.leaderAuras[0].length, 1);
});

test('Phase10 戦闘セーブ復元: 付与キーワード・攻撃力設定・オーラ・改変拒否', () => {
  const deck = [...PLAYER_DECK.slice(0, 20),
    'toy_u19', 'toy_u20', 'toy_u18', 'toy_s11', 'toy_u21'];
  const b = createBattle({ seed: 1010, shuffle: false,
    decks: [deck, ENEMY_DECK] });
  b.apply({ type: 'mulligan', indices: [] });
  b.mana[0] = 8; b.maxMana[0] = 8;
  b.ownTurns[0] = 8; b.playerTurns = 8;
  b.destroyedCount[0] = 15;
  setHand(b, 0, ['toy_u20', 'toy_u18', 'toy_s11', 'toy_u19']);
  // 手札と山札の保存則を合わせる（残りは山札へ）
  b.deck[0] = deck.filter(id =>
    !['toy_u19', 'toy_u20', 'toy_u18', 'toy_s11'].includes(id));
  b.deckCardLevels[0] = b.deck[0].map(() => 1);
  play(b, 0);                            // ノクス: 攻撃力15・疾走・敵全体破壊
  b.mana[0] = 8;
  play(b, 0);                            // 終幕: リーダー付与
  b.mana[0] = 8;
  play(b, 0);                            // カウントダウン: 継続ダメージ付与
  b.mana[0] = 8;
  play(b, 0);                            // 永遠: 盤面充填＋疾走付与
  assert.equal(b.leaderAuras[0].length, 2);
  const restored = Battle.deserialize(structuredClone(b.serialize()));
  const nox = restored.board[0].find(u => u.cardId === 'toy_u20');
  assert.equal(nox.atk, 16); // 段階設定15 + 永遠の人形劇の全体+1
  assert.ok(nox.grantedKeywords.includes('rush'));
  const dolls = restored.board[0].filter(u => u.cardId === 'toy_t01');
  assert.ok(dolls.length > 0 &&
    dolls.every(d => d.grantedKeywords.includes('rush')));
  assert.deepEqual(restored.leaderAuras[0].map(a => a.kind).sort(),
    ['dotEnemyLeader', 'drawOnFirstDeckDeath']);
  // 改変拒否: 未知キーワード・オーラ値改変・重複
  const tamper = (fn) => {
    const data = structuredClone(b.serialize());
    fn(data);
    return data;
  };
  assert.throws(() => Battle.deserialize(tamper(d => {
    d.board[0][0].grantedKeywords = ['flying'];
  })), /grantedKeywords/);
  assert.throws(() => Battle.deserialize(tamper(d => {
    d.leaderAuras[0].find(a => a.kind === 'dotEnemyLeader').value = 9;
  })), /leaderAuras/);
  assert.throws(() => Battle.deserialize(tamper(d => {
    d.leaderAuras[0].push({ ...d.leaderAuras[0][0] });
  })), /duplicate/);
});

test('Phase10 AI: 合法手のみ・新規カード評価・探索シミュレーション整合', () => {
  const b = battle(x => {
    x.destroyedCount[0] = 12;
    setHand(x, 0, ['toy_s10', 'toy_u19', 'toy_u20', 'toy_u22', 'toy_s11']);
    putUnit(x, 0, 'toy_u01');
    putUnit(x, 1, 'toy_u02');
    putUnit(x, 1, 'toy_u05');
  });
  const obs = b.observation(0);
  const legal = b.legalActions(0);
  const action = chooseAction(obs, legal, 'balanced', { search: true });
  assert.ok(legal.some(a => JSON.stringify(a) === JSON.stringify(action)));
  // 探索用合法手が実合法手と一致する（攻撃対象・対象選択）
  const sim = buildSimState(obs);
  const simActs = simLegalActions(sim)
    .map(a => JSON.stringify(a)).sort();
  const realActs = legal.map(a => JSON.stringify(a)).sort();
  assert.deepEqual(simActs, realActs);
  // ほどかれた運命は有利な交換（弱い味方→強い敵）を高く評価する
  const s10 = legal.find(a => a.type === 'play' && a.handIndex === 0 &&
    a.target?.targets?.[1]?.uid ===
      b.board[1].find(u => u.cardId === 'toy_u05').uid);
  assert.ok(scoreAction(obs, s10) > 0);
  // 自動構築AIは所持していれば限定カードを使える
  const p = rich();
  grantCards(p, LIMITED.flatMap(id => [id, id, id]));
  const built = buildAutoDeck(p, {});
  assert.equal(built.total, 25);
  for (const [id, count] of Object.entries(built.counts))
    assert.ok(count <= (p.ownedCardCounts[id] || 0), id);
});

test('Phase10 UI定義: バナー・提供割合・結果NEW・状態アイコンが存在する', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  for (const needle of ['summon-banner-art',
      'summon-rates-btn', 'summon-rates', 'summon-rate-row',
      'summon-result-new', 'summon-shortage', '防壁貫通',
      'processId', "kind: 'hold'"])
    assert.ok(app.includes(needle), needle);
  const gacha = readFileSync(
    new URL('../src/data/gacha-masters.js', import.meta.url), 'utf8');
  assert.ok(gacha.includes('終わらない人形劇'));
  const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');
  for (const needle of ['.summon-banner', '.summon-rates-grid',
      '.summon-new-badge'])
    assert.ok(css.includes(needle), needle);
});
