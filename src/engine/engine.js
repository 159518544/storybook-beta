// 『境界列車と幻想の絵本』Phase 02 戦闘エンジン。
// Phase 01.1の基本戦闘（マリガン合法手・対象側指定・状態検証）を維持し、
// おもちゃの国カード／トークン／再召喚／リーダー・法則／ボス／ラン効果を追加した独立実装。
//
// 効果解決順序（指示書5.2）:
//   1. 発端行動を原子的に解決 → 2. HP0以下を同時判定し破壊・墓地移動／トークン消滅
//   3. 破壊されたユニット自身の効果 → 4. 生存ユニットの反応 → 5. リーダー反応（修理ゲージ）
//   6. 世界法則・祝福・呪いの反応。同優先度はターン陣営→非ターン陣営、盤面順。
// 勝敗判定は解決単位の後に行う。効果連鎖が上限（config.effectChainLimit、既定200）を
// 超えたら黙殺せず例外を投げる。
//
// 戦闘開始時（マリガン後）の順序:
//   リーダーパッシブ（回復／小型人形）→ 祝福・呪いの開始トークン → ボス開始トークン
//   → 呪い「終わらない片付け」-2HP → ボス50%予約判定 → 勝敗判定 → 先攻ターン開始。
import { PythonRandom } from './rng.js';
import { resolveCard, CARD_MAX_LEVEL } from '../data/growth.js';
import { CARDS, CARD_MAP, PLAYER_DECK, ENEMY_DECK, LEADERS, LIMITS,
         BLESSINGS, CURSES,
         GAME_ID, GAME_VERSION, RULES_VERSION, STATE_SCHEMA, OBS_SCHEMA, ACTION_SCHEMA,
         SUPPORTED_GAME_VERSIONS, SUPPORTED_RULES_VERSIONS,
         MAGIC_SYSTEM, MAGIC_CIRCLES, MOONSHADOW_SYSTEM,
         ROSELIA_ACTIVES, ROSELIA_PASSIVE } from '../data/cards.js';

export { GAME_ID, GAME_VERSION, RULES_VERSION, STATE_SCHEMA, OBS_SCHEMA, ACTION_SCHEMA,
         SUPPORTED_GAME_VERSIONS, SUPPORTED_RULES_VERSIONS };

const BLESSING_IDS = new Map(BLESSINGS.flatMap(b => [[b.id, b.id], [b.name, b.id]]));
BLESSING_IDS.set('golden-spring', 'golden-windup');
const CURSE_IDS = new Map(CURSES.flatMap(c => [[c.id, c.id], [c.name, c.id]]));
CURSE_IDS.set('broken-spring', 'broken-windup');
// ラン層の一時強化形式 {buffId: cardId} を正規形 {cardId:{atk,hp,cost,deathSummon}} へ変換する
const TEMP_BUFF_BY_ID = {
  'toy-repair': { hp: 1 }, 'wooden-sword-polish': { atk: 1 },
  'lightening': { cost: -1 }, 'repair-gift': { deathSummon: true },
};
export const DEFAULT_EFFECT_CHAIN_LIMIT = 200;

function validateDeck(deck, label, { deckSize = LIMITS.deckSize, maxCopies = LIMITS.maxCopies } = {}) {
  if (!Array.isArray(deck)) throw new Error(`${label}: deck must be an array`);
  if (deckSize != null && deck.length !== deckSize)
    throw new Error(`${label}: deck must have ${deckSize} cards (got ${deck.length})`);
  const counts = {};
  for (const id of deck) {
    if (!CARD_MAP[id]) throw new Error(`${label}: unknown cardId ${id}`);
    if (CARD_MAP[id].token) throw new Error(`${label}: token card ${id} cannot be in a deck`);
    counts[id] = (counts[id] || 0) + 1;
    if (maxCopies != null && counts[id] > maxCopies)
      throw new Error(`${label}: more than ${maxCopies} copies of ${id}`);
  }
  return [...deck];
}

function normalizeBoss(boss) {
  if (boss == null) return null;
  if (typeof boss === 'string') boss = { kind: boss }; // ラン層の 'mid'|'final' 形式も受理
  if (typeof boss !== 'object' || Array.isArray(boss)) throw new Error('config.boss must be an object or null');
  if (!['mid', 'final'].includes(boss.kind)) throw new Error(`config.boss.kind must be 'mid' or 'final' (got ${boss.kind})`);
  const side = boss.side === undefined ? 1 : boss.side;
  if (![0, 1].includes(side)) throw new Error('config.boss.side must be 0 or 1');
  // Phase 40: 最終ボスの覚醒・墓地再召喚パラメータを設定可能にする。
  // 未指定時は従来Normal最終ボス仕様（4・8・12ターン／コスト3以下／
  // 最大3回／HP50%以下／最大3体召喚／全体+1/+2）を維持する。
  const intIn = (value, fallback, min, max, label) => {
    const v = value === undefined ? fallback : value;
    if (v !== null && (!Number.isInteger(v) || v < min || v > max))
      throw new Error(`config.boss.${label} must be an integer in [${min},${max}] or null`);
    return v;
  };
  const reviveTurns = boss.reviveTurns === undefined ? [4, 8, 12] : boss.reviveTurns;
  if (!Array.isArray(reviveTurns) || reviveTurns.length > 12 ||
      reviveTurns.some((v, i) => !Number.isInteger(v) || v < 1 || v > 99 ||
        (i > 0 && v <= reviveTurns[i - 1])))
    throw new Error('config.boss.reviveTurns must be strictly increasing positive integers');
  const name = boss.awakeningName === undefined
    ? '忘れられたお友達（仮）' : boss.awakeningName;
  if (typeof name !== 'string' || !name || name.length > 80)
    throw new Error('config.boss.awakeningName must be a non-empty string');
  return { kind: boss.kind, side,
    reviveTurns: [...reviveTurns],
    reviveMaxCost: intIn(boss.reviveMaxCost, 3, 0, 99, 'reviveMaxCost'),
    reviveMaxCount: intIn(boss.reviveMaxCount, 3, 0, 12, 'reviveMaxCount'),
    awakeningThresholdHp: intIn(boss.awakeningThresholdHp, null, 1, 999,
      'awakeningThresholdHp'),
    awakenedMaxHp: intIn(boss.awakenedMaxHp, null, 1, 999, 'awakenedMaxHp'),
    awakeningName: name,
    awakeningSummonCount: intIn(boss.awakeningSummonCount, 3, 0, 5,
      'awakeningSummonCount'),
    awakeningBuffAtk: intIn(boss.awakeningBuffAtk, 1, -99, 99,
      'awakeningBuffAtk'),
    awakeningBuffHp: intIn(boss.awakeningBuffHp, 2, -99, 99,
      'awakeningBuffHp') };
}
// Phase 40: 敵リーダーの通常／覚醒後見た目（素材ID）。表示専用で
// 戦闘ロジック・乱数には影響しない。旧セーブは null 補完。
function normalizeEnemyAppearance(input) {
  if (input == null) return null;
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('config.enemyAppearance must be an object or null');
  const assetId = (value, label) => {
    if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9._-]*$/i.test(value))
      throw new Error(`config.enemyAppearance.${label} must be an asset id`);
    return value;
  };
  return {
    normalAssetId: assetId(input.normalAssetId, 'normalAssetId'),
    awakenedAssetId: assetId(input.awakenedAssetId, 'awakenedAssetId'),
  };
}
// Phase 21 敵固有能力（汎用）。現行は中ボス「禁書解放」のみ:
// 戦闘開始時に生成詠唱カードを設置し、通常の詠唱妨害・勝敗判定順序に従う。
export const ENEMY_ABILITIES = {
  'forbidden-release': { abilityId: 'forbidden-release', name: '禁書解放',
    chantCardId: 'mgc_t05', chantTurns: 3 },
};
function normalizeEnemyAbility(input) {
  if (input == null) return null;
  if (typeof input === 'string') input = { abilityId: input };
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('config.enemyAbility must be an object or null');
  const def = ENEMY_ABILITIES[input.abilityId];
  if (!def) throw new Error(`unknown enemyAbility: ${input.abilityId}`);
  const side = input.side === undefined ? 1 : input.side;
  if (![0, 1].includes(side)) throw new Error('config.enemyAbility.side must be 0 or 1');
  return { abilityId: def.abilityId, side,
    chantCardId: def.chantCardId, chantTurns: def.chantTurns };
}
// Phase 25 敵初期魔法陣（戦闘開始時に自動設置・魔力消費なし・変更なし。
// カードによる強化は可能。Phase 32: 破壊されたらその戦闘では再設置しない）
function normalizeEnemyCircle(input) {
  if (input == null) return null;
  if (typeof input === 'string') input = { circleId: input };
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('config.enemyCircle must be an object or null');
  if (!MAGIC_CIRCLES.some(c => c.circleId === input.circleId))
    throw new Error(`unknown enemyCircle: ${input.circleId}`);
  const side = input.side === undefined ? 1 : input.side;
  if (![0, 1].includes(side)) throw new Error('config.enemyCircle.side must be 0 or 1');
  const level = input.level === undefined ? 1 : input.level;
  if (![1, 2, 3].includes(level)) throw new Error('config.enemyCircle.level must be 1, 2 or 3');
  return { circleId: input.circleId, side, level };
}
function normalizeLaw(law) {
  if (law == null) return null;
  if (law === '終わらない遊び') return 'endless-play';
  if (law === '尽きない探求') return 'endless-quest';
  if (!['endless-play', 'endless-quest'].includes(law))
    throw new Error(`unknown law: ${law}`);
  return law;
}
// Phase 22/23 敵覚醒（汎用・立ち絵切替構造）。Phase 24で最終ボス
// 「天才魔法少女」の覚醒として、HP50%以下で「世界改変の詠唱」を設置する。
// 覚醒詠唱は所有者自身の短縮・即時発動対象外（対処時間を確保）。
export const ENEMY_AWAKENINGS = {
  'magic-final-boss-awakening': {
    awakeningId: 'magic-final-boss-awakening', name: '世界改変の詠唱',
    thresholdRatio: 0.5,
    chantCardId: 'mgc_t06', chantTurns: 3,
    // Phase 24: 覚醒詠唱はボス自身の短縮・即時発動対象外（汎用フラグ）
    protectedFromOwnerShorten: true, protectedFromOwnerInstant: true,
    // Phase 43: 覚醒時に魔法陣をLv+1（旧「Lv2へ」の読み替え。Lv2ならLv3）
    circleLevelOnAwakening: 1,
  },
  // Phase 54 最終ボス「ロゼリア・ヴァルクレア」確定仕様:
  // 通常形態HP32、HP16以下で覚醒形態HP18へ移行する。覚醒条件を
  // 超えたダメージは覚醒後HPへ引き継ぐ（追加暫定仕様。例: HP20に
  // 8ダメージ→覚醒後HP14）。強制夜化・血晶5・専用能力へ切替。
  'roselia-awakening': {
    awakeningId: 'roselia-awakening', name: '紅月の覚醒',
    thresholdHp: 16, awakenedMaxHp: 18,
    normalName: '白薔薇の令嬢', awakenedName: '紅月の吸血姫',
    forceDayNight: 'night', bloodCrystalOnAwakening: 5,
    overflowDamageCarry: true,
  },
};
function normalizeEnemyAwakening(input) {
  if (input == null) return null;
  if (typeof input === 'string') input = { awakeningId: input };
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('config.enemyAwakening must be an object or null');
  const def = ENEMY_AWAKENINGS[input.awakeningId];
  if (!def) throw new Error(`unknown enemyAwakening: ${input.awakeningId}`);
  const side = input.side === undefined ? 1 : input.side;
  if (![0, 1].includes(side))
    throw new Error('config.enemyAwakening.side must be 0 or 1');
  return { awakeningId: def.awakeningId, side,
    thresholdRatio: def.thresholdRatio ?? null,
    thresholdHp: def.thresholdHp ?? null,
    awakenedMaxHp: def.awakenedMaxHp ?? null,
    normalName: def.normalName ?? null,
    awakenedName: def.awakenedName ?? null,
    bloodCrystalOnAwakening: def.bloodCrystalOnAwakening ?? null,
    overflowDamageCarry: !!def.overflowDamageCarry,
    chantCardId: def.chantCardId ?? null, chantTurns: def.chantTurns ?? null,
    protectedFromOwnerShorten: !!def.protectedFromOwnerShorten,
    protectedFromOwnerInstant: !!def.protectedFromOwnerInstant,
    circleLevelOnAwakening: def.circleLevelOnAwakening ?? null,
    forceDayNight: def.forceDayNight ?? null };
}
// カードLvスナップショット [side0の{cardId:lv}, side1の{cardId:lv}]。
// 敵側は通常Lv1（空）。グローバルカードマップは書き換えず解決済み定義を使う。
function normalizeCardLevels(input) {
  if (input == null) return [{}, {}];
  const sides = Array.isArray(input) ? input : [input[0] ?? input.player ?? {}, input[1] ?? input.enemy ?? {}];
  if (!Array.isArray(sides) || sides.length !== 2)
    throw new Error('config.cardLevels must be [side0Map, side1Map]');
  return sides.map((map, side) => {
    if (!map || typeof map !== 'object' || Array.isArray(map))
      throw new Error(`config.cardLevels[${side}] must be an object`);
    const out = {};
    for (const [cardId, lv] of Object.entries(map)) {
      const card = CARD_MAP[cardId];
      if (!card || !card.collectible)
        throw new Error(`config.cardLevels[${side}]: not a collectible card: ${cardId}`);
      if (!Number.isInteger(lv) || lv < 1 || lv > CARD_MAX_LEVEL)
        throw new Error(`config.cardLevels[${side}].${cardId} must be an integer in [1,${CARD_MAX_LEVEL}]`);
      if (lv > 1) out[cardId] = lv;
    }
    return out;
  });
}
// デッキ個体ごとのカードLv [side0のLv配列, side1のLv配列]（デッキと平行）。
// 同一IDでも異なるLvを保持できる。省略時は cardLevels マップから展開する。
function normalizeDeckLevels(input, decks, cardLevels) {
  if (input == null)
    return decks.map((deck, side) => deck.map(id => cardLevels[side][id] ?? 1));
  if (!Array.isArray(input) || input.length !== 2)
    throw new Error('config.deckLevels must be [side0Levels, side1Levels]');
  return input.map((levels, side) => {
    if (!Array.isArray(levels) || levels.length !== decks[side].length)
      throw new Error(`config.deckLevels[${side}] must parallel decks[${side}]`);
    return levels.map((lv, i) => {
      const card = CARD_MAP[decks[side][i]];
      if (!card?.collectible)
        throw new Error(`config.deckLevels[${side}][${i}]: not a collectible card`);
      if (!Number.isInteger(lv) || lv < 1 || lv > CARD_MAX_LEVEL)
        throw new Error(`config.deckLevels[${side}][${i}] must be an integer in [1,${CARD_MAX_LEVEL}]`);
      return lv;
    });
  });
}
function normalizeRunEffects(runEffects) {
  const re = runEffects ?? {};
  if (typeof re !== 'object' || Array.isArray(re)) throw new Error('config.runEffects must be an object');
  const normIds = (list, map, label) => {
    const arr = list ?? [];
    if (!Array.isArray(arr)) throw new Error(`config.runEffects.${label} must be an array`);
    const out = [];
    for (const id of arr) {
      const canon = map.get(id);
      if (!canon) throw new Error(`unknown ${label} id: ${id}`);
      if (!out.includes(canon)) out.push(canon); // 同名重複は1つに正規化
    }
    return out;
  };
  const tempBuffs = {};
  const tb = re.tempBuffs ?? {};
  if (typeof tb !== 'object' || Array.isArray(tb)) throw new Error('config.runEffects.tempBuffs must be an object');
  for (const [key, v] of Object.entries(tb)) {
    if (typeof v === 'string') { // {buffId: cardId} 形式
      const delta = TEMP_BUFF_BY_ID[key];
      if (!delta) throw new Error(`tempBuffs: unknown buff id ${key}`);
      const target = CARD_MAP[v];
      if (!target) throw new Error(`tempBuffs: unknown cardId ${v}`);
      if (target.token) throw new Error(`tempBuffs: token ${v} cannot be buffed`);
      const cur = tempBuffs[v] ?? { atk: 0, hp: 0, cost: 0, deathSummon: false };
      if (delta.atk) cur.atk += delta.atk;
      if (delta.hp) cur.hp += delta.hp;
      if (delta.cost) cur.cost += delta.cost;
      if (delta.deathSummon) cur.deathSummon = true;
      tempBuffs[v] = cur;
      continue;
    }
    const cardId = key;
    const card = CARD_MAP[cardId];
    if (!card) throw new Error(`tempBuffs: unknown cardId ${cardId}`);
    if (card.token) throw new Error(`tempBuffs: token ${cardId} cannot be buffed`);
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`tempBuffs.${cardId} must be an object`);
    const entry = { atk: v.atk ?? 0, hp: v.hp ?? 0, cost: v.cost ?? 0, deathSummon: v.deathSummon ?? false };
    for (const k of ['atk', 'hp', 'cost'])
      if (!Number.isInteger(entry[k]) || entry[k] < -5 || entry[k] > 10)
        throw new Error(`tempBuffs.${cardId}.${k} must be an integer in [-5,10]`);
    if (typeof entry.deathSummon !== 'boolean') throw new Error(`tempBuffs.${cardId}.deathSummon must be boolean`);
    if (tempBuffs[cardId]) {
      const cur = tempBuffs[cardId];
      cur.atk += entry.atk; cur.hp += entry.hp; cur.cost += entry.cost;
      cur.deathSummon = cur.deathSummon || entry.deathSummon;
    } else tempBuffs[cardId] = entry;
  }
  return { blessings: normIds(re.blessings, BLESSING_IDS, 'blessings'),
           curses: normIds(re.curses, CURSE_IDS, 'curses'), tempBuffs };
}
function freshBossState(boss) {
  if (!boss) return null;
  // Phase 03.3H: 最終ボス覚醒「忘れられたお友達（仮）」の予約／使用状態。
  // 旧フィールド buffReserved/buffUsed は復元時にここへ移行する。
  return { kind: boss.kind, side: boss.side, startSummonDone: false,
           reviveAttempts: 0, awakeningReserved: false, awakeningUsed: false };
}
// 旧セーブの buffReserved/buffUsed を覚醒フィールドへ移行する（冪等）。
// 両形式が食い違う場合は改変として例外にする。
function migrateBossState(bs) {
  if (!bs || typeof bs !== 'object') return bs;
  for (const [oldKey, newKey] of [['buffReserved', 'awakeningReserved'],
                                  ['buffUsed', 'awakeningUsed']]) {
    if (bs[oldKey] !== undefined) {
      if (bs[newKey] !== undefined && bs[newKey] !== bs[oldKey])
        throw new Error(`bossState ${oldKey}/${newKey} inconsistent`);
      bs[newKey] = bs[oldKey];
      delete bs[oldKey];
    }
    if (bs[newKey] === undefined) bs[newKey] = false;
  }
  return bs;
}

// 分析用の一時メタデータ。ゲーム状態・公開イベント・serialize・乱数には含めない。
const telemetryDetails = new WeakMap();
export function battleTelemetryDetails(battle, seq) {
  const details = telemetryDetails.get(battle)?.get(seq);
  return details ? { ...details } : {};
}

export class Battle {
  constructor(config = {}) {
    const {
      seed = 1, firstPlayer = 0, shuffle = true, mulliganShuffle = true,
      decks = [PLAYER_DECK, ENEMY_DECK],
      leaders = LEADERS,
      maxHp = null, startHp = null,
      deckSize = LIMITS.deckSize, enemyDeckSize = undefined, deckSizes = undefined,
      maxCopies = LIMITS.maxCopies,
      boss = null, law = null, runEffects = null, cardLevels = null, deckLevels = null,
      fusionSide = undefined, enemyAbility = null, enemyAwakening = null,
      enemyCircle = null, enemyAppearance = null, dayNight = undefined,
      effectChainLimit = DEFAULT_EFFECT_CHAIN_LIMIT,
    } = config;
    if (![0, 1].includes(firstPlayer)) throw new Error('firstPlayer must be 0 or 1');
    if (!Number.isInteger(effectChainLimit) || effectChainLimit < 0)
      throw new Error('effectChainLimit must be a non-negative integer');
    // Beta 0.2: プレイヤー25枚・敵20枚を独立管理（設定値。将来30枚対応）。
    // deckSize のみ指定された旧来の呼び出しは両陣営同枚数として扱う。
    const resolvedDeckSizes = deckSizes ??
      [deckSize, enemyDeckSize ?? (config.deckSize === undefined ? LIMITS.enemyDeckSize : deckSize)];
    if (!Array.isArray(resolvedDeckSizes) || resolvedDeckSizes.length !== 2)
      throw new Error('config.deckSizes must be [playerSize, enemySize]');
    // Phase 48 昼夜システムは月影カード／ロゼリア／明示指定時のみ有効化し、
    // 既存2か国の戦闘（イベント列・乱数・UI）を変えない。
    const dayNightEnabled = dayNight !== undefined ? !!dayNight
      : decks.flat().some(id => CARD_MAP[id]?.faction === 'moonshadow') ||
        leaders.some(l => l?.bloodCrystal || l?.countryId === 'moonshadow');
    this.config = { seed, firstPlayer, shuffle, mulliganShuffle, dayNight: dayNightEnabled,
      decks: decks.map((d, i) => validateDeck(d, `deck${i}`,
        { deckSize: resolvedDeckSizes[i], maxCopies })),
      leaders: structuredClone(leaders), deckSize: resolvedDeckSizes[0],
      enemyDeckSize: resolvedDeckSizes[1], deckSizes: [...resolvedDeckSizes], maxCopies,
      boss: normalizeBoss(boss), law: normalizeLaw(law),
      enemyAbility: normalizeEnemyAbility(enemyAbility),
      enemyAwakening: normalizeEnemyAwakening(enemyAwakening),
      enemyCircle: normalizeEnemyCircle(enemyCircle),
      enemyAppearance: normalizeEnemyAppearance(enemyAppearance),
      cardLevels: normalizeCardLevels(cardLevels),
      runEffects: normalizeRunEffects(runEffects), effectChainLimit };
    this.config.deckLevels = normalizeDeckLevels(deckLevels, this.config.decks, this.config.cardLevels);
    // Phase 04.2 人形合成（おもちゃの国の敵専用能力）。既定では敵リーダー
    // （enemyKind を持つリーダー）がいる側に付与する。fusionSide: null で無効化、
    // 0|1 で明示指定できる。プレイヤー側（人形の少女含む）では発動しない。
    if (fusionSide === undefined) {
      const enemySide = [0, 1].find(s => this.config.leaders[s]?.enemyKind);
      this.config.fusionSide = enemySide === undefined ? null : enemySide;
    } else if (fusionSide === null || [0, 1].includes(fusionSide)) {
      this.config.fusionSide = fusionSide;
    } else throw new Error('config.fusionSide must be 0, 1 or null');
    this.fusionSide = this.config.fusionSide;
    this.boss = this.config.boss;
    this.enemyAbility = this.config.enemyAbility;
    this.enemyAbilityState = this.enemyAbility ? { installed: false } : null;
    this.enemyAwakening = this.config.enemyAwakening;
    this.enemyAwakeningState = this.enemyAwakening
      ? { awakened: false } : null;
    this.enemyCircle = this.config.enemyCircle;
    this.enemyAppearance = this.config.enemyAppearance;
    this.cardLevels = structuredClone(this.config.cardLevels);
    this.law = this.config.law;
    this.runEffects = structuredClone(this.config.runEffects);
    this.rng = new PythonRandom(seed);
    this.seed = seed;
    this.firstPlayer = firstPlayer;
    this.leaders = structuredClone(leaders);
    this.maxHp = [0, 1].map(i => (maxHp?.[i] ?? this.leaders[i].maxHp));
    this.hp = [0, 1].map(i => (startHp?.[i] ?? this.maxHp[i]));
    for (let i = 0; i < 2; i++) {
      if (!(this.maxHp[i] > 0)) throw new Error(`maxHp[${i}] must be positive`);
      if (!(this.hp[i] > 0)) throw new Error(`startHp[${i}] must be positive (HP0の敗者は次戦へ進めない)`);
      if (this.hp[i] > this.maxHp[i]) throw new Error(`startHp[${i}] exceeds maxHp`);
    }
    // 呪い「破れたぬいぐるみ」: side0の最大HP-5（下限1）、現在HPを新上限以下に丸める。
    // ラン層は補正前のmaxHp/startHpを渡すこと（エンジン側で一度だけ適用する）。
    if (this._hasCurse('torn-plush')) {
      this.maxHp[0] = Math.max(1, this.maxHp[0] - 5);
      this.hp[0] = Math.min(this.hp[0], this.maxHp[0]);
    }
    this.deck = this.config.decks.map(d => [...d]);
    this.deckCardLevels = this.config.deckLevels.map(d => [...d]);
    // Phase 12: 山札内の生成カード（星屑の羅針盤で底へ戻した生成カード等）。
    // deck と平行。保存則ではデッキ由来として数えない。
    this.deckGenerated = this.deck.map(d => d.map(() => false));
    if (shuffle) for (let side = 0; side < 2; side++) {
      const paired = this.deck[side].map((id, i) =>
        [id, this.deckCardLevels[side][i], this.deckGenerated[side][i]]);
      this.rng.shuffle(paired);
      this.deck[side] = paired.map(x => x[0]);
      this.deckCardLevels[side] = paired.map(x => x[1]);
      this.deckGenerated[side] = paired.map(x => x[2]);
    }
    this.hand = [[], []]; this.board = [[], []]; this.graveyard = [[], []];
    this.handGenerated = [[], []]; // 生成カード（戦闘中のみ・恒久所持に加算しない）
    this.turnStats = [{ summons: 0, spells: 0 }, { summons: 0, spells: 0 }];
    this.effectUses = [{}, {}]; // ターン回数制限（uid:cardId:effect -> 回数）
    this.handCardLevels = [[], []];
    this.graveyardInstances = [[], []]; // graveyard[side][i] と対応する {uid, cardId, order, level}
    this.burned = [[], []]; // 非公開: 公開イベントへIDを出さない
    this.burnedCardLevels = [[], []];
    this.mana = [0, 0]; this.maxMana = [0, 0];
    this.ownTurns = [0, 0]; this.fatigue = [0, 0];
    this.skillUsed = [false, false];
    this.passiveDone = [false, false];
    this.current = firstPlayer;
    this.playerTurns = 0;
    this.phase = 'mulligan';
    this.mulliganDone = false;
    this.winner = null;
    this.actionCount = 0;
    this.nextUid = 1;
    this.nextGraveOrder = 1;
    this.destroyedCount = [0, 0];      // トークン含む破壊累計（陣営別）
    this.destroyedDeckCount = [0, 0];  // デッキ由来のみ
    this.gauge = [0, 0];               // 修理ゲージ（人形の少女）
    this.lawCounter = 0;               // 世界法則カウンタ（side0、0..2）
    this.bossState = freshBossState(this.boss);
    this.ledger = { generated: [], vanished: [] }; // 生成／消滅台帳
    this.guardStalemate = [0, 0]; // Phase 06.7 防壁膠着ターン数（陣営別・上限5）
    this.leaderAuras = [[], []]; // Phase 08 リーダー付与永続効果（陣営別・同一ID重複なし）
    // 魔法の国: 魔力・魔法陣・連鎖・詠唱（陣営別。魔力は固有リーダーのみ）
    this.magic = [this._freshMagic(0), this._freshMagic(1)];
    this.moon = this._freshMoon();
    // Phase 25: 敵初期魔法陣は戦闘開始時（マリガン中含む）から設置・表示
    if (this.enemyCircle)
      this.magic[this.enemyCircle.side].circles =
        [{ circleId: this.enemyCircle.circleId, level: this.enemyCircle.level }];
    this.handCostDelta = [[], []]; // 手札コスト軽減（hand と平行、最低コスト1）
    this.nextChantOrder = 1;
    // Phase 12: 解決途中の選択待ち（星屑の羅針盤: ドロー後に手札1枚を
    // 山札の底へ戻す選択）。選択が終わるまで他の行動は合法手にならない。
    this.pendingChoice = null;
    this.guardTurnSnapshot = [null, null];
    this.firstSummonDiscountUsed = false; // 金色のぜんまい消費済み
    this.publicEvents = [];
    this._chainActive = false;
    this._chainCount = 0;
    this._emit('game_start', { firstPlayer, maxHp: [...this.maxHp], hp: [...this.hp],
      leaders: this.leaders.map(l => l.leaderId),
      boss: this.boss ? structuredClone(this.boss) : null, law: this.law,
      cardLevels: structuredClone(this.cardLevels),
      runEffects: structuredClone(this.runEffects) });
    const firstHand = 4, secondHand = 5;
    const initialHand = s => Math.min(this.maxHandFor(s),
      (s === firstPlayer ? firstHand : secondHand) +
      (s === 0 && this._hasBlessing('play-invitation') ? 1 : 0));
    for (let i = 0; i < initialHand(0); i++) this._draw(0, 'initial');
    for (let i = 0; i < initialHand(1); i++) this._draw(1, 'initial');
  }

  // ---------- run effects / cost ----------
  // 解決済みカード定義（所持者側のLvを反映。敵の同IDはLv1のまま）
  _card(side, cardId, level = null) {
    return resolveCard(cardId, level ?? this.cardLevels?.[side]?.[cardId] ?? 1);
  }
  cardLevelOf(side, cardId) { return this.cardLevels?.[side]?.[cardId] ?? 1; }
  handCardLevel(side, handIndex) {
    return this.handCardLevels?.[side]?.[handIndex] ??
      this.cardLevels?.[side]?.[this.hand[side][handIndex]] ?? 1;
  }
  _hasBlessing(id) { return this.runEffects?.blessings?.includes(id) ?? false; }
  _hasCurse(id) { return this.runEffects?.curses?.includes(id) ?? false; }
  maxHandFor(side) {
    return LIMITS.maxHand - (side === 0 && this._hasCurse('heavy-toy-box') ? 2 : 0);
  }
  _tempBuff(side, cardId) {
    if (side !== 0) return null;
    return this.runEffects?.tempBuffs?.[cardId] ?? null;
  }
  // 手札から使用する際の実効コスト（side0の一時強化・金色のぜんまいを反映、最低1）。
  effectiveCost(side, cardId, level = null, handIndex = null) {
    this._ensureState();
    const card = this._card(side, cardId, level);
    let cost = card.cost;
    const tb = this._tempBuff(side, cardId);
    if (tb) cost += tb.cost;
    if (handIndex !== null && handIndex !== undefined)
      cost -= this.handCostDelta?.[side]?.[handIndex] ?? 0;
    if (side === 0 && card.kind === 'unit' && this._hasBlessing('golden-windup') &&
        !this.firstSummonDiscountUsed) cost -= 1;
    return Math.max(1, cost);
  }
  // 再召喚の「コストN以下」判定に使う基礎コスト（一時強化のコスト補正を含む、金色のぜんまいは含まない）
  _resurrectCost(side, cardId, level = null) {
    const tb = this._tempBuff(side, cardId);
    return Math.max(1, this._card(side, cardId, level).cost + (tb ? tb.cost : 0));
  }
  _baseStats(side, cardId, level = null) {
    const card = this._card(side, cardId, level);
    const tb = card.token ? null : this._tempBuff(side, cardId);
    return { atk: card.atk + (tb ? tb.atk : 0), hp: card.hp + (tb ? tb.hp : 0) };
  }

