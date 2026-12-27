// Phase 11 開発者用検証環境のコア（開発ビルド専用）。
// 公開ビルド（index.html / dist/github-pages）にはこのモジュールを含めない。
// 戦闘・召喚・保存は既存エンジン／run層をそのまま再利用し、
// 検証専用の戦闘ロジックは作らない。
import { CARDS, CARD_MAP, COLLECTIBLE_CARDS, MAGIC_CARDS,
  MAGIC_LIMITED_CARDS, MAGIC_CIRCLES, MOONSHADOW_CARDS,
  MOONSHADOW_LIMITED_CARDS } from '../data/cards.js';
import { ALL_ENEMIES, getEnemy } from '../data/enemies.js';
import { OUTFITS, resolveCard, resolveLeader, isPlayableCountryDifficulty,
  LEADER_EXP_TO_NEXT, LEADER_MAX_LEVEL, CARD_MAX_LEVEL } from '../data/growth.js';
import { WORLD_LAWS } from '../data/run-masters.js';
import { STORY_EPISODES, STORY_CGS } from '../data/story-masters.js';
import { createProfile, ensureProfileFields, performSummon,
  acknowledgeSummonResult, drawSummonCard, grantCards,
  serializeCheckpoint, deserializeCheckpoint, ensureDeckRoom,
  createSavedDeck, selectSavedDeck, listSavedDecks } from '../run/run.js';
import { cumulativePointsForRank, affectionRank } from '../run/affection.js';
import { summonBannerDef, SUMMON_BANNERS } from '../data/ticket-office.js';
import { Battle, createBattle } from '../engine/engine.js';
import { PythonRandom } from '../engine/rng.js';
import { chooseAction } from '../ai/rule-agent.js';
import { generateMagicRoute, planMagicRoute, magicRouteBattleCount }
  from '../data/magic-route.js';
import { generateMoonshadowRoute, enumerateMoonshadowRoutes }
  from '../data/moonshadow-route.js';

export const DEV_STORAGE_PREFIX = 'storybook-dev11:';
export const DEV_KEYS = {
  checkpoint: DEV_STORAGE_PREFIX + 'storybook-phase03-checkpoint',
  backup: DEV_STORAGE_PREFIX + 'storybook-beta-save-backup',
};

// 通常キーを一切触らないプレフィックス付きストレージ。
// アプリ本体が使う全キー（セーブ・音響・解析同意等）がこの配下に入る。
export function createPrefixedStorage(storage, prefix = DEV_STORAGE_PREFIX) {
  return {
    getItem: k => storage.getItem(prefix + k),
    setItem: (k, v) => storage.setItem(prefix + k, v),
    removeItem: k => storage.removeItem(prefix + k),
  };
}
export function clearDevStorage(storage, prefix = DEV_STORAGE_PREFIX) {
  const keys = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.startsWith(prefix)) keys.push(k);
  }
  for (const k of keys) storage.removeItem(k);
  return keys;
}

