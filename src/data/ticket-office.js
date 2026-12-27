// 『境界列車と幻想の絵本』Phase 03.3E 切符売り場・交換所・召喚 設定
// 価格・排出確率・天井・交換ポイント等の数値はすべて「仮値」であり、
// 正式なゲームバランスではない。バランス検証後にこのファイルの値だけを
// 差し替えて調整できるよう、ロジック側に数値を埋め込まない。
// 課金（現実の金銭）機能は実装しない。未確定の特殊冒険ルール・
// 新規限定カードの名称/能力/数値はここでも確定しない（構造のみ）。
import { QUEST_TICKETS } from './quest-masters.js';
import { GACHA_MASTERS } from './gacha-masters.js';

export const TICKET_OFFICE_CONFIG = {
  provisional: true, // 仮値であることの明示（UI・報告書で参照）
  // 召喚切符1枚の金貨価格（仮値）
  summonTicketPriceGold: 30,
  // 天井: この回数連続でURが出なければ次回UR確定（仮値）
  pityThreshold: 80,
  // 召喚1回あたりの交換ポイント（仮値）
  exchangePointsPerSummon: 1,
  // 交換ポイントによる指定カード交換の必要ポイント（仮値）
  pointExchangeCost: 100,
  // Phase 15 天井ポイント（ガチャごとに分離。既存交換ポイントとは別）
  ceilingPointsPerSummon: 1,
  ceilingPointsMax: 1000,
  ceilingExchangeCostByRarity: { N: 5, R: 10, SR: 50, UR: 100 },
};

// ---------------------------------------------------------------- 路線
// 路線解放と出発時のNormal/Hard選択は別システムとして管理する。
// 第2国以降は未制作のため購入可能な路線はまだ無く、ロック表示と
// 管理基盤のみ。将来国が追加されたら implemented:true と価格・条件を
// ここへ設定するだけで購入処理が使える（データ駆動）。
export const ROUTES = [
  { countryId: 'toy', name: 'おもちゃの国', implemented: true,
    priceGold: 0, freeUnlock: true, condition: null,
    conditionText: '最初の国（無料解放）' },
  { countryId: 'magic', name: '魔法の国', implemented: true,
    priceGold: 0, freeUnlock: true,
    condition: { type: 'countryFirstClear', country: 'toy', difficulty: 'normal' },
    conditionText: 'おもちゃの国Normalクリアで解放（購入不要）' },
  { countryId: 'moonshadow', name: '月影の国', implemented: true,
    priceGold: 0, freeUnlock: true,
    condition: { type: 'countryFirstClear', country: 'magic', difficulty: 'normal' },
    conditionText: '魔法の国Normalクリアで解放（購入不要・暫定）' },
  { countryId: 'locked-country-2', name: '未公開の国', implemented: false,
    priceGold: null, freeUnlock: false, condition: null,
    conditionText: '未制作（解放条件・価格は未確定）' },
];

