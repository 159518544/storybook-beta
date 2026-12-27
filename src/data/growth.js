// 『境界列車と幻想の絵本』Phase 03 成長マスター（仮バランス値）。
// カード恒久強化 Lv1〜10（ID単位）／リーダー育成 Lv1〜30／報酬資源／国・難易度。
// Lv1は現行性能と完全一致。解決済み定義は複製を返し、グローバルマップは書き換えない。
import { CARD_MAP, COLLECTIBLE_CARDS, ROSELIA_ACTIVES, ROSELIA_PASSIVE } from './cards.js';

export const MATERIAL_NAME = '絵本の欠片';
export const MEMORY_NAME = '記憶の欠片';
export const CARD_MAX_LEVEL = 10;
export const LEADER_MAX_LEVEL = 30;

// 強化費用（指示書2.3。index 0 = Lv1→2 … index 8 = Lv9→10）
// Phase 04.1 費用表（Lv5累計 N75/R150/SR300/UR600、Lv10累計 300/600/1200/2400）
export const CARD_UPGRADE_COSTS = {
  N:  [10, 15, 20, 30, 30, 35, 40, 50, 70],
  R:  [20, 30, 40, 60, 60, 70, 80, 100, 140],
  SR: [40, 60, 80, 120, 120, 140, 160, 200, 280],
  UR: [80, 120, 160, 240, 240, 280, 320, 400, 560],
};
export function cardUpgradeCost(cardId, fromLevel) {
  const card = CARD_MAP[cardId];
  if (!card || !card.collectible) return null;
  if (!Number.isInteger(fromLevel) || fromLevel < 1 || fromLevel >= CARD_MAX_LEVEL) return null;
  return CARD_UPGRADE_COSTS[card.rarity][fromLevel - 1];
}
export function cardUpgradeTotalCost(cardId, fromLevel = 1, toLevel = CARD_MAX_LEVEL) {
  let total = 0;
  for (let lv = fromLevel; lv < toLevel; lv++) total += cardUpgradeCost(cardId, lv) ?? 0;
  return total;
}

// 成長ステップ（Lv2〜Lv10の9段）。各段で必ず性能が変化する。
// トークン: a=攻撃+1 / h=HP+1 / c=コスト-1 / v=効果0のvalue+1 / w=効果0のvalue2+1
//           m=効果0のmaxCost+1 / d=効果0の条件閾値-1（味方N体以上）/ t=効果1のvalue+1
// '+' で複合（節目Lv5・Lv10は大きめ）。毎Lv一律+1方式ではなくカードごとに配分する。
// Phase 04.1: 性能帯は Lv1-4=Lv1性能 / Lv5-9=Lv5性能 / Lv10=Lv10性能。
// 変化は Lv5到達時（index3）と Lv10到達時（index8）のみ。他は蓄積Lv。
export const CARD_GROWTH_STEPS = {
  neu_u01: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  neu_u02: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  neu_u03: ['-', '-', '-', 'h', '-', '-', '-', '-', 'h'],
  neu_u04: ['-', '-', '-', 'a', '-', '-', '-', '-', 'a'],
  neu_u05: ['-', '-', '-', 'a', '-', '-', '-', '-', 'h'],
  neu_u06: ['-', '-', '-', 'h', '-', '-', '-', '-', 'h'],
  neu_u07: ['-', '-', '-', 'h', '-', '-', '-', '-', 'h'],
  neu_u08: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a+w'],
  neu_u09: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a+v+v'],
  neu_s01: ['-', '-', '-', 'v', '-', '-', '-', '-', 'v'],
  neu_s02: ['-', '-', '-', '-', '-', '-', '-', '-', 'v'],
  neu_s03: ['-', '-', '-', 'v', '-', '-', '-', '-', 'w'],
  neu_s04: ['-', '-', '-', 'v', '-', '-', '-', '-', 'v'],
  neu_s05: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  neu_s06: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  toy_u01: ['-', '-', '-', 'a', '-', '-', '-', '-', 'a'],
  toy_u02: ['-', '-', '-', 'h', '-', '-', '-', '-', 'h'],
  toy_u03: ['-', '-', '-', 'a', '-', '-', '-', '-', 'h'],
  toy_s01: ['-', '-', '-', '-', '-', '-', '-', '-', 'v'],
  toy_u04: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a+v'],
  toy_s02: ['-', '-', '-', '-', '-', '-', '-', '-', 'm'],
  toy_u05: ['-', '-', '-', 'h', '-', '-', '-', '-', 'h+d'],
  toy_u06: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  toy_s03: ['-', '-', '-', '-', '-', '-', '-', '-', 'm'],
  toy_u07: ['-', '-', '-', 'h+w', '-', '-', '-', '-', 'a+t'],
  toy_u08: ['-', '-', '-', 'h', '-', '-', '-', '-', 'h+v'],
  // Beta 0.2 新規24種（ドロー/生成/再召喚の個数は原則増やさない）
  neu_u10: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  neu_u11: ['-', '-', '-', 'h', '-', '-', '-', '-', 'h'],
  neu_u12: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  neu_u13: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  neu_s07: ['-', '-', '-', '-', '-', '-', '-', '-', 'x'],
  neu_s08: ['-', '-', '-', '-', '-', '-', '-', '-', 'v'],
  neu_s09: ['-', '-', '-', '-', '-', '-', '-', '-', 'x'],
  neu_s10: ['-', '-', '-', '-', '-', '-', '-', '-', 'v'],
  neu_s11: ['-', '-', '-', '-', '-', '-', '-', '-', 'v'],
  toy_u09: ['-', '-', '-', 'a', '-', '-', '-', '-', 'h'],
  toy_u10: ['-', '-', '-', 'h', '-', '-', '-', '-', 'v'],
  toy_u11: ['-', '-', '-', 'h', '-', '-', '-', '-', 'h'],
  toy_u12: ['-', '-', '-', 'h', '-', '-', '-', '-', 'h'],
  toy_u13: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  toy_u14: ['-', '-', '-', 'h', '-', '-', '-', '-', 'm'],
  toy_u15: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  toy_u16: ['-', '-', '-', 'h', '-', '-', '-', '-', 'h'],
  toy_u17: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  toy_s04: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  toy_s05: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  toy_s06: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  toy_s07: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  toy_s08: ['-', '-', '-', '-', '-', '-', '-', '-', 'w'],
  toy_s09: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  // Phase 10 限定7種（既存性能帯: Lv5/Lv10のみ変化、基礎成長は最大+2。
  // 効果量・閾値・付与量は原則増やさず、スペルはLv10でコスト-1）
  toy_s10: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'], // ほどかれた運命 SR: Lv10 コスト3→2
  toy_u18: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'], // 終幕 SR: 2/3→2/4→3/4
  toy_u19: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'], // 永遠 UR: 5/5→5/6→6/6
  toy_u20: ['-', '-', '-', 'h', '-', '-', '-', '-', 'h'], // ノクス UR: 5/5→5/6→5/7（攻撃力は段階効果で設定）
  toy_u21: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'], // 騎兵 SR: 3/3→3/4→4/4
  toy_u22: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'], // レクイエム UR: 5/5→5/6→6/6
  toy_s11: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'], // カウントダウン UR: Lv10 コスト6→5（Phase 41で基礎コスト7→6へ正式変更）
  // Phase 12 無属性限定12種（既存SR/UR基準範囲内。特殊効果は強化しない。
  // ユニットはLv5 HP+1・Lv10 攻撃+1、スペルはLv10 コスト-1）
  neu_l01: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'], // 羅針盤 SR: Lv10 コスト2→1
  neu_l02: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'], // 断裂 SR: Lv10 コスト2→1
  neu_l03: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'], // 守門者 SR: 2/5→2/6→3/6
  neu_l04: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'], // 双星 SR: 2/1→2/2→3/2（追加の1体も同Lv性能）
  neu_l05: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'], // 錬金術師 SR: 2/2→2/3→3/3
  neu_l06: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'], // 書庫 SR: Lv10 コスト3→2
  neu_l07: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'], // 車掌 UR: 3/4→3/5→4/5
  neu_l08: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'], // 白紙 UR: Lv10 コスト6→5
  neu_l09: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'], // 星海 UR: 4/7→4/8→5/8
  neu_l10: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'], // 鏡界 UR: Lv10 コスト8→7
  neu_l11: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'], // 観測者 UR: 2/5→2/6→3/6
  neu_l12: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'], // 幼星 UR: 1/1→1/2→2/2（成長量+2/+2は不変）
  // 魔法の国38種（ユニットはLv5 HP+1・Lv10 攻撃+1、スペルはLv10 コスト-1。
  // コスト1スペルは下限のため性能変化なし。効果量は原則増やさない）
  mgc_n01: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_n02: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_n03: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_n04: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_r01: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_r02: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_r03: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_r04: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_r05: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_sr01: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_sr02: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_sr03: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_ur01: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_sr05: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_sr06: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_sr07: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_ur03: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_n06: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_n07: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_n09: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_n11: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_n12: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_r07: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_r08: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_r09: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_r10: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_r11: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_sr04: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_sr08: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_sr09: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_sr10: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_ur02: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_ur04: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_ur05: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_r12: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_sr11: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_sr12: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_ur06: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_ur07: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_sr13: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  mgc_r13: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_r14: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  mgc_n05: ['-', '-', '-', '-', '-', '-', '-', '-', '-'],
  mgc_n08: ['-', '-', '-', '-', '-', '-', '-', '-', '-'],
  mgc_n10: ['-', '-', '-', '-', '-', '-', '-', '-', '-'],
  mgc_r06: ['-', '-', '-', '-', '-', '-', '-', '-', '-'],
  // Phase 48 月影の国36種（ユニットLv5 HP+1・Lv10攻撃+1、二重形態は両形態へ同量。スペルLv10コスト-1。効果量は増やさない）
  moon_n01: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_n02: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_n03: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_n04: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_n05: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_n06: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_r01: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_r02: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_r03: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_r04: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_r05: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_r06: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_sr01: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_sr02: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_sr03: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_ur01: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_ur02: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_ur03: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_gsr03: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_gur01: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_gur02: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_gur03: ['-', '-', '-', 'h', '-', '-', '-', '-', 'a'],
  moon_n07: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  moon_n08: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  moon_n09: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  moon_n10: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  moon_r07: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  moon_r08: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  moon_r09: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  moon_r10: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  moon_sr04: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  moon_sr05: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  moon_ur04: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  moon_ur05: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  moon_gsr01: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
  moon_gsr02: ['-', '-', '-', '-', '-', '-', '-', '-', 'c'],
};