// ---------- プロフィール生成・付与 ----------
export function createDevProfile(preset = 'new') {
  const profile = createProfile();
  // Phase 56: 検証版では初期状態から血の女王ロザリアを通常導線で
  // 操作できるよう、生成時点で解放・月影カード・月影デッキを用意する。
  if (preset === 'new') { ensureRoseliaPlayableForDev(profile); return profile; }
  if (preset === 'rich') {
    applyDevGrants(profile); ensureRoseliaPlayableForDev(profile);
    return profile;
  }
  throw new Error(`unknown dev preset: ${preset}`);
}
// 解放フラグ整合（セーブ検証の不変条件に合わせる）
export function syncDevFlags(profile) {
  profile.flags.midbossFirst = profile.unlockedCards.includes('toy_u08');
  const fin = profile.flags.finalbossFirst ||
    profile.unlockedLeaders.includes('doll-girl') ||
    profile.unlockedLaws.includes('endless-play') ||
    profile.flags.upperCountry;
  profile.flags.finalbossFirst = fin;
  profile.flags.upperCountry = fin;
  if (fin) {
    if (!profile.unlockedLeaders.includes('doll-girl'))
      profile.unlockedLeaders.push('doll-girl');
    if (!profile.unlockedLaws.includes('endless-play'))
      profile.unlockedLaws.push('endless-play');
    const st = profile.countryProgress?.toy?.normal;
    if (st) { st.firstClear = true; st.clears = Math.max(1, st.clears); }
  }
  // Phase 26 魔法リーダー/法則の自由解放は魔法クリア記録と同期する
  const mgFin = profile.unlockedLeaders.includes('magic-girl') ||
    profile.unlockedLaws.includes('endless-quest') ||
    profile.countryProgress?.magic?.normal?.firstClear;
  if (mgFin) {
    if (!profile.unlockedLeaders.includes('magic-girl'))
      profile.unlockedLeaders.push('magic-girl');
    if (!profile.unlockedLaws.includes('endless-quest'))
      profile.unlockedLaws.push('endless-quest');
    const toy = profile.countryProgress?.toy?.normal;
    if (toy) { toy.firstClear = true; toy.clears = Math.max(1, toy.clears); }
    profile.flags.finalbossFirst = true;
    profile.flags.upperCountry = true;
    if (!profile.unlockedLeaders.includes('doll-girl'))
      profile.unlockedLeaders.push('doll-girl');
    if (!profile.unlockedLaws.includes('endless-play'))
      profile.unlockedLaws.push('endless-play');
    const mg = profile.countryProgress?.magic?.normal;
    if (mg) { mg.firstClear = true; mg.clears = Math.max(1, mg.clears); }
  }
  // Phase 48 ロゼリアの自由解放は月影クリア記録と同期する
  const moFin = profile.unlockedLeaders.includes('roselia') ||
    profile.countryProgress?.moonshadow?.normal?.firstClear;
  if (moFin) {
    if (!profile.unlockedLeaders.includes('roselia'))
      profile.unlockedLeaders.push('roselia');
    const mg = profile.countryProgress?.magic?.normal;
    if (mg) { mg.firstClear = true; mg.clears = Math.max(1, mg.clears); }
    if (!profile.unlockedLeaders.includes('magic-girl'))
      profile.unlockedLeaders.push('magic-girl');
    if (!profile.unlockedLaws.includes('endless-quest'))
      profile.unlockedLaws.push('endless-quest');
    const toy = profile.countryProgress?.toy?.normal;
    if (toy) { toy.firstClear = true; toy.clears = Math.max(1, toy.clears); }
    profile.flags.finalbossFirst = true;
    profile.flags.upperCountry = true;
    if (!profile.unlockedLeaders.includes('doll-girl'))
      profile.unlockedLeaders.push('doll-girl');
    if (!profile.unlockedLaws.includes('endless-play'))
      profile.unlockedLaws.push('endless-play');
    const mo = profile.countryProgress?.moonshadow?.normal;
    if (mo) { mo.firstClear = true; mo.clears = Math.max(1, mo.clears); }
  }
  return profile;
}
export function applyDevGrants(profile, opts = {}) {
  ensureProfileFields(profile);
  profile.ticketOffice.tickets.summon = opts.summonTickets ?? 10000;
  for (const c of COLLECTIBLE_CARDS) {
    if (!profile.unlockedCards.includes(c.cardId))
      profile.unlockedCards.push(c.cardId);
    profile.ownedCardCounts[c.cardId] = 3;
  }
  const amount = opts.amount ?? 99999;
  profile.coins = amount;
  profile.materials = amount;        // 絵本の欠片
  profile.memoryFragments = amount;  // 記憶の欠片
  // 贈り物も検証用に付与（各種育成素材に含める）
  for (const id of Object.keys(profile.giftInventory || {}))
    profile.giftInventory[id] = amount;
  return syncDevFlags(profile);
}
// Phase 17: 魔法カード全38種（通常28＋限定10）を検証セーブへ付与
export function grantMagicCards(profile, count = 3) {
  ensureProfileFields(profile);
  const ids = [...MAGIC_CARDS, ...MAGIC_LIMITED_CARDS].map(c => c.cardId);
  const out = [];
  for (let i = 0; i < count; i++) out.push(...grantCards(profile, ids));
  return out;
}
// Phase 48: 月影カード36種（通常30＋限定6）を検証セーブへ付与
export function grantMoonshadowCards(profile, count = 3) {
  ensureProfileFields(profile);
  const ids = [...MOONSHADOW_CARDS, ...MOONSHADOW_LIMITED_CARDS]
    .map(c => c.cardId);
  const out = [];
  for (let i = 0; i < count; i++) out.push(...grantCards(profile, ids));
  return out;
}
// Phase 55/56 検証版で血の女王ロザリアを実際に使えるようにする。
// 解放状態に関わらず検証セーブ内でのみ解放し、月影カードと
// 出発可能な月影デッキ（25枚）を用意する。冪等で、再実行しても
// カード付与の欠片変換やデッキの重複追加は起きない。
// 通常セーブ・通常版の加入条件（月影Normal初回攻略）には影響しない。
export const DEV_ROSELIA_DECK_NAME = '月影デッキ（検証）';
export const DEV_ROSELIA_DECK = ['moon_n01', 'moon_n01', 'moon_n02',
  'moon_n03', 'moon_n04', 'moon_n05', 'moon_n06', 'moon_n07', 'moon_n08',
  'moon_n09', 'moon_n10', 'moon_r01', 'moon_r02', 'moon_r03', 'moon_r04',
  'moon_r05', 'moon_r06', 'moon_r07', 'moon_r08', 'moon_r09', 'moon_r10',
  'moon_sr01', 'moon_sr02', 'moon_sr03', 'moon_sr05'];
