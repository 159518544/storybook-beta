// Phase 05.3 デッキ編成: シナジータグ・テーマのデータ定義。
// タグはカードマスター（CARD_TAGS / effects / keywords / condition / target）
// から導出する。UI・自動構築AIにカード個別の判定を直書きしないための正本。
// matcher は「いずれかに一致」で判定する宣言的記述:
//   raceTags: CARD_TAGS の種族タグ / keywords / effects: effect名 /
//   triggers: trigger名 / targets: target名 /
//   conditions: condition文字列の部分一致 / tokenIds: effect.tokenId /
//   effectTags: effect.tag（例: 人形破壊時ドローの tag:'doll'） /
//   kinds: unit|spell /
//   cardProps: カード定義直下の真値プロパティ（例: chantTurns=詠唱スペル） /
//   effectMin: effect直下の数値プロパティが下限以上
//     （例: { chainThreshold: 1 } = 魔力連鎖で効果が変わる。
//      chainThreshold:0 の無条件効果は連鎖参照に含めない）
import { CARD_MAP } from './cards.js';

export const SYNERGY_TAGS = [
  { id: 'doll', label: '人形',
    match: { raceTags: ['doll'], effectTags: ['doll'],
      tokenIds: ['toy_t01', 'toy_t03', 'toy_t04'] },
    maker: { effects: ['summonToken', 'generateCard', 'grantLeaderAura', 'summonByDestroyed'],
      tokenIds: ['toy_t01', 'toy_t03', 'toy_t04'] },
    user: { effects: ['fuseDolls', 'transform'], effectTags: ['doll'] } },
  { id: 'summon', label: '召喚',
    match: { effects: ['summonToken', 'generateCard', 'grantLeaderAura', 'generateRandom',
      'summonByDestroyed', 'fillBoardWithTokens', 'summonCopy'] },
    maker: { effects: ['summonToken', 'generateCard', 'grantLeaderAura', 'generateRandom',
      'summonByDestroyed', 'fillBoardWithTokens', 'summonCopy'] },
    user: { conditions: ['summonsThisTurn', 'allyCount'] } },
  { id: 'destroy', label: '破壊',
    match: { effects: ['destroyUnit', 'destroyBoth', 'destroyAllyAndDraw', 'destroyBothAndDraw',
        'buffByDestroyed', 'summonByDestroyed', 'destroyedTierAwaken', 'tieredEnemyBlast',
        'destroyAllUnits', 'damageDrawIfDestroyed', 'modifyStats', 'swapBoards',
        'consumeMagicSequentialDamage'],
      triggers: ['onDeath', 'onAllyDeath'],
      conditions: ['destroyedCount'] },
    maker: { effects: ['destroyUnit', 'destroyBoth', 'destroyAllyAndDraw', 'destroyBothAndDraw',
        'consumeMagicSequentialDamage'],
      triggers: ['onDeath'] },
    user: { effects: ['buffByDestroyed', 'summonByDestroyed', 'destroyedTierAwaken',
        'tieredEnemyBlast', 'fillBoardWithTokens'],
      triggers: ['onAllyDeath'], conditions: ['destroyedCount'] } },
  { id: 'transform', label: '変身',
    match: { effects: ['transform'] },
    maker: { effects: ['transform'] },
    user: { raceTags: ['doll'] } },
  { id: 'fusion', label: '合成',
    match: { effects: ['fuseDolls'] },
    maker: { effects: ['summonToken', 'generateCard', 'grantLeaderAura'],
      tokenIds: ['toy_t01'] },
    user: { effects: ['fuseDolls'] } },
  { id: 'graveyard', label: '墓地',
    match: { effects: ['resurrect', 'returnGraveyardToDeck',
        'returnGraveyardToHand'],
      targets: ['graveyardCard', 'graveyardUnit'] },
    maker: { effects: ['destroyAllyAndDraw', 'destroyBoth', 'destroyBothAndDraw'],
      triggers: ['onDeath'] },
    user: { effects: ['resurrect', 'returnGraveyardToDeck',
      'returnGraveyardToHand'] } },
  { id: 'resurrect', label: '再召喚',
    match: { effects: ['resurrect'] },
    maker: { triggers: ['onDeath'],
      effects: ['destroyAllyAndDraw', 'destroyBoth'] },
    user: { effects: ['resurrect'] } },
  { id: 'draw', label: 'ドロー',
    match: { effects: ['draw', 'destroyAllyAndDraw', 'destroyBothAndDraw',
      'drawThenBottom', 'drawUpTo', 'damageDrawIfDestroyed', 'grantLeaderAura'] },
    maker: { effects: ['draw', 'destroyAllyAndDraw', 'destroyBothAndDraw',
      'drawThenBottom', 'drawUpTo', 'damageDrawIfDestroyed', 'grantLeaderAura'] },
    user: { conditions: ['handCount'] } },
  { id: 'heal', label: '回復',
    match: { effects: ['healLeader', 'healUnit', 'healOtherAllies'] },
    maker: { effects: ['healLeader', 'healUnit', 'healOtherAllies'] },
    user: {} },
  { id: 'guard', label: '防壁',
    match: { keywords: ['guard'] },
    maker: { keywords: ['guard'] },
    user: {} },
  { id: 'rush', label: '疾走',
    match: { keywords: ['rush'], effects: ['spendMagicBuffSelfRush'] },
    maker: { keywords: ['rush'], effects: ['spendMagicBuffSelfRush'] },
    user: {} },
  { id: 'buff', label: '強化',
    match: { effects: ['buff', 'buffAtk', 'buffSelf', 'buffAllies',
      'buffByDestroyed', 'modifyStats', 'consumeMagicBuffSelfHp',
      'spendMagicBuffSelfRush'] },
    maker: { effects: ['buff', 'buffAtk', 'buffAllies', 'modifyStats'] },
    user: { effects: ['buffSelf', 'buffByDestroyed',
        'consumeMagicBuffSelfHp', 'spendMagicBuffSelfRush'],
      triggers: ['onSpellPlay', 'onAllyDeath'] } },
  // Phase 33: 詠唱スペル本体（chantTurns / onChant）と、詠唱への
  // 干渉・参照効果（短縮・全体短縮・延長・解除・即時発動・
  // 発動時誘発・詠唱中有無の条件）をまとめて「詠唱」タグとする。
  { id: 'chant', label: '詠唱',
    match: { cardProps: ['chantTurns', 'chantRepeat', 'chantChainDiscount'],
      triggers: ['onChant'],
      targets: ['allyChant', 'enemyChant'],
      effects: ['reduceChant', 'reduceAllChants', 'delayChantDraw',
        'cancelEnemyChant', 'triggerAllChants', 'chantResolveDrawBuff'],
      conditions: ['chantingActive'] },
    maker: { cardProps: ['chantTurns'], triggers: ['onChant'] },
    user: { targets: ['allyChant', 'enemyChant'],
      effects: ['reduceChant', 'reduceAllChants', 'delayChantDraw',
        'cancelEnemyChant', 'triggerAllChants', 'chantResolveDrawBuff'],
      conditions: ['chantingActive'] } },
  // Phase 33: 魔力連鎖を参照・消費・増加させるカードを「魔力連鎖」
  // タグとする（連鎖条件・連鎖閾値で効果変化・連鎖消費・連鎖追加・
  // 連鎖による詠唱短縮）。魔力そのものの蓄積・消費は含めない。
  { id: 'chain', label: '魔力連鎖',
    match: { cardProps: ['chantChainDiscount'],
      effects: ['consumeChainDamage', 'extraChainFirst', 'chainBlast',
        'drawChain'],
      conditions: ['chain>='],
      effectMin: { chainThreshold: 1 } },
    maker: { effects: ['extraChainFirst'] },
    user: { cardProps: ['chantChainDiscount'],
      effects: ['consumeChainDamage', 'chainBlast', 'drawChain'],
      conditions: ['chain>='],
      effectMin: { chainThreshold: 1 } } },
  // Phase 48 月影の国タグ
  { id: 'day-night', label: '昼夜',
    match: { cardProps: ['dualForm', 'playablePhase'],
      effects: ['setDayNight', 'toggleDayNight', 'chooseDayNight',
        'stopNaturalDayNight', 'healLeaderByPhase', 'damageAllEnemyByPhase',
        'nightTurnBlast', 'moonGuardianSummon'],
      triggers: ['onDayNightChange'], conditions: ['day', 'night'] },
    maker: { effects: ['setDayNight', 'toggleDayNight', 'chooseDayNight'] },
    user: { cardProps: ['dualForm', 'playablePhase'],
      triggers: ['onDayNightChange'], conditions: ['day', 'night'] } },
  { id: 'self-harm', label: '自傷',
    match: { effects: ['damageSelfLeader', 'selfHarmAndDraw'],
      triggers: ['onSelfHarm'], cardProps: ['selfHarmAtkBonus'] },
    maker: { effects: ['damageSelfLeader', 'selfHarmAndDraw'] },
    user: { triggers: ['onSelfHarm'], cardProps: ['selfHarmAtkBonus'] } },
  { id: 'lifesteal', label: '吸血',
    match: { keywords: ['lifesteal'], effects: ['buffAndKeyword'] },
    maker: { effects: ['buffAndKeyword'] },
    user: { keywords: ['lifesteal'] } },
  { id: 'blood-crystal', label: '血晶',
    match: { effects: ['gainBloodCrystalOrHeal', 'bloodCrystalBlast'] },
    maker: { effects: ['gainBloodCrystalOrHeal'] },
    user: { effects: ['bloodCrystalBlast'] } },
];
export const SYNERGY_TAG_MAP = Object.fromEntries(
  SYNERGY_TAGS.map(t => [t.id, t]));