const STEP_LABELS = {
  a: '攻撃力+1', h: 'HP+1', c: 'コスト-1', v: '効果量+1', w: '効果量2+1',
  m: '再召喚上限コスト+1', d: '発動条件-1体', t: '破壊時生成+1', x: '追加回復+1',
};
export function growthStepLabel(step) {
  if (step === '-') return '蓄積Lv（性能変化なし）';
  return step.split('+').map(t => STEP_LABELS[t] || t).join('・');
}
// 現在Lvから見て次に性能が変化するLvと、そこまでの累積必要素材（蓄積Lvの明示用）
export function nextGrowthLevel(cardId, fromLevel) {
  const steps = CARD_GROWTH_STEPS[cardId];
  if (!steps) return null;
  for (let lv = fromLevel + 1; lv <= CARD_MAX_LEVEL; lv++) {
    if (steps[lv - 2] !== '-') {
      return { level: lv, cumulativeCost: cardUpgradeTotalCost(cardId, fromLevel, lv),
               diff: growthStepLabel(steps[lv - 2]) };
    }
  }
  return null;
}

function applyStep(def, step) {
  if (step === '-') return; // 蓄積Lv（性能変化なし）
  for (const t of step.split('+')) {
    if (t === 'a') { def.atk += 1;
      if (def.dualForm) for (const f of Object.values(def.dualForm)) f.atk += 1; }
    else if (t === 'h') { def.hp += 1;
      if (def.dualForm) for (const f of Object.values(def.dualForm)) f.hp += 1; }
    else if (t === 'c') def.cost = Math.max(1, def.cost - 1);
    else if (t === 'v') def.effects[0].value += 1;
    else if (t === 'w') def.effects[0].value2 += 1;
    else if (t === 'm') def.effects[0].maxCost += 1;
    else if (t === 'd') {
      const m = /^allyCount>=(\d+)$/.exec(def.effects[0].condition || '');
      if (m) def.effects[0].condition = `allyCount>=${Math.max(1, Number(m[1]) - 1)}`;
    } else if (t === 't' || t === 'x') def.effects[1].value += 1;
    else throw new Error(`unknown growth step token: ${t}`);
  }
}