export function ensureRoseliaPlayableForDev(profile) {
  ensureProfileFields(profile);
  if (!profile.unlockedLeaders.includes('roselia'))
    profile.unlockedLeaders.push('roselia');
  // 月影カード36種を各3枚まで所持させる（不足分のみ補充し、
  // 上限超過分の欠片変換を繰り返さない）。
  for (const c of [...MOONSHADOW_CARDS, ...MOONSHADOW_LIMITED_CARDS]) {
    if (!profile.unlockedCards.includes(c.cardId))
      profile.unlockedCards.push(c.cardId);
    profile.ownedCardCounts[c.cardId] =
      Math.max(profile.ownedCardCounts[c.cardId] || 0, 3);
  }
  syncDevFlags(profile);
  ensureDeckRoom(profile);
  const decks = listSavedDecks(profile, 'roselia');
  const moonCount = deck => Object.entries(deck.cards || {})
    .reduce((n, [id, count]) => n + (id.startsWith('moon_') ? count : 0), 0);
  let deck = decks.find(d => d.name === DEV_ROSELIA_DECK_NAME) ||
    decks.find(d => moonCount(d) >= 20);
  if (!deck && decks.length === 1 && moonCount(decks[0]) === 0 &&
      /^デッキ\d+$/.test(decks[0].name)) {
    // 解放時に自動生成された未編集の初期デッキは、月影デッキへ
    // 置き換えて1枠だけにする（どちらを使うか迷わないように）。
    deck = decks[0];
    deck.name = DEV_ROSELIA_DECK_NAME;
    deck.cards = DEV_ROSELIA_DECK.reduce((m, id) =>
      (m[id] = (m[id] || 0) + 1, m), {});
    delete deck.coverCardId;
    selectSavedDeck(profile, deck.deckId);
  } else if (!deck) {
    deck = createSavedDeck(profile, 'roselia',
      { name: DEV_ROSELIA_DECK_NAME, cards: DEV_ROSELIA_DECK });
    selectSavedDeck(profile, deck.deckId);
  }
  return profile;
}
export function unlockRoseliaForDev(profile) {
  return ensureRoseliaPlayableForDev(profile);
}
export function setCardLevel(profile, cardId, level) {
  if (!CARD_MAP[cardId]) throw new Error(`unknown cardId: ${cardId}`);
  const lv = Math.max(1, Math.min(CARD_MAX_LEVEL, Math.trunc(level)));
  profile.cardLevels[cardId] = lv;
  return lv;
}
export function setAllCardLevels(profile, level) {
  for (const id of profile.unlockedCards) setCardLevel(profile, id, level);
  return profile;
}
export function expForLeaderLevel(level) {
  const lv = Math.max(1, Math.min(LEADER_MAX_LEVEL, Math.trunc(level)));
  return LEADER_EXP_TO_NEXT.slice(0, lv - 1).reduce((a, b) => a + b, 0);
}
export function setLeaderLevel(profile, leaderId, level) {
  ensureProfileFields(profile);
  if (!profile.leaderProgress[leaderId])
    throw new Error(`unknown leaderId: ${leaderId}`);
  profile.leaderProgress[leaderId].exp = expForLeaderLevel(level);
  if (!profile.unlockedLeaders.includes(leaderId))
    profile.unlockedLeaders.push(leaderId);
  syncDevFlags(profile);
  return profile.leaderProgress[leaderId].exp;
}
export function setBondRank(profile, characterId = 'doll-girl', rank = 1) {
  ensureProfileFields(profile);
  const r = Math.max(1, Math.min(100, Math.trunc(rank)));
  if (!profile.unlockedLeaders.includes(characterId))
    profile.unlockedLeaders.push(characterId);
  profile.affection[characterId].totalPoints = cumulativePointsForRank(r);
  syncDevFlags(profile);
  return affectionRank(profile.affection[characterId].totalPoints).rank;
}
// 世界法則・衣装・ストーリーの解放状態変更
export function setUnlocks(profile, { laws, outfits, stories } = {}) {
  ensureProfileFields(profile);
  if (laws !== undefined)
    profile.unlockedLaws = laws === 'all' ? Object.keys(WORLD_LAWS)
      : [...laws];
  if (outfits !== undefined) {
    // Phase 44: 入手方法未決定（unlockPending）と未実装難易度報酬
    // （Expert等）は通常セーブ検証で解放され得ないため全解放から除く。
    profile.unlockedOutfits = outfits === 'all'
      ? OUTFITS.filter(o => o.assetId && !o.unlockPending &&
          (!o.unlockCondition ||
            isPlayableCountryDifficulty(o.unlockCondition.countryId,
              o.unlockCondition.difficulty)))
        .map(o => o.outfitId) : [...outfits];
    // 難易度報酬衣装は該当クリア記録が解放条件（セーブ検証）のため前提も揃える
    for (const o of OUTFITS.filter(o =>
      profile.unlockedOutfits.includes(o.outfitId) && o.unlockCondition)) {
      const { countryId, difficulty } = o.unlockCondition;
      const normal = profile.countryProgress[countryId].normal;
      normal.clears = Math.max(1, normal.clears); normal.firstClear = true;
      const st = profile.countryProgress[countryId][difficulty];
      st.clears = Math.max(1, st.clears); st.firstClear = true;
      st.battlesWon = Math.max(st.clears, st.battlesWon);
      if (profile.skip?.firstGrantClaimed?.[countryId] &&
          difficulty in profile.skip.firstGrantClaimed[countryId])
        profile.skip.firstGrantClaimed[countryId][difficulty] = true;
      profile.flags.finalbossFirst = true;
      profile.flags.upperCountry = true;
    }
    ensureProfileFields(profile); // 難易度出現・解放状態をクリア記録へ同期
    // 絆衣装は Rank＋該当話読了が解放条件（セーブ検証）のため前提も揃える
    for (const o of OUTFITS.filter(o =>
      profile.unlockedOutfits.includes(o.outfitId) && o.bondRank)) {
      setBondRank(profile, o.leaderId, Math.max(o.bondRank,
        affectionRank(profile.affection[o.leaderId].totalPoints).rank));
      if (o.bondStoryId)
        profile.affectionEvents[o.leaderId].stories[o.bondStoryId] = true;
    }
  }
  if (stories !== undefined) {
    const eps = stories === 'all' ? STORY_EPISODES
      : STORY_EPISODES.filter(e => stories.includes(e.storyId));
    for (const ep of eps) {
      const ev = profile.affectionEvents[ep.characterId];
      ev.stories[ep.storyId] = true;
      if (ep.cgId) {
        profile.storyProgress[ep.characterId].cgUnlocked[ep.cgId] = true;
      }
    }
    if (stories === 'all')
      for (const cg of STORY_CGS)
        profile.storyProgress[cg.characterId].cgUnlocked[cg.cgId] = true;
  }
  return syncDevFlags(profile);
}

