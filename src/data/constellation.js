// 『境界列車と幻想の絵本』Phase 03.2 星座型冒険マップ定義
// 星座の形・地点位置・接続構造は固定し、マス内容だけを冒険開始時に生成する。
// 新しい国を追加する場合は CONSTELLATION_DEFS へ1件追加する（UI本体は書き換えない）。

// ワールド座標系（表示専用。カメラのパン／ズームはこの座標に対して行う）
export const CONSTELLATION_WORLD = { width: 1600, height: 1250 };

// 段階構造: 到着駅1 → 第1段階3 → 第2段階3 → 中ボス1 → 第4段階3 → 第5段階3 → 最終ボス1
// layer は既存ラン層の互換のため到着駅=0、攻略マス=1..6 とする。
const P = (positionId, layer, slot, x, y, links) =>
  ({ positionId, layer, slot, x, y, links });

export const TOY_CONSTELLATION_POSITIONS = [
  P('arrival', 0, 'center', 800, 1150, ['s1-left', 's1-center', 's1-right']),
  P('s1-left', 1, 'left', 500, 1005, ['s2-left', 's2-center']),
  P('s1-center', 1, 'center', 800, 975, ['s2-left', 's2-center', 's2-right']),
  P('s1-right', 1, 'right', 1100, 1005, ['s2-center', 's2-right']),
  P('s2-left', 2, 'left', 500, 825, ['midboss']),
  P('s2-center', 2, 'center', 800, 795, ['midboss']),
  P('s2-right', 2, 'right', 1100, 825, ['midboss']),
  P('midboss', 3, 'center', 800, 632, ['s4-left', 's4-center', 's4-right']),
  P('s4-left', 4, 'left', 500, 465, ['s5-left', 's5-center']),
  P('s4-center', 4, 'center', 800, 435, ['s5-left', 's5-center', 's5-right']),
  P('s4-right', 4, 'right', 1100, 465, ['s5-center', 's5-right']),
  P('s5-left', 5, 'left', 500, 290, ['finalboss']),
  P('s5-center', 5, 'center', 800, 278, ['finalboss']),
  P('s5-right', 5, 'right', 1100, 290, ['finalboss']),
  P('finalboss', 6, 'center', 800, 112, []),
];

// Phase 26 魔法の国: 3-3-1-3-1（到着駅＋5階層・1周5地点）。
// 位置は既存星座マップUIを流用するための表示座標（星座名・シルエットは仮）。
export const MAGIC_CONSTELLATION_POSITIONS = [
  P('arrival', 0, 'center', 800, 1150, ['m1-left', 'm1-center', 'm1-right']),
  P('m1-left', 1, 'left', 500, 975, ['m2-left', 'm2-center', 'm2-right']),
  P('m1-center', 1, 'center', 800, 945, ['m2-left', 'm2-center', 'm2-right']),
  P('m1-right', 1, 'right', 1100, 975, ['m2-left', 'm2-center', 'm2-right']),
  P('m2-left', 2, 'left', 500, 785, ['midboss']),
  P('m2-center', 2, 'center', 800, 755, ['midboss']),
  P('m2-right', 2, 'right', 1100, 785, ['midboss']),
  P('midboss', 3, 'center', 800, 592, ['m4-left', 'm4-center', 'm4-right']),
  P('m4-left', 4, 'left', 500, 405, ['finalboss']),
  P('m4-center', 4, 'center', 800, 375, ['finalboss']),
  P('m4-right', 4, 'right', 1100, 405, ['finalboss']),
  P('finalboss', 5, 'center', 800, 172, []),
];

// Phase 48 月影の国: 3-3-1-3-1（星座名・シルエット・施設名は仮）
export const MOONSHADOW_CONSTELLATION_POSITIONS = [
  P('arrival', 0, 'center', 800, 1150, ['n1-left', 'n1-center', 'n1-right']),
  P('n1-left', 1, 'left', 500, 975, ['n2-left', 'n2-center', 'n2-right']),
  P('n1-center', 1, 'center', 800, 945, ['n2-left', 'n2-center', 'n2-right']),
  P('n1-right', 1, 'right', 1100, 975, ['n2-left', 'n2-center', 'n2-right']),
  P('n2-left', 2, 'left', 500, 785, ['midboss']),
  P('n2-center', 2, 'center', 800, 755, ['midboss']),
  P('n2-right', 2, 'right', 1100, 785, ['midboss']),
  P('midboss', 3, 'center', 800, 592, ['n4-left', 'n4-center', 'n4-right']),
  P('n4-left', 4, 'left', 500, 405, ['finalboss']),
  P('n4-center', 4, 'center', 800, 375, ['finalboss']),
  P('n4-right', 4, 'right', 1100, 405, ['finalboss']),
  P('finalboss', 5, 'center', 800, 172, []),
];