// 効果文を解決済みパラメータから生成する（Lv1は現行textと一致させる）。
export function cardTextFor(def) {
  // 魔法の国カードは成長で効果量が変わらないためマスター文をそのまま使う
  if (def.faction === 'magic' || def.faction === 'moonshadow') return def.text || '';
  const kw = [];
  if (def.keywords.includes('guard')) kw.push('防壁');
  if (def.keywords.includes('rush'))
    kw.push(def.effects?.length ? '疾走' : '即時攻撃');
  if (def.keywords.includes('guardPierce')) kw.push('防壁貫通');
  const parts = [];
  for (const e of def.effects) {
    const tokenName = e.tokenId === 'toy_t02' ? '小型ぬいぐるみ' : '小型人形';
    if (e.trigger === 'onSummon' && e.effect === 'draw') parts.push(`登場時：${e.value}枚引く`);
    else if (e.trigger === 'onSummon' && e.effect === 'damage')
      parts.push(`登場時：敵ユニット1体に${e.value}ダメージ`);
    else if (e.trigger === 'onSummon' && e.effect === 'buffAtk')
      parts.push(e.value2 > 0
        ? `登場時：他の味方ユニット全体を+${e.value}/+${e.value2}`
        : `登場時：他の味方ユニット全体の攻撃力+${e.value}`);
    else if (e.trigger === 'onSummon' && e.effect === 'healLeader')
      parts.push(`登場時：自分のリーダーHPを${e.value}回復`);
    else if (e.trigger === 'onSummon' && e.effect === 'buffByDestroyed')
      parts.push(`登場時：味方破壊累計${e.value}体ごとに+1/+1（上限+${e.value2}/+${e.value2}）`);
    else if (e.trigger === 'onDeath' && e.effect === 'summonToken')
      parts.push(def.cardId === 'toy_u03'
        ? `破壊時：${tokenName}を${e.value}体召喚`
        : `破壊時：${tokenName}${e.value}体召喚`);
    else if (e.trigger === 'onAllyDeath' && e.effect === 'buff')
      parts.push(e.value === e.value2
        ? `他の味方ユニット破壊ごとに攻撃力・HP+${e.value}`
        : `他の味方ユニット破壊ごとに攻撃力+${e.value}・HP+${e.value2}`);
    else if (e.trigger === 'onTurnEnd' && e.effect === 'summonToken') {
      const n = /^allyCount>=(\d+)$/.exec(e.condition || '')?.[1] ?? 3;
      parts.push(`自陣営ターン終了時：味方ユニット${n}体以上なら${tokenName}${e.value}体召喚`);
    } else if (e.trigger === 'onPlay' && e.effect === 'damage' && e.target === 'allEnemyUnits')
      parts.push(`敵ユニット全体に${e.value}ダメージ`);
    else if (e.trigger === 'onPlay' && e.effect === 'damage')
      parts.push(`敵ユニット1体に${e.value}ダメージ`);
    else if (e.trigger === 'onPlay' && e.effect === 'buff')
      parts.push(`味方ユニット1体を+${e.value}/+${e.value2}`);
    else if (e.trigger === 'onPlay' && e.effect === 'healLeader' && e.value > 0)
      parts.push(`自分のリーダーHPを${e.value}回復`);
    else if (e.trigger === 'onPlay' && e.effect === 'draw' && def.cardId === 'neu_s07')
      parts.push(`${e.value}枚引く`);
    else if (e.trigger === 'onPlay' && e.effect === 'draw' && e.condition === 'allyCount>=3')
      parts.push(`味方が3体以上なら${e.value}枚引く`);
    else if (e.trigger === 'onPlay' && e.effect === 'draw' && def.cardId === 'neu_s11')
      parts.push(`${e.value}枚引く`);
    else if (e.trigger === 'onPlay' && e.effect === 'draw')
      parts.push(`カードを${e.value}枚引く`);
    else if (e.trigger === 'onPlay' && e.effect === 'bounce')
      parts.push('敵ユニット1体を所有者の手札に戻す');
    else if (e.trigger === 'onPlay' && e.effect === 'summonToken')
      parts.push(`${tokenName}を${e.value}体召喚`);
    else if (e.trigger === 'onPlay' && e.effect === 'resurrect' && e.choice)
      parts.push(`墓地のコスト${e.maxCost}以下の味方ユニット1体を選び再召喚`);
    else if (e.trigger === 'onPlay' && e.effect === 'resurrect')
      parts.push(`墓地のコスト${e.maxCost}以下の味方ユニットを最大${e.value}体再召喚`);
    else if (e.trigger === 'onSpellPlay' && e.effect === 'buffSelf')
      parts.push(`自分がスペルを使用した時、自身の攻撃力+${e.value}（ターン${e.perTurnLimit}回）`);
    else if (e.trigger === 'onSpellPlay' && e.effect === 'damageLeader')
      parts.push(`自分がスペルを使用した時、敵リーダーに${e.value}ダメージ（ターン${e.perTurnLimit}回まで）`);
    else if (e.trigger === 'onDeath' && e.effect === 'draw')
      parts.push(`破壊時：${e.value}枚引く`);
    else if (e.trigger === 'onDeath' && e.effect === 'damageLeader')
      parts.push(`破壊時：敵リーダーに${e.value}ダメージ`);
    else if (e.trigger === 'onAllyDeath' && e.effect === 'draw')
      parts.push(`他の味方人形が破壊された時、${e.value}枚引く（ターン${e.perTurnLimit}回）`);
    else if (e.trigger === 'onSummon' && e.effect === 'healUnit')
      parts.push(`登場時：他の味方ユニット1体を${e.value}回復`);
    else if (e.trigger === 'onSummon' && e.effect === 'grantLeaderAura' &&
             e.auraKind === 'drawOnFirstDeckDeath')
      parts.push(`登場時：リーダーに永続効果を付与。各ターン、最初に味方のデッキ由来ユニットが破壊されたとき、カードを${e.value}枚引く（重複しない）`);
    else if (e.trigger === 'onSummon' && e.effect === 'grantLeaderAura' &&
             e.auraKind === 'drawIfHandLowAtTurnStart')
      parts.push(`登場時：リーダーに永続効果を付与。自分のターン開始時、通常ドローの後に手札が${e.value2}枚以下ならカードを${e.value}枚引く（重複しない）`);
    else if (e.trigger === 'onSummon' && e.effect === 'grantLeaderAura')
      parts.push(`登場時：味方累計破壊数が${e.value2}体以上ならリーダーに永続効果を付与。自分のターン終了時、味方累計破壊数が${e.value2}体以上なら小型人形カード${e.value}枚を手札へ追加（重複しない）`);
    else if (e.trigger === 'onSummon' && e.effect === 'generateCard')
      parts.push('登場時：小型人形カード1枚を手札に追加');
    else if (e.trigger === 'onSummon' && e.effect === 'returnGraveyardToHand')
      parts.push(`登場時：墓地のコスト${e.maxCost}以下のユニット1枚を選択して手札へ戻す`);
    else if (e.trigger === 'onSummon' && e.effect === 'transform')
      parts.push('登場時：味方または敵ユニット1体を3/3防壁人形へ変身させる');
    else if (e.trigger === 'onTurnEnd' && e.effect === 'draw')
      parts.push(`自分のターン終了時、手札が2枚以下なら${e.value}枚引く`);
    else if (e.trigger === 'onTurnEnd' && e.effect === 'buffSelf')
      parts.push(`自分のターン終了時、このターンに2体以上召喚していれば自身+${e.value}/+${e.value2}`);
    else if (e.trigger === 'onTurnEnd' && e.effect === 'generateCard')
      parts.push('自分のターン終了時、味方累計破壊数が5体以上なら小型人形カード1枚を手札へ追加');
    else if (e.trigger === 'onTurnEnd' && e.effect === 'buffAllies')
      parts.push(`自分のターン終了時、味方累計破壊数が5体以上なら味方全体+${e.value}/+${e.value2}`);
    else if (e.effect === 'draw' && e.condition === 'allyCount>=3')
      parts.push(`味方が3体以上なら${e.value}枚引く`);
    else if (e.effect === 'draw')
      parts.push(`${e.value}枚引く`);
    else if (e.effect === 'healLeader' && e.value > 0)
      parts.push(`リーダーHPを${e.value}回復`);
    else if (e.effect === 'healLeader')
      continue;
    else if (e.effect === 'returnGraveyardToDeck' && e.choice)
      parts.push(`墓地のカード${e.value}枚を選択して山札へ戻す`);
    else if (e.effect === 'returnGraveyardToDeck' && def.cardId === 'neu_s11')
      parts.push(`墓地のカード最大${e.value}枚を山札へ戻し`);
    else if (e.effect === 'returnGraveyardToDeck')
      parts.push(`墓地のランダムなカード最大${e.value}枚を山札へ戻す`);
    else if (e.effect === 'destroyAllyAndDraw')
      parts.push(`味方ユニット1体を破壊して${e.value}枚引く`);
    else if (e.effect === 'destroyBoth')
      parts.push('味方1体と敵1体を選んで両方を破壊');
    else if (e.effect === 'destroyUnit')
      parts.push('敵ユニット1体を破壊');
    else if (e.effect === 'fuseDolls')
      parts.push('小型人形2体を選んで3/3疾走の合成人形に変換');
    else if (e.effect === 'summonByDestroyed')
      parts.push(`味方累計破壊数${e.value}体ごとに小型人形1体召喚（最大${e.value2}体）`);
    else if (e.effect === 'generateRandom')
      parts.push(`おもちゃの国のコスト${e.maxCost}以下のカードをランダムに${e.value}枚手札へ追加`);
    else if (e.effect === 'destroyBothAndDraw')
      parts.push(`味方ユニット1体と敵ユニット1体を選んで両方を破壊し、カードを${e.value}枚引く`);
    else if (e.effect === 'fillBoardWithTokens')
      parts.push(`登場時：味方累計破壊数が${e.value}体以上なら、盤面の空きを小型人形で埋め、味方ユニット全体を+${e.buffAtk ?? e.value2}/+${e.buffHp ?? e.value2}する。この効果で召喚された小型人形は疾走を持つ`);
    else if (e.effect === 'destroyedTierAwaken') {
      const t = Object.fromEntries((e.tiers || []).map(x => [x.min, x]));
      parts.push(`登場時：味方累計破壊数に応じて変化する。5体以上：敵ユニット全体を破壊。10体以上：攻撃力${t[10]?.atk}・疾走になり、敵ユニット全体を破壊。15体以上：攻撃力${t[15]?.atk}・疾走になり、敵ユニット全体を破壊`);
    } else if (e.trigger === 'static' && e.effect === 'grantKeyword')
      parts.push('このユニットが場にいる間、ほかの味方ユニットは疾走を持つ');
    else if (e.trigger === 'onAttackLeader' && e.effect === 'damageAllExceptSelf')
      parts.push(`敵リーダーを攻撃したとき、自身を除く全てのユニットに${e.value}ダメージ`);
    else if (e.effect === 'tieredEnemyBlast') {
      const t = Object.fromEntries((e.tiers || []).map(x => [x.min, x]));
      parts.push(`味方累計破壊数に応じて変化する。敵ユニット全体に${t[0]?.damage}ダメージ。5体以上：代わりに${t[5]?.damage}ダメージ。10体以上：${t[10]?.damage}ダメージに加え、リーダーに永続効果を付与。敵ターン開始時、敵リーダーに${t[10]?.aura?.value}ダメージ（重複しない）`);
    }
    else if (e.effect === 'drawThenBottom')
      parts.push(`カードを${e.value}枚引き、その後手札${e.value2}枚を選んで山札の底へ戻す（破壊扱いにはならない）`);
    else if (e.effect === 'damageDrawIfDestroyed')
      parts.push(`敵ユニット1体に${e.value}ダメージ。そのユニットを破壊したらカードを${e.value2}枚引く`);
    else if (e.effect === 'summonCopy')
      parts.push('登場時：もう1体の双星の旅人を召喚する（追加の1体は登場時効果を発動せず、破壊時はトークンとして扱う）');
    else if (e.effect === 'modifyStats')
      parts.push(`登場時：味方または敵ユニット1体の攻撃力+${e.value}・HP${e.value2}（能力値の変更。HPが0以下になれば破壊される）`);
    else if (e.effect === 'drawUpTo')
      parts.push(`手札が${e.value}枚になるまでカードを引く`);
    else if (e.effect === 'grantLeaderAura' &&
             e.auraKind === 'drawIfHandLowAtTurnStart')
      parts.push(`登場時：リーダーに永続効果を付与。自分のターン開始時、通常ドローの後に手札が${e.value2}枚以下ならカードを${e.value}枚引く（重複しない）`);
    else if (e.effect === 'destroyAllUnits')
      parts.push('全てのユニットを破壊する');
    else if (e.effect === 'healOtherAllies')
      parts.push(`自分のターン終了時、他の味方ユニット全体を${e.value}回復`);
    else if (e.effect === 'swapBoards')
      parts.push('自分と相手の盤面のユニットを全て入れ替える（召喚・破壊扱いにはならない。能力値・付与効果・攻撃済み状態は維持され、破壊されたときは元の所有者の墓地へ送られる）');
    else if (e.effect === 'damageRandomEnemy')
      parts.push(`自分のターン終了時、ランダムな敵ユニット1体に${e.value}ダメージ`);
    else if (e.trigger === 'onTurnStart' && e.effect === 'buffSelf')
      parts.push(`自分のターン開始時、自身を+${e.value}/+${e.value2}する（召喚したターンの開始時には発動しない）`);
    else parts.push(def.text || '');
  }
  // キーワードのみのカードは現行text（防壁／即時攻撃）をそのまま使う
  if (!parts.length) return def.text || '';
  const head = kw.length && def.kind === 'unit' ? kw.join('。') + '。' : '';
  // 現行表記に合わせる: 防壁＋登場時効果は「防壁。登場時：…」
  return head + (def.cardId === 'neu_s11' ? parts.join('、') : parts.join('。'));
}