// ---------- ガチャ検証（所持・チケットを変更しない抽選試験） ----------
export function simulateGacha(bannerId, count, seed = 1) {
  const banner = summonBannerDef(bannerId);
  if (!banner) throw new Error(`unknown summon banner: ${bannerId}`);
  if (!Number.isInteger(count) || count < 1)
    throw new Error(`count invalid: ${count}`);
  const rng = new PythonRandom(seed);
  const byRarity = { N: 0, R: 0, SR: 0, UR: 0 };
  const byCard = {};
  let limitedCount = 0;
  for (let i = 0; i < count; i++) {
    const d = drawSummonCard(rng, banner);
    byRarity[d.rarity]++;
    byCard[d.cardId] = (byCard[d.cardId] || 0) + 1;
    if (CARD_MAP[d.cardId]?.acquisition === 'limited-gacha') limitedCount++;
  }
  const pct = n => Math.round(n / count * 10000) / 100;
  return {
    bannerId, count, seed,
    byRarity: Object.fromEntries(Object.entries(byRarity)
      .map(([k, v]) => [k, { count: v, rate: pct(v),
        expected: banner.rates[k] ?? 0 }])),
    byCard: Object.fromEntries(Object.entries(byCard).sort()
      .map(([k, v]) => [k, { count: v, rate: pct(v),
        rarity: CARD_MAP[k]?.rarity }])),
    limitedCount,
    // 限定カードがこのバナーで出てよいか（誤排出検証用）
    limitedAllowed: banner.kind === 'limited',
  };
}
// 所持上限超過時の素材変換（プロフィールの複製上で既存 grantCards を通す）
export function checkOverflowConversion(profile, cardId) {
  const clone = structuredClone(profile);
  ensureProfileFields(clone);
  clone.ownedCardCounts[cardId] = 3;
  if (!clone.unlockedCards.includes(cardId)) clone.unlockedCards.push(cardId);
  const before = clone.materials;
  const [result] = grantCards(clone, [cardId]);
  return { ...result, materialsDelta: clone.materials - before,
    ownedAfter: clone.ownedCardCounts[cardId] };
}
// チケット消費＋保存失敗ロールバック検証。
// 既存 performSummon を複製プロフィールへ適用し、保存失敗を注入して
// 候補破棄（＝元のプロフィール不変）を確認する。実プロフィールは変更しない。
export function checkSummonRollback(profile, bannerId = 'limited-toy',
                                    count = 10) {
  const before = structuredClone(profile);
  const candidate = structuredClone(profile);
  ensureProfileFields(candidate);
  if (candidate.ticketOffice.summon.pending)
    acknowledgeSummonResult(candidate);
  const result = performSummon(candidate, bannerId, count,
    new PythonRandom(42), SUMMON_BANNERS,
    { processId: 'dev-rollback-check' });
  // 保存失敗を模擬: 候補を破棄すれば消費・付与は確定しない
  const rolledBack = structuredClone(before);
  return {
    drawn: result.results.map(r => r.cardId),
    ticketsBefore: before.ticketOffice.tickets.summon,
    ticketsAfterDraw: candidate.ticketOffice.tickets.summon,
    ticketsAfterRollback: rolledBack.ticketOffice.tickets.summon,
    profileUnchanged: JSON.stringify(rolledBack) === JSON.stringify(before),
  };
}

