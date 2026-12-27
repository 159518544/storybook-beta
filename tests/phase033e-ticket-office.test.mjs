// Phase 03.3E 切符売り場・交換所・召喚: 路線・特別切符・交換所・
// 召喚/天井/交換ポイント・記念切符・移行・改変拒否・素材・UI定義
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  createProfile, createRun, retreat, finishReturn,
  serializeProfile, deserializeProfile, grantCards,
  ensureTicketOffice, routeStatus, isRouteUnlocked, purchaseRoute,
  purchaseSpecialTicket, consumeSpecialTicketForDeparture,
  shopStatus, purchaseShopProduct, refreshShopOnReturn,
  generateRotatingProducts, buySummonTickets, summonStatus, performSummon,
  acknowledgeSummonResult, exchangeSummonPoints, drawSummonCard,
  memorialTicketStatus, cardObtainRoutes, ticketOfficeStatus,
  PROFILE_VERSION, PREV_PROFILE_VERSION,
} from '../src/run/run.js';
import {
  TICKET_OFFICE_ASSETS, ticketOfficeFile, assetFile, ASSET_MANIFEST_VERSION,
} from '../src/data/assets.js';
import {
  TICKET_OFFICE_CONFIG, SUMMON_BANNERS, SPECIAL_TICKETS,
  TICKET_OFFICE_AREAS,
} from '../src/data/ticket-office.js';
import { PythonRandom } from '../src/engine/rng.js';

const sha = f => createHash('sha256')
  .update(readFileSync(new URL(`../${f}`, import.meta.url))).digest('hex');
const rich = () => {
  const p = createProfile();
  p.coins = 1000;
  ensureTicketOffice(p);
  return p;
};