export const PERFORMANCE_LEVELS = [1, 5, 10];
export function performanceLevel(level) {
  if (!Number.isInteger(level) || level < 1 || level > CARD_MAX_LEVEL)
    throw new Error(`card level out of range: ${level}`);
  return level >= 10 ? 10 : level >= 5 ? 5 : 1;
}
export function nextPerformanceLevel(level) {
  return level < 5 ? 5 : level < 10 ? 10 : null;
}
// 解決済みカード定義（複製）。level省略時はLv1。トークンは常にLv1相当。
export function resolveCard(cardId, level = 1) {
  const base = CARD_MAP[cardId];
  if (!base) throw new Error(`unknown cardId: ${cardId}`);
  const def = structuredClone(base);
  def.level = 1;
  if (!base.collectible) return def;
  if (!Number.isInteger(level) || level < 1 || level > CARD_MAX_LEVEL)
    throw new Error(`card level out of range: ${level}`);
  const steps = CARD_GROWTH_STEPS[cardId];
  if (!steps || steps.length !== CARD_MAX_LEVEL - 1)
    throw new Error(`growth table missing for ${cardId}`);
  for (let lv = 2; lv <= level; lv++) applyStep(def, steps[lv - 2]);
  def.level = level;
  def.text = cardTextFor(def);
  return def;
}
export function cardGrowthTable(cardId) {
  return Array.from({ length: CARD_MAX_LEVEL }, (_, i) => {
    const lv = i + 1;
    const def = resolveCard(cardId, lv);
    return {
      cardId, name: def.name, rarity: def.rarity, faction: def.faction, kind: def.kind,
      level: lv, cost: def.cost, atk: def.atk, hp: def.hp,
      effects: def.effects, text: def.text,
      diffFromPrev: lv === 1 ? '初期性能（現行と同一）' : growthStepLabel(CARD_GROWTH_STEPS[cardId][lv - 2]),
      costToNext: cardUpgradeCost(cardId, lv),
      cumulativeCost: cardUpgradeTotalCost(cardId, 1, lv),
    };
  });
}
export function allCardGrowthTables() {
  return COLLECTIBLE_CARDS.map(c => cardGrowthTable(c.cardId));
}

// ---------------------------------------------------------------- リーダー育成
// 現在Lv→次Lv必要EXP（指示書3.2。Lv10到達まで合計440）
export const LEADER_EXP_TO_NEXT = [
  20, 25, 30, 35, 40, 50, 60, 80, 100, 250,
  325, 400, 500, 620, 750, 900, 1100, 1300, 1600, 2000,
  2300, 2700, 3000, 3800, 4500, 5500, 6500, 8000, 10000,
];
export const LEADER_MAX_EXP = LEADER_EXP_TO_NEXT.reduce((a, b) => a + b, 0);
export const LEADER_CUMULATIVE_EXP = (() => {
  const out = [0];
  for (const n of LEADER_EXP_TO_NEXT) out.push(out[out.length - 1] + n);
  return out; // index = level-1
})();
export function leaderLevelFromExp(exp) {
  if (!Number.isInteger(exp) || exp < 0) throw new Error(`exp must be a non-negative integer: ${exp}`);
  let lv = 1;
  while (lv < LEADER_MAX_LEVEL && exp >= LEADER_CUMULATIVE_EXP[lv]) lv++;
  return lv;
}
export function leaderExpProgress(exp) {
  const level = leaderLevelFromExp(exp);
  const base = LEADER_CUMULATIVE_EXP[level - 1];
  const next = level >= LEADER_MAX_LEVEL ? null : LEADER_EXP_TO_NEXT[level - 1];
  return {
    level, exp, expInLevel: exp - base, expToNext: next === null ? null : base + next - exp,
    nextLevelExp: next, isMax: level >= LEADER_MAX_LEVEL,
  };
}
export const MEMORY_FRAGMENT_EXP = 10;

