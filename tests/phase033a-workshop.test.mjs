// Phase 03.3A: 時空魔法工房（強化プレビュー・一括強化・フィルター・素材）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CARDS } from '../src/data/cards.js';
import {
  resolveCard, cardUpgradeCost, cardUpgradeTotalCost, CARD_UPGRADE_COSTS,
  CARD_MAX_LEVEL,
} from '../src/data/growth.js';
import {
  createProfile, createRun, upgradeCard, upgradeCardTo, cardLevelOf,
  serializeProfile, deserializeProfile, buildBattleConfig,
} from '../src/run/run.js';
import {
  WORKSHOP_DEFS, planUpgrade, maxAffordableLevel, filterWorkshopCards, rarityFx,
} from '../src/ui/workshop.js';
import {
  WORKSHOP_ASSETS, workshopFile, assetFile, assetInventory, ASSET_MANIFEST_VERSION,
} from '../src/data/assets.js';

const root = new URL('..', import.meta.url).pathname;
const collectible = CARDS.filter(c => !c.token);
function richProfile() {
  const p = createProfile();
  p.unlockedCards = collectible.map(c => c.cardId);
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.materials = 100000;
  return p;
}

test('1Lv/指定Lv/最大: プレビュー費用が各Lv費用の合計と一致し無変更', () => {
  const p = richProfile();
  const snapshot = JSON.stringify(p);
  for (const base of collectible) {
    for (const mode of ['one', 'target', 'max']) {
      const plan = planUpgrade({ cardId: base.cardId, fromLevel: 1, mode,
        targetLevel: 6, materials: p.materials, unlocked: true });
      assert.ok(plan.ok, `${base.cardId} ${mode}`);
      assert.equal(plan.cost, cardUpgradeTotalCost(base.cardId, 1, plan.toLevel));
      assert.equal(plan.steps.reduce((s, x) => s + x.cost, 0), plan.cost);
      assert.equal(plan.remaining, p.materials - plan.cost);
      assert.deepEqual(plan.after, resolveCard(base.cardId, plan.toLevel));
    }
    const one = planUpgrade({ cardId: base.cardId, fromLevel: 3, mode: 'one',
      materials: p.materials, unlocked: true });
    assert.equal(one.toLevel, 4);
    assert.equal(one.cost, cardUpgradeCost(base.cardId, 3));
    // レア度別費用テーブルとの一致（指示書の既存表をそのまま使う）
    assert.equal(cardUpgradeCost(base.cardId, 1), CARD_UPGRADE_COSTS[base.rarity][0]);
  }
  assert.equal(JSON.stringify(p), snapshot); // プレビューでデータ不変
});

test('最大強化: 所持素材で到達できる最大Lvまで（不足分は含めない）', () => {
  // Phase 04.1 N: 10,15,20,30,... 累計 Lv4=45, Lv5=75
  assert.equal(maxAffordableLevel('neu_u01', 1, 44), 3);
  assert.equal(maxAffordableLevel('neu_u01', 1, 45), 4);
  assert.equal(maxAffordableLevel('neu_u01', 1, 74), 4);
  assert.equal(maxAffordableLevel('neu_u01', 1, 75), 5);
  assert.equal(maxAffordableLevel('neu_u01', 1, 9), 1);
  assert.equal(maxAffordableLevel('neu_u01', 9, 100000), CARD_MAX_LEVEL);
  const plan = planUpgrade({ cardId: 'neu_u01', fromLevel: 1, mode: 'max',
    materials: 45, unlocked: true });
  assert.equal(plan.toLevel, 4); assert.equal(plan.cost, 45);
  assert.equal(plan.remaining, 0);
  const none = planUpgrade({ cardId: 'neu_u01', fromLevel: 1, mode: 'max',
    materials: 9, unlocked: true });
  assert.equal(none.ok, false); assert.equal(none.reason, 'not-enough-materials');
});

