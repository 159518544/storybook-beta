// 『境界列車と幻想の絵本』Phase 02 ラン層マスター
// 祝福・呪い・一時強化・イベント・報酬表・抽選プールを自前定義し、
// cards.js（並行拡張中）には依存しない。数値は指示書8・9章の初期仮値。

// ---- カード抽選プール（無属性24＋おもちゃ25。中ボス報酬toy_u08・トークンは除外） ----
// kind は一時強化の対象判定用。rarity/faction は報酬抽選用。
const meta = (cardId, rarity, faction, kind, acquisition = 'standard',
              bossRewardKind = null) =>
  ({ cardId, rarity, faction, kind, acquisition, bossRewardKind });

export const CARD_POOL = [
  // 無属性24種（既存15＋Beta 0.2新規9）
  meta('neu_u01', 'N', 'neutral', 'unit'),
  meta('neu_u02', 'N', 'neutral', 'unit'),
  meta('neu_u03', 'N', 'neutral', 'unit'),
  meta('neu_u04', 'N', 'neutral', 'unit'),
  meta('neu_u05', 'N', 'neutral', 'unit'),
  meta('neu_u06', 'N', 'neutral', 'unit'),
  meta('neu_u07', 'N', 'neutral', 'unit'),
  meta('neu_u08', 'R', 'neutral', 'unit'),
  meta('neu_u09', 'SR', 'neutral', 'unit'),
  meta('neu_s01', 'N', 'neutral', 'spell'),
  meta('neu_s02', 'N', 'neutral', 'spell'),
  meta('neu_s03', 'N', 'neutral', 'spell'),
  meta('neu_s04', 'N', 'neutral', 'spell'),
  meta('neu_s05', 'N', 'neutral', 'spell'),
  meta('neu_s06', 'R', 'neutral', 'spell'),
  meta('neu_u10', 'N', 'neutral', 'unit'),
  meta('neu_u11', 'N', 'neutral', 'unit'),
  meta('neu_u12', 'SR', 'neutral', 'unit'),
  meta('neu_u13', 'SR', 'neutral', 'unit'),
  meta('neu_s07', 'N', 'neutral', 'spell'),
  meta('neu_s08', 'N', 'neutral', 'spell'),
  meta('neu_s09', 'R', 'neutral', 'spell'),
  meta('neu_s10', 'R', 'neutral', 'spell'),
  meta('neu_s11', 'SR', 'neutral', 'spell'),
  // おもちゃの国ランダム25種（既存10＋Beta 0.2新規15）
  meta('toy_u01', 'N', 'toy', 'unit'),
  meta('toy_u02', 'N', 'toy', 'unit'),
  meta('toy_u03', 'N', 'toy', 'unit'),
  meta('toy_s01', 'N', 'toy', 'spell'),
  meta('toy_u04', 'R', 'toy', 'unit'),
  meta('toy_s02', 'R', 'toy', 'spell'),
  meta('toy_u05', 'R', 'toy', 'unit'),
  meta('toy_u06', 'SR', 'toy', 'unit'),
  meta('toy_s03', 'SR', 'toy', 'spell'),
  meta('toy_u07', 'UR', 'toy', 'unit'),
  meta('toy_u09', 'N', 'toy', 'unit'),
  meta('toy_u10', 'N', 'toy', 'unit'),
  meta('toy_u11', 'R', 'toy', 'unit'),
  meta('toy_u12', 'R', 'toy', 'unit'),
  meta('toy_u13', 'R', 'toy', 'unit'),
  meta('toy_u14', 'R', 'toy', 'unit'),
  meta('toy_u15', 'SR', 'toy', 'unit'),
  meta('toy_u16', 'SR', 'toy', 'unit'),
  meta('toy_u17', 'SR', 'toy', 'unit'),
  meta('toy_s04', 'R', 'toy', 'spell'),
  meta('toy_s05', 'R', 'toy', 'spell'),
  meta('toy_s06', 'R', 'toy', 'spell'),
  meta('toy_s07', 'R', 'toy', 'spell'),
  meta('toy_s08', 'SR', 'toy', 'spell'),
  meta('toy_s09', 'SR', 'toy', 'spell'),
];

