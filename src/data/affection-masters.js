// Phase 06.3 好感度・キャラクター交流システム データ定義（暫定値）。
// 数値はすべてここで変更可能。正式ストーリー・台詞・CG・衣装は未確定のため
// 解放枠だけを持ち、コンテンツ未実装を完成済みとして扱わない。
export const AFFECTION_CONFIG = {
  maxRank: 100,
  // 1Rankに必要なpt（Rank帯ごと）。Rank100累計6,480pt。
  pointsPerRank: [
    { from: 1, to: 9, points: 20 }, { from: 10, to: 19, points: 30 },
    { from: 20, to: 29, points: 40 }, { from: 30, to: 39, points: 50 },
    { from: 40, to: 49, points: 60 }, { from: 50, to: 59, points: 70 },
    { from: 60, to: 69, points: 80 }, { from: 70, to: 79, points: 90 },
    { from: 80, to: 89, points: 100 }, { from: 90, to: 99, points: 110 },
  ],
  // 獲得量（暫定）。戦闘は手動戦闘のみ、回想の旅は0。
  awards: {
    battleNormal: 2, battleElite: 5, battleMidboss: 8,
    clearManual: 50, clearAutoOrMixed: 15,
    specialConversationFirst: 5, outingFirst: 10, storyFirst: 20,
  },
  preferenceMultipliers: { normal: 1.0, favorite: 1.5, beloved: 2.0 },
};
// 対象キャラクター（ID単位の共通システム。初期対象は人形の少女のみ）
export const AFFECTION_CHARACTERS = {
  'doll-girl': { characterId: 'doll-girl', name: '人形の少女',
    unlockLeaderId: 'doll-girl',
    // 名付けイベント（Rank30・未実装）読了後にのみ表示名が変わる。
    // 読了前はどこでも「ルディア」と表示しない。
    nameReveal: { requiredRank: 30, storyId: 'doll-story-3',
      revealedName: 'ルディア' } },
};
// 贈り物6種。画像はassets/affection/gifts/<giftId>.png（provisional、正式採否確認待ち）。
// exchange: 交換所価格（Phase 06.5 指定値。すべて金貨）。
export const GIFTS = [
  { giftId: 'gift-red-ribbon', name: '赤いリボン', rarity: 'N',
    basePoints: 10, icon: '🎀',
    sources: ['exchange', 'event'],
    exchange: { currency: 'coins', price: 30 } },
  { giftId: 'gift-repair-thread', name: '修復の糸', rarity: 'N',
    basePoints: 10, icon: '🧵',
    sources: ['exchange', 'battle-normal'],
    exchange: { currency: 'coins', price: 20 } },
  { giftId: 'gift-small-bear', name: '小さなクマの人形', rarity: 'R',
    basePoints: 15, icon: '🧸', sources: ['chest'] },
  { giftId: 'gift-music-box', name: '思い出のオルゴール', rarity: 'R',
    basePoints: 20, icon: '🎵',
    sources: ['battle-elite', 'event-special'] },
  { giftId: 'gift-star-crystal', name: '星屑の結晶', rarity: 'R',
    basePoints: 20, icon: '✨',
    sources: ['exchange', 'battle-elite'],
    exchange: { currency: 'coins', price: 80 } },
  { giftId: 'gift-forgotten-memory', name: '忘れられた思い出', rarity: 'SR',
    basePoints: 25, icon: '📖', sources: ['battle-finalboss'] },
];
export const GIFT_MAP = Object.fromEntries(GIFTS.map(g => [g.giftId, g]));
// キャラクター別好み（普通/好物/大好物）
export const GIFT_PREFERENCES = {
  'doll-girl': {
    'gift-red-ribbon': 'favorite', 'gift-repair-thread': 'normal',
    'gift-small-bear': 'beloved', 'gift-music-box': 'beloved',
    'gift-star-crystal': 'normal', 'gift-forgotten-memory': 'beloved',
  },
};
// 入手確率（Phase 06.5 指定値。データ定義で変更可能）。
// 既存報酬と独立した追加抽選で、複数当選可。専用乱数を使い
// 戦闘乱数・カード抽選に影響しない。手動=N/R/SR可、オート=Nのみ
// （レア度フィルタ）、回想の旅=抽選自体を行わない。
// 初回手動クリア特典（忘れられた思い出100%×1・一度のみ）は
// run.js の completeBattle で別途付与する。
export const GIFT_DROP_TABLE = {
  battleNormal: [{ giftId: 'gift-repair-thread', rate: 0.25, count: 1 }],
  chest: [{ giftId: 'gift-small-bear', rate: 0.30, count: 1 }],
  battleElite: [{ giftId: 'gift-music-box', rate: 0.20, count: 1 },
    { giftId: 'gift-star-crystal', rate: 0.20, count: 1 }],
  event: [{ giftId: 'gift-red-ribbon', rate: 0.50, count: 1 },
    { giftId: 'gift-music-box', rate: 0.20, count: 1 }],
  battleFinalboss: [{ giftId: 'gift-forgotten-memory', rate: 0.30, count: 1 }],
};
export const FIRST_CLEAR_GIFT = { giftId: 'gift-forgotten-memory', count: 1 };
// Rank10ごとの特別解放枠。typeは将来設定可能、contentId未設定=未実装。
// Phase 06.5: Rank50/100に好感度衣装を設定（衣装名は仮名・provisional、
// 正式名は確認待ち）。contentIdは衣装ID（src/data/growth.js の OUTFITS）。
// Phase 06.6: Rank10ごとに個別ストーリー1話。Rank50/100は
// 該当話読了で衣装解放（既に解放済みの旧セーブは剥奪しない）。
export const BOND_REWARD_SLOTS = [
  { rank: 10, type: 'story', contentId: 'doll-story-1', label: '第1話「窓の向こう側」' },
  { rank: 20, type: 'story', contentId: 'doll-story-2', label: '第2話「ほどけたリボン」' },
  { rank: 30, type: 'story', contentId: 'doll-story-3', label: '第3話「私の名前」' },
  { rank: 40, type: 'story', contentId: 'doll-story-4', label: '第4話「届かなかった約束」' },
  { rank: 50, type: 'outfit', contentId: 'doll-girl-bond50',
    storyId: 'doll-story-5',
    label: '第5話「時計が鳴るまで」＋衣装「花咲くお出かけ日和」（仮称）' },
  { rank: 60, type: 'story', contentId: 'doll-story-6', label: '第6話「動かなくなった友達」' },
  { rank: 70, type: 'story', contentId: 'doll-story-7', label: '第7話「明日も、ここで」' },
  { rank: 80, type: 'story', contentId: 'doll-story-8', label: '第8話「星の川」' },
  { rank: 90, type: 'story', contentId: 'doll-story-9', label: '第9話「私が見つけたもの」' },
  { rank: 100, type: 'outfit', contentId: 'doll-girl-bond100',
    storyId: 'doll-story-10',
    label: '第10話「まだ白いページ」＋衣装「星巡りの衣装」' },
];
export const BOND_REWARD_TYPES = ['story', 'conversation', 'cg', 'outing',
  'outfit', 'title', 'other', 'undecided'];
// 特別会話・お出かけ・個別ストーリーの管理基盤（正式内容は未制作）。
export const SPECIAL_CONVERSATIONS = [
  { conversationId: 'doll-special-1', characterId: 'doll-girl',
    requiredRank: 1,
    text: '「一緒にいてくれて、ありがとう。……これからも、よろしくね。」（仮台詞）' },
];
export const OUTINGS = [
  { outingId: 'doll-outing-1', characterId: 'doll-girl', requiredRank: 10,
    place: '未定', implemented: false },
];
// 個別ストーリー全10話（正式本文は src/data/story-masters.js）。
export const CHARACTER_STORIES = [
  [1, 10, '窓の向こう側'], [2, 20, 'ほどけたリボン'],
  [3, 30, '私の名前'], [4, 40, '届かなかった約束'],
  [5, 50, '時計が鳴るまで'], [6, 60, '動かなくなった友達'],
  [7, 70, '明日も、ここで'], [8, 80, '星の川'],
  [9, 90, '私が見つけたもの'], [10, 100, 'まだ白いページ'],
].map(([episode, requiredRank, title]) => ({
  storyId: `doll-story-${episode}`, characterId: 'doll-girl',
  episode, requiredRank, title, implemented: true,
}));
