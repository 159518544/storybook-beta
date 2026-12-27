// 『境界列車と幻想の絵本』Phase 03.3B 時空の記憶書庫（コレクション施設）定義。
// 絵本・章・収集報酬のデータ管理のみを担い、戦闘・カード性能・報酬量・
// ドロップ率・解放条件は変更しない。未確定の報酬量・称号名・外見は
// 独断で決めず、達成条件と解放権利（データ枠）だけを管理する。
import { COLLECTIBLE_CARDS, cardFactionDef } from './cards.js';

// 絵本定義。新国はここへ1件追加するだけで書庫UIに表示される
// （UI本体は書き換えない）。未制作国は名称・内容・解放条件を
// 独断で追加せず、未解放の絵本としてのみ表示する。
export const LIBRARY_BOOKS = [
  { bookId: 'neutral', countryId: null, faction: 'neutral',
    name: '旅人の絵本', coverAssetId: 'book.neutral',
    completeCoverAssetId: null, // 完全収集版表紙は未制作（枠のみ）
    locked: false,
    description: '境界列車の旅人が携える絵本。無属性カードの記憶が綴じられている。',
    feature: '無属性カード36種（初期デッキの基盤＋無属性限定召喚12種）' },
  { bookId: 'toy', countryId: 'toy', faction: 'toy',
    name: 'おもちゃの国の絵本', coverAssetId: 'book.toy',
    completeCoverAssetId: 'book.toy.complete',
    locked: false,
    description: '巨大な子供部屋の王国。誰にも遊んでもらえなくなった玩具たちが待っている。',
    feature: '小型人形の展開・再召喚・防壁' },
  // Phase 37: 魔法の国解放（おもちゃNormalクリア後）で開ける。
  // 未解放時は locked として未公開表示（判定は libraryStatus が導出）。
  { bookId: 'magic', countryId: 'magic', faction: 'magic',
    name: '魔法の国の絵本', coverAssetId: 'book.magic',
    completeCoverAssetId: null, // 完全収集版表紙は未制作（枠のみ）
    locked: false, unlockCountryId: 'magic',
    constellationAssetId: 'constellation.magic-library',
    description: '浮遊する魔法学院を中心とした国。魔力・魔法陣・詠唱を巡る冒険の記憶が綴じられている。',
    feature: '魔力蓄積・魔法陣・魔力連鎖・詠唱' },
  // Phase 48: 月影の国解放（暫定で魔法Normalクリア後）で開ける。表紙は仮素材。
  { bookId: 'moonshadow', countryId: 'moonshadow', faction: 'moonshadow',
    name: '月影の国の絵本', coverAssetId: 'book.moonshadow',
    completeCoverAssetId: null,
    locked: false, unlockCountryId: 'moonshadow',
    constellationAssetId: 'constellation.moonshadow-moon',
    description: '人間と吸血鬼が混在するゴシック調の王国。昼の繁栄と夜の残酷さの記憶が綴じられている。',
    feature: '昼夜・二重形態・自傷・吸血・血晶' },
  { bookId: 'locked', countryId: null, faction: null,
    name: '未解放の絵本', coverAssetId: 'book.locked',
    completeCoverAssetId: null, locked: true,
    description: '未公開', feature: '未公開' },
];
export const libraryBook = bookId =>
  LIBRARY_BOOKS.find(b => b.bookId === bookId) || null;

// 章構成（5章固定。内容はゲーム側の動的UIで表示し、絵本画像へ焼き込まない）
export const LIBRARY_CHAPTERS = [
  { chapterId: 'world', name: '世界の記憶' },
  { chapterId: 'cards', name: '魔法のカード' },
  { chapterId: 'people', name: '国の住人' },
  { chapterId: 'stars', name: '星の足跡' },
  { chapterId: 'story', name: '忘れられた物語' },
];

