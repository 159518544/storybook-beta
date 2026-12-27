// Phase 05.5: 修復工房UI刷新（A案一覧＋B案比較＋C案演出）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CARDS } from '../src/data/cards.js';
import { resolveCard, cardUpgradeTotalCost } from '../src/data/growth.js';
import {
  planUpgrade, filterWorkshopCards, workshopTargets, upgradeFxTier,
  upgradeDiff,
} from '../src/ui/workshop.js';
import { WORKSHOP_ASSETS, workshopFile } from '../src/data/assets.js';

const root = new URL('../', import.meta.url).pathname;
const collectible = CARDS.filter(c => c.collectible);

test('強化方法3種: +1Lv／次の性能帯／Lv10（Lv5以上は性能帯=Lv10）', () => {
  assert.deepEqual(workshopTargets(1).map(t => [t.mode, t.toLevel]),
    [['one', 2], ['band', 5], ['lv10', 10]]);
  assert.deepEqual(workshopTargets(4).map(t => t.toLevel), [5, 5, 10]);
  assert.deepEqual(workshopTargets(5).map(t => t.toLevel), [6, 10, 10]);
  assert.deepEqual(workshopTargets(9).map(t => t.toLevel), [10, 10, 10]);
  assert.deepEqual(workshopTargets(10), []);
});

test('一括費用: band/lv10の累計が各Lv費用合計と一致し不足判定正確', () => {
  for (const c of collectible) {
    for (const [mode, to] of [['band', 5], ['lv10', 10]]) {
      const total = cardUpgradeTotalCost(c.cardId, 1, to);
      const okPlan = planUpgrade({ cardId: c.cardId, fromLevel: 1, mode,
        materials: total, unlocked: true });
      assert.equal(okPlan.ok, true, `${c.cardId} ${mode}`);
      assert.equal(okPlan.cost, total);
      assert.equal(okPlan.toLevel, to);
      const short = planUpgrade({ cardId: c.cardId, fromLevel: 1, mode,
        materials: total - 1, unlocked: true });
      assert.equal(short.ok, false);
      assert.equal(short.reason, 'not-enough-materials');
      assert.equal(short.cost, total); // 不足数表示用に必要量は返る
    }
  }
});

test('演出段階: 通常／Lv5到達=gold／Lv10到達=rainbow', () => {
  assert.equal(upgradeFxTier(1, 2), 'normal');
  assert.equal(upgradeFxTier(4, 5), 'gold');
  assert.equal(upgradeFxTier(1, 5), 'gold');
  assert.equal(upgradeFxTier(5, 6), 'normal');
  assert.equal(upgradeFxTier(9, 10), 'rainbow');
  assert.equal(upgradeFxTier(1, 10), 'rainbow');
});

test('差分表示: 変化した数値のみ、蓄積Lvは変化なし', () => {
  // Lv1→5で何かしら変化するカードと、蓄積のみの区間を確認
  let changed = 0, accumulated = 0;
  for (const c of collectible) {
    const d = upgradeDiff(resolveCard(c.cardId, 1), resolveCard(c.cardId, 5));
    if (d.rows.length || d.textChanged) changed++;
    const plan = planUpgrade({ cardId: c.cardId, fromLevel: 1, mode: 'one',
      materials: 99999, unlocked: true });
    if (plan.accumulatedOnly) {
      accumulated++;
      const d1 = upgradeDiff(plan.before, plan.after);
      assert.equal(d1.rows.length, 0, c.cardId);
      assert.equal(d1.textChanged, false, c.cardId);
    }
  }
  assert.ok(changed > 0);
  assert.ok(accumulated > 0, '蓄積Lvのカードが存在する');
});

test('一覧フィルタ: 種類・コスト・Lv・強化可能・未強化・使用中', () => {
  const levels = Object.fromEntries(collectible.map(c => [c.cardId, 1]));
  levels[collectible[0].cardId] = 5;
  const unlocked = new Set(collectible.map(c => c.cardId));
  const units = filterWorkshopCards(collectible,
    { kind: 'unit', levels, unlocked });
  assert.ok(units.every(c => c.kind === 'unit') && units.length > 0);
  const cost1 = filterWorkshopCards(collectible,
    { cost: '1', levels, unlocked });
  assert.ok(cost1.every(c => c.cost === 1));
  const lv5 = filterWorkshopCards(collectible,
    { level: '5', levels, unlocked });
  assert.deepEqual(lv5.map(c => c.cardId), [collectible[0].cardId]);
  const unup = filterWorkshopCards(collectible,
    { unupgraded: true, levels, unlocked });
  assert.ok(!unup.some(c => c.cardId === collectible[0].cardId));
  // 素材0では強化可能なし、十分なら最大Lv以外すべて可能
  assert.equal(filterWorkshopCards(collectible,
    { upgradeable: true, materials: 0, levels, unlocked }).length, 0);
  assert.equal(filterWorkshopCards(collectible,
    { upgradeable: true, materials: 99999, levels, unlocked }).length,
    collectible.length);
  const inDeck = new Set([collectible[1].cardId]);
  assert.deepEqual(filterWorkshopCards(collectible,
    { inDeckOnly: true, inDeck, levels, unlocked }).map(c => c.cardId),
    [collectible[1].cardId]);
  // 能力文検索
  const byText = filterWorkshopCards(collectible,
    { query: '防壁', levels, unlocked });
  assert.ok(byText.length > 0);
});

test('全107種が一覧対象（Phase10限定7＋Phase12限定12＋Phase17魔法38含む）（収集カードのみ・トークン除外）', () => {
  assert.equal(collectible.length, 151);
});

test('演出素材4点: provisional登録・SHA一致・原本保持', () => {
  for (const id of ['workshop.fx.paper-swirl', 'workshop.fx.circle-gold',
    'workshop.fx.circle-rainbow', 'workshop.fx.star-light']) {
    const a = WORKSHOP_ASSETS[id];
    assert.equal(a.status, 'provisional', id);
    assert.ok(existsSync(root + a.file), a.file);
    assert.equal(createHash('sha256')
      .update(readFileSync(root + a.file)).digest('hex'), a.sha256, id);
    assert.equal(workshopFile(id), a.file);
  }
  assert.ok(existsSync(root +
    'assets/cards/reference/workshop_fx_sheet_20261222.png'));
  const manifest = JSON.parse(
    readFileSync(root + 'assets/asset_manifest.json', 'utf8'));
  assert.ok(manifest.phase055_workshop_fx_20261222);
});

test('UI配線: 2画面分離・編成室からの直接強化・冒険中不可', () => {
  const app = readFileSync(root + 'src/ui/app.js', 'utf8');
  for (const needle of ['ws55-grid', 'ws55-compare', 'workshop-before-card',
    'workshop-after-card', 'workshop-back-list', 'workshop-prev-card',
    'workshop-next-card', 'deck-to-workshop-card', 'workshopReturnDeck',
    'workshop-fx-main', "tier === 'rainbow'", '性能変化なし'])
    assert.ok(app.includes(needle), needle);
  const css = readFileSync(root + 'src/ui/style.css', 'utf8');
  for (const needle of ['.ws55-grid', '.ws55-compare', '.ws55-bottom',
    'ws55-fx-spin'])
    assert.ok(css.includes(needle), needle);
});