// ---------------------------------------------------------------- 特別切符
// 消費型アイテムの管理基盤。Phase 09でピンクの切符（切符ポストの
// クエスト用）のみ実装済みとして先頭へ追加する（定義の正本は
// quest-masters.js の QUEST_TICKETS。所持数・購入は共通基盤）。
// 既存5種は特殊冒険ルール未確定のため implemented:false のまま
// （購入・使用不可、表示は未実装明示）。
export const SPECIAL_TICKETS = [
  ...QUEST_TICKETS.map(t => ({
    ticketId: t.ticketId, name: t.name, assetId: t.assetId, text: t.text,
    implemented: t.implemented, priceGold: t.priceGold,
    provisional: t.provisional === true,
    usableCountries: t.usableCountries, usableDifficulties: t.usableDifficulties,
  })),
  { ticketId: 'gold', name: '黄金の切符', assetId: 'ticket.gold',
    text: '特別報酬を獲得できる冒険（特殊ルール未確定・未実装）',
    implemented: false, priceGold: null,
    usableCountries: [], usableDifficulties: [] },
  { ticketId: 'curse', name: '呪われた切符', assetId: 'ticket.curse',
    text: '呪いを受けた状態で開始する挑戦（特殊ルール未確定・未実装）',
    implemented: false, priceGold: null,
    usableCountries: [], usableDifficulties: [] },
  { ticketId: 'phantom', name: '幻影の切符', assetId: 'ticket.phantom',
    text: '隠された国への一時的な航路（特殊ルール未確定・未実装）',
    implemented: false, priceGold: null,
    usableCountries: [], usableDifficulties: [] },
  { ticketId: 'reverse', name: '逆行の切符', assetId: 'ticket.reverse',
    text: '特殊なルート変更が可能な冒険（特殊ルール未確定・未実装）',
    implemented: false, priceGold: null,
    usableCountries: [], usableDifficulties: [] },
  { ticketId: 'trial', name: '試練の切符', assetId: 'ticket.trial',
    text: '通常とは異なる制限付き攻略（特殊ルール未確定・未実装）',
    implemented: false, priceGold: null,
    usableCountries: [], usableDifficulties: [] },
];
export const SPECIAL_TICKET_IDS = SPECIAL_TICKETS.map(t => t.ticketId);
export const specialTicketDef = id =>
  SPECIAL_TICKETS.find(t => t.ticketId === id) || null;

// ---------------------------------------------------------------- 召喚
// ガチャ定義の正本は src/data/gacha-masters.js（Phase 10）。
// ここでは既存コード互換のバナー形式へ変換して再公開する。
// 通常召喚: 無属性プール、仮設定 N70/R23/SR6/UR1、天井80・交換ポイントあり。
//   現行の無属性プールにはURカードが存在しないため、URを引いた場合は
//   次点レア度（SR）へフォールバックする（実効確率は報告書参照）。
// おもちゃの国限定召喚（limited-toy）: Phase 10 で開催開始。
//   N70/R26/SR3/UR1、天井・確定枠・交換ポイントなし、使用チケットは
//   既存召喚切符と共通。排出カードは gacha-masters の明示リスト。
export const SUMMON_RARITY_RATES = { N: 70, R: 23, SR: 6, UR: 1 };
export const SUMMON_BANNERS = GACHA_MASTERS.map(g => ({
  bannerId: g.gachaId, name: g.name, bannerTitle: g.bannerTitle,
  kind: g.kind, countryId: g.countryId, ticketId: g.ticketId,
  active: g.active, poolFaction: g.poolFaction,
  ...(g.poolCardIds ? { poolCardIds: [...g.poolCardIds] } : {}),
  bannerCardIds: [...g.bannerCardIds],
  unlockCondition: g.unlockCondition,
  pity: g.pity, exchangePointsPerSummon: g.exchangePointsPerSummon,
  rates: { ...g.rates }, text: g.text,
}));
export const SUMMON_BANNER_IDS = SUMMON_BANNERS.map(b => b.bannerId);
export const summonBannerDef = id =>
  SUMMON_BANNERS.find(b => b.bannerId === id) || null;

// カードごとの入手経路（分類）。リーダー解放・Hard衣装は召喚で代替しない。
export const CARD_OBTAIN_ROUTES = {
  neutral: ['normal-summon', 'reward'],          // 無属性: 通常召喚・既存報酬
  country: ['country-reward', 'designated-summon'], // 国固有: 攻略・指定召喚
  bossFirst: ['boss-reward'],                    // 中ボス固定報酬（撃破のたび）
  bossFinal: ['boss-first-reward', 'country-reward'], // 最終ボス初回固定＋報酬抽選UR枠
  summonLimited: ['limited-gacha'], // 限定召喚のみ（Phase 10）
  exchangeLimited: ['exchange-shop'],            // 交換所限定（未制作）
  token: ['token'],                              // トークン（収集対象外）
};
export function cardObtainRouteKind(cardMeta, limitedCardId, tokenIds) {
  if (!cardMeta) return null;
  if (tokenIds.includes(cardMeta.cardId)) return 'token';
  if (cardMeta.acquisition === 'limited-gacha') return 'summonLimited';
  if (cardMeta.acquisition === 'boss-reward')
    return cardMeta.bossRewardKind === 'finalboss' ? 'bossFinal' : 'bossFirst';
  if (cardMeta.cardId === limitedCardId) return 'bossFirst';
  if (cardMeta.faction === 'neutral') return 'neutral';
  return 'country';
}