// 中ボス撃破報酬カード（Phase 04.2: 初回限定を廃止し、撃破のたびに獲得処理を通る。
// ランダム抽選・宝箱・イベント報酬には含めない）
export const LIMITED_CARD = meta('toy_u08', 'SR', 'toy', 'unit', 'boss-reward', 'midboss');
export const LIMITED_CARD_ID = LIMITED_CARD.cardId;
export const MIDBOSS_REWARD_CARD_ID = LIMITED_CARD_ID;

// 生成トークン（収集・抽選・デッキ構築の対象外）
export const TOKEN_IDS = ['toy_t01', 'toy_t02', 'toy_t03', 'toy_t04',
  'mgc_t01', 'mgc_t02', 'mgc_t03', 'mgc_t04', 'moon_t01'];

// Phase 10 限定召喚カード7種（収集・編成・強化・図鑑の対象だが、
// 通常抽選プール CARD_POOL には含めない。入手は限定召喚のみ）
export const LIMITED_GACHA_CARDS = [
  meta('toy_s10', 'SR', 'toy', 'spell', 'limited-gacha'),
  meta('toy_u18', 'SR', 'toy', 'unit', 'limited-gacha'),
  meta('toy_u19', 'UR', 'toy', 'unit', 'limited-gacha'),
  meta('toy_u20', 'UR', 'toy', 'unit', 'limited-gacha'),
  meta('toy_u21', 'SR', 'toy', 'unit', 'limited-gacha'),
  meta('toy_u22', 'UR', 'toy', 'unit', 'limited-gacha'),
  meta('toy_s11', 'UR', 'toy', 'spell', 'limited-gacha'),
];
// Phase 12 無属性限定召喚カード12種（入手は無属性限定召喚のみ）
export const NEUTRAL_LIMITED_GACHA_CARDS = [
  meta('neu_l01', 'SR', 'neutral', 'spell', 'limited-gacha'),
  meta('neu_l02', 'SR', 'neutral', 'spell', 'limited-gacha'),
  meta('neu_l03', 'SR', 'neutral', 'unit', 'limited-gacha'),
  meta('neu_l04', 'SR', 'neutral', 'unit', 'limited-gacha'),
  meta('neu_l05', 'SR', 'neutral', 'unit', 'limited-gacha'),
  meta('neu_l06', 'SR', 'neutral', 'spell', 'limited-gacha'),
  meta('neu_l07', 'UR', 'neutral', 'unit', 'limited-gacha'),
  meta('neu_l08', 'UR', 'neutral', 'spell', 'limited-gacha'),
  meta('neu_l09', 'UR', 'neutral', 'unit', 'limited-gacha'),
  meta('neu_l10', 'UR', 'neutral', 'spell', 'limited-gacha'),
  meta('neu_l11', 'UR', 'neutral', 'unit', 'limited-gacha'),
  meta('neu_l12', 'UR', 'neutral', 'unit', 'limited-gacha'),
];
// 魔法の国カード34種（Phase 27: 報酬はおもちゃ準拠・同数、カードは魔法のみ。
// 中ボス固定報酬 mgc_sr01 を含み通常抽選からは除外、UR01 は別枠で追加。
// Phase31新規4種・Phase34新規3種含む）
export const MAGIC_CARDS_META = [
  meta('mgc_n01', 'N', 'magic', 'unit'),
  meta('mgc_n02', 'N', 'magic', 'unit'),
  meta('mgc_n03', 'N', 'magic', 'unit'),
  meta('mgc_n04', 'N', 'magic', 'unit'),
  meta('mgc_n05', 'N', 'magic', 'spell'),
  meta('mgc_n06', 'N', 'magic', 'spell'),
  meta('mgc_n07', 'N', 'magic', 'spell'),
  meta('mgc_n08', 'N', 'magic', 'spell'),
  meta('mgc_n09', 'N', 'magic', 'spell'),
  meta('mgc_n10', 'N', 'magic', 'spell'),
  meta('mgc_n11', 'N', 'magic', 'spell'),
  meta('mgc_n12', 'N', 'magic', 'spell'),
  meta('mgc_r01', 'R', 'magic', 'unit'),
  meta('mgc_r02', 'R', 'magic', 'unit'),
  meta('mgc_r03', 'R', 'magic', 'unit'),
  meta('mgc_r04', 'R', 'magic', 'unit'),
  meta('mgc_r05', 'R', 'magic', 'unit'),
  meta('mgc_r06', 'R', 'magic', 'spell'),
  meta('mgc_r07', 'R', 'magic', 'spell'),
  meta('mgc_r08', 'R', 'magic', 'spell'),
  meta('mgc_r09', 'R', 'magic', 'spell'),
  meta('mgc_r10', 'R', 'magic', 'spell'),
  meta('mgc_r11', 'R', 'magic', 'spell'),
  meta('mgc_sr01', 'SR', 'magic', 'unit', 'boss-reward', 'midboss'),
  meta('mgc_sr02', 'SR', 'magic', 'unit'),
  meta('mgc_sr03', 'SR', 'magic', 'unit'),
  meta('mgc_sr04', 'SR', 'magic', 'spell'),
  meta('mgc_r12', 'R', 'magic', 'spell'),
  meta('mgc_sr11', 'SR', 'magic', 'spell'),
  meta('mgc_sr12', 'SR', 'magic', 'spell'),
  meta('mgc_ur06', 'UR', 'magic', 'spell'),
  meta('mgc_sr13', 'SR', 'magic', 'spell'),
  meta('mgc_r13', 'R', 'magic', 'unit'),
  meta('mgc_r14', 'R', 'magic', 'unit'),
];
// Phase 27 中ボス固定報酬（おもちゃ toy_u08 相当。撃破のたびに獲得、
// ランダム抽選・宝箱・イベント・オート・回想には含めない）
export const MAGIC_MIDBOSS_REWARD_CARD = meta('mgc_sr01', 'SR', 'magic', 'unit', 'boss-reward', 'midboss');
export const MAGIC_MIDBOSS_REWARD_CARD_ID = MAGIC_MIDBOSS_REWARD_CARD.cardId;
// UR01 は最終ボス初回討伐の固定報酬兼、最終ボス等UR枠の抽選対象
// （おもちゃ toy_u07 相当。限定URは含めない）
export const MAGIC_BOSS_REWARD_CARD = meta('mgc_ur01', 'UR', 'magic', 'unit', 'boss-reward', 'finalboss');
// 魔法の国 報酬抽選プール34種（通常34種から中ボス固定を除き、UR枠用にUR01を追加）
export const MAGIC_REWARD_POOL = [
  ...MAGIC_CARDS_META.filter(c => c.cardId !== MAGIC_MIDBOSS_REWARD_CARD_ID),
  MAGIC_BOSS_REWARD_CARD,
];
// 魔法の国 限定召喚カード11種（入手は魔法の国限定召喚のみ）
export const MAGIC_LIMITED_GACHA_CARDS = [
  meta('mgc_sr05', 'SR', 'magic', 'unit', 'limited-gacha'),
  meta('mgc_sr06', 'SR', 'magic', 'unit', 'limited-gacha'),
  meta('mgc_sr07', 'SR', 'magic', 'unit', 'limited-gacha'),
  meta('mgc_sr08', 'SR', 'magic', 'spell', 'limited-gacha'),
  meta('mgc_sr09', 'SR', 'magic', 'spell', 'limited-gacha'),
  meta('mgc_sr10', 'SR', 'magic', 'spell', 'limited-gacha'),
  meta('mgc_ur02', 'UR', 'magic', 'spell', 'limited-gacha'),
  meta('mgc_ur03', 'UR', 'magic', 'unit', 'limited-gacha'),
  meta('mgc_ur04', 'UR', 'magic', 'spell', 'limited-gacha'),
  meta('mgc_ur05', 'UR', 'magic', 'spell', 'limited-gacha'),
  meta('mgc_ur07', 'UR', 'magic', 'spell', 'limited-gacha'),
];
// Phase 48 月影の国カード36種（通常30種は報酬プール、限定6種は限定召喚のみ）
export const MOONSHADOW_CARDS_META = [
  meta('moon_n01', 'N', 'moonshadow', 'unit'),
  meta('moon_n02', 'N', 'moonshadow', 'unit'),
  meta('moon_n03', 'N', 'moonshadow', 'unit'),
  meta('moon_n04', 'N', 'moonshadow', 'unit'),
  meta('moon_n05', 'N', 'moonshadow', 'unit'),
  meta('moon_n06', 'N', 'moonshadow', 'unit'),
  meta('moon_n07', 'N', 'moonshadow', 'spell'),
  meta('moon_n08', 'N', 'moonshadow', 'spell'),
  meta('moon_n09', 'N', 'moonshadow', 'spell'),
  meta('moon_n10', 'N', 'moonshadow', 'spell'),
  meta('moon_r01', 'R', 'moonshadow', 'unit'),
  meta('moon_r02', 'R', 'moonshadow', 'unit'),
  meta('moon_r03', 'R', 'moonshadow', 'unit'),
  meta('moon_r04', 'R', 'moonshadow', 'unit'),
  meta('moon_r05', 'R', 'moonshadow', 'unit'),
  meta('moon_r06', 'R', 'moonshadow', 'unit'),
  meta('moon_r07', 'R', 'moonshadow', 'spell'),
  meta('moon_r08', 'R', 'moonshadow', 'spell'),
  meta('moon_r09', 'R', 'moonshadow', 'spell'),
  meta('moon_r10', 'R', 'moonshadow', 'spell'),
  meta('moon_sr01', 'SR', 'moonshadow', 'unit'),
  meta('moon_sr02', 'SR', 'moonshadow', 'unit'),
  meta('moon_sr03', 'SR', 'moonshadow', 'unit'),
  meta('moon_sr04', 'SR', 'moonshadow', 'spell'),
  meta('moon_sr05', 'SR', 'moonshadow', 'spell'),
  meta('moon_ur01', 'UR', 'moonshadow', 'unit'),
  meta('moon_ur02', 'UR', 'moonshadow', 'unit'),
  meta('moon_ur03', 'UR', 'moonshadow', 'unit'),
  meta('moon_ur04', 'UR', 'moonshadow', 'spell'),
  meta('moon_ur05', 'UR', 'moonshadow', 'spell'),
];
// 月影の国 報酬抽選プール30種（中ボス・最終ボス固定報酬は未確定のため
// 独断で作らず、通常30種すべてを抽選対象とする暫定構成）
export const MOONSHADOW_REWARD_POOL = [...MOONSHADOW_CARDS_META];
export const MOONSHADOW_LIMITED_GACHA_CARDS = [
  meta('moon_gsr01', 'SR', 'moonshadow', 'spell', 'limited-gacha'),
  meta('moon_gsr02', 'SR', 'moonshadow', 'spell', 'limited-gacha'),
  meta('moon_gsr03', 'SR', 'moonshadow', 'unit', 'limited-gacha'),
  meta('moon_gur01', 'UR', 'moonshadow', 'unit', 'limited-gacha'),
  meta('moon_gur02', 'UR', 'moonshadow', 'unit', 'limited-gacha'),
  meta('moon_gur03', 'UR', 'moonshadow', 'unit', 'limited-gacha'),
];
export const LIMITED_GACHA_CARD_IDS = [
  ...LIMITED_GACHA_CARDS, ...NEUTRAL_LIMITED_GACHA_CARDS,
  ...MAGIC_LIMITED_GACHA_CARDS,
  ...MOONSHADOW_LIMITED_GACHA_CARDS].map(c => c.cardId);

