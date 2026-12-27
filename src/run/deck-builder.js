// Phase 05.3 自動構築AI（おまかせ／テーマ別）。UIから分離した純粋モジュール。
// ルールベース＋シナジー評価のみで、乱数は使わない（同入力→同出力）。
// カード性能・戦闘ルールには触れず、実Lvの解決済み定義で評価する。
// レア度順の採用はしない（レア度はスコアに一切入らない）。
import { COLLECTIBLE_CARDS } from '../data/cards.js';
import { resolveCard } from '../data/growth.js';
import { PLAYER_DECK_SIZE } from '../data/run-masters.js';
import {
  SYNERGY_TAGS, SYNERGY_TAG_LABELS, DECK_THEME_MAP,
  synergyTagsOf, synergyRolesOf,
} from '../data/deck-synergy.js';

// 重み設定（合計100を正規化して使う）。調整はここだけを変更する。
export const AUTO_DECK_WEIGHTS = {
  cost: 30,        // マナカーブ適合
  performance: 25, // 実Lv性能（コスト対効果）
  synergy: 20,     // テーマ関連度＋採用済みとの作る側/利用する側の噛み合い
  level: 15,       // カードLv
  sustain: 10,     // ドロー・継戦（回復/生成/墓地回収/再召喚）
};
// マナカーブ目標（キー7は7コスト以上）。合計25。
export const AUTO_DECK_CURVE = { 1: 4, 2: 7, 3: 6, 4: 4, 5: 2, 6: 1, 7: 1 };
export const AUTO_DECK_CONFIG = {
  deckSize: PLAYER_DECK_SIZE,
  maxCopies: 3,
  weights: AUTO_DECK_WEIGHTS,
  curve: AUTO_DECK_CURVE,
  // ユニット/スペルの目安（テーマで上書き可）。強制ではなく減点対象。
  unitTarget: 17,
  copyFactor: [1, 0.94, 0.86], // 同一カード2・3枚目の逓減
  swapIterations: 24,
};
// スペル/効果の性能換算（効果量1あたりの基礎点。マスターの効果定義から算出）
const EFFECT_POINTS = {
  damage: 1.1, damageLeader: 1.2, draw: 2.2, healLeader: 0.55,
  healUnit: 0.7, buff: 1.5, buffAtk: 0.9, buffSelf: 0.9, buffAllies: 1.2,
  summonToken: 1.6, generateCard: 1.7, grantLeaderAura: 2.2, generateRandom: 1.4,
  resurrect: 2.4, returnGraveyardToDeck: 0.8, returnGraveyardToHand: 1.8,
  destroyUnit: 4.5, destroyBoth: 2.6, destroyAllyAndDraw: 2.2,
  transform: 3.2, fuseDolls: 2.4, bounce: 2.6, summonByDestroyed: 1.5,
  buffByDestroyed: 1.2,
  // Phase 12 無属性限定
  drawThenBottom: 1.9, damageDrawIfDestroyed: 1.3, summonCopy: 2.0,
  modifyStats: 1.2, drawUpTo: 1.6, destroyAllUnits: 2.2,
  healOtherAllies: 0.8, swapBoards: 1.8, damageRandomEnemy: 1.1,
};
const SUSTAIN_EFFECTS = {
  draw: 1, healLeader: 0.5, healUnit: 0.3, generateCard: 0.6, grantLeaderAura: 0.8,
  generateRandom: 0.5, returnGraveyardToDeck: 0.6,
  returnGraveyardToHand: 0.7, resurrect: 0.7, summonToken: 0.35,
  drawThenBottom: 0.8, drawUpTo: 0.9, healOtherAllies: 0.5,
  damageDrawIfDestroyed: 0.4,
};
// リーダー固有能力との関連（テーマなしのおまかせでも弱く効かせる）
const LEADER_TAG_BONUS = {
  traveler: { draw: 0.5, heal: 0.3 },
  'doll-girl': { doll: 0.6, summon: 0.5, destroy: 0.5, resurrect: 0.5 },
};

const clamp01 = v => Math.max(0, Math.min(1, v));
const curveBucket = cost => Math.min(Math.max(cost, 1), 7);

function ownedOf(profile, cardId) {
  const n = profile?.ownedCardCounts?.[cardId];
  if (Number.isInteger(n)) return n;
  return profile?.unlockedCards?.includes(cardId) ? 1 : 0;
}