// ---------------------------------------------------------------- 交換所
// 商品分類: 絵本の欠片・記憶の欠片・特別切符・召喚切符・通常カード・
// 限定カード・限定装飾。価格は仮値（設定変更可能）。
// grant: {materials|memoryFragments|summonTickets|specialTicket|cardId|cosmetic}
export const SHOP_PERMANENT_PRODUCTS = [
  { productId: 'perm-fragments', category: 'materials', name: '絵本の欠片 ×20',
    text: 'カード強化素材', priceGold: 10, repeatable: true,
    grant: { materials: 20 } },
  { productId: 'perm-memory', category: 'memory', name: '記憶の欠片 ×1',
    text: 'リーダー育成素材（1個＝10EXP）', priceGold: 15, repeatable: true,
    grant: { memoryFragments: 1 } },
  { productId: 'perm-summon-ticket', category: 'summon-ticket',
    name: '召喚切符 ×1', text: '時空召喚に使用', priceGold: 30,
    repeatable: true, grant: { summonTickets: 1 } },
  { productId: 'perm-summon-ticket-10', category: 'summon-ticket',
    name: '召喚切符 ×10', text: '時空召喚に使用（まとめ買い・仮価格）',
    priceGold: 270, repeatable: true, grant: { summonTickets: 10 } },
];
// 更新商品テンプレート: 冒険帰還時にこの中から決定的に選ばれる。
// 画面を開き直すだけでは更新されない。内容と購入済み状態はセーブされる。
export const SHOP_ROTATING_TEMPLATES = [
  { templateId: 'rot-fragments', category: 'materials',
    name: '絵本の欠片 ×50（更新商品）', text: 'カード強化素材',
    priceGold: 20, grant: { materials: 50 } },
  { templateId: 'rot-memory', category: 'memory',
    name: '記憶の欠片 ×3（更新商品）', text: 'リーダー育成素材',
    priceGold: 36, grant: { memoryFragments: 3 } },
  { templateId: 'rot-summon-ticket', category: 'summon-ticket',
    name: '召喚切符 ×3（更新商品）', text: '時空召喚に使用',
    priceGold: 75, grant: { summonTickets: 3 } },
  { templateId: 'rot-card', category: 'card',
    name: '通常カード（更新商品）', text: '無属性カード1枚（重複時は素材変換）',
    priceGoldByRarity: { N: 40, R: 80, SR: 160, UR: 320 },
    grantCardFromPool: 'neutral-rare' }, // R/SR無属性から決定的に選択
];
export const SHOP_ROTATING_SLOTS = 3;
// 限定商品: 特定条件の達成で解放。1回のみ購入可能。
export const SHOP_LIMITED_PRODUCTS = [
  { productId: 'limited-first-clear', category: 'materials',
    name: '初回攻略記念：絵本の欠片 ×50', text: 'おもちゃの国初回攻略で解放',
    priceGold: 20, grant: { materials: 50 },
    condition: { type: 'countryFirstClear', country: 'toy', difficulty: 'normal' },
    conditionText: 'おもちゃの国 Normal 初回攻略' },
  { productId: 'limited-elite-10', category: 'memory',
    name: '強敵討伐記念：記憶の欠片 ×3', text: '強敵累計10勝で解放',
    priceGold: 30, grant: { memoryFragments: 3 },
    condition: { type: 'eliteWins', count: 10 },
    conditionText: '強敵累計10勝' },
  { productId: 'limited-collection-50', category: 'summon-ticket',
    name: '収集記念：召喚切符 ×3', text: 'カード収集50%で解放',
    priceGold: 60, grant: { summonTickets: 3 },
    condition: { type: 'collectionRate', rate: 0.5 },
    conditionText: 'カード収集率50%達成' },
  // 限定カード・限定装飾は構造のみ（新規カードの名称・能力・数値は未確定。
  // 限定カードがなければ攻略できないバランスにはしない）。
  { productId: 'limited-card-slot', category: 'limited-card',
    name: '交換所限定カード（未制作）',
    text: '交換所のみで獲得できるカードの枠。名称・能力・数値は未確定。',
    priceGold: null, grant: null, implemented: false,
    condition: null, conditionText: '未制作' },
  { productId: 'limited-cosmetic-slot', category: 'cosmetic',
    name: '限定装飾（未制作）',
    text: 'カード裏面・個室装飾・衣装などの枠。内容は未確定。',
    priceGold: null, grant: null, implemented: false,
    condition: null, conditionText: '未制作' },
];