// 収集可能カード全151種のメタ（従来115＋月影36）
export const CARD_META = Object.fromEntries(
  [...CARD_POOL, LIMITED_CARD, ...LIMITED_GACHA_CARDS,
   ...NEUTRAL_LIMITED_GACHA_CARDS, ...MAGIC_CARDS_META,
   MAGIC_BOSS_REWARD_CARD, ...MAGIC_LIMITED_GACHA_CARDS,
   ...MOONSHADOW_CARDS_META,
   ...MOONSHADOW_LIMITED_GACHA_CARDS].map((c) => [c.cardId, c]),
);
export const COLLECTIBLE_CARD_IDS = Object.keys(CARD_META);

// 初期解放16種と初期デッキ25枚（cards.jsのstarter構成・PLAYER_DECKと同一）
// Beta 0.2移行で既存プレイヤーへ不足5枚分（neu_u10/u11/s08各1・neu_s07×2）を
// 一度だけ補完する（run.js の beta02DeckMigration フラグで二重取得防止）。
export const INITIAL_UNLOCKED_CARDS = [
  'neu_u01', 'neu_u02', 'neu_u03', 'neu_u04', 'neu_u05', 'neu_u06', 'neu_u07',
  'neu_s01', 'neu_s02', 'neu_s03', 'neu_s04', 'neu_s05',
  'neu_u10', 'neu_u11', 'neu_s07', 'neu_s08',
];
export const INITIAL_DECK = [
  'neu_u01', 'neu_u01', 'neu_u02', 'neu_u02', 'neu_u03', 'neu_u03', 'neu_u04',
  'neu_u05', 'neu_u06', 'neu_u06', 'neu_u07', 'neu_u07',
  'neu_s01', 'neu_s01', 'neu_s02', 'neu_s03', 'neu_s03',
  'neu_s04', 'neu_s04', 'neu_s05',
  'neu_u10', 'neu_u11', 'neu_s07', 'neu_s07', 'neu_s08',
];
export const BETA02_MIGRATION_GRANT = ['neu_u10', 'neu_u11', 'neu_s07', 'neu_s07', 'neu_s08'];
// デッキ枚数は設定値（将来30枚対応）。敵デッキは独立して20枚を維持する。
export const PLAYER_DECK_SIZE = 25;
export const ENEMY_DECK_SIZE = 20;
export const LEGACY_PLAYER_DECK_SIZE = 20;