// リーダー成長表。Lv1現行一致、Lv10で主要能力完成・最終増加分の約75%、以降は小幅。
// traveler: HP30→38（Lv10で36）、開始回復2→5（Lv10で4）、技能コスト2→1（Lv10）
const TRAVELER_HP_BONUS = [0,1,1,2,2,3,3,4,5,6, 6,6,7,7,7,7,8,8,8,8, 8,8,8,8,8,8,8,8,8,8];
const TRAVELER_HEAL =     [2,2,2,3,3,3,3,4,4,4, 4,4,4,4,4,4,4,4,5,5, 5,5,5,5,5,5,5,5,5,5];
// doll-girl: HP28→36（Lv10で34）、開始小型1→2（Lv10）、ゲージ消費5→4（Lv5）、
// 再召喚上限コスト3→5（Lv10で4、Lv25で5）
const DOLL_HP_BONUS = [0,1,1,2,2,3,3,4,5,6, 6,6,7,7,7,7,8,8,8,8, 8,8,8,8,8,8,8,8,8,8];
const DOLL_MAX_COST = [3,3,3,3,3,3,3,3,3,4, 4,4,4,4,4,4,4,4,4,4, 4,4,4,4,5,5,5,5,5,5];

export function resolveLeader(leaderId, level = 1) {
  if (!Number.isInteger(level) || level < 1 || level > LEADER_MAX_LEVEL)
    throw new Error(`leader level out of range: ${level}`);
  const i = level - 1;
  if (leaderId === 'traveler') {
    const heal = TRAVELER_HEAL[i];
    const cost = level >= 10 ? 1 : 2;
    return {
      leaderId, name: '絵本の旅人', level, maxHp: 30 + TRAVELER_HP_BONUS[i],
      passive: { trigger: 'battleStart', target: 'selfLeader', condition: null,
        effect: 'healLeader', value: heal,
        text: `戦闘開始時（マリガン後）にHPを${heal}回復（上限は最大HP）` },
      active: { name: 'ページをめくる', trigger: 'active', target: 'none', condition: null,
        effect: 'draw', value: 1, cost, oncePerTurn: true,
        text: `${cost}マナ：1枚引く（1ターン1回）` },
      text: '境界列車に乗って絵本の国々を巡る旅人。',
    };
  }
  if (leaderId === 'doll-girl') {
    const tokens = level >= 10 ? 2 : 1;
    const gaugeCost = level >= 5 ? 4 : 5;
    const maxCost = DOLL_MAX_COST[i];
    return {
      leaderId, name: '忘れられた人形の少女', level, maxHp: 28 + DOLL_HP_BONUS[i],
      passive: { trigger: 'battleStart', target: 'none', condition: null,
        effect: 'summonToken', value: tokens, tokenId: 'toy_t01',
        text: `戦闘開始時に小型人形${tokens}体を召喚。味方のデッキ由来ユニット破壊ごとに修理ゲージ+1（最大5、トークンは加算しない）` },
      active: { name: 'もう一度、一緒に', trigger: 'active', target: 'allyGraveyardUnit',
        condition: null, effect: 'resummon', value: 1, cost: 0,
        gaugeCost, gaugeMax: 5, maxCost, oncePerTurn: true,
        text: `修理ゲージ${gaugeCost}消費：墓地からコスト${maxCost}以下の味方ユニット1体を選び再召喚（1ターン1回、マナ消費なし）` },
      text: '忘れられた人形だった少女。仲間の玩具を修理して守り続けてきた。',
    };
  }
  if (leaderId === 'magic-girl') {
    // 魔法の国リーダー成長（仮値。データで調整可能）:
    // Lv1 HP28・初期魔力1・最大魔力5 / Lv5 HP+2 / Lv10 初期魔力2 /
    // Lv15 HP+2 / Lv20 最大魔力6 / Lv25 HP+2 / Lv30 魔法陣コスト2
    const hpBonus = (level >= 5 ? 2 : 0) + (level >= 15 ? 2 : 0) +
      (level >= 25 ? 2 : 0);
    const initial = level >= 10 ? 2 : 1;
    const maxPower = level >= 20 ? 6 : 5;
    const magicCost = level >= 30 ? 2 : 3;
    return {
      leaderId, name: '天才魔法少女（仮）', level, maxHp: 28 + hpBonus,
      countryId: 'magic',
      magicPower: { initial, max: maxPower },
      passive: { name: '魔導の探求', trigger: 'onSpellPlay', target: 'none',
        condition: null, effect: 'gainMagic', value: 1,
        text: 'スペルを使用するたび魔力+1（魔力はターンをまたいで保持）' },
      active: { name: '魔法陣展開', trigger: 'active', target: 'magicCircle',
        condition: null, effect: 'installMagicCircle', value: 1, cost: 0,
        magicCost, oncePerTurn: true,
        text: `魔力${magicCost}消費：魔法陣（炎／癒し／知識／増幅）から1つを選んで設置（最大2つまで・1ターン1回）` },
      text: '魔法学院の天才魔法少女（仮名・正式設定は未確定）。',
    };
  }

  if (leaderId === 'roselia') {
    // Phase 55 ロゼリア確定能力。初期HP30。成長は既存方式（Lv5/15/25で
    // HP+2ずつ、Lv30でHP36）。血晶は確定仕様どおり初期1・最大5を全Lv維持し、
    // スキル消費も全Lv固定（成長で確定仕様を変えない）。
    const hpBonus = (level >= 5 ? 2 : 0) + (level >= 15 ? 2 : 0) +
      (level >= 25 ? 2 : 0);
    return {
      leaderId, name: '血の女王ロザリア', level, maxHp: 30 + hpBonus,
      countryId: 'moonshadow',
      bloodCrystal: { initial: 1, max: 5, gainPerTurnCap: 3 },
      passive: structuredClone(ROSELIA_PASSIVE),
      active: { name: 'リーダースキル（4種選択）', trigger: 'active',
        target: 'none', condition: null, effect: 'roseliaSkillChoice',
        value: 1, cost: 0, oncePerTurn: true,
        text: '血晶を消費して4種のスキルから1つを選ぶ（1ターンに1つまで）：血の代償（血晶1：自傷1・1ドロー）／昼夜の境界（血晶1：昼夜切替）／紅月の祝福（血晶2：味方1体+1/+1・吸血付与）／血晶の解放（血晶すべて：敵フォロワー1体に消費数ダメージ）' },
      actives: structuredClone(ROSELIA_ACTIVES),
      text: '人間と吸血鬼の混血の令嬢。昼は本来の性格で、夜は凶変を演じる。',
    };
  }
  throw new Error(`unknown player leaderId: ${leaderId}`);
}
export function leaderGrowthTable(leaderId) {
  return Array.from({ length: LEADER_MAX_LEVEL }, (_, i) => {
    const lv = i + 1;
    const def = resolveLeader(leaderId, lv);
    return {
      leaderId, name: def.name, level: lv, maxHp: def.maxHp,
      passiveText: def.passive.text, activeText: def.active.text,
      cumulativeExp: LEADER_CUMULATIVE_EXP[i],
      expToNext: lv >= LEADER_MAX_LEVEL ? null : LEADER_EXP_TO_NEXT[i],
    };
  });
}
export const PLAYER_LEADER_IDS = ['traveler', 'doll-girl', 'magic-girl', 'roselia'];