test('設定: 仮値明記・排出確率合計100・施設4領域', () => {
  assert.equal(TICKET_OFFICE_CONFIG.provisional, true);
  const rates = SUMMON_BANNERS[0].rates;
  assert.deepEqual(rates, { N: 70, R: 23, SR: 6, UR: 1 });
  assert.equal(Object.values(rates).reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(TICKET_OFFICE_AREAS.map(a => a.id),
    ['summon', 'routes', 'memorial', 'shop']);
});

test('路線: おもちゃの国無料解放・未制作国購入不可・出発可否', () => {
  const p = rich();
  assert.equal(isRouteUnlocked(p, 'toy'), true);
  assert.equal(isRouteUnlocked(p, 'locked-country-2'), false);
  assert.throws(() => purchaseRoute(p, 'locked-country-2'), /未制作/);
  assert.throws(() => purchaseRoute(p, 'toy'), /再購入不要/);
  assert.throws(() => createRun(p, { country: 'locked-country-2' }),
    /not playable/);
  const routes = routeStatus(p);
  assert.equal(routes[0].unlocked, true);
  assert.equal(routes[1].purchasable, false);
});

test('路線購入基盤: 条件・価格・永続解放・再購入不要（将来国データで検証）', () => {
  const p = rich();
  const fakeRoutes = [
    { countryId: 'toy', name: 'おもちゃの国', implemented: true,
      priceGold: 0, freeUnlock: true, condition: null },
    { countryId: 'fake-country', name: '検証用国', implemented: true,
      priceGold: 120, freeUnlock: false,
      condition: { type: 'countryFirstClear', country: 'toy',
                   difficulty: 'normal' } },
  ];
  assert.throws(() => purchaseRoute(p, 'fake-country', fakeRoutes),
    /condition/);
  p.countryProgress.toy.normal.firstClear = true;
  p.countryProgress.toy.normal.clears = 1;
  p.flags.finalbossFirst = true;
  const before = p.coins;
  const r = purchaseRoute(p, 'fake-country', fakeRoutes);
  assert.equal(r.priceGold, 120);
  assert.equal(p.coins, before - 120);
  assert.equal(isRouteUnlocked(p, 'fake-country'), true);
  assert.throws(() => purchaseRoute(p, 'fake-country', fakeRoutes),
    /再購入不要/);
  const poor = rich();
  poor.coins = 10;
  poor.countryProgress.toy.normal.firstClear = true;
  assert.throws(() => purchaseRoute(poor, 'fake-country', fakeRoutes),
    /not enough coins/);
  assert.equal(isRouteUnlocked(poor, 'fake-country'), false);
});

test('特別切符: ピンクのみ実装済み・既存5種は未実装で購入・使用不可（Phase 09）', () => {
  const p = rich();
  // Phase 09: ピンクの切符だけが実装済み（贈り物の庭への切符）
  const pink = SPECIAL_TICKETS.find(t => t.ticketId === 'pink');
  assert.equal(pink.implemented, true);
  assert.equal(pink.name, 'ピンクの切符');
  const unimplemented = SPECIAL_TICKETS.filter(t => t.ticketId !== 'pink');
  assert.equal(unimplemented.length, 5);
  for (const def of unimplemented) {
    assert.equal(def.implemented, false);
    assert.throws(() => purchaseSpecialTicket(p, def.ticketId), /未実装/);
    assert.throws(() => consumeSpecialTicketForDeparture(p, def.ticketId,
      { country: 'toy', difficulty: 'normal', departureId: 'd1' }), /未実装/);
  }
  assert.equal(p.coins, 1000);
});

test('特別切符基盤: 購入・出発確定時消費・二重消費防止（実装済みデータで検証）', () => {
  const p = rich();
  const defs = [{ ticketId: 'gold', name: '黄金の切符', implemented: true,
    priceGold: 50, usableCountries: ['toy'], usableDifficulties: ['normal'] }];
  purchaseSpecialTicket(p, 'gold', defs);
  assert.equal(p.ticketOffice.tickets.special.gold, 1);
  // キャンセル時は消費しない（消費APIを呼ばない）
  assert.equal(p.ticketOffice.tickets.special.gold, 1);
  assert.throws(() => consumeSpecialTicketForDeparture(p, 'gold',
    { country: 'other', difficulty: 'normal', departureId: 'dep-1' }, defs),
    /not usable/);
  const r = consumeSpecialTicketForDeparture(p, 'gold',
    { country: 'toy', difficulty: 'normal', departureId: 'dep-1' }, defs);
  assert.equal(r.count, 0);
  // 冒険再開で同じ出発IDを再消費しない
  assert.throws(() => consumeSpecialTicketForDeparture(p, 'gold',
    { country: 'toy', difficulty: 'normal', departureId: 'dep-1' }, defs),
    /already consumed/);
  assert.throws(() => consumeSpecialTicketForDeparture(p, 'gold',
    { country: 'toy', difficulty: 'normal', departureId: 'dep-2' }, defs),
    /not owned/);
});

test('交換所: 常設購入・不足拒否・限定条件・未制作拒否', () => {
  const p = rich();
  const r = purchaseShopProduct(p, 'perm-summon-ticket-10');
  assert.equal(r.applied.summonTickets, 10);
  assert.equal(p.ticketOffice.tickets.summon, 10);
  assert.equal(p.coins, 1000 - 270);
  // 限定商品は条件未達成で購入不可
  assert.throws(() => purchaseShopProduct(p, 'limited-first-clear'),
    /condition/);
  assert.throws(() => purchaseShopProduct(p, 'limited-card-slot'), /未制作/);
  assert.throws(() => purchaseShopProduct(p, 'limited-cosmetic-slot'), /未制作/);
  const poor = rich();
  poor.coins = 5;
  const materials = poor.materials;
  assert.throws(() => purchaseShopProduct(poor, 'perm-fragments'),
    /not enough coins/);
  assert.equal(poor.coins, 5);
  assert.equal(poor.materials, materials);
});

test('交換所: 更新商品は決定的・購入1回限り・帰還時のみ更新', () => {
  const p = rich();
  assert.deepEqual(generateRotatingProducts(0),
    generateRotatingProducts(0));
  const shop = shopStatus(p);
  assert.equal(shop.rotating.length, 3);
  const target = shop.rotating[0];
  purchaseShopProduct(p, target.productId);
  assert.throws(() => purchaseShopProduct(p, target.productId),
    /already purchased/);
  // 開き直し（status再取得）では変わらない
  assert.equal(shopStatus(p).refreshCount, 0);
  assert.deepEqual(shopStatus(p).rotating.map(x => x.productId),
    shop.rotating.map(x => x.productId));
  // 冒険帰還で更新される
  const run = createRun(p, { seed: 123 });
  retreat(run);
  finishReturn(p, run);
  assert.equal(p.ticketOffice.shop.refreshCount, 1);
  assert.ok(p.ticketOffice.shop.rotating
    .every(e => e.productId.startsWith('rot-1-') && !e.purchased));
  finishReturn(p, run); // 冪等: 二重更新しない
  assert.equal(p.ticketOffice.shop.refreshCount, 1);
});

test('召喚: 切符不足・未開催・回数制限の拒否', () => {
  const p = rich();
  assert.throws(() => performSummon(p, 'normal', 1, 1),
    /not enough summon tickets/);
  p.ticketOffice.tickets.summon = 20;
  // Phase10: おもちゃの国限定召喚は開催中（詳細は phase10.test.mjs）
  assert.throws(() => performSummon(p, 'limited-card', 1, 1), /未開催/);
  // Phase15: 1..100回可（100連の所持分端数含む）。範囲外のみ拒否
  assert.throws(() => performSummon(p, 'normal', 101, 1), /1\.\.100/);
  assert.throws(() => performSummon(p, 'normal', 0, 1), /1\.\.100/);
  assert.equal(p.ticketOffice.tickets.summon, 20);
});

test('召喚: 10回で消費・獲得・重複変換・ポイント・pendingが一貫', () => {
  const p = rich();
  buySummonTickets(p, 10);
  const materialsBefore = p.materials;
  const r = performSummon(p, 'normal', 10, 42);
  assert.equal(r.results.length, 10);
  assert.equal(p.ticketOffice.tickets.summon, 0);
  assert.equal(r.exchangePoints, 10);
  const dupMaterials = r.results.reduce((s, x) => s + x.materials, 0);
  assert.equal(p.materials, materialsBefore + dupMaterials);
  for (const x of r.results) {
    assert.ok(p.unlockedCards.includes(x.cardId));
    assert.equal(x.materials,
      x.converted ? { N: 10, R: 30, SR: 100, UR: 300 }[x.rarity] : 0);
    assert.ok(x.ownedAfter >= 1 && x.ownedAfter <= 3);
  }
  // pending未確認では次の召喚不可、確認後は可能
  p.ticketOffice.tickets.summon = 1;
  assert.throws(() => performSummon(p, 'normal', 1, 7), /pending/);
  const ack = acknowledgeSummonResult(p);
  assert.equal(ack.results.length, 10);
  assert.equal(p.ticketOffice.summon.pending, null);
  const status = summonStatus(p, 'normal');
  assert.equal(status.totalCount, 10);
  assert.equal(status.pityRemaining, 80 - status.pityCounter);
});

test('召喚: 再読み込みで結果が変わらず二重付与しない', () => {
  const p = rich();
  p.ticketOffice.tickets.summon = 10;
  const r = performSummon(p, 'normal', 10, 99);
  const materials = p.materials;
  const restored = deserializeProfile(serializeProfile(p));
  assert.deepEqual(
    restored.ticketOffice.summon.pending.results.map(x => x.cardId),
    r.results.map(x => x.cardId));
  assert.equal(restored.materials, materials);
  assert.equal(restored.ticketOffice.tickets.summon, 0);
  assert.equal(restored.ticketOffice.exchangePoints.normal, 10);
});

test('天井: UR確定（URプールあり）と通常プールのSR繰り下げ', () => {
  const p = rich();
  p.ticketOffice.tickets.summon = 5;
  // URのあるプール（おもちゃ）を開催中バナーとして検証
  const banners = [{ bannerId: 'normal', name: '検証', kind: 'limited',
    active: true, poolFaction: 'toy',
    rates: { N: 70, R: 23, SR: 6, UR: 1 } }];
  p.ticketOffice.summon.banners.normal.pityCounter = 79;
  const r = performSummon(p, 'normal', 1, 5, banners);
  assert.equal(r.results[0].rolledRarity, 'UR');
  assert.equal(r.results[0].rarity, 'UR');
  assert.equal(r.results[0].cardId, 'toy_u07');
  assert.equal(r.pityCounter, 0);
  acknowledgeSummonResult(p);
  // 通常（無属性）プールはUR未制作のためSRへ繰り下がる
  p.ticketOffice.summon.banners.normal.pityCounter = 79;
  const r2 = performSummon(p, 'normal', 1, 5);
  assert.equal(r2.results[0].rolledRarity, 'UR');
  assert.equal(r2.results[0].rarity, 'SR');
  assert.equal(r2.pityCounter, 0);
});

test('交換ポイント: 指定カード交換・不足拒否・プール外拒否', () => {
  const p = rich();
  assert.throws(() => exchangeSummonPoints(p, 'normal', 'neu_u09'),
    /not enough exchange points/);
  p.ticketOffice.exchangePoints.normal = 100;
  p.ticketOffice.summon.banners.normal.totalCount = 100;
  const r = exchangeSummonPoints(p, 'normal', 'neu_u09');
  assert.equal(r.isNew, true);
  assert.ok(p.unlockedCards.includes('neu_u09'));
  assert.equal(p.ticketOffice.exchangePoints.normal, 0);
  p.ticketOffice.exchangePoints.normal = 100;
  assert.throws(() => exchangeSummonPoints(p, 'normal', 'toy_u07'),
    /not in summon pool/);
  const dup = exchangeSummonPoints(p, 'normal', 'neu_u09');
  assert.equal(dup.isNew, false);
  assert.equal(dup.kind, 'second'); // 2枚目は所持（変換しない）
  assert.equal(dup.materials, 0);
  assert.equal(p.ownedCardCounts.neu_u09, 2);
});

test('排出確率: 大標本で仮値と整合（URはSRへ繰り下げ）', () => {
  const banner = SUMMON_BANNERS[0];
  const rng = new PythonRandom('summon-rate-check');
  const counts = { N: 0, R: 0, SR: 0, UR: 0 };
  const rolled = { N: 0, R: 0, SR: 0, UR: 0 };
  const n = 40000;
  for (let i = 0; i < n; i++) {
    const d = drawSummonCard(rng, banner);
    counts[d.rarity]++;
    rolled[d.rolledRarity]++;
  }
  const rate = k => counts[k] / n * 100;
  assert.ok(Math.abs(rate('N') - 70) < 1.2, `N ${rate('N')}`);
  assert.ok(Math.abs(rate('R') - 23) < 1.2, `R ${rate('R')}`);
  assert.ok(Math.abs(rate('SR') - 7) < 1.0, `SR effective ${rate('SR')}`);
  assert.equal(counts.UR, 0); // 無属性UR未制作
  assert.ok(Math.abs(rolled.UR / n * 100 - 1) < 0.5, 'rolled UR ~1%');
});

test('入手経路: 無属性/国固有/ボス初回/トークンの分類', () => {
  assert.equal(cardObtainRoutes('neu_u01').kind, 'neutral');
  assert.ok(cardObtainRoutes('neu_u01').routes.includes('normal-summon'));
  assert.equal(cardObtainRoutes('toy_u01').kind, 'country');
  assert.equal(cardObtainRoutes('toy_u08').kind, 'bossFirst');
  assert.equal(cardObtainRoutes('toy_t01').kind, 'token');
});

test('記念切符: 既存履歴から判定し未達成は入手しない', () => {
  const p = rich();
  let status = memorialTicketStatus(p);
  assert.ok(status.every(m => !m.obtained));
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true;
  status = memorialTicketStatus(p);
  assert.equal(status.find(m => m.memorialId === 'memorial-toy-normal')
    .obtained, true);
  assert.equal(status.find(m => m.memorialId === 'memorial-toy-hard')
    .obtained, false);
  assert.equal(status.find(m => m.memorialId === 'memorial-special')
    .obtained, false);
});

test('旧セーブ移行: 03.3Dから資源・カード・デッキを保持し切符売り場を追加', async () => {
  const p = rich();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true;
  p.flags.upperCountry = true;
  p.unlockedLeaders.push('doll-girl');
  p.unlockedLaws.push('endless-play');
  const { recordLibraryEncounter, selectProfileLeader } =
    await import('../src/run/run.js');
  recordLibraryEncounter(p, 'forgotten-doll-girl');
  selectProfileLeader(p, 'traveler');
  grantCards(p, ['neu_u08']);
  const data = JSON.parse(serializeProfile(p));
  delete data.ticketOffice;
  data.version = PREV_PROFILE_VERSION;
  const migrated = deserializeProfile(JSON.stringify(data));
  assert.equal(migrated.version, PROFILE_VERSION);
  assert.equal(migrated.coins, 1000);
  assert.ok(migrated.unlockedCards.includes('neu_u08'));
  assert.deepEqual(migrated.deck, p.deck);
  assert.equal(migrated.ticketOffice.routes.unlocked[0], 'toy');
  // 記念切符は既存履歴から同期される
  assert.ok(migrated.ticketOffice.memorial.obtained
    .includes('memorial-toy-normal'));
});

test('改変セーブ拒否: 切符・更新商品・天井・pending・記念・路線の不正', () => {
  const base = () => {
    const p = rich();
    p.ticketOffice.tickets.summon = 10;
    performSummon(p, 'normal', 10, 3);
    return JSON.parse(serializeProfile(p));
  };
  const cases = [
    d => { d.ticketOffice.tickets.summon = -1; },
    d => { d.ticketOffice.tickets.special.gold = 1; },
    d => { d.ticketOffice.routes.unlocked.push('locked-country-2'); },
    d => { d.ticketOffice.shop.rotating[0].cardId = 'toy_u07'; },
    d => { d.ticketOffice.shop.refreshCount = 5; },
    d => { d.ticketOffice.summon.banners.normal.pityCounter = 80; },
    d => { d.ticketOffice.summon.banners.normal.totalCount = 999; },
    d => { d.ticketOffice.exchangePoints.normal = 9999; },
    d => { d.ticketOffice.summon.pending.results[0].materials = 999; },
    d => { d.ticketOffice.memorial.obtained.push('memorial-toy-hard'); },
    d => { d.ticketOffice.shop.limitedPurchased.push('limited-first-clear'); },
    d => { d.ticketOffice.limitedCardsObtained.push('neu_u01'); },
  ];
  for (const mutate of cases) {
    const data = base();
    mutate(data);
    assert.throws(() => deserializeProfile(JSON.stringify(data)),
      /invalid profile/);
  }
});

test('素材13点が登録されSHA一致・原本保持', () => {
  assert.equal(ASSET_MANIFEST_VERSION, 'phase03-assets-3.9-finalboss-awakening');
  // Phase 09: ピンクの切符（provisional）が加わり12点
  assert.equal(Object.keys(TICKET_OFFICE_ASSETS).length, 12);
  for (const [id, asset] of Object.entries(TICKET_OFFICE_ASSETS)) {
    assert.equal(asset.status,
      id === 'ticket.pink' ? 'provisional' : 'approved', id);
    assert.ok(existsSync(new URL(`../${asset.file}`, import.meta.url)), id);
    assert.equal(sha(asset.file), asset.sha256, id);
    assert.equal(ticketOfficeFile(id), asset.file);
  }
  assert.equal(assetFile('bg.ticket-office'),
    'assets/backgrounds/ticket_office_bg.png');
  assert.equal(assetFile('bg.summon-railway'),
    'assets/backgrounds/summon_railway_bg.png');
  for (const ref of ['ticket_sheet_20261221.png',
      'summon_machine_sheet_20261221.jpg',
      'ticket_office_layout_20261221.png',
      'ticket_office_layout2_20261221.png'])
    assert.ok(existsSync(new URL(
      `../assets/cards/reference/${ref}`, import.meta.url)), ref);
  const manifest = JSON.parse(readFileSync(new URL(
    '../assets/asset_manifest.json', import.meta.url), 'utf8'));
  assert.equal(manifest.ticket_office_20261221.status, 'approved');
  assert.equal(Object.keys(manifest.ticket_office_20261221.assets).length, 13);
});

test('UI文字列: 切符売り場・交換所・召喚・記念切符が存在する', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  for (const s of ['ticket-office-stage', 'ticket-area-', 'ticket-routes',
      'ticket-shop', 'ticket-summon', 'ticket-memorial', 'summon-fx',
      'summon-result', 'summon-fx-skip', '時空召喚', '記念切符',
      '交換ポイント', '天井まであと'])
    assert.ok(app.includes(s), s);
  const status = ticketOfficeStatus(rich());
  assert.equal(status.routes[0].unlocked, true);
});