// 重複カードの素材変換量（指示書8.1）
export const DUPLICATE_MATERIALS = { N: 10, R: 30, SR: 100, UR: 300 };

// ---- 報酬表（指示書8.1。レア度率・所属率は百分率、合計100） ----
export const REWARD_TABLE = {
  normal:    { count: 1, coins: 6,  rarity: { N: 66, R: 28, SR: 6,  UR: 0  }, faction: { toy: 70,  neutral: 30 } },
  elite:     { count: 2, coins: 10, rarity: { N: 30, R: 50, SR: 17, UR: 3  }, faction: { toy: 85,  neutral: 15 } },
  midboss:   { count: 2, coins: 15, rarity: { N: 10, R: 45, SR: 35, UR: 10 }, faction: { toy: 90,  neutral: 10 } },
  finalboss: { count: 3, coins: 20, rarity: { N: 0,  R: 30, SR: 50, UR: 20 }, faction: { toy: 100, neutral: 0  } },
};

// 宝箱（指示書8.1）：カード1枚、N70/R25/SR5/UR0、国80/無20
export const CHEST_TABLE = {
  count: 1,
  rarity: { N: 70, R: 25, SR: 5, UR: 0 },
  faction: { toy: 80, neutral: 20 },
};

// ---- リーダー・世界法則（ラン層自前マスター。指示書7章） ----
export const PLAYER_LEADERS = {
  traveler: {
    leaderId: 'traveler',
    name: '絵本の旅人',
    maxHp: 30,
    passive: {
      trigger: 'battleStart', target: 'selfLeader', condition: null,
      effect: 'healLeader', value: 2,
      text: '戦闘開始時（マリガン後）にHPを2回復（上限は最大HP）',
    },
    active: {
      name: 'ページをめくる', trigger: 'active', target: 'none', condition: null,
      effect: 'draw', value: 1, cost: 2, oncePerTurn: true,
      text: '2マナ：1枚引く（1ターン1回）',
    },
    text: '境界列車に乗って絵本の国々を巡る旅人。',
  },
  'doll-girl': {
    leaderId: 'doll-girl',
    name: '忘れられた人形の少女',
    maxHp: 28,
    passive: {
      trigger: 'battleStart', target: 'none', condition: null,
      effect: 'summonToken', value: 1, tokenId: 'toy_t01',
      text: '戦闘開始時に小型人形1体を召喚。味方のデッキ由来ユニット破壊ごとに修理ゲージ+1（最大5、トークンは加算しない）',
    },
    active: {
      name: 'もう一度、一緒に', trigger: 'active', target: 'allyGraveyardUnit', condition: null,
      effect: 'resummon', value: 1, cost: 0, gaugeCost: 5, maxCost: 3, oncePerTurn: true,
      text: '修理ゲージ5消費：墓地からコスト3以下の味方ユニット1体を選び再召喚（1ターン1回、マナ消費なし）',
    },
    text: '忘れられた人形だった少女。仲間の玩具を修理して守り続けてきた。',
  },
  // 魔法の国リーダー（仮名。攻略後加入の接続点。初期解放には含めない）
  'magic-girl': {
    leaderId: 'magic-girl',
    name: '天才魔法少女（仮）',
    maxHp: 28,
    countryId: 'magic',
    magicPower: { initial: 1, max: 5 },
    passive: {
      name: '魔導の探求', trigger: 'onSpellPlay', target: 'none',
      condition: null, effect: 'gainMagic', value: 1,
      text: 'スペルを使用するたび魔力+1（魔力はターンをまたいで保持）',
    },
    active: {
      name: '魔法陣展開', trigger: 'active', target: 'magicCircle',
      condition: null, effect: 'installMagicCircle', value: 1, cost: 0,
      magicCost: 3, oncePerTurn: true,
      text: '魔力3消費：魔法陣（炎／癒し／知識／増幅）から1つを選んで設置（1ターン1回）',
    },
    text: '魔法学院の天才魔法少女（仮名・正式設定は未確定）。',
  },
  // Phase 55 ロゼリア確定能力（初期HP30・二つの血統・4種選択式A案）
  roselia: {
    leaderId: 'roselia',
    name: '血の女王ロザリア',
    maxHp: 30,
    countryId: 'moonshadow',
    bloodCrystal: { initial: 1, max: 5, gainPerTurnCap: 3 },
    passive: {
      name: '二つの血統', trigger: 'passive', target: 'none',
      condition: null, effect: 'roseliaTwoBloodlines', value: 1,
      text: '自分のターン中、最初に召喚した味方フォロワーを、昼は+0/+1、夜は+1/+0する（各ターン1回まで。途中で昼夜を切り替えても再発動しない）。血晶ゲージを持つ（初期1・最大5。自傷・吸血が発生するたび血晶+1、1ターンの獲得上限3）',
    },
    active: {
      name: 'リーダースキル（4種選択）', trigger: 'active', target: 'none',
      condition: null, effect: 'roseliaSkillChoice', value: 1, cost: 0,
      oncePerTurn: true,
      text: '血晶を消費して4種のスキルから1つを選ぶ（1ターンに1つまで）：血の代償（血晶1：自傷1・1ドロー）／昼夜の境界（血晶1：昼夜切替）／紅月の祝福（血晶2：味方1体+1/+1・吸血付与）／血晶の解放（血晶すべて：敵フォロワー1体に消費数ダメージ）',
    },
    actives: [
      { skillId: 'blood-price', name: '血の代償', trigger: 'active',
        target: 'none', condition: null, effect: 'roseliaBloodPrice',
        value: 1, cost: 0, bloodCrystalCost: 1, oncePerTurn: true,
        summary: '自傷1・1ドロー',
        text: '血晶1消費：自分のリーダーに1ダメージ。カードを1枚引く' },
      { skillId: 'day-night-boundary', name: '昼夜の境界', trigger: 'active',
        target: 'none', condition: null, effect: 'roseliaToggleDayNight',
        value: 1, cost: 0, bloodCrystalCost: 1, oncePerTurn: true,
        summary: '昼夜切替',
        text: '血晶1消費：戦場の昼夜を切り替える' },
      { skillId: 'crimson-blessing', name: '紅月の祝福', trigger: 'active',
        target: 'allyUnit', condition: null,
        effect: 'roseliaCrimsonBlessing', value: 1, cost: 0,
        bloodCrystalCost: 2, oncePerTurn: true,
        summary: '+1/+1・吸血付与',
        text: '血晶2消費：味方フォロワー1体を+1/+1し、吸血を付与する' },
      { skillId: 'blood-crystal-release', name: '血晶の解放', trigger: 'active',
        target: 'enemyUnit', condition: null,
        effect: 'roseliaBloodCrystalRelease', value: 1, cost: 0,
        bloodCrystalCost: 'all', oncePerTurn: true,
        summary: '敵フォロワーに血晶数ダメージ',
        text: '血晶すべて消費：消費した血晶の数と同じダメージを敵フォロワー1体に与える' },
    ],
    text: '人間と吸血鬼の混血の令嬢。昼は本来の性格で、夜は凶変を演じる。',
  },
};