// ---------------------------------------------------------------- 報酬資源・経験値（指示書4.1/3.2 仮案）
export const BATTLE_RESOURCE_REWARDS = {
  normal:    { fragments: 4,  memory: 0, exp: 20 },
  elite:     { fragments: 12, memory: 1, exp: 40 },
  midboss:   { fragments: 20, memory: 2, exp: 60 },
  finalboss: { fragments: 30, memory: 3, exp: 100 },
};
export const CHEST_RESOURCE_REWARD = { fragments: 8, memory: 1 };
export const CLEAR_BONUS = { fragments: 20, memory: 2, exp: 30 };
export const FIRST_CLEAR_EXP_BONUS = 100;
// Phase 41: Hardクリア報酬は当面Normal最終ボス報酬の2倍（アイテム類）。
// 初回固定報酬・衣装等の正式報酬は後回し（未実装）。
export const HARD_REWARD_MULTIPLIER = 2;
// 指定イベントの成功/対象選択時のみ付与（選択確定時に1回。settledで二重防止）
export const EVENT_RESOURCE_REWARDS = {
  'repair-shop:heal': { fragments: 5, memory: 0, exp: 0 },
  'repair-shop:buff': { fragments: 5, memory: 0, exp: 0 },
  'surprise-box:card': { fragments: 5, memory: 1, exp: 10 },
  'surprise-box:blessing': { fragments: 5, memory: 0, exp: 10 },
  'forgotten-plush:play': { fragments: 5, memory: 1, exp: 10 },
  'forgotten-plush:invite': { fragments: 5, memory: 1, exp: 10 },
  'toy-train-stop:heal': { fragments: 5, memory: 0, exp: 0 },
  'toy-train-stop:cargo': { fragments: 5, memory: 1, exp: 10 },
  'doll-tea-party:heal': { fragments: 5, memory: 0, exp: 10 },
  'doll-tea-party:buff': { fragments: 5, memory: 0, exp: 10 },
  'doll-tea-party:random-blessing': { fragments: 5, memory: 1, exp: 10 },
};

// 条件達成報酬（検証用仮案。正式な対象・回数・量は確認待ち。限定toy_u08は配布しない）
export const CONDITION_REWARDS = [
  { id: 'toy-normal-clear-5', name: 'おもちゃの国 Normal 5回攻略',
    description: '国固有SRカード「からくり騎士」を1枚獲得（仮案）',
    condition: { type: 'countryClears', country: 'toy', difficulty: 'normal', count: 5 },
    reward: { cardId: 'toy_u06' } },
  { id: 'elite-wins-10', name: '強敵累計10勝',
    description: '絵本の欠片100・記憶の欠片3を獲得（仮案）',
    condition: { type: 'eliteWins', count: 10 },
    reward: { fragments: 100, memory: 3 } },
];