// Phase 35: AIが使うデッキ（自動構築）へ一時的に入れないカード。
// 魔晶の守護騎士はターン終了時の魔力全消費が他カードと競合しやすく
// AIの使い分けが難しいため除外する。プレイヤーの入手・手動編成は従来どおり。
export const AI_DECK_EXCLUDED_CARD_IDS = ['mgc_r13'];

// 構築候補（解放済み・所持あり・トークン/未解放除外・実Lv定義）
export function autoDeckCandidates(profile) {
  const unlocked = new Set(profile?.unlockedCards || []);
  return COLLECTIBLE_CARDS
    .filter(card => !card.token && card.collectible &&
      !AI_DECK_EXCLUDED_CARD_IDS.includes(card.cardId) &&
      unlocked.has(card.cardId) && ownedOf(profile, card.cardId) > 0)
    .map(card => {
      const level = profile.cardLevels?.[card.cardId] ?? 1;
      const def = resolveCard(card.cardId, level);
      return {
        cardId: card.cardId, level, def,
        owned: Math.min(ownedOf(profile, card.cardId), AUTO_DECK_CONFIG.maxCopies),
        tags: synergyTagsOf(def),
      };
    })
    .sort((a, b) => a.cardId.localeCompare(b.cardId));
}

function rawPerformance(def) {
  let points = 0;
  if (def.kind === 'unit') {
    points += (def.atk || 0) * 1.15 + (def.hp || 0);
    if ((def.keywords || []).includes('guard')) points += 1.1;
    if ((def.keywords || []).includes('rush')) points += 1.3;
  }
  for (const fx of def.effects || []) {
    const base = EFFECT_POINTS[fx.effect] ?? 0.6;
    const amount = fx.effect === 'buff' || fx.effect === 'buffAllies'
      ? (fx.value || 0) + (fx.value2 || 0)
      : Math.max(fx.value || 0, fx.effect === 'destroyUnit' ||
          fx.effect === 'transform' || fx.effect === 'bounce' ? 1 : 0);
    let p = base * Math.max(amount, 0.4);
    if (fx.trigger === 'onDeath' || fx.trigger === 'onAllyDeath') p *= 0.75;
    if (fx.condition) p *= 0.8;
    if (fx.perTurnLimit) p *= 0.9;
    points += p;
  }
  // コスト対効果。低コストの序盤価値も残すため分母は緩やかにする
  return points / (def.cost + 1.6);
}
function rawSustain(def) {
  let points = 0;
  for (const fx of def.effects || []) {
    const w = SUSTAIN_EFFECTS[fx.effect];
    if (w) points += w * Math.max(fx.value || 0, 1);
  }
  return points;
}
// テーマ関連度（0..1に正規化前の生値と上限）
function themeRelevance(candidate, theme, leaderId) {
  if (!theme) {
    const bonus = LEADER_TAG_BONUS[leaderId] || {};
    const raw = candidate.tags.reduce((s, t) => s + (bonus[t] || 0), 0) +
      candidate.tags.length * 0.12;
    return { raw, max: 1.6 };
  }
  let raw = 0, max = 0;
  for (const [tag, w] of Object.entries(theme.tagWeights || {})) {
    max += w;
    if (candidate.tags.includes(tag)) raw += w;
  }
  if (theme.spellTriggerWeight) {
    max += theme.spellTriggerWeight;
    if ((candidate.def.effects || []).some(fx => fx.trigger === 'onSpellPlay'))
      raw += theme.spellTriggerWeight;
  }
  if (theme.kindBias) {
    const isTriggerUnit = theme.coreSpellTrigger &&
      (candidate.def.effects || []).some(fx => fx.trigger === 'onSpellPlay');
    const bias = isTriggerUnit ? 1.15
      : theme.kindBias[candidate.def.kind] ?? 1;
    raw = raw * bias + (bias - 1) * 1.2;
    max = Math.max(max, 1.2);
  }
  if (theme.costBias && candidate.def.cost <= theme.costBias.maxPreferredCost)
    raw += theme.costBias.bonus;
  return { raw, max: Math.max(max, 1) };
}