  // 旧セーブ／手作業局面で欠けた新フィールドを補完する（冪等）。
  _ensureState() {
    if (!this.config) this.config = {};
    if (this.config.boss === undefined) this.config.boss = null;
    if (this.config.law === undefined) this.config.law = null;
    if (this.config.runEffects === undefined)
      this.config.runEffects = { blessings: [], curses: [], tempBuffs: {} };
    if (this.config.effectChainLimit === undefined)
      this.config.effectChainLimit = DEFAULT_EFFECT_CHAIN_LIMIT;
    if (this.config.cardLevels === undefined) this.config.cardLevels = [{}, {}];
    if (this.cardLevels === undefined) this.cardLevels = structuredClone(this.config.cardLevels);
    if (this.boss === undefined) this.boss = this.config.boss;
    if (this.config.enemyAbility === undefined) this.config.enemyAbility = null;
    if (this.enemyAbility === undefined) this.enemyAbility = this.config.enemyAbility;
    if (this.enemyAbilityState === undefined)
      this.enemyAbilityState = this.enemyAbility ? { installed: false } : null;
    if (this.config.enemyAwakening === undefined)
      this.config.enemyAwakening = null;
    if (this.config.enemyCircle === undefined) this.config.enemyCircle = null;
    if (this.enemyCircle === undefined) this.enemyCircle = this.config.enemyCircle;
    if (this.config.enemyAppearance === undefined) this.config.enemyAppearance = null;
    if (this.enemyAppearance === undefined) this.enemyAppearance = this.config.enemyAppearance;
    if (this.enemyAwakening === undefined)
      this.enemyAwakening = this.config.enemyAwakening;
    if (this.enemyAwakeningState === undefined)
      this.enemyAwakeningState = this.enemyAwakening
        ? { awakened: false } : null;
    if (this.config.fusionSide === undefined) {
      const enemySide = [0, 1].find(s => this.leaders?.[s]?.enemyKind);
      this.config.fusionSide = enemySide === undefined ? null : enemySide;
    }
    if (this.fusionSide === undefined) this.fusionSide = this.config.fusionSide;
    if (this.law === undefined) this.law = this.config.law;
    if (!this.runEffects) this.runEffects = structuredClone(this.config.runEffects);
    if (!this.graveyardInstances) this.graveyardInstances = [[], []];
    if (!this.deckCardLevels)
      this.deckCardLevels = this.deck.map((d, side) =>
        d.map(id => this.cardLevels?.[side]?.[id] ?? 1));
    if (!this.handCardLevels)
      this.handCardLevels = this.hand.map((h, side) =>
        h.map(id => this.cardLevels?.[side]?.[id] ?? 1));
    if (!this.burnedCardLevels)
      this.burnedCardLevels = this.burned.map((b, side) =>
        b.map(id => this.cardLevels?.[side]?.[id] ?? 1));
    if (this.config.deckLevels === undefined && this.config.decks)
      this.config.deckLevels = this.config.decks.map((d, side) =>
        d.map(id => this.config.cardLevels?.[side]?.[id] ?? 1));
    if (!this.deckGenerated)
      this.deckGenerated = this.deck.map(d => d.map(() => false));
    for (let s2 = 0; s2 < 2; s2++) {
      while (this.deckGenerated[s2].length < this.deck[s2].length)
        this.deckGenerated[s2].push(false);
      this.deckGenerated[s2].length = this.deck[s2].length;
    }
    if (this.pendingChoice === undefined) this.pendingChoice = null;
    if (!this.handGenerated) this.handGenerated = this.hand.map(h => h.map(() => false));
    for (let s2 = 0; s2 < 2; s2++) {
      while (this.handGenerated[s2].length < this.hand[s2].length) this.handGenerated[s2].push(false);
      this.handGenerated[s2].length = this.hand[s2].length;
    }
    if (!this.turnStats) this.turnStats = [{ summons: 0, spells: 0 }, { summons: 0, spells: 0 }];
    if (!this.effectUses) this.effectUses = [{}, {}];
    if (!this.destroyedCount) this.destroyedCount = [0, 0];
    if (!this.destroyedDeckCount) this.destroyedDeckCount = [0, 0];
    if (!this.gauge) this.gauge = [0, 0];
    if (this.lawCounter === undefined) this.lawCounter = 0;
    if (this.enemyAppearance === undefined)
      this.enemyAppearance = this.config?.enemyAppearance ?? null;
    if (this.bossState === undefined) this.bossState = freshBossState(this.boss);
    else migrateBossState(this.bossState);
    if (!this.ledger) this.ledger = { generated: [], vanished: [] };
    if (!Array.isArray(this.guardStalemate) || this.guardStalemate.length !== 2)
      this.guardStalemate = [0, 0]; // 旧セーブ補完
    if (!Array.isArray(this.guardTurnSnapshot) || this.guardTurnSnapshot.length !== 2)
      this.guardTurnSnapshot = [null, null];
    if (!Array.isArray(this.leaderAuras) || this.leaderAuras.length !== 2 ||
        this.leaderAuras.some(a => !Array.isArray(a)))
      this.leaderAuras = [[], []]; // 旧セーブ補完（deserialize側で盤面から移行）
    if (this.firstSummonDiscountUsed === undefined) this.firstSummonDiscountUsed = false;
    if (!Array.isArray(this.magic) || this.magic.length !== 2)
      this.magic = [this._freshMagic(0), this._freshMagic(1)]; // 旧セーブ補完
    for (let s2 = 0; s2 < 2; s2++) {
      const fresh = this._freshMagic(s2);
      const m = this.magic[s2] ?? {};
      // Phase 43: 旧セーブの単一 circle は circles 配列へ移行する
      const circles = Array.isArray(m.circles) ? m.circles
        : m.circle ? [m.circle] : [];
      const { circle: _legacyCircle, ...rest } = m;
      this.magic[s2] = { ...fresh, ...rest,
        chanting: Array.isArray(m.chanting) ? m.chanting : [],
        circles, lastSpell: m.lastSpell ?? null,
        // Phase 32: 再設置廃止。旧セーブの再設置待ちも引き継がない
        circleRespawnPending: false };
    }
    if (!this.moon || typeof this.moon !== 'object') this.moon = this._freshMoon();
    else {
      const fresh = this._freshMoon();
      this.moon = { ...fresh, ...this.moon,
        selfHarmCount: Array.isArray(this.moon.selfHarmCount) ? this.moon.selfHarmCount : [0, 0],
        selfHarmDamage: Array.isArray(this.moon.selfHarmDamage) ? this.moon.selfHarmDamage : [0, 0],
        nightTurns: Array.isArray(this.moon.nightTurns) ? this.moon.nightTurns : [0, 0],
        bloodCrystal: Array.isArray(this.moon.bloodCrystal) ? this.moon.bloodCrystal : fresh.bloodCrystal,
        bloodCrystalMax: Array.isArray(this.moon.bloodCrystalMax) ? this.moon.bloodCrystalMax : fresh.bloodCrystalMax,
        bloodCrystalGained: Array.isArray(this.moon.bloodCrystalGained) ? this.moon.bloodCrystalGained : [0, 0],
        bloodThirstUsedTurn: Array.isArray(this.moon.bloodThirstUsedTurn) ? this.moon.bloodThirstUsedTurn : [-1, -1],
        moonRuleUsedTurn: Array.isArray(this.moon.moonRuleUsedTurn) ? this.moon.moonRuleUsedTurn : [-1, -1],
        twoBloodlinesUsedTurn: Array.isArray(this.moon.twoBloodlinesUsedTurn) ? this.moon.twoBloodlinesUsedTurn : [-1, -1],
        nightCountedTurn: Array.isArray(this.moon.nightCountedTurn) ? this.moon.nightCountedTurn : [-1, -1] };
    }
    if (this.config.dayNight === undefined) this.config.dayNight = false;
    if (!Array.isArray(this.handCostDelta) || this.handCostDelta.length !== 2)
      this.handCostDelta = [[], []];
    for (let s2 = 0; s2 < 2; s2++) {
      if (!Array.isArray(this.handCostDelta[s2])) this.handCostDelta[s2] = [];
      while (this.handCostDelta[s2].length < this.hand[s2].length)
        this.handCostDelta[s2].push(0);
      this.handCostDelta[s2].length = this.hand[s2].length;
    }
    if (this.nextChantOrder === undefined) this.nextChantOrder = 1;
    if (this.nextGraveOrder === undefined) this.nextGraveOrder = 1;
    if (this._chainActive === undefined) { this._chainActive = false; this._chainCount = 0; }
    for (let s = 0; s < 2; s++) {
      for (const u of this.board[s]) {
        const card = CARD_MAP[u.cardId];
        if (u.token === undefined) u.token = !!card?.token;
        if (u.deckOrigin === undefined) u.deckOrigin = !u.token;
        if (u.generated === undefined) u.generated = !!u.token;
        if (u.source === undefined) u.source = null;
        // Phase 12 支配権変更（鏡界反転）: 元所有者と現支配者（盤面側）を分離。
        if (u.ownerSide === undefined) u.ownerSide = s;
        if (u.controlChangedTurn === undefined) u.controlChangedTurn = null;
        if (u.level === undefined)
          u.level = u.token ? 1 : (this.cardLevels?.[s]?.[u.cardId] ?? 1);
        if (!Array.isArray(u.grantedKeywords)) u.grantedKeywords = [];
        // Phase 35 出現順 seq（旧状態は uid を出現順として補完）
        if (!Number.isInteger(u.seq)) u.seq = u.uid;
        if (u.formPhase === undefined) u.formPhase = this.moon?.phase ?? 'day';
        if (!Number.isInteger(u.dynamicAtkBonus)) u.dynamicAtkBonus = 0;
      }
      // Phase 35: seq 未記録の付与効果は旧解決順（フォロワー後）を保つため
      // 現在の連番末尾へ割り当てる。以後の新規出現よりは前に解決される。
      for (const aura of this.leaderAuras[s])
        if (!Number.isInteger(aura.seq)) aura.seq = this.nextUid++;
      for (const g of this.graveyardInstances[s]) {
        if (g.generated === undefined) g.generated = false;
        if (g.level === undefined) g.level = this.cardLevels?.[s]?.[g.cardId] ?? 1;
      }
      // graveyard と graveyardInstances の並行維持（手作業で片方だけ触られた場合に同期）
      const gy = this.graveyard[s], gi = this.graveyardInstances[s];
      if (gi.length !== gy.length || gi.some((g, i) => g.cardId !== gy[i])) {
        const keep = new Map();
        for (const g of gi) if (!keep.has(g.cardId)) keep.set(g.cardId, []);
        for (const g of gi) keep.get(g.cardId).push(g);
        this.graveyardInstances[s] = gy.map(cardId => {
          const reused = keep.get(cardId)?.shift();
          return reused ?? { uid: this.nextUid++, cardId, order: this.nextGraveOrder++,
            level: this.cardLevels?.[s]?.[cardId] ?? 1, generated: false };
        });
      }
    }
    return this;
  }

  // ---------- events / chain guard ----------
  _emit(type, fields = {}) {
    const ev = { seq: this.publicEvents.length, type, ...fields };
    this.publicEvents.push(ev);
    if (type === 'doll_fusion' || type === 'boss_awakening_start') {
      try {
        let details = telemetryDetails.get(this);
        if (!details) telemetryDetails.set(this, details = new Map());
        details.set(ev.seq, type === 'doll_fusion'
          ? { boardBefore: this.board[ev.side].length + 1 }
          : { bossHp: this.hp[ev.side] });
      } catch { /* 計測補助は失敗しても戦闘に影響させない */ }
    }
    return ev;
  }
  _withChain(fn) {
    if (this._chainActive) return fn();
    this._chainActive = true;
    this._chainCount = 0;
    try { return fn(); } finally { this._chainActive = false; }
  }
  _trackEffect(kind) {
    if (!this._chainActive) return;
    this._chainCount += 1;
    const limit = this.config.effectChainLimit ?? DEFAULT_EFFECT_CHAIN_LIMIT;
    if (this._chainCount > limit)
      throw new Error(`effect chain limit exceeded (${limit}) at ${kind}: 無限連鎖の疑いのため停止`);
  }

  // ---------- helpers ----------
  _other(p) { return 1 - p; }
  _unit(side, uid) { return this.board[side].find(u => u.uid === uid) || null; }
  _findUnit(uid) {
    for (let s = 0; s < 2; s++) { const u = this._unit(s, uid); if (u) return { side: s, unit: u }; }
    return null;
  }
  // Phase 10: 実効キーワード = 基礎キーワード + 個体へ永続付与された
  // キーワード（grantedKeywords）+ 在場中の味方による常時付与
  // （static grantKeyword。付与元が離場・変身すれば自動で消え、
  // 元から持つキーワードは消えない）。盤面表示・合法手・AI観測は
  // すべてこの実効値を使う。
  effectiveKeywords(side, unit) {
    const out = new Set(unit.keywords ?? []);
    for (const k of unit.grantedKeywords ?? []) out.add(k);
    const def = CARD_MAP[unit.cardId];
    const phase = this.moon?.phase ?? 'day';
    // Phase 48 二重形態・昼夜条件キーワード（状態変化として再計算する）
    for (const k of def?.dualForm?.[phase]?.keywords ?? []) out.add(k);
    for (const c of def?.conditionalKeywords ?? [])
      if (c.phase === phase) out.add(c.keyword);
    if (def?.selfHarmRushThreshold &&
        (this.moon?.selfHarmCount?.[side] ?? 0) >= def.selfHarmRushThreshold)
      out.add('rush');
    for (const ally of this.board[side] ?? []) {
      if (ally.uid === unit.uid) continue;
      const allyDef = CARD_MAP[ally.cardId];
      for (const e of allyDef?.effects ?? [])
        if (e.trigger === 'static' && e.effect === 'grantKeyword' && e.keyword &&
            (!e.condition || this._conditionMet(side, e.condition)))
          out.add(e.keyword);
    }
    return [...out];
  }
  hasKeyword(side, unit, keyword) {
    return this.effectiveKeywords(side, unit).includes(keyword);
  }
  canAttack(unit, side = null) {
    const owner = side ?? (this.board[0].some(u => u.uid === unit.uid) ? 0 : 1);
    // Phase 12 鏡界反転: 入れ替え直後のターンは原則攻撃できない。
    // ただし未攻撃の疾走ユニットは攻撃できる（攻撃済みは維持される）。
    // Phase 55 吸血新仕様: 場に出したターンから敵フォロワーへ攻撃できる
    // （敵リーダーへは不可。疾走併有時はリーダーも可）。
    const swappedThisTurn = unit.controlChangedTurn === this.playerTurns;
    return this.phase === 'battle' && unit.atk > 0 && !unit.attacked &&
      (this.hasKeyword(owner, unit, 'rush') ||
       this.hasKeyword(owner, unit, 'lifesteal') ||
       (unit.summonedTurn < this.playerTurns && !swappedThisTurn));
  }
  // 敵リーダーへ攻撃できるか（吸血のみの召喚ターンは不可）
  canAttackLeader(unit, side = null) {
    const owner = side ?? (this.board[0].some(u => u.uid === unit.uid) ? 0 : 1);
    const swappedThisTurn = unit.controlChangedTurn === this.playerTurns;
    return this.phase === 'battle' && unit.atk > 0 && !unit.attacked &&
      (this.hasKeyword(owner, unit, 'rush') ||
       (unit.summonedTurn < this.playerTurns && !swappedThisTurn));
  }
  // ユニットの元所有者（支配権変更後も変わらない。墓地・手札戻し・保存則の帰属）
  ownerSideOf(unit, boardSide = null) {
    if (unit.ownerSide === 0 || unit.ownerSide === 1) return unit.ownerSide;
    return boardSide ?? (this.board[0].some(u => u.uid === unit.uid) ? 0 : 1);
  }
  _isDeckOrigin(unit) {
    if (unit.deckOrigin !== undefined) return !!unit.deckOrigin;
    return !CARD_MAP[unit.cardId]?.token;
  }
  // Beta 0.2 共通条件評価（データ駆動: allyCount>=N / handCount<=N /
  // summonsThisTurn>=N / spellsThisTurn>=N / destroyedCount>=N / boardCount>=N）
  _conditionMet(side, condition) {
    if (!condition) return true;
    if (condition === 'day' || condition === 'night')
      return (this.moon?.phase ?? 'day') === condition;
    if (condition === 'circleActive') return this.magic[side].circles.length > 0;
    if (condition === 'chantingActive')
      return this.magic[side].chanting.length > 0;
    const chainM = /^chain>=(\d+)$/.exec(condition);
    if (chainM) {
      const chain = this._chainContext ?? this.magic[side].chain;
      return chain >= Number(chainM[1]);
    }
    const m = /^(allyCount|handCount|summonsThisTurn|spellsThisTurn|destroyedCount|boardCount)(>=|<=)(\d+)$/
      .exec(condition);
    if (!m) throw new Error(`unknown effect condition: ${condition}`);
    const values = {
      allyCount: this.board[side].length, boardCount: this.board[side].length,
      handCount: this.hand[side].length,
      summonsThisTurn: this.turnStats[side].summons,
      spellsThisTurn: this.turnStats[side].spells,
      destroyedCount: this.destroyedCount[side],
    };
    return m[2] === '>=' ? values[m[1]] >= Number(m[3]) : values[m[1]] <= Number(m[3]);
  }
  _useEffect(side, unit, e) {
    if (!e.perTurnLimit) return true;
    const key = `${unit.uid}:${unit.cardId}:${e.trigger}:${e.effect}`;
    const used = this.effectUses[side][key] ?? 0;
    if (used >= e.perTurnLimit) return false;
    this.effectUses[side][key] = used + 1;
    return true;
  }
  // 生成カードを手札へ（戦闘中のみ。手札上限では消滅し恒久所持へ加算しない）
  _generateCard(side, cardId, source) {
    this._trackEffect('generateCard');
    if (this.hand[side].length >= this.maxHandFor(side)) {
      this._emit('effect_fizzle', { side, effect: 'generateCard', cardId, source, reason: 'hand_full' });
      return null;
    }
    this.hand[side].push(cardId);
    this.handCardLevels[side].push(1);
    this.handGenerated[side].push(true);
    const uid = this.nextUid++;
    this.ledger.generated.push({ uid, cardId, side, source, turn: this.playerTurns });
    this._emit('generate_card', { side, cardId, source, handCount: this.hand[side].length });
    return cardId;
  }

  _draw(p, reason = 'draw') {
    if (this.winner !== null) return null;
    if (this.deck[p].length === 0) {
      this.fatigue[p] += 1;
      this.hp[p] -= this.fatigue[p];
      this._emit('fatigue', { side: p, amount: this.fatigue[p], hp: this.hp[p] });
      this._maybeReserveBossAwakening();
      // Phase 54: 疲労ダメージでも覚醒（超過引き継ぎ）を勝敗判定より先に処理
      this._maybeEnemyAwakening();
      this._checkEnd();
      return null;
    }
    const cardId = this.deck[p].pop();
    const level = this.deckCardLevels[p].pop() ?? 1;
    const generated = this.deckGenerated?.[p]?.pop() ?? false;
    if (this.hand[p].length >= this.maxHandFor(p)) {
      if (generated) {
        // 生成カードの焼失は消滅として台帳へ（保存則の対象外）
        this.ledger.vanished.push({ uid: this.nextUid++, cardId, side: p,
          reason: 'burn-generated', turn: this.playerTurns });
      } else {
        this.burned[p].push(cardId);
        this.burnedCardLevels[p].push(level);
      }
      this._emit('burn', { side: p, count: 1, reason });
      return null;
    }
    this.hand[p].push(cardId);
    this.handCardLevels[p].push(level);
    this.handGenerated[p].push(generated);
    this._emit('draw', { side: p, count: 1, reason, handCount: this.hand[p].length });
    return cardId;
  }
  _drawN(p, n, reason) { for (let i = 0; i < n && this.winner === null; i++) this._draw(p, reason); }

  _healLeader(p, amount, source, sourceCardId = null) {
    if (this.winner !== null) return;
    const before = this.hp[p];
    this.hp[p] = Math.min(this.maxHp[p], this.hp[p] + amount);
    // sourceCardId は演出が実際の回復源を特定するための公開情報（表示専用）
    this._emit('heal_leader', { side: p, amount: this.hp[p] - before, hp: this.hp[p], source, sourceCardId });
  }