// ---------------------------------------------------------------- 記念切符
// 消費されないコレクション。既存の攻略履歴から判定し、履歴を捏造しない。
// 収集報酬は将来追加できる構造（rewards枠のみ、量・名称は未確定）。
export const MEMORIAL_TICKETS = [
  { memorialId: 'memorial-toy-normal', name: 'おもちゃの国 記念切符',
    assetId: 'ticket.gold',
    condition: { type: 'countryFirstClear', country: 'toy', difficulty: 'normal' },
    conditionText: 'おもちゃの国 Normal 初回攻略',
    text: '初めておもちゃの国を攻略した記念の切符。' },
  { memorialId: 'memorial-toy-hard', name: 'おもちゃの国 Hard 記念切符',
    assetId: 'ticket.trial',
    condition: { type: 'countryFirstClear', country: 'toy', difficulty: 'hard' },
    conditionText: 'おもちゃの国 Hard 初回攻略',
    text: 'おもちゃの国Hardを初めて攻略した記念の切符。' },
  { memorialId: 'memorial-special', name: '特別冒険 記念切符',
    assetId: 'ticket.phantom',
    condition: { type: 'specialAdventure' },
    conditionText: '特別な航路の攻略（特殊冒険未実装）',
    text: '特別冒険の記念切符（未実装のため入手不可）。' },
  { memorialId: 'memorial-constellation-half', name: '星座 記念切符（半分）',
    assetId: 'ticket.summon',
    condition: { type: 'constellationRate', country: 'toy',
                 difficulty: 'normal', rate: 0.5 },
    conditionText: 'おもちゃの国 星座収集50%',
    text: '星座の星を半分集めた記念の切符。' },
  { memorialId: 'memorial-constellation-full', name: '星座 記念切符（完成）',
    assetId: 'ticket.reverse',
    condition: { type: 'constellationRate', country: 'toy',
                 difficulty: 'normal', rate: 1 },
    conditionText: 'おもちゃの国 星座収集100%',
    text: '星座を完成させた記念の切符。' },
];
export const MEMORIAL_TICKET_IDS = MEMORIAL_TICKETS.map(m => m.memorialId);

// 切符売り場の施設選択領域（背景1672×941座標系。SVGポリゴンで
// 背景とクリック領域を分離し、サイズ変更でも当たり判定がずれない）
export const TICKET_OFFICE_AREAS = [
  { id: 'summon', label: '時空召喚機',
    points: '75,300 150,190 420,190 505,300 505,680 75,680',
    labelX: 290, labelY: 165 },
  { id: 'routes', label: '切符購入・路線解放',
    points: '520,300 600,215 1070,215 1150,300 1150,585 520,585',
    labelX: 835, labelY: 195 },
  { id: 'memorial', label: '記念切符コレクション',
    points: '1170,230 1250,185 1580,185 1640,260 1640,680 1170,680',
    labelX: 1405, labelY: 165 },
  { id: 'shop', label: 'アイテム・限定カード交換所',
    points: '30,760 250,705 1420,705 1640,760 1640,900 30,900',
    labelX: 835, labelY: 800 },
];
