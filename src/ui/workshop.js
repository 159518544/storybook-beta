// 時空魔法工房（Phase 03.3A カード恒久強化UI）の表示定義と純粋ヘルパ。
// 成長テーブル・費用・上限は src/data/growth.js が正で、ここでは変更しない。
// planUpgrade はプレビュー専用で、素材消費も性能変更も一切行わない。
import {
  resolveCard, cardUpgradeCost, cardUpgradeTotalCost, nextGrowthLevel, nextPerformanceLevel,
  growthStepLabel, CARD_GROWTH_STEPS, CARD_MAX_LEVEL,
} from '../data/growth.js';
import { cardFactionSearchText } from '../data/cards.js';
import { SYNERGY_TAG_LABELS, synergyTagsOf } from '../data/deck-synergy.js';

export const WORKSHOP_DEFS = {
  // 背景1672x941に対する%座標（左書棚・中央窓/テーブル・右掲示板）
  shelf: { left: 1.1, top: 8.5, width: 24.6, height: 64 },
  board: { left: 76.9, top: 14.8, width: 18.9, height: 49.2 },
  center: { x: 50.5 }, // 修復台・絵本・カードの中心
  pedestal: { width: 25, bottom: 4.5 },
  book: { width: 17.5, bottom: 15.2 },
  card: { width: 11.6, top: 13.5 },
  armillary: { left: 64.2, width: 8.6, bottom: 5.5, ringWidthPct: 92, ringCenterYPct: 17 },
  stars: { count: 22, shortCount: 10 },
  particles: { count: 9, shortCount: 4 },
  // 強化演出（欠片が飛ぶ→魔法陣発光→カード発光→結果表示）。一括でも1回のみ。
  upgradeFx: { durationMs: 1500, shortDurationMs: 650, skipDurationMs: 0 },
  // レア度別演出色（N白/R青/SR紫/UR黄金）
  rarityFx: {
    N: { name: '白色', color: '#ffffff', glow: 'rgba(255,255,255,.95)' },
    R: { name: '青色', color: '#7ec8ff', glow: 'rgba(90,170,255,.95)' },
    SR: { name: '紫色', color: '#c99aff', glow: 'rgba(170,110,255,.95)' },
    UR: { name: '黄金色', color: '#ffd76a', glow: 'rgba(255,195,60,.98)' },
  },
};
export const rarityFx = rarity =>
  WORKSHOP_DEFS.rarityFx[rarity] || WORKSHOP_DEFS.rarityFx.N;

// 所持素材で到達できる最大Lv（1Lvも上げられない場合は現在Lvを返す）
export function maxAffordableLevel(cardId, fromLevel, materials) {
  let level = fromLevel, rest = materials;
  while (level < CARD_MAX_LEVEL) {
    const cost = cardUpgradeCost(cardId, level);
    if (cost === null || rest < cost) break;
    rest -= cost; level++;
  }
  return level;
}

// 強化プレビュー。mode: 'one'（1Lv）/ 'next'（次の性能成長Lvまで一括）/
// 'target'（指定Lv）/ 'max'（最大）。
// 戻り値は表示専用で、呼び出し側の状態を一切変更しない。
export function planUpgrade({ cardId, fromLevel, mode = 'one', targetLevel = null,
                              materials = 0, unlocked = true } = {}) {
  const base = { cardId, mode, fromLevel, materials, ok: false, reason: null,
    toLevel: fromLevel, cost: 0, remaining: materials, steps: [],
    before: null, after: null, accumulatedOnly: false,
    nextGrowth: null, nextGrowthAfter: null };
  let before;
  try { before = resolveCard(cardId, fromLevel); } catch (e) {
    return { ...base, reason: `unknown-card: ${e.message}` };
  }
  base.before = before; base.after = before;
  base.nextGrowth = nextGrowthLevel(cardId, fromLevel);
  if (!before.collectible) return { ...base, reason: 'token' };
  if (!unlocked) return { ...base, reason: 'locked' };
  if (fromLevel >= CARD_MAX_LEVEL) return { ...base, reason: 'max-level' };

  let toLevel;
  if (mode === 'one') toLevel = fromLevel + 1;
  else if (mode === 'next' || mode === 'band') toLevel = nextPerformanceLevel(fromLevel) ?? fromLevel;
  else if (mode === 'lv10') toLevel = CARD_MAX_LEVEL;
  else if (mode === 'max') toLevel = maxAffordableLevel(cardId, fromLevel, materials);
  else if (mode === 'target') {
    if (!Number.isInteger(targetLevel) || targetLevel <= fromLevel ||
        targetLevel > CARD_MAX_LEVEL)
      return { ...base, reason: 'invalid-target' };
    toLevel = targetLevel;
  } else return { ...base, reason: 'invalid-mode' };

  if (toLevel <= fromLevel) return { ...base, reason: 'not-enough-materials' };
  const cost = cardUpgradeTotalCost(cardId, fromLevel, toLevel);
  const steps = [];
  for (let lv = fromLevel; lv < toLevel; lv++) {
    const step = CARD_GROWTH_STEPS[cardId][lv - 1];
    steps.push({ fromLevel: lv, toLevel: lv + 1, step,
      label: growthStepLabel(step), accumulated: step === '-',
      cost: cardUpgradeCost(cardId, lv) });
  }
  const plan = { ...base, toLevel, cost, remaining: materials - cost, steps,
    after: resolveCard(cardId, toLevel),
    accumulatedOnly: steps.every(s => s.accumulated),
    nextGrowthAfter: nextGrowthLevel(cardId, toLevel) };
  if (materials < cost) return { ...plan, reason: 'not-enough-materials' };
  return { ...plan, ok: true };
}