test('蓄積Lv: 偽の性能上昇を表示せず次の成長Lvと累計素材を明示', () => {
  // Phase 04.1 neu_s01: Lv1-4は蓄積、Lv5で効果量+1
  const plan = planUpgrade({ cardId: 'neu_s01', fromLevel: 1, mode: 'one',
    materials: 1000, unlocked: true });
  assert.ok(plan.ok);
  assert.equal(plan.accumulatedOnly, true);
  assert.equal(plan.after.text, plan.before.text);
  assert.equal(plan.after.cost, plan.before.cost);
  assert.equal(plan.steps[0].label, '蓄積Lv（性能変化なし）');
  assert.equal(plan.nextGrowth.level, 5);
  assert.equal(plan.nextGrowthAfter.level, 5);
  assert.equal(plan.nextGrowthAfter.cumulativeCost,
    cardUpgradeTotalCost('neu_s01', 2, 5));
  // 蓄積を含む複数Lvでもステップごとに区別できる
  const multi = planUpgrade({ cardId: 'neu_s01', fromLevel: 1, mode: 'target',
    targetLevel: 4, materials: 1000, unlocked: true });
  assert.deepEqual(multi.steps.map(s => s.accumulated), [true, true, true]);
  assert.equal(multi.accumulatedOnly, true);
});

test('拒否条件: 素材不足・最大Lv・未解放・トークン・不正な指定Lv', () => {
  const poor = planUpgrade({ cardId: 'toy_u07', fromLevel: 1, mode: 'target',
    targetLevel: 10, materials: 100, unlocked: true });
  assert.equal(poor.ok, false); assert.equal(poor.reason, 'not-enough-materials');
  assert.equal(poor.cost, 2400); // Phase 04.1 UR Lv10累計 assert.ok(poor.remaining < 0);
  assert.equal(planUpgrade({ cardId: 'neu_u01', fromLevel: 10, mode: 'one',
    materials: 9999, unlocked: true }).reason, 'max-level');
  assert.equal(planUpgrade({ cardId: 'neu_u01', fromLevel: 1, mode: 'one',
    materials: 9999, unlocked: false }).reason, 'locked');
  assert.equal(planUpgrade({ cardId: 'toy_t01', fromLevel: 1, mode: 'one',
    materials: 9999, unlocked: true }).reason, 'token');
  for (const t of [1, 0, 11, 2.5, null])
    assert.equal(planUpgrade({ cardId: 'neu_u01', fromLevel: 1, mode: 'target',
      targetLevel: t, materials: 9999, unlocked: true }).reason, 'invalid-target');
});

test('一括強化: 検証後にまとめて消費し、失敗時は一切消費しない', () => {
  const p = richProfile();
  const r = upgradeCardTo(p, 'neu_u01', 6);
  assert.equal(r.fromLevel, 1); assert.equal(r.toLevel, 6);
  assert.equal(r.cost, cardUpgradeTotalCost('neu_u01', 1, 6));
  assert.deepEqual(r.stepCosts, [10, 15, 20, 30, 30]); // Phase 04.1
  assert.equal(p.materials, 100000 - r.cost);
  assert.equal(cardLevelOf(p, 'neu_u01'), 6);
  // 1Lv強化（従来API）と結果が一致する
  const p2 = richProfile();
  for (let i = 0; i < 5; i++) upgradeCard(p2, 'neu_u01');
  assert.equal(p2.materials, p.materials);
  assert.equal(cardLevelOf(p2, 'neu_u01'), 6);
  // 素材不足の一括は途中まで消費しない
  const poor = richProfile(); poor.materials = 44;
  assert.throws(() => upgradeCardTo(poor, 'neu_u01', 4), /not enough/);
  assert.equal(poor.materials, 44);
  assert.equal(cardLevelOf(poor, 'neu_u01'), 1);
  // その他の拒否でも無変更
  const locked = createProfile(); locked.materials = 9999;
  assert.throws(() => upgradeCardTo(locked, 'toy_u07', 3), /not unlocked/);
  assert.throws(() => upgradeCardTo(p, 'toy_t01', 3), /token/);
  assert.throws(() => upgradeCardTo(p, 'nope', 3), /unknown/);
  assert.throws(() => upgradeCardTo(p, 'neu_u01', 6), /invalid target/);
  assert.throws(() => upgradeCardTo(p, 'neu_u01', 11), /invalid target/);
  upgradeCardTo(p, 'neu_u01', 10);
  assert.throws(() => upgradeCardTo(p, 'neu_u01', 10), /max level/);
  assert.equal(p.materials, 100000 - cardUpgradeTotalCost('neu_u01', 1, 10));
});