export function buildAutoDeck(profile, {
  leaderId = profile?.leaderId || 'traveler',
  themeId = null,
  weights = AUTO_DECK_WEIGHTS,
  curve = null,
} = {}) {
  const theme = themeId ? DECK_THEME_MAP[themeId] : null;
  if (themeId && !theme) throw new Error(`unknown themeId: ${themeId}`);
  const targetCurve = curve || theme?.curve || AUTO_DECK_CURVE;
  const wSum = Object.values(weights).reduce((a, b) => a + b, 0) || 1;
  const w = Object.fromEntries(
    Object.entries(weights).map(([k, v]) => [k, v / wSum]));
  const candidates = autoDeckCandidates(profile);
  const byId = new Map(candidates.map(c => [c.cardId, c]));
  const availableCopies = candidates.reduce((s, c) => s + c.owned, 0);
  const shortage = Math.max(0, AUTO_DECK_CONFIG.deckSize - availableCopies);

  // 性能・継戦は候補内min-max正規化（決定的）
  const perfRaw = candidates.map(c => rawPerformance(c.def));
  const sustRaw = candidates.map(c => rawSustain(c.def));
  const norm = (values, v) => {
    const min = Math.min(...values), max = Math.max(...values);
    return max > min ? (v - min) / (max - min) : 0.5;
  };
  for (const [i, c] of candidates.entries()) {
    c.performance = norm(perfRaw, perfRaw[i]);
    c.sustain = clamp01(norm(sustRaw, sustRaw[i]) * 0.85 +
      (sustRaw[i] > 0 ? 0.15 : 0));
    c.levelScore = Math.sqrt((c.level - 1) / 9);
    const rel = themeRelevance(c, theme, leaderId);
    c.themeScore = clamp01(rel.raw / (rel.max * 0.75));
    c.roles = Object.fromEntries(SYNERGY_TAGS.map(t =>
      [t.id, synergyRolesOf(c.def, t.id)]));
    c.isCore = !!theme && (theme.coreKind
      ? c.def.kind === theme.coreKind || (theme.coreSpellTrigger &&
          (c.def.effects || []).some(fx => fx.trigger === 'onSpellPlay'))
      : c.tags.some(t => theme.coreTags.includes(t)));
  }
  // 作る側/利用する側のペア値を事前計算（交換改善の高速化・決定的）
  const pairMatrix = candidates.map(a => candidates.map(b => {
    if (a === b) return 0;
    let v = 0;
    for (const tag of SYNERGY_TAGS) {
      const mine = a.roles[tag.id], theirs = b.roles[tag.id];
      if ((mine.maker && theirs.user) || (mine.user && theirs.maker)) v += 0.5;
    }
    return v;
  }));
  const indexOf = new Map(candidates.map((c, i) => [c.cardId, i]));

  const counts = {};
  const totalOf = () => Object.values(counts).reduce((a, n) => a + n, 0);
  const curveOf = () => {
    const cur = {};
    for (const [id, n] of Object.entries(counts))
      cur[curveBucket(byId.get(id).def.cost)] =
        (cur[curveBucket(byId.get(id).def.cost)] || 0) + n;
    return cur;
  };
  // 採用済みとの噛み合い: 自分が作る側で相手が利用する側（逆も）なら加点
  function pairSynergy(candidate, countsMap) {
    const row = pairMatrix[indexOf.get(candidate.cardId)];
    let score = 0;
    for (const [id, n] of Object.entries(countsMap)) {
      if (id === candidate.cardId) continue;
      score += Math.min(n, 2) * (row[indexOf.get(id)] || 0);
    }
    return clamp01(score / 6);
  }
  function components(candidate, countsMap) {
    const cur = {};
    let units = 0, total = 0;
    for (const [id, n] of Object.entries(countsMap)) {
      const c = byId.get(id);
      if (!c) continue;
      cur[curveBucket(c.def.cost)] = (cur[curveBucket(c.def.cost)] || 0) + n;
      if (c.def.kind === 'unit') units += n;
      total += n;
    }
    const bucket = curveBucket(candidate.def.cost);
    const need = (targetCurve[bucket] || 0) - (cur[bucket] || 0);
    const cost = need > 0
      ? clamp01(0.55 + need / Math.max(targetCurve[bucket] || 1, 1) * 0.45)
      : clamp01(0.34 + need * 0.16); // 目標超過は強く減点
    const unitTarget = theme?.kindBias?.spell > 1 ? 13
      : AUTO_DECK_CONFIG.unitTarget;
    const kindBalance = candidate.def.kind === 'unit'
      ? (units < unitTarget ? 1 : 0.35)
      : (total - units < AUTO_DECK_CONFIG.deckSize - unitTarget ? 1 : 0.35);
    const synergy = clamp01(candidate.themeScore * 0.72 +
      pairSynergy(candidate, countsMap) * 0.28 +
      (candidate.isCore ? 0.45 : 0));
    return {
      cost: cost * (0.7 + kindBalance * 0.3),
      performance: candidate.performance,
      synergy,
      level: candidate.levelScore,
      sustain: candidate.sustain,
    };
  }
  const scoreOf = (candidate, countsMap) => {
    const comp = components(candidate, countsMap);
    const copy = countsMap[candidate.cardId] || 0;
    const total = Object.entries(comp)
      .reduce((s, [k, v]) => s + v * (w[k] || 0), 0) *
      (AUTO_DECK_CONFIG.copyFactor[copy] ?? 0.8);
    return { total, comp };
  };
  // デッキ全体の目的関数（交換改善用・高速近似）:
  // 静的スコア＋ペア噛み合い＋カーブ偏差＋中核枚数
  for (const c of candidates)
    c.baseScore = w.performance * c.performance +
      w.synergy * clamp01(c.themeScore * 0.72 + (c.isCore ? 0.45 : 0)) +
      w.level * c.levelScore + w.sustain * c.sustain;
  function objective(countsMap) {
    const entries = Object.entries(countsMap);
    const total = entries.reduce((a, [, n]) => a + n, 0);
    if (!total) return -Infinity;
    let sum = 0, core = 0;
    const cur = {};
    for (const [id, n] of entries) {
      const c = byId.get(id);
      sum += c.baseScore * n;
      if (c.isCore) core += n;
      cur[curveBucket(c.def.cost)] = (cur[curveBucket(c.def.cost)] || 0) + n;
    }
    let pair = 0;
    for (const [idA, nA] of entries)
      for (const [idB, nB] of entries) {
        if (idA >= idB) continue;
        pair += Math.min(nA, 2) * Math.min(nB, 2) *
          pairMatrix[indexOf.get(idA)][indexOf.get(idB)];
      }
    let deviation = 0;
    for (let b = 1; b <= 7; b++)
      deviation += Math.abs((cur[b] || 0) - (targetCurve[b] || 0));
    const coreBonus = theme
      ? Math.min(core, theme.minCoreCopies) * 0.006 : 0;
    return sum / total + pair * 0.0016 - deviation * 0.028 + coreBonus;
  }

  // 貪欲法（同点はcardId順で決定的）
  while (totalOf() < AUTO_DECK_CONFIG.deckSize) {
    let best = null;
    for (const c of candidates) {
      if ((counts[c.cardId] || 0) >= c.owned) continue;
      const { total } = scoreOf(c, counts);
      if (!best || total > best.total + 1e-12 ||
          (Math.abs(total - best.total) <= 1e-12 &&
            c.cardId < best.candidate.cardId))
        best = { candidate: c, total };
    }
    if (!best) break;
    counts[best.candidate.cardId] = (counts[best.candidate.cardId] || 0) + 1;
  }
  // 局所交換改善（決定的・上限付き）
  if (!shortage) {
    let current = objective(counts);
    for (let iter = 0; iter < AUTO_DECK_CONFIG.swapIterations; iter++) {
      let bestSwap = null;
      for (const outId of Object.keys(counts).sort()) {
        for (const c of candidates) {
          if (c.cardId === outId) continue;
          if ((counts[c.cardId] || 0) >= c.owned) continue;
          const trial = { ...counts, [outId]: counts[outId] - 1,
            [c.cardId]: (counts[c.cardId] || 0) + 1 };
          if (!trial[outId]) delete trial[outId];
          const value = objective(trial);
          if (value > current + 1e-9 &&
              (!bestSwap || value > bestSwap.value + 1e-12))
            bestSwap = { trial, value };
        }
      }
      if (!bestSwap) break;
      for (const k of Object.keys(counts)) delete counts[k];
      Object.assign(counts, bestSwap.trial);
      current = bestSwap.value;
    }
  }

  // 採用理由（最終構成に対する内訳）
  const reasons = Object.entries(counts)
    .map(([cardId, count]) => {
      const c = byId.get(cardId);
      const rest = { ...counts, [cardId]: count - 1 };
      if (!rest[cardId]) delete rest[cardId];
      const { total, comp } = scoreOf(c, rest);
      const labels = {
        cost: `コスト${c.def.cost}のカーブ適合`,
        performance: '実Lv性能のコスト対効果',
        synergy: theme ? `「${theme.label}」との関連` : 'シナジー',
        level: `Lv${c.level}`,
        sustain: 'ドロー・継戦',
      };
      const top = Object.entries(comp)
        .map(([k, v]) => [k, v * (w[k] || 0)])
        .sort((a, b) => b[1] - a[1]).slice(0, 2)
        .filter(([, v]) => v > 0.01)
        .map(([k]) => labels[k]);
      const tagText = c.tags.map(t => SYNERGY_TAG_LABELS[t]).join('・');
      return {
        cardId, name: c.def.name, count, level: c.level,
        cost: c.def.cost, kind: c.def.kind,
        score: Number(total.toFixed(4)),
        components: Object.fromEntries(Object.entries(comp)
          .map(([k, v]) => [k, Number(v.toFixed(4))])),
        tags: c.tags,
        reason: [...top, tagText ? `タグ:${tagText}` : '']
          .filter(Boolean).join('／'),
      };
    })
    .sort((a, b) => b.score - a.score || a.cardId.localeCompare(b.cardId));

  const warnings = [];
  if (shortage)
    warnings.push(`所持カードが${shortage}枚不足しています` +
      `（編成可能${availableCopies}枚／必要${AUTO_DECK_CONFIG.deckSize}枚）。` +
      '不足分は自動で補完していません。');
  let coreCopies = 0;
  if (theme) {
    for (const [id, n] of Object.entries(counts)) {
      const c = byId.get(id);
      if (c.isCore) coreCopies += n;
    }
    if (coreCopies < theme.minCoreCopies)
      warnings.push(`テーマ「${theme.label}」の中核カードが不足しています` +
        `（中核${coreCopies}枚／目安${theme.minCoreCopies}枚）。` +
        '不足分は汎用カードで補完しました。');
  }
  const cur = curveOf();
  const curveActual = Object.fromEntries(
    Array.from({ length: 7 }, (_, i) => [i + 1, cur[i + 1] || 0]));
  return {
    ok: shortage === 0 && totalOf() === AUTO_DECK_CONFIG.deckSize,
    leaderId, themeId: themeId || null,
    themeLabel: theme?.label || 'おまかせ',
    counts, total: totalOf(), shortage, availableCopies,
    coreCopies: theme ? coreCopies : null,
    weights: { ...weights }, normalizedWeights: w,
    curveTarget: { ...targetCurve }, curveActual,
    reasons, warnings,
  };
}