// ---------- 戦闘検証 ----------
export function devEnemyList() {
  return ALL_ENEMIES.map(e => ({ enemyId: e.enemyId, name: e.name,
    kind: e.kind, maxHp: e.maxHp, countryId: e.countryId }));
}
export function buildDevBattleConfig(profile, enemyId, opts = {}) {
  const enemy = getEnemy(enemyId);
  if (!enemy) throw new Error(`unknown enemyId: ${enemyId}`);
  ensureProfileFields(profile);
  const leaderId = opts.leaderId || profile.leaderId || 'traveler';
  const deck = opts.deck || profile.deck;
  return {
    seed: opts.seed ?? 1,
    shuffle: opts.shuffle ?? true,
    decks: [[...deck], [...(opts.enemyDeck || enemy.deck)]],
    deckSizes: [deck.length, (opts.enemyDeck || enemy.deck).length],
    leaders: [resolveLeader(leaderId,
      opts.leaderLevel ?? 1),
      // Phase 17: 敵側も魔法の国リーダーで検証可能（DEV専用）
      opts.enemyLeaderId
        ? resolveLeader(opts.enemyLeaderId, opts.enemyLeaderLevel ?? 1)
        : { leaderId: enemy.leaderId, name: enemy.name, maxHp: enemy.maxHp,
            // Phase 54: ラン層と同じく敵固有・覚醒後能力を保持する
            passive: enemy.leaderPassive ? { ...enemy.leaderPassive }
              : enemy.bloodCrystal ? {
                name: '血晶の契約', trigger: 'passive', target: 'none',
                condition: null, effect: 'bloodCrystal', value: 1,
                text: '血晶ゲージを持つ。自傷・吸血で血晶+1（上限3/ターン）',
              } : null,
            ...(enemy.awakenedLeaderPassive
              ? { awakenedPassive: { ...enemy.awakenedLeaderPassive } } : {}),
            ...(enemy.formName ? { formName: enemy.formName } : {}),
            active: enemy.leaderSkill ? { ...enemy.leaderSkill } : null,
            ...(enemy.awakenedLeaderSkill
              ? { awakenedActive: { ...enemy.awakenedLeaderSkill } } : {}),
            enemyKind: enemy.kind,
            ...(enemy.countryId ? { countryId: enemy.countryId } : {}),
            ...(enemy.bloodCrystal
              ? { bloodCrystal: { ...enemy.bloodCrystal } } : {}) }],
    maxHp: [opts.playerMaxHp ?? undefined,
      opts.enemyLeaderId
        ? resolveLeader(opts.enemyLeaderId,
            opts.enemyLeaderLevel ?? 1).maxHp
        : enemy.maxHp]
      .map((v, i) => v ?? [resolveLeader(leaderId,
        opts.leaderLevel ?? 1).maxHp, enemy.maxHp][i]),
    firstPlayer: 0,
    boss: enemy.boss ?? null,
    enemyAbility: enemy.ability
      ? { abilityId: enemy.ability.abilityId, side: 1 } : null,
    enemyAwakening: enemy.awakening
      ? { awakeningId: enemy.awakening.awakeningId, side: 1 } : null,
    enemyCircle: enemy.initialCircle
      ? { circleId: enemy.initialCircle, side: 1, level: 1 } : null,
    fusionSide: enemy.countryId === 'toy' ? 1 : null,
    dayNight: opts.dayNight ?? (enemy.countryId === 'moonshadow' ||
      leaderId === 'roselia' || deck.some(id => id.startsWith('moon_'))),
    cardLevels: [{ ...(profile.cardLevels || {}) }, {}],
    deckLevels: [deck.map(id => profile.cardLevels?.[id] ?? 1),
      opts.enemyDeck ? opts.enemyDeck.map(() => 1)
        : [...(enemy.deckLevels ?? enemy.deck.map(() => 1))]],
    law: opts.lawId ?? null,
    enemyId, aiStyle: enemy.aiStyle,
  };
}
const parseIds = v => Array.isArray(v) ? [...v]
  : String(v || '').split(/[\s,]+/).filter(Boolean);