test('冒険中は一括強化も不可、出発時スナップショットは維持', () => {
  const p = richProfile();
  upgradeCardTo(p, 'neu_u01', 4);
  const run = createRun(p, 7);
  assert.equal(run.growthSnapshot.cardLevels.neu_u01, 4);
  const before = p.materials;
  assert.throws(() => upgradeCardTo(p, 'neu_u01', 5, run), /during a run/);
  assert.equal(p.materials, before);
  // 冒険中にプロフィール側だけ変わってもスナップショット（戦闘性能）は不変
  const cfg = buildBattleConfig(p, run, run.map.layers.flat()
    .find(n => ['battle', 'elite', 'midboss', 'finalboss'].includes(n.type)));
  assert.ok(cfg);
  assert.equal(run.growthSnapshot.cardLevels.neu_u01, 4);
});

test('同一ID全コピー反映・敵カード不変・セーブ復元', () => {
  const p = richProfile();
  upgradeCardTo(p, 'neu_u01', 5);
  const run = createRun(p, 3);
  const copies = run.deck.filter(id => id === 'neu_u01').length;
  assert.ok(copies >= 1);
  // デッキはID参照のため全コピーが同じ解決済み性能になる
  for (const id of run.deck.filter(x => x === 'neu_u01'))
    assert.equal(resolveCard(id, run.growthSnapshot.cardLevels[id]).level, 5);
  // 敵側はLv1固定（プロフィール強化の影響を受けない）
  assert.equal(resolveCard('neu_u01', 1).atk, 2);
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(cardLevelOf(restored, 'neu_u01'), 5);
  assert.equal(restored.materials, p.materials);
  // 復元後に同じ強化を繰り返しても二重消費にならない（現在Lv基準で検証）
  assert.throws(() => upgradeCardTo(restored, 'neu_u01', 5), /invalid target/);
  assert.equal(restored.materials, p.materials);
});

test('フィルター・並び替え: 名前/レア度/所属国とLv・コスト順', () => {
  const levels = { neu_u01: 5, toy_u07: 10 };
  const unlocked = new Set(collectible.map(c => c.cardId));
  const all = filterWorkshopCards(collectible, { levels, unlocked });
  assert.equal(all.length, 151); // Phase10限定7＋Phase12限定12＋Phase17魔法38追加
  assert.equal(all[0].rarity, 'UR'); // レア度順はUR先頭
  assert.deepEqual(filterWorkshopCards(collectible,
    { rarity: 'SR', levels, unlocked }).map(c => c.cardId).sort(),
    ['mgc_sr01', 'mgc_sr02', 'mgc_sr03', 'mgc_sr04', 'mgc_sr05', 'mgc_sr06',
     'mgc_sr07', 'mgc_sr08', 'mgc_sr09', 'mgc_sr10', 'mgc_sr11', 'mgc_sr12', 'mgc_sr13',
     'moon_gsr01', 'moon_gsr02', 'moon_gsr03', 'moon_sr01', 'moon_sr02',
     'moon_sr03', 'moon_sr04', 'moon_sr05',
     'neu_l01', 'neu_l02', 'neu_l03', 'neu_l04', 'neu_l05', 'neu_l06',
     'neu_s11', 'neu_u09', 'neu_u12', 'neu_u13', 'toy_s03', 'toy_s08',
     'toy_s09', 'toy_s10', 'toy_u06', 'toy_u08', 'toy_u15', 'toy_u16',
     'toy_u17', 'toy_u18', 'toy_u21']); // Phase10限定SR3＋Phase12限定SR6＋Phase17魔法SR10追加
  assert.equal(filterWorkshopCards(collectible,
    { faction: 'toy', levels, unlocked }).length, 33);
  assert.equal(filterWorkshopCards(collectible,
    { faction: 'neutral', levels, unlocked }).length, 36); // Phase12限定12追加
  assert.equal(filterWorkshopCards(collectible,
    { faction: 'magic', levels, unlocked }).length, 46); // Phase17魔法38追加
  assert.deepEqual(filterWorkshopCards(collectible,
    { query: '紙片', levels, unlocked }).map(c => c.cardId), ['neu_u01']);
  assert.equal(filterWorkshopCards(collectible,
    { sort: 'level-desc', levels, unlocked })[0].cardId, 'toy_u07');
  assert.equal(filterWorkshopCards(collectible,
    { sort: 'cost-asc', levels, unlocked })[0].cost, 1);
  assert.equal(filterWorkshopCards(collectible,
    { sort: 'cost-desc', levels, unlocked })[0].cost, 8); // Phase10限定UR
  // 未解放は後ろに回る（強化対象にできないことが分かる）
  const some = new Set(['neu_u01']);
  const sorted = filterWorkshopCards(collectible, { levels, unlocked: some });
  assert.equal(sorted[0].cardId, 'neu_u01');
});