export const WORLD_LAWS = {
  'endless-play': {
    lawId: 'endless-play',
    name: '終わらない遊び',
    source: 'おもちゃの国の世界法則',
    flavor: '壊れても、また遊ぼう。終わらない遊びの約束が、人形たちを呼び戻す。',
    text: '味方のデッキ由来ユニットが3体破壊されるごとに、小型人形1体を召喚（トークン破壊は加算しない。盤面満杯なら発動せず閾値を消費）',
    unlock: { countryId: 'toy', difficulty: 'normal', condition: 'firstClear' },
  },
  // Phase 22 魔法の国の世界法則（ユーザー性能案）。
  // 魔法の国は未解放のため通常プレイでは未解放表示。解放条件は
  // 魔法の国Normal初回クリアで、正式ルート接続時に判定を結線する。
  'endless-quest': {
    lawId: 'endless-quest',
    name: '尽きない探求',
    source: '魔法の国の世界法則',
    flavor: '知りたいという願いは、ページをめくる手をもっと速くする。',
    text: '自分のターン中、最初のスペル使用時に魔力連鎖を追加で+1する（1ターンに1回。全リーダー対象）',
    unlock: { countryId: 'magic', difficulty: 'normal', condition: 'firstClear' },
    assetId: 'world-law.endless-quest',
  },
};
export const MAGIC_LAW_ID = 'endless-quest';
export const FINALBOSS_LAW_ID = 'endless-play';
export const FINALBOSS_LEADER_ID = 'doll-girl';