// 一覧のフィルター・並び替え（表示専用。入力配列は変更しない）
const RARITY_ORDER = { UR: 0, SR: 1, R: 2, N: 3, TOKEN: 4 };
export function filterWorkshopCards(cards, { query = '', rarity = 'all',
    faction = 'all', sort = 'rarity', levels = {}, unlocked = null,
    kind = 'all', cost = 'all', level = 'all', tag = 'all', upgradeable = false,
    unupgraded = false, inDeckOnly = false, inDeck = null,
    materials = null, ownedCounts = null } = {}) {
  const q = String(query).trim();
  const lvOf = c => levels[c.cardId] ?? 1;
  const canUp = c => {
    if (unlocked && !unlocked.has(c.cardId)) return false;
    if (lvOf(c) >= CARD_MAX_LEVEL) return false;
    if (materials === null) return true;
    const cost1 = cardUpgradeCost(c.cardId, lvOf(c));
    return cost1 !== null && materials >= cost1;
  };
  const list = (cards || []).filter(c =>
    (rarity === 'all' || c.rarity === rarity) &&
    (faction === 'all' || c.faction === faction) &&
    (kind === 'all' || c.kind === kind) &&
    (cost === 'all' || (cost === '7+' ? c.cost >= 7 : c.cost === Number(cost))) &&
    (level === 'all' || lvOf(c) === Number(level)) &&
    // Phase 33: 編成と同じシナジータグ（詠唱・魔力連鎖含む）で絞り込む
    (tag === 'all' || synergyTagsOf(c).includes(tag)) &&
    (!upgradeable || canUp(c)) &&
    (!unupgraded || lvOf(c) <= 1) &&
    (!inDeckOnly || (inDeck && inDeck.has(c.cardId))) &&
    (!q || c.name.includes(q) || c.cardId.includes(q) ||
      cardFactionSearchText(c).includes(q) ||
      synergyTagsOf(c).some(t => SYNERGY_TAG_LABELS[t]?.includes(q)) ||
      (c.text || '').includes(q)));
  const lv = c => levels[c.cardId] ?? 1;
  const locked = c => (unlocked && !unlocked.has(c.cardId)) ? 1 : 0;
  const by = {
    'rarity': (a, b) => locked(a) - locked(b) ||
      (RARITY_ORDER[a.rarity] ?? 9) - (RARITY_ORDER[b.rarity] ?? 9) ||
      a.cost - b.cost || a.cardId.localeCompare(b.cardId),
    'level-desc': (a, b) => locked(a) - locked(b) || lv(b) - lv(a) ||
      a.cardId.localeCompare(b.cardId),
    'level-asc': (a, b) => locked(a) - locked(b) || lv(a) - lv(b) ||
      a.cardId.localeCompare(b.cardId),
    'cost-asc': (a, b) => locked(a) - locked(b) || a.cost - b.cost ||
      a.cardId.localeCompare(b.cardId),
    'cost-desc': (a, b) => locked(a) - locked(b) || b.cost - a.cost ||
      a.cardId.localeCompare(b.cardId),
    'name': (a, b) => locked(a) - locked(b) || a.name.localeCompare(b.name, 'ja'),
  };
  return [...list].sort(by[sort] || by.rarity);
}

// Phase 05.5: 強化方法3種（+1Lv／次の性能帯／Lv10）と演出段階。
// 次の性能帯は性能帯境界（Lv5/Lv10）で、Lv5以上ではLv10になる。
export function workshopTargets(level) {
  if (level >= CARD_MAX_LEVEL) return [];
  const band = nextPerformanceLevel(level);
  return [
    { mode: 'one', label: '+1Lv', toLevel: level + 1 },
    { mode: 'band', label: band < CARD_MAX_LEVEL ? `Lv.${band}` : '次の性能帯', toLevel: band },
    { mode: 'lv10', label: 'Lv.10', toLevel: CARD_MAX_LEVEL },
  ];
}
// 演出段階: 通常Lv=normal / Lv5到達=gold / Lv10到達=rainbow
export function upgradeFxTier(fromLevel, toLevel) {
  if (toLevel >= CARD_MAX_LEVEL && fromLevel < CARD_MAX_LEVEL) return 'rainbow';
  if (fromLevel < 5 && toLevel >= 5) return 'gold';
  return 'normal';
}
// 強化前後の差分（変化した数値・効果文のみ）。表示専用。
export function upgradeDiff(before, after) {
  const rows = [];
  if (before.cost !== after.cost)
    rows.push({ label: 'コスト', from: before.cost, to: after.cost,
      text: `コスト ${before.cost} → ${after.cost}` });
  if (before.kind === 'unit') {
    if (before.atk !== after.atk)
      rows.push({ label: '攻撃力', from: before.atk, to: after.atk,
        text: `攻撃力 ${after.atk > before.atk ? '+' : ''}${after.atk - before.atk}` });
    if (before.hp !== after.hp)
      rows.push({ label: 'HP', from: before.hp, to: after.hp,
        text: `HP ${after.hp > before.hp ? '+' : ''}${after.hp - before.hp}` });
  }
  return { rows, textChanged: before.text !== after.text,
    beforeText: before.text || '', afterText: after.text || '' };
}