test('工房素材6点が正式素材として登録されSHA一致・原本保持', () => {
  assert.equal(ASSET_MANIFEST_VERSION, 'phase03-assets-3.9-finalboss-awakening');
  assert.equal(assetFile('bg.repair-workshop'),
    'assets/backgrounds/repair_workshop_v1.png');
  const ids = ['workshop.pedestal', 'workshop.book', 'item.story-fragment',
    'workshop.armillary-base', 'workshop.armillary-ring'];
  // Phase 05.5で演出素材4点（provisional）を追加。正式5点は不変。
  const fxIds = ['workshop.fx.paper-swirl', 'workshop.fx.circle-gold',
    'workshop.fx.circle-rainbow', 'workshop.fx.star-light'];
  assert.deepEqual(Object.keys(WORKSHOP_ASSETS).sort(),
    [...ids, ...fxIds].sort());
  for (const id of fxIds) {
    assert.equal(WORKSHOP_ASSETS[id].status, 'provisional', id);
    assert.ok(existsSync(root + WORKSHOP_ASSETS[id].file), id);
  }
  for (const id of ids) {
    const asset = WORKSHOP_ASSETS[id];
    assert.equal(asset.status, 'approved', id);
    assert.equal(workshopFile(id), asset.file);
    assert.ok(existsSync(root + asset.file), asset.file);
    const sha = createHash('sha256')
      .update(readFileSync(root + asset.file)).digest('hex');
    assert.equal(sha, asset.sha256, id);
  }
  const bgSha = createHash('sha256').update(readFileSync(
    root + 'assets/backgrounds/repair_workshop_v1.png')).digest('hex');
  assert.equal(bgSha,
    'c343a7dd6a87afdb16033198a579d52e0c0bba1440355b1528cde7ca5b7d8324');
  // 原本シート・レイアウト案を保持
  for (const f of ['assets/cards/reference/workshop_sheet_20261221.png',
                   'assets/cards/reference/workshop_layout_mock_20261221.png'])
    assert.ok(existsSync(root + f), f);
  const inv = assetInventory().filter(r =>
    r.assetId.startsWith('workshop.') || r.assetId === 'item.story-fragment' ||
    r.assetId === 'bg.repair-workshop');
  // Phase 05.5演出素材4点（provisional）を含む
  assert.equal(inv.length, 10);
  assert.equal(inv.filter(r => r.status === 'approved').length, 6);
  assert.equal(inv.filter(r => r.status === 'provisional').length, 4);
  const manifest = JSON.parse(readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  assert.equal(manifest.workshop_20261221.assets.length, 5);
  assert.equal(manifest.workshop_20261221.background.id, 'bg.repair-workshop');
});

test('演出定義: レア度色・省略・配置が仕様どおり', () => {
  assert.equal(rarityFx('N').name, '白色');
  assert.equal(rarityFx('R').name, '青色');
  assert.equal(rarityFx('SR').name, '紫色');
  assert.equal(rarityFx('UR').name, '黄金色');
  assert.equal(WORKSHOP_DEFS.upgradeFx.skipDurationMs, 0);
  assert.ok(WORKSHOP_DEFS.shelf.width <= 26); // 左書棚は横幅おおむね25%
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  // Phase 05.5: 書棚＋掲示板方式から一覧／比較の2画面へ刷新
  for (const needle of ['workshop-stage', 'ws55-grid', 'ws55-compare',
    'workshop-book', 'workshop-fx-main', 'workshop-before-card',
    'workshop-after-card', 'workshop-search', 'workshop-back-list',
    'workshop-upgrade', 'workshop-materials', 'upgradeCardTo', 'planUpgrade'])
    assert.ok(app.includes(needle), needle);
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  for (const needle of ['.workshop-stage', '.workshop-shelf', '.workshop-board',
    'workshop-armillary-spin', 'workshop-fragment-fly', '.workshop-stage.fx-still',
    'prefers-reduced-motion'])
    assert.ok(css.includes(needle), needle);
});