// ---- 祝福（指示書9.1） ----
export const BLESSINGS = [
  { id: 'secret-toy-box', name: '秘密のおもちゃ箱', text: '毎戦闘開始時に小型人形1体を召喚する。' },
  { id: 'plush-comfort', name: 'ぬいぐるみの安心感', text: '勝利した戦闘終了時にHPを3回復する（最大HPまで）。' },
  { id: 'golden-windup', name: '金色のぜんまい', text: '各戦闘で最初に手札から召喚するユニットのコスト-1（最低1。実際に召喚されるまで消費しない）。' },
  { id: 'play-invitation', name: '遊びの招待状', text: '初期手札+1（手札上限を守る）。' },
];

// ---- 呪い（指示書9.2） ----
export const CURSES = [
  { id: 'broken-windup', name: '壊れたぜんまい', text: '自身の初ターンの使用可能マナ-1（最低0）。代わりに各勝利のカード報酬+1枚。' },
  { id: 'heavy-toy-box', name: '重たいおもちゃ箱', text: '最大手札-2（初期手札も上限内に調整）。代わりに戦闘開始時に小型人形1体を召喚する。' },
  { id: 'torn-plush', name: '破れたぬいぐるみ', text: 'ラン中最大HP-5（下限1、現在HPは新上限以下に丸める）。代わりに各勝利で共通強化素材+10。' },
  { id: 'endless-cleanup', name: '終わらない片付け', text: '戦闘開始時にリーダーHP-2（0以下で即終端）。代わりに各勝利で金貨+3。' },
];

