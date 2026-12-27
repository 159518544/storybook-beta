// 『境界列車と幻想の絵本』Phase 09 切符ポスト共通クエスト マスター。
//
// 切符ポストは贈り物専用施設ではなく、各種切符・素材収集クエストを
// 一元管理する共通施設。新しい切符・クエスト・難易度・敵・消費枚数・
// 報酬は、このファイルへデータ定義を追加するだけで拡張できる
// （画面・戦闘・保存処理は src/run/quest.js と UI の共通基盤が担う）。
//
// 数値（初期配布・抽選確率・敵HP/編成）は暫定値（provisional）。
// ピンクの切符価格はPhase 09.2で金貨30枚に正式統一した。
// 変更はこのファイルの値だけを差し替えて行えるようロジックへ埋め込まない。

export const QUEST_CONFIG = {
  provisional: true, // 仮値であることの明示（UI・報告書で参照）
  runCountOptions: [1, 3, 5, 10],
  // 確定済み処理IDの保持上限（古いものから破棄。二重付与防止は
  // 直近の確定に対して有効で、セーブ肥大を防ぐ）
  settledProcessIdLimit: 256,
};

// ---------------------------------------------------------------- 切符
// 切符ポストで使う消費型切符の定義。所持数は既存の特別切符管理
// （profile.ticketOffice.tickets.special[ticketId]）を正本とし、
// 切符売り場「特別切符」一覧と切符ポストで同じ値を表示・購入する。
// 購入は共通基盤 purchaseSpecialTicket（src/run/run.js）を使う。
export const QUEST_TICKETS = [
  {
    ticketId: 'pink',
    name: 'ピンクの切符',
    assetId: 'ticket.pink',
    text: '贈り物の庭への切符。クエストに勝利した時のみ1枚消費します。',
    implemented: true,
    priceGold: 30, // Phase 09.2 正式価格（金貨30枚に統一）
    provisional: false,
    initialGrant: 3, // 初期配布（新規・既存プレイヤーへ一度だけ。判断待ち）
    questIds: ['gift-garden'],
    usableCountries: [],
    usableDifficulties: [],
  },
];
export const QUEST_TICKET_IDS = QUEST_TICKETS.map(t => t.ticketId);
export const questTicketDef = (id, defs = QUEST_TICKETS) =>
  defs.find(t => t.ticketId === id) || null;

// ---------------------------------------------------------------- クエスト
// difficulties[] に難易度を追加すれば選択肢が増える（未実装難易度は
// implemented:false とし、UIには表示しない）。
// enemy.deck は {cardId, level, count} の編成定義（既存カードのみ）。
// reward は種別ごとに共通処理が解釈する:
//   { type:'gift', count, tables:{ manual:[{giftId,weight}], auto:[...] } }
// 抽選テーブルは weight 合計100。オート使用時は既存制限どおり
// N贈り物のみのテーブルを使う（手動完全勝利のみR/SR抽選可）。
export const QUESTS = [
  {
    questId: 'gift-garden',
    name: '贈り物の庭',
    ticketId: 'pink',
    implemented: true,
    backgroundAssetId: 'quest.gift-garden.bg',
    description: '薔薇の温室で花園の管理人に勝利すると、贈り物を受け取れます。',
    difficulties: [
      {
        difficultyId: 'normal',
        name: 'Normal',
        implemented: true,
        ticketCostPerWin: 1, // 勝利時のみ消費。敗北・撤退・引き分けは消費なし
        enemy: {
          enemyId: 'garden-keeper',
          name: '花園の管理人',
          maxHp: 18, // 通常敵12〜14・中ボス18・強敵20〜22との整合で中ボス相当（暫定）
          aiStyle: 'defense',
          // 既存カード20枚。RはLv5、SRはLv1、NはLv1。
          // 防壁・回復・強化中心の「庭を守る」編成で、確定破壊・変身等の
          // 強い除去は入れない（理由は報告書参照）。
          deck: [
            { cardId: 'neu_u06', level: 1, count: 2 }, // 木盾の番人 N 防壁
            { cardId: 'neu_u07', level: 1, count: 2 }, // 書庫の守護者 N 防壁
            { cardId: 'toy_u02', level: 1, count: 2 }, // ぬいぐるみの番人 N 防壁
            { cardId: 'neu_u03', level: 1, count: 2 }, // 小さな案内人 N ドロー
            { cardId: 'toy_u10', level: 1, count: 1 }, // 修理見習い N ユニット回復
            { cardId: 'neu_s03', level: 1, count: 2 }, // 星の加護 N 強化
            { cardId: 'neu_s04', level: 1, count: 2 }, // 癒しのしおり N リーダー回復
            { cardId: 'neu_u08', level: 5, count: 2 }, // 旅の魔法使い R 全体攻撃力+1
            { cardId: 'toy_u04', level: 5, count: 2 }, // 鼓笛隊の人形 R 全体攻撃力+1
            { cardId: 'neu_s06', level: 5, count: 1 }, // 余白への退避 R バウンス
            { cardId: 'neu_u09', level: 1, count: 1 }, // 星灯の騎士 SR 防壁・回復
            { cardId: 'toy_u06', level: 1, count: 1 }, // からくり騎士 SR 防壁・成長
          ],
        },
        reward: {
          type: 'gift',
          count: 3, // 勝利1回につき贈り物×3
          provisional: true,
          tables: {
            // 完全手動勝利: 既存贈り物6種すべて抽選可（暫定確率）
            manual: [
              { giftId: 'gift-red-ribbon', weight: 32 },      // N 赤いリボン
              { giftId: 'gift-repair-thread', weight: 28 },   // N 修復の糸
              { giftId: 'gift-small-bear', weight: 15 },      // R 小さなクマの人形
              { giftId: 'gift-music-box', weight: 12 },       // R 思い出のオルゴール
              { giftId: 'gift-star-crystal', weight: 11 },    // R 星屑の結晶
              { giftId: 'gift-forgotten-memory', weight: 2 }, // SR 忘れられた思い出
            ],
            // オート使用勝利: 既存制限どおりNのみ（暫定確率）
            auto: [
              { giftId: 'gift-red-ribbon', weight: 50 },
              { giftId: 'gift-repair-thread', weight: 50 },
            ],
          },
        },
      },
    ],
  },
];
export const QUEST_IDS = QUESTS.map(q => q.questId);
export const questDef = (id, defs = QUESTS) =>
  defs.find(q => q.questId === id) || null;