// 空き枠の4構築方法から共通編集画面用ドラフトを作る純粋ロジック。
// 保存確定まで保存デッキへは書き込まない（呼び出し側が保持するだけ）。
export function buildDeckDraft(profile, {
  leaderId = profile?.leaderId || 'traveler',
  method = 'manual', sourceDeck = null, themeId = null, name = null,
} = {}) {
  if (method === 'manual')
    return { method, leaderId, name, counts: {}, coverCardId: null,
      autoInfo: null, warnings: [] };
  if (method === 'copy') {
    if (!sourceDeck) throw new Error('複製元のデッキが選択されていません');
    if (sourceDeck.leaderId && sourceDeck.leaderId !== leaderId)
      throw new Error('複製元は同じリーダーのデッキから選んでください');
    return { method, leaderId,
      name: name ?? `${sourceDeck.name}のコピー`,
      counts: { ...sourceDeck.cards },
      coverCardId: sourceDeck.coverCardId ?? null,
      autoInfo: null, warnings: [] };
  }
  if (method === 'auto' || method === 'theme') {
    const result = buildAutoDeck(profile, {
      leaderId, themeId: method === 'theme' ? themeId : null });
    return { method, leaderId,
      name: name ?? (method === 'theme'
        ? `${result.themeLabel}デッキ` : 'おまかせデッキ'),
      counts: { ...result.counts }, coverCardId: null,
      autoInfo: result, warnings: result.warnings };
  }
  throw new Error(`unknown deck build method: ${method}`);
}