// 国の住人（人物図鑑）の公開条件はデータ管理する。
// 暫定: 敵情報は遭遇時、リーダーの詳細・衣装は解放時に表示する。
export const LIBRARY_PEOPLE = [
  { personId: 'traveler', bookId: 'neutral', role: 'リーダー',
    reveal: 'leader-unlocked' },
  { personId: 'doll-girl', bookId: 'toy', role: 'リーダー',
    reveal: 'leader-unlocked' },
  { personId: 'lost-paper-soldier', bookId: 'toy', role: '通常敵',
    reveal: 'enemy-encountered' },
  { personId: 'plush-gatekeeper', bookId: 'toy', role: '通常敵',
    reveal: 'enemy-encountered' },
  { personId: 'windup-playmate', bookId: 'toy', role: '通常敵',
    reveal: 'enemy-encountered' },
  { personId: 'toy-train-conductor', bookId: 'toy', role: '強敵',
    reveal: 'enemy-encountered' },
  { personId: 'clockwork-knight-captain', bookId: 'toy', role: '強敵',
    reveal: 'enemy-encountered' },
  { personId: 'plush-guardian', bookId: 'toy', role: '中ボス',
    reveal: 'enemy-encountered' },
  { personId: 'forgotten-doll-girl', bookId: 'toy', role: '最終ボス',
    reveal: 'enemy-encountered' },
  // Phase 37 魔法の国の住人
  { personId: 'magic-girl', bookId: 'magic', role: 'リーダー',
    reveal: 'leader-unlocked' },
  { personId: 'lost-magic-creature', bookId: 'magic', role: '通常敵',
    reveal: 'enemy-encountered' },
  { personId: 'runaway-student', bookId: 'magic', role: '通常敵',
    reveal: 'enemy-encountered' },
  { personId: 'academy-guard', bookId: 'magic', role: '通常敵',
    reveal: 'enemy-encountered' },
  { personId: 'forgotten-chant-spirit', bookId: 'magic', role: '通常敵',
    reveal: 'enemy-encountered' },
  { personId: 'forbidden-giant', bookId: 'magic', role: '強敵',
    reveal: 'enemy-encountered' },
  { personId: 'forbidden-witch', bookId: 'magic', role: '強敵',
    reveal: 'enemy-encountered' },
  { personId: 'forbidden-grimoire-guardian', bookId: 'magic', role: '中ボス',
    reveal: 'enemy-encountered' },
  { personId: 'magic-final-boss', bookId: 'magic', role: '最終ボス',
    reveal: 'enemy-encountered' },
  // Phase 48 月影の国の住人（敵名は仮）
  { personId: 'roselia', bookId: 'moonshadow', role: 'リーダー',
    reveal: 'leader-unlocked' },
  { personId: 'moonshadow-frightened-maid', bookId: 'moonshadow', role: '通常敵',
    reveal: 'enemy-encountered' },
  { personId: 'moonshadow-silver-squire', bookId: 'moonshadow', role: '通常敵',
    reveal: 'enemy-encountered' },
  { personId: 'moonshadow-capital-servant', bookId: 'moonshadow', role: '通常敵',
    reveal: 'enemy-encountered' },
  { personId: 'moonshadow-redmoon-hunter', bookId: 'moonshadow', role: '通常敵',
    reveal: 'enemy-encountered' },
  { personId: 'moonshadow-silver-paladin', bookId: 'moonshadow', role: '強敵',
    reveal: 'enemy-encountered' },
  { personId: 'moonshadow-masked-hostess', bookId: 'moonshadow', role: '強敵',
    reveal: 'enemy-encountered' },
  { personId: 'moonshadow-masked-count', bookId: 'moonshadow', role: '中ボス',
    reveal: 'enemy-encountered' },
  { personId: 'roselia-final-boss', bookId: 'moonshadow', role: '最終ボス',
    reveal: 'enemy-encountered' },
];

// 物語記録のデータ枠。正式な文章・挿絵は未制作のため、
// 経験済みイベントの記録と未解放表示のみを行い、本編は独断作成しない。
export const LIBRARY_STORIES = [];