// ---- 一時強化（指示書9.3。対象カードIDの全採用分へ反映、同種1回まで） ----
export const TEMP_BUFFS = [
  { id: 'toy-repair', name: '玩具の補修', text: '選択したユニットカードのHP+1（ラン中のみ）。', targetKind: 'unit' },
  { id: 'wooden-sword-polish', name: '木剣の研磨', text: '選択したユニットカードの攻撃力+1（ラン中のみ）。', targetKind: 'unit' },
  { id: 'lightening', name: '軽量化', text: '選択したカードのコスト-1（最低1、ラン中のみ）。', targetKind: 'any' },
  { id: 'repair-gift', name: '修理の贈り物', text: '選択したユニットカードに「破壊時：小型人形1体召喚」を付与（ラン中のみ）。', targetKind: 'unit' },
];

export const BLESSING_MAP = Object.fromEntries(BLESSINGS.map((b) => [b.id, b]));
export const CURSE_MAP = Object.fromEntries(CURSES.map((c) => [c.id, c]));
export const TEMP_BUFF_MAP = Object.fromEntries(TEMP_BUFFS.map((b) => [b.id, b]));

// 対象なし・候補なし時の代替金貨（指示書9.3「金貨等の明示された代替選択肢」）
export const ALTERNATIVE_COINS = 5;