export const SYNERGY_TAG_LABELS = Object.fromEntries(
  SYNERGY_TAGS.map(t => [t.id, t.label]));

function matchDef(def, matcher) {
  if (!matcher || !Object.keys(matcher).length) return false;
  const effects = def.effects || [];
  if (matcher.kinds?.includes(def.kind)) return true;
  if (matcher.raceTags?.some(t => (def.tags || []).includes(t))) return true;
  if (matcher.keywords?.some(k => (def.keywords || []).includes(k) ||
      (def.conditionalKeywords || []).some(c => c.keyword === k) ||
      Object.values(def.dualForm || {}).some(f => (f.keywords || []).includes(k))))
    return true;
  if (matcher.effects?.some(e => effects.some(fx => fx.effect === e))) return true;
  if (matcher.triggers?.some(t => effects.some(fx => fx.trigger === t))) return true;
  if (matcher.targets?.some(t => effects.some(fx => fx.target === t))) return true;
  if (matcher.tokenIds?.some(t => effects.some(fx => fx.tokenId === t))) return true;
  if (matcher.effectTags?.some(t => effects.some(fx => fx.tag === t))) return true;
  if (matcher.conditions?.some(c =>
    effects.some(fx => String(fx.condition || fx.auraCondition || '').includes(c)))) return true;
  if (matcher.cardProps?.some(p => !!def[p])) return true;
  if (matcher.effectMin && Object.entries(matcher.effectMin).some(
    ([prop, min]) => effects.some(fx =>
      typeof fx[prop] === 'number' && fx[prop] >= min))) return true;
  return false;
}