export const questDifficultyDef = (quest, difficultyId) =>
  quest?.difficulties?.find(d => d.difficultyId === difficultyId) || null;
// UIに表示するクエスト（未実装クエストは表示しない）
export const implementedQuests = (defs = QUESTS) =>
  defs.filter(q => q.implemented &&
    q.difficulties.some(d => d.implemented));

// 敵デッキ編成定義を cardId 配列と個体Lv配列へ展開する。
export function expandQuestEnemyDeck(enemy) {
  const deck = [], deckLevels = [];
  for (const entry of enemy?.deck || [])
    for (let i = 0; i < entry.count; i++) {
      deck.push(entry.cardId);
      deckLevels.push(entry.level);
    }
  return { deck, deckLevels };
}

// データ定義の整合性検証（拡張時の誤定義を早期に検出する）。
// cardMap / giftMap を渡すと実在・レア度制限まで検証する。
export function validateQuestMasters({
  tickets = QUEST_TICKETS, quests = QUESTS, cardMap = null, giftMap = null,
} = {}) {
  const errors = [];
  const ticketIds = new Set();
  for (const t of tickets) {
    if (!t.ticketId || ticketIds.has(t.ticketId))
      errors.push(`ticketId invalid/duplicate: ${t.ticketId}`);
    ticketIds.add(t.ticketId);
    if (t.implemented &&
        (!Number.isInteger(t.priceGold) || t.priceGold < 0))
      errors.push(`ticket priceGold invalid: ${t.ticketId}`);
    if (!Number.isInteger(t.initialGrant ?? 0) || (t.initialGrant ?? 0) < 0)
      errors.push(`ticket initialGrant invalid: ${t.ticketId}`);
  }
  const questIds = new Set();
  for (const q of quests) {
    if (!q.questId || questIds.has(q.questId))
      errors.push(`questId invalid/duplicate: ${q.questId}`);
    questIds.add(q.questId);
    if (!ticketIds.has(q.ticketId))
      errors.push(`quest ${q.questId} references unknown ticket: ${q.ticketId}`);
    const diffIds = new Set();
    for (const d of q.difficulties || []) {
      if (!d.difficultyId || diffIds.has(d.difficultyId))
        errors.push(`difficultyId invalid/duplicate: ${q.questId}/${d.difficultyId}`);
      diffIds.add(d.difficultyId);
      if (!d.implemented) continue;
      if (!Number.isInteger(d.ticketCostPerWin) || d.ticketCostPerWin < 1)
        errors.push(`ticketCostPerWin invalid: ${q.questId}/${d.difficultyId}`);
      const { deck } = expandQuestEnemyDeck(d.enemy);
      if (deck.length !== 20)
        errors.push(`enemy deck must be 20: ${q.questId}/${d.difficultyId} (${deck.length})`);
      const counts = {};
      for (const entry of d.enemy?.deck || []) {
        counts[entry.cardId] = (counts[entry.cardId] || 0) + entry.count;
        if (!Number.isInteger(entry.level) || entry.level < 1 || entry.level > 10)
          errors.push(`enemy card level invalid: ${entry.cardId} Lv${entry.level}`);
        if (cardMap && !Object.hasOwn(cardMap, entry.cardId))
          errors.push(`enemy deck unknown card: ${entry.cardId}`);
        if (cardMap?.[entry.cardId]?.token)
          errors.push(`enemy deck token card: ${entry.cardId}`);
      }
      for (const [cardId, n] of Object.entries(counts))
        if (n > 3) errors.push(`enemy deck copies >3: ${cardId} x${n}`);
      if (!Number.isInteger(d.enemy?.maxHp) || d.enemy.maxHp < 1)
        errors.push(`enemy maxHp invalid: ${q.questId}/${d.difficultyId}`);
      const reward = d.reward;
      if (reward?.type === 'gift') {
        if (!Number.isInteger(reward.count) || reward.count < 1)
          errors.push(`reward count invalid: ${q.questId}/${d.difficultyId}`);
        for (const mode of ['manual', 'auto']) {
          const table = reward.tables?.[mode] || [];
          const total = table.reduce((s, e) => s + e.weight, 0);
          if (total !== 100)
            errors.push(`reward table ${mode} weights must sum 100: ${total}`);
          for (const e of table) {
            if (giftMap && !Object.hasOwn(giftMap, e.giftId))
              errors.push(`reward table unknown gift: ${e.giftId}`);
            if (mode === 'auto' && giftMap &&
                giftMap[e.giftId]?.rarity !== 'N')
              errors.push(`auto reward table must be N only: ${e.giftId}`);
          }
        }
      } else if (reward) {
        errors.push(`unknown reward type: ${reward.type}`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