// 収集対象カード（ユニークID。トークン・未実装・入手不可は対象外。
// 国別対象数はカードマスター COLLECTIBLE_CARDS を参照する）
export function collectionTargetCards(bookId) {
  const book = libraryBook(bookId);
  if (!book || !book.faction) return [];
  return COLLECTIBLE_CARDS.filter(c => c.faction === book.faction);
}
export const ALL_COLLECTION_TARGETS = COLLECTIBLE_CARDS;

// 国別収集報酬（25/50/75/100%）。100%の方針は国限定カード裏面・
// 限定絵本表紙・限定称号/記念装飾・将来のイラスト差分。
// 制作済みの完全収集版表紙だけを実際に解放し、未制作の外見は
// 正式報酬として表示せず、条件・権利・データ枠までを管理する。
export const COUNTRY_COLLECTION_REWARDS = [25, 50, 75, 100].map(rate => ({
  rewardId: `country-${rate}`,
  rate: rate / 100,
  name: `国別収集 ${rate}%達成（仮）`,
  status: rate === 100 ? 'cover-only' : 'undecided',
  grants: rate === 100
    ? ['complete-cover', 'card-back-right', 'title-right', 'decoration-right']
    : [],
}));
// 累計収集報酬（全世界の入手カード種類数。暫定段階。
// 素材量・称号名は未確定のため仮条件と管理枠のみで、素材は付与しない）
export const TOTAL_COLLECTION_REWARDS = [5, 10, 20, 30, 50, 100].map(count => ({
  rewardId: `total-${count}`,
  count,
  name: `累計収集 ${count}種類達成（仮）`,
  status: 'undecided',
  grants: [],
}));

// カードの入手方法（入手経路メタデータ acquisition / bossRewardKind と
// 所属国マスター CARD_FACTION_DEFS から汎用生成する。未入手カードでは
// 公開しない。Phase 38: 魔法の国もPhase 27確定仕様（報酬はおもちゃ準拠・
// カードは魔法のみ、中ボス固定mgc_sr01、最終ボスUR枠＋初回固定mgc_ur01）
// に合わせて表示する）
export function cardObtainMethod(card) {
  if (!card) return '未公開';
  const countryName = cardFactionDef(card.faction)?.countryName || '';
  if (card.token || card.acquisition === 'token')
    return '生成専用（収集対象外）';
  if (card.acquisition === 'limited-gacha')
    return `${countryName}限定召喚（限定カード）`;
  if (card.bossReward || card.acquisition === 'boss-reward') {
    if (card.bossRewardKind === 'finalboss')
      return `${countryName}最終ボス討伐報酬（初回完全手動クリア固定）・` +
        `${countryName}報酬抽選のUR枠`;
    return `${countryName}中ボス討伐報酬（撃破のたびに獲得、所持上限3枚）`;
  }
  if ((card.starter || 0) > 0) return '初期所持';
  if (card.faction === 'neutral')
    return '冒険の報酬抽選・宝箱・イベント・通常召喚・交換所';
  return `${countryName}の報酬抽選・宝箱・イベント（通常召喚の対象外）`;
}

// 収集状況の集計（表示・判定共用の純粋関数。入力は変更しない）
export function collectionStatusFor(bookId, unlockedCardIds) {
  const targets = collectionTargetCards(bookId);
  const owned = new Set(unlockedCardIds || []);
  const collected = targets.filter(c => owned.has(c.cardId));
  return {
    bookId,
    targetIds: targets.map(c => c.cardId),
    collectedIds: collected.map(c => c.cardId),
    count: collected.length,
    total: targets.length,
    rate: targets.length ? collected.length / targets.length : 0,
  };
}
export function totalCollectionStatus(unlockedCardIds) {
  const owned = new Set(unlockedCardIds || []);
  const collected = ALL_COLLECTION_TARGETS.filter(c => owned.has(c.cardId));
  return {
    collectedIds: collected.map(c => c.cardId),
    count: collected.length,
    total: ALL_COLLECTION_TARGETS.length,
    rate: ALL_COLLECTION_TARGETS.length
      ? collected.length / ALL_COLLECTION_TARGETS.length : 0,
  };
}