// ---------------------------------------------------------------- 国・難易度・衣装（枠のみ。未実装は出発不可）
// Phase 03.1 時空航路室: 国ごとに世界ランク・表示位置・解放状態・対応難易度・
// 素材ID・紹介・ボス情報・報酬情報・出発先を管理する。新国はここへ
// rank / slot 付きで追加するだけで航路室UIに表示される（UI本体は書き換えない）。
// 世界ランクとNormal/Hard難易度は別管理。国数・解放条件の正式決定は後続企画で、
// 未制作国は仮のプレイ可能コンテンツとして作らない（出発不可を維持）。
export const WORLD_RANKS = [
  { rank: 1, label: 'Rank I', maxWorlds: 5 },
  { rank: 2, label: 'Rank II', maxWorlds: 5 },
  { rank: 3, label: 'Rank III', maxWorlds: 5 },
];
export const COUNTRIES = [
  { countryId: 'toy', name: 'おもちゃの国', playable: true,
    rank: 1, slot: 0, assetId: 'world.toy', unlockState: 'unlocked',
    difficulties: ['normal', 'hard', 'expert', 'lunatic'], destination: 'toy',
    description: 'かつて、笑い声で満ちていた王国。持ち主に忘れられたおもちゃたちは、今も帰りを待ち続けている。止まった時計の針が再び動き出すとき、忘れられた物語が始まる。',
    bossName: '忘れられた人形の少女', feature: '人形展開・再召喚・防壁',
    bosses: [
      { role: '中ボス', name: 'ぬいぐるみの守護者',
        brief: '防壁と回復で守る、ぬいぐるみたちの守護者。',
        text: '防壁と回復で守りを固め、小型ぬいぐるみで盤面を埋める防御型。' },
      { role: '最終ボス', name: '忘れられた人形の少女',
        brief: '忘れられた人形の少女が待つ、物語の終着点。',
        text: '最大HP32。小型人形の展開と再召喚で盤面を維持し、HP16以下で覚醒してクマの人形と全体強化で押し切る連携型。' },
    ],
    rewards: {
      firstClear: [
        '中ボス撃破ごと：カード「ぬいぐるみの守護者」（手動撃破時）',
        '最終ボスNormal初回：リーダー「人形の少女」・世界法則「終わらない遊び」・上位国解放フラグ',
      ],
      cards: 'おもちゃの国カード26種＋無属性カード24種（報酬抽選・宝箱・イベント）',
      byDifficulty: 'Normal：既存の報酬抽選表。Hard：最終ボス直接対決1戦（報酬はNormal最終ボス報酬の2倍。初回完全手動クリアで限定衣装解放、衣装以外の初回固定報酬は未決定）。Expert／Lunatic：準備中',
      outfit: '限定衣装：Hard初回完全手動クリア「黒薔薇のドレス（仮）」／Expert（準備中）初回完全手動クリア「桜の振袖（仮）」。その他5種は入手方法未決定',
    } },
  // Phase 26 魔法の国: 解放条件はおもちゃの国Normalクリア。
  // playable は実装済みを表し、解放可否は countryUnlockStatus（run.js）が
  // profile.countryProgress.toy.normal.clears から導出する（既存クリア者は即解放）。
  { countryId: 'magic', name: '魔法の国', playable: true,
    rank: 1, slot: 1, assetId: 'world.magic', unlockState: 'conditional',
    unlockRequires: { countryId: 'toy', difficulty: 'normal', clears: 1 },
    unlockText: 'おもちゃの国Normalをクリアすると解放されます',
    difficulties: ['normal', 'hard', 'expert', 'lunatic'], destination: 'magic',
    description: '浮遊する魔法学院を中心とした国。魔力・魔法陣・詠唱を巡る冒険が待っている。',
    bossName: '天才魔法少女', feature: '魔力蓄積・魔法陣・魔力連鎖・詠唱',
    bosses: [
      { role: '中ボス', name: '禁書の守護者・グリモア',
        brief: '禁書解放の詠唱で全体除去を狙う守護者。',
        text: '最大HP30。戦闘開始時に3ターン詠唱「禁書解放」を設置し、敵フォロワー全体に3ダメージ。詠唱妨害が可能。' },
      { role: '最終ボス', name: '天才魔法少女',
        brief: '知識の魔法陣と世界改変の詠唱を使う最終ボス。',
        text: '最大HP36。知識の魔法陣でドローを増やし、覚醒時に魔法陣が強化され「世界改変の詠唱」を設置する。' },
    ],
    rewards: {
      firstClear: [
        '中ボス撃破ごと：カード「魔導学院の主席研究官」（手動撃破時）',
        '最終ボスNormal初回：リーダー「天才魔法少女（仮）」・世界法則「尽きない探求」・カード「禁書を統べる少女」',
      ],
      cards: '魔法の国カードのみ（報酬抽選・宝箱・イベント。枚数・金貨等はおもちゃの国と同数）',
      byDifficulty: 'Normal：おもちゃの国準拠の報酬表。Hard以降：最終ボス直接対決1戦（準備中・報酬未確定）',
      outfit: '限定衣装：天才魔法少女の衣装8種は入手方法未決定（名称は仮名）',
    } },
  // Phase 48 月影の国: 解放条件は未確定のため暫定で魔法の国Normalクリア。
  // Normal接続基盤を優先し、Hard以降は準備中。敵・報酬・物語は仮構成。
  { countryId: 'moonshadow', name: '月影の国', playable: true,
    rank: 1, slot: 2, assetId: 'world.moonshadow', unlockState: 'conditional',
    unlockRequires: { countryId: 'magic', difficulty: 'normal', clears: 1 },
    unlockText: '魔法の国Normalをクリアすると解放されます（暫定）',
    difficulties: ['normal', 'hard', 'expert', 'lunatic'], destination: 'moonshadow',
    description: '人間と吸血鬼が混在するゴシック調の王国。表向きは美しい人間の王国だが、夜になると吸血鬼による被害が相次いでいる。',
    bossName: 'ロゼリア・ヴァルクレア', feature: '昼夜・二重形態・自傷・吸血・血晶',
    bosses: [
      { role: '中ボス', name: '仮面の伯爵（仮）',
        brief: '昼と夜で姿を変える貴族（仮構成）。',
        text: '最大HP30（仮）。昼夜に応じて性能が変わるフォロワーで戦う中ボス（仮構成）。' },
      { role: '最終ボス', name: 'ロゼリア・ヴァルクレア',
        brief: '混血の令嬢。通常形態「白薔薇の令嬢」から「紅月の吸血姫」へ覚醒する。',
        text: '通常形態HP32。HP16以下で覚醒しHP18の「紅月の吸血姫」となり、戦闘を強制的に夜へ切り替えて血晶を5まで獲得する。' },
    ],
    rewards: {
      firstClear: [
        '最終ボスNormal初回：リーダー「血の女王ロザリア」',
      ],
      cards: '月影の国カード30種（報酬抽選・宝箱・イベント。限定6種は限定召喚のみ）',
      byDifficulty: 'Normal：既存国準拠の報酬表（暫定）。Hard以降：最終ボス直接対決1戦（準備中・報酬未確定）',
      outfit: '限定衣装：未決定',
    } },
];
// Phase 39/40 難易度4種。Normalは既存ルート攻略、Hard以降は最終ボス
// 直接対決1戦（通常形態→覚醒形態）の形式。Phase 40でおもちゃの国Hardのみ
// playable化し、魔法の国HardとExpert／Lunaticは準備中のままにする。
// 出現条件 appearsAfter と解放条件（前難易度初回クリア）は
// src/run/difficulty.js が管理する。
// Phase 42: boss形式の description は国別テンプレート。{bossName} を
// COUNTRIES.bossName で展開し、未実装の国・難易度には「現在は準備中です」
// を付ける（difficultyDescription）。生の description を直接表示しないこと
// （特定国のボス名固定・準備中表記の付け忘れを防ぐ）。
export const DIFFICULTIES = [
  { difficultyId: 'normal', name: 'Normal', playable: true, mode: 'route',
    appearsAfter: null,
    description: '既存ルートを攻略する通常の冒険。' },
  { difficultyId: 'hard', name: 'Hard', playable: true, mode: 'boss',
    playableCountries: ['toy'], appearsAfter: null,
    description: '最終ボス「{bossName}」との直接対決1戦（通常形態・覚醒形態を連続して攻略）。' },
  { difficultyId: 'expert', name: 'Expert', playable: false, mode: 'boss',
    appearsAfter: 'hard',
    description: '最終ボス「{bossName}」との直接対決1戦（通常形態・覚醒形態を連続して攻略）。現在は準備中です。' },
  { difficultyId: 'lunatic', name: 'Lunatic', playable: false, mode: 'boss',
    appearsAfter: 'expert',
    description: '最終ボス「{bossName}」との直接対決1戦（通常形態・覚醒形態を連続して攻略）。現在は準備中です。' },
];
export const ROUTE_GRAPH = {
  nodes: COUNTRIES.map(c => ({ countryId: c.countryId, playable: c.playable })),
  edges: [{ from: 'toy', to: 'magic', locked: false,
      unlockRequires: { countryId: 'toy', difficulty: 'normal', clears: 1 } },
    { from: 'magic', to: 'moonshadow', locked: false,
      unlockRequires: { countryId: 'magic', difficulty: 'normal', clears: 1 } }],
};
export function isPlayableCountryDifficulty(countryId, difficultyId) {
  const c = COUNTRIES.find(x => x.countryId === countryId);
  const d = DIFFICULTIES.find(x => x.difficultyId === difficultyId);
  return !!(c?.playable && d?.playable &&
    (!d.playableCountries || d.playableCountries.includes(countryId)));
}
// 衣装枠（性能不変・同一リーダーID。未制作衣装はロック表示のみ）
// Phase 03.3D: 衣装ごとに立ち絵素材・表情差分枠・解放条件を参照する。
// 表情差分は未制作のため通常のみ（差分を新規生成しない）。
// doll-girl-maid はユーザー提供画像の仮衣装（名称・解放条件は未確定）。
// 確認できるよう現時点では選択可能とし、正式決定時に条件を差し替える。
export const OUTFITS = [
  { outfitId: 'traveler-default', leaderId: 'traveler', name: '通常衣装',
    unlockedByDefault: true, unlockText: '初期衣装',
    assetId: 'char.traveler', expressions: ['normal'] },
  { outfitId: 'doll-girl-default', leaderId: 'doll-girl', name: '通常衣装',
    unlockedByDefault: true, unlockText: '初期衣装',
    assetId: 'char.toy-doll-girl', expressions: ['normal'] },
  { outfitId: 'doll-girl-maid', leaderId: 'doll-girl',
    name: 'メイド衣装（仮）', provisional: true,
    unlockedByDefault: true,
    unlockText: '名称・解放条件は未確定（仮衣装・確認用に選択可能）',
    assetId: 'char.doll-girl-maid', expressions: ['normal'] },
  // Phase 06.5 好感度衣装（名称は仮名・provisional、正式名は確認待ち）。
  // 絆Rank到達で解放。性能には影響しない。
  { outfitId: 'doll-girl-bond50', leaderId: 'doll-girl',
    name: '花咲くお出かけ日和', provisional: true, bondRank: 50, bondStoryId: 'doll-story-5',
    unlockedByDefault: false,
    unlockText: '絆Rank50・第5話読了で解放',
    lockedReason: '絆Rank50到達と第5話の読了で解放されます',
    assetId: 'char.doll-girl-bond50', expressions: ['normal'] },
  { outfitId: 'doll-girl-bond100', leaderId: 'doll-girl',
    name: '星巡りの衣装', provisional: true, bondRank: 100, bondStoryId: 'doll-story-10',
    unlockedByDefault: false,
    unlockText: '絆Rank100・第10話読了で解放',
    lockedReason: '絆Rank100到達と第10話の読了で解放されます',
    assetId: 'char.doll-girl-bond100', expressions: ['normal'] },
  // Phase 44 人形の少女着せ替え7種（2026-12-26ユーザー提供・名称は仮名・
  // provisional、正式名・正式採否は確認待ち）。シート1中央（黒赤ローズ）
  // =Hard報酬、シート2左（桜着物）=Expert報酬、他5種の入手方法は
  // 後日決定のため当面入手不可（unlockPending）。
  { outfitId: 'doll-girl-marine-light', leaderId: 'doll-girl',
    name: '潮風のマリンドレス（仮）', provisional: true, unlockPending: true,
    unlockedByDefault: false,
    unlockText: '入手方法は未決定（後日決定）',
    lockedReason: '入手方法が未決定のため現在は入手できません',
    assetId: 'char.doll-girl-marine-light', expressions: ['normal'] },
  { outfitId: 'doll-girl-hard', leaderId: 'doll-girl',
    name: '黒薔薇のドレス（仮）', provisional: true,
    unlockCondition: { type: 'difficulty-clear', countryId: 'toy', difficulty: 'hard' },
    unlockedByDefault: false,
    unlockText: 'おもちゃの国Hard初回完全手動クリアで解放',
    lockedReason: 'おもちゃの国Hard初回完全手動クリアで解放されます',
    assetId: 'char.doll-girl-hard', expressions: ['normal'] },
  { outfitId: 'doll-girl-bunny', leaderId: 'doll-girl',
    name: 'うさ耳ピンクドレス（仮）', provisional: true, unlockPending: true,
    unlockedByDefault: false,
    unlockText: '入手方法は未決定（後日決定）',
    lockedReason: '入手方法が未決定のため現在は入手できません',
    assetId: 'char.doll-girl-bunny', expressions: ['normal'] },
  { outfitId: 'doll-girl-expert', leaderId: 'doll-girl',
    name: '桜の振袖（仮）', provisional: true,
    unlockCondition: { type: 'difficulty-clear', countryId: 'toy', difficulty: 'expert' },
    unlockedByDefault: false,
    unlockText: 'おもちゃの国Expert初回完全手動クリアで解放（Expertは準備中）',
    lockedReason: 'Expertは準備中のため現在は入手できません',
    assetId: 'char.doll-girl-expert', expressions: ['normal'] },
  { outfitId: 'doll-girl-maid-rose', leaderId: 'doll-girl',
    name: '薔薇メイド衣装（仮）', provisional: true, unlockPending: true,
    unlockedByDefault: false,
    unlockText: '入手方法は未決定（後日決定）',
    lockedReason: '入手方法が未決定のため現在は入手できません',
    assetId: 'char.doll-girl-maid-rose', expressions: ['normal'] },
  { outfitId: 'doll-girl-pajama', leaderId: 'doll-girl',
    name: '星月パジャマ（仮）', provisional: true, unlockPending: true,
    unlockedByDefault: false,
    unlockText: '入手方法は未決定（後日決定）',
    lockedReason: '入手方法が未決定のため現在は入手できません',
    assetId: 'char.doll-girl-pajama', expressions: ['normal'] },
  { outfitId: 'doll-girl-marine-navy', leaderId: 'doll-girl',
    name: '紺碧マリンドレス（仮）', provisional: true, unlockPending: true,
    unlockedByDefault: false,
    unlockText: '入手方法は未決定（後日決定）',
    lockedReason: '入手方法が未決定のため現在は入手できません',
    assetId: 'char.doll-girl-marine-navy', expressions: ['normal'] },
  // Phase 26 魔法リーダー通常衣装（最終ボス立ち絵を流用・provisional）
  { outfitId: 'magic-girl-default', leaderId: 'magic-girl', name: '通常衣装',
    unlockedByDefault: true, provisional: true,
    unlockText: '魔法の国Normal初回クリアでリーダー解放',
    assetId: 'enemy.magic-final-boss', expressions: ['normal'] },
  // Phase 44 天才魔法少女着せ替え8種（2026-12-26ユーザー提供・名称は
  // 仮名・provisional。シート2左の黒紫魔法衣装は実装済みのため除外。
  // 入手方法は後日決定のため当面入手不可（unlockPending））
  { outfitId: 'magic-girl-alchemist', leaderId: 'magic-girl',
    name: '白衣の錬金術師（仮）', provisional: true, unlockPending: true,
    unlockedByDefault: false,
    unlockText: '入手方法は未決定（後日決定）',
    lockedReason: '入手方法が未決定のため現在は入手できません',
    assetId: 'char.magic-girl-alchemist', expressions: ['normal'] },
  { outfitId: 'magic-girl-green-dress', leaderId: 'magic-girl',
    name: '翠のドレス（仮）', provisional: true, unlockPending: true,
    unlockedByDefault: false,
    unlockText: '入手方法は未決定（後日決定）',
    lockedReason: '入手方法が未決定のため現在は入手できません',
    assetId: 'char.magic-girl-green-dress', expressions: ['normal'] },
  { outfitId: 'magic-girl-witch', leaderId: 'magic-girl',
    name: '紫の魔女衣装（仮）', provisional: true, unlockPending: true,
    unlockedByDefault: false,
    unlockText: '入手方法は未決定（後日決定）',
    lockedReason: '入手方法が未決定のため現在は入手できません',
    assetId: 'char.magic-girl-witch', expressions: ['normal'] },
  { outfitId: 'magic-girl-beret', leaderId: 'magic-girl',
    name: 'ベレー帽の私服（仮）', provisional: true, unlockPending: true,
    unlockedByDefault: false,
    unlockText: '入手方法は未決定（後日決定）',
    lockedReason: '入手方法が未決定のため現在は入手できません',
    assetId: 'char.magic-girl-beret', expressions: ['normal'] },
  { outfitId: 'magic-girl-white-gold', leaderId: 'magic-girl',
    name: '白金の衣装（仮）', provisional: true, unlockPending: true,
    unlockedByDefault: false,
    unlockText: '入手方法は未決定（後日決定）',
    lockedReason: '入手方法が未決定のため現在は入手できません',
    assetId: 'char.magic-girl-white-gold', expressions: ['normal'] },
  { outfitId: 'magic-girl-swimsuit', leaderId: 'magic-girl',
    name: '水着（仮）', provisional: true, unlockPending: true,
    unlockedByDefault: false,
    unlockText: '入手方法は未決定（後日決定）',
    lockedReason: '入手方法が未決定のため現在は入手できません',
    assetId: 'char.magic-girl-swimsuit', expressions: ['normal'] },
  { outfitId: 'magic-girl-bunny-tailcoat', leaderId: 'magic-girl',
    name: 'バニー帽子の燕尾服（仮）', provisional: true, unlockPending: true,
    unlockedByDefault: false,
    unlockText: '入手方法は未決定（後日決定）',
    lockedReason: '入手方法が未決定のため現在は入手できません',
    assetId: 'char.magic-girl-bunny-tailcoat', expressions: ['normal'] },
  { outfitId: 'roselia-default', leaderId: 'roselia', name: '通常衣装（昼）',
    unlockedByDefault: true, provisional: true,
    unlockText: '月影の国Normal初回クリアでリーダー解放',
    assetId: 'char.roselia-day', nightAssetId: 'char.roselia-night',
    expressions: ['normal'] },
  { outfitId: 'magic-girl-apron', leaderId: 'magic-girl',
    name: '料理エプロン（仮）', provisional: true, unlockPending: true,
    unlockedByDefault: false,
    unlockText: '入手方法は未決定（後日決定）',
    lockedReason: '入手方法が未決定のため現在は入手できません',
    assetId: 'char.magic-girl-apron', expressions: ['normal'] },
];
export const outfitDef = (outfitId) =>
  OUTFITS.find(o => o.outfitId === outfitId) || null;