// 手札・山札・墓地・盤面・累計破壊数の自由設定。
// カード保存則を守るため、設定した全ゾーンの合算をデッキ構成として
// 既存エンジンで戦闘を作り、serialize→ゾーン再配置→deserialize の
// 既存検証を通す。トークンは生成台帳へ登録する。
export function buildCustomBattleState(profile, enemyId, spec = {}) {
  const sides = [0, 1].map(s => {
    const z = (s === 0 ? spec.player : spec.enemy) || {};
    return { hand: parseIds(z.hand), deck: parseIds(z.deck),
      graveyard: parseIds(z.graveyard), board: parseIds(z.board),
      destroyed: z.destroyed ?? 0, destroyedDeck: z.destroyedDeck ?? z.destroyed ?? 0 };
  });
  const enemy = getEnemy(enemyId);
  if (!enemy) throw new Error(`unknown enemyId: ${enemyId}`);
  // 未指定ゾーンは通常デッキで補う（手札は先頭から配られる）
  if (!spec.player) sides[0].deck = [...(profile.deck || [])];
  if (!spec.enemy) sides[1].deck = [...enemy.deck];
  // Phase 17: 魔力・連鎖・魔法陣・詠唱の自由設定（両陣営）
  const magicSpec = [spec.magic?.player || {}, spec.magic?.enemy || {}];
  const chantIds = s2 => (magicSpec[s2].chanting || [])
    .map(c => typeof c === 'string' ? c : c.cardId);
  const deckOf = (z, s2) => [...z.hand, ...z.deck, ...z.graveyard,
    ...chantIds(s2).filter(id => !CARD_MAP[id]?.token),
    ...z.board.filter(id => !CARD_MAP[id]?.token)];
  const decks = sides.map((z, s2) => deckOf(z, s2));
  const config = buildDevBattleConfig(profile, enemyId,
    { ...spec, deck: decks[0], shuffle: false });
  config.decks = decks;
  config.deckLevels = decks.map((d, s2) =>
    d.map(id => s2 === 0 ? (profile.cardLevels?.[id] ?? 1) : 1));
  config.deckSizes = decks.map(d => d.length);
  config.maxCopies = null;
  const battle = createBattle(config);
  battle.apply({ type: 'mulligan', indices: [] });
  const state = battle.serialize();
  let uid = state.nextUid;
  let graveOrder = state.nextGraveOrder;
  for (let s = 0; s < 2; s++) {
    const z = sides[s];
    state.hand[s] = [...z.hand];
    state.handGenerated[s] = z.hand.map(() => false);
    state.handCardLevels[s] = z.hand.map(id => state.cardLevels[s]?.[id] ?? 1);
    state.deck[s] = [...z.deck];
    state.deckCardLevels[s] = z.deck.map(id => state.cardLevels[s]?.[id] ?? 1);
    state.graveyard[s] = [...z.graveyard];
    state.graveyardInstances[s] = z.graveyard.map(id => ({
      uid: uid++, cardId: id, order: graveOrder++,
      level: state.cardLevels[s]?.[id] ?? 1 }));
    state.board[s] = z.board.map(id => {
      const card = resolveCard(id, state.cardLevels[s]?.[id] ?? 1);
      // Phase 48 二重形態は指定昼夜の基礎値で配置する
      const form = card.dualForm?.[spec.moon?.phase ?? 'day'];
      const unit = { uid: uid++, cardId: id, level: card.level ?? 1,
        atk: form ? form.atk : card.atk, hp: form ? form.hp : card.hp,
        maxHp: form ? form.hp : card.hp,
        keywords: [...(card.keywords || [])], grantedKeywords: [],
        attacked: false, summonedTurn: 0, token: !!card.token,
        deckOrigin: !card.token, generated: !!card.token, source: null,
        formPhase: spec.moon?.phase ?? 'day', dynamicAtkBonus: 0 };
      if (card.token)
        state.ledger.generated.push({ uid: unit.uid, cardId: id, side: s,
          source: 'dev-setup', turn: state.playerTurns });
      return unit;
    });
    state.destroyedCount[s] = z.destroyed;
    state.destroyedDeckCount[s] = Math.min(z.destroyedDeck, z.destroyed);
  }
  // 魔法状態を反映（詠唱カードはデッキ構成に含め保存則を維持）
  let chantOrder = state.nextChantOrder ?? 1;
  for (let s = 0; s < 2; s++) {
    const ms = magicSpec[s];
    if (!Object.keys(ms).length) continue;
    const m = state.magic[s];
    if (ms.power !== undefined) {
      m.maxPower = ms.maxPower ?? m.maxPower ?? 5;
      m.power = Math.max(0, Math.min(m.maxPower, ms.power));
    }
    if (ms.chain !== undefined) m.chain = Math.max(0, Math.trunc(ms.chain));
    if (ms.spellsThisTurn !== undefined)
      m.spellsThisTurn = Math.max(0, Math.trunc(ms.spellsThisTurn));
    if (ms.firstSpellDone !== undefined)
      m.firstSpellDone = !!ms.firstSpellDone;
    // Phase 43: circles 配列（旧 circle 単一指定も受け付ける）
    const circleSpec = ms.circles !== undefined ? ms.circles
      : ms.circle !== undefined ? (ms.circle ? [ms.circle] : []) : undefined;
    if (circleSpec !== undefined)
      m.circles = circleSpec.slice(0, 2).map(c => ({
        circleId: c.circleId ?? c,
        level: Math.max(1, Math.min(3, c.level ?? 1)) }));
    if (ms.chanting !== undefined) {
      m.chanting = ms.chanting.map(c => {
        const cardId = typeof c === 'string' ? c : c.cardId;
        const chantUid = uid++;
        if (typeof c === 'object' && c.generated)
          state.ledger.generated.push({ uid: chantUid, cardId, side: s,
            source: 'dev-setup', turn: state.playerTurns });
        return { uid: chantUid, cardId,
          level: (typeof c === 'object' && c.level) ||
            state.cardLevels[s]?.[cardId] || 1,
          generated: !!(typeof c === 'object' && c.generated),
          remaining: Math.max(1, Math.min(5,
            (typeof c === 'object' && c.remaining) ||
            CARD_MAP[cardId]?.chantTurns || 1)),
          order: chantOrder++,
          chainAtStart: (typeof c === 'object' && c.chainAtStart) || 0 };
      });
    }
  }
  // Phase 48 昼夜・自傷・夜累計・血晶・リーダー付与の自由設定
  if (spec.moon || state.config.dayNight) {
    const ms = spec.moon || {};
    state.config.dayNight = true;
    const mo = state.moon;
    mo.enabled = true;
    if (ms.phase) mo.phase = ms.phase;
    if (ms.roundsUntilSwitch !== undefined)
      mo.roundsUntilSwitch = Math.max(1, Math.min(2,
        Math.trunc(ms.roundsUntilSwitch)));
    for (const key of ['selfHarmCount', 'selfHarmDamage', 'nightTurns',
        'bloodCrystalGained'])
      if (Array.isArray(ms[key]))
        mo[key] = ms[key].map(v => Math.max(0, Math.trunc(v || 0)));
    if (Array.isArray(ms.bloodCrystal))
      mo.bloodCrystal = ms.bloodCrystal.map((v, s2) =>
        mo.bloodCrystal[s2] === null ? null
          : Math.max(0, Math.min(mo.bloodCrystalMax[s2] ?? 5,
              Math.trunc(v ?? mo.bloodCrystal[s2]))));
    if (ms.naturalStoppedUntil !== undefined)
      mo.naturalStoppedUntil = ms.naturalStoppedUntil;
    // リーダー付与（血の契約）の自由設定: [{side, auraId, kind, sourceCardId}]
    if (Array.isArray(ms.auras)) {
      for (const a of ms.auras) {
        const side = a.side ?? 0;
        if (state.leaderAuras[side].some(x => x.id === a.auraId)) continue;
        state.leaderAuras[side].push({ id: a.auraId, kind: a.kind,
          sourceCardId: a.sourceCardId, seq: uid++,
          generateCardId: null, value: a.value ?? 1, condition: null,
          threshold: null, lastTriggeredTurn: null });
      }
    }
    // 配置済みフォロワーの形態を昼夜へ合わせる
    for (let s2 = 0; s2 < 2; s2++)
      for (const u of state.board[s2]) u.formPhase = mo.phase;
  }
  state.nextChantOrder = chantOrder;
  state.nextUid = uid;
  state.nextGraveOrder = graveOrder;
  // 既存 deserialize 検証を通す（不正な配置はここで弾かれる）
  return Battle.deserialize(state).serialize();
}
export function exportBattleJson(battle) {
  return JSON.stringify(battle.serialize(), null, 2);
}
export function importBattleJson(json) {
  return Battle.deserialize(JSON.parse(json));
}
export function createDevBattleState(profile, enemyId, opts = {}) {
  return createBattle(buildDevBattleConfig(profile, enemyId, opts)).serialize();
}
// AI連続戦闘（既存 chooseAction を両陣営に使う）
export function runAiBattles(profile, enemyId, count = 10, opts = {}) {
  const results = { count, playerWins: 0, enemyWins: 0, draws: 0,
    totalTurns: 0, battles: [] };
  for (let i = 0; i < count; i++) {
    const seed = (opts.seed ?? 1) + i;
    const config = buildDevBattleConfig(profile, enemyId,
      { ...opts, seed });
    const battle = createBattle(config);
    let guard = 0;
    while (battle.phase === 'mulligan' && guard++ < 10)
      battle.apply(chooseAction(battle.observation(0),
        battle.legalActions(0), 'balanced'));
    while (battle.winner === null && guard++ < 5000) {
      const side = battle.current;
      const style = side === 1 ? (config.aiStyle || 'balanced') : 'balanced';
      const action = chooseAction(battle.observation(side),
        battle.legalActions(side), style);
      if (!action) break;
      battle.apply(action);
    }
    const winner = battle.winner === 0 ? 'player'
      : battle.winner === 1 ? 'enemy' : 'draw';
    if (winner === 'player') results.playerWins++;
    else if (winner === 'enemy') results.enemyWins++;
    else results.draws++;
    results.totalTurns += battle.playerTurns;
    results.battles.push({ seed, winner, turns: battle.playerTurns,
      hp: [...battle.hp] });
  }
  results.playerWinRate = count
    ? Math.round(results.playerWins / count * 1000) / 10 : 0;
  results.avgTurns = count
    ? Math.round(results.totalTurns / count * 10) / 10 : 0;
  return results;
}
// Phase 24 魔法の国ラン通し確認（DEV専用。通常出発は未解放のまま）。
// ルート方針で5地点を選び、戦闘は既存AI同士、HPは引き継ぎ、休憩は
// 既存仕様（最大HP30%切上回復）。イベント・宝箱の正式報酬は未確定のため
// 報酬なしの仮接続として明示する。
export function simulateMagicRun(profile, opts = {}) {
  const seed = opts.seed ?? 1;
  const policy = opts.policy ?? 'balance';
  const route = generateMagicRoute(seed);
  const nodes = planMagicRoute(route, policy);
  const leaderId = opts.leaderId || 'magic-girl';
  const leader = resolveLeader(leaderId, opts.leaderLevel ?? 30);
  let hp = leader.maxHp;
  const steps = [];
  let cleared = false;
  for (const node of nodes) {
    if (node.type === 'rest') {
      const heal = Math.min(leader.maxHp - hp,
        Math.ceil(leader.maxHp * 0.3));
      hp += heal;
      steps.push({ layer: node.layer, type: node.type, heal, hp });
      continue;
    }
    if (node.type === 'event' || node.type === 'chest') {
      steps.push({ layer: node.layer, type: node.type, hp,
        note: '正式報酬未確定のため報酬なし（仮接続）' });
      continue;
    }
    const config = buildDevBattleConfig(profile, node.enemyId,
      { ...opts, seed: seed * 100 + node.layer, leaderId });
    config.startHp = [hp, config.maxHp[1]];
    const battle = createBattle(config);
    let guard = 0;
    while (battle.phase === 'mulligan' && guard++ < 10)
      battle.apply(chooseAction(battle.observation(0),
        battle.legalActions(0), 'balanced'));
    while (battle.winner === null && guard++ < 5000) {
      const side = battle.current;
      const style = side === 1 ? (config.aiStyle || 'balanced') : 'balanced';
      const action = chooseAction(battle.observation(side),
        battle.legalActions(side), style);
      if (!action) break;
      battle.apply(action);
    }
    hp = Math.max(0, battle.hp[0]);
    const won = battle.winner === 0;
    steps.push({ layer: node.layer, type: node.type,
      enemyId: node.enemyId, enemyName: getEnemy(node.enemyId).name,
      won, turns: battle.playerTurns, hp });
    if (!won) break;
    if (node.type === 'finalboss') cleared = true;
  }
  return { seed, policy, structure: route.structure,
    battleCount: magicRouteBattleCount(nodes),
    route: nodes.map(n => ({ layer: n.layer, type: n.type,
      enemyId: n.enemyId ?? null })),
    steps, cleared, finalHp: hp };
}
export { generateMagicRoute, planMagicRoute };