export const CONSTELLATION_DEFS = {
  moonshadow: {
    countryId: 'moonshadow',
    name: '紅月座（仮）',
    silhouetteAssetId: 'constellation.moonshadow-moon',
    backgroundAssetId: 'bg.moonshadow-capital-day',
    positions: MOONSHADOW_CONSTELLATION_POSITIONS,
    structure: [3, 3, 1, 3, 1],
    collectiblePositionIds: MOONSHADOW_CONSTELLATION_POSITIONS
      .filter(p => p.layer > 0).map(p => p.positionId),
  },
  magic: {
    countryId: 'magic',
    name: '魔導書座',
    silhouetteAssetId: 'constellation.magic-book',
    // 魔導書座は横長素材のため表示高さを個別指定（表示専用）
    silhouetteHeight: 760,
    backgroundAssetId: 'bg.magic-academy-city',
    positions: MAGIC_CONSTELLATION_POSITIONS,
    structure: [3, 3, 1, 3, 1],
    collectiblePositionIds: MAGIC_CONSTELLATION_POSITIONS
      .filter(p => p.layer > 0).map(p => p.positionId),
  },
  toy: {
    countryId: 'toy',
    name: 'テディベア座',
    silhouetteAssetId: 'constellation.teddy',
    backgroundAssetId: 'bg.toy-country', // 既存地形背景で仮対応（専用背景は未制作）
    positions: TOY_CONSTELLATION_POSITIONS,
    structure: [3, 3, 1, 3, 3, 1],
    // 収集対象は到着駅を除く14地点
    collectiblePositionIds: TOY_CONSTELLATION_POSITIONS
      .filter(p => p.layer > 0).map(p => p.positionId),
  },
};
export const constellationDef = countryId => CONSTELLATION_DEFS[countryId] || null;

// マス生成の仮パラメータ（外部データとして調整可能）。
// weights は抽選時の基本比率であり、最低保証・制約による棄却後の
// 実測出現率とは異なる（実測は報告書・生成仕様に別途集計する）。
export const MAP_GENERATION_CONFIG = {
  weights: { battle: 35, elite: 15, event: 20, chest: 15, rest: 15 },
  minimums: { battle: 2, elite: 1, event: 1, chest: 1, rest: 1 },
  maxAttempts: 200,
  // 再抽選上限到達時の有効フォールバック配置（位置ID順: s1左中右, s2左中右, s4左中右, s5左中右）
  fallbackTypes: [
    'battle', 'event', 'chest',
    'rest', 'battle', 'elite',
    'event', 'rest', 'battle',
    'chest', 'event', 'rest',
  ],
};
export const RANDOM_NODE_TYPES = Object.keys(MAP_GENERATION_CONFIG.weights);

// マス種類 → 施設素材・表示名（種類の表現。攻略状態は星装飾で別に表現する）
export const NODE_FACILITY = {
  battle: { assetId: 'map.facility.town', name: '積み木の街', label: '通常戦' },
  elite: { assetId: 'map.facility.factory', name: 'からくり工場', label: '強敵' },
  event: { assetId: 'map.facility.shop', name: 'おもちゃ屋', label: 'イベント' },
  chest: { assetId: 'map.facility.chest', name: '玩具箱', label: '宝箱' },
  rest: { assetId: 'map.facility.garden', name: 'ぬいぐるみの庭', label: '休憩' },
  midboss: { assetId: 'map.facility.fortress', name: 'ぬいぐるみの砦', label: '中ボス' },
  finalboss: { assetId: 'map.facility.castle', name: '人形の城', label: '最終ボス' },
  arrival: { assetId: 'icon.train', name: '到着駅', label: '到着駅' },
};

// Phase 28 魔法の国マス施設（ユーザー提供アイコン7点・施設名も割り当て表に統一）
export const MAGIC_NODE_FACILITY = {
  battle: { assetId: 'map.facility.magic-town', name: '学院街', label: '通常戦' },
  elite: { assetId: 'map.facility.magic-tower', name: '禁忌の研究塔', label: '強敵' },
  event: { assetId: 'map.facility.magic-lab', name: '魔法研究室', label: 'イベント' },
  chest: { assetId: 'map.facility.magic-chest', name: '魔導宝箱', label: '宝箱' },
  rest: { assetId: 'map.facility.magic-spring', name: '魔力の泉', label: '休憩' },
  midboss: { assetId: 'map.facility.magic-archive', name: '禁書保管庫', label: '中ボス' },
  finalboss: { assetId: 'map.facility.magic-palace', name: '天穹の魔導宮', label: '最終ボス' },
  arrival: { assetId: 'icon.train', name: '到着駅', label: '到着駅' },
};
export const nodeFacilityFor = (countryId, type) =>
  (countryId === 'magic' ? MAGIC_NODE_FACILITY : NODE_FACILITY)[type] || {};

// 攻略状態・種類 → 星の共通装飾（状態の表現。施設画像とは別レイヤー）
export const NODE_STAR_ASSET = {
  uncleared: 'map.star.silver',   // 未攻略: 暗い光（銀星を減光表示）
  available: 'map.star.white',    // 選択可能: 白金星＋緩やかな点滅
  selected: 'map.star.white',     // 選択中: 白金星＋白/金発光
  cleared: 'map.star.gold',       // 攻略済み: 金星
  elite: 'map.star.red',          // 強敵: 赤星
  midboss: 'map.star.laurel',     // 中ボス: 月桂樹付き金星
  finalboss: 'map.star.crown',    // 最終ボス: 王冠付き紫星
};

// 星座完成報酬のデータ構造（報酬量・正式名称・限定称号は未確定。
// 独断で性能や素材量を決めず、仮表示と達成フラグのみ実装する）
export const CONSTELLATION_REWARDS = [
  { id: 'half', rate: 0.5, name: '星座50%達成（仮）', reward: null, status: 'undecided' },
  { id: 'full-normal', rate: 1, difficulty: 'normal', name: '星座完成報酬 Normal（仮）', reward: null, status: 'undecided' },
  { id: 'full-hard', rate: 1, difficulty: 'hard', name: '星座完成報酬 Hard（仮）', reward: null, status: 'undecided' },
];