// 解決済み定義（Lv反映後）またはマスター定義からシナジータグID一覧を導出する
export function synergyTagsOf(def) {
  if (!def) return [];
  return SYNERGY_TAGS.filter(t => matchDef(def, t.match)).map(t => t.id);
}
export function synergyTagsOfCard(cardId) {
  return synergyTagsOf(CARD_MAP[cardId]);
}
// 条件を作る側（maker）／利用する側（user）の判定。両方に該当し得る。
export function synergyRolesOf(def, tagId) {
  const tag = SYNERGY_TAG_MAP[tagId];
  if (!tag || !def) return { maker: false, user: false };
  return { maker: matchDef(def, tag.maker), user: matchDef(def, tag.user) };
}

// テーマ別自動構築の定義。weights はタグ関連度の重み、core は中核判定
// （coreTags のいずれかを持つカードの採用枚数が minCoreCopies 未満で警告）。
// kindBias / costBias はテーマ固有の寄せ（スペル連携・速攻）で、
// マナカーブ目標そのものは deck-builder の設定が正。
export const DECK_THEMES = [
  { id: 'doll-expand', label: '人形展開',
    description: '小型人形を増やし、全体強化・合成で押し切る',
    tagWeights: { doll: 3, summon: 2, fusion: 1.5, buff: 1, destroy: 0.5 },
    coreTags: ['doll', 'summon'], minCoreCopies: 8 },
  { id: 'destroy-sacrifice', label: '破壊・犠牲',
    description: '味方の破壊を資源に変え、累計破壊で伸びるカードを活かす',
    tagWeights: { destroy: 3, graveyard: 1, resurrect: 1, doll: 1, draw: 0.5 },
    coreTags: ['destroy'], minCoreCopies: 8 },
  { id: 'transform', label: '変身',
    description: '変身で盤面を書き換え、防壁人形で受け止める',
    tagWeights: { transform: 4, doll: 1, guard: 1, destroy: 1 },
    coreTags: ['transform'], minCoreCopies: 2 },
  { id: 'graveyard-reuse', label: '墓地再利用',
    description: '墓地回収・再召喚で資源を循環させる',
    tagWeights: { graveyard: 3, resurrect: 2, destroy: 1, draw: 1 },
    coreTags: ['graveyard', 'resurrect'], minCoreCopies: 6 },
  { id: 'spell-synergy', label: 'スペル連携',
    description: 'スペル使用で伸びるユニットと低コストスペルを組み合わせる',
    tagWeights: { draw: 1.5, buff: 1, destroy: 1 },
    spellTriggerWeight: 5, coreSpellTrigger: true, kindBias: { spell: 2.3, unit: 0.68 },
    coreTags: [], minCoreCopies: 5, coreKind: 'spell' },
  { id: 'long-cycle', label: '長期循環',
    description: 'ドロー・回復・墓地回収で枯渇せず戦い続ける',
    tagWeights: { draw: 3, graveyard: 2, heal: 2, resurrect: 1, guard: 1 },
    coreTags: ['draw', 'graveyard', 'heal'], minCoreCopies: 8 },
  { id: 'rush', label: '速攻',
    description: '低コストと疾走で早期にリーダーHPを削る',
    tagWeights: { rush: 3, summon: 1, buff: 1, destroy: 0.5 },
    costBias: { maxPreferredCost: 3, bonus: 1.6 },
    coreTags: ['rush'], minCoreCopies: 3,
    curve: { 1: 6, 2: 8, 3: 6, 4: 3, 5: 1, 6: 1, 7: 0 } },
];
export const DECK_THEME_MAP = Object.fromEntries(
  DECK_THEMES.map(t => [t.id, t]));