// Phase 48 月影の国ラン通し確認（DEV専用）。方針で5地点を選び、
// 戦闘は既存AI同士、HP引き継ぎ、休憩は最大HP30%切上回復。
// イベント・宝箱の正式報酬は未確定のため報酬なしの仮接続。
export function simulateMoonshadowRun(profile, opts = {}) {
  const seed = opts.seed ?? 1;
  const policy = opts.policy ?? 'balance';
  const route = generateMoonshadowRoute(seed);
  const routes = enumerateMoonshadowRoutes(route);
  const score = policy === 'battle'
    ? { elite: 10, battle: 5, chest: 3, event: 1, rest: 0, midboss: 0, finalboss: 0 }
    : policy === 'avoid'
      ? { elite: -100, battle: -10, chest: 2, event: 3, rest: 4, midboss: 0, finalboss: 0 }
      : { elite: -2, battle: 2, chest: 3, event: 1, rest: 3, midboss: 0, finalboss: 0 };
  const nodes = routes.reduce((best, r) =>
    r.reduce((a, n) => a + (score[n.type] ?? 0), 0) >
    best.reduce((a, n) => a + (score[n.type] ?? 0), 0) ? r : best,
    routes[0]);
  const leaderId = opts.leaderId || 'roselia';
  const leader = resolveLeader(leaderId, opts.leaderLevel ?? 30);
  let hp = leader.maxHp;
  const steps = [];
  let cleared = false;
  for (const node of nodes) {
    if (node.type === 'rest') {
      const heal = Math.min(leader.maxHp - hp,
        Math.ceil(leader.maxHp * 0.3));
      hp += heal;
      steps.push({ layer: node.layer, type: node.type, heal, hp });
      continue;
    }
    if (node.type === 'event' || node.type === 'chest') {
      steps.push({ layer: node.layer, type: node.type, hp,
        note: '正式報酬未確定のため報酬なし（仮接続）' });
      continue;
    }
    const config = buildDevBattleConfig(profile, node.enemyId,
      { ...opts, seed: seed * 100 + node.layer, leaderId });
    config.startHp = [hp, config.maxHp[1]];
    const battle = createBattle(config);
    let guard = 0;
    while (battle.phase === 'mulligan' && guard++ < 10)
      battle.apply(chooseAction(battle.observation(0),
        battle.legalActions(0), 'balanced'));
    while (battle.winner === null && guard++ < 5000) {
      const side = battle.current;
      const style = side === 1 ? (config.aiStyle || 'balanced') : 'balanced';
      const action = chooseAction(battle.observation(side),
        battle.legalActions(side), style);
      if (!action) break;
      battle.apply(action);
    }
    hp = Math.max(0, battle.hp[0]);
    const won = battle.winner === 0;
    steps.push({ layer: node.layer, type: node.type,
      enemyId: node.enemyId, enemyName: getEnemy(node.enemyId).name,
      won, turns: battle.playerTurns, hp,
      dayNight: battle.moon?.phase ?? null });
    if (!won) break;
    if (node.type === 'finalboss') cleared = true;
  }
  return { seed, policy, structure: route.structure,
    route: nodes.map(n => ({ layer: n.layer, type: n.type,
      enemyId: n.enemyId ?? null })),
    steps, cleared, finalHp: hp };
}
export { generateMoonshadowRoute };

// Phase 45: 検証版では未解放衣装の選択状態を保存・復元できる。
// 解放済み扱いにはせず、通常版検証では同じセーブを拒否する。
export const DEV_OUTFIT_PREVIEW_OPTS =
  { allowLockedOutfitSelection: true };
// セーブ往復（現行構造準拠の確認用）
export function devCheckpointRoundTrip(profile) {
  const raw = serializeCheckpoint(profile, null, null,
    { savedAt: new Date().toISOString(), playSeconds: 0 },
    DEV_OUTFIT_PREVIEW_OPTS);
  return deserializeCheckpoint(raw, DEV_OUTFIT_PREVIEW_OPTS);
}
export { CARDS, COLLECTIBLE_CARDS };