  // ---------- summon / resurrect ----------
  _makeUnit(side, cardId, { uid = null, token = false, deckOrigin = true, generated = false,
                             source = null, summonedTurn = null, level = null } = {}) {
    const lv = token ? 1 : (level ?? this.cardLevels?.[side]?.[cardId] ?? 1);
    const card = this._card(side, cardId, lv);
    const stats = this._baseStats(side, cardId, lv);
    // Phase 48 二重形態は現在の昼夜の基礎値で召喚する（Lv成長分は両形態に反映済み）
    if (card.dualForm) {
      const form = card.dualForm[this.moon?.phase ?? 'day'];
      const tb = card.token ? null : this._tempBuff(side, cardId);
      stats.atk = form.atk + (tb ? tb.atk : 0);
      stats.hp = form.hp + (tb ? tb.hp : 0);
    }
    const dynamicAtkBonus = card.selfHarmAtkBonus
      ? card.selfHarmAtkBonus * (this.moon?.selfHarmCount?.[side] ?? 0) : 0;
    stats.atk += dynamicAtkBonus;
    const unitUid = uid ?? this.nextUid++;
    // Phase 35: 出現順 seq。新規召喚は uid と同値、再召喚（uid再利用）は
    // 新しい連番を取り、リーダー付与効果の seq と同じ物差しで比べられる。
    const seq = uid === null ? unitUid : this.nextUid++;
    return { uid: unitUid, seq, cardId, level: lv, atk: stats.atk, hp: stats.hp, maxHp: stats.hp,
      keywords: [...card.keywords], grantedKeywords: [], attacked: false,
      summonedTurn: summonedTurn ?? this.playerTurns,
      ownerSide: side, controlChangedTurn: null,
      token, deckOrigin, generated, source,
      formPhase: this.moon?.phase ?? 'day', dynamicAtkBonus };
  }
  // トークン生成。満杯なら不発ログを残して null（状態は壊さない）。
  _summonToken(side, tokenId, source, { summonedTurn = null } = {}) {
    this._trackEffect('summonToken');
    if (this.board[side].length >= LIMITS.maxBoard) {
      this._emit('effect_fizzle', { side, effect: 'summonToken', tokenId, source, reason: 'board_full' });
      return null;
    }
    const unit = this._makeUnit(side, tokenId,
      { token: true, deckOrigin: false, generated: true, source, summonedTurn });
    this.board[side].push(unit);
    this._registerSummon(side, unit);
    if (side === this.current && this.phase === 'battle') this.turnStats[side].summons += 1;
    this.ledger.generated.push({ uid: unit.uid, cardId: tokenId, side, source, turn: this.playerTurns });
    this._emit('summon', { side, uid: unit.uid, cardId: tokenId, token: true, source });
    this._emit('token_generated', { side, uid: unit.uid, cardId: tokenId, source });
    return unit;
  }
  _summonTokens(side, tokenId, count, source) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const u = this._summonToken(side, tokenId, source);
      if (u) out.push(u);
    }
    return out;
  }
  _eligibleGraveyard(side, maxCost) {
    this._ensureState();
    return this.graveyardInstances[side]
      .filter(g => { const c = CARD_MAP[g.cardId];
        return c && c.kind === 'unit' && !c.token && !g.generated &&
          this._resurrectCost(side, g.cardId, g.level ?? 1) <= maxCost; })
      .sort((a, b) => a.order - b.order);
  }
  // 墓地個体を盤面へ移動して再召喚（HP全快・強化/損傷/行動済み初期化・召喚酔い・登場時効果）。
  _resurrectInstance(side, graveyardUid, source) {
    this._trackEffect('resurrect');
    const idx = this.graveyardInstances[side].findIndex(g => g.uid === graveyardUid);
    if (idx < 0) { this._emit('effect_fizzle', { side, effect: 'resurrect', source, reason: 'no_target' }); return null; }
    if (this.board[side].length >= LIMITS.maxBoard) {
      this._emit('effect_fizzle', { side, effect: 'resurrect', source, reason: 'board_full' });
      return null;
    }
    const inst = this.graveyardInstances[side][idx];
    this.graveyardInstances[side].splice(idx, 1);
    this.graveyard[side].splice(idx, 1);
    const unit = this._makeUnit(side, inst.cardId,
      { uid: inst.uid, token: false, deckOrigin: true, generated: false, source,
        level: inst.level ?? 1 });
    this.board[side].push(unit);
    this._registerSummon(side, unit);
    if (side === this.current && this.phase === 'battle') this.turnStats[side].summons += 1;
    this._emit('resurrect', { side, uid: unit.uid, cardId: unit.cardId, source });
    this._emit('summon', { side, uid: unit.uid, cardId: unit.cardId, token: false, source, resurrect: true });
    this._onSummonEffects(side, unit, null);
    return unit;
  }
  _resurrectOldest(side, maxCost, count, source) {
    const out = [];
    for (let i = 0; i < count; i++) {
      if (this.board[side].length >= LIMITS.maxBoard) {
        this._emit('effect_fizzle', { side, effect: 'resurrect', source, reason: 'board_full' });
        break;
      }
      const eligible = this._eligibleGraveyard(side, maxCost);
      if (!eligible.length) {
        this._emit('effect_fizzle', { side, effect: 'resurrect', source, reason: 'no_target' });
        break;
      }
      const u = this._resurrectInstance(side, eligible[0].uid, source);
      if (u) out.push(u);
    }
    return out;
  }

  // ---------- death resolution (指示書5.2) ----------
  _resolveDeaths() {
    this._ensureState();
    let guard = 0;
    while (this.board[0].some(u => u.hp <= 0) || this.board[1].some(u => u.hp <= 0)) {
      guard += 1;
      const limit = this.config.effectChainLimit ?? DEFAULT_EFFECT_CHAIN_LIMIT;
      if (guard > limit + 1)
        throw new Error(`effect chain limit exceeded (${limit}) at death resolution: 無限連鎖の疑いのため停止`);
      this._trackEffect('deathBatch');
      // 2. 同時判定・破壊。順序: ターン陣営→非ターン陣営、各陣営の盤面順。
      const orderSides = [this.current, this._other(this.current)];
      const dead = [];
      for (const s of orderSides)
        for (const u of this.board[s]) if (u.hp <= 0) dead.push({ side: s, unit: u });
      for (let s = 0; s < 2; s++) this.board[s] = this.board[s].filter(u => u.hp > 0);
      for (const { side, unit } of dead) {
        const deckOrigin = this._isDeckOrigin(unit);
        // Phase 12: 破壊累計・反応は現支配者側、墓地は元所有者側へ送る。
        const owner = this.ownerSideOf(unit, side);
        this.destroyedCount[side] += 1;
        if (deckOrigin) {
          this.destroyedDeckCount[side] += 1;
          this.graveyard[owner].push(unit.cardId);
          this.graveyardInstances[owner].push(
            { uid: unit.uid, cardId: unit.cardId, order: this.nextGraveOrder++,
              level: unit.level ?? 1, generated: false });
        } else {
          // トークンは墓地・手札に戻らず消滅
          this.ledger.vanished.push({ uid: unit.uid, cardId: unit.cardId, side,
            reason: 'destroyed', turn: this.playerTurns });
        }
        this._emit('unit_died', { side, uid: unit.uid, cardId: unit.cardId,
          token: !deckOrigin, deckOrigin, ownerSide: owner });
        if (!deckOrigin)
          this._emit('token_vanished', { side, uid: unit.uid, cardId: unit.cardId, reason: 'destroyed' });
      }
      // 3. 破壊されたユニット自身の効果（同じ順序）
      for (const { side, unit } of dead) {
        const card = this._card(side, unit.cardId, unit.level ?? 1);
        for (const e of card.effects) {
          if (e.trigger !== 'onDeath') continue;
          if (e.effect === 'summonToken')
            this._summonTokens(side, e.tokenId, e.value, `death:${unit.cardId}`);
          else if (e.effect === 'draw') this._drawN(side, e.value, 'death');
          else if (e.effect === 'damageLeader') {
            const enemy = this._other(side);
            this.hp[enemy] -= e.value;
            this._emit('damage_leader', { side: enemy, amount: e.value, hp: this.hp[enemy],
              sourceCardId: unit.cardId });
          }
        }
        const tb = this._tempBuff(this.ownerSideOf(unit, side), unit.cardId);
        if (tb?.deathSummon && this._isDeckOrigin(unit))
          this._summonTokens(side, 'toy_t01', 1, 'tempBuff:deathSummon');
      }
      // 4. 生存ユニットの反応（からくり騎士: 他の味方破壊ごとに+1/+1、トークン破壊含む）
      for (const s of orderSides) {
        const allyDead = dead.filter(d => d.side === s).length;
        if (!allyDead) continue;
        for (const u of [...this.board[s]]) {
          const card = this._card(s, u.cardId, u.level ?? 1);
          for (const e of card.effects) {
            if (e.trigger !== 'onAllyDeath') continue;
            const relevant = dead.filter(d => d.side === s && d.unit.uid !== u.uid &&
              (!e.tag || (CARD_MAP[d.unit.cardId]?.tags ?? []).includes(e.tag)));
            for (let i = 0; i < relevant.length; i++) {
              this._trackEffect('onAllyDeath');
              if (e.effect === 'buff') {
                u.atk += e.value; u.hp += e.value2; u.maxHp += e.value2;
                this._emit('buff', { side: s, uid: u.uid, cardId: u.cardId, atk: u.atk, hp: u.hp,
                  amountAtk: e.value, amountHp: e.value2, source: 'onAllyDeath' });
              } else if (e.effect === 'draw') {
                if (this._useEffect(s, u, e)) this._drawN(s, e.value, 'allyDeath');
              }
            }
          }
        }
      }
      // 4.5 Phase 10 リーダー付与「各ターン最初のデッキ由来破壊でドロー」
      // （付与元が離場していても継続。ターン単位で1回まで）
      for (const s of orderSides) {
        for (const aura of this.leaderAuras[s]) {
          if (aura.kind !== 'drawOnFirstDeckDeath') continue;
          if (aura.lastTriggeredTurn === this.playerTurns) continue;
          const n = dead.filter(d => d.side === s && this._isDeckOrigin(d.unit)).length;
          if (!n) continue;
          aura.lastTriggeredTurn = this.playerTurns;
          this._trackEffect('leaderAura');
          this._emit('leader_aura_trigger', { side: s, auraId: aura.id,
            sourceCardId: aura.sourceCardId, kind: aura.kind,
            destroyedCount: this.destroyedCount[s] });
          this._drawN(s, aura.value ?? 1, 'leaderAura');
        }
      }
      // 5. リーダー反応（修理ゲージ: デッキ由来破壊のみ、最大5）
      for (const s of orderSides) {
        if (!this._leaderHasGauge(s)) continue;
        const n = dead.filter(d => d.side === s && this._isDeckOrigin(d.unit)).length;
        for (let i = 0; i < n; i++) {
          const before = this.gauge[s];
          this.gauge[s] = Math.min(this.leaders[s].active.gaugeMax ?? 5, this.gauge[s] + 1);
          this._emit('gauge_gain', { side: s, gauge: this.gauge[s], gained: this.gauge[s] - before });
        }
      }
      // 6. 世界法則（side0、デッキ由来3体ごと。満杯なら閾値を消費してログ）
      if (this.law === 'endless-play') {
        const n = dead.filter(d => d.side === 0 && this._isDeckOrigin(d.unit)).length;
        for (let i = 0; i < n; i++) {
          this.lawCounter += 1;
          if (this.lawCounter >= 3) {
            this.lawCounter -= 3;
            this._emit('law_trigger', { side: 0, law: this.law, counter: this.lawCounter });
            this._summonToken(0, 'toy_t01', 'law:endless-play');
          }
        }
      }
    }
  }
  _leaderHasGauge(side) {
    const active = this.leaders[side]?.active;
    return !!active && ['resurrect', 'resummon'].includes(active.effect) && (active.gaugeCost ?? 0) > 0;
  }
  // 覚醒条件: 最終ボスのHPが最大HPの50%以下（最大HP32ならHP16以下）に
  // 初めて到達した時点で予約する。発動は次の自身ターン開始時で1回のみ。
  // 回復して再度50%以下になっても再予約しない（awakeningUsed が残る）。
  _maybeReserveBossAwakening() {
    const bs = this.bossState;
    if (!bs || bs.kind !== 'final' || bs.awakeningUsed || bs.awakeningReserved) return;
    const s = bs.side;
    const threshold = this.boss?.awakeningThresholdHp;
    const reached = threshold == null
      ? this.hp[s] * 2 <= this.maxHp[s] : this.hp[s] <= threshold;
    if (this.hp[s] > 0 && reached) {
      bs.awakeningReserved = true;
      this._emit('boss_awakening_reserved',
        { side: s, hp: this.hp[s], maxHp: this.maxHp[s],
          ability: 'forgotten-friends',
          awakeningName: this.boss?.awakeningName ?? null,
          thresholdHp: threshold ?? Math.floor(this.maxHp[s] / 2) });
    }
  }
  // Phase 08: リーダー付与永続効果の解除（戦闘終了時）
  _clearLeaderAuras() {
    this._ensureState();
    for (let s = 0; s < 2; s++) {
      for (const aura of this.leaderAuras[s])
        this._emit('leader_aura_removed', { side: s, auraId: aura.id,
          sourceCardId: aura.sourceCardId });
      this.leaderAuras[s] = [];
    }
  }
  // Phase 17: 全戦闘終了経路（勝敗・引き分け・ターン上限）の共通終了処理。
  // 魔法陣・リーダー付与を解除し、未完了の詠唱は墓地へ送ってカード保存則を
  // 維持したまま保存・復元できる状態にする。終了確定後は状態を変更しない。
  _finishBattle(winner, reason = null) {
    if (this.winner !== null) return;
    this.winner = winner;
    this.phase = 'finished';
    this.pendingChoice = null;
    this._clearLeaderAuras();
    for (let s2 = 0; s2 < 2; s2++) {
      this.magic[s2].circles = []; // 魔法陣は戦闘終了でリセット
      this.magic[s2].circleRespawnPending = false;
      const pending = [...this.magic[s2].chanting]
        .sort((a, b) => a.order - b.order);
      this.magic[s2].chanting = [];
      for (const entry of pending) {
        this._emit('chant_cancelled', { side: s2, uid: entry.uid,
          cardId: entry.cardId, source: 'battle-end' });
        this._chantToGraveyard(s2, entry);
      }
    }
    this._emit('game_end', { winner: this.winner,
      ...(reason ? { reason } : {}),
      hp: [...this.hp], playerTurns: this.playerTurns,
      boss: this.boss ? this.boss.kind : null });
  }
  _checkEnd() {
    if (this.winner !== null) return;
    // Phase 54: 超過ダメージ引き継ぎ型覚醒はHP0以下でも先に覚醒判定する
    // （覚醒後HPが0以下ならそのまま敗北確定）。
    this._maybeEnemyAwakening();
    const dead0 = this.hp[0] <= 0, dead1 = this.hp[1] <= 0;
    if (dead0 && dead1) this._finishBattle('draw');
    else if (dead0) this._finishBattle(1);
    else if (dead1) this._finishBattle(0);
  }
  // Phase 22/23 敵覚醒。Phase 54でロゼリア確定仕様（HP16以下で
  // HP18形態へ移行・超過ダメージ引き継ぎ・強制夜化・血晶5・
  // 専用パッシブ／アクティブ切替・自然切替カウンターリセット）を追加。
  // 手札・山札・墓地・盤面・コスト・ターン・自傷累計・夜累計・
  // リーダー付与は一切変更しない。覚醒時の報酬処理は発生しない。
  _maybeEnemyAwakening() {
    const aw = this.enemyAwakening;
    if (!aw || this.enemyAwakeningState?.awakened) return;
    const s = aw.side;
    const threshold = aw.thresholdHp ??
      (aw.thresholdRatio != null ? this.maxHp[s] * aw.thresholdRatio : null);
    if (threshold === null || this.hp[s] > threshold) return;
    // 超過引き継ぎ型以外は従来どおりHPが正の場合のみ覚醒する
    if (!aw.overflowDamageCarry && this.hp[s] <= 0) return;
    this.enemyAwakeningState.awakened = true;
    const overflow = aw.awakenedMaxHp != null
      ? Math.max(0, threshold - this.hp[s]) : 0;
    if (aw.awakenedMaxHp != null) {
      this.maxHp[s] = aw.awakenedMaxHp;
      this.hp[s] = aw.awakenedMaxHp - overflow;
      if (this.leaders[s]) this.leaders[s].maxHp = aw.awakenedMaxHp;
    }
    // 専用パッシブ・アクティブへ切替（定義はリーダー側に保持し
    // セーブ往復でも維持される）。形態名も切り替える。
    const leader = this.leaders[s];
    if (leader?.awakenedPassive) leader.passive = structuredClone(leader.awakenedPassive);
    if (leader?.awakenedActive) leader.active = structuredClone(leader.awakenedActive);
    if (leader && aw.awakenedName) leader.formName = aw.awakenedName;
    this._emit('enemy_awakening', { side: s,
      awakeningId: aw.awakeningId, hp: this.hp[s], maxHp: this.maxHp[s],
      formName: aw.awakenedName ?? null, overflowDamage: overflow });
    // Phase 54: 血晶を5まで獲得（獲得上限カウントには含めない覚醒付与）
    if (aw.bloodCrystalOnAwakening != null && this.dayNightEnabled &&
        this.moon.bloodCrystal[s] !== null) {
      const target = Math.min(this.moon.bloodCrystalMax[s] ?? aw.bloodCrystalOnAwakening,
        aw.bloodCrystalOnAwakening);
      const gained = Math.max(0, target - this.moon.bloodCrystal[s]);
      if (gained > 0) {
        this.moon.bloodCrystal[s] += gained;
        this._emit('blood_crystal_gain', { side: s, amount: gained,
          bloodCrystal: this.moon.bloodCrystal[s],
          maxBloodCrystal: this.moon.bloodCrystalMax[s],
          source: 'enemy-awakening' });
      }
    }
    // Phase 43: 覚醒時に魔法陣をLv+1（旧「Lv2へ」の読み替え。
    // Phase 32: 破壊済みなら復活・強化しない。複数ある場合は
    // 知識の魔法陣を優先し、なければ先に設置したものを強化する）
    if (aw.circleLevelOnAwakening) {
      const circles = this.magic[s].circles;
      const idx = circles.findIndex(c => c.circleId === 'knowledge' &&
          c.level < MAGIC_SYSTEM.circleMaxLevel);
      const target = idx >= 0 ? idx
        : circles.findIndex(c => c.level < MAGIC_SYSTEM.circleMaxLevel);
      if (target >= 0) this._enhanceCircle(s, 'enemy-awakening', target);
    }
    // 強制夜化。既に夜の場合も自然切替カウンターをリセットする
    // （Phase 54確定仕様。停止効果 naturalStoppedUntil は維持）。
    if (aw.forceDayNight && this.winner === null && this.dayNightEnabled) {
      const changed = this._setDayNight(aw.forceDayNight, 'enemy-awakening');
      if (!changed) {
        this.moon.roundsUntilSwitch = MOONSHADOW_SYSTEM.naturalSwitchRounds;
        this._emit('day_night_counter', { side: s,
          phase: this.moon.phase,
          roundsUntilSwitch: this.moon.roundsUntilSwitch,
          source: 'enemy-awakening' });
      }
    }
    // Phase 24 覚醒詠唱の設置（生成詠唱。詠唱枠が埋まっている場合は
    // 設置せずイベントで明示する）
    if (aw.chantCardId && this.winner === null) {
      if (this.magic[s].chanting.length >= MAGIC_SYSTEM.chantSlots) {
        this._emit('effect_fizzle', { side: s, effect: 'enemyAwakeningChant',
          reason: 'chant_slots_full', cardId: aw.chantCardId });
      } else {
        const entry = { uid: this.nextUid++, cardId: aw.chantCardId,
          level: 1, generated: true, remaining: aw.chantTurns,
          order: this.nextChantOrder++, chainAtStart: 0,
          protectedFromOwnerShorten: !!aw.protectedFromOwnerShorten,
          protectedFromOwnerInstant: !!aw.protectedFromOwnerInstant };
        this.magic[s].chanting.push(entry);
        this.ledger.generated.push({ uid: entry.uid,
          cardId: aw.chantCardId, side: s,
          source: `enemy-awakening:${aw.awakeningId}`,
          turn: this.playerTurns });
        this._emit('chant_start', { side: s, uid: entry.uid,
          cardId: aw.chantCardId, remaining: aw.chantTurns,
          chainAtStart: 0, source: `enemy-awakening:${aw.awakeningId}` });
      }
    }
  }
  _resolve() {
    this._resolveDeaths();
    this._maybeReserveBossAwakening();
    this._maybeEnemyAwakening();
    this._checkEnd();
  }

  // ---------- announcements ----------

  // ---------- 魔法の国: 魔力蓄積・魔法陣・魔力連鎖・詠唱 ----------
  // 魔力/魔法陣は魔法の国リーダー固有、連鎖/詠唱は全リーダー共通。
  // 通常マナとは分離し、効果・表示・AIから共通参照できる状態に置く。
  _freshMagic(side) {
    const mp = this.leaders?.[side]?.magicPower ?? null;
    return { power: mp ? mp.initial : null, maxPower: mp ? mp.max : null,
      circles: [], chain: 0, spellsThisTurn: 0, firstSpellDone: false,
      chanting: [], lastSpell: null, circleRespawnPending: false };
  }
  _gainMagic(side, amount, source) {
    const m = this.magic[side];
    if (m.power === null || amount <= 0) return false;
    const before = m.power;
    m.power = Math.min(m.maxPower, m.power + amount);
    if (m.power !== before)
      this._emit('magic_gain', { side, amount: m.power - before,
        power: m.power, maxPower: m.maxPower, source });
    return m.power !== before;
  }

  // ---------- Phase 48 月影の国: 昼夜・二重形態・自傷・吸血・血晶 ----------
  _freshMoon() {
    const bc = [0, 1].map(s2 => this.leaders?.[s2]?.bloodCrystal ?? null);
    return {
      enabled: !!this.config?.dayNight,
      phase: 'day',
      roundsUntilSwitch: MOONSHADOW_SYSTEM.naturalSwitchRounds,
      naturalStoppedUntil: null, // {side, ownTurn} 次の自ターン終了まで停止
      selfHarmCount: [0, 0], selfHarmDamage: [0, 0],
      nightTurns: [0, 0], nightCountedTurn: [-1, -1],
      bloodCrystal: bc.map(x => x ? x.initial : null),
      bloodCrystalMax: bc.map(x => x ? x.max : null),
      bloodCrystalGained: [0, 0],
      // Phase 54 ロゼリア覚醒パッシブの1ターン1回制限
      // （playerTurns値で管理し、セーブ往復でも維持する）
      bloodThirstUsedTurn: [-1, -1],
      moonRuleUsedTurn: [-1, -1],
      // Phase 55 リーダー・ロゼリア「二つの血統」の1ターン1回制限
      twoBloodlinesUsedTurn: [-1, -1],
    };
  }
  get dayNightEnabled() { return !!this.config?.dayNight; }
  _countNightTurn(side) {
    if (!this.dayNightEnabled || this.moon.phase !== 'night') return;
    if (this.phase !== 'battle' || side !== this.current) return;
    if (this.moon.nightCountedTurn[side] === this.playerTurns) return;
    this.moon.nightCountedTurn[side] = this.playerTurns;
    this.moon.nightTurns[side] += 1;
    this._emit('night_turn_counted', { side,
      nightTurns: this.moon.nightTurns[side] });
  }
  // 二重形態の状態変化。盤面位置・攻撃済み・ダメージ・付与・強化は維持し、
  // 基礎値の差分だけを現在値へ反映する。召喚時効果は再発動しない。
  _applyFormPhase(unit, side, nextPhase) {
    const card = this._card(side, unit.cardId, unit.level ?? 1);
    if (!card.dualForm) { unit.formPhase = nextPhase; return; }
    const prev = card.dualForm[unit.formPhase ?? 'day'];
    const next = card.dualForm[nextPhase];
    const dAtk = next.atk - prev.atk, dHp = next.hp - prev.hp;
    unit.atk = Math.max(0, unit.atk + dAtk);
    unit.maxHp = Math.max(1, unit.maxHp + dHp);
    unit.hp += dHp; // 受けたダメージを維持（0以下なら破壊解決へ）
    unit.formPhase = nextPhase;
    this._emit('unit_transformed', { side, uid: unit.uid,
      cardId: unit.cardId, phase: nextPhase, atk: unit.atk, hp: unit.hp,
      maxHp: unit.maxHp });
  }
  // 昼夜変更。同じ昼夜の指定は切替として扱わず、カウンターも戻さない。
  // 実際に切り替わった任意変更は自然切替までの残りラウンドを2に戻す。
  _setDayNight(nextPhase, source, { natural = false } = {}) {
    if (!this.dayNightEnabled || this.winner !== null) return false;
    if (!['day', 'night'].includes(nextPhase))
      throw new Error(`bad dayNight phase: ${nextPhase}`);
    const prev = this.moon.phase;
    if (prev === nextPhase) {
      this._emit('day_night_unchanged', { phase: nextPhase, source,
        roundsUntilSwitch: this.moon.roundsUntilSwitch });
      return false;
    }
    this._trackEffect('dayNightChange');
    this.moon.phase = nextPhase;
    this.moon.roundsUntilSwitch = MOONSHADOW_SYSTEM.naturalSwitchRounds;
    this._emit('day_night_changed', { side: this.current, from: prev,
      phase: nextPhase, source, natural,
      roundsUntilSwitch: this.moon.roundsUntilSwitch });
    for (let sd = 0; sd < 2; sd++)
      for (const u of [...this.board[sd]]) this._applyFormPhase(u, sd, nextPhase);
    this._countNightTurn(this.current);
    // 昼夜切替反応（月影を操る魔女）。ターン陣営→非ターン陣営、盤面順。
    for (const sd of [this.current, this._other(this.current)]) {
      for (const u of [...this.board[sd]]) {
        if (!this._unit(sd, u.uid) || u.hp <= 0) continue;
        const card = this._card(sd, u.cardId, u.level ?? 1);
        for (const e of card.effects) {
          if (e.trigger !== 'onDayNightChange') continue;
          this._applyEffect(sd, e, null, u);
          if (this.winner !== null) return true;
        }
      }
    }
    this._resolveDeaths();
    return true;
  }
  _toggleDayNightNatural() {
    return this._setDayNight(
      this.moon.phase === 'day' ? 'night' : 'day', 'natural',
      { natural: true });
  }
  _toggleDayNight(source) {
    return this._setDayNight(
      this.moon.phase === 'day' ? 'night' : 'day', source);
  }
  _gainBloodCrystal(side, amount, source) {
    if (!this.dayNightEnabled) return false;
    const m = this.moon;
    if (m.bloodCrystal[side] === null || amount <= 0) return false;
    const cap = this.leaders[side]?.bloodCrystal?.gainPerTurnCap ??
      MOONSHADOW_SYSTEM.bloodCrystal.gainPerTurnCap;
    const room = Math.min(m.bloodCrystalMax[side] - m.bloodCrystal[side],
      cap - m.bloodCrystalGained[side]);
    const gained = Math.min(amount, Math.max(0, room));
    if (gained <= 0) return false;
    m.bloodCrystal[side] += gained;
    m.bloodCrystalGained[side] += gained;
    this._emit('blood_crystal_gain', { side, amount: gained,
      bloodCrystal: m.bloodCrystal[side],
      maxBloodCrystal: m.bloodCrystalMax[side], source });
    return true;
  }
  _spendBloodCrystal(side, amount, source) {
    const m = this.moon;
    if (m.bloodCrystal[side] === null || m.bloodCrystal[side] < amount)
      return false;
    m.bloodCrystal[side] -= amount;
    this._emit('blood_crystal_spend', { side, amount,
      bloodCrystal: m.bloodCrystal[side], source });
    return true;
  }
  _recalcSelfHarmBonus(side) {
    for (const u of this.board[side]) {
      const card = CARD_MAP[u.cardId];
      if (!card?.selfHarmAtkBonus) continue;
      const want = card.selfHarmAtkBonus * this.moon.selfHarmCount[side];
      const delta = want - (u.dynamicAtkBonus ?? 0);
      if (!delta) continue;
      u.atk = Math.max(0, u.atk + delta);
      u.dynamicAtkBonus = want;
      this._emit('buff', { side, uid: u.uid, cardId: u.cardId,
        atk: u.atk, hp: u.hp, amountAtk: delta, amountHp: 0,
        source: 'self-harm-count' });
    }
  }
  // Phase 54 ロゼリア通常パッシブ「昼夜の境界」: 自分のターン終了時、
  // 昼はリーダーHP1回復、夜はランダムな敵フォロワー1体に1ダメージ
  // （不在時は不発）。解決順はフォロワー・リーダー付与のターン終了時
  // 効果の後、自然昼夜切替の前で、その時点の昼夜で判定する。
  _roseliaTurnEndPassive(side) {
    if (this.winner !== null || !this.dayNightEnabled) return;
    if (this.leaders[side]?.passive?.effect !== 'roseliaDayNightBoundary')
      return;
    this._trackEffect('leaderPassive');
    if (this.moon.phase === 'day') {
      this._emit('leader_passive_trigger', { side,
        passive: 'roseliaDayNightBoundary', phase: 'day', amount: 1 });
      this._healLeader(side, 1, 'leader-passive');
      return;
    }
    const enemy = this._other(side);
    const targets = this.board[enemy].filter(u => u.hp > 0);
    if (!targets.length) {
      this._emit('effect_fizzle', { side,
        effect: 'roseliaDayNightBoundary', reason: 'no_target' });
      return;
    }
    const target = targets[this.rng.randbelow(targets.length)];
    this._emit('leader_passive_trigger', { side,
      passive: 'roseliaDayNightBoundary', phase: 'night', amount: 1,
      targetUid: target.uid, targetCardId: target.cardId });
    target.hp -= 1;
    this._emit('damage', { side: enemy, uid: target.uid,
      cardId: target.cardId, amount: 1, hp: target.hp,
      sourceCardId: null, source: 'leader-passive' });
    this._resolveDeaths();
  }
  // Phase 54 ロゼリア覚醒パッシブ「血の渇望」: 自傷のたびランダムな
  // 敵フォロワー1体に1ダメージ（1ターン1回、不在時は不発で回数も
  // 消費しない）。自傷を起こした効果の反応解決後に判定する。
  _roseliaBloodThirst(side) {
    if (this.winner !== null || !this.dayNightEnabled) return;
    if (this.leaders[side]?.passive?.effect !== 'roseliaAwakenedPassives')
      return;
    if (this.moon.bloodThirstUsedTurn[side] === this.playerTurns) return;
    const enemy = this._other(side);
    const targets = this.board[enemy].filter(u => u.hp > 0);
    if (!targets.length) return;
    this.moon.bloodThirstUsedTurn[side] = this.playerTurns;
    this._trackEffect('leaderPassive');
    const target = targets[this.rng.randbelow(targets.length)];
    this._emit('leader_passive_trigger', { side,
      passive: 'bloodThirst', amount: 1,
      targetUid: target.uid, targetCardId: target.cardId });
    target.hp -= 1;
    this._emit('damage', { side: enemy, uid: target.uid,
      cardId: target.cardId, amount: 1, hp: target.hp,
      sourceCardId: null, source: 'leader-passive' });
  }
  // Phase 54 ロゼリア覚醒パッシブ「月下の支配」: 夜の間、自分のターンに
  // 最初に召喚したフォロワーへ疾走を付与する（1ターン1体まで）。
  // 手札召喚・トークン生成・再召喚・生成コピー・コピー召喚・人形合成を
  // 含む全召喚経路で判定する。相手ターン中の召喚は対象外とし、
  // 覚醒したターンに既に召喚済みでも、その後の最初の召喚が対象になる。
  _registerSummon(side, unit) {
    if (!unit || this.phase !== 'battle' || side !== this.current) return;
    if (!this.dayNightEnabled) return;
    const passiveEffect = this.leaders[side]?.passive?.effect;
    // Phase 55 リーダー・ロゼリア「二つの血統」: 自分のターン中、最初に
    // 召喚した味方フォロワーを昼+0/+1／夜+1/+0（各ターン1回まで。
    // 途中で昼夜を切り替えても再発動しない）。全召喚経路で判定する。
    if (passiveEffect === 'roseliaTwoBloodlines' &&
        this.moon.twoBloodlinesUsedTurn[side] !== this.playerTurns) {
      this.moon.twoBloodlinesUsedTurn[side] = this.playerTurns;
      const night = this.moon.phase === 'night';
      const dAtk = night ? 1 : 0, dHp = night ? 0 : 1;
      unit.atk += dAtk; unit.hp += dHp; unit.maxHp += dHp;
      this._trackEffect('leaderPassive');
      this._emit('leader_passive_trigger', { side,
        passive: 'twoBloodlines', phase: this.moon.phase,
        uid: unit.uid, cardId: unit.cardId,
        amountAtk: dAtk, amountHp: dHp });
      this._emit('buff', { side, uid: unit.uid, cardId: unit.cardId,
        atk: unit.atk, hp: unit.hp, amountAtk: dAtk, amountHp: dHp,
        source: 'leader-passive' });
    }
    // Phase 54 ロゼリア覚醒パッシブ「月下の支配」（ボス専用）
    if (this.moon.phase !== 'night') return;
    if (passiveEffect !== 'roseliaAwakenedPassives') return;
    if (this.moon.moonRuleUsedTurn[side] === this.playerTurns) return;
    this.moon.moonRuleUsedTurn[side] = this.playerTurns;
    this._trackEffect('leaderPassive');
    this._emit('leader_passive_trigger', { side, passive: 'moonRule',
      uid: unit.uid, cardId: unit.cardId, keyword: 'rush' });
    this._grantKeyword(side, unit, 'rush', 'leader-passive');
  }
  // 自傷: 自分のカード・能力による自分のリーダーへのダメージのみ。
  // 回数と累計ダメージを分けて管理し、血晶・反応・リーダー付与を解決する。
  _damageSelfLeader(side, amount, sourceCardId = null) {
    if (amount <= 0 || this.winner !== null) return;
    this.hp[side] -= amount;
    this._emit('damage_leader', { side, amount, hp: this.hp[side],
      sourceCardId, selfHarm: !!this.dayNightEnabled });
    if (!this.dayNightEnabled) return;
    this._trackEffect('selfHarm');
    this.moon.selfHarmCount[side] += 1;
    this.moon.selfHarmDamage[side] += amount;
    this._emit('self_harm', { side, amount,
      selfHarmCount: this.moon.selfHarmCount[side],
      selfHarmDamage: this.moon.selfHarmDamage[side], sourceCardId });
    this._gainBloodCrystal(side, 1, 'self-harm');
    this._recalcSelfHarmBonus(side);
    // フォロワー反応（盤面順）。解決途中で離場した個体は発動しない。
    for (const u of [...this.board[side]]) {
      if (this.winner !== null) return;
      if (!this._unit(side, u.uid) || u.hp <= 0) continue;
      const card = this._card(side, u.cardId, u.level ?? 1);
      for (const e of card.effects)
        if (e.trigger === 'onSelfHarm')
          this._applyEffect(side, e, null, u);
    }
    // 血の契約（リーダー付与）反応。付与順に解決し、無限ループは
    // 効果連鎖上限（_trackEffect）で停止する。
    for (const aura of [...this.leaderAuras[side]]) {
      if (this.winner !== null) return;
      if (aura.kind === 'primalBloodContract') {
        this._trackEffect('leaderAura');
        const enemy = this._other(side);
        this._emit('leader_aura_trigger', { side, auraId: aura.id,
          sourceCardId: aura.sourceCardId, kind: aura.kind, amount: 1 });
        this.hp[enemy] -= 1;
        this._emit('damage_leader', { side: enemy, amount: 1,
          hp: this.hp[enemy], sourceCardId: aura.sourceCardId });
      } else if (aura.kind === 'bloodCalamity') {
        this._trackEffect('leaderAura');
        const enemy = this._other(side);
        this._emit('leader_aura_trigger', { side, auraId: aura.id,
          sourceCardId: aura.sourceCardId, kind: aura.kind, amount });
        // 暫定: 敵フォロワーの召喚順に1ダメージずつ割り振る
        let remaining = amount;
        const targets = [...this.board[enemy]]
          .sort((a, b) => (a.seq ?? a.uid) - (b.seq ?? b.uid));
        while (remaining > 0) {
          const alive = targets.filter(u => u.hp > 0 &&
            this._unit(enemy, u.uid));
          if (!alive.length) break;
          const u = alive[0];
          const dealt = Math.min(remaining, u.hp);
          u.hp -= dealt; remaining -= dealt;
          this._emit('damage', { side: enemy, uid: u.uid,
            cardId: u.cardId, amount: dealt, hp: u.hp,
            sourceCardId: aura.sourceCardId });
        }
        if (remaining > 0) {
          this.hp[enemy] -= remaining;
          this._emit('damage_leader', { side: enemy, amount: remaining,
            hp: this.hp[enemy], sourceCardId: aura.sourceCardId });
        }
      }
    }
    // Phase 54「血の渇望」（覚醒後のみ。通常形態の自傷で覚醒条件を
    // 満たしても、この自傷では発動しない）
    this._roseliaBloodThirst(side);
    this._resolveDeaths();
  }
  // 吸血: 実際に与えたダメージ分だけ回復（過剰分は含まない）。
  _applyLifesteal(side, unit, dealt) {
    // Phase 55: 吸血は共通キーワード（回復は昼夜システム外でも働く。
    // 血晶獲得はゲージ保持者のみ _gainBloodCrystal 側で判定する）
    if (dealt <= 0) return;
    if (!this.hasKeyword(side, unit, 'lifesteal')) return;
    this._trackEffect('lifesteal');
    this._emit('lifesteal', { side, uid: unit.uid, cardId: unit.cardId,
      amount: dealt });
    this._healLeader(side, dealt, 'lifesteal', unit.cardId);
    this._gainBloodCrystal(side, 1, 'lifesteal');
  }
  // 生成コピー召喚（王都の使用人・紅月のコウモリ等）。登場時効果は発動しない。
  _summonCardCopy(side, cardId, source) {
    this._trackEffect('summonCardCopy');
    if (this.board[side].length >= LIMITS.maxBoard) {
      this._emit('effect_fizzle', { side, effect: 'summonCardCopy',
        cardId, source, reason: 'board_full' });
      return null;
    }
    const unit = this._makeUnit(side, cardId,
      { token: !!CARD_MAP[cardId].token, deckOrigin: false, generated: true,
        source });
    this.board[side].push(unit);
    this._registerSummon(side, unit);
    if (side === this.current && this.phase === 'battle')
      this.turnStats[side].summons += 1;
    this.ledger.generated.push({ uid: unit.uid, cardId, side, source,
      turn: this.playerTurns });
    this._emit('summon', { side, uid: unit.uid, cardId,
      token: !!CARD_MAP[cardId].token, source });
    return unit;
  }
  _spellDamageBonus(side, sourceCardId) {
    // 炎の魔法陣: スペル／詠唱発動のダメージのみ増幅（暫定仕様）
    if (!sourceCardId || CARD_MAP[sourceCardId]?.kind !== 'spell') return 0;
    return this.magic[side].circles
      .filter(c => c.circleId === 'flame')
      .reduce((sum, c) => sum + c.level, 0);
  }
  // Phase 25: 実際のダメージ解決時のみ発動イベントを記録（合法手判定では出さない）
  _applySpellDamageBonus(side, sourceCardId) {
    const bonus = this._spellDamageBonus(side, sourceCardId);
    if (bonus > 0)
      this._emit('magic_circle_trigger', { side, circleId: 'flame',
        level: bonus, amount: bonus, sourceCardId });
    return bonus;
  }
  // スペル使用後の実際の連鎖数（追加連鎖含む）。合法手判定用。
  _chainAfterSpell(side) {
    const m = this.magic[side];
    let chain = m.chain + 1;
    // Phase 22 世界法則「尽きない探求」: 自分のターン中、最初のスペルで連鎖+1
    if (!m.firstSpellDone && side === 0 && this.current === side &&
        this.law === 'endless-quest') chain += 1;
    if (!m.firstSpellDone)
      for (const u of this.board[side]) {
        const c = this._card(side, u.cardId, u.level ?? 1);
        for (const e of c.effects)
          if (e.effect === 'extraChainFirst') chain += e.value;
      }
    return chain;
  }
  _registerSpellUse(side, cardId) {
    // スペル使用（詠唱は開始時）の共通加算。連鎖は使用中スペルを含む。
    const m = this.magic[side];
    const first = !m.firstSpellDone;
    m.spellsThisTurn += 1;
    this.turnStats[side].spells += 1;
    m.chain += 1;
    if (first && side === 0 && this.current === side &&
        this.law === 'endless-quest') {
      // Phase 22 世界法則「尽きない探求」（1ターン1回。全リーダー対象）
      m.chain += 1;
      this._emit('law_trigger', { side, law: this.law, chain: m.chain,
        cardId });
    }
    if (first) {
      // 連鎖を紡ぐ魔女: 追加連鎖（スペル使用数には数えない）
      for (const u of this.board[side]) {
        const c = this._card(side, u.cardId, u.level ?? 1);
        for (const e of c.effects)
          if (e.effect === 'extraChainFirst') {
            m.chain += e.value;
            this._emit('magic_chain_extra', { side, amount: e.value,
              chain: m.chain, sourceCardId: u.cardId });
          }
      }
    }
    m.firstSpellDone = true;
    m.lastSpell = { cardId, cost: CARD_MAP[cardId]?.cost ?? 0,
      turn: this.playerTurns };
    this._emit('magic_chain', { side, chain: m.chain,
      spellsThisTurn: m.spellsThisTurn, cardId });
    // パッシブ「魔導の探求」
    if (this.leaders[side].passive?.effect === 'gainMagic')
      this._gainMagic(side, this.leaders[side].passive.value ?? 1, 'passive');
    // 魔法陣（知識・増幅）: 毎ターン最初のスペル使用時。
    // Phase 43: 2つ展開時は両方発動する（設置順）。
    if (first) {
      for (const c of [...m.circles]) {
        if (c.circleId === 'knowledge') {
          this._emit('magic_circle_trigger', { side, circleId: 'knowledge',
            level: c.level });
          this._drawN(side, c.level, 'magic-circle');
          // Phase 17: 知識の魔法陣のドローで山札切れ敗北が確定したら、
          // 以降の効果（使用中スペル含む）を解決しない。
          this._resolve();
          if (this.winner !== null) return m.chain;
        } else if (c.circleId === 'amplification') {
          this._emit('magic_circle_trigger', { side, circleId: 'amplification',
            level: c.level });
          this._gainMagic(side, c.level, 'magic-circle');
        }
      }
    }
    // 永遠の魔導書: 3回使用するたびドロー
    if (m.spellsThisTurn % 3 === 0)
      for (const aura of this.leaderAuras[side])
        if (aura.kind === 'drawEvery3Spells') {
          this._trackEffect('leaderAura');
          this._emit('leader_aura_trigger', { side, auraId: aura.id,
            sourceCardId: aura.sourceCardId, kind: aura.kind,
            spellsThisTurn: m.spellsThisTurn });
          this._drawN(side, aura.value ?? 1, 'leaderAura');
          this._resolve();
          if (this.winner !== null) return m.chain;
        }
    return m.chain;
  }
  // Phase 43: 魔法陣は最大2つまで展開できる（同種の重複展開は不可）。
  // 空きがあれば追加、満杯なら replaceIndex で選んだ既存魔法陣と
  // 入れ替える（Lv1から）。同種を再設置した場合はその魔法陣をLv1へ戻す。
  _setCircle(side, circleId, source, replaceIndex = null) {
    const m = this.magic[side];
    const same = m.circles.findIndex(c => c.circleId === circleId);
    let prev = null, index;
    if (same >= 0) {
      index = same; prev = { ...m.circles[same] };
      m.circles[same] = { circleId, level: 1 };
    } else if (m.circles.length < MAGIC_SYSTEM.circleSlots) {
      index = m.circles.length;
      m.circles.push({ circleId, level: 1 });
    } else {
      index = replaceIndex ?? 0;
      prev = { ...m.circles[index] };
      m.circles[index] = { circleId, level: 1 };
    }
    this._emit('magic_circle_installed', { side, circleId, level: 1,
      index, prevCircleId: prev?.circleId ?? null, source });
    return true;
  }
  // Phase 43: 「魔法陣をLv2にする」効果は全て「魔法陣1つをLv+1」に読み替え。
  // 2つある場合は circleIndex で選択（未指定時は強化可能な先頭）。
  _enhanceCircle(side, source, circleIndex = null) {
    const m = this.magic[side];
    let index = circleIndex;
    if (index === null || index === undefined ||
        !m.circles[index] ||
        m.circles[index].level >= MAGIC_SYSTEM.circleMaxLevel)
      index = m.circles.findIndex(c => c.level < MAGIC_SYSTEM.circleMaxLevel);
    if (index < 0) {
      this._emit('effect_fizzle', { side, effect: 'enhanceCircle',
        source, reason: m.circles.length ? 'max_level' : 'no_circle' });
      return false;
    }
    m.circles[index].level += 1;
    this._emit('magic_circle_enhanced', { side,
      circleId: m.circles[index].circleId, index,
      level: m.circles[index].level, source });
    return true;
  }
  _destroyCircle(side, source, circleIndex = null) {
    const m = this.magic[side];
    if (!m.circles.length) return false;
    // 対象未指定（禁忌の解呪等）は最もLvの高い魔法陣を破壊する
    // （同Lvは先に設置したもの）。選択仕様は判断待ち。
    let index = circleIndex;
    if (index === null || index === undefined || !m.circles[index]) {
      index = 0;
      m.circles.forEach((c, i) => {
        if (c.level > m.circles[index].level) index = i;
      });
    }
    const [removed] = m.circles.splice(index, 1);
    this._emit('magic_circle_destroyed', { side,
      circleId: removed.circleId, level: removed.level, index, source,
      respawnPending: false });
    // Phase 32: 敵初期魔法陣も破壊されたらその戦闘では再設置しない。
    // プレイヤー側の再設置（技能による新規設置）は従来どおり可能。
    m.circleRespawnPending = false;
    return true;
  }
  _chantStart(side, card, level, generated, chainAtStart) {
    let turns = card.chantTurns;
    if (card.chantChainDiscount &&
        chainAtStart >= card.chantChainDiscount.threshold)
      turns = card.chantChainDiscount.turns;
    const entry = { uid: this.nextUid++, cardId: card.cardId, level,
      generated: !!generated, remaining: turns, order: this.nextChantOrder++,
      chainAtStart };
    this.magic[side].chanting.push(entry);
    this._emit('chant_start', { side, uid: entry.uid, cardId: card.cardId,
      remaining: turns, chainAtStart });
    return entry;
  }
  _chantToGraveyard(side, entry) {
    this.graveyard[side].push(entry.cardId);
    this.graveyardInstances[side].push({ uid: entry.uid,
      cardId: entry.cardId, order: this.nextGraveOrder++,
      level: entry.level, generated: entry.generated });
  }
  _resolveChant(side, entry) {
    // 連鎖条件は開始時、魔法陣増幅は発動時。連鎖・魔力は再加算しない。
    const card = this._card(side, entry.cardId, entry.level ?? 1);
    this._emit('chant_resolve', { side, uid: entry.uid,
      cardId: entry.cardId, chainAtStart: entry.chainAtStart });
    const prevContext = this._chainContext;
    this._chainContext = entry.chainAtStart;
    try {
      for (const e of card.effects) {
        if (e.trigger !== 'onChant') continue;
        if (this.winner !== null) break; // 終了確定後は後続効果を発動しない
        this._applyEffect(side, e, null, null, entry.cardId);
        this._resolve(); // 各詠唱効果の解決後に勝敗判定
      }
    } finally { this._chainContext = prevContext; }
    // Phase 31 繰り返し詠唱: 発動後に元の詠唱時間へ戻り同じ枠で再開する。
    // 再発動コスト・魔力・連鎖加算なし。取消（_cancelChantEntry）でループ終了。
    // 勝敗確定時は再開せず墓地へ送り保存則を維持する。
    const repeat = !!card.chantRepeat && this.winner === null;
    if (repeat) {
      entry.remaining = card.chantTurns;
      this.magic[side].chanting.push(entry);
      this._emit('chant_restart', { side, uid: entry.uid,
        cardId: entry.cardId, remaining: entry.remaining });
    } else this._chantToGraveyard(side, entry);
    if (this.winner !== null) return;
    // 星詠みの預言者
    for (const u of [...this.board[side]]) {
      if (!this._unit(side, u.uid)) continue;
      const c = this._card(side, u.cardId, u.level ?? 1);
      for (const e of c.effects) {
        if (e.effect !== 'chantResolveDrawBuff') continue;
        this._trackEffect(e.effect);
        this._drawN(side, e.value, 'effect');
        this._resolve();
        if (this.winner !== null) return;
        u.atk += e.value2; u.hp += e.value2; u.maxHp += e.value2;
        this._emit('buff', { side, uid: u.uid, cardId: u.cardId,
          atk: u.atk, hp: u.hp, amountAtk: e.value2, amountHp: e.value2,
          source: 'chantResolve' });
      }
    }
    this._resolveDeaths();
  }
  _triggerAllChants(side, source) {
    // 開始順に即時発動（発動中に増えた詠唱も開始順で続けて発動）。
    // Phase 24: protectedFromOwnerInstant の詠唱は所有者自身の即時発動対象外。
    let guard = 0;
    const triggeredUids = new Set(); // Phase31 繰り返し詠唱の同一呼出し内再発動防止
    while (this.winner === null) {
      const eligible = this.magic[side].chanting
        .filter(x => !x.protectedFromOwnerInstant && !triggeredUids.has(x.uid));
      if (!eligible.length) break;
      if (++guard > 50) throw new Error('chant trigger loop');
      const entry = [...eligible].sort((a, b) => a.order - b.order)[0];
      triggeredUids.add(entry.uid);
      this.magic[side].chanting =
        this.magic[side].chanting.filter(x => x.uid !== entry.uid);
      this._emit('chant_triggered', { side, uid: entry.uid,
        cardId: entry.cardId, source });
      this._resolveChant(side, entry);
    }
  }
  _reduceChantEntry(side, entry, amount, source) {
    // Phase 24: protectedFromOwnerShorten の詠唱は所有者自身の短縮対象外。
    // 相手の遅延・取消（妨害）は従来どおり可能。
    if (entry.protectedFromOwnerShorten) {
      this._emit('effect_fizzle', { side, effect: 'reduceChant',
        reason: 'protected_from_owner', cardId: entry.cardId, source });
      return false;
    }
    entry.remaining -= amount;
    this._emit('chant_count_changed', { side, uid: entry.uid,
      cardId: entry.cardId, remaining: entry.remaining, source });
    if (entry.remaining <= 0) {
      this.magic[side].chanting =
        this.magic[side].chanting.filter(x => x.uid !== entry.uid);
      this._resolveChant(side, entry);
    }
  }
  _cancelChantEntry(side, entry, source) {
    this.magic[side].chanting =
      this.magic[side].chanting.filter(x => x.uid !== entry.uid);
    this._emit('chant_cancelled', { side, uid: entry.uid,
      cardId: entry.cardId, source });
    this._chantToGraveyard(side, entry); // マナは返還しない
  }
  _turnStartChants(side) {
    // 自ターン開始時にカウント-1、0で開始順に即時発動
    const entries = [...this.magic[side].chanting]
      .sort((a, b) => a.order - b.order);
    const due = [];
    for (const entry of entries) {
      entry.remaining -= 1;
      this._emit('chant_count_changed', { side, uid: entry.uid,
        cardId: entry.cardId, remaining: entry.remaining,
        source: 'turn-start' });
      if (entry.remaining <= 0) due.push(entry);
    }
    for (const entry of due) {
      if (this.winner !== null) return;
      if (!this.magic[side].chanting.some(x => x.uid === entry.uid)) continue;
      this.magic[side].chanting =
        this.magic[side].chanting.filter(x => x.uid !== entry.uid);
      this._resolveChant(side, entry);
    }
  }

  announcements() {
    this._ensureState();
    const out = [];
    // 人形合成の予告（敵盤面の小型人形が2体以上なら次の敵ターン開始時に合成）
    if (this.fusionSide !== null && this.fusionSide !== undefined &&
        this.winner === null && this.phase === 'battle') {
      const dolls = this.board[this.fusionSide].filter(u => u.cardId === 'toy_t01').length;
      if (dolls >= 2 && this.current !== this.fusionSide)
        out.push({ kind: 'doll-fusion', side: this.fusionSide,
          text: '予告：敵のターン開始時に人形合成が発動し、小型人形2体が合体人形（3/3・即時攻撃）になる' });
    }
    const bs = this.bossState;
    if (bs && this.winner === null) {
      const s = bs.side;
      if (bs.kind === 'mid') {
        const next = (Math.floor(this.ownTurns[s] / 4) + 1) * 4; // 仮調整: 召喚間隔4ターン
        out.push({ kind: 'boss-summon', side: s, turn: next,
          text: `予告：ぬいぐるみの守護者は自身の${next}ターン開始時に小型ぬいぐるみ1体を生成する` });
      } else {
        const bossDef = this.boss ?? {};
        const reviveTurns = bossDef.reviveTurns ?? [4, 8, 12];
        const reviveMaxCount = bossDef.reviveMaxCount ?? 3;
        const reviveMaxCost = bossDef.reviveMaxCost ?? 3;
        const awakeningName = bossDef.awakeningName ?? '忘れられたお友達（仮）';
        const summonCount = bossDef.awakeningSummonCount ?? 3;
        const buffAtk = bossDef.awakeningBuffAtk ?? 1;
        const buffHp = bossDef.awakeningBuffHp ?? 2;
        const threshold = bossDef.awakeningThresholdHp ??
          Math.floor(this.maxHp[s] / 2);
        const awakenedHpText = bossDef.awakenedMaxHp
          ? `HP${bossDef.awakenedMaxHp}となり、` : '';
        if (bs.reviveAttempts < reviveMaxCount) {
          const next = reviveTurns.find(t => t > this.ownTurns[s]) ??
            reviveTurns[bs.reviveAttempts];
          if (next !== undefined)
            out.push({ kind: 'boss-repair', side: s, turn: next,
              text: `予告：最終ボスは自身の${next}ターン開始時に墓地のコスト${reviveMaxCost}以下のユニット1体を再召喚する（残り${reviveMaxCount - bs.reviveAttempts}回）` });
        }
        if (bs.awakeningReserved)
          out.push({ kind: 'boss-awakening-reserved', side: s,
            text: `覚醒予告：「${awakeningName}」が予約済み。次の自身ターン開始時に${awakenedHpText}小型ぬいぐるみを最大${summonCount}体召喚し、味方ユニット全体+${buffAtk}/+${buffHp}` });
        else if (!bs.awakeningUsed)
          out.push({ kind: 'boss-awakening-warning', side: s,
            text: `予告：HPが${threshold}以下になると、次の自身ターン開始時に覚醒「${awakeningName}」：${awakenedHpText}小型ぬいぐるみを最大${summonCount}体召喚し、味方ユニット全体+${buffAtk}/+${buffHp}（1回だけ）` });
      }
    }
    return out;
  }

  // ---------- mulligan / battle start ----------
  mulligan(indices = []) {
    return this._withChain(() => this._mulligan(indices));
  }
  _mulligan(indices = []) {
    this._ensureState();
    if (this.phase !== 'mulligan' || this.mulliganDone) throw new Error('mulligan already done');
    if (!Array.isArray(indices)) throw new Error('mulligan indices must be an array');
    const uniq = new Set(indices);
    if (uniq.size !== indices.length) throw new Error('duplicate mulligan index');
    for (const i of indices)
      if (!Number.isInteger(i) || i < 0 || i >= this.hand[0].length)
        throw new Error(`bad mulligan index ${i}`);
    const isolated = indices.map(i => [this.hand[0][i], this.handCardLevels[0][i] ?? 1,
      this.handGenerated[0][i] ?? false]);
    this.hand[0] = this.hand[0].filter((_, i) => !uniq.has(i));
    this.handCardLevels[0] = this.handCardLevels[0].filter((_, i) => !uniq.has(i));
    this.handGenerated[0] = this.handGenerated[0].filter((_, i) => !uniq.has(i));
    for (let k = 0; k < isolated.length; k++) {
      if (this.deck[0].length === 0) break;
      this.hand[0].push(this.deck[0].pop());
      this.handCardLevels[0].push(this.deckCardLevels[0].pop() ?? 1);
      this.handGenerated[0].push(this.deckGenerated[0].pop() ?? false);
    }
    // Phase 09.1: 練習戦闘の固定ドロー用（mulliganShuffle:false）では
    // 交換カードを山札の底へ戻し、以降のドロー順を固定する。
    // 既定は従来どおり山札へ戻してシャッフルする。
    for (const [id, lv, gen] of isolated) {
      if (this.config.mulliganShuffle === false) {
        this.deck[0].unshift(id); this.deckCardLevels[0].unshift(lv);
        this.deckGenerated[0].unshift(gen);
      } else {
        this.deck[0].push(id); this.deckCardLevels[0].push(lv);
        this.deckGenerated[0].push(gen);
      }
    }
    if (this.config.mulliganShuffle !== false) {
      const paired = this.deck[0].map((id, i) =>
        [id, this.deckCardLevels[0][i], this.deckGenerated[0][i]]);
      this.rng.shuffle(paired);
      this.deck[0] = paired.map(x => x[0]);
      this.deckCardLevels[0] = paired.map(x => x[1]);
      this.deckGenerated[0] = paired.map(x => x[2]);
    }
    this.mulliganDone = true;
    this._emit('mulligan', { side: 0, count: isolated.length });
    // 戦闘開始処理（順序はファイル冒頭コメント参照）。開始トークンは召喚酔いあり
    // （summonedTurn=1: 先攻初ターンには攻撃できず、後攻側は自分の初ターンから攻撃できる）。
    for (let s = 0; s < 2; s++) {
      const passive = this.leaders[s].passive;
      if (passive && !this.passiveDone[s]) {
        this.passiveDone[s] = true;
        if (passive.effect === 'healLeader') this._healLeader(s, passive.value, 'passive');
        else if (passive.effect === 'summonToken')
          this._summonTokensStart(s, passive.tokenId, passive.value ?? 1, 'leader-passive');
      }
    }
    if (this._hasBlessing('secret-toy-box'))
      this._summonTokensStart(0, 'toy_t01', 1, 'blessing:secret-toy-box');
    if (this._hasCurse('heavy-toy-box'))
      this._summonTokensStart(0, 'toy_t01', 1, 'curse:heavy-toy-box');
    this._installEnemyAbility();
    if (this.bossState && !this.bossState.startSummonDone) {
      this.bossState.startSummonDone = true;
      const tokenId = this.bossState.kind === 'mid' ? 'toy_t02' : 'toy_t01';
      this._summonTokensStart(this.bossState.side, tokenId, 1, 'boss-start');
    }
    if (this._hasCurse('endless-cleanup')) {
      this.hp[0] -= 2;
      this._emit('run_effect', { side: 0, effect: 'endless-cleanup', amount: -2, hp: this.hp[0] });
    }
    this._maybeReserveBossAwakening();
    this._maybeEnemyAwakening();
    this.phase = 'battle';
    this._checkEnd();
    if (this.winner === null) this._startTurn(this.firstPlayer, { initial: true });
    return this;
  }
  // Phase 21 敵固有能力の開始時設置（生成詠唱。保存則は generated で除外）
  _installEnemyAbility() {
    this._ensureState();
    const ab = this.enemyAbility;
    if (!ab || this.enemyAbilityState?.installed) return null;
    this.enemyAbilityState.installed = true;
    const side = ab.side;
    if (this.magic[side].chanting.length >= MAGIC_SYSTEM.chantSlots) return null;
    const card = CARD_MAP[ab.chantCardId];
    const entry = { uid: this.nextUid++, cardId: ab.chantCardId, level: 1,
      generated: true, remaining: ab.chantTurns,
      order: this.nextChantOrder++, chainAtStart: 0 };
    this.magic[side].chanting.push(entry);
    this.ledger.generated.push({ uid: entry.uid, cardId: ab.chantCardId,
      side, source: `enemy-ability:${ab.abilityId}`, turn: this.playerTurns });
    this._emit('boss_action', { side, action: 'enemy-ability',
      ability: ab.abilityId, cardId: ab.chantCardId,
      remaining: ab.chantTurns });
    this._emit('chant_start', { side, uid: entry.uid,
      cardId: ab.chantCardId, remaining: ab.chantTurns, chainAtStart: 0,
      source: `enemy-ability:${ab.abilityId}` });
    return entry;
  }
  _summonTokensStart(side, tokenId, count, source) {
    for (let i = 0; i < count; i++)
      this._summonToken(side, tokenId, source, { summonedTurn: 1 });
  }

  _startTurn(p, { initial = false } = {}) {
    if (this.winner !== null) return;
    if (this.playerTurns >= LIMITS.maxPlayerTurns) {
      this._finishBattle('draw', 'turn_limit');
      return;
    }
    this.current = p;
    // 人形合成の素材はターン開始時点に存在した小型人形のみ（決定的に盤面順）。
    // ドロー・ボス特殊行動で新たに生まれた小型人形は今回の素材に含めない。
    const fusionMaterials = (this.fusionSide === p)
      ? this.board[p].filter(u => u.cardId === 'toy_t01').map(u => u.uid) : [];
    this.playerTurns += 1;
    this.ownTurns[p] += 1;
    this.maxMana[p] = Math.min(LIMITS.maxMana, this.ownTurns[p]);
    this.mana[p] = this.maxMana[p];
    // 呪い「壊れたぜんまい」: side0の初ターンのみ使用可能マナ-1（最低0）
    if (p === 0 && this.ownTurns[0] === 1 && this._hasCurse('broken-windup')) {
      this.mana[0] = Math.max(0, this.mana[0] - 1);
      this._emit('run_effect', { side: 0, effect: 'broken-windup', mana: this.mana[0] });
    }
    this.skillUsed[p] = false;
    if (this.dayNightEnabled) this.moon.bloodCrystalGained[p] = 0;
    this.turnStats[p] = { summons: 0, spells: 0 };
    this.magic[p].chain = 0;
    this.magic[p].spellsThisTurn = 0;
    this.magic[p].firstSpellDone = false;
    this.magic[p].lastSpell = null;
    this.effectUses = [{}, {}]; // ターン回数制限は各プレイヤーターンでリセット
    for (const u of this.board[p]) u.attacked = false;
    this._emit('turn_start', { side: p, playerTurns: this.playerTurns, maxMana: this.maxMana[p],
      announcements: this.announcements() });
    this._countNightTurn(p);
    if (!initial) this._draw(p, 'turn');
    this._resolve();
    if (this.winner !== null) return;
    if (!initial) { this._turnStartChants(p); this._resolve(); }
    if (this.winner !== null) return;
    // Phase 12 時を告げる車掌: 自ターン開始時、通常ドロー後に手札が
    // 閾値（2枚）以下なら追加で1枚引く（重複付与なし・初ターンは通常
    // ドローがないため発動しない）。
    if (!initial) {
      for (const aura of [...this.leaderAuras[p]]) {
        if (aura.kind !== 'drawIfHandLowAtTurnStart') continue;
        if (this.hand[p].length > (aura.threshold ?? 2)) continue;
        this._trackEffect('leaderAura');
        this._emit('leader_aura_trigger', { side: p, auraId: aura.id,
          sourceCardId: aura.sourceCardId, kind: aura.kind,
          handCount: this.hand[p].length,
          destroyedCount: this.destroyedCount[p] });
        this._drawN(p, aura.value ?? 1, 'leaderAura');
        this._resolve();
        if (this.winner !== null) return;
      }
    }
    // Phase 31 魔導の刻印: 自ターン開始時に生成カードを手札へ加える
    // （初ターン含む。手札上限時は生成処理側で不発）。
    for (const aura of [...this.leaderAuras[p]]) {
      if (aura.kind !== 'generateCardAtTurnStart') continue;
      this._trackEffect('leaderAura');
      this._emit('leader_aura_trigger', { side: p, auraId: aura.id,
        sourceCardId: aura.sourceCardId, kind: aura.kind,
        cardId: aura.generateCardId,
        destroyedCount: this.destroyedCount[p] });
      for (let i = 0; i < (aura.value ?? 1); i++)
        this._generateCard(p, aura.generateCardId, aura.sourceCardId);
      if (this.winner !== null) return;
    }
    // Phase 48 原初の血契約: 自ターン開始時に自傷2（初ターン含む）
    if (!initial) {
      for (const aura of [...this.leaderAuras[p]]) {
        if (aura.kind !== 'primalBloodContract') continue;
        this._emit('leader_aura_trigger', { side: p, auraId: aura.id,
          sourceCardId: aura.sourceCardId, kind: aura.kind, amount: 2 });
        this._damageSelfLeader(p, 2, aura.sourceCardId);
        this._resolve();
        if (this.winner !== null) return;
      }
    }
    // Phase 10 継続ダメージ: 相手リーダー付与（dotEnemyLeader）は
    // このターン開始時に、ドロー解決後・ボス特殊行動前に発動する。
    for (const aura of [...this.leaderAuras[this._other(p)]]) {
      if (aura.kind !== 'dotEnemyLeader') continue;
      this._trackEffect('leaderAura');
      this.hp[p] -= aura.value ?? 0;
      this._emit('leader_aura_trigger', { side: this._other(p), auraId: aura.id,
        sourceCardId: aura.sourceCardId, kind: aura.kind, amount: aura.value ?? 0,
        destroyedCount: this.destroyedCount[this._other(p)] });
      this._emit('damage_leader', { side: p, amount: aura.value ?? 0,
        hp: this.hp[p], sourceCardId: aura.sourceCardId });
    }
    this._resolve();
    if (this.winner !== null) return;
    this._bossTurnStart(p);
    this._resolve();
    if (this.winner !== null) return;
    // 人形合成はボス特殊行動（中ボス生成／最終ボス再召喚→覚醒）の後に処理する。
    this._dollFusion(p, fusionMaterials);
    this._resolve();
    if (this.winner !== null) return;
    this._turnStartEffects(p);
    this._resolve();
    // Phase 06.7: ターン開始時点の防壁HPと攻撃可能戦力を記録（膠着判定用）
    this.guardTurnSnapshot[p] = {
      guardHp: this.board[this._other(p)]
        .filter(u => this.hasKeyword(this._other(p), u, 'guard'))
        .reduce((a, u) => a + u.hp, 0),
      readyAtk: this.board[p].filter(u => this.canAttack(u))
        .reduce((a, u) => a + u.atk, 0),
    };
  }
  // Phase 04.2 人形合成（敵専用・1ターン最大1回）。
  // ターン開始時点の小型人形2体を除外し、合体人形（toy_t03、3/3・即時攻撃）を
  // 1体召喚する。除外は破壊扱いにせず、破壊時効果・破壊累計・修理ゲージ・
  // 墓地登録は発生しない。素材の強化値・損傷は引き継がない。
  // 素材選択は盤面順の先頭2体で決定的。盤面5体でも合成でき、合成後は4体になる。
  _dollFusion(p, materialUids) {
    if (this.fusionSide !== p || !materialUids || materialUids.length < 2) return null;
    const materials = materialUids
      .map(uid => this._unit(p, uid))
      .filter(u => u && u.cardId === 'toy_t01')
      .slice(0, 2);
    if (materials.length < 2) return null;
    this._trackEffect('dollFusion');
    const materialUidSet = new Set(materials.map(u => u.uid));
    this.board[p] = this.board[p].filter(u => !materialUidSet.has(u.uid));
    for (const u of materials) {
      this.ledger.vanished.push({ uid: u.uid, cardId: u.cardId, side: p,
        reason: 'fusion', turn: this.playerTurns });
      this._emit('token_vanished', { side: p, uid: u.uid, cardId: u.cardId, reason: 'fusion' });
    }
    const unit = this._makeUnit(p, 'toy_t03',
      { token: true, deckOrigin: false, generated: true, source: 'fusion' });
    this.board[p].push(unit);
    this._registerSummon(p, unit);
    this.ledger.generated.push({ uid: unit.uid, cardId: 'toy_t03', side: p,
      source: 'fusion', turn: this.playerTurns });
    this._emit('doll_fusion', { side: p, uid: unit.uid, cardId: 'toy_t03',
      materialUids: materials.map(u => u.uid), ownTurn: this.ownTurns[p] });
    this._emit('summon', { side: p, uid: unit.uid, cardId: 'toy_t03', token: true, source: 'fusion' });
    this._emit('token_generated', { side: p, uid: unit.uid, cardId: 'toy_t03', source: 'fusion' });
    return unit;
  }
  _bossTurnStart(p) {
    const bs = this.bossState;
    if (!bs || bs.side !== p) return;
    const own = this.ownTurns[p];
    if (bs.kind === 'mid') {
      if (own % 4 === 0) {
        this._emit('boss_action', { side: p, action: 'summon', ownTurn: own });
        this._summonToken(p, 'toy_t02', 'boss:mid-summon');
      }
      return;
    }
    // final の同時発動順序（Phase 03.3Hで固定）:
    //   1. 墓地再召喚（自身4・8・12ターン、最大3回）
    //   2. 覚醒「忘れられたお友達」: 小型ぬいぐるみを最大3体召喚
    //      （盤面上限5体。空き枠不足時は召喚可能な数のみ）
    //   3. 召喚完了後、再召喚した個体と召喚した人形を含む
    //      味方ユニット全体に +1/+2
    // 再召喚を先に行うため、覚醒の召喚で盤面が埋まって再召喚が
    // 不発になることはなく、再召喚個体も全体強化を受ける。
    const bossDef = this.boss ?? {};
    const reviveTurns = bossDef.reviveTurns ?? [4, 8, 12];
    if (reviveTurns.includes(own) &&
        bs.reviveAttempts < (bossDef.reviveMaxCount ?? 3)) {
      bs.reviveAttempts += 1;
      this._emit('boss_action', { side: p, action: 'repair', ownTurn: own,
        attempt: bs.reviveAttempts, maxCost: bossDef.reviveMaxCost ?? 3 });
      this._resurrectOldest(p, bossDef.reviveMaxCost ?? 3, 1, 'boss:repair');
    }
    if (bs.awakeningReserved && !bs.awakeningUsed) {
      bs.awakeningReserved = false;
      bs.awakeningUsed = true;
      const beforeHp = this.hp[p], beforeMaxHp = this.maxHp[p];
      if (bossDef.awakenedMaxHp != null) {
        // Phase 40/41 Hard覚醒形態（HP20）: 最大HPと現在HPを覚醒形態値へ切り替える。
        this.maxHp[p] = bossDef.awakenedMaxHp;
        this.hp[p] = bossDef.awakenedMaxHp;
      }
      this._emit('boss_awakening_start',
        { side: p, ability: 'forgotten-friends', ownTurn: own,
          awakeningName: bossDef.awakeningName ?? null,
          hp: this.hp[p], maxHp: this.maxHp[p],
          beforeHp, beforeMaxHp });
      const summoned = [];
      const summonCount = bossDef.awakeningSummonCount ?? 3;
      for (let i = 0; i < summonCount && this.board[p].length < LIMITS.maxBoard; i++) {
        const u = this._summonToken(p, 'toy_t02', 'boss:awakening');
        if (u) summoned.push(u.uid);
      }
      const buffAtk = bossDef.awakeningBuffAtk ?? 1;
      const buffHp = bossDef.awakeningBuffHp ?? 2;
      for (const u of this.board[p]) {
        u.atk += buffAtk; u.hp += buffHp; u.maxHp += buffHp;
      }
      this._emit('boss_awakening', { side: p, ability: 'forgotten-friends',
        awakeningName: bossDef.awakeningName ?? null,
        hp: this.hp[p], maxHp: this.maxHp[p],
        summonedUids: summoned, units: this.board[p].map(u => u.uid),
        amountAtk: buffAtk, amountHp: buffHp });
    }
  }
  // Phase 06.7 D案: 防壁に阻害され進展のないターンを記録する。
  // 防壁HPが減った／防壁が消えた場合はリセット、攻撃可能戦力がない
  // ターンは数えない。補正はAI側で上限付きで使う。
  _updateGuardStalemate(side) {
    this._ensureState();
    const enemy = this._other(side);
    const guards = this.board[enemy].filter(u => this.hasKeyword(enemy, u, 'guard'));
    const snap = this.guardTurnSnapshot[side];
    if (!guards.length) { this.guardStalemate[side] = 0; return; }
    const guardHp = guards.reduce((a, u) => a + u.hp, 0);
    const readyNow = this.board[side].filter(u => this.canAttack(u)).length;
    const hadReady = (snap?.readyAtk ?? 0) > 0 || readyNow > 0;
    if (!hadReady) return;
    if (snap && guardHp < snap.guardHp) this.guardStalemate[side] = 0;
    else this.guardStalemate[side] = Math.min(5, this.guardStalemate[side] + 1);
  }
  // Phase 12: 自ターン開始時効果（永劫の幼星 +2/+2）。召喚したターンの
  // 開始時には発動しない（summonedTurn が現在の playerTurns より前のみ）。
  // 支配権変更後は現支配者のターン開始時に発動する。
  _turnStartEffects(side) {
    for (const u of [...this.board[side]]) {
      if (!this._unit(side, u.uid)) continue;
      if (u.summonedTurn >= this.playerTurns) continue;
      const card = this._card(side, u.cardId, u.level ?? 1);
      for (const e of card.effects) {
        if (e.trigger !== 'onTurnStart') continue;
        this._applyEffect(side, e, null, u);
        if (this.winner !== null) return;
      }
    }
  }
  _turnEndEffects(side) {
    // Phase 35: ターン終了時効果は、フォロワーの onTurnEnd とリーダー
    // 付与効果（generateCard / consumeMagicBlastAtTurnEnd）を問わず、
    // 場に出た／付与された順（共通連番 seq の昇順）に解決する。
    // 魔力全消費が競合する場合は先に出した方が先に消費し、後の効果は
    // 残り魔力（通常0）で処理される。同一 seq 内はカード定義順。
    // 癒しの魔法陣はこの後（endTurn 側）で従来どおり解決する。
    this._ensureState();
    const queue = [];
    for (const u of this.board[side]) {
      const card = this._card(side, u.cardId, u.level ?? 1);
      card.effects.forEach((e, i) => {
        if (e.trigger === 'onTurnEnd')
          queue.push({ seq: u.seq ?? u.uid, sub: i, kind: 'unit', unit: u, effect: e });
      });
    }
    for (const aura of this.leaderAuras[side]) {
      const kind = aura.kind ?? 'generateCard';
      if (['generateCard', 'consumeMagicBlastAtTurnEnd', 'healAtTurnEnd',
           'redMoonContract', 'primalBloodContract'].includes(kind))
        queue.push({ seq: aura.seq ?? Number.MAX_SAFE_INTEGER, sub: 0,
          kind: 'aura', aura });
    }
    queue.sort((a, b) => (a.seq - b.seq) || (a.sub - b.sub));
    for (const item of queue) {
      if (this.winner !== null) return;
      if (item.kind === 'unit') {
        // 解決途中で離場したフォロワーの効果は発動しない（従来どおり）
        if (!this._unit(side, item.unit.uid)) continue;
        this._applyEffect(side, item.effect, null, item.unit);
        this._resolve();
        continue;
      }
      const aura = item.aura;
      if (!this.leaderAuras[side].includes(aura)) continue;
      if ((aura.kind ?? 'generateCard') === 'generateCard') {
        // Phase 08: リーダー付与永続効果（本体が場になくても発動。条件未達は静かに待機）
        if (aura.condition && !this._conditionMet(side, aura.condition)) continue;
        this._trackEffect('leaderAura');
        this._emit('leader_aura_trigger', { side, auraId: aura.id,
          sourceCardId: aura.sourceCardId, cardId: aura.generateCardId,
          destroyedCount: this.destroyedCount[side] });
        for (let i = 0; i < (aura.value ?? 1); i++)
          this._generateCard(side, aura.generateCardId, aura.sourceCardId);
      } else if ((aura.kind ?? 'generateCard') === 'healAtTurnEnd') {
        this._trackEffect('leaderAura');
        this._emit('leader_aura_trigger', { side, auraId: aura.id,
          sourceCardId: aura.sourceCardId, kind: aura.kind,
          amount: aura.value ?? 1 });
        this._healLeader(side, aura.value ?? 1, 'leaderAura',
          aura.sourceCardId);
      } else if ((aura.kind ?? 'generateCard') === 'redMoonContract') {
        if (this.moon.phase !== 'night') continue;
        this._trackEffect('leaderAura');
        const enemy = this._other(side);
        this._emit('leader_aura_trigger', { side, auraId: aura.id,
          sourceCardId: aura.sourceCardId, kind: aura.kind, amount: 2 });
        this.hp[enemy] -= 2;
        this._emit('damage_leader', { side: enemy, amount: 2,
          hp: this.hp[enemy], sourceCardId: aura.sourceCardId });
        this._healLeader(side, 2, 'leaderAura', aura.sourceCardId);
        this._resolve();
      } else if ((aura.kind ?? 'generateCard') === 'primalBloodContract') {
        if (this.moon.phase !== 'night') continue;
        this._trackEffect('leaderAura');
        this._emit('leader_aura_trigger', { side, auraId: aura.id,
          sourceCardId: aura.sourceCardId, kind: aura.kind, amount: 2 });
        this._healLeader(side, 2, 'leaderAura', aura.sourceCardId);
      } else {
        // Phase 31 魔力の奔流: 自ターン終了時に蓄積魔力をすべて消費し、
        // 消費量と同じダメージを敵リーダーと敵フォロワーすべてに与える。
        // 魔力ゲージが無いリーダー（power===null）では機能しない。
        const m = this.magic[side];
        if (m.power === null || m.power <= 0) continue;
        const amount = m.power;
        m.power = 0;
        const enemy = this._other(side);
        this._trackEffect('leaderAura');
        this._emit('leader_aura_trigger', { side, auraId: aura.id,
          sourceCardId: aura.sourceCardId, kind: aura.kind, amount,
          destroyedCount: this.destroyedCount[side] });
        this._emit('magic_spend', { side, amount, power: 0,
          source: aura.sourceCardId });
        this.hp[enemy] -= amount;
        this._emit('damage_leader', { side: enemy, amount,
          hp: this.hp[enemy], sourceCardId: aura.sourceCardId });
        for (const u of [...this.board[enemy]]) {
          u.hp -= amount;
          this._emit('damage', { side: enemy, uid: u.uid, cardId: u.cardId,
            amount, hp: u.hp, sourceCardId: aura.sourceCardId });
        }
        this._resolve();
      }
    }
    // Phase 54: リーダーパッシブ（昼夜の境界）は上記キュー解決後、
    // 自然昼夜切替前に解決する。キュー内で覚醒した場合は通常
    // パッシブが既に切り替わっているため発動しない。
    if (this.winner === null) {
      this._roseliaTurnEndPassive(side);
      this._resolve();
    }
  }
  // ---------- legal actions ----------
  _targetUnits(side, targetKind, selfUid = null) {
    const enemy = this._other(side);
    if (targetKind === 'enemyUnit') return this.board[enemy].map(u => ({ side: enemy, uid: u.uid }));
    if (targetKind === 'allyUnit') return this.board[side].filter(u => u.uid !== selfUid).map(u => ({ side, uid: u.uid }));
    if (targetKind === 'anyUnit')
      return [side, enemy].flatMap(sd => this.board[sd]
        .filter(u => u.uid !== selfUid).map(u => ({ side: sd, uid: u.uid })));
    return [];
  }
  _targetedEffect(card) {
    // 対象選択が必要なのは登場時／使用時の選択効果だけ。
    // choice:false の全体再召喚（toy_s03等）は対象なしで使用する。
    return card.effects.find(e =>
      ['onPlay', 'onSummon'].includes(e.trigger) && e.choice !== false &&
      ['enemyUnit', 'allyUnit', 'anyUnit', 'allyAndEnemy',
        'twoAllyDolls', 'graveyardCard', 'graveyardUnit',
        'enemyAny', 'allyChant', 'enemyChant'].includes(e.target)) || null;
  }
  // 墓地選択候補（生成カードは再利用不可で無限循環を防ぐ）
  _graveyardChoices(side, e) {
    this._ensureState();
    return this.graveyardInstances[side].filter(g => {
      if (g.generated) return false;
      const c = CARD_MAP[g.cardId];
      if (!c || c.token) return false;
      if (e.target === 'graveyardUnit')
        return c.kind === 'unit' && this._resurrectCost(side, g.cardId, g.level ?? 1) <= (e.maxCost ?? 99);
      return true; // graveyardCard: 種別問わず
    }).sort((a, b) => a.order - b.order);
  }
  _resurrectChoiceEffect(card) {
    return card.effects.find(e => e.effect === 'resurrect' && e.choice) || null;
  }
  mulliganActions() {
    if (this.phase !== 'mulligan' || this.mulliganDone) return [];
    const n = this.hand[0].length, out = [];
    for (let mask = 0; mask < (1 << n); mask++) {
      const indices = [];
      for (let i = 0; i < n; i++) if (mask & (1 << i)) indices.push(i);
      out.push({ type: 'mulligan', side: 0, indices });
    }
    return out;
  }
  legalActions(side) {
    this._ensureState();
    if (this.phase === 'mulligan') {
      const actor = side === undefined ? 0 : side;
      return actor === 0 ? this.mulliganActions() : [];
    }
    if (side === undefined) side = this.current;
    if (this.phase !== 'battle' || this.winner !== null || side !== this.current) return [];
    // Phase 12 選択待ち（星屑の羅針盤）: 手札1枚の選択のみが合法手。
    if (this.pendingChoice) {
      if (side !== this.pendingChoice.side) return [];
      // Phase 17 禁書の欠片: ドロー後に手札のスペル1枚を選択する
      // （引いたカード・現在マナで使用できないカードも選択可能）。
      if (this.pendingChoice.kind === 'reduceHandSpell')
        return this.hand[side].map((id, handIndex) => [id, handIndex])
          .filter(([id]) => CARD_MAP[id]?.kind === 'spell')
          .map(([, handIndex]) => ({ type: 'chooseHand', handIndex }));
      return this.hand[side].map((_, handIndex) =>
        ({ type: 'chooseHand', handIndex }));
    }
    const actions = [];
    this.hand[side].forEach((cardId, handIndex) => {
      const level = this.handCardLevel(side, handIndex);
      const card = this._card(side, cardId, level);
      if (this.effectiveCost(side, cardId, level, handIndex) > this.mana[side]) return;
      if (card.chantTurns &&
          this.magic[side].chanting.length >= MAGIC_SYSTEM.chantSlots) return;
      if (card.effects.some(e => e.effect === 'enhanceCircle') &&
          !this.magic[side].circles.some(c =>
            c.level < MAGIC_SYSTEM.circleMaxLevel)) return;
      // Phase 17: 付与済みで使用不可なのは付与のみのスペルだけ。
      // ユニット（演出家・終幕・車掌等）は付与済みでも召喚できる。
      // Phase 31: 付与以外の効果も持つスペル（魔導の刻印）は付与済みでも
      // 使用でき、付与のみ重複しない。付与のみのスペルは従来どおり使用不可。
      if (card.kind === 'spell' &&
          card.effects.filter(e => e.trigger === 'onPlay')
            .every(e => e.effect === 'grantLeaderAura') &&
          card.effects.some(e => e.effect === 'grantLeaderAura' &&
            this.leaderAuras[side].some(a => a.id === e.auraId))) return;
      if (card.kind === 'unit' && this.board[side].length >= LIMITS.maxBoard) return;
      // Phase 48 昼夜限定カード（昼のみ／夜のみ）
      if (card.playablePhase && this.moon.phase !== card.playablePhase) return;
      // Phase 48 紅月の吸血姫: 登場時に昼夜を選択する
      if (card.effects.some(e => e.effect === 'chooseDayNight')) {
        for (const ph of ['day', 'night'])
          actions.push({ type: 'play', handIndex, target: { dayNight: ph } });
        return;
      }
      // Phase 48 白夜と紅月の守護姫: 昼は対象なし、夜は敵最大2体を選択
      if (card.effects.some(e => e.effect === 'moonGuardianSummon')) {
        if (this.moon.phase === 'day') {
          actions.push({ type: 'play', handIndex, target: null });
        } else {
          const enemies = this.board[this._other(side)]
            .map(u => ({ side: this._other(side), uid: u.uid }));
          actions.push({ type: 'play', handIndex, target: { targets: [] } });
          for (const a of enemies)
            actions.push({ type: 'play', handIndex, target: { targets: [a] } });
          for (let i = 0; i < enemies.length; i++)
            for (let j = i + 1; j < enemies.length; j++)
              actions.push({ type: 'play', handIndex,
                target: { targets: [enemies[i], enemies[j]] } });
        }
        return;
      }
      // Phase 43: 魔法陣Lv+1効果を持つカードは、強化可能な魔法陣が
      // 2つある場合にどちらを上げるか選択する（対象なし効果のみの
      // カードに限る。対象選択効果と併せ持つ場合は従来どおり自動）。
      const enhanceFx = card.effects.some(e =>
        ['enhanceCircle', 'enhanceCircleMax', 'enhanceCircleMaxAndRefill']
          .includes(e.effect) &&
        (e.trigger === 'onPlay' || e.trigger === 'onSummon'));
      if (enhanceFx && !this._targetedEffect(card)) {
        const idxs = this.magic[side].circles
          .map((c, i) => [c, i])
          .filter(([c]) => c.level < MAGIC_SYSTEM.circleMaxLevel)
          .map(([, i]) => i);
        if (idxs.length >= 2) {
          for (const i of idxs)
            actions.push({ type: 'play', handIndex,
              target: { circleIndex: i } });
          return;
        }
        if (idxs.length === 1) {
          actions.push({ type: 'play', handIndex,
            target: { circleIndex: idxs[0] } });
          return;
        }
        actions.push({ type: 'play', handIndex, target: null });
        return;
      }
      const rc = this._resurrectChoiceEffect(card);
      if (rc) {
        // 選択再召喚（toy_s02）: 対象あり＆空きありなら候補ごと、なければ不発として使用可
        const eligible = this.board[side].length < LIMITS.maxBoard
          ? this._eligibleGraveyard(side, rc.maxCost) : [];
        if (!eligible.length) actions.push({ type: 'play', handIndex, target: null });
        else for (const g of eligible)
          actions.push({ type: 'play', handIndex, target: { graveyardUid: g.uid } });
        return;
      }
      const te = this._targetedEffect(card);
      if (te && (te.condition === 'day' || te.condition === 'night') &&
          this.moon.phase !== te.condition) {
        // 昼夜条件を満たさない対象効果は不発として使用できる（ユニット）
        actions.push({ type: 'play', handIndex, target: null });
      } else if (te && te.target === 'allyAndEnemy') {
        // 身代わり: 味方→敵の2段階。両方確定するまで状態変更なし（UI側で選択保持）
        const allies = this._targetUnits(side, 'allyUnit');
        const enemies = this._targetUnits(side, 'enemyUnit');
        if (!allies.length || !enemies.length) return;
        for (const a of allies) for (const en of enemies)
          actions.push({ type: 'play', handIndex, target: { targets: [a, en] } });
      } else if (te && te.target === 'twoAllyDolls') {
        const dolls = this.board[side].filter(u => u.cardId === 'toy_t01')
          .map(u => ({ side, uid: u.uid }));
        if (dolls.length < 2) return;
        for (let i = 0; i < dolls.length; i++)
          for (let j = i + 1; j < dolls.length; j++)
            actions.push({ type: 'play', handIndex, target: { targets: [dolls[i], dolls[j]] } });
      } else if (te && (te.target === 'graveyardCard' || te.target === 'graveyardUnit')) {
        const eligible = this._graveyardChoices(side, te);
        if (!eligible.length) {
          if (card.kind === 'spell') return; // 対象なしスペルは使用不可
          actions.push({ type: 'play', handIndex, target: null });
        } else for (const g of eligible)
          actions.push({ type: 'play', handIndex, target: { graveyardUid: g.uid } });
      } else if (te && te.target === 'enemyAny') {
        for (const u of this.board[this._other(side)])
          actions.push({ type: 'play', handIndex,
            target: { kind: 'unit', side: this._other(side), uid: u.uid } });
        actions.push({ type: 'play', handIndex,
          target: { kind: 'leader', side: this._other(side) } });
      } else if (te && (te.target === 'allyChant' || te.target === 'enemyChant')) {
        const owner = te.target === 'allyChant' ? side : this._other(side);
        // Phase 24: 自分の短縮対象から保護詠唱を除外（相手の妨害対象は維持）
        const chants = this.magic[owner].chanting.filter(c =>
          !(te.target === 'allyChant' && c.protectedFromOwnerShorten));
        if (!chants.length) {
          // Phase 17 追加仕様: 禁忌の解呪は魔力連鎖3以上（追加連鎖含む
          // 実際の連鎖数）で敵の魔法陣が存在すれば、敵の詠唱がなくても使用可能。
          if (te.effect === 'cancelEnemyChant' &&
              this.magic[owner].circles.length &&
              this._chainAfterSpell(side) >= (te.chainThreshold ?? 0))
            actions.push({ type: 'play', handIndex, target: null });
          else if (card.kind === 'spell') return; // 対象なしスペルは使用不可
          else actions.push({ type: 'play', handIndex, target: null });
        } else for (const c of chants)
          actions.push({ type: 'play', handIndex,
            target: { side: owner, chantUid: c.uid } });
      } else if (te) {
        const targets = this._targetUnits(side, te.target);
        if (card.kind === 'spell' && targets.length === 0) return;
        if (targets.length === 0) actions.push({ type: 'play', handIndex, target: null });
        else for (const t of targets) actions.push({ type: 'play', handIndex, target: t });
      } else {
        if (card.kind === 'spell' && !card.chantTurns &&
            card.effects.some(e => e.target === 'allEnemyUnits') &&
            this.board[this._other(side)].length === 0 &&
            // Phase 10: 段階効果でリーダー付与が発動する場合は敵不在でも使用可
            !card.effects.some(e => (e.tiers ?? []).some(t => t.aura &&
              this.destroyedCount[side] >= t.min)) &&
            // Phase 17 世界改変の儀式: 敵ユニット消滅・詠唱即時発動・
            // 魔法陣強化は独立した効果。全体対象以外の効果があれば
            // 敵ユニット不在でも使用可能。
            !card.effects.some(e => e.trigger === 'onPlay' &&
              e.target !== 'allEnemyUnits')) return;
        actions.push({ type: 'play', handIndex, target: null });
      }
    });
    const enemy = this._other(side);
    const guards = this.board[enemy].filter(u => this.hasKeyword(enemy, u, 'guard'));
    for (const u of this.board[side]) {
      if (!this.canAttack(u, side)) continue;
      // Phase 10 防壁貫通: 防壁を無視して他の敵ユニット・リーダーを攻撃できる
      if (guards.length && !this.hasKeyword(side, u, 'guardPierce'))
        for (const g of guards) actions.push({ type: 'attack', uid: u.uid, target: { kind: 'unit', side: enemy, uid: g.uid } });
      else {
        for (const e of this.board[enemy]) actions.push({ type: 'attack', uid: u.uid, target: { kind: 'unit', side: enemy, uid: e.uid } });
        // Phase 55: 吸血のみで攻撃可能になった召喚ターンは敵リーダー不可
        if (this.canAttackLeader(u, side))
          actions.push({ type: 'attack', uid: u.uid, target: { kind: 'leader', side: enemy } });
      }
    }
    const active = this.leaders[side].active;
    const actives = this.leaders[side].actives;
    if (Array.isArray(actives) && actives.length && !this.skillUsed[side]) {
      // Phase 55 ロゼリア4種選択式（A案: 毎ターン1つだけ）。
      // 血晶不足・対象不在のスキルは合法手に含めない。
      const held = this.moon.bloodCrystal[side];
      if (this.dayNightEnabled && held !== null) {
        for (const sk of actives) {
          const need = sk.bloodCrystalCost === 'all' ? 1
            : (sk.bloodCrystalCost ?? 0);
          if (held < need) continue;
          if (sk.target === 'allyUnit') {
            for (const u of this.board[side])
              if (u.hp > 0) actions.push({ type: 'leaderSkill',
                skillId: sk.skillId,
                target: { kind: 'unit', side, uid: u.uid } });
          } else if (sk.target === 'enemyUnit') {
            for (const u of this.board[enemy])
              if (u.hp > 0) actions.push({ type: 'leaderSkill',
                skillId: sk.skillId,
                target: { kind: 'unit', side: enemy, uid: u.uid } });
          } else {
            actions.push({ type: 'leaderSkill', skillId: sk.skillId });
          }
        }
      }
    } else if (active && !this.skillUsed[side] && this.mana[side] >= (active.cost ?? 0)) {
      if (active.effect === 'installMagicCircle') {
        if (this.magic[side].power !== null &&
            this.magic[side].power >= (active.magicCost ?? 0)) {
          const circles = this.magic[side].circles;
          for (const c of MAGIC_CIRCLES) {
            const same = circles.findIndex(x => x.circleId === c.circleId);
            if (same >= 0 || circles.length < MAGIC_SYSTEM.circleSlots)
              actions.push({ type: 'leaderSkill',
                target: { circleId: c.circleId,
                  replaceIndex: same >= 0 ? same : null } });
            else
              circles.forEach((_, i) => actions.push({ type: 'leaderSkill',
                target: { circleId: c.circleId, replaceIndex: i } }));
          }
        }
      } else if (['resurrect', 'resummon'].includes(active.effect)) {
        if (this.gauge[side] >= (active.gaugeCost ?? 0) &&
            this.board[side].length < LIMITS.maxBoard)
          for (const g of this._eligibleGraveyard(side, active.maxCost ?? 3))
            actions.push({ type: 'leaderSkill', target: { graveyardUid: g.uid } });
      } else if (['toggleDayNightDraw', 'endlessNight'].includes(active.effect)) {
        if (this.dayNightEnabled &&
            this.moon.bloodCrystal[side] !== null &&
            this.moon.bloodCrystal[side] >= (active.bloodCrystalCost ?? 0))
          actions.push({ type: 'leaderSkill' });
      } else {
        actions.push({ type: 'leaderSkill' });
      }
    }
    actions.push({ type: 'endTurn' });
    return actions;
  }
  canonicalAction(action, side) {
    if (!action || typeof action.type !== 'string') return action;
    const actor = side === undefined ? this.current : side;
    if (action.type === 'mulligan') {
      return { type: 'mulligan', side: action.side === undefined ? 0 : action.side,
        indices: Array.isArray(action.indices) ? [...action.indices].sort((x, y) => x - y) : action.indices };
    }
    if (action.type === 'attack') {
      const t = action.target ?? {};
      const target = t.kind === 'leader'
        ? { kind: 'leader', side: t.side === undefined ? this._other(actor) : t.side }
        : { kind: t.kind, side: t.side === undefined ? this._other(actor) : t.side, uid: t.uid };
      return { type: 'attack', uid: action.uid, target };
    }
    if (action.type === 'play') {
      let target = action.target ?? null;
      if (target && target.dayNight !== undefined)
        target = { dayNight: target.dayNight };
      else if (target && target.circleIndex !== undefined)
        target = { circleIndex: target.circleIndex };
      else if (target && target.graveyardUid !== undefined) target = { graveyardUid: target.graveyardUid };
      else if (target && target.chantUid !== undefined)
        target = { side: target.side, chantUid: target.chantUid };
      else if (target && target.handIndex !== undefined)
        target = { handIndex: target.handIndex };
      else if (target && Array.isArray(target.targets))
        target = { targets: target.targets.map(t => ({ side: t.side, uid: t.uid })) };
      else if (target && target.kind === 'leader')
        target = { kind: 'leader', side: target.side };
      else if (target && target.kind === 'unit')
        // Phase 17: ユニット対象は従来形式 {side, uid} に正規化する
        // （enemyAny の合法手 {kind:'unit',...} と外部指定の両方を一致させる）。
        target = { side: target.side, uid: target.uid };
      else if (target) target = { side: target.side, uid: target.uid };
      return { type: 'play', handIndex: action.handIndex, target };
    }
    if (action.type === 'leaderSkill') {
      if (action.skillId !== undefined) {
        // Phase 55 ロゼリア4種選択式
        const out = { type: 'leaderSkill', skillId: action.skillId };
        if (action.target && action.target.uid !== undefined)
          out.target = { kind: 'unit',
            side: action.target.side === undefined ? actor : action.target.side,
            uid: action.target.uid };
        return out;
      }
      if (action.target && action.target.graveyardUid !== undefined)
        return { type: 'leaderSkill', target: { graveyardUid: action.target.graveyardUid } };
      if (action.target && action.target.circleId !== undefined)
        return { type: 'leaderSkill', target: { circleId: action.target.circleId,
          replaceIndex: action.target.replaceIndex ?? null } };
      return { type: 'leaderSkill' };
    }
    if (action.type === 'chooseHand')
      return { type: 'chooseHand', handIndex: action.handIndex };
    if (action.type === 'endTurn') return { type: 'endTurn' };
    return structuredClone(action);
  }
  isLegal(action, side) {
    if (!action || typeof action.type !== 'string') return false;
    if (action.type === 'mulligan') {
      const actor = side === undefined ? 0 : side;
      if (actor !== 0) return false;
      const key = JSON.stringify(this.canonicalAction(action, 0));
      return this.mulliganActions().some(a => JSON.stringify(a) === key);
    }
    const actor = side === undefined ? this.current : side;
    const key = JSON.stringify(this.canonicalAction(action, actor));
    // Phase 17: 合法手側も正規化して比較する（enemyAny の
    // {kind:'unit',...} と従来形式 {side,uid} を同一視するため）。
    return this.legalActions(actor).some(a =>
      JSON.stringify(this.canonicalAction(a, actor)) === key);
  }

  // ---------- apply ----------
  apply(action) {
    if (!action || typeof action.type !== 'string') throw new Error('bad action');
    if (action.type === 'mulligan') {
      if (action.side !== undefined && action.side !== 0)
        throw new Error('mulligan actor must be player 0');
      if (!this.isLegal(action, 0)) throw new Error(`illegal mulligan: ${JSON.stringify(action)}`);
      this.mulligan(action.indices ?? []); this.actionCount++; return this;
    }
    if (this.phase !== 'battle' || this.winner !== null) throw new Error('battle is not in progress');
    action = this.canonicalAction(action, this.current);
    if (!this.isLegal(action)) throw new Error(`illegal action: ${JSON.stringify(action)}`);
    return this._withChain(() => {
      const side = this.current;
      if (action.type === 'chooseHand') this._chooseHand(side, action);
      else if (action.type === 'play') this._play(side, action);
      else if (action.type === 'attack') this._attack(side, action);
      else if (action.type === 'leaderSkill') this._leaderSkill(side, action);
      else if (action.type === 'endTurn') {
        this._updateGuardStalemate(side);
        this._turnEndEffects(side);
        this._resolve();
        // 癒しの魔法陣（自ターン終了時）→ 連鎖リセット（条件判定の後）
        if (this.winner === null) {
          for (const c of this.magic[side].circles) {
            if (c.circleId !== 'healing') continue;
            this._emit('magic_circle_trigger', { side, circleId: 'healing',
              level: c.level });
            this._healLeader(side, c.level * 2, 'magic-circle');
          }
        }
        if (this.winner === null) {
          if (this.magic[side].chain > 0)
            this._emit('magic_chain_reset', { side, chain: this.magic[side].chain });
          this.magic[side].chain = 0;
          this.magic[side].lastSpell = null;
        }
        // Phase 48 昼夜の自然切替: 双方が1ターンずつ終えると1ラウンド。
        // 2ラウンドごとに切り替える。停止中（永遠の紅月）はカウンターを
        // 進めず、次の自ターン終了で停止を解除する。
        if (this.dayNightEnabled && this.winner === null) {
          const stop = this.moon.naturalStoppedUntil;
          const stopExpired = stop && stop.side === side &&
            stop.ownTurn === this.ownTurns[side];
          if (stopExpired) {
            this.moon.naturalStoppedUntil = null;
            this._emit('day_night_stop_ended', { side,
              phase: this.moon.phase });
          }
          const roundComplete = side !== this.firstPlayer;
          if (roundComplete && !this.moon.naturalStoppedUntil &&
              !stopExpired) {
            this.moon.roundsUntilSwitch -= 1;
            if (this.moon.roundsUntilSwitch <= 0)
              this._toggleDayNightNatural();
            else
              this._emit('day_night_counter', { side,
                phase: this.moon.phase,
                roundsUntilSwitch: this.moon.roundsUntilSwitch });
          }
        }
        this._emit('turn_end', { side });
        this.actionCount++;
        if (this.winner === null) this._startTurn(this._other(side));
        return this;
      } else throw new Error(`unknown action type ${action.type}`);
      this.actionCount++;
      this._resolve();
      return this;
    });
  }

  // Phase 12 星屑の羅針盤の選択解決: 選んだ手札1枚を山札の底へ戻す。
  // 破壊扱いにせず、破壊時効果・破壊累計・墓地登録は発生しない。
  // 生成カードも生成フラグ付きで山札へ戻り、再ドロー時に生成扱いを保つ。
  _chooseHand(side, { handIndex }) {
    const pending = this.pendingChoice;
    if (!pending || pending.side !== side)
      throw new Error('no pending hand choice');
    if (pending.kind === 'reduceHandSpell') {
      // Phase 17 禁書の欠片: 選択した手札スペルのコストを軽減する。
      const cardId = this.hand[side][handIndex];
      if (!cardId || CARD_MAP[cardId]?.kind !== 'spell')
        throw new Error('reduceHandSpell target must be a spell in hand');
      this.handCostDelta[side][handIndex] =
        (this.handCostDelta[side][handIndex] ?? 0) + (pending.amount ?? 1);
      this.pendingChoice = null;
      this._emit('cost_reduced', { side, handIndex, cardId,
        amount: pending.amount ?? 1, sourceCardId: pending.sourceCardId });
      return;
    }
    const cardId = this.hand[side][handIndex];
    const level = this.handCardLevel(side, handIndex);
    const generated = !!this.handGenerated[side][handIndex];
    this.hand[side].splice(handIndex, 1);
    this.handCardLevels[side].splice(handIndex, 1);
    this.handGenerated[side].splice(handIndex, 1);
    this.handCostDelta[side].splice(handIndex, 1);
    this.deck[side].unshift(cardId);
    this.deckCardLevels[side].unshift(level);
    this.deckGenerated[side].unshift(generated);
    this.pendingChoice = null;
    // 公開イベントへカードIDは出さない（敵手札の非公開情報保護）
    this._emit('hand_to_deck_bottom', { side, handIndex,
      sourceCardId: pending.sourceCardId, handCount: this.hand[side].length,
      deckCount: this.deck[side].length });
  }

  _play(side, { handIndex, target }) {
    const cardId = this.hand[side][handIndex];
    const level = this.handCardLevel(side, handIndex);
    const card = this._card(side, cardId, level);
    const cost = this.effectiveCost(side, cardId, level, handIndex);
    const generated = !!this.handGenerated[side][handIndex];
    this.hand[side].splice(handIndex, 1);
    this.handCardLevels[side].splice(handIndex, 1);
    this.handGenerated[side].splice(handIndex, 1);
    this.handCostDelta[side].splice(handIndex, 1);
    // 手札対象は使用カード除去後のインデックスへ補正する
    if (target && target.handIndex !== undefined &&
        target.handIndex > handIndex)
      target = { handIndex: target.handIndex - 1 };
    this.mana[side] -= cost;
    this._emit('card_played', { side, cardId, cost, baseCost: card.cost, target: target ?? null });
    if (card.kind === 'unit') {
      const isToken = !!card.token;
      const summoned = this._makeUnit(side, cardId,
        { token: isToken, deckOrigin: !generated && !isToken, generated: generated || isToken,
          source: generated ? 'generated-hand' : 'hand', level });
      this.board[side].push(summoned);
      this._registerSummon(side, summoned);
      this.turnStats[side].summons += 1;
      this._emit('summon', { side, uid: summoned.uid, cardId, token: false, source: 'hand' });
      // 金色のぜんまいは実際に手札から召喚された時点で消費（スペルでは消費しない）
      if (side === 0 && this._hasBlessing('golden-windup') && !this.firstSummonDiscountUsed) {
        this.firstSummonDiscountUsed = true;
        this._emit('run_effect', { side: 0, effect: 'golden-windup', cardId });
      }
      this._onSummonEffects(side, summoned, target);
    } else {
      // 連鎖・魔力は使用時（詠唱は開始時）に加算し、使用中スペルを含む
      const chain = this._registerSpellUse(side, cardId);
      if (this.winner !== null) {
        // Phase 17: 連鎖加算時のドロー等で勝敗が確定したら使用中スペルの
        // 効果・詠唱開始・スペル使用時効果は解決せず、カードは墓地へ送る。
        const spellUid = this.nextUid++;
        this.graveyard[side].push(cardId);
        this.graveyardInstances[side].push(
          { uid: spellUid, cardId, order: this.nextGraveOrder++, level, generated });
        return;
      }
      if (card.chantTurns) {
        this._chantStart(side, card, level, generated, chain);
        if (this.winner === null) this._onSpellPlayEffects(side);
        this._resolveDeaths();
      } else {
        const spellUid = this.nextUid++;
        this.graveyard[side].push(cardId);
        this.graveyardInstances[side].push(
          { uid: spellUid, cardId, order: this.nextGraveOrder++, level, generated });
        // 解決中スペル自身は墓地回収・山札戻しの対象にしない（自己循環防止）
        this._resolvingSpellUid = spellUid;
        const prevContext = this._chainContext;
        this._chainContext = chain;
        try {
          for (const e of card.effects) {
            if (this.winner !== null) break;
            this._applyEffect(side, e, target, null, cardId);
            this._resolve(); // 効果ごとに勝敗判定し、終了後は状態変更しない
          }
        } finally { this._resolvingSpellUid = null; this._chainContext = prevContext; }
        if (this.winner === null) this._onSpellPlayEffects(side);
        this._resolveDeaths();
      }
    }
  }

  _onSummonEffects(side, unit, target) {
    const card = this._card(side, unit.cardId, unit.level ?? 1);
    const prevContext = this._chainContext;
    this._chainContext = this.magic[side].chain; // 召喚直前の連鎖数
    try {
      for (const e of card.effects) {
        if (e.trigger !== 'onSummon') continue;
        if (this.winner !== null) break;
        this._applyEffect(side, e, target, unit);
        this._resolve();
      }
    } finally { this._chainContext = prevContext; }
  }
  _onSpellPlayEffects(side) {
    if (this.winner !== null) return;
    for (const u of [...this.board[side]]) {
      if (this.winner !== null) return;
      if (!this._unit(side, u.uid)) continue;
      const card = this._card(side, u.cardId, u.level ?? 1);
      for (const e of card.effects) {
        if (e.trigger !== 'onSpellPlay') continue;
        if (!this._useEffect(side, u, e)) continue;
        this._applyEffect(side, e, null, u);
      }
    }
  }

  // Phase 10: リーダー付与の共通処理。同一IDは重複させず、付与元が
  // 離場しても戦闘終了まで継続する。kind で発動タイミングを分ける:
  //   generateCard（ターン終了時）/ drawOnFirstDeckDeath（各ターン最初の
  //   デッキ由来破壊）/ dotEnemyLeader（敵ターン開始時の継続ダメージ）
  _grantLeaderAura(side, def, source) {
    this._ensureState();
    if (this.leaderAuras[side].some(a => a.id === def.id)) {
      this._emit('leader_aura_duplicate', { side, auraId: def.id,
        sourceCardId: source, kind: def.kind });
      return false;
    }
    const aura = { id: def.id, kind: def.kind, sourceCardId: source,
      seq: this.nextUid++, // Phase 35 付与順（フォロワー出現順と共通連番）
      generateCardId: def.generateCardId ?? null, value: def.value ?? 1,
      condition: def.condition ?? null, threshold: def.threshold ?? null,
      lastTriggeredTurn: null };
    this.leaderAuras[side].push(aura);
    this._emit('leader_aura_granted', { side, auraId: def.id,
      sourceCardId: source, kind: def.kind, cardId: def.generateCardId ?? null,
      condition: def.condition ?? null,
      destroyedCount: this.destroyedCount[side] });
    return true;
  }
  // 個体への永続キーワード付与（疾走等。セーブ復元対応）
  _grantKeyword(side, unit, keyword, source) {
    if (!Array.isArray(unit.grantedKeywords)) unit.grantedKeywords = [];
    if (unit.keywords.includes(keyword) ||
        unit.grantedKeywords.includes(keyword)) return false;
    unit.grantedKeywords.push(keyword);
    this._emit('keyword_granted', { side, uid: unit.uid, cardId: unit.cardId,
      keyword, sourceCardId: source ?? null });
    return true;
  }
  _applyEffect(side, e, target, sourceUnit = null, sourceCardId = null) {
    if (this.winner !== null) return; // Phase 17: 終了確定後は状態変更しない
    sourceCardId = sourceCardId ?? sourceUnit?.cardId ?? null;
    this._trackEffect(e.effect);
    const enemy = this._other(side);
    if (e.condition && !this._conditionMet(side, e.condition)) {
      this._emit('effect_fizzle', { side, effect: e.effect,
        source: sourceUnit?.cardId ?? sourceCardId, reason: 'condition',
        condition: e.condition });
      return;
    }
    switch (e.effect) {
      case 'draw': this._drawN(side, e.value, 'effect'); break;
      case 'healLeader':
        if (e.value > 0) this._healLeader(side, e.value, 'effect', sourceUnit?.cardId ?? sourceCardId);
        break;
      case 'summonToken':
        this._summonTokens(side, e.tokenId, e.value,
          sourceUnit ? `summon:${sourceUnit.cardId}` : 'spell');
        break;
      case 'resurrect': {
        if (e.choice) {
          const eligible = target?.graveyardUid !== undefined
            ? this._eligibleGraveyard(side, e.maxCost).some(g => g.uid === target.graveyardUid)
            : false;
          if (eligible) this._resurrectInstance(side, target.graveyardUid, 'spell:resurrect');
          else this._emit('effect_fizzle', { side, effect: 'resurrect', source: 'spell:resurrect',
            reason: this.board[side].length >= LIMITS.maxBoard ? 'board_full' : 'no_target' });
        } else {
          this._resurrectOldest(side, e.maxCost, e.value, 'spell:resurrect');
        }
        break;
      }
      case 'buffByDestroyed': {
        if (sourceUnit && this._unit(side, sourceUnit.uid)) {
          const bonus = Math.min(e.value2, Math.floor(this.destroyedCount[side] / e.value));
          sourceUnit.atk += bonus; sourceUnit.hp += bonus; sourceUnit.maxHp += bonus;
          this._emit('buff', { side, uid: sourceUnit.uid, cardId: sourceUnit.cardId,
            atk: sourceUnit.atk, hp: sourceUnit.hp, amount: bonus,
            amountAtk: bonus, amountHp: bonus, source: 'buffByDestroyed' });
        }
        break;
      }
      case 'damage': {
        const amount = e.value + this._applySpellDamageBonus(side, sourceCardId);
        if (e.target === 'allEnemyUnits') {
          for (const u of [...this.board[enemy]]) { u.hp -= amount; this._emit('damage', { side: enemy, uid: u.uid, cardId: u.cardId, amount, hp: u.hp, sourceCardId: sourceUnit?.cardId ?? sourceCardId }); }
        } else if (target && target.uid !== undefined) {
          const f = this._findUnit(target.uid);
          if (f) { f.unit.hp -= amount; this._emit('damage', { side: f.side, uid: f.unit.uid, cardId: f.unit.cardId, amount, hp: f.unit.hp, sourceCardId: sourceUnit?.cardId ?? sourceCardId }); }
          else this._emit('effect_fizzle', { side, effect: e.effect });
        } else this._emit('effect_fizzle', { side, effect: e.effect });
        break;
      }
      case 'buff': {
        const f = target && target.uid !== undefined ? this._findUnit(target.uid) : null;
        if (f) { f.unit.atk += e.value; f.unit.hp += e.value2; f.unit.maxHp += e.value2;
          this._emit('buff', { side: f.side, uid: f.unit.uid, cardId: f.unit.cardId, atk: f.unit.atk, hp: f.unit.hp, amountAtk: e.value, amountHp: e.value2, sourceCardId }); }
        else this._emit('effect_fizzle', { side, effect: e.effect });
        break;
      }
      case 'buffAtk': {
        const targets = this.board[side].filter(u => !sourceUnit || u.uid !== sourceUnit.uid);
        for (const u of targets) {
          u.atk += e.value;
          if (e.value2) { u.hp += e.value2; u.maxHp += e.value2; }
        }
        // targetUids は実際に強化された味方（演出が誤対象へ出ないための公開情報）
        this._emit('buff_others', { side, amount: e.value, amountHp: e.value2 ?? 0,
          sourceCardId: sourceUnit?.cardId ?? sourceCardId,
          sourceUid: sourceUnit?.uid ?? null,
          targetUids: targets.map(u => u.uid) });
        break;
      }
      case 'bounce': {
        const f = target && target.uid !== undefined ? this._findUnit(target.uid) : null;
        if (!f) { this._emit('effect_fizzle', { side, effect: e.effect }); break; }
        // Phase 12: 手札へ戻る先は現支配者ではなく元所有者。
        const owner = this.ownerSideOf(f.unit, f.side);
        this.board[f.side] = this.board[f.side].filter(u => u.uid !== f.unit.uid);
        if (!this._isDeckOrigin(f.unit)) {
          // トークンの手札戻しは消滅。破壊扱いにせず、破壊カウント・反応・ゲージ・法則は発生しない。
          this.ledger.vanished.push({ uid: f.unit.uid, cardId: f.unit.cardId, side: owner,
            reason: 'bounce', turn: this.playerTurns });
          this._emit('token_vanished', { side: f.side, uid: f.unit.uid, cardId: f.unit.cardId, reason: 'bounce', sourceCardId, ownerSide: owner });
        } else if (this.hand[owner].length >= this.maxHandFor(owner)) {
          this.burned[owner].push(f.unit.cardId);
          this.burnedCardLevels[owner].push(f.unit.level ?? 1);
          this._emit('bounce_burn', { side: f.side, uid: f.unit.uid, cardId: f.unit.cardId, sourceCardId, ownerSide: owner });
        } else {
          this.hand[owner].push(f.unit.cardId);
          this.handCardLevels[owner].push(f.unit.level ?? 1);
          this.handGenerated[owner].push(false);
          this._emit('bounce', { side: f.side, uid: f.unit.uid, cardId: f.unit.cardId, sourceCardId, ownerSide: owner });
        }
        break;
      }
      case 'buffSelf': {
        if (sourceUnit && this._unit(side, sourceUnit.uid)) {
          sourceUnit.atk += e.value;
          if (e.value2) { sourceUnit.hp += e.value2; sourceUnit.maxHp += e.value2; }
          this._emit('buff', { side, uid: sourceUnit.uid, cardId: sourceUnit.cardId,
            atk: sourceUnit.atk, hp: sourceUnit.hp, amountAtk: e.value,
            amountHp: e.value2 ?? 0, source: e.trigger });
        } else this._emit('effect_fizzle', { side, effect: e.effect });
        break;
      }
      case 'buffAllies': {
        const targets = [...this.board[side]];
        for (const u of targets) { u.atk += e.value; u.hp += e.value2; u.maxHp += e.value2; }
        this._emit('buff_others', { side, amount: e.value, amountHp: e.value2 ?? 0,
          sourceCardId: sourceUnit?.cardId ?? sourceCardId,
          sourceUid: sourceUnit?.uid ?? null, targetUids: targets.map(u => u.uid) });
        break;
      }
      case 'damageLeader': {
        const amount = e.value + this._applySpellDamageBonus(side, sourceCardId);
        this.hp[enemy] -= amount;
        this._emit('damage_leader', { side: enemy, amount, hp: this.hp[enemy],
          sourceCardId: sourceUnit?.cardId ?? sourceCardId });
        break;
      }
      case 'healUnit': {
        const f = target && target.uid !== undefined ? this._findUnit(target.uid) : null;
        if (f && f.side === side && (!sourceUnit || f.unit.uid !== sourceUnit.uid)) {
          const before = f.unit.hp;
          f.unit.hp = Math.min(f.unit.maxHp, f.unit.hp + e.value);
          this._emit('heal_unit', { side, uid: f.unit.uid, cardId: f.unit.cardId,
            amount: f.unit.hp - before, hp: f.unit.hp,
            sourceCardId: sourceUnit?.cardId ?? sourceCardId });
        } else this._emit('effect_fizzle', { side, effect: e.effect, reason: 'no_target' });
        break;
      }
      case 'grantLeaderAura': {
        // Phase 08: 登場時点で条件（味方累計破壊数5体以上）を満たす場合
        // のみリーダーへ永続効果を付与する。未達で登場した場合は付与せず、
        // その後条件を達成しても発動しない。同一IDは重複させず、
        // 戦闘終了時に解除する。
        this._ensureState();
        const source = sourceUnit?.cardId ?? sourceCardId;
        if (e.auraCondition && !this._conditionMet(side, e.auraCondition)) {
          this._emit('leader_aura_not_granted', { side, auraId: e.auraId,
            sourceCardId: source, condition: e.auraCondition,
            destroyedCount: this.destroyedCount[side] });
          break;
        }
        this._grantLeaderAura(side, {
          id: e.auraId, kind: e.auraKind ?? 'generateCard',
          generateCardId: e.generateCardId ?? null, value: e.value ?? 1,
          condition: e.auraCondition ?? null,
          // 車掌型: value2 を手札閾値として保持する
          threshold: e.auraKind === 'drawIfHandLowAtTurnStart'
            ? (e.value2 ?? 2) : null,
        }, source);
        break;
      }
      case 'generateCard': {
        for (let i = 0; i < e.value; i++)
          this._generateCard(side, e.generateCardId, sourceUnit?.cardId ?? sourceCardId);
        break;
      }
      case 'generateRandom': {
        const pool = CARDS.filter(c => c.collectible && c.drawPool &&
          c.faction === e.faction && c.cost <= e.maxCost);
        for (let i = 0; i < e.value; i++) {
          if (!pool.length) break;
          const picked = pool[this.rng.randbelow(pool.length)];
          this._generateCard(side, picked.cardId, sourceCardId);
        }
        break;
      }
      case 'returnGraveyardToHand': {
        const eligible = this._graveyardChoices(side, e);
        const inst = eligible.find(g => g.uid === target?.graveyardUid);
        if (!inst) { this._emit('effect_fizzle', { side, effect: e.effect, reason: 'no_target' }); break; }
        if (this.hand[side].length >= this.maxHandFor(side)) {
          this._emit('effect_fizzle', { side, effect: e.effect, reason: 'hand_full' }); break;
        }
        const idx = this.graveyardInstances[side].findIndex(g => g.uid === inst.uid);
        this.graveyardInstances[side].splice(idx, 1);
        this.graveyard[side].splice(idx, 1);
        this.hand[side].push(inst.cardId);
        this.handCardLevels[side].push(inst.level ?? 1);
        this.handGenerated[side].push(false);
        this._emit('return_to_hand', { side, cardId: inst.cardId, sourceCardId: sourceUnit?.cardId ?? sourceCardId });
        break;
      }
      case 'returnGraveyardToDeck': {
        let pool = this.graveyardInstances[side].filter(g =>
          !g.generated && !CARD_MAP[g.cardId]?.token && g.uid !== this._resolvingSpellUid);
        let picked = [];
        if (e.choice) {
          const inst = pool.find(g => g.uid === target?.graveyardUid);
          if (inst) picked = [inst];
        } else {
          pool = [...pool];
          this.rng.shuffle(pool); // 決定的乱数でランダム選択
          picked = pool.slice(0, e.value);
        }
        if (!picked.length) {
          this._emit('effect_fizzle', { side, effect: e.effect, reason: 'no_target' }); break;
        }
        const pickedUids = new Set(picked.map(g => g.uid));
        const returned = [];
        for (let i = this.graveyardInstances[side].length - 1; i >= 0; i--) {
          const g = this.graveyardInstances[side][i];
          if (!pickedUids.has(g.uid)) continue;
          this.graveyardInstances[side].splice(i, 1);
          this.graveyard[side].splice(i, 1);
          this.deck[side].push(g.cardId);
          this.deckCardLevels[side].push(g.level ?? 1);
          this.deckGenerated[side].push(false);
          returned.push(g.cardId);
        }
        // 山札へ戻した後は決定的乱数でシャッフル（順序を固定しない）
        const paired = this.deck[side].map((id, i) =>
          [id, this.deckCardLevels[side][i], this.deckGenerated[side][i]]);
        this.rng.shuffle(paired);
        this.deck[side] = paired.map(x => x[0]);
        this.deckCardLevels[side] = paired.map(x => x[1]);
        this.deckGenerated[side] = paired.map(x => x[2]);
        this._emit('return_to_deck', { side, cardIds: returned, count: returned.length,
          sourceCardId: sourceUnit?.cardId ?? sourceCardId });
        break;
      }
      case 'destroyUnit': {
        const f = target && target.uid !== undefined ? this._findUnit(target.uid) : null;
        if (f && f.side === enemy) {
          this._emit('destroy_unit', { side: f.side, uid: f.unit.uid, cardId: f.unit.cardId, sourceCardId });
          f.unit.hp = 0; // 確定破壊（HP・防壁無関係。破壊時・累計は通常処理）
        } else this._emit('effect_fizzle', { side, effect: e.effect, reason: 'no_target' });
        break;
      }
      case 'destroyAllyAndDraw': {
        const f = target && target.uid !== undefined ? this._findUnit(target.uid) : null;
        if (f && f.side === side) {
          this._emit('sacrifice', { side, uid: f.unit.uid, cardId: f.unit.cardId, sourceCardId });
          f.unit.hp = 0;
          this._resolveDeaths();
          this._drawN(side, e.value, 'sacrifice');
        } else this._emit('effect_fizzle', { side, effect: e.effect, reason: 'no_target' });
        break;
      }
      case 'destroyBoth': {
        const list = target?.targets ?? [];
        const found = list.map(t => this._findUnit(t.uid));
        if (found.length === 2 && found.every(Boolean) &&
            found[0].side === side && found[1].side === enemy) {
          // 同時破壊: 両方を同時にHP0にしてから破壊時効果を決定的順序で解決
          for (const f of found)
            this._emit('destroy_unit', { side: f.side, uid: f.unit.uid, cardId: f.unit.cardId, sourceCardId });
          for (const f of found) f.unit.hp = 0;
        } else this._emit('effect_fizzle', { side, effect: e.effect, reason: 'no_target' });
        break;
      }
      case 'transform': {
        const f = target && target.uid !== undefined ? this._findUnit(target.uid) : null;
        if (!f || (sourceUnit && f.unit.uid === sourceUnit.uid)) {
          this._emit('effect_fizzle', { side, effect: e.effect, reason: 'no_target' }); break;
        }
        const u = f.unit;
        const fromCardId = u.cardId;
        const def = CARD_MAP[e.tokenId];
        // Phase 06.6.1: 変身で消滅した元カードのID・レベル・デッキ由来を
        // 台帳に記録し、保存時のカード保存則検証に含める（記録漏れがあると
        // 戦闘途中セーブの復元が conservation violated で失敗する）。
        this.ledger.vanished.push({ uid: u.uid, cardId: fromCardId,
          side: this.ownerSideOf(u, f.side),
          reason: 'transform', turn: this.playerTurns,
          level: u.level ?? 1, deckOrigin: this._isDeckOrigin(u),
          generated: !!u.generated });
        // 所有陣営・uid・盤面位置・攻撃済み・召喚ターンを引き継ぎ再攻撃を防ぐ。
        // 破壊扱いにせず破壊時効果・墓地・累計破壊は発生しない。
        u.cardId = e.tokenId; u.level = 1;
        u.atk = def.atk; u.hp = def.hp; u.maxHp = def.hp;
        u.keywords = [...def.keywords]; u.grantedKeywords = [];
        u.token = true; u.deckOrigin = false; u.generated = true; u.source = 'transform';
        this._emit('transform', { side: f.side, uid: u.uid, fromCardId, toCardId: e.tokenId,
          sourceCardId: sourceUnit?.cardId ?? sourceCardId });
        break;
      }
      case 'fuseDolls': {
        const list = target?.targets ?? [];
        const found = list.map(t => this._findUnit(t.uid));
        if (found.length === 2 && found.every(f => f && f.side === side && f.unit.cardId === 'toy_t01') &&
            found[0].unit.uid !== found[1].unit.uid) {
          const materialUids = found.map(f => f.unit.uid);
          const set = new Set(materialUids);
          this.board[side] = this.board[side].filter(u => !set.has(u.uid));
          for (const f of found) {
            this.ledger.vanished.push({ uid: f.unit.uid, cardId: f.unit.cardId, side,
              reason: 'fusion-card', turn: this.playerTurns });
            this._emit('token_vanished', { side, uid: f.unit.uid, cardId: f.unit.cardId,
              reason: 'fusion-card', sourceCardId });
          }
          const unit = this._makeUnit(side, e.tokenId ?? 'toy_t03',
            { token: true, deckOrigin: false, generated: true, source: 'fusion-card' });
          this.board[side].push(unit);
          this._registerSummon(side, unit);
          this.ledger.generated.push({ uid: unit.uid, cardId: unit.cardId, side,
            source: 'fusion-card', turn: this.playerTurns });
          this._emit('fuse_dolls', { side, uid: unit.uid, cardId: unit.cardId, materialUids, sourceCardId });
          this._emit('summon', { side, uid: unit.uid, cardId: unit.cardId, token: true, source: 'fusion-card' });
          this._emit('token_generated', { side, uid: unit.uid, cardId: unit.cardId, source: 'fusion-card' });
        } else this._emit('effect_fizzle', { side, effect: e.effect, reason: 'no_target' });
        break;
      }
      case 'summonByDestroyed': {
        const count = Math.min(e.value2, Math.floor(this.destroyedCount[side] / e.value));
        if (!count) {
          this._emit('effect_fizzle', { side, effect: e.effect, reason: 'condition' }); break;
        }
        this._summonTokens(side, e.tokenId, count, 'spell:summonByDestroyed');
        break;
      }
      case 'destroyBothAndDraw': {
        // Phase 10 ほどかれた運命（暫定仕様）: 味方1体と敵1体を同時破壊し、
        // 破壊時効果等の解決後にドローする。対象は両方必須（合法手側で保証）。
        const list = target?.targets ?? [];
        const found = list.map(t => this._findUnit(t.uid));
        if (found.length === 2 && found.every(Boolean) &&
            found[0].side === side && found[1].side === enemy) {
          for (const f of found)
            this._emit('destroy_unit', { side: f.side, uid: f.unit.uid,
              cardId: f.unit.cardId, sourceCardId });
          for (const f of found) f.unit.hp = 0;
          this._resolveDeaths();
          this._drawN(side, e.value, 'destroyBothAndDraw');
        } else this._emit('effect_fizzle', { side, effect: e.effect, reason: 'no_target' });
        break;
      }
      case 'fillBoardWithTokens': {
        // Phase 10 永遠の人形劇: 累計破壊数が閾値以上なら空き盤面を
        // トークンで埋め（生成トークンへ疾走付与）、味方全体を強化する。
        const source = sourceUnit?.cardId ?? sourceCardId;
        if (this.destroyedCount[side] < e.value) {
          this._emit('effect_fizzle', { side, effect: e.effect, source,
            reason: 'condition', condition: `destroyedCount>=${e.value}`,
            destroyedCount: this.destroyedCount[side] });
          break;
        }
        const summoned = [];
        while (this.board[side].length < LIMITS.maxBoard) {
          const u = this._summonToken(side, e.tokenId, `summon:${source}`);
          if (!u) break;
          if (e.grantKeyword) this._grantKeyword(side, u, e.grantKeyword, source);
          summoned.push(u.uid);
        }
        const buffAtk = e.buffAtk ?? e.value2 ?? 0;
        const buffHp = e.buffHp ?? e.value2 ?? 0;
        for (const u of this.board[side]) {
          u.atk += buffAtk; u.hp += buffHp; u.maxHp += buffHp;
        }
        this._emit('board_filled', { side, sourceCardId: source,
          summonedUids: summoned, amountAtk: buffAtk, amountHp: buffHp,
          destroyedCount: this.destroyedCount[side] });
        break;
      }
      case 'destroyedTierAwaken': {
        // Phase 10 原初の傀儡・ノクス: 累計破壊数の段階で敵全体破壊・
        // 攻撃力設定（その個体の永続バフとして保持）・疾走付与を行う。
        const source = sourceUnit?.cardId ?? sourceCardId;
        const tier = [...(e.tiers ?? [])]
          .filter(t => this.destroyedCount[side] >= t.min)
          .sort((a, b) => b.min - a.min)[0] ?? null;
        if (!tier || !sourceUnit || !this._unit(side, sourceUnit.uid)) {
          this._emit('effect_fizzle', { side, effect: e.effect, source,
            reason: 'condition', destroyedCount: this.destroyedCount[side] });
          break;
        }
        if (tier.atk !== undefined) sourceUnit.atk = tier.atk;
        if (tier.grantKeyword)
          this._grantKeyword(side, sourceUnit, tier.grantKeyword, source);
        this._emit('tier_awaken', { side, uid: sourceUnit.uid,
          cardId: sourceUnit.cardId, tierMin: tier.min, atk: sourceUnit.atk,
          destroyedCount: this.destroyedCount[side] });
        if (tier.destroyAllEnemies) {
          for (const u of [...this.board[enemy]]) {
            this._emit('destroy_unit', { side: enemy, uid: u.uid,
              cardId: u.cardId, sourceCardId: source });
            u.hp = 0;
          }
        }
        break;
      }
      case 'tieredEnemyBlast': {
        // Phase 10 終演へのカウントダウン: 累計破壊数の段階で敵全体
        // ダメージ量が変わり、最上位段階では継続ダメージを付与する。
        const source = sourceCardId ?? sourceUnit?.cardId;
        const tier = [...(e.tiers ?? [])]
          .filter(t => this.destroyedCount[side] >= t.min)
          .sort((a, b) => b.min - a.min)[0] ?? null;
        if (!tier) {
          this._emit('effect_fizzle', { side, effect: e.effect, source,
            reason: 'condition', destroyedCount: this.destroyedCount[side] });
          break;
        }
        this._emit('tier_blast', { side, sourceCardId: source,
          tierMin: tier.min, amount: tier.damage,
          destroyedCount: this.destroyedCount[side] });
        for (const u of [...this.board[enemy]]) {
          u.hp -= tier.damage;
          this._emit('damage', { side: enemy, uid: u.uid, cardId: u.cardId,
            amount: tier.damage, hp: u.hp, sourceCardId: source });
        }
        if (tier.aura)
          this._grantLeaderAura(side, {
            id: tier.aura.id, kind: tier.aura.kind,
            value: tier.aura.value ?? 1, generateCardId: null, condition: null,
          }, source);
        break;
      }
      case 'damageAllExceptSelf': {
        // 攻撃時トリガー専用（_attack から呼ぶ）。ここでは単体解決のみ。
        const selfUid = sourceUnit?.uid;
        for (let s2 = 0; s2 < 2; s2++)
          for (const u of [...this.board[s2]]) {
            if (u.uid === selfUid) continue;
            u.hp -= e.value;
            this._emit('damage', { side: s2, uid: u.uid, cardId: u.cardId,
              amount: e.value, hp: u.hp,
              sourceCardId: sourceUnit?.cardId ?? sourceCardId });
          }
        break;
      }
      case 'drawThenBottom': {
        // Phase 12 星屑の羅針盤: value枚引いた後、手札value2枚の選択待ちに
        // なる（選択解決は _chooseHand。破壊扱いなし）。手札がなければ不発。
        const source = sourceCardId ?? sourceUnit?.cardId;
        this._drawN(side, e.value, 'effect');
        if (this.winner === null && this.hand[side].length > 0) {
          this.pendingChoice = { side, kind: 'bottomHand',
            sourceCardId: source, count: e.value2 ?? 1 };
          this._emit('hand_choice_pending', { side, sourceCardId: source,
            handCount: this.hand[side].length });
        } else if (this.winner === null) {
          this._emit('effect_fizzle', { side, effect: e.effect,
            source, reason: 'no_hand' });
        }
        break;
      }
      case 'damageDrawIfDestroyed': {
        // Phase 12 時空の断裂: 対象へダメージ。破壊できたら破壊時効果等の
        // 解決後にドローする。
        const f = target && target.uid !== undefined ? this._findUnit(target.uid) : null;
        if (!f || f.side !== enemy) {
          this._emit('effect_fizzle', { side, effect: e.effect, reason: 'no_target' });
          break;
        }
        f.unit.hp -= e.value;
        this._emit('damage', { side: f.side, uid: f.unit.uid,
          cardId: f.unit.cardId, amount: e.value, hp: f.unit.hp,
          sourceCardId: sourceUnit?.cardId ?? sourceCardId });
        const destroyed = f.unit.hp <= 0;
        this._resolveDeaths();
        if (destroyed && this.winner === null)
          this._drawN(side, e.value2 ?? 1, 'damageDrawIfDestroyed');
        break;
      }
      case 'summonCopy': {
        // Phase 12 双星の旅人: 同じカードの追加個体を召喚する。追加個体は
        // 登場時効果を発動せず（無限増殖防止）、デッキ由来ではないため
        // 破壊時はトークンとして扱う（墓地・修理ゲージ・法則・付与の
        // デッキ由来判定に含めない。破壊累計には含める）。
        const source = sourceUnit?.cardId ?? sourceCardId;
        if (!sourceUnit || this.board[side].length >= LIMITS.maxBoard) {
          this._emit('effect_fizzle', { side, effect: e.effect, source,
            reason: 'board_full' });
          break;
        }
        for (let i = 0; i < (e.value ?? 1); i++) {
          if (this.board[side].length >= LIMITS.maxBoard) break;
          const copy = this._makeUnit(side, sourceUnit.cardId,
            { token: false, deckOrigin: false, generated: true,
              source: 'summon-copy', level: sourceUnit.level ?? 1 });
          this.board[side].push(copy);
          this._registerSummon(side, copy);
          if (side === this.current && this.phase === 'battle')
            this.turnStats[side].summons += 1;
          this.ledger.generated.push({ uid: copy.uid,
            cardId: copy.cardId, side, source, turn: this.playerTurns });
          this._emit('summon', { side, uid: copy.uid, cardId: copy.cardId,
            token: true, source: 'summon-copy' });
          this._emit('copy_summoned', { side, uid: copy.uid,
            cardId: copy.cardId, sourceCardId: source,
            sourceUid: sourceUnit.uid });
        }
        break;
      }
      case 'modifyStats': {
        // Phase 12 歪みの錬金術師: 能力値変更（攻撃力+value・HP+value2）。
        // 最大HPも同じだけ変化し、HP0以下は通常の破壊解決で破壊される。
        const f = target && target.uid !== undefined ? this._findUnit(target.uid) : null;
        if (!f) {
          this._emit('effect_fizzle', { side, effect: e.effect, reason: 'no_target' });
          break;
        }
        f.unit.atk = Math.max(0, f.unit.atk + e.value);
        f.unit.hp += e.value2;
        f.unit.maxHp = Math.max(1, f.unit.maxHp + e.value2);
        this._emit('stats_modified', { side: f.side, uid: f.unit.uid,
          cardId: f.unit.cardId, atk: f.unit.atk, hp: f.unit.hp,
          maxHp: f.unit.maxHp, amountAtk: e.value, amountHp: e.value2,
          sourceCardId: sourceUnit?.cardId ?? sourceCardId });
        break;
      }
      case 'drawUpTo': {
        // Phase 12 知識の書庫: 手札がvalue枚になるまで引く。山札が尽きたら
        // そこで止まる（疲労は発生させない）。
        const source = sourceCardId ?? sourceUnit?.cardId;
        let drew = 0;
        while (this.hand[side].length < e.value &&
               this.deck[side].length > 0 && this.winner === null) {
          if (!this._draw(side, 'effect')) break;
          drew += 1;
        }
        if (!drew)
          this._emit('effect_fizzle', { side, effect: e.effect, source,
            reason: this.deck[side].length === 0 ? 'deck_empty' : 'hand_full' });
        break;
      }
      case 'destroyAllUnits': {
        // Phase 12 白紙への回帰: 全ユニットを同時に破壊する。破壊時効果・
        // 反応の順序は既存の破壊解決（ターン陣営→非ターン陣営、盤面順）。
        const source = sourceCardId ?? sourceUnit?.cardId;
        const all = [side, enemy].flatMap(sd =>
          this.board[sd].map(u => ({ side: sd, unit: u })));
        if (!all.length) {
          this._emit('effect_fizzle', { side, effect: e.effect, source,
            reason: 'no_target' });
          break;
        }
        this._emit('destroy_all', { side, sourceCardId: source,
          uids: all.map(x => x.unit.uid) });
        for (const { side: sd, unit } of all) {
          this._emit('destroy_unit', { side: sd, uid: unit.uid,
            cardId: unit.cardId, sourceCardId: source });
          unit.hp = 0;
        }
        break;
      }
      case 'healOtherAllies': {
        // Phase 12 星海の守護者: 自分以外の味方全体を回復（最大HPまで）。
        const targets = this.board[side].filter(u =>
          !sourceUnit || u.uid !== sourceUnit.uid);
        for (const u of targets) {
          const before = u.hp;
          u.hp = Math.min(u.maxHp, u.hp + e.value);
          this._emit('heal_unit', { side, uid: u.uid, cardId: u.cardId,
            amount: u.hp - before, hp: u.hp,
            sourceCardId: sourceUnit?.cardId ?? sourceCardId });
        }
        break;
      }
      case 'destroyRandomEnemyUnit': {
        // Phase 31 永劫の断罪: ランダムな敵フォロワー1体を確定破壊
        const pool = [...this.board[enemy]];
        if (!pool.length) {
          this._emit('effect_fizzle', { side, effect: e.effect,
            source: sourceCardId, reason: 'no_target' });
          break;
        }
        const picked = pool[this.rng.randbelow(pool.length)];
        this._emit('destroy_unit', { side: enemy, uid: picked.uid,
          cardId: picked.cardId, sourceCardId, random: true });
        picked.hp = 0;
        break;
      }
      case 'damageRandomEnemy': {
        // Phase 12 星骸の観測者: ランダムな敵1体へダメージ（決定的乱数）。
        const pool = [...this.board[enemy]];
        if (!pool.length) {
          this._emit('effect_fizzle', { side, effect: e.effect,
            source: sourceUnit?.cardId ?? sourceCardId, reason: 'no_target' });
          break;
        }
        const picked = pool[this.rng.randbelow(pool.length)];
        picked.hp -= e.value;
        this._emit('damage', { side: enemy, uid: picked.uid,
          cardId: picked.cardId, amount: e.value, hp: picked.hp,
          sourceCardId: sourceUnit?.cardId ?? sourceCardId, random: true });
        break;
      }
      case 'drawChain': {
        const chain = this._chainContext ?? this.magic[side].chain;
        this._drawN(side, chain >= (e.chainThreshold ?? 0) ? e.value2 : e.value,
          'effect');
        break;
      }
      case 'damageEnemyAny': {
        const chain = this._chainContext ?? this.magic[side].chain;
        const amount = (chain >= (e.chainThreshold ?? 0) ? e.value2 : e.value) +
          this._applySpellDamageBonus(side, sourceCardId);
        if (target?.kind === 'leader') {
          this.hp[enemy] -= amount;
          this._emit('damage_leader', { side: enemy, amount,
            hp: this.hp[enemy], sourceCardId });
        } else if (target?.uid !== undefined) {
          const f = this._findUnit(target.uid);
          if (f) { f.unit.hp -= amount;
            this._emit('damage', { side: f.side, uid: f.unit.uid,
              cardId: f.unit.cardId, amount, hp: f.unit.hp, sourceCardId }); }
          else this._emit('effect_fizzle', { side, effect: e.effect });
        } else this._emit('effect_fizzle', { side, effect: e.effect });
        break;
      }
      case 'gainMagicOrHeal': {
        if (this.magic[side].power !== null)
          this._gainMagic(side, e.value, sourceCardId);
        else this._healLeader(side, e.value2, 'effect', sourceCardId);
        break;
      }
      case 'buffAndGuard': {
        const f = target && target.uid !== undefined ? this._findUnit(target.uid) : null;
        if (f) {
          f.unit.atk += e.value; f.unit.hp += e.value2; f.unit.maxHp += e.value2;
          this._emit('buff', { side: f.side, uid: f.unit.uid,
            cardId: f.unit.cardId, atk: f.unit.atk, hp: f.unit.hp,
            amountAtk: e.value, amountHp: e.value2, sourceCardId });
          this._grantKeyword(f.side, f.unit, 'guard', sourceCardId);
        } else this._emit('effect_fizzle', { side, effect: e.effect });
        break;
      }
      case 'reduceChant': {
        const entry = this.magic[side].chanting
          .find(c => c.uid === target?.chantUid);
        if (entry) this._reduceChantEntry(side, entry, e.value,
          sourceUnit?.cardId ?? sourceCardId);
        else this._emit('effect_fizzle', { side, effect: e.effect,
          reason: 'no_target' });
        break;
      }
      case 'reduceAllChants': {
        const entries = [...this.magic[side].chanting]
          .sort((a, b) => a.order - b.order);
        for (const entry of entries) {
          if (!this.magic[side].chanting.some(c => c.uid === entry.uid))
            continue;
          this._reduceChantEntry(side, entry, e.value,
            sourceUnit?.cardId ?? sourceCardId);
          if (this.winner !== null) break;
        }
        break;
      }
      case 'delayChantDraw': {
        const entry = this.magic[enemy].chanting
          .find(c => c.uid === target?.chantUid);
        if (entry) {
          entry.remaining = Math.min(MAGIC_SYSTEM.chantMaxRemaining,
            entry.remaining + e.value);
          this._emit('chant_count_changed', { side: enemy, uid: entry.uid,
            cardId: entry.cardId, remaining: entry.remaining,
            source: sourceCardId });
        } else this._emit('effect_fizzle', { side, effect: e.effect,
          reason: 'no_target' });
        this._drawN(side, e.value2, 'effect');
        break;
      }
      case 'consumeChainDamage': {
        const consumed = this.magic[side].chain;
        this.magic[side].chain = 0;
        this._emit('magic_chain_reset', { side, chain: consumed,
          source: sourceCardId });
        const amount = consumed + this._applySpellDamageBonus(side, sourceCardId);
        if (target?.kind === 'leader') {
          this.hp[enemy] -= amount;
          this._emit('damage_leader', { side: enemy, amount,
            hp: this.hp[enemy], sourceCardId });
        } else if (target?.uid !== undefined) {
          const f = this._findUnit(target.uid);
          if (f) { f.unit.hp -= amount;
            this._emit('damage', { side: f.side, uid: f.unit.uid,
              cardId: f.unit.cardId, amount, hp: f.unit.hp, sourceCardId }); }
          else this._emit('effect_fizzle', { side, effect: e.effect });
        } else this._emit('effect_fizzle', { side, effect: e.effect });
        break;
      }
      case 'consumeMagicSequentialDamage': {
        // Phase 34 魔力の連弾: 蓄積魔力をすべて消費し、消費量×value の
        // ダメージを敵フォロワーへ召喚順（summonedTurn→uid）が早い順に
        // 各HP分まで割り振る。余りは敵リーダーへ与えない。
        // 魔力0・ゲージなし（power===null）では不発（カード使用自体は可）。
        const m = this.magic[side];
        if (m.power === null || m.power <= 0) {
          this._emit('effect_fizzle', { side, effect: e.effect,
            source: sourceCardId, reason: m.power === null ? 'no_magic_gauge' : 'no_magic' });
          break;
        }
        const consumed = m.power;
        m.power = 0;
        this._emit('magic_spend', { side, amount: consumed, power: 0,
          source: sourceCardId });
        let remaining = consumed * (e.value ?? 1);
        const targets = [...this.board[enemy]]
          .sort((a, b) => (a.summonedTurn - b.summonedTurn) || (a.uid - b.uid));
        for (const u of targets) {
          if (remaining <= 0) break;
          if (u.hp <= 0) continue;
          const amount = Math.min(remaining, u.hp);
          remaining -= amount;
          u.hp -= amount;
          this._emit('damage', { side: enemy, uid: u.uid, cardId: u.cardId,
            amount, hp: u.hp, sourceCardId });
        }
        break;
      }
      case 'consumeMagicBuffSelfHp': {
        // Phase 34 魔晶の守護騎士: ターン終了時に蓄積魔力をすべて消費し
        // 自身を+0/+X（現在HP・最大HP増加）。魔力0・ゲージなしでは不発。
        const m = this.magic[side];
        if (!sourceUnit || !this._unit(side, sourceUnit.uid)) {
          this._emit('effect_fizzle', { side, effect: e.effect });
          break;
        }
        if (m.power === null || m.power <= 0) {
          this._emit('effect_fizzle', { side, effect: e.effect,
            source: sourceUnit.cardId,
            reason: m.power === null ? 'no_magic_gauge' : 'no_magic' });
          break;
        }
        const consumed = m.power;
        m.power = 0;
        this._emit('magic_spend', { side, amount: consumed, power: 0,
          source: sourceUnit.cardId });
        const amount = consumed * (e.value ?? 1);
        sourceUnit.hp += amount; sourceUnit.maxHp += amount;
        this._emit('buff', { side, uid: sourceUnit.uid,
          cardId: sourceUnit.cardId, atk: sourceUnit.atk, hp: sourceUnit.hp,
          amountAtk: 0, amountHp: amount, source: e.trigger });
        break;
      }
      case 'spendMagicBuffSelfRush': {
        // Phase 34 閃光の魔導剣士: 登場時、魔力が value 以上なら value 消費し
        // 自身を+value2/+0して疾走付与。未満・ゲージなしでは不発（自動判定）。
        const m = this.magic[side];
        if (!sourceUnit || !this._unit(side, sourceUnit.uid)) {
          this._emit('effect_fizzle', { side, effect: e.effect });
          break;
        }
        if (m.power === null || m.power < (e.value ?? 0)) {
          this._emit('effect_fizzle', { side, effect: e.effect,
            source: sourceUnit.cardId,
            reason: m.power === null ? 'no_magic_gauge' : 'no_magic' });
          break;
        }
        m.power -= e.value;
        this._emit('magic_spend', { side, amount: e.value, power: m.power,
          source: sourceUnit.cardId });
        sourceUnit.atk += e.value2 ?? 0;
        this._emit('buff', { side, uid: sourceUnit.uid,
          cardId: sourceUnit.cardId, atk: sourceUnit.atk, hp: sourceUnit.hp,
          amountAtk: e.value2 ?? 0, amountHp: 0, source: e.trigger });
        this._grantKeyword(side, sourceUnit, 'rush', sourceUnit.cardId);
        break;
      }
      case 'enhanceCircle':
        this._enhanceCircle(side, sourceCardId, target?.circleIndex ?? null);
        break;
      case 'enhanceCircleMax':
        this._enhanceCircle(side, sourceUnit?.cardId ?? sourceCardId,
          target?.circleIndex ?? null);
        break;
      case 'enhanceCircleMaxAndRefill': {
        this._enhanceCircle(side, sourceUnit?.cardId ?? sourceCardId,
          target?.circleIndex ?? null);
        if (this.magic[side].power !== null)
          this._gainMagic(side,
            this.magic[side].maxPower - this.magic[side].power,
            sourceUnit?.cardId ?? sourceCardId);
        break;
      }
      case 'cancelEnemyChant': {
        const entry = this.magic[enemy].chanting
          .find(c => c.uid === target?.chantUid);
        if (entry) this._cancelChantEntry(enemy, entry, sourceCardId);
        else this._emit('effect_fizzle', { side, effect: e.effect,
          reason: 'no_target' });
        const chain = this._chainContext ?? this.magic[side].chain;
        if (chain >= (e.chainThreshold ?? 0))
          this._destroyCircle(enemy, sourceCardId);
        break;
      }
      case 'triggerAllChants':
        this._triggerAllChants(side, sourceUnit?.cardId ?? sourceCardId);
        break;
      case 'chainBlast': {
        const amount = e.value;
        this.hp[enemy] -= amount;
        this._emit('damage_leader', { side: enemy, amount,
          hp: this.hp[enemy], sourceCardId: sourceUnit?.cardId ?? sourceCardId });
        for (const u of [...this.board[enemy]]) {
          u.hp -= amount;
          this._emit('damage', { side: enemy, uid: u.uid, cardId: u.cardId,
            amount, hp: u.hp, sourceCardId: sourceUnit?.cardId ?? sourceCardId });
        }
        break;
      }
      case 'copyLastSpell': {
        const last = this.magic[side].lastSpell;
        if (last && last.turn === this.playerTurns &&
            last.cost <= (e.maxCost ?? 0) &&
            CARD_MAP[last.cardId]?.kind === 'spell')
          this._generateCard(side, last.cardId,
            sourceUnit?.cardId ?? sourceCardId);
        else this._emit('effect_fizzle', { side, effect: e.effect,
          reason: 'no_last_spell' });
        break;
      }
      case 'drawAndReduceHandSpell': {
        // Phase 17 禁書の欠片 処理順序: スペル使用→魔力・連鎖加算
        // （_registerSpellUse 済み）→2枚ドロー→連鎖条件判定（追加連鎖
        // 含む実際の連鎖数）→軽減対象スペル選択→コスト軽減。
        this._drawN(side, e.value, 'effect');
        this._resolve();
        if (this.winner !== null) break;
        const chain = this.magic[side].chain;
        if (chain >= (e.chainThreshold ?? 0) &&
            this.hand[side].some(id => CARD_MAP[id]?.kind === 'spell'))
          this.pendingChoice = { side, kind: 'reduceHandSpell',
            sourceCardId, amount: e.value2, count: 1 };
        break;
      }
      case 'swapAtkHp': {
        const f = target && target.uid !== undefined ? this._findUnit(target.uid) : null;
        if (f) {
          const atk = f.unit.atk, hp = f.unit.hp;
          f.unit.atk = hp;
          f.unit.hp = Math.max(1, atk);
          f.unit.maxHp = Math.max(f.unit.maxHp, f.unit.hp);
          this._emit('stats_modified', { side: f.side, uid: f.unit.uid,
            cardId: f.unit.cardId, atk: f.unit.atk, hp: f.unit.hp,
            sourceCardId });
          const chain = this._chainContext ?? this.magic[side].chain;
          if (chain >= (e.chainThreshold ?? 0)) {
            const amount = e.value + this._applySpellDamageBonus(side, sourceCardId);
            f.unit.hp -= amount;
            this._emit('damage', { side: f.side, uid: f.unit.uid,
              cardId: f.unit.cardId, amount, hp: f.unit.hp, sourceCardId });
          }
        } else this._emit('effect_fizzle', { side, effect: e.effect });
        break;
      }
      case 'damageSelfLeader': {
        // Phase 48 自傷は中央処理へ集約（回数・累計・血晶・反応）
        this._damageSelfLeader(side, e.value, sourceCardId);
        break;
      }
      case 'banishAllEnemy': {
        // 消滅: 墓地へ送らず破壊時効果・破壊数も発生させない
        const units = [...this.board[enemy]];
        this.board[enemy] = [];
        for (const u of units) {
          this.ledger.vanished.push({ uid: u.uid, cardId: u.cardId,
            side: u.ownerSide ?? enemy, reason: 'banish',
            turn: this.playerTurns, level: u.level ?? 1,
            deckOrigin: !!u.deckOrigin, generated: !!u.generated });
          this._emit('banish', { side: enemy, uid: u.uid, cardId: u.cardId,
            sourceCardId });
        }
        break;
      }
      case 'drawEvery3Spells': {
        if (this.magic[side].spellsThisTurn % 3 === 0 &&
            this.magic[side].spellsThisTurn > 0)
          this._drawN(side, e.value, 'effect');
        break;
      }
      case 'circleCountBlast': {
        // Phase 43 アルカナ: ターン終了時、魔法陣の数×valueを敵全体へ
        const count = this.magic[side].circles.length;
        if (count > 0) {
          const amount = e.value * count;
          for (const u of [...this.board[enemy]]) {
            u.hp -= amount;
            this._emit('damage', { side: enemy, uid: u.uid, cardId: u.cardId,
              amount, hp: u.hp,
              sourceCardId: sourceUnit?.cardId ?? sourceCardId });
          }
        }
        break;
      }
      case 'extraChainFirst':
      case 'chantResolveDrawBuff':
        break; // 常時効果は各処理側で参照する
      case 'swapBoards': {
        // Phase 12 鏡界反転（汎用支配権変更）: 両盤面を一括で入れ替える。
        // 召喚・破壊扱いにせず、破壊累計・登場時/破壊時効果は発生しない。
        // 能力値・付与キーワード・攻撃済み・召喚ターンは維持し、常時付与
        // （static）は新しい盤面で再計算される。元所有者は変わらず、
        // 破壊時の墓地・手札戻し先は元所有者になる。リーダー付与は対象外。
        const source = sourceCardId ?? sourceUnit?.cardId;
        const before = [this.board[0].length, this.board[1].length];
        const tmp = this.board[0];
        this.board[0] = this.board[1];
        this.board[1] = tmp;
        for (let sd = 0; sd < 2; sd++)
          for (const u of this.board[sd])
            u.controlChangedTurn =
              this.ownerSideOf(u, sd) !== sd ? this.playerTurns : null;
        this._emit('board_swapped', { side, sourceCardId: source,
          countsBefore: before,
          countsAfter: [this.board[0].length, this.board[1].length],
          allyUids: this.board[side].map(u => u.uid),
          enemyUids: this.board[enemy].map(u => u.uid) });
        break;
      }

      // ---------- Phase 48 月影の国 新規効果 ----------
      case 'healLeaderByPhase': {
        const amount = this.moon.phase === 'night' ? e.value2 : e.value;
        this._healLeader(side, amount, e.trigger, sourceCardId);
        break;
      }
      case 'setDayNight': {
        this._setDayNight(e.phase, sourceCardId ?? 'card');
        break;
      }
      case 'toggleDayNight': {
        this._toggleDayNight(sourceCardId ?? 'card');
        break;
      }
      case 'chooseDayNight': {
        const ph = target?.dayNight;
        if (ph === 'day' || ph === 'night')
          this._setDayNight(ph, sourceCardId ?? 'card');
        else this._emit('effect_fizzle', { side, effect: e.effect });
        break;
      }
      case 'stopNaturalDayNight': {
        this.moon.naturalStoppedUntil = { side,
          ownTurn: this.ownTurns[side] + 1 };
        this._emit('day_night_stop', { side, phase: this.moon.phase,
          roundsUntilSwitch: this.moon.roundsUntilSwitch,
          sourceCardId });
        break;
      }
      case 'gainBloodCrystalOrHeal': {
        if (this.moon.bloodCrystal[side] === null)
          this._healLeader(side, e.value2 ?? 2, e.trigger, sourceCardId);
        else this._gainBloodCrystal(side, e.value ?? 1, sourceCardId);
        break;
      }
      case 'selfHarmAndDraw': {
        this._damageSelfLeader(side, e.value, sourceCardId);
        if (this.winner === null) this._drawN(side, e.value2 ?? 1, e.trigger);
        break;
      }
      case 'buffAndKeyword': {
        const t = target ? this._unit(target.side, target.uid) : null;
        if (t && target.side === side) {
          t.atk += e.value; t.hp += e.value2 ?? 0;
          t.maxHp += e.value2 ?? 0;
          if (e.keyword) this._grantKeyword(side, t, e.keyword, sourceCardId);
          this._emit('buff', { side, uid: t.uid, cardId: t.cardId,
            atk: t.atk, hp: t.hp, amountAtk: e.value,
            amountHp: e.value2 ?? 0, keyword: e.keyword ?? null,
            source: e.trigger });
        } else this._emit('effect_fizzle', { side, effect: e.effect });
        break;
      }
      case 'damageAllEnemyByPhase': {
        const amount = this.moon.phase === 'day' ? e.value : e.value2;
        const enemy = this._other(side);
        for (const u of [...this.board[enemy]]) {
          u.hp -= amount;
          this._emit('damage', { side: enemy, uid: u.uid,
            cardId: u.cardId, amount, hp: u.hp, sourceCardId });
        }
        break;
      }
      case 'summonCardCopy': {
        for (let i = 0; i < (e.value ?? 1); i++)
          this._summonCardCopy(side, e.summonCardId,
            sourceCardId);
        break;
      }
      case 'damageRandomEnemyOrLeader': {
        const enemy = this._other(side);
        const alive = this.board[enemy].filter(u => u.hp > 0);
        if (alive.length) {
          const t = alive[this.rng.randbelow(alive.length)];
          t.hp -= e.value;
          this._emit('damage', { side: enemy, uid: t.uid,
            cardId: t.cardId, amount: e.value, hp: t.hp, sourceCardId });
        } else {
          this.hp[enemy] -= e.value2 ?? 1;
          this._emit('damage_leader', { side: enemy,
            amount: e.value2 ?? 1, hp: this.hp[enemy], sourceCardId });
        }
        break;
      }
      case 'bloodCrystalBlast': {
        const enemy = this._other(side);
        const held = this.moon.bloodCrystal[side];
        const hits = held === null || held <= 0 ? 1 : held;
        if (held !== null && held > 0)
          this._spendBloodCrystal(side, held, sourceCardId);
        for (let i = 0; i < hits; i++) {
          const alive = this.board[enemy].filter(u => u.hp > 0);
          if (!alive.length) break;
          const t = alive[this.rng.randbelow(alive.length)];
          t.hp -= e.value ?? 2;
          this._emit('damage', { side: enemy, uid: t.uid,
            cardId: t.cardId, amount: e.value ?? 2, hp: t.hp,
            sourceCardId });
          this._resolveDeaths();
          if (this.winner !== null) break;
        }
        break;
      }
      case 'nightTurnBlast': {
        const amount = this.moon.nightTurns[side];
        const enemy = this._other(side);
        if (amount <= 0) {
          this._emit('effect_fizzle', { side, effect: e.effect,
            reason: 'no_night_turns' });
          break;
        }
        for (const u of [...this.board[enemy]]) {
          u.hp -= amount;
          this._emit('damage', { side: enemy, uid: u.uid,
            cardId: u.cardId, amount, hp: u.hp, sourceCardId });
        }
        this.hp[enemy] -= amount;
        this._emit('damage_leader', { side: enemy, amount,
          hp: this.hp[enemy], sourceCardId });
        break;
      }
      case 'fillBoardKnightsBuffHeal': {
        while (this.board[side].length < LIMITS.maxBoard) {
          const u = this._summonCardCopy(side, e.summonCardId,
            sourceCardId);
          if (!u) break;
        }
        for (const u of [...this.board[side]]) {
          u.hp += e.value2 ?? 2; u.maxHp += e.value2 ?? 2;
          this._emit('buff', { side, uid: u.uid, cardId: u.cardId,
            atk: u.atk, hp: u.hp, amountAtk: 0,
            amountHp: e.value2 ?? 2, source: e.trigger });
        }
        this._healLeader(side, e.value ?? 3, e.trigger, sourceCardId);
        break;
      }
      case 'healEnemyLeader': {
        this._healLeader(this._other(side), e.value, e.trigger,
          sourceCardId);
        break;
      }
      case 'buffOtherAlliesGuard': {
        for (const u of [...this.board[side]]) {
          if (sourceUnit && u.uid === sourceUnit.uid) continue;
          u.hp += e.value2 ?? 0; u.maxHp += e.value2 ?? 0;
          this._grantKeyword(side, u, 'guard', sourceCardId);
          this._emit('buff', { side, uid: u.uid, cardId: u.cardId,
            atk: u.atk, hp: u.hp, amountAtk: 0,
            amountHp: e.value2 ?? 0, keyword: 'guard', source: e.trigger });
        }
        break;
      }
      case 'moonGuardianSummon': {
        // 昼: 墓地の3コスト以下フォロワーを重複選択可でランダム2体召喚。
        // 墓地は消費せず、登場時効果は発動しない。+0/+2と防壁を付与。
        const eligible = this.graveyard[side].filter(id => {
          const c = CARD_MAP[id];
          return c && c.kind === 'unit' && !c.token && c.cost <= 3;
        });
        if (!eligible.length ||
            this.board[side].length >= LIMITS.maxBoard) {
          this._emit('effect_fizzle', { side, effect: e.effect,
            reason: eligible.length ? 'board_full' : 'no_eligible' });
          break;
        }
        for (let i = 0; i < 2; i++) {
          if (this.board[side].length >= LIMITS.maxBoard) break;
          const pick = eligible[this.rng.randbelow(eligible.length)];
          const u = this._summonCardCopy(side, pick,
            sourceCardId);
          if (!u) break;
          u.hp += 2; u.maxHp += 2;
          this._grantKeyword(side, u, 'guard', sourceCardId);
          this._emit('buff', { side, uid: u.uid, cardId: u.cardId,
            atk: u.atk, hp: u.hp, amountAtk: 0, amountHp: 2,
            keyword: 'guard', source: e.trigger });
        }
        break;
      }
      case 'destroyUpToTwoEnemyUnits': {
        const targets = Array.isArray(target?.targets) ? target.targets : [];
        for (const t of targets.slice(0, 2)) {
          const u = this._unit(t.side, t.uid);
          if (!u || t.side === side) continue;
          u.hp = 0;
          this._emit('destroy_unit', { side: t.side, uid: u.uid,
            cardId: u.cardId, sourceCardId });
        }
        break;
      }
      case 'destroyAllEnemyUnits': {
        const enemy = this._other(side);
        for (const u of [...this.board[enemy]]) {
          u.hp = 0;
          this._emit('destroy_unit', { side: enemy, uid: u.uid,
            cardId: u.cardId, sourceCardId });
        }
        break;
      }
      default: throw new Error(`unknown effect ${e.effect}`);
    }
    this._resolveDeaths();
  }

  _attack(side, { uid, target }) {
    const attacker = this._unit(side, uid);
    attacker.attacked = true;
    const enemy = this._other(side);
    if (target.kind === 'leader') {
      // 解決順序: 1) リーダーへの攻撃ダメージ 2) 攻撃時効果
      // （レクイエム: 自身を除く全ユニットへダメージ）3) 破壊解決。
      // リーダーHPが0以下になっても攻撃時効果は解決してから勝敗判定する。
      const dealtLeader = Math.min(attacker.atk, Math.max(0, this.hp[enemy]));
      this.hp[enemy] -= attacker.atk;
      this._emit('attack_leader', { side, uid, cardId: attacker.cardId, amount: attacker.atk, hp: this.hp[enemy] });
      this._applyLifesteal(side, attacker, dealtLeader);
      const atkCard = this._card(side, attacker.cardId, attacker.level ?? 1);
      for (const e of atkCard.effects) {
        if (e.trigger !== 'onAttackLeader') continue;
        this._trackEffect(e.effect);
        this._emit('attack_trigger', { side, uid, cardId: attacker.cardId,
          effect: e.effect, amount: e.value });
        this._applyEffect(side, e, null, attacker);
      }
    } else {
      const defender = this._unit(enemy, target.uid);
      const dealtUnit = Math.min(attacker.atk, Math.max(0, defender.hp));
      defender.hp -= attacker.atk;
      attacker.hp -= defender.atk;
      this._applyLifesteal(side, attacker, dealtUnit);
      this._emit('attack_unit', { side, uid, cardId: attacker.cardId,
        targetUid: defender.uid, targetCardId: defender.cardId,
        dealt: attacker.atk, taken: defender.atk, attackerHp: attacker.hp, defenderHp: defender.hp });
    }
  }

  _leaderSkill(side, action = {}) {
    // Phase 55 ロゼリア4種選択式（A案: skillUsed で毎ターン1つだけに制限）
    const actives = this.leaders[side].actives;
    if (Array.isArray(actives) && actives.length) {
      const sk = actives.find(x => x.skillId === action.skillId);
      if (!sk) throw new Error(`unknown leader skillId: ${action.skillId}`);
      this.skillUsed[side] = true;
      this._emit('leader_skill', { side, name: sk.name, skillId: sk.skillId,
        cost: 0, target: action.target ?? null });
      const held = this.moon.bloodCrystal[side] ?? 0;
      if (sk.effect === 'roseliaBloodPrice') {
        this._spendBloodCrystal(side, sk.bloodCrystalCost ?? 1, 'leader-skill');
        // 自傷1（血晶+1・自傷回数・反応を含む）→ 1ドロー。
        // 自傷で勝敗が確定したらドローしない。
        this._damageSelfLeader(side, 1, null);
        if (this.winner === null) this._drawN(side, 1, 'leader_skill');
      } else if (sk.effect === 'roseliaToggleDayNight') {
        this._spendBloodCrystal(side, sk.bloodCrystalCost ?? 1, 'leader-skill');
        this._toggleDayNight('leader-skill');
      } else if (sk.effect === 'roseliaCrimsonBlessing') {
        this._spendBloodCrystal(side, sk.bloodCrystalCost ?? 2, 'leader-skill');
        const u = this._unit(side, action.target?.uid);
        if (u && u.hp > 0) {
          u.atk += 1; u.hp += 1; u.maxHp += 1;
          this._emit('buff', { side, uid: u.uid, cardId: u.cardId,
            atk: u.atk, hp: u.hp, amountAtk: 1, amountHp: 1,
            source: 'leader-skill' });
          this._grantKeyword(side, u, 'lifesteal', 'leader-skill');
        }
      } else if (sk.effect === 'roseliaBloodCrystalRelease') {
        const amount = held;
        this._spendBloodCrystal(side, amount, 'leader-skill');
        const enemy = this._other(side);
        const u = this._unit(enemy, action.target?.uid);
        if (u && u.hp > 0 && amount > 0) {
          u.hp -= amount;
          this._emit('damage', { side: enemy, uid: u.uid,
            cardId: u.cardId, amount, hp: u.hp,
            sourceCardId: null, source: 'leader-skill' });
          this._resolveDeaths();
        }
      }
      return;
    }
    const active = this.leaders[side].active;
    this.mana[side] -= active.cost ?? 0;
    this.skillUsed[side] = true;
    this._emit('leader_skill', { side, name: active.name, cost: active.cost ?? 0,
      target: action.target ?? null });
    if (active.effect === 'installMagicCircle') {
      this.magic[side].power -= active.magicCost ?? 0;
      this._emit('magic_spend', { side, amount: active.magicCost ?? 0,
        power: this.magic[side].power, source: 'leader-skill' });
      this._setCircle(side, action.target.circleId, 'leader-skill',
        action.target.replaceIndex ?? null);
    }
    else if (active.effect === 'draw') this._drawN(side, active.value, 'leader_skill');
    else if (active.effect === 'toggleDayNightDraw') {
      this._spendBloodCrystal(side, active.bloodCrystalCost ?? 0,
        'leader-skill');
      this._toggleDayNight('leader-skill');
      if (this.winner === null) this._drawN(side, active.value ?? 1, 'leader_skill');
    }
    else if (active.effect === 'endlessNight') {
      // Phase 54 覚醒アクティブ「終わらない夜」: 血晶4消費、夜へ変更、
      // 敵リーダーと敵フォロワーすべてに2ダメージ、自分のHP2回復。
      this._spendBloodCrystal(side, active.bloodCrystalCost ?? 0,
        'leader-skill');
      this._setDayNight('night', 'leader-skill');
      if (this.winner === null) {
        const enemy = this._other(side);
        const amount = active.value ?? 2;
        this.hp[enemy] -= amount;
        this._emit('damage_leader', { side: enemy, amount,
          hp: this.hp[enemy], sourceCardId: null, source: 'leader-skill' });
        for (const u of [...this.board[enemy]]) {
          if (u.hp <= 0) continue;
          u.hp -= amount;
          this._emit('damage', { side: enemy, uid: u.uid,
            cardId: u.cardId, amount, hp: u.hp,
            sourceCardId: null, source: 'leader-skill' });
        }
        this._healLeader(side, amount, 'leader-skill');
        this._resolveDeaths();
      }
    }
    else if (['resurrect', 'resummon'].includes(active.effect)) {
      this.gauge[side] -= active.gaugeCost ?? 0;
      this._emit('gauge_spend', { side, gauge: this.gauge[side], spent: active.gaugeCost ?? 0 });
      this._resurrectInstance(side, action.target.graveyardUid, 'leader-skill');
    }
  }

  // ---------- observation ----------
  observation(side) {
    this._ensureState();
    const enemy = this._other(side);
    const pub = s => ({
      leader: this.leaders[s].leaderId, name: this.leaders[s].name,
      hp: this.hp[s], maxHp: this.maxHp[s], mana: this.mana[s], maxMana: this.maxMana[s],
      handCount: this.hand[s].length, deckCount: this.deck[s].length, maxHand: this.maxHandFor(s),
      board: this.board[s].map(u => ({ ...u,
        keywords: this.effectiveKeywords(s, u),
        grantedKeywords: [...(u.grantedKeywords ?? [])],
        canAttack: s === this.current && this.canAttack(u, s),
        canAttackLeader: s === this.current && this.canAttackLeader(u, s) })),
      graveyard: [...this.graveyard[s]],
      graveyardInstances: structuredClone(this.graveyardInstances[s]),
      fatigue: this.fatigue[s], skillUsed: this.skillUsed[s], burnedCount: this.burned[s].length,
      gauge: this.gauge[s], destroyedCount: this.destroyedCount[s],
      leaderAuras: structuredClone(this.leaderAuras[s]),
      magic: structuredClone(this.magic[s]),
      destroyedDeckCount: this.destroyedDeckCount[s],
    });
    return {
      schema: OBS_SCHEMA, actionSchema: ACTION_SCHEMA, gameId: GAME_ID, rulesVersion: RULES_VERSION,
      phase: this.phase, side, current: this.current, firstPlayer: this.firstPlayer,
      playerTurns: this.playerTurns, ownTurns: [...this.ownTurns], winner: this.winner,
      turnStats: structuredClone(this.turnStats),
      self: { ...pub(side), hand: [...this.hand[side]],
        handGenerated: [...this.handGenerated[side]],
        handLevels: [...this.handCardLevels[side]],
        handCosts: this.hand[side].map((id, i) =>
          this.effectiveCost(side, id, this.handCardLevels[side][i] ?? 1, i)) },
      opponent: pub(enemy), // 敵手札は枚数のみ（中身は含めない）
      leaderActive: this.leaders[side].active ? { ...this.leaders[side].active } : null,
      leaderActives: Array.isArray(this.leaders[side].actives)
        ? structuredClone(this.leaders[side].actives) : null,
      leaderPassive: this.leaders[side].passive ? { ...this.leaders[side].passive } : null,
      opponentLeaderPassive: this.leaders[enemy].passive
        ? { ...this.leaders[enemy].passive } : null,
      leaderFormName: this.leaders[side].formName ?? null,
      opponentLeaderFormName: this.leaders[enemy].formName ?? null,
      leaderLevels: [this.leaders[0].level ?? 1, this.leaders[1].level ?? 1],
      cardLevels: structuredClone(this.cardLevels),
      gauge: [...this.gauge],
      destroyedCount: [...this.destroyedCount],
      destroyedDeckCount: [...this.destroyedDeckCount],
      law: this.law, lawCounter: this.lawCounter,
      boss: this.boss ? structuredClone(this.boss) : null,
      fusionSide: this.fusionSide ?? null,
      bossState: this.bossState ? structuredClone(this.bossState) : null,
      enemyAbility: this.enemyAbility ? { ...this.enemyAbility } : null,
      enemyAwakening: this.enemyAwakening ? { ...this.enemyAwakening } : null,
      enemyAwakeningState: this.enemyAwakeningState
        ? { ...this.enemyAwakeningState } : null,
      enemyCircle: this.enemyCircle ? { ...this.enemyCircle } : null,
      enemyAppearance: this.enemyAppearance ? { ...this.enemyAppearance } : null,
      announcements: this.announcements(),
      dayNight: this.dayNightEnabled ? {
        phase: this.moon.phase,
        roundsUntilSwitch: this.moon.roundsUntilSwitch,
        naturalStopped: !!this.moon.naturalStoppedUntil,
        selfHarmCount: [...this.moon.selfHarmCount],
        selfHarmDamage: [...this.moon.selfHarmDamage],
        nightTurns: [...this.moon.nightTurns],
        bloodCrystal: [...this.moon.bloodCrystal],
        bloodCrystalMax: [...this.moon.bloodCrystalMax],
        bloodCrystalGained: [...this.moon.bloodCrystalGained],
      } : null,
      runEffects: structuredClone(this.runEffects),
      firstSummonDiscountUsed: this.firstSummonDiscountUsed,
      ledger: structuredClone(this.ledger),
      guardStalemate: [...this.guardStalemate],
      leaderAuras: structuredClone(this.leaderAuras),
      magic: structuredClone(this.magic),
      pendingChoice: this.pendingChoice ? { ...this.pendingChoice } : null,
      publicEvents: this.publicEvents.map(e => ({ ...e })),
    };
  }

  result() {
    this._ensureState();
    const winner = this.winner === null ? null
      : this.winner === 'draw' ? 'draw' : this.winner === 0 ? 'player' : 'enemy';
    // 祝福「ぬいぐるみの安心感」: 勝利時回復はラン層が結果から適用する
    const victoryHeal = winner === 'player' && this._hasBlessing('plush-comfort') ? 3 : 0;
    return { winner, hp: [...this.hp], maxHp: [...this.maxHp],
      playerTurns: this.playerTurns, actionCount: this.actionCount,
      victoryHeal,
      hpAfterVictoryHeal: [Math.min(this.maxHp[0], this.hp[0] + victoryHeal), this.hp[1]],
      gauge: [...this.gauge], destroyedCount: [...this.destroyedCount],
      destroyedDeckCount: [...this.destroyedDeckCount], lawCounter: this.lawCounter,
      leaderAuras: structuredClone(this.leaderAuras),
      magic: structuredClone(this.magic),
      bossState: this.bossState ? structuredClone(this.bossState) : null,
      runEffects: structuredClone(this.runEffects) };
  }

  // ---------- serialize / clone ----------
  serialize() {
    this._ensureState();
    for (let side = 0; side < 2; side++) {
      while (this.deckGenerated[side].length > this.deck[side].length)
        this.deckGenerated[side].pop();
      while (this.deckGenerated[side].length < this.deck[side].length)
        this.deckGenerated[side].push(false);
    }
    for (let side = 0; side < 2; side++)
      for (const [levels, zone] of [[this.deckCardLevels, this.deck],
                                    [this.handCardLevels, this.hand],
                                    [this.burnedCardLevels, this.burned]]) {
        while (levels[side].length > zone[side].length) levels[side].pop();
        while (levels[side].length < zone[side].length)
          levels[side].push(this.cardLevels?.[side]?.[zone[side][levels[side].length]] ?? 1);
      }
    return { schema: STATE_SCHEMA, gameId: GAME_ID, version: GAME_VERSION, rulesVersion: RULES_VERSION,
      config: structuredClone(this.config), seed: this.seed, firstPlayer: this.firstPlayer,
      leaders: structuredClone(this.leaders), maxHp: [...this.maxHp], hp: [...this.hp],
      deck: this.deck.map(d => [...d]), hand: this.hand.map(h => [...h]),
      deckGenerated: this.deckGenerated.map(d => [...d]),
      pendingChoice: this.pendingChoice ? { ...this.pendingChoice } : null,
      handGenerated: this.handGenerated.map(h => [...h]),
      turnStats: structuredClone(this.turnStats),
      effectUses: structuredClone(this.effectUses),
      deckCardLevels: this.deckCardLevels.map(d => [...d]),
      handCardLevels: this.handCardLevels.map(h => [...h]),
      burnedCardLevels: this.burnedCardLevels.map(b => [...b]),
      board: structuredClone(this.board), graveyard: this.graveyard.map(g => [...g]),
      graveyardInstances: structuredClone(this.graveyardInstances),
      burned: this.burned.map(b => [...b]), mana: [...this.mana], maxMana: [...this.maxMana],
      ownTurns: [...this.ownTurns], fatigue: [...this.fatigue], skillUsed: [...this.skillUsed],
      passiveDone: [...this.passiveDone], current: this.current, playerTurns: this.playerTurns,
      phase: this.phase, mulliganDone: this.mulliganDone, winner: this.winner,
      actionCount: this.actionCount, nextUid: this.nextUid, nextGraveOrder: this.nextGraveOrder,
      destroyedCount: [...this.destroyedCount], destroyedDeckCount: [...this.destroyedDeckCount],
      gauge: [...this.gauge], lawCounter: this.lawCounter,
      boss: this.boss ? structuredClone(this.boss) : null,
      fusionSide: this.fusionSide ?? null,
      bossState: this.bossState ? structuredClone(this.bossState) : null,
      enemyAbility: this.enemyAbility ? { ...this.enemyAbility } : null,
      enemyAbilityState: this.enemyAbilityState
        ? { ...this.enemyAbilityState } : null,
      enemyAwakening: this.enemyAwakening ? { ...this.enemyAwakening } : null,
      enemyAwakeningState: this.enemyAwakeningState
        ? { ...this.enemyAwakeningState } : null,
      enemyCircle: this.enemyCircle ? { ...this.enemyCircle } : null,
      enemyAppearance: this.enemyAppearance ? { ...this.enemyAppearance } : null,
      law: this.law, cardLevels: structuredClone(this.cardLevels),
      runEffects: structuredClone(this.runEffects),
      ledger: structuredClone(this.ledger),
      guardStalemate: [...this.guardStalemate],
      guardTurnSnapshot: structuredClone(this.guardTurnSnapshot),
      leaderAuras: structuredClone(this.leaderAuras),
      magic: structuredClone(this.magic),
      moon: structuredClone(this.moon),
      handCostDelta: this.handCostDelta.map(d => [...d]),
      nextChantOrder: this.nextChantOrder,
      firstSummonDiscountUsed: this.firstSummonDiscountUsed,
      publicEvents: structuredClone(this.publicEvents), rngState: this.rng.getState() };
  }
  static deserialize(data) {
    const fail = msg => { throw new Error(`invalid saved state: ${msg}`); };
    const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
    const isInt = v => Number.isInteger(v);
    const pair = (v, name) => { if (!Array.isArray(v) || v.length !== 2) fail(`${name} must be an array of 2`); return v; };
    if (!isObj(data)) fail('state must be an object');
    data = structuredClone(data);
    if (data.schema !== STATE_SCHEMA) fail(`bad state schema: ${data.schema}`);
    if (data.gameId !== GAME_ID) fail(`bad gameId: ${data.gameId}`);
    if (!SUPPORTED_GAME_VERSIONS.includes(data.version)) fail(`unsupported game version: ${data.version}`);
    if (!SUPPORTED_RULES_VERSIONS.includes(data.rulesVersion)) fail(`unsupported rulesVersion: ${data.rulesVersion}`);
    if (![0, 1].includes(data.firstPlayer)) fail('firstPlayer must be 0 or 1');
    if (![0, 1].includes(data.current)) fail('current must be 0 or 1');
    if (!['mulligan', 'battle', 'finished'].includes(data.phase)) fail(`bad phase: ${data.phase}`);
    if (!(data.winner === null || data.winner === 0 || data.winner === 1 || data.winner === 'draw'))
      fail(`bad winner: ${data.winner}`);
    if (typeof data.mulliganDone !== 'boolean') fail('mulliganDone must be boolean');
    if (data.phase === 'mulligan' && (data.mulliganDone || data.winner !== null)) fail('mulligan phase inconsistent');
    if (data.phase !== 'mulligan' && !data.mulliganDone) fail('battle/finished requires mulliganDone');
    if (data.phase === 'finished' && data.winner === null) fail('finished requires winner');
    if (data.phase !== 'finished' && data.winner !== null) fail('winner set before finish');
    if (!isInt(data.playerTurns) || data.playerTurns < 0 || data.playerTurns > LIMITS.maxPlayerTurns)
      fail('playerTurns out of range');
    if (!isInt(data.actionCount) || data.actionCount < 0) fail('actionCount out of range');
    if (!isInt(data.nextUid) || data.nextUid < 1) fail('nextUid out of range');
    if (!(typeof data.seed === 'number' && Number.isFinite(data.seed)) && typeof data.seed !== 'string')
      fail('seed must be a finite number or string');

    // config / leaders（旧セーブの欠けた新フィールドはデフォルト補完）
    const cfg = data.config;
    if (!isObj(cfg)) fail('config must be an object');
    if (cfg.firstPlayer !== data.firstPlayer) fail('config.firstPlayer mismatch');
    if (cfg.seed !== data.seed) fail('config.seed mismatch');
    if (typeof cfg.shuffle !== 'boolean') fail('config.shuffle must be boolean');
    if (cfg.mulliganShuffle === undefined) cfg.mulliganShuffle = true;
    if (typeof cfg.mulliganShuffle !== 'boolean') fail('config.mulliganShuffle must be boolean');
    if (cfg.dayNight === undefined) cfg.dayNight = false;
    if (typeof cfg.dayNight !== 'boolean') fail('config.dayNight must be boolean');
    for (const k of ['deckSize', 'maxCopies'])
      if (!(cfg[k] === null || (isInt(cfg[k]) && cfg[k] > 0))) fail(`config.${k} invalid`);
    // Beta 0.2 deckSizes（旧セーブは deckSize 両陣営として旧ルール継続）
    if (cfg.deckSizes === undefined)
      cfg.deckSizes = [cfg.deckSize, cfg.enemyDeckSize ?? cfg.deckSize];
    if (!Array.isArray(cfg.deckSizes) || cfg.deckSizes.length !== 2 ||
        cfg.deckSizes.some(v => !(v === null || (isInt(v) && v > 0))))
      fail('config.deckSizes invalid');
    if (cfg.enemyDeckSize === undefined) cfg.enemyDeckSize = cfg.deckSizes[1];
    if (cfg.deckSize !== cfg.deckSizes[0] || cfg.enemyDeckSize !== cfg.deckSizes[1])
      fail('config deck size mismatch');
    try {
      cfg.cardLevels = normalizeCardLevels(cfg.cardLevels ?? null);
      cfg.boss = normalizeBoss(cfg.boss ?? null);
      cfg.enemyAbility = normalizeEnemyAbility(cfg.enemyAbility ?? null);
      cfg.enemyAwakening = normalizeEnemyAwakening(cfg.enemyAwakening ?? null);
      cfg.enemyCircle = normalizeEnemyCircle(cfg.enemyCircle ?? null);
      cfg.enemyAppearance = normalizeEnemyAppearance(cfg.enemyAppearance ?? null);
      cfg.law = normalizeLaw(cfg.law ?? null);
      cfg.runEffects = normalizeRunEffects(cfg.runEffects ?? null);
    } catch (e) { fail(e.message); }
    if (cfg.effectChainLimit === undefined) cfg.effectChainLimit = DEFAULT_EFFECT_CHAIN_LIMIT;
    if (!isInt(cfg.effectChainLimit) || cfg.effectChainLimit < 0) fail('config.effectChainLimit invalid');
    pair(cfg.decks, 'config.decks'); pair(cfg.leaders, 'config.leaders'); pair(data.leaders, 'leaders');
    const checkLeaders = (leaders, label) => leaders.forEach((l, i) => {
      if (!isObj(l) || typeof l.leaderId !== 'string' || !l.leaderId ||
          typeof l.name !== 'string' || !l.name || !isInt(l.maxHp) || l.maxHp <= 0)
        fail(`${label}[${i}] invalid`);
      for (const k of ['passive', 'active'])
        if (!(l[k] === null || isObj(l[k]))) fail(`${label}[${i}].${k} invalid`);
      if (l.active && (!isInt(l.active.cost) || l.active.cost < 0 || l.active.cost > LIMITS.maxMana))
        fail(`${label}[${i}].active.cost invalid`);
    });
    checkLeaders(cfg.leaders, 'config.leaders'); checkLeaders(data.leaders, 'leaders');
    if (JSON.stringify(cfg.leaders.map(l => l.leaderId)) !== JSON.stringify(data.leaders.map(l => l.leaderId)))
      fail('leaderId mismatch between config and leaders');
    // Phase 55 旧セーブ移行: リーダー・ロゼリアの暫定スキル（血晶3切替+ドロー）
    // を確定能力（二つの血統＋4種選択式）へ置き換える。HP・血晶・盤面は維持。
    for (const leaders of [cfg.leaders, data.leaders])
      for (const l of leaders) {
        // 使用時の名前は「血の女王ロザリア」（敵ボス名は変更しない）
        if (l.leaderId === 'roselia') l.name = '血の女王ロザリア';
        if (l.leaderId === 'roselia' && !Array.isArray(l.actives)) {
          l.passive = structuredClone(ROSELIA_PASSIVE);
          l.actives = structuredClone(ROSELIA_ACTIVES);
          l.active = { name: 'リーダースキル（4種選択）', trigger: 'active',
            target: 'none', condition: null, effect: 'roseliaSkillChoice',
            value: 1, cost: 0, oncePerTurn: true,
            text: '血晶を消費して4種のスキルから1つを選ぶ（1ターンに1つまで）' };
          if (!l.bloodCrystal)
            l.bloodCrystal = { initial: 1, max: 5, gainPerTurnCap: 3 };
        }
      }
    for (let s = 0; s < 2; s++) {
      try { validateDeck(cfg.decks[s], `config.decks[${s}]`, { deckSize: cfg.deckSizes[s], maxCopies: cfg.maxCopies }); }
      catch (e) { fail(e.message); }
    }
    // トップレベルの boss/law/runEffects は config と一致させる（欠落時は config から補完）
    if (data.cardLevels === undefined) data.cardLevels = structuredClone(cfg.cardLevels);
    try {
      if (JSON.stringify(normalizeCardLevels(data.cardLevels)) !== JSON.stringify(cfg.cardLevels))
        fail('cardLevels mismatch with config');
    } catch (e) { if (/invalid saved state/.test(e.message)) throw e; fail(e.message); }
    data.cardLevels = structuredClone(cfg.cardLevels);
    try {
      cfg.deckLevels = normalizeDeckLevels(cfg.deckLevels ?? null, cfg.decks, cfg.cardLevels);
    } catch (e) { fail(e.message); }
    if (cfg.fusionSide === undefined) {
      const enemySide = [0, 1].find(s => data.leaders?.[s]?.enemyKind);
      cfg.fusionSide = enemySide === undefined ? null : enemySide;
    }
    if (!(cfg.fusionSide === null || [0, 1].includes(cfg.fusionSide)))
      fail('config.fusionSide must be 0, 1 or null');
    if (data.fusionSide === undefined) data.fusionSide = cfg.fusionSide;
    if (data.fusionSide !== cfg.fusionSide) fail('fusionSide mismatch with config');
    if (data.boss === undefined) data.boss = cfg.boss;
    if (data.law === undefined) data.law = cfg.law;
    if (data.runEffects === undefined) data.runEffects = structuredClone(cfg.runEffects);
    try {
      if (JSON.stringify(normalizeBoss(data.boss)) !== JSON.stringify(cfg.boss)) fail('boss mismatch with config');
      if (normalizeLaw(data.law) !== cfg.law) fail('law mismatch with config');
      if (JSON.stringify(normalizeRunEffects(data.runEffects)) !== JSON.stringify(cfg.runEffects))
        fail('runEffects mismatch with config');
    } catch (e) { if (/invalid saved state/.test(e.message)) throw e; fail(e.message); }
    data.boss = cfg.boss; data.law = cfg.law; data.runEffects = structuredClone(cfg.runEffects);
    // Phase 21 敵固有能力（旧セーブは null 補完、不一致・改変は拒否）
    if (data.enemyAbility === undefined) data.enemyAbility = cfg.enemyAbility;
    try {
      if (JSON.stringify(normalizeEnemyAbility(data.enemyAbility)) !==
          JSON.stringify(cfg.enemyAbility))
        fail('enemyAbility mismatch with config');
    } catch (e) { if (/invalid saved state/.test(e.message)) throw e; fail(e.message); }
    data.enemyAbility = cfg.enemyAbility;
    if (data.enemyAbilityState === undefined)
      data.enemyAbilityState = cfg.enemyAbility
        ? { installed: data.phase !== 'mulligan' } : null;
    if (cfg.enemyAbility === null) {
      if (data.enemyAbilityState !== null)
        fail('enemyAbilityState must be null without enemyAbility config');
    } else if (!isObj(data.enemyAbilityState) ||
        typeof data.enemyAbilityState.installed !== 'boolean' ||
        (data.phase !== 'mulligan' && !data.enemyAbilityState.installed))
      fail('enemyAbilityState inconsistent with config.enemyAbility');
    // Phase 22/23 敵覚醒（旧セーブは null 補完、不一致・改変は拒否）
    if (data.enemyAwakening === undefined)
      data.enemyAwakening = cfg.enemyAwakening;
    try {
      if (JSON.stringify(normalizeEnemyAwakening(data.enemyAwakening)) !==
          JSON.stringify(cfg.enemyAwakening))
        fail('enemyAwakening mismatch with config');
    } catch (e) { if (/invalid saved state/.test(e.message)) throw e; fail(e.message); }
    data.enemyAwakening = cfg.enemyAwakening;
    if (data.enemyAwakeningState === undefined)
      data.enemyAwakeningState = cfg.enemyAwakening
        ? { awakened: false } : null;
    if (cfg.enemyAwakening === null) {
      if (data.enemyAwakeningState !== null)
        fail('enemyAwakeningState must be null without enemyAwakening config');
    } else if (!isObj(data.enemyAwakeningState) ||
        typeof data.enemyAwakeningState.awakened !== 'boolean')
      fail('enemyAwakeningState inconsistent with config.enemyAwakening');
    // Phase 25 敵初期魔法陣（旧セーブは config から補完、不一致は拒否）
    if (data.enemyCircle === undefined) data.enemyCircle = cfg.enemyCircle;
    try {
      if (JSON.stringify(normalizeEnemyCircle(data.enemyCircle)) !==
          JSON.stringify(cfg.enemyCircle))
        fail('enemyCircle mismatch with config');
    } catch (e) { if (/invalid saved state/.test(e.message)) throw e; fail(e.message); }
    data.enemyCircle = cfg.enemyCircle;
    // Phase 40 敵見た目（旧セーブは config から補完、不一致は拒否）
    if (data.enemyAppearance === undefined)
      data.enemyAppearance = cfg.enemyAppearance;
    try {
      if (JSON.stringify(normalizeEnemyAppearance(data.enemyAppearance)) !==
          JSON.stringify(cfg.enemyAppearance))
        fail('enemyAppearance mismatch with config');
    } catch (e) { if (/invalid saved state/.test(e.message)) throw e; fail(e.message); }
    data.enemyAppearance = cfg.enemyAppearance;

    // 数値配列・範囲
    const maxHp = pair(data.maxHp, 'maxHp'), hp = pair(data.hp, 'hp');
    const mana = pair(data.mana, 'mana'), maxMana = pair(data.maxMana, 'maxMana');
    const ownTurns = pair(data.ownTurns, 'ownTurns'), fatigue = pair(data.fatigue, 'fatigue');
    const skillUsed = pair(data.skillUsed, 'skillUsed'), passiveDone = pair(data.passiveDone, 'passiveDone');
    const maxHandOf = s => LIMITS.maxHand -
      (s === 0 && cfg.runEffects.curses.includes('heavy-toy-box') ? 2 : 0);
    for (let s = 0; s < 2; s++) {
      if (!isInt(maxHp[s]) || maxHp[s] <= 0) fail(`maxHp[${s}] invalid`);
      if (!isInt(hp[s]) || hp[s] > maxHp[s]) fail(`hp[${s}] invalid`);
      if (data.phase !== 'finished' && hp[s] <= 0) fail(`hp[${s}] must be positive before finish`);
      if (!isInt(maxMana[s]) || maxMana[s] < 0 || maxMana[s] > LIMITS.maxMana) fail(`maxMana[${s}] out of range`);
      if (!isInt(mana[s]) || mana[s] < 0 || mana[s] > maxMana[s]) fail(`mana[${s}] out of range`);
      if (!isInt(ownTurns[s]) || ownTurns[s] < 0) fail(`ownTurns[${s}] invalid`);
      if (!isInt(fatigue[s]) || fatigue[s] < 0) fail(`fatigue[${s}] invalid`);
      if (typeof skillUsed[s] !== 'boolean' || typeof passiveDone[s] !== 'boolean')
        fail(`skillUsed/passiveDone[${s}] must be boolean`);
      if (maxMana[s] !== Math.min(LIMITS.maxMana, ownTurns[s])) fail(`maxMana[${s}] inconsistent with ownTurns`);
    }
    if (ownTurns[0] + ownTurns[1] !== data.playerTurns) fail('playerTurns inconsistent with ownTurns');
    if (data.phase === 'mulligan' && data.playerTurns !== 0) fail('mulligan playerTurns must be 0');
    if (data.phase === 'finished') {
      const ok = data.winner === 0 ? (hp[1] <= 0 && hp[0] > 0)
        : data.winner === 1 ? (hp[0] <= 0 && hp[1] > 0)
        : (hp[0] <= 0 && hp[1] <= 0) || data.playerTurns >= LIMITS.maxPlayerTurns;
      if (!ok) fail('winner inconsistent with hp/turns');
    }

    // Phase 02 状態（欠落は旧セーブとしてデフォルト補完、型不正は拒否）
    const intPair = (v, name, min, max) => {
      if (v === undefined) return [0, 0];
      pair(v, name);
      for (let s = 0; s < 2; s++)
        if (!isInt(v[s]) || v[s] < min || v[s] > max) fail(`${name}[${s}] out of range`);
      return v;
    };
    data.destroyedCount = intPair(data.destroyedCount, 'destroyedCount', 0, 100000);
    data.destroyedDeckCount = intPair(data.destroyedDeckCount, 'destroyedDeckCount', 0, 100000);
    data.gauge = intPair(data.gauge, 'gauge', 0, 5);
    for (let s = 0; s < 2; s++)
      if (data.destroyedDeckCount[s] > data.destroyedCount[s])
        fail(`destroyedDeckCount[${s}] exceeds destroyedCount`);
    if (data.lawCounter === undefined) data.lawCounter = 0;
    if (!isInt(data.lawCounter) || data.lawCounter < 0 || data.lawCounter > 2)
      fail('lawCounter out of range');
    if (data.firstSummonDiscountUsed === undefined) data.firstSummonDiscountUsed = false;
    if (typeof data.firstSummonDiscountUsed !== 'boolean') fail('firstSummonDiscountUsed must be boolean');
    if (data.bossState === undefined) data.bossState = freshBossState(cfg.boss);
    if (cfg.boss === null) {
      if (data.bossState !== null) fail('bossState must be null without boss config');
    } else {
      const bs = data.bossState;
      if (!isObj(bs) || bs.kind !== cfg.boss.kind || bs.side !== cfg.boss.side)
        fail('bossState inconsistent with config.boss');
      if (typeof bs.startSummonDone !== 'boolean') fail('bossState.startSummonDone must be boolean');
      if (!isInt(bs.reviveAttempts) || bs.reviveAttempts < 0 ||
          bs.reviveAttempts > (cfg.boss.reviveMaxCount ?? 3))
        fail('bossState.reviveAttempts out of range');
      // 旧セーブ（buffReserved/buffUsed）は覚醒フィールドへ移行して受理する
      try { migrateBossState(bs); } catch (e) { fail(e.message); }
      if (typeof bs.awakeningReserved !== 'boolean' ||
          typeof bs.awakeningUsed !== 'boolean')
        fail('bossState awakening flags must be boolean');
      if (bs.awakeningReserved && bs.awakeningUsed)
        fail('bossState awakeningReserved and awakeningUsed both set');
      if (bs.kind === 'mid' &&
          (bs.reviveAttempts !== 0 || bs.awakeningReserved || bs.awakeningUsed))
        fail('mid bossState must not have repair/awakening state');
      if (bs.awakeningUsed && cfg.boss.awakenedMaxHp != null &&
          maxHp[bs.side] !== cfg.boss.awakenedMaxHp)
        fail('awakened boss maxHp inconsistent with config.boss');
    }
    if (data.guardStalemate === undefined) data.guardStalemate = [0, 0]; // 旧セーブ補完
    data.guardStalemate = intPair(data.guardStalemate, 'guardStalemate', 0, 5);
    if (data.guardTurnSnapshot === undefined) data.guardTurnSnapshot = [null, null];
    if (!Array.isArray(data.guardTurnSnapshot) || data.guardTurnSnapshot.length !== 2 ||
        data.guardTurnSnapshot.some(v => v !== null &&
          (!isObj(v) || !isInt(v.guardHp) || v.guardHp < 0 || v.guardHp > 999 ||
           !isInt(v.readyAtk) || v.readyAtk < 0 || v.readyAtk > 999)))
      fail('guardTurnSnapshot invalid');
    // Phase 08 リーダー付与永続効果。旧セーブ（項目なし）は、盤面に
    // 付与元ユニットがいる場合のみ移行付与する（既に離場済みは復元不能）。
    if (data.leaderAuras === undefined) {
      data.leaderAuras = [[], []];
      if (data.phase === 'battle' && Array.isArray(data.board)) {
        // 登場時点の累計は旧セーブから分からないため、現在5体以上の
        // 場合のみ移行付与する（新仕様の付与条件と整合させる）。
        for (let s = 0; s < 2; s++) {
          const board = Array.isArray(data.board[s]) ? data.board[s] : [];
          for (const u of board) {
            const def = CARD_MAP[u?.cardId];
            for (const e of def?.effects ?? []) {
              if (e.effect !== 'grantLeaderAura') continue;
              if (e.auraCondition &&
                  (data.destroyedCount?.[s] ?? 0) <
                    Number(/destroyedCount>=(\d+)/.exec(e.auraCondition)?.[1] ?? 5))
                continue;
              if (data.leaderAuras[s].some(a => a.id === e.auraId)) continue;
              data.leaderAuras[s].push({ id: e.auraId,
                kind: e.auraKind ?? 'generateCard', sourceCardId: def.cardId,
                generateCardId: e.generateCardId ?? null, value: e.value ?? 1,
                condition: e.auraCondition ?? null,
                threshold: e.auraKind === 'drawIfHandLowAtTurnStart'
                  ? (e.value2 ?? 2) : null,
                lastTriggeredTurn: null });
            }
          }
        }
      }
    }
    pair(data.leaderAuras, 'leaderAuras');
    for (let s = 0; s < 2; s++) {
      if (!Array.isArray(data.leaderAuras[s])) fail(`leaderAuras[${s}] must be an array`);
      const seen = new Set();
      data.leaderAuras[s].forEach((aura, i) => {
        if (!isObj(aura) || typeof aura.id !== 'string' || !aura.id)
          fail(`leaderAuras[${s}][${i}] invalid`);
        if (seen.has(aura.id)) fail(`leaderAuras[${s}] duplicate id ${aura.id}`);
        seen.add(aura.id);
        const src = CARD_MAP[aura.sourceCardId];
        // 付与定義は grantLeaderAura 効果、または段階効果の aura 定義から引く
        let def = null;
        for (const e of src?.effects ?? []) {
          if (e.effect === 'grantLeaderAura' && e.auraId === aura.id)
            def = { kind: e.auraKind ?? 'generateCard',
              generateCardId: e.generateCardId ?? null,
              value: e.value ?? 1, condition: e.auraCondition ?? null,
              threshold: e.auraKind === 'drawIfHandLowAtTurnStart'
                ? (e.value2 ?? 2) : null };
          for (const t of e.tiers ?? [])
            if (t.aura?.id === aura.id)
              def = { kind: t.aura.kind, generateCardId: null,
                value: t.aura.value ?? 1, condition: null, threshold: null };
        }
        if (!def) fail(`leaderAuras[${s}][${i}] unknown aura`);
        if ((aura.kind ?? 'generateCard') !== def.kind ||
            (aura.generateCardId ?? null) !== def.generateCardId ||
            (aura.value ?? 1) !== def.value ||
            (aura.condition ?? null) !== def.condition ||
            (aura.threshold ?? null) !== (def.threshold ?? null) ||
            !(aura.lastTriggeredTurn === undefined ||
              aura.lastTriggeredTurn === null ||
              (isInt(aura.lastTriggeredTurn) && aura.lastTriggeredTurn >= 0)))
          fail(`leaderAuras[${s}][${i}] inconsistent with card definition`);
        aura.kind = def.kind;
        aura.generateCardId = def.generateCardId;
        aura.value = def.value;
        aura.condition = def.condition;
        aura.threshold = def.threshold ?? null;
        if (aura.lastTriggeredTurn === undefined) aura.lastTriggeredTurn = null;
        // Phase 35 出現順 seq。旧セーブ（未記録）は旧解決順（フォロワー後）を
        // 保つため連番末尾へ割り当て、nextUid を進める。
        if (aura.seq === undefined) aura.seq = data.nextUid++;
        else if (!isInt(aura.seq) || aura.seq < 1)
          fail(`leaderAuras[${s}][${i}] seq invalid`);
      });
      if (data.phase === 'finished' && data.leaderAuras[s].length)
        fail('leaderAuras must be cleared at battle end');
      if (data.phase === 'mulligan' && data.leaderAuras[s].length)
        fail('leaderAuras must be empty during mulligan');
    }
    if (data.ledger === undefined) data.ledger = { generated: [], vanished: [] };
    if (!isObj(data.ledger) || !Array.isArray(data.ledger.generated) || !Array.isArray(data.ledger.vanished))
      fail('ledger invalid');
    for (const [label, arr] of [['generated', data.ledger.generated], ['vanished', data.ledger.vanished]])
      arr.forEach((en, i) => {
        if (!isObj(en) || !isInt(en.uid) || en.uid < 1 || !CARD_MAP[en.cardId] ||
            ![0, 1].includes(en.side) ||
            !(typeof en.source === 'string' || typeof en.reason === 'string'))
          fail(`ledger.${label}[${i}] invalid`);
        // 生成台帳はトークン生成か、生成効果を持つカード由来のみ。
        // 通常カードを任意sourceで生成済みに偽装した改変セーブを拒否する。
        if (en.level !== undefined &&
            (!isInt(en.level) || en.level < 1 || en.level > CARD_MAX_LEVEL))
          fail(`ledger.${label}[${i}] level out of range`);
        if (en.deckOrigin !== undefined && typeof en.deckOrigin !== 'boolean')
          fail(`ledger.${label}[${i}] deckOrigin invalid`);
        if (en.generated !== undefined && typeof en.generated !== 'boolean')
          fail(`ledger.${label}[${i}] generated invalid`);
        if (label === 'generated' && !CARD_MAP[en.cardId].token &&
            !CARD_MAP[en.source]?.effects?.some(e =>
              ['generateCard', 'generateRandom', 'grantLeaderAura',
               'summonCopy', 'copyLastSpell', 'summonCardCopy',
               'fillBoardKnightsBuffHeal', 'moonGuardianSummon']
                .includes(e.effect)))
          fail(`ledger.generated[${i}] invalid source`);
      });

    if (data.handGenerated === undefined)
      data.handGenerated = [[], []].map((_, s2) =>
        (Array.isArray(data.hand?.[s2]) ? data.hand[s2] : []).map(() => false));
    pair(data.handGenerated, 'handGenerated');
    for (let s2 = 0; s2 < 2; s2++) {
      if (!Array.isArray(data.handGenerated[s2]) ||
          data.handGenerated[s2].some(v => typeof v !== 'boolean'))
        fail(`handGenerated[${s2}] invalid`);
    }
    // 魔法の国状態（旧セーブはデフォルト補完、型不正は拒否）
    if (data.magic === undefined)
      data.magic = [0, 1].map(s2 => {
        const mp = data.leaders?.[s2]?.magicPower ?? null;
        return { power: mp ? mp.initial : null, maxPower: mp ? mp.max : null,
          circles: [], chain: 0, spellsThisTurn: 0, firstSpellDone: false,
          chanting: [], lastSpell: null, circleRespawnPending: false };
      });
    pair(data.magic, 'magic');
    if (data.nextChantOrder === undefined) data.nextChantOrder = 1;
    if (!isInt(data.nextChantOrder) || data.nextChantOrder < 1)
      fail('nextChantOrder out of range');
    for (let s2 = 0; s2 < 2; s2++) {
      const m = data.magic[s2];
      if (!isObj(m)) fail(`magic[${s2}] invalid`);
      const mp = data.leaders?.[s2]?.magicPower ?? null;
      if (mp) {
        if (!isInt(m.maxPower) || m.maxPower < 1 || m.maxPower > 99 ||
            !isInt(m.power) || m.power < 0 || m.power > m.maxPower)
          fail(`magic[${s2}] power invalid`);
      } else if (m.power !== null && m.power !== undefined)
        fail(`magic[${s2}] power must be null without magic leader`);
      // Phase 43: 旧セーブの単一 circle は circles へ移行（最大2つ・Lv1〜3・
      // 同種重複なし）。改変セーブ（3つ以上・重複・Lv4以上）は拒否する。
      if (m.circles === undefined)
        m.circles = m.circle ? [m.circle] : [];
      delete m.circle;
      if (!Array.isArray(m.circles) ||
          m.circles.length > MAGIC_SYSTEM.circleSlots ||
          m.circles.some(c => !isObj(c) ||
            !MAGIC_CIRCLES.some(d => d.circleId === c.circleId) ||
            ![1, 2, 3].includes(c.level)) ||
          new Set(m.circles.map(c => c.circleId)).size !== m.circles.length)
        fail(`magic[${s2}] circles invalid`);
      if (m.circles.length &&
          (data.phase === 'finished' ||
           (data.phase === 'mulligan' &&
            !(cfg.enemyCircle?.side === s2 && m.circles.length === 1 &&
              cfg.enemyCircle.circleId === m.circles[0].circleId))))
        fail(`magic[${s2}] circles must be cleared outside battle`);
      if (m.circleRespawnPending === undefined) m.circleRespawnPending = false;
      if (typeof m.circleRespawnPending !== 'boolean' ||
          (m.circleRespawnPending &&
           (m.circles.length || data.phase !== 'battle' ||
            cfg.enemyCircle?.side !== s2)))
        fail(`magic[${s2}] circleRespawnPending invalid`);
      // Phase 32: 旧セーブの「再設置待ち」は破壊済みとして移行し、復活させない
      m.circleRespawnPending = false;
      if (!isInt(m.chain) || m.chain < 0 || m.chain > 1000)
        fail(`magic[${s2}] chain invalid`);
      if (!isInt(m.spellsThisTurn) || m.spellsThisTurn < 0 ||
          m.spellsThisTurn > 1000)
        fail(`magic[${s2}] spellsThisTurn invalid`);
      if (typeof m.firstSpellDone !== 'boolean')
        fail(`magic[${s2}] firstSpellDone invalid`);
      if (!Array.isArray(m.chanting) ||
          m.chanting.length > MAGIC_SYSTEM.chantSlots)
        fail(`magic[${s2}] chanting invalid`);
      const orders = new Set();
      for (const c of m.chanting) {
        if (!isObj(c) || !isInt(c.uid) || c.uid < 1 ||
            !CARD_MAP[c.cardId]?.chantTurns ||
            !isInt(c.remaining) || c.remaining < 1 ||
            c.remaining > MAGIC_SYSTEM.chantMaxRemaining ||
            !isInt(c.order) || c.order < 1 || orders.has(c.order) ||
            !isInt(c.chainAtStart) || c.chainAtStart < 0 ||
            typeof c.generated !== 'boolean' ||
            !isInt(c.level) || c.level < 1 || c.level > CARD_MAX_LEVEL ||
            (c.protectedFromOwnerShorten !== undefined &&
              typeof c.protectedFromOwnerShorten !== 'boolean') ||
            (c.protectedFromOwnerInstant !== undefined &&
              typeof c.protectedFromOwnerInstant !== 'boolean'))
          fail(`magic[${s2}] chanting entry invalid`);
        orders.add(c.order);
        if (c.order >= data.nextChantOrder)
          fail('nextChantOrder must exceed chant orders');
      }
      if (m.lastSpell !== null && m.lastSpell !== undefined) {
        if (!isObj(m.lastSpell) || !CARD_MAP[m.lastSpell.cardId] ||
            !isInt(m.lastSpell.cost) || !isInt(m.lastSpell.turn))
          fail(`magic[${s2}] lastSpell invalid`);
      } else m.lastSpell = null;
    }
    if (data.handCostDelta === undefined)
      data.handCostDelta = [[], []].map((_, s2) =>
        (Array.isArray(data.hand?.[s2]) ? data.hand[s2] : []).map(() => 0));
    pair(data.handCostDelta, 'handCostDelta');
    for (let s2 = 0; s2 < 2; s2++) {
      if (!Array.isArray(data.handCostDelta[s2]) ||
          data.handCostDelta[s2].some(v => !isInt(v) || v < 0 || v > 99))
        fail(`handCostDelta[${s2}] invalid`);
      while (data.handCostDelta[s2].length <
             (data.hand?.[s2]?.length ?? 0)) data.handCostDelta[s2].push(0);
      data.handCostDelta[s2].length = data.hand?.[s2]?.length ?? 0;
    }
    if (data.turnStats === undefined)
      data.turnStats = [{ summons: 0, spells: 0 }, { summons: 0, spells: 0 }];
    pair(data.turnStats, 'turnStats');
    for (let s2 = 0; s2 < 2; s2++) {
      const t = data.turnStats[s2];
      if (!isObj(t) || !isInt(t.summons) || t.summons < 0 || t.summons > 100 ||
          !isInt(t.spells) || t.spells < 0 || t.spells > 100)
        fail(`turnStats[${s2}] invalid`);
    }
    if (data.effectUses === undefined) data.effectUses = [{}, {}];
    pair(data.effectUses, 'effectUses');
    for (let s2 = 0; s2 < 2; s2++) {
      if (!isObj(data.effectUses[s2])) fail(`effectUses[${s2}] invalid`);
      for (const v of Object.values(data.effectUses[s2]))
        if (!isInt(v) || v < 0 || v > 100) fail(`effectUses[${s2}] value invalid`);
    }
    // Phase 12 選択待ち（旧セーブは null 補完）
    if (data.pendingChoice === undefined) data.pendingChoice = null;
    if (data.pendingChoice !== null) {
      const pc = data.pendingChoice;
      if (!isObj(pc) || ![0, 1].includes(pc.side) || pc.side !== data.current ||
          !['bottomHand', 'reduceHandSpell'].includes(pc.kind) ||
          !CARD_MAP[pc.sourceCardId] ||
          data.phase !== 'battle' ||
          !Array.isArray(data.hand?.[pc.side]) || !data.hand[pc.side].length ||
          (pc.kind === 'reduceHandSpell' &&
            (!isInt(pc.amount) || pc.amount < 1 || pc.amount > 99 ||
             !data.hand[pc.side].some(id => CARD_MAP[id]?.kind === 'spell'))))
        fail('pendingChoice invalid');
      pc.count = 1;
    }
    if (data.deckGenerated === undefined)
      data.deckGenerated = [[], []].map((_, s2) =>
        (Array.isArray(data.deck?.[s2]) ? data.deck[s2] : []).map(() => false));
    pair(data.deckGenerated, 'deckGenerated');
    for (let s2 = 0; s2 < 2; s2++) {
      if (!Array.isArray(data.deckGenerated[s2]) ||
          data.deckGenerated[s2].some(v => typeof v !== 'boolean'))
        fail(`deckGenerated[${s2}] invalid`);
      // 平行配列のずれは補完し、改変は後の保存則チェックで検出する
      while (data.deckGenerated[s2].length < (data.deck?.[s2]?.length ?? 0))
        data.deckGenerated[s2].push(false);
      data.deckGenerated[s2].length = data.deck?.[s2]?.length ?? 0;
    }
    // ゾーン・カード・ユニット・保存則
    const zones = {};
    for (const k of ['deck', 'hand', 'board', 'graveyard', 'burned']) zones[k] = pair(data[k], k);
    for (const [key, zone] of [['deckCardLevels', 'deck'], ['handCardLevels', 'hand'],
                               ['burnedCardLevels', 'burned']]) {
      if (data[key] === undefined)
        data[key] = zones[zone].map((arr, side) =>
          (Array.isArray(arr) ? arr : []).map(id => cfg.cardLevels[side][id] ?? 1));
      pair(data[key], key);
      for (let side = 0; side < 2; side++) {
        if (!Array.isArray(data[key][side])) fail(`${key}[${side}] must be an array`);
        for (const lv of data[key][side])
          if (!isInt(lv) || lv < 1 || lv > CARD_MAX_LEVEL) fail(`${key}[${side}] level out of range`);
      }
    }
    // ゾーン間移動で平行配列がずれた場合は、config の個体レベル多重集合から
    // 再割当する（多重集合自体が合わなければ後の保存則チェックで拒否される）。
    for (let side = 0; side < 2; side++) {
      const keys = [['deckCardLevels', 'deck'], ['handCardLevels', 'hand'],
                    ['burnedCardLevels', 'burned']];
      const mismatch = keys.some(([key, zone]) =>
        data[key][side].length !== (zones[zone][side]?.length ?? -1));
      if (!mismatch) continue;
      const pool = new Map();
      cfg.decks[side].forEach((id, i) => {
        if (!pool.has(id)) pool.set(id, []);
        pool.get(id).push(cfg.deckLevels[side][i]);
      });
      const take = id => pool.get(id)?.shift() ?? 1;
      for (let bs = 0; bs < 2; bs++)
        for (const u of zones.board[bs] ?? [])
          if (u?.deckOrigin && (u.ownerSide ?? bs) === side) {
            const arr = pool.get(u.cardId) ?? [];
            const ix = arr.indexOf(u.level ?? 1); if (ix >= 0) arr.splice(ix, 1);
          }
      for (const g of data.graveyardInstances?.[side] ?? []) {
        const arr = pool.get(g.cardId) ?? [];
        const ix = arr.indexOf(g.level ?? 1); if (ix >= 0) arr.splice(ix, 1);
      }
      for (const [key, zone] of keys)
        data[key][side] = (zones[zone][side] ?? []).map(id => take(id));
    }
    const uids = new Set();
    const graveOrders = new Set();
    // graveyardInstances 補完（旧セーブ）
    if (data.graveyardInstances === undefined) {
      let order = 1;
      data.graveyardInstances = zones.graveyard.map(gy => {
        if (!Array.isArray(gy)) fail('graveyard must be arrays');
        return gy.map(cardId => ({ uid: data.nextUid++, cardId, order: order++ }));
      });
      data.nextGraveOrder = order;
    }
    pair(data.graveyardInstances, 'graveyardInstances');
    if (data.nextGraveOrder === undefined)
      data.nextGraveOrder = 1 + Math.max(0,
        ...data.graveyardInstances.flat().map(g => (isObj(g) && isInt(g.order) ? g.order : 0)));
    if (!isInt(data.nextGraveOrder) || data.nextGraveOrder < 1) fail('nextGraveOrder out of range');
    for (let s = 0; s < 2; s++) {
      for (const k of ['deck', 'hand', 'graveyard', 'burned']) {
        if (!Array.isArray(zones[k][s])) fail(`${k}[${s}] must be an array`);
        zones[k][s].forEach((id, idx) => {
          if (!CARD_MAP[id]) fail(`unknown cardId ${id} in ${k}[${s}]`);
          if (CARD_MAP[id].token &&
              !(k === 'hand' && data.handGenerated[s][idx]) &&
              !(k === 'deck' && data.deckGenerated[s][idx]) &&
              !(k === 'graveyard' &&
                data.graveyardInstances[s][idx]?.generated))
            fail(`token ${id} must not be in ${k}[${s}]`);
        });
      }
      while (data.handGenerated[s].length < zones.hand[s].length) data.handGenerated[s].push(false);
      data.handGenerated[s].length = zones.hand[s].length;
      if (zones.hand[s].length > maxHandOf(s)) fail(`hand[${s}] exceeds maxHand`);
      if (!Array.isArray(zones.board[s])) fail(`board[${s}] must be an array`);
      if (zones.board[s].length > LIMITS.maxBoard) fail(`board[${s}] exceeds maxBoard`);
      for (const u of zones.board[s]) {
        if (!isObj(u)) fail(`board[${s}] unit must be an object`);
        if (!isInt(u.uid) || u.uid < 1) fail('unit uid invalid');
        if (uids.has(u.uid)) fail(`duplicate unit uid ${u.uid}`);
        uids.add(u.uid);
        const card = CARD_MAP[u.cardId];
        if (!card || card.kind !== 'unit') fail(`board[${s}] cardId must be a unit: ${u.cardId}`);
        if (!isInt(u.atk) || u.atk < 0) fail('unit atk invalid');
        // Phase 12 能力値変更で最大HPが基礎HP未満になり得る
        if (!isInt(u.maxHp) || u.maxHp < 1) fail('unit maxHp invalid');
        if (!isInt(u.hp) || u.hp <= 0 || u.hp > u.maxHp) fail('unit hp invalid');
        if (!Array.isArray(u.keywords) ||
            JSON.stringify([...u.keywords].sort()) !== JSON.stringify([...card.keywords].sort()))
          fail('unit keywords inconsistent with card');
        // Phase 10 個体付与キーワード（疾走等）。旧セーブは空で補完する。
        if (u.formPhase === undefined) u.formPhase = data.moon?.phase ?? 'day';
        if (!['day', 'night'].includes(u.formPhase)) fail('unit.formPhase invalid');
        if (u.dynamicAtkBonus === undefined) u.dynamicAtkBonus = 0;
        if (!isInt(u.dynamicAtkBonus) || u.dynamicAtkBonus < 0 ||
            u.dynamicAtkBonus > 200) fail('unit.dynamicAtkBonus invalid');
        if (u.grantedKeywords === undefined) u.grantedKeywords = [];
        // Phase 57: 旧版で基礎キーワードと重複登録された付与を修復する
        // （ヴェルリア等。実効キーワードは変わらず、保存検証を通す）。
        if (Array.isArray(u.grantedKeywords))
          u.grantedKeywords = [...new Set(u.grantedKeywords)]
            .filter(k => !card.keywords.includes(k));
        if (!Array.isArray(u.grantedKeywords) ||
            u.grantedKeywords.some(k => !['rush', 'guard', 'guardPierce', 'lifesteal'].includes(k)) ||
            new Set(u.grantedKeywords).size !== u.grantedKeywords.length ||
            u.grantedKeywords.some(k => card.keywords.includes(k)))
          fail('unit grantedKeywords invalid');
        if (typeof u.attacked !== 'boolean') fail('unit attacked must be boolean');
        if (!isInt(u.summonedTurn) || u.summonedTurn < 0 || u.summonedTurn > data.playerTurns + 1)
          fail('unit summonedTurn invalid');
        // Phase 35 出現順 seq（旧セーブは uid で補完）
        if (u.seq === undefined) u.seq = u.uid;
        if (!isInt(u.seq) || u.seq < 1) fail('unit seq invalid');
        if (u.token === undefined) u.token = !!card.token;
        if (u.deckOrigin === undefined) u.deckOrigin = !u.token;
        if (u.generated === undefined) u.generated = !!u.token;
        if (u.source === undefined) u.source = null;
        if (u.ownerSide === undefined) u.ownerSide = s;
        if (![0, 1].includes(u.ownerSide)) fail('unit ownerSide invalid');
        if (u.controlChangedTurn === undefined) u.controlChangedTurn = null;
        if (!(u.controlChangedTurn === null ||
              (isInt(u.controlChangedTurn) && u.controlChangedTurn >= 0 &&
               u.controlChangedTurn <= data.playerTurns)))
          fail('unit controlChangedTurn invalid');
        if (typeof u.token !== 'boolean' || u.token !== !!card.token) fail('unit token flag inconsistent with card');
        if (typeof u.deckOrigin !== 'boolean' || (u.token && u.deckOrigin)) fail('unit deckOrigin inconsistent');
        if (typeof u.generated !== 'boolean' || (u.deckOrigin && u.generated)) fail('unit generated inconsistent');
        if (!(u.source === null || typeof u.source === 'string')) fail('unit source invalid');
        if (u.level === undefined)
          u.level = u.token ? 1 : (cfg.cardLevels[u.ownerSide][u.cardId] ?? 1);
        if (!isInt(u.level) || u.level < 1 || u.level > CARD_MAX_LEVEL) fail('unit level out of range');
        if (u.token && u.level !== 1) fail('token level must be 1');
      }
      // graveyardInstances は graveyard と並行
      const gi = data.graveyardInstances[s];
      if (!Array.isArray(gi) || gi.length !== zones.graveyard[s].length)
        fail(`graveyardInstances[${s}] length mismatch with graveyard`);
      gi.forEach((g, i) => {
        if (!isObj(g) || !isInt(g.uid) || g.uid < 1 || g.cardId !== zones.graveyard[s][i] ||
            !isInt(g.order) || g.order < 1)
          fail(`graveyardInstances[${s}][${i}] invalid`);
        if (uids.has(g.uid)) fail(`duplicate unit uid ${g.uid}`);
        uids.add(g.uid);
        if (graveOrders.has(g.order)) fail(`duplicate graveyard order ${g.order}`);
        graveOrders.add(g.order);
        if (g.order >= data.nextGraveOrder) fail('nextGraveOrder must exceed graveyard orders');
        if (g.generated === undefined) g.generated = false;
        if (typeof g.generated !== 'boolean') fail(`graveyardInstances[${s}][${i}] generated invalid`);
        if (g.level === undefined) g.level = cfg.cardLevels[s][g.cardId] ?? 1;
        if (!isInt(g.level) || g.level < 1 || g.level > CARD_MAX_LEVEL)
          fail(`graveyardInstances[${s}][${i}] level out of range`);
      });
      // 保存則: デッキ由来カードのみ数える（盤面トークンは台帳管理で除外）。
      // Phase 06.6.1: 変身で消滅したデッキ由来カードは台帳記録で数える。
      // 旧セーブ（台帳にレベル・由来なし）は、不足分と一致する変身記録
      // の範囲でのみ救済し、レベルは不足している個体レベルを割り当てる。
      const lvlKey = (id, lv) => `${id}@${lv}`;
      // Phase 12: 盤面ユニットは現支配者ではなく元所有者側で数え、
      // 山札内の生成カードはデッキ由来として数えない。
      const ownedBoard = [0, 1].flatMap(bs =>
        zones.board[bs].filter(u => u.deckOrigin && (u.ownerSide ?? bs) === s));
      const chanting = data.magic[s].chanting.filter(c => !c.generated);
      const all = [...zones.deck[s].filter((_, i) => !data.deckGenerated[s][i]),
                   ...zones.hand[s].filter((_, i) => !data.handGenerated[s][i]),
                   ...ownedBoard.map(u => u.cardId),
                   ...chanting.map(c => c.cardId),
                   ...zones.graveyard[s].filter((_, i) => !data.graveyardInstances[s][i].generated),
                   ...zones.burned[s]];
      const allLvList = [
        ...zones.deck[s].map((id, i) => [id, i])
          .filter(([, i]) => !data.deckGenerated[s][i])
          .map(([id, i]) => lvlKey(id, data.deckCardLevels[s][i])),
        ...zones.hand[s].map((id, i) => [id, i]).filter(([, i]) => !data.handGenerated[s][i])
          .map(([id, i]) => lvlKey(id, data.handCardLevels[s][i])),
        ...ownedBoard.map(u => lvlKey(u.cardId, u.level)),
        ...chanting.map(c => lvlKey(c.cardId, c.level)),
        ...data.graveyardInstances[s].filter(g => !g.generated).map(g => lvlKey(g.cardId, g.level)),
        ...zones.burned[s].map((id, i) => lvlKey(id, data.burnedCardLevels[s][i])),
      ];
      const expectLvList = cfg.decks[s].map(
        (id, i) => lvlKey(id, cfg.deckLevels[s][i]));
      const transformVanished = data.ledger.vanished.filter(
        e => e.side === s && ['transform', 'banish'].includes(e.reason));
      for (const e of transformVanished.filter(e => e.deckOrigin === true)) {
        all.push(e.cardId);
        allLvList.push(lvlKey(e.cardId, e.level ?? 1));
      }
      // 旧セーブ救済: 由来未記録の変身記録を不足分まで割り当てる
      const deficit = [...cfg.decks[s]];
      for (const id of all) {
        const ix = deficit.indexOf(id);
        if (ix >= 0) deficit.splice(ix, 1);
      }
      const deficitLv = [...expectLvList];
      for (const key of allLvList) {
        const ix = deficitLv.indexOf(key);
        if (ix >= 0) deficitLv.splice(ix, 1);
      }
      for (const e of transformVanished.filter(
          e => e.deckOrigin === undefined)) {
        const ix = deficit.indexOf(e.cardId);
        if (ix < 0) continue;
        deficit.splice(ix, 1);
        all.push(e.cardId);
        const lvIx = deficitLv.findIndex(
          key => key.startsWith(`${e.cardId}@`));
        const rescuedLv = lvIx >= 0
          ? Number(deficitLv.splice(lvIx, 1)[0].split('@')[1]) : 1;
        allLvList.push(lvlKey(e.cardId, rescuedLv));
        e.deckOrigin = true; e.level = rescuedLv; // 以後は新形式で保存
      }
      const expect = [...cfg.decks[s]].sort().join(',');
      if ([...all].sort().join(',') !== expect) fail(`card conservation violated for side ${s}`);
      const allLv = [...allLvList].sort().join(',');
      const expectLv = [...expectLvList].sort().join(',');
      if (allLv !== expectLv) fail(`card level conservation violated for side ${s}`);
      if (data.phase === 'mulligan') {
        const wantHand = Math.min(maxHandOf(s),
          (s === data.firstPlayer ? 4 : 5) +
          (s === 0 && cfg.runEffects.blessings.includes('play-invitation') ? 1 : 0));
        if (zones.hand[s].length !== wantHand || zones.board[s].length || zones.graveyard[s].length || zones.burned[s].length)
          fail(`mulligan zones inconsistent for side ${s}`);
      }
    }
    const knownUids = [...uids,
      ...data.board.flatMap(b => b.map(u => u.seq)),
      ...data.leaderAuras.flatMap(a => a.map(x => x.seq)),
      ...data.magic.flatMap(m => m.chanting.map(c => c.uid)),
      ...data.ledger.generated.map(e => e.uid), ...data.ledger.vanished.map(e => e.uid)];
    if (knownUids.length && data.nextUid <= Math.max(...knownUids))
      fail('nextUid must exceed all unit uids');

    // 公開イベント
    if (!Array.isArray(data.publicEvents)) fail('publicEvents must be an array');
    const EVENT_TYPES = new Set(['game_start','mulligan','turn_start','turn_end','draw','burn',
      'card_played','summon','damage','unit_died','attack_unit','attack_leader','heal_leader',
      'buff','buff_others','bounce','bounce_burn','leader_skill','fatigue','effect_fizzle','game_end',
      'token_generated','token_vanished','resurrect','gauge_gain','gauge_spend','law_trigger',
      'boss_action','boss_buff_reserved','boss_buff','boss_awakening_reserved','doll_fusion',
      'boss_awakening_start','boss_awakening','enemy_awakening','run_effect',
      'transform','destroy_unit','sacrifice','generate_card','return_to_hand',
      'leader_aura_granted','leader_aura_not_granted','leader_aura_duplicate','leader_aura_trigger','leader_aura_removed',
      'return_to_deck','heal_unit','damage_leader','fuse_dolls',
      'keyword_granted','board_filled','tier_awaken','tier_blast','attack_trigger',
      'hand_choice_pending','hand_to_deck_bottom','copy_summoned',
      'stats_modified','destroy_all','board_swapped',
      'magic_gain','magic_spend','magic_chain','magic_chain_extra','magic_chain_reset',
      'magic_circle_installed','magic_circle_enhanced','magic_circle_destroyed',
      'magic_circle_trigger','chant_start','chant_count_changed','chant_resolve',
      'day_night_changed','day_night_unchanged','day_night_counter',
      'day_night_stop','day_night_stop_ended','unit_transformed',
      'self_harm','lifesteal','blood_crystal_gain','blood_crystal_spend',
      'night_turn_counted','leader_passive_trigger',
      'chant_cancelled','chant_triggered','chant_restart','banish','cost_reduced']);
    data.publicEvents.forEach((ev, i) => {
      if (!isObj(ev) || ev.seq !== i || !EVENT_TYPES.has(ev.type)) fail(`publicEvents[${i}] invalid`);
      if (ev.side !== undefined && ![0, 1].includes(ev.side)) fail(`publicEvents[${i}].side invalid`);
    });

    // Phase 48 昼夜状態の検証（旧セーブ欠落は補完）
    if (data.moon === undefined) {
      data.moon = { enabled: !!cfg.dayNight, phase: 'day',
        roundsUntilSwitch: 2, naturalStoppedUntil: null,
        selfHarmCount: [0, 0], selfHarmDamage: [0, 0],
        nightTurns: [0, 0], nightCountedTurn: [-1, -1],
        bloodCrystal: data.leaders.map(l => l.bloodCrystal?.initial ?? null),
        bloodCrystalMax: data.leaders.map(l => l.bloodCrystal?.max ?? null),
        bloodCrystalGained: [0, 0],
        bloodThirstUsedTurn: [-1, -1], moonRuleUsedTurn: [-1, -1],
        twoBloodlinesUsedTurn: [-1, -1] };
    } else {
      const mo = data.moon;
      if (!isObj(mo)) fail('moon invalid');
      if (!['day', 'night'].includes(mo.phase)) fail('moon.phase invalid');
      if (!isInt(mo.roundsUntilSwitch) || mo.roundsUntilSwitch < 1 ||
          mo.roundsUntilSwitch > 2) fail('moon.roundsUntilSwitch invalid');
      // Phase 54 覚醒パッシブ制限は旧セーブ欠落時に補完する
      if (mo.bloodThirstUsedTurn === undefined) mo.bloodThirstUsedTurn = [-1, -1];
      if (mo.moonRuleUsedTurn === undefined) mo.moonRuleUsedTurn = [-1, -1];
      if (mo.twoBloodlinesUsedTurn === undefined) mo.twoBloodlinesUsedTurn = [-1, -1];
      for (const key of ['selfHarmCount', 'selfHarmDamage', 'nightTurns',
                         'bloodCrystalGained', 'nightCountedTurn',
                         'bloodThirstUsedTurn', 'moonRuleUsedTurn',
                         'twoBloodlinesUsedTurn']) {
        if (!Array.isArray(mo[key]) || mo[key].length !== 2 ||
            mo[key].some(v => !isInt(v) || v < -1 || v > 100000))
          fail(`moon.${key} invalid`);
      }
      for (const key of ['bloodCrystal', 'bloodCrystalMax']) {
        if (!Array.isArray(mo[key]) || mo[key].length !== 2 ||
            mo[key].some(v => v !== null && (!isInt(v) || v < 0 || v > 20)))
          fail(`moon.${key} invalid`);
      }
      for (let sd = 0; sd < 2; sd++) {
        const hasGauge = !!data.leaders[sd]?.bloodCrystal;
        if (hasGauge && mo.bloodCrystal[sd] === null)
          fail('moon.bloodCrystal gauge missing');
        if (!hasGauge && mo.bloodCrystal[sd] !== null)
          fail('moon.bloodCrystal unexpected gauge');
        if (mo.bloodCrystal[sd] !== null &&
            mo.bloodCrystalMax[sd] !== null &&
            mo.bloodCrystal[sd] > mo.bloodCrystalMax[sd])
          fail('moon.bloodCrystal over max');
      }
      if (mo.naturalStoppedUntil !== null &&
          mo.naturalStoppedUntil !== undefined) {
        const st = mo.naturalStoppedUntil;
        if (!isObj(st) || ![0, 1].includes(st.side) ||
            !isInt(st.ownTurn) || st.ownTurn < 0)
          fail('moon.naturalStoppedUntil invalid');
      }
    }
    const rs = data.rngState;
    if (!isObj(rs) || !Array.isArray(rs.mt) || rs.mt.length !== 624 ||
        !rs.mt.every(v => isInt(v) && v >= 0 && v <= 0xffffffff) ||
        !isInt(rs.index) || rs.index < 0 || rs.index > 624)
      fail('rngState invalid');

    const b = Object.create(Battle.prototype);
    Object.assign(b, structuredClone({ ...data, rngState: undefined }));
    delete b.schema; delete b.gameId; delete b.version; delete b.rulesVersion;
    b.rng = new PythonRandom(0); b.rng.setState(data.rngState);
    b._chainActive = false; b._chainCount = 0;
    return b;
  }
  clone() { return Battle.deserialize(this.serialize()); }
}

export function createBattle(config = {}) { return new Battle(config); }

export function nextBattleConfig(result, overrides = {}) {
  if (!result || result.winner === null) throw new Error('battle not finished');
  if (result.hp[0] <= 0) throw new Error('player HP0: cannot advance to next battle');
  return { startHp: [result.hp[0], overrides.enemyStartHp ?? undefined],
           maxHp: [result.maxHp[0], overrides.enemyMaxHp ?? undefined], ...overrides.config };
}
export { CARDS };