// ---- イベント（指示書9.4） ----
export const EVENTS = [
  {
    eventId: 'repair-shop',
    name: '壊れたおもちゃの修理屋',
    text: '小さな修理屋が、壊れた玩具たちを並べて店を開いている。「直してあげようか？」',
    choices: [
      { id: 'heal', label: '修理してもらう', text: '金貨5を払ってHPを5回復する。' },
      { id: 'buff', label: '一時強化を受ける', text: '一時強化候補から1種を選び、対象カードに付与する（対象なしの場合は金貨5）。' },
      { id: 'leave', label: '立ち去る', text: '何もせずに先へ進む。' },
    ],
  },
  {
    eventId: 'surprise-box',
    name: 'びっくり箱の三択',
    text: '色とりどりのびっくり箱が3つ並んでいる。中身は開けるまで分からない（報酬カード／祝福／呪いのいずれか）。',
    choices: [
      { id: 'box0', label: '1つ目の箱を開ける', text: '報酬カード・祝福・呪いのいずれかが入っている。' },
      { id: 'box1', label: '2つ目の箱を開ける', text: '報酬カード・祝福・呪いのいずれかが入っている。' },
      { id: 'box2', label: '3つ目の箱を開ける', text: '報酬カード・祝福・呪いのいずれかが入っている。' },
      { id: 'leave', label: '開けずに立ち去る', text: '箱には触れずに先へ進む。' },
    ],
  },
  {
    eventId: 'forgotten-plush',
    name: '忘れられたぬいぐるみ',
    text: '片隅に、誰にも遊んでもらえなかったぬいぐるみが座っている。',
    choices: [
      { id: 'play', label: '一緒に遊ぶ', text: '祝福を1つ得る（取得済みの祝福は除外。候補がなければ金貨5）。' },
      { id: 'invite', label: '旅に誘う', text: 'おもちゃの国のカードを1枚得る（宝箱のレア度率）。' },
      { id: 'watch', label: 'そっと見守る', text: '何もせずに先へ進む。' },
    ],
  },
  {
    eventId: 'toy-train-stop',
    name: '玩具列車の停留所',
    text: '玩具列車が小さな停留所に止まっている。車掌が声をかけてきた。',
    choices: [
      { id: 'heal', label: '休ませてもらう', text: '金貨5を払ってHPを5回復する。' },
      { id: 'cargo', label: '危険な貨物を引き受ける', text: '呪いを1つ受ける代わりに金貨10を得る。' },
      { id: 'leave', label: '見送る', text: '列車を見送って先へ進む。' },
    ],
  },
  {
    eventId: 'doll-tea-party',
    name: '人形たちのお茶会',
    text: '人形たちが小さなテーブルを囲んでお茶会を開いている。「一緒にどうぞ」',
    choices: [
      { id: 'heal', label: 'お茶をいただく', text: 'HPを4回復する。' },
      { id: 'buff', label: '贈り物を受け取る', text: '一時強化候補から1種を選び、対象カードに付与する（対象なしの場合は金貨5）。' },
      { id: 'random', label: '人形たちの気まぐれに任せる', text: '祝福または呪いのどちらか一方をランダムに得る（50:50）。' },
      { id: 'leave', label: '立ち去る', text: 'お礼を言って先へ進む。' },
    ],
  },
];

export const EVENT_MAP = Object.fromEntries(EVENTS.map((e) => [e.eventId, e]));
export const EVENT_IDS = EVENTS.map((e) => e.eventId);

export function getEvent(eventId) {
  const event = EVENT_MAP[eventId];
  if (!event) throw new Error(`unknown eventId: ${eventId}`);
  return event;
}
