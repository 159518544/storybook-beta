// 『境界列車と幻想の絵本』Phase 02 UI（境界駅／マップ／戦闘／イベント／休憩／報酬／結果）
// engine/cards/run層は並行実装中のため、APIは名前厳守でimportし、
// 引数の並び・フィールド名の揺れは下記アダプタ層（callByParams / 正規化ヘルパ）で吸収する。
import { createBattle, Battle, battleTelemetryDetails } from '../engine/engine.js';
import { createSaveStore, buildTestReport } from '../session/save-store.js';
import { createAnalytics } from '../session/analytics.js';
import { CARDS, CARD_MAP, getCard, PLAYER_DECK, ALL_LEADERS, CARD_FACTION_DEFS, factionFilterOptions } from '../data/cards.js';
import { ALL_ENEMIES, getEnemy, BOSS_PUBLIC_INFO, TOY_HARD_BOSS, TOY_HARD_BOSS_PUBLIC_INFO } from '../data/enemies.js';
import { BLESSINGS, CURSES, TEMP_BUFFS, EVENTS, WORLD_LAWS, PLAYER_DECK_SIZE } from '../data/run-masters.js';
import { assetFile, characterAssetFile, cardArt, standeeArt, cardUiArt, cardFrameFile, cardUiFile, battleTheme, vfxFile, worldSelectFile, constellationFile, workshopFile, libraryFile, deckRoomFile, restRoomFile, ticketOfficeFile, ticketPostFile, outfitAssetFile, storyAssetFile, tutorialFile, magicCircleAssetFile, worldLawAssetFile } from '../data/assets.js';
import { LIBRARY_BOOKS, LIBRARY_CHAPTERS, LIBRARY_PEOPLE, collectionTargetCards, cardObtainMethod } from '../data/library.js';
import { LIBRARY_DEFS, visibleBooks, spreadPage, personRevealed, libraryStarDisplayPos } from './library.js';
import { NODE_FACILITY, nodeFacilityFor, constellationDef } from '../data/constellation.js';
import { CONSTELLATION_MAP_DEFS, frameCamera, overviewCamera, starAssetForNode } from './constellation-map.js';
import {
  createProfile, createRun, availableNodes, completeBattle, openChest,
  getEventState, applyEventChoice, restChoice, validateDeckEdit, retreat,
  finishReturn, buildBattleConfig, serializeCheckpoint, deserializeCheckpoint,
  writeCheckpoint, readCheckpoint, prepareResume, upgradeCard, upgradeCardTo, useMemoryFragments, selectOutfit,
  GAME_VERSION_LABEL,
  applyExchange, applyExchangeDeckEdit, pendingExchangeOffers, openBossPrep, closeBossPrep, bossPrepDeckEdit,
  cardLevelOf, leaderLevelOf, leaderExpOf, conditionRewardStatus,
  countryStats, countryUnlockStatus, nodePublicInfo, constellationStatus,
  libraryStatus, claimLibraryReward,
  ensureDeckRoom, ensureRestRoom, recordConversationSeen,
  ensureTicketOffice, ticketOfficeStatus, routeStatus, purchaseRoute,
  purchaseSpecialTicket, shopStatus, purchaseShopProduct, buySummonTickets,
  summonStatus, performSummon, acknowledgeSummonResult, exchangeSummonPoints,
  exchangeCeilingPoints,
  memorialTicketStatus,
  listSavedDecks, getSavedDeck, getSelectedSavedDeck,
  createSavedDeck, duplicateSavedDeck, saveSavedDeck, selectSavedDeck,
  deleteSavedDeck, renameSavedDeck, setSavedDeckCover, setSavedDeckLaw,
  selectedDeckLawId,
  selectProfileLeader, setDeckDisplayMode,
  DECK_SLOTS_PER_LEADER,
  autoUnlockStatus, ensureRunControl, markRunAutoUsed, markRunManual,
  lastDepartureOf,
  beginRunBattleControl, runControlClass, CHECKPOINT_KEY,
  affectionStatus, sendGift, buyGift, bondRewardStatus,
  completeAffectionEvent, giftPointsFor, ensureAffection,
  characterDisplayName,
  ensureTicketPost, purchaseQuestTicket, questTicketCount,
  questChallengeStatus, questTicketShortage, settleQuestBattle,
  buildQuestBattleConfig,
  difficultyStatus, visibleDifficultyIds, initialTicketWindow,
  selectDifficulty, moveTicketWindow, consumePendingDifficultyFx,
  pendingDifficultyFx, ensureDifficultyProgress,
  hardStarCompletionText, tutorialTicketDifficulties, tutorialTicketState,
} from '../run/run.js';
import {
  QUEST_CONFIG, implementedQuests, questDef, questDifficultyDef,
  questTicketDef,
} from '../data/quest-masters.js';
import {
  AUTO_CONFIG, AUTO_POLICIES, AUTO_POLICY_LABELS, AUTO_SPEEDS,
  AUTO_SPEED_LABELS, AUTO_RUN_COUNT_OPTIONS, AUTO_STOP_KEYS,
  AUTO_STOP_LABELS, normalizeAutoSettings, fullAutoSettings, autoStopSummary,
} from '../data/auto-masters.js';
import {
  autoBattleAgent, chooseRouteNode, chooseEventChoice, autoSpeedTiming,
  autoStopReasonForNode,
} from '../auto/policy.js';
import { buildDeckDraft } from '../run/deck-builder.js';
import { executeSkip, skipStatus, SKIP_CONFIG, skipBaseReward } from '../run/skip.js';
import { KEYWORD_DEFS, cardKeywords, keywordIconSvg, cardFullText, cardNameLayout } from './card-text.js';
import { encodeDeckCode, importDeckCode } from '../run/deck-code.js';
import { GIFTS, GIFT_MAP, SPECIAL_CONVERSATIONS, OUTINGS,
  CHARACTER_STORIES, BOND_REWARD_SLOTS } from '../data/affection-masters.js';
import { STORY_EPISODES, STORY_EPISODE_MAP, STORY_CGS, STORY_CG_MAP,
  STORY_BACKGROUNDS } from '../data/story-masters.js';
import { storyEpisodeStatus, canReadStory, completeStory,
  markStoryCgSeen, storyGalleryStatus, saveStoryResume,
  storyResumeOf, clearStoryResume } from '../run/story.js';
import { DECK_THEMES, SYNERGY_TAGS, SYNERGY_TAG_LABELS, synergyTagsOf }
  from '../data/deck-synergy.js';
import {
  DECK_ROOM_DEFS, DECK_SORTS, FACTION_LABELS, KIND_LABELS,
  ownedCardEntries, filterOwnedCards, sortOwnedCards, deckEntries,
  canAddToDeck, addToDeckCounts, removeFromDeckCounts, deckWarnings,
  deckTotalCount, analyzeDeck, leaderRelatedCards,
  deckCoverCardId, deckAverageLevel,
  createDeckHistory, pushDeckHistory, undoDeckHistory, redoDeckHistory,
} from './deck-room.js';
import {
  resolveCard, resolveLeader, cardUpgradeCost, nextGrowthLevel, growthStepLabel,
  CARD_GROWTH_STEPS, CARD_MAX_LEVEL, LEADER_MAX_LEVEL, leaderExpProgress,
  COUNTRIES, DIFFICULTIES, ROUTE_GRAPH, WORLD_RANKS, OUTFITS, MATERIAL_NAME, MEMORY_NAME,
} from '../data/growth.js';
import { chooseAction } from '../ai/rule-agent.js';
import { AnimationManager } from './animation-manager.js';
import { animationDefFor, rarityAnimation } from '../data/animation-defs.js';
import { createStationFx } from './station-fx.js';
import { WORLD_SELECT_DEFS, worldSlotsForRank, clampWorldRank, dialAngleForRank } from './world-select.js';
import { MAGIC_CARDS, MAGIC_LIMITED_CARDS, MAGIC_CIRCLES } from '../data/cards.js';
import { WORKSHOP_DEFS, planUpgrade, filterWorkshopCards, rarityFx, workshopTargets, upgradeFxTier, upgradeDiff } from './workshop.js';
import { REST_ROOM_DEFS, REST_ROOM_FURNITURE, REST_ROOM_PROPS } from '../data/rest-room.js';
import {
  TICKET_OFFICE_CONFIG, SPECIAL_TICKETS, SUMMON_BANNERS,
  TICKET_OFFICE_AREAS,
} from '../data/ticket-office.js';
import { MEMORY_MODES, planMemoryUse, pickConversation } from './rest-room.js';
import { createKeyboardNav } from './keyboard-nav.js';
import { GachaBookPerformance, GACHA_BOOK_QUALITIES,
  GACHA_BOOK_QUALITY_LABELS, GACHA_PROMOTION_RATE,
  loadGachaQuality, saveGachaQuality } from './gacha-book.js';
import { createAudioManager, bgmForScene } from '../session/audio.js';
import { commitTransaction, retrySave } from '../session/commit.js';
import {
  TUTORIAL_MODE_DEFS, TUTORIAL_REWARD, TUTORIAL_REMOVE_CARD_ID,
  TUTORIAL_ENEMY_ID, ensureTutorial, grantTutorialReward,
  validateTutorialDeck, buildTutorialBattleConfig,
  nextTutorialEnemyAction, applyTutorialGuardAdjustment,
  tutorialStepById,
} from '../run/tutorial.js';

const $ = sel => document.querySelector(sel);
const params = new URLSearchParams(location.search);
// 画像は素材マニフェスト（src/data/assets.js）の安定IDで参照する。
// 実ファイル名をUIロジックに書かない。差し替えはマニフェスト側のみで完結する。
const ASSETS = {
  bg: assetFile('bg.toy-country'),
  doll: assetFile('char.toy-doll-girl'),
  plush: assetFile('char.plush-guardian'),
};
// 法則名・説明はマスター（WORLD_LAWS）参照。旧ID表記のみ別名で吸収する。
const LAW_ALIASES = { 'law-endless-play': 'endless-play', 'toy_law01': 'endless-play', 'law_toy01': 'endless-play' };
const lawDef = id => (id ? WORLD_LAWS?.[LAW_ALIASES[id] || id] || null : null);

// ---------- 状態 ----------
let profile = null, run = null, screen = 'station';
let battle = null, battleCtx = null; // {node, enemy, style, debug, finishedHandled}
let selection = null, mulliganMarks = new Set(), busy = false, logSeen = 0;
let circleGlowSeen = [-1, -1]; // Phase 25 魔法陣発光の既読seq
const logLines = [];
// P0-2: 敵AIタイマーの世代管理（Phase 01.1維持）。戦闘開始・終了・画面遷移で旧ループを止める。
let battleGeneration = 0, enemyTimer = null, enemyLoopGeneration = null, finishTimer = null;
let rewardData = null, resultData = null, eventState = null, eventResult = null;
let eventNode = null, pendingTempChoice = null, restMode = 'choice', restNode = null;
let deckEdit = null; // {context:'station'|'rest'|'bossprep', deck:[cardId]}
let facility = null; // 駅施設: null|library|workshop|restroom|carriage|tickets|ticketpost（trainは時空航路室へ遷移）
let questState = null; // Phase 09 切符ポスト {view,questId,difficultyId,leaderId,deckId,controlMode,runCount,message,result}
let questSession = null; // クエスト連続周回セッション（戦闘中のみ）
let questAutoTimer = null, questRetreatArm = false;
let stationFxHandle = null; // 駅ホーム演出（遷移時に停止）
let routeCountry = 'toy', routeDifficulty = 'normal';
let worldRank = 1, worldTab = 'info', selectedWorldId = 'toy'; // 時空航路室の状態
// Phase 39 難易度切符: 入室ごとの初期表示適用と出現演出の二重実行防止
let worldEntrySeq = 0, worldInitialApplied = new Set();
const difficultyFxShown = new Set();
let difficultyFxTimer = null;
let skipState = null; // Phase 06 回想の旅 {mode,countryId,difficulty,leaderId,runCount,result,busy}
let autoState = null, autoSession = null; // Phase 06.1（詳細はオート節で初期化）
let skipFxTimer = null;
let libraryFilter = { rarity: 'all', faction: 'all' };
let workshopSelected = null, bossPrepNode = null, exchangeNext = 'map';
// Phase 03.3A 時空魔法工房の表示状態（フィルター・方式・演出。ゲーム状態には影響しない）
let workshopFilter = { query: '', rarity: 'all', faction: 'all', sort: 'rarity', kind: 'all', cost: 'all', level: 'all', tag: 'all', upgradeable: false, unupgraded: false, inDeckOnly: false };
let workshopView = 'list', workshopReturnDeck = false, workshopDetailFilterOpen = false;
let workshopMode = 'one', workshopTarget = null;
let workshopBusy = false, workshopFxTimer = null, workshopLastResult = null;
let workshopListScroll = 0; // Phase 05.1 施設間移動でスクロール位置を保持
// Phase 03.2 星座マップ表示状態（カメラ・選択・演出。ゲーム状態には影響しない）
let mapCam = null, mapCamKey = '', mapSelectedNodeId = null, mapMoving = false;
// Phase 05.6 攻略画面/全体マップ切替と到着時初期選択（未宣言だとrenderMapが例外で空白になる）
let mapViewMode = 'focus', mapLastPosition = undefined;
let pendingStarFx = null, pendingConstellationComplete = null;
const debugAllowed = params.get('debug') === '1' &&
  !(typeof window !== 'undefined' && window.__STORYBOOK_PUBLIC__);
let debugOn = debugAllowed;
let notice = '', saveStatus = '', confirmArm = '', saveWarning = '';
let savePanelOpen = false; // セーブJSONは駅画面下へ追加表示せずダイアログで開く
// Closed Beta 0.1: タイトル画面と保存メタ情報
let pendingResume = null, hasExistingSave = false, titleConfirm = null;
let devModeConfirmOpen = false; // Phase 13 検証モード確認（リンクのみ、検証ロジックなし）
const BUILD_PHASE_LABEL = 'Phase 59';
let lastSavedAt = null, playSecondsBase = 0;
// Phase 26 国解放判定（魔法の国はおもちゃNormalクリア後解放）
const countryUnlockOf = country => country?.playable
  ? countryUnlockStatus(profile, country.countryId)
  : { unlocked: false, unlockText: '' };
const countryDepartable = country => !!countryUnlockOf(country).unlocked;
let lastCheckpointRaw = null; // Phase 06.2 多タブ上書き防止: 自タブが最後に読んだ/書いた生データ
const sessionStartedAt = Date.now();
const errorLog = [];
let storage = localStorage;
let DEV_MODE = false;
// Phase 45: 未解放衣装の着せ替え確認は検証版でのみ有効化する。
// 有効化コードは検証専用ブロック内にあり通常ビルドからは除去されるため、
// 通常版では常に無効（未解放は？表示・使用不可）のまま。
let lockedOutfitPreview = false;
let lockedOutfitPreviewLabel = '';
let saveValidationOpts = {};
/*__DEV_ONLY_START__*/
DEV_MODE = typeof window !== 'undefined' && window.__STORYBOOK_DEV__ === true;
if (DEV_MODE) {
  lockedOutfitPreview = true;
  lockedOutfitPreviewLabel = '（検証用・未解放）';
  saveValidationOpts = { allowLockedOutfitSelection: true };
  const prefix = 'storybook-dev11:';
  storage = {
    getItem: k => localStorage.getItem(prefix + k),
    setItem: (k, v) => localStorage.setItem(prefix + k, v),
    removeItem: k => localStorage.removeItem(prefix + k),
  };
}
/*__DEV_ONLY_END__*/
const saveStore = createSaveStore(storage);
// 分析はロジックと分離。未同意・測定ID未設定・送信失敗でもゲームは通常どおり動く。
const analytics = createAnalytics({ storage, environmentAllowed: DEV_MODE ? false : undefined });
// Phase 05.1 音響（表示・演出専用。設定はセーブ本体と分離した専用キー）
const audioManager = createAudioManager({ storage });
let audioPanelOpen = false;
function playSe(id) { try { audioManager.playSe(id); } catch { /* 音響失敗で止めない */ } }
function syncBgm() {
  try {
    audioManager.setBgm(bgmForScene({
      screen, facility,
      enemyKind: battleCtx?.enemy?.kind || null,
      awakened: !!(battle?.bossState?.awakeningUsed ||
        battle?.enemyAwakeningState?.awakened),
      result: resultData?.outcome || null,
    }));
  } catch { /* 音響失敗で止めない */ }
}
const playTimer = analytics.createPlayTimer();
let runClock = null, battleClock = null, guideClock = null, lastActiveReport = 0;
const analyticsClockKey = 'storybook-beta-analytics-clocks-v1';
function clockStart(kind, id, restore = false) {
  let saved = {};
  try { saved = JSON.parse(storage.getItem(analyticsClockKey) || '{}'); } catch {}
  const key = kind + ':' + id;
  const clock = { key, timer: analytics.createPlayTimer(restore ? saved[key] : 0) };
  return clock;
}
function persistClocks() {
  if (!analytics.enabled) return;
  try {
    const raw = JSON.parse(storage.getItem(analyticsClockKey) || '{}');
    for (const c of [runClock, battleClock]) if (c) raw[c.key] = c.timer.seconds;
    storage.setItem(analyticsClockKey, JSON.stringify(Object.fromEntries(Object.entries(raw).slice(-100))));
  } catch {}
}
function clocks() { return [playTimer, runClock?.timer, battleClock?.timer, guideClock?.timer].filter(Boolean); }
function activeReport() {
  const total = playTimer.seconds;
  if (analytics.enabled && total > lastActiveReport)
    trackEvent('play_time', { active_seconds: total - lastActiveReport });
  lastActiveReport = total;
  persistClocks();
}
function changeAnalyticsConsent(granted) {
  if (granted && analytics.consent === 'granted') return;
  if (!granted) { analytics.setConsent(false); lastActiveReport = playTimer.seconds; runClock = battleClock = guideClock = null; }
  else {
    lastActiveReport = playTimer.seconds;
    analytics.setConsent(true);
    if (run?.status === 'active' && screen !== 'title') runClock = clockStart('run', run.seed);
    if (battleCtx?.node && !battleCtx.finishedHandled) battleClock = clockStart('battle', run.seed + ':' + battleCtx.node.id);
    trackGameStart();
  }
}
function trackGameStart() {
  trackEvent('game_start', { entry: 'title', is_new_player: !hasExistingSave }, 'session:' + sessionStartedAt);
}
function runParams() {
  return { country_id: run?.country, difficulty: run?.difficulty, leader_id: run?.leaderId,
    control_mode: run?.control ? runControlClass(run) : 'manual' };
}
function trackRoute(node) {
  if (!run || !node) return;
  trackEvent('route_select', { ...runParams(), node_type: nodeType(node), stage: node.layer, enemy_id: node.enemyId },
    'route:' + run.seed + ':' + node.id);
}
function trackRunEnd(result) {
  if (!run) return;
  const lastNode = (screen === 'title' ? pendingResume?.battle?.nodeId : null) ?? run.position;
  const stage = run.map?.layers?.flat().find(n => n.id === lastNode)?.layer ?? 0;
  trackEvent('run_end', { ...runParams(), result, stage_reached: stage,
    play_seconds: (runClock ?? (analytics.enabled ? clockStart('run', run.seed, true) : null))?.timer.seconds, battles_won: run.history?.filter(h => h.type === 'battle' && h.winner === 'player').length, control_mode: run.control ? runControlClass(run) : 'manual' },
    'run-end:' + run.seed);
  runClock = battleClock = null;
}
function trackGrant(c, source, key = null) {
  if (!c?.cardId) return;
  const converted = c.kind === 'converted' || c.converted || c.grantKind === 'converted';
  const p = { card_id: c.cardId, rarity: safeCard(c.cardId)?.rarity, source, control_mode: run?.control ? runControlClass(run) : 'manual' };
  if (converted) trackEvent('card_convert', { ...p, materials: c.materials }, key);
  else trackEvent('card_acquire', { ...p, owned_after: c.ownedAfter ?? ownedOf(c.cardId) }, key);
}
function trackResources(before, source) {
  if (!before) return;
  for (const [id, value, old] of [['gold', profGold(), before.gold], ['fragments', profMaterials(), before.materials], ['memory', profMemory(), before.memory]]) {
    if (Number.isFinite(old) && value !== old) trackEvent('resource_change', { source, resource_id: id, quantity: value - old });
  }
}
let guideOpen = false, reportOpen = false, lawGuideView = null;
function trackEvent(name, eventParams = {}, dedupeKey = null) {
  if (['autotest','fast','debug','scenario'].some(k => params.has(k))) return false;
  return analytics.track(name, eventParams, dedupeKey);
}
const currentPlaySeconds = () =>
  playSecondsBase + Math.floor((Date.now() - sessionStartedAt) / 1000);
let returnedFlag = false;
const enemyDelay = () => {
  if ((run?.control?.mode === 'auto' && autoSession && !autoSession.paused) ||
      questSession?.autoDriving)
    return (params.get('autotest') || params.get('fast'))
      ? Math.min(30, autoSpeedTiming(autoSettingsOf().speed).enemyDelay)
      : autoSpeedTiming(autoSettingsOf().speed).enemyDelay;
  return (params.get('autotest') || params.get('fast')) ? 30 : 620;
};
// Phase 02.2 演出: AnimationManager がエンジン公開イベントに従って再生する
// 表示専用キュー。状態・合法手・乱数・報酬は一切変更しない。
// ?fx=normal|short|skip で明示指定可。autotest/fast は従来どおり省略。
let fxSpeed = ['normal', 'short', 'skip'].includes(params.get('fx'))
  ? params.get('fx')
  : (params.get('autotest') || params.get('fast')) ? 'skip'
  : (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'short' : 'normal');
let manualFxSpeed = fxSpeed; // オート速度と手動演出設定を分離する
let fxSeen = 0;
let leaderFxState = { 0: 'normal', 1: 'normal' }; // 通常/会話/勝利/敗北/被弾/能力発動
let detailCard = null; // {cardId, atk, hp, cost} 詳細表示中
let bossIntroExpanded = null; // null=自動（マリガン中は展開、戦闘開始後は折りたたみ）
let lastUnitRects = new Map(); // 撃破演出用: 直前描画のユニット位置（表示専用）

// ---------- 汎用ヘルパ ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function btn(label, testid, onClick, cls = '') {
  const b = el('button', cls, label);
  if (testid) b.dataset.testid = testid;
  if (onClick) b.addEventListener('click', onClick);
  return b;
}
// 連打・二重送信防止: 重要操作はクリック直後に無効化し、画面遷移で作り直される。
function guardOnce(button, fn) {
  button.addEventListener('click', ev => {
    if (button.disabled) return;
    button.disabled = true;
    fn(ev);
  });
  return button;
}
// 公開配布（WebP最適化）と開発ツリー（PNG）で拡張子が異なるため、
// 読込失敗時はもう一方の拡張子を1回だけ試してから非表示にする（表示専用）。
function wireImgFallback(i) {
  i.addEventListener('error', () => {
    const src = i.getAttribute('src') || '';
    if (!i.dataset.extFallback && /\.(png|webp)$/i.test(src)) {
      i.dataset.extFallback = '1';
      i.src = src.replace(/\.(png|webp)$/i, m =>
        m.toLowerCase() === '.png' ? '.webp' : '.png');
      return;
    }
    i.style.display = 'none';
  });
}
function imgEl(src, cls, alt) {
  const i = document.createElement('img');
  i.src = src; i.className = cls; i.alt = alt || '';
  i.dataset.assetSrc = src; i.decoding = 'async'; i.loading = 'lazy';
  i.draggable = false; // Phase 05.1 簡易コピー対策
  wireImgFallback(i);
  return i;
}
const asArray = v => Array.isArray(v) ? v : v == null ? [] : [v];
function toEntries(master) {
  // マスターが配列でも id->定義 のオブジェクトでも [{_id, ...def}] に正規化
  if (Array.isArray(master)) return master.map(d => ({ ...d, _id: d.id ?? d.cardId ?? d.leaderId ?? d.enemyId ?? d.eventId ?? d.blessingId ?? d.curseId ?? d.tempBuffId ?? d.name }));
  if (master && typeof master === 'object')
    return Object.entries(master).map(([k, d]) => (d && typeof d === 'object') ? { ...d, _id: d.id ?? k } : { _id: k, name: String(d) });
  return [];
}
function masterLookup(master, id) {
  if (!id) return null;
  return toEntries(master).find(d => d._id === id || d.id === id) || null;
}
function safeCard(cardId) {
  try { return getCard(cardId); } catch { return CARD_MAP?.[cardId] || null; }
}
function cardName(cardId) { return safeCard(cardId)?.name || cardId || '？'; }
const profMemory = () => profile?.memoryFragments ?? 0;
const profCardLevel = id => (profile ? cardLevelOf(profile, id) : 1);
// 戦闘中は出発時スナップショット、駅ではプロフィールのLvで表示する
const displayLevel = id => run?.growthSnapshot?.cardLevels?.[id] ?? profCardLevel(id);
function resolvedDef(cardId, level) {
  try { return resolveCard(cardId, level ?? displayLevel(cardId)); }
  catch { return safeCard(cardId); }
}
function factionLabel(card) {
  const f = card?.faction ?? card?.affiliation ?? card?.country;
  if (!f || f === 'neutral' || f === '無属性') return '無属性';
  if (f === 'toy' || f === 'toy-country' || f === 'おもちゃの国') return 'おもちゃの国';
  if (f === 'magic' || f === '魔法の国') return '魔法の国';
  return String(f);
}
function isTokenCard(card, cardId) {
  return !!(card?.isToken || card?.token || card?.collectible === false ||
    cardId === 'toy_t01' || cardId === 'toy_t02');
}
const handCardId = entry => typeof entry === 'string' ? entry : entry?.cardId ?? entry?.id;

// ---------- APIアダプタ: 引数名で振り分ける ----------
// 並行実装の関数シグネチャ（引数順・分割代入）に依存せず呼ぶための層。
// 役割名で値を用意し、関数の仮引数名にマッチさせて渡す。未知の引数名があれば
// フォールバックの位置引数を使う。
function roleValue(name, bag) {
  const n = name.toLowerCase();
  if (/profile/.test(n)) return bag.profile;
  if (/^run$|runstate|adventure/.test(n)) return bag.run;
  if (/result|outcome/.test(n)) return bag.result;
  if (/nodeid/.test(n)) return bag.nodeId;
  if (/node/.test(n)) return bag.node;
  if (/choiceid/.test(n)) return bag.choiceId;
  if (/choice/.test(n)) return bag.choice ?? bag.type;
  if (/winner/.test(n)) return bag.winner;
  if (/endhp|finalhp/.test(n)) return bag.endHp;
  if (/buffid/.test(n)) return bag.buffId;
  if (/targetcard/.test(n)) return bag.targetCardId;
  if (/^target$/.test(n)) return bag.targetCardId ? { cardId: bag.targetCardId } : bag.target;
  if (/deck/.test(n)) return bag.deck;
  if (/seed/.test(n)) return bag.seed;
  if (/leader/.test(n)) return bag.leaderId;
  if (/law/.test(n)) return bag.lawId;
  if (/enemy/.test(n)) return bag.enemyId;
  if (/unlock/.test(n)) return bag.unlockedCards;
  if (/handindex/.test(n)) return bag.handIndex;
  if (/cardid/.test(n)) return bag.cardId;
  if (/^card$/.test(n)) return bag.card;
  if (/side/.test(n)) return bag.side;
  if (/style/.test(n)) return bag.style;
  if (n === 'controlmode') return bag.controlMode;
  if (n === 'autosettings') return bag.autoSettings;
  if (n === 'difficulty') return bag.difficulty;
  if (/type|mode|kind|action/.test(n)) return bag.type;
  if (/option|opts|config|param|args|settings/.test(n)) return bag.options;
  if (/state/.test(n)) return bag.state ?? bag.run;
  if (/country/.test(n)) return bag.country ?? bag.countryId;
  return undefined;
}
function callByParams(fn, bag, fallbackArgs = []) {
  if (typeof fn !== 'function') throw new Error('API関数が未実装です');
  const src = fn.toString();
  const m = src.match(/\(([^)]*)\)/);
  const raw = m ? m[1].trim() : '';
  if (!raw) return fn();
  // トップレベルのカンマで分割（分割代入 {a,b} 内のカンマを避ける）
  const parts = []; let depth = 0, cur = '';
  for (const ch of raw) {
    if ('{[(<'.includes(ch)) depth++;
    if ('}])>'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  const args = [];
  for (const part of parts) {
    const p = part.trim().replace(/^\.\.\./, '').split('=')[0].trim();
    if (p.startsWith('{')) {
      const obj = {};
      for (const keyPart of p.slice(1, -1).split(',')) {
        const key = keyPart.split(':')[0].split('=')[0].trim();
        if (key) obj[key] = roleValue(key, bag);
      }
      args.push(obj);
    } else if (/^[A-Za-z_$][\w$]*$/.test(p)) {
      const v = roleValue(p, bag);
      const knownRole = /profile|run|result|outcome|node|choice|winner|endhp|buff|target|deck|seed|leader|law|enemy|unlock|handindex|card|side|style|type|mode|kind|action|option|config|param|state|country/i.test(p);
      if (v === undefined && !knownRole && !(p.toLowerCase() in bag)) return fn(...fallbackArgs);
      args.push(v);
    } else return fn(...fallbackArgs);
  }
  return fn(...args);
}
function bag(extra = {}) {
  const b = { profile, run, countryId: 'toy', ...extra };
  b.options = { seed: b.seed, leaderId: b.leaderId, lawId: b.lawId, deck: b.deck,
    countryId: 'toy', node: b.node, nodeId: b.nodeId, enemyId: b.enemyId,
    choiceId: b.choiceId, targetCardId: b.targetCardId, buffId: b.buffId,
    type: b.type, result: b.result, winner: b.winner, endHp: b.endHp };
  return b;
}
function adoptReturn(ret) {
  // {profile, run} 形式の戻り値を採用する（明示キーのみ。推測で上書きしない）
  if (ret && typeof ret === 'object') {
    if (ret.profile && typeof ret.profile === 'object') profile = ret.profile;
    if (ret.run && typeof ret.run === 'object') run = ret.run;
  }
  return ret;
}

// ---------- profile / run フィールド正規化 ----------
const pick = (obj, keys, fallback) => {
  for (const k of keys) if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  return fallback;
};
function idSet(v) {
  if (Array.isArray(v)) return new Set(v.map(x => typeof x === 'string' ? x : x?.id ?? x?.cardId ?? x?.leaderId ?? x?.lawId).filter(Boolean));
  if (v && typeof v === 'object') return new Set(Object.keys(v).filter(k => v[k]));
  return new Set();
}
const profGold = () => pick(profile, ['gold', 'coins', 'money'], 0);
const profMaterials = () => pick(profile, ['materials', 'material', 'shards'], 0);
const profUnlockedCards = () => idSet(pick(profile,
  ['unlockedCards', 'unlockedCardIds', 'ownedCards', 'collection', 'cards'], []));
const ownedOf = (cardId) => profile?.ownedCardCounts?.[cardId] ??
  (profile?.unlockedCards?.includes(cardId) ? 1 : 0);
// 獲得結果の区別表示（新規/2枚目/3枚目/上限変換）
function grantLabel(r) {
  if (!r) return '';
  if (r.kind === 'converted' || r.converted)
    return `所持上限（3枚）のため${MATERIAL_NAME}へ変換 +${r.materials || 0}`;
  if (r.kind === 'second') return `2枚目を獲得（所持${r.ownedAfter ?? 2}/3枚）`;
  if (r.kind === 'third') return `3枚目を獲得（所持${r.ownedAfter ?? 3}/3枚・上限到達）`;
  if (r.kind === 'new' || r.isNew) return '✨ 新規取得！（所持1/3枚）';
  return `獲得（所持${ownedOf(r.cardId)}/3枚）`;
}
const profUnlockedLeaders = () => idSet(pick(profile,
  ['unlockedLeaders', 'unlockedLeaderIds', 'leaderIds', 'leaders'], []));
const profUnlockedLaws = () => idSet(pick(profile,
  ['unlockedLaws', 'unlockedLawIds', 'lawIds', 'laws'], []));
const profDeck = () => asArray(pick(profile, ['deck', 'baseDeck', 'stationDeck'], PLAYER_DECK)).map(handCardId);
const profLeaderId = () => pick(profile, ['leaderId', 'selectedLeaderId', 'currentLeaderId'], null);
const profLawId = () => pick(profile, ['lawId', 'selectedLawId', 'equippedLawId'], null);
function setProfileFields(fields) {
  // run層がどちらの名前で読んでも効くよう、別名キーへも同時に書く
  if (!profile) return;
  const aliases = { leaderId: ['leaderId'], lawId: ['lawId'], deck: ['deck'] };
  for (const [k, v] of Object.entries(fields))
    for (const a of aliases[k] || [k]) profile[a] = v;
}
const runDeck = () => asArray(pick(run, ['deck', 'runDeck', 'currentDeck'], profDeck())).map(handCardId);
const runHp = () => pick(run, ['hp', 'currentHp', 'playerHp'], null);
const runMaxHp = () => pick(run, ['maxHp', 'playerMaxHp'], null);
const runStatus = () => String(pick(run, ['status', 'state', 'phase'], 'active'));
const runFinished = () => !!run && ['finished', 'cleared', 'completed', 'returned', 'ended', 'dead', 'failed'].includes(runStatus());
function runEffects() {
  const norm = (list, master) => (list && typeof list === 'object' && !Array.isArray(list)
    ? Object.entries(list).map(([id, targetCardId]) => ({ id, targetCardId }))
    : asArray(list)).map(e => {
    const id = typeof e === 'string' ? e : e?.id ?? e?.blessingId ?? e?.curseId ?? e?.tempBuffId;
    const def = masterLookup(master, id);
    const targetId = typeof e === 'object' && (e.targetCardId || e.cardId);
    const target = targetId
      ? `（${cardName(targetId)}${run && !run.deck.includes(targetId) ? '・デッキ外' : ''}）` : '';
    return { id, name: (def?.name || e?.name || id || '?') + target,
             text: def?.text || def?.description || e?.text || '' };
  });
  return {
    blessings: norm(pick(run, ['blessings', 'blessingIds'], []), BLESSINGS),
    curses: norm(pick(run, ['curses', 'curseIds'], []), CURSES),
    tempBuffs: norm(pick(run, ['tempBuffs', 'tempBuffIds', 'buffs'], []), TEMP_BUFFS),
  };
}
function leaderEntries() {
  const list = toEntries(ALL_LEADERS);
  return list.length ? list : [{ _id: profLeaderId() || 'traveler', name: '絵本の旅人', maxHp: 30 }];
}
function playerLeaderEntries() {
  // ALL_LEADERSには敵リーダーも含まれるため、駅ではプレイヤーリーダーのみ表示
  const unlocked = profUnlockedLeaders();
  const list = leaderEntries().filter(l =>
    ['traveler', 'doll-girl'].includes(l._id) || unlocked.has(l._id));
  return list.length ? list : leaderEntries().slice(0, 1);
}
function leaderName(id) {
  return leaderEntries().find(l => l._id === id || l.leaderId === id)?.name || id || '絵本の旅人';
}
function lawName(id) { return id ? (lawDef(id)?.name || id) : 'なし'; }
const lawText = id => lawDef(id)?.text || '';
function enemyById(id) {
  if (!id) return null;
  try { const e = getEnemy(id); if (e) return { ...e, _id: e.enemyId ?? e.id ?? id }; } catch { /* fallthrough */ }
  return masterLookup(ALL_ENEMIES, id);
}
function portraitFor({ enemy, leaderId, name, variant = 'normal' } = {}) {
  // プレイヤーリーダーは選択中衣装の立ち絵を表示する（敵には適用しない）
  // Phase 49 ロゼリアは夜の間、覚醒形態の立ち絵を表示する
  if (leaderId === 'roselia' && battle?.moon?.enabled &&
      battle.moon.phase === 'night')
    return assetFile('char.roselia-night');
  if (!enemy && ['traveler', 'doll-girl', 'magic-girl', 'roselia']
      .includes(leaderId)) {
    const outfitFile = outfitAssetFile(
      profile?.selectedOutfit?.[leaderId], variant);
    if (outfitFile) return outfitFile;
  }
  // まずID→素材IDのマニフェスト対応で引く（新キャラは対応表へ追加するだけ）。
  for (const id of [leaderId, enemy?._id, enemy?.enemyId, enemy?.leaderId]) {
    const file = id && characterAssetFile(id, variant);
    if (file) return file;
  }
  const s = `${leaderId || ''} ${name || enemy?.name || ''}`;
  if (/doll|girl|shojo|人形の少女/.test(s)) return assetFile('char.toy-doll-girl', variant);
  if (/plush|guardian|ぬいぐるみの守護者/.test(s)) return assetFile('char.plush-guardian', variant);
  return null;
}
// Phase 40: Hardボスの通常／覚醒後見た目は戦闘configの素材IDで切り替える。
// 覚醒後専用素材が届いたら TOY_HARD_BOSS.appearance のID差し替えだけでよい。
function enemyAppearancePortrait(awakened = false) {
  const appearance = battle?.enemyAppearance || battle?.config?.enemyAppearance;
  if (!appearance) return null;
  return assetFile(awakened ? appearance.awakenedAssetId
    : appearance.normalAssetId);
}
function isToyHardBattle() {
  return run?.country === 'toy' && run?.difficulty === 'hard' &&
    battleCtx?.node?.type === 'finalboss';
}

// ---------- 保存（localStorage 一体型チェックポイント＋JSON入出力） ----------
// Phase 03.1検収P0: profile/runを双方検証してから一体型キーへ1回保存する。
// 旧2キーは読み取り互換・復旧候補として保持し、新キー破損時に巻き戻さない。
function battleCheckpoint() {
  if (!battle || !battleCtx?.node || battleCtx.debug || battleCtx.finishedHandled)
    return null;
  if (!run || returnedFlag) return null;
  try {
    return { nodeId: battleCtx.node.id, state: battle.serialize() };
  } catch { return null; }
}
function externalCheckpointChanged() {
  try {
    const raw = storage.getItem(CHECKPOINT_KEY);
    return lastCheckpointRaw !== null && raw !== lastCheckpointRaw;
  } catch { return false; }
}
// Phase 06.7.1 共通保存ステートマシン連携: 重要保存の失敗は
// pendingSaveFailure に保持し、共通ダイアログで再試行できる。
// 軽微な設定保存（minor）は進行を止めない。
let pendingSaveFailure = null; // {reason, continuation, conflict}
function pauseAutoForSave() {
  if (autoSession) autoSession.paused = true;
  cancelAutoTimer();
  // Phase 09: クエストのオートも保存失敗時は停止する（進行停止型）
  if (questAutoTimer !== null) { clearTimeout(questAutoTimer); questAutoTimer = null; }
}
function holdSave(reason, continuation) {
  if (saveCheckpoint(reason)) { continuation?.(); return true; }
  pendingSaveFailure = { reason, continuation: continuation || null,
    conflict: !!saveConflictFlag };
  pauseAutoForSave();
  render();
  return false;
}
function retryPendingSave() {
  const pending = pendingSaveFailure;
  if (!pending) return;
  // Phase 09: 保持候補（結果保持型・進行停止型）は同一候補のまま
  // 再保存する。apply を再実行しないため再抽選・二重付与は起きない。
  if (pending.retryFn) {
    const retried = pending.retryFn();
    if (!retried?.ok) { render(); return; }
    pendingSaveFailure = null;
    const cont = pending.continuation;
    if (cont) cont(retried.result); else render();
    return;
  }
  if (!saveCheckpoint(pending.reason)) { render(); return; }
  pendingSaveFailure = null;
  const cont = pending.continuation;
  if (cont) cont(); else render();
  if (questSession?.autoDriving) scheduleQuestAuto(0);
}
let saveConflictFlag = false;
function saveCheckpoint(reason = '', opts = {}) {
  persistClocks();
  // Phase 06.2: 別タブが先に保存していたら、古い状態で上書きしない。
  // 冒険中デッキ編集等の確定が警告なしに消失する経路を塞ぐ。
  if (externalCheckpointChanged()) {
    saveWarning = '別のタブでセーブが更新されました。このタブの変更は保存されません。' +
      '再読み込みして最新状態から再開してください。';
    saveStatus = saveWarning;
    saveConflictFlag = true;
    if (!opts.minor && !pendingSaveFailure)
      pendingSaveFailure = { reason, continuation: null, conflict: true };
    return false;
  }
  saveConflictFlag = false;
  try {
    const savedAt = new Date().toISOString();
    const bc = battleCheckpoint();
    // Phase 06.7.1: 保存前に戦闘チェックポイントが実際に復元できることを保証
    if (bc) Battle.deserialize(structuredClone(bc.state));
    writeCheckpoint(storage, profile, run && !returnedFlag ? run : null,
      bc, { savedAt, playSeconds: currentPlaySeconds() },
      saveValidationOpts);
    try { lastCheckpointRaw = storage.getItem(CHECKPOINT_KEY); }
    catch { /* noop */ }
    lastSavedAt = savedAt; hasExistingSave = true;
    if (pendingSaveFailure && !pendingSaveFailure.continuation)
      pendingSaveFailure = null;
    saveStatus = `保存しました${reason ? `（${reason}）` : ''}`;
    saveWarning = '';
    return true;
  } catch (e) {
    // 失敗時には前の一体型チェックポイントを保持する。成功告知で警告を上書きしない。
    trackEvent('game_error', { error_kind: 'checkpoint_write', screen });
    saveWarning = `保存失敗：${e.message}。再読み込み前にセーブJSONを保管してください。`;
    saveStatus = saveWarning;
    if (!opts.minor && !pendingSaveFailure)
      pendingSaveFailure = { reason, continuation: null, conflict: false };
    return false;
  }
}
// Phase 06.7 保存確定の共通処理: 変更前退避→候補作成→検証＋保存→
// 成功時のみ確定。失敗時は profile/run/戦闘を退避状態へ復元し、
// 成功演出・通知は呼び出し側が戻り値 true の場合のみ行う。
function commitSave(reason, applyFn, opts = {}) {
  return commitTransaction(`commit:${reason}`, {
    kind: opts.kind || 'restore', processId: opts.processId || null,
    snapshot: () => ({
      profile: profile ? structuredClone(profile) : null,
      run: run ? structuredClone(run) : null,
      battleState: battle && battleCtx && !battleCtx.debug
        ? (() => { try { return battle.serialize(); } catch { return null; } })()
        : null,
      returnedFlag,
    }),
    onCommit: opts.onCommit || null,
    apply: applyFn,
    save: () => {
      const ok = saveCheckpoint(reason);
      // 競合はステートマシンのCONFLICTへ伝える（上書きしない）
      if (!ok && saveConflictFlag) return { conflict: true };
      return ok;
    },
    restore: (before) => {
      if (!before) return;
      profile = before.profile; run = before.run;
      returnedFlag = before.returnedFlag;
      if (before.battleState) {
        try { battle = Battle.deserialize(before.battleState); } catch { /* 維持 */ }
      }
    },
  });
}
function loadSaved() {
  try {
    const saved = readCheckpoint(storage, saveValidationOpts);
    try { lastCheckpointRaw = storage.getItem(CHECKPOINT_KEY); }
    catch { lastCheckpointRaw = null; }
    lastSavedAt = saved.savedAt ?? null;
    playSecondsBase = saved.playSeconds ?? 0;
    hasExistingSave = !!saved.profile;
    return saved;
  }
  catch (e) {
    return { profile: null, run: null,
      warning: `保存データを復元できません：${e.message}（元データは未変更）` };
  }
}
// Phase 06.5: 前回出発条件（国・難易度・攻略方法）を出発画面の
// 初期設定へ復元する。攻略方法自体は profile.auto.lastDeparture が保持し、
// 明示的に通常攻略／オート攻略を選んだ時点で上書きされる。
function restoreLastDepartureToWorld() {
  const d = lastDepartureOf(profile);
  if (!d) return null;
  if (COUNTRIES.some(c => c.countryId === d.country && countryDepartable(c))) {
    routeCountry = d.country;
    selectedWorldId = d.country;
  }
  if (DIFFICULTIES.some(x => x.difficultyId === d.difficulty && x.playable))
    routeDifficulty = d.difficulty;
  return d;
}
// 起動時とJSON読込で同一の復帰ルールを利用する。候補の検証は採用前に完了させる。
function adoptResume(resume) {
  stopEnemyLoop();
  battleGeneration++;
  battle = null; battleCtx = null; selection = null; detailCard = null;
  rewardData = null; resultData = null; eventState = null; eventResult = null;
  eventNode = null; pendingTempChoice = null; restNode = null; deckEdit = null;
  bossPrepNode = null; confirmArm = ''; facility = null;
  deckRoomState = null; ticketState = null;
  questState = null; questSession = null; questRetreatArm = false;
  if (questAutoTimer !== null) { clearTimeout(questAutoTimer); questAutoTimer = null; }
  mapCam = null; mapCamKey = ''; mapSelectedNodeId = null; mapViewMode = 'focus'; mapLastPosition = undefined;
  pendingStarFx = null; pendingConstellationComplete = null;
  profile = resume.profile;
  run = resume.run;
  // Phase 06.5: 前回出発条件を次回出発画面の初期設定として復元
  // （再読み込み後も維持。冒険の自動再開はしない）
  restoreLastDepartureToWorld();
  cancelAutoTimer();
  autoSession = null; autoState = null; autoConfirmArm = false;
  if (run?.control?.mode === 'auto') run.control.mode = 'manual'; // 履歴は保持
  restoreManualFx();
  runClock = run?.status === 'active' && analytics.enabled ? clockStart('run', run.seed, true) : null;
  battleClock = null;
  returnedFlag = false;
  exchangeNext = 'map';
  screen = resume.screen;
  if (screen === 'bossprep')
    bossPrepNode = run.map.layers.flat().find(n => n.id === run.prepNodeId) || null;
  ensureProfileDefaults();
  if (resume.battle && run) {
    try { restoreBattleCheckpoint(resume.battle); }
    catch (e) {
      // ルール非互換等で戦闘だけ復元できない場合は、恒久データと冒険を保持し
      // 冒険マップ（チェックポイント）へ戻す。無条件破棄はしない。
      try { saveStore.backupCurrent(); } catch { /* backup best effort */ }
      battle = null; battleCtx = null; screen = 'map';
      trackEvent('game_error', { error_kind: 'battle_restore', screen });
      notice = `戦闘局面を復元できませんでした（${e.message}）。冒険マップから再開します。`;
      saveCheckpoint('戦闘復元フォールバック');
    }
  }
  // Phase 09.1: チュートリアル進行中は最後のチェックポイントから再開
  if (!run) resumeTutorial();
}
function restoreBattleCheckpoint(cp) {
  const node = run.map.layers.flat().find(n => n.id === cp.nodeId);
  if (!node) throw new Error(`unknown battle node: ${cp.nodeId}`);
  battleGeneration++;
  battle = Battle.deserialize(cp.state);
  battleCtx = { node, enemy: enemyById(node.enemyId ?? node.enemy),
    style: battle.config?.aiStyle ?? battle.config?.style,
    debug: false, finishedHandled: false, themeId: node.themeId || null };
  selection = null; mulliganMarks.clear(); busy = false;
  if (run && !run.control?.currentBattle) beginRunBattleControl(run, node.id);
  logSeen = 0; logLines.length = 0; circleGlowSeen = [-1, -1];
  analyticsEventSeen = battle.publicEvents?.length || 0;
  if (analytics.enabled) battleClock = clockStart('battle', run.seed + ':' + node.id, true);
  fxSeen = battle.publicEvents?.length || 0;
  animationManager.reset(battleGeneration); detailCard = null;
  bossIntroExpanded = null; lastUnitRects = new Map();
  screen = 'battle';
  render();
  if (battle.phase === 'finished' || battle.winner !== null)
    scheduleBattleFinish(battleGeneration);
  else maybeEnemyTurn(battleGeneration);
}
function ensureProfileDefaults() {
  if (!profile || typeof profile !== 'object') profile = {};
  if (profUnlockedCards().size === 0 && !profile.unlockedCards)
    profile.unlockedCards = [...new Set(PLAYER_DECK)];
  if (!profLeaderId()) setProfileFields({ leaderId: leaderEntries()[0]._id });
  if (!pick(profile, ['deck', 'baseDeck'], null)) setProfileFields({ deck: [...PLAYER_DECK] });
}
function snapshotProfile() {
  return { gold: profGold(), materials: profMaterials(), memory: profMemory(), unlocked: profUnlockedCards(), leaderLevel: profLeaderId() ? leaderLevelOf(profile, profLeaderId()) : 1 };
}

// ---------- カード表示 ----------
function keywordLabel(card, unit, side = null) {
  let kw = unit?.keywords || card?.keywords || [];
  if (unit && battle && typeof battle.effectiveKeywords === 'function') {
    const owner = side ?? (battle.board?.[0]?.some(u => u.uid === unit.uid)
      ? 0 : 1);
    kw = battle.effectiveKeywords(owner, unit);
  }
  const labels = [];
  if (kw.includes('guard')) labels.push('防壁');
  if (kw.includes('rush')) labels.push('疾走');
  if (kw.includes('guardPierce')) labels.push('防壁貫通');
  // Phase 52: 吸血（紅月の吸血姫の夜付与・条件キーワード・烙印付与）を盤面表示する
  if (kw.includes('lifesteal')) labels.push('吸血');
  return labels;
}
// 共通カードコンポーネント（戦闘手札・編成・工房・図鑑・召喚・回想・報酬で共用）。
// Phase 06.3: カード上はイラスト・名前・コスト・攻撃力・HPのみ。
// 能力説明・種別・所属国・レアリティ・Lvは詳細パネルで確認する。
// レイヤー順: レア度フレーム → 拡大イラスト（説明欄を覆う）→ 名前・数値 → 状態アウトライン。
function cardFaceHtml(cardId, c, opts = {}) {
  // Phase 49 二重形態カードは戦闘中の昼夜に対応したカード絵を表示する
  const art = cardUiArt(cardId, opts.phase ??
    (battle?.moon?.enabled ? battle.moon.phase : null));
  const rarity = c.rarity || 'N';
  const cost = opts.cost ?? c.cost;
  const costHtml = opts.baseCost !== undefined && opts.baseCost !== cost
    ? `${esc(cost)}<span class="base-cost">${esc(opts.baseCost)}</span>` : esc(cost);
  const artHtml = art.file
    ? `<img class="sb-card-art${art.adoptedCrop ? ' adopted-crop' : ' fallback-art'}" src="${esc(art.file)}" alt="" draggable="false">`
    : `<div class="sb-card-art sb-card-placeholder" aria-hidden="true"><span>${esc(art.icon || '🃏')}</span></div>`;
  const frame = cardFrameFile(rarity);
  // Phase 14 名称共通化: 正式名称を自動で最大2行に分割し段階フォントを付与。
  // 小型表示（nameMode='outside'）は枠内プレートを出さず、隣接する枠外
  // テキスト（詳細見出し・代表カード名等）で正式名称を表示する。
  const nameLayout = cardNameLayout(c.name || cardId, c.kind);
  const nameHtml = opts.nameMode === 'outside' ? '' :
    `<div class="sb-card-name ${nameLayout.fontClass}" data-name-lines="${nameLayout.lineCount}" aria-label="${esc(c.name || cardId)}">` +
    nameLayout.lines.map(line =>
      `<span class="sb-card-name-line">${esc(line)}</span>`).join('') +
    '</div>';
  const manaIcon = cardUiFile('mana');
  const attackIcon = cardUiFile('attack');
  const hpIcon = cardUiFile('hp');
  return `
    ${artHtml}
    ${frame ? `<img class="sb-card-frame" src="${esc(frame)}" alt="" draggable="false">` : ''}
    ${manaIcon ? `<span class="sb-medallion sb-mana"><img src="${esc(manaIcon)}" alt="" draggable="false"><b>${costHtml}</b></span>`
      : `<span class="sb-medallion sb-mana sb-medallion-fallback"><b>${costHtml}</b></span>`}
    ${nameHtml}
    ${c.kind === 'unit' ? `
      <span class="sb-medallion sb-attack">${attackIcon ? `<img src="${esc(attackIcon)}" alt="" draggable="false">` : ''}<b>${esc(opts.atk ?? c.atk ?? '-')}</b></span>
      <span class="sb-medallion sb-hp">${hpIcon ? `<img src="${esc(hpIcon)}" alt="" draggable="false">` : ''}<b>${esc(opts.hp ?? c.hp ?? '-')}</b></span>` : ''}
    <span class="sb-card-outline" aria-hidden="true"></span>`;
}
function wireCardImages(e) {
  e.querySelectorAll('img').forEach(img => wireImgFallback(img));
}

// Phase 06.2 共通カード詳細ポップオーバー。
// ホバー（マウス）／長押し（タッチ）／Dキー（キーボード選択中）で正式説明全文と
// キーワードの意味、条件・対象条件を表示する。戦闘画面は既存の詳細ボックス、
// 編成室は右パネル詳細を使うため対象外。画面外へ出ないよう位置を調整する。
let cardPopEl = null, cardPopPinned = false, cardPopSuppressClickUntil = 0;
let cardPopAnchor = null, cardPopObserver = null;
function closeCardDetailPop() {
  cardPopObserver?.disconnect(); cardPopObserver = null;
  cardPopEl?.remove(); cardPopEl = null; cardPopPinned = false;
  cardPopAnchor = null;
  // Phase 36: 参照を失った残留ポップも確実に除去する
  document.querySelectorAll('.card-detail-pop').forEach(n => n.remove());
}
// Phase 36: 画面遷移時に過渡オーバーレイを確実に閉じる共通処理。
// 詳細ポップは document.body 直下にあるため #game の差し替えでは消えず、
// アンカー要素が再描画で外れると mouseout も発火しないため残留していた。
function closeTransientOverlays() {
  closeCardDetailPop();
  clearThread();
}
function showCardDetailPop(cardId, anchor, pinned = false) {
  const level = Number(anchor?.dataset?.level) || displayLevel(cardId);
  const def = resolvedDef(cardId, level) || safeCard(cardId);
  if (!def) return;
  closeCardDetailPop();
  const pop = el('div', 'card-detail-pop' + (pinned ? '' : ' hover'));
  pop.dataset.testid = 'card-detail-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', `${def.name}の詳細`);
  const head = el('div', 'card-detail-pop-head');
  head.append(el('span', 'card-detail-pop-name', def.name));
  if (pinned) head.append(btn('閉じる', 'card-detail-pop-close',
    closeCardDetailPop, 'card-detail-pop-close'));
  pop.append(head);
  pop.append(el('div', 'card-detail-pop-meta',
    `レアリティ ${def.rarity}・所属国 ${factionLabel(def)}・` +
    `種別 ${def.kind === 'unit' ? 'ユニット' : 'スペル'}・Lv${level}・コスト ${def.cost}` +
    (def.kind === 'unit' ? `・攻撃 ${def.atk} / HP ${def.hp}` : '') +
    (isTokenCard(def, cardId) ? '・トークン' : '')));
  pop.append(el('div', 'card-detail-pop-text', cardFullText(def)));
  const keys = cardKeywords(def);
  if (keys.length) {
    const kwBox = el('div', 'card-detail-pop-kw');
    for (const k of keys) {
      const row = el('span', '');
      row.innerHTML = `${keywordIconSvg(k)} ${esc(KEYWORD_DEFS[k].label)}：${esc(KEYWORD_DEFS[k].meaning)}`;
      kwBox.append(row);
    }
    pop.append(kwBox);
  }
  // 対象条件（墓地回収等）と戦闘中の条件達成状況
  const condLines = [];
  for (const e of def.effects || []) {
    if (e.maxCost !== undefined && /graveyard/i.test(e.target || ''))
      condLines.push(`対象条件：墓地のコスト${e.maxCost}以下のユニット`);
    if (battle && e.condition) {
      const t = conditionStatusText(e.condition);
      if (t) condLines.push(`条件：${t}`);
    }
  }
  for (const line of [...new Set(condLines)]) {
    const c = el('div', 'card-detail-pop-cond', line);
    c.dataset.testid = 'card-detail-pop-cond';
    pop.append(c);
  }
  document.body.append(pop);
  const r = anchor?.getBoundingClientRect();
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let x = r ? r.right + 10 : 20;
  if (x + pw > innerWidth - 8) x = r ? r.left - pw - 10 : 8;
  x = Math.max(8, Math.min(x, innerWidth - pw - 8));
  let y = r ? r.top : 20;
  y = Math.max(8, Math.min(y, innerHeight - ph - 8));
  pop.style.left = `${x}px`; pop.style.top = `${y}px`;
  cardPopEl = pop; cardPopPinned = pinned;
  cardPopAnchor = anchor || null;
  // Phase 36: フィルター再描画等でアンカーがDOMから外れたらポップも閉じる
  // （画面遷移は render() の closeTransientOverlays が同期的に閉じる）。
  if (cardPopAnchor && typeof MutationObserver === 'function') {
    cardPopObserver = new MutationObserver(() => {
      if (cardPopAnchor && !cardPopAnchor.isConnected)
        closeCardDetailPop();
    });
    cardPopObserver.observe(document.body,
      { childList: true, subtree: true });
  }
}
function cardPopExcluded() {
  return screen === 'battle' || screen === 'rundeck' ||
    (screen === 'station' && facility === 'carriage');
}
function initCardDetailPop() {
  document.addEventListener('mouseover', ev => {
    if (cardPopPinned || cardPopExcluded()) return;
    const card = ev.target.closest?.('.sb-card[data-card-id]');
    if (!card || card.closest('.card-detail-pop')) return;
    if (cardPopEl?.dataset.cardId === card.dataset.cardId) return;
    showCardDetailPop(card.dataset.cardId, card, false);
    if (cardPopEl) cardPopEl.dataset.cardId = card.dataset.cardId;
  });
  document.addEventListener('mouseout', ev => {
    if (cardPopPinned) return;
    const card = ev.target.closest?.('.sb-card[data-card-id]');
    if (card && !card.contains(ev.relatedTarget)) closeCardDetailPop();
  });
  let pressTimer = null;
  document.addEventListener('pointerdown', ev => {
    if (ev.pointerType === 'mouse' || cardPopExcluded()) return;
    const card = ev.target.closest?.('.sb-card[data-card-id]');
    if (!card) return;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      cardPopSuppressClickUntil = Date.now() + 400;
      showCardDetailPop(card.dataset.cardId, card, true);
    }, 550);
  }, true);
  for (const t of ['pointerup', 'pointercancel'])
    document.addEventListener(t, () => clearTimeout(pressTimer), true);
  document.addEventListener('click', ev => {
    if (Date.now() < cardPopSuppressClickUntil &&
        ev.target.closest?.('.sb-card')) {
      ev.preventDefault(); ev.stopPropagation(); return;
    }
    if (cardPopPinned && !ev.target.closest?.('.card-detail-pop'))
      closeCardDetailPop();
  }, true);
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && cardPopEl) { closeCardDetailPop(); return; }
    if ((ev.key === 'd' || ev.key === 'D') &&
        !ev.target.closest?.('input, textarea, select')) {
      // Phase 06.7.2: デッキ編集画面の詳細は中央ポップアップに統一
      if (document.querySelector(
          '[data-testid="deck-detail-overlay"]:not([hidden])')) return;
      if ((screen === 'rundeck' ||
          (screen === 'station' && facility === 'carriage')) &&
          deckRoomState?.mode === 'edit') {
        const item = document.activeElement?.closest?.(
          '[data-testid="deck-owned-card"], [data-testid="deck-card"]') ||
          document.querySelector(
            '.kb-selected[data-testid="deck-owned-card"], ' +
            '.kb-selected[data-testid="deck-card"]');
        item?.click();
        return;
      }
      const card = document.activeElement?.closest?.('[data-card-id]') ||
        document.querySelector('.kb-selected [data-card-id], .kb-selected[data-card-id]');
      const cardEl2 = card?.classList?.contains('sb-card') ? card
        : card?.querySelector?.('.sb-card[data-card-id]');
      // Phase 35: 戦闘中の通常カード詳細は魔法陣詳細と同じ中央・手札上の
      // 詳細パネルへ統一する（アンカー脇の小型ポップは出さない）。
      if (cardEl2 && screen === 'battle') showDetail(cardEl2.dataset.cardId);
      else if (cardEl2) showCardDetailPop(cardEl2.dataset.cardId, cardEl2, true);
    }
  });
}

// Phase 14: 小型カード（詳細の小型表示・デッキ代表カバー）は名称を枠内に
// 押し込まず、隣接する枠外テキストで正式名称を表示する。
const SMALL_CARD_NAME_OUTSIDE_CLASSES = [
  'detail-card', 'deck53-slot-cover', 'deck53-cover-face',
  'deck59-panel-cover',
];
function cardEl(cardId, opts = {}) {
  const c = opts.def || resolvedDef(cardId, opts.level) ||
    { name: cardId, kind: 'unit', rarity: 'N', cost: '?', text: '', atk: opts.atk, hp: opts.hp };
  const e = el('div', `card sb-card ${c.kind === 'unit' ? 'is-unit' : 'is-spell'} rarity-${c.rarity || 'N'} faction-${c.faction || 'neutral'} ${opts.cls || ''}`);
  e.dataset.cardId = cardId;
  if (c.level) e.dataset.level = c.level;
  const clsList = String(opts.cls || '').split(/\s+/);
  const nameMode = opts.nameMode ||
    (clsList.some(cls => SMALL_CARD_NAME_OUTSIDE_CLASSES.includes(cls))
      ? 'outside' : 'plate');
  e.dataset.nameMode = nameMode;
  if (nameMode === 'outside') e.setAttribute('aria-label', c.name || cardId);
  e.innerHTML = cardFaceHtml(cardId, c, { ...opts, nameMode });
  wireCardImages(e);
  if (opts.testid) e.dataset.testid = opts.testid;
  if (opts.onClick) e.addEventListener('click', opts.onClick);
  return e;
}
// 伏せカードは内容・レア度・IDを一切持たない共通裏面のみ。
function cardBackEl(cls = '') {
  const e = el('span', `sb-card-back ${cls}`);
  e.dataset.testid = 'enemy-card-back';
  e.setAttribute('aria-label', '伏せカード');
  const back = cardUiFile('back');
  if (back) {
    const img = imgEl(back, 'sb-card-back-img', '');
    img.draggable = false;
    e.append(img);
  } else e.textContent = '📖';
  return e;
}
function chipsRow(title, items, cls) {
  if (!items.length) return null;
  const row = el('div', 'chips-row');
  row.append(el('span', 'meta', title));
  for (const it of items) {
    const chip = el('span', `chip ${cls}`, it.name);
    if (it.text) chip.title = it.text;
    row.append(chip);
  }
  return row;
}
function runEffectsPanel() {
  const fx = runEffects();
  const panel = el('section', 'panel effects-panel');
  const hp = runHp(), maxHp = runMaxHp();
  const head = el('div', 'leader-row');
  head.append(el('span', 'leader', `🧳 ${leaderName(pick(run, ['leaderId'], profLeaderId()))}`));
  if (hp !== null) head.append(el('span', 'hp', `♥ ${Math.max(hp, 0)}${maxHp ? ` / ${maxHp}` : ''}`));
  head.append(el('span', 'meta', `金貨 ${profGold()}・${MATERIAL_NAME} ${profMaterials()}・法則「${lawName(pick(run, ['lawId'], profLawId()))}」`));
  panel.append(head);
  for (const [t, items, cls] of [['祝福', fx.blessings, 'blessing'], ['呪い', fx.curses, 'curse'], ['一時強化', fx.tempBuffs, 'temp']]) {
    const row = chipsRow(t, items, cls);
    if (row) panel.append(row);
  }
  if (!fx.blessings.length && !fx.curses.length && !fx.tempBuffs.length)
    panel.append(el('div', 'meta', 'ラン効果：なし'));
  return panel;
}

// ---------- 境界駅 ----------
// ---------- 境界駅（主要メニュー） ----------
// 駅背景は仮素材（CSSグラデーション）。背景と施設ヒット領域は分離しており、
// 正式背景が届いたら .station-hub の背景だけを差し替えられる。
// 施設対応（正式背景1672x941の座標系。SVG viewBoxで統一し解像度によらず一致）
// 左上本棚=時空の記憶書庫 / 右上歯車=修復工房 / 左下ソファ=休憩室 / 右下窓口=切符売り場
// 中央左客車=デッキ編成 / 中央右機関車=発着場（客車と機関車は別領域・重なりなし）
const FACILITIES = [
  ['library', '時空の記憶書庫', '70,365 130,262 262,238 352,302 362,562 72,562', 215, 400],
  ['workshop', '修復工房', '1338,365 1422,262 1542,242 1618,322 1618,558 1338,558', 1480, 400],
  ['restroom', '旅人の休憩室', '78,645 162,578 302,578 348,645 348,848 78,848', 212, 700],
  ['tickets', '切符売り場', '1308,645 1402,572 1545,572 1605,645 1605,858 1308,858', 1455, 700],
  ['carriage', '客車（デッキ編成）', '390,452 432,412 798,412 830,452 830,606 390,606', 610, 505],
  ['train', '発着場（出発）', '846,452 902,412 1092,402 1182,432 1252,502 1256,606 846,606', 1050, 505],
  // Phase 09 切符ポスト: 切符売り場（x1308〜）の左隣・境界列車（y〜606）右下。
  // 既存施設ポリゴンと重ならない。本体画像は別レイヤー（stationStageEl）。
  ['ticketpost', '切符ポスト', '1052,668 1246,668 1246,892 1052,892', 1149, 922],
];
function stationStageEl() {
  const stage = el('div', 'station-stage');
  stage.dataset.testid = 'station-stage';
  const img = imgEl(assetFile('bg.boundary-station'), 'station-bg', '境界駅');
  img.dataset.testid = 'station-bg';
  stage.append(img);
  // ホーム演出（A案 CSS/Canvas＋B案 透過素材。表示専用、判定SVGより下のレイヤー。
  // 画面遷移時は render() が stop() し、タイマー/rAF/残留DOMを残さない）
  stationFxHandle?.stop();
  stationFxHandle = createStationFx(fxSpeed);
  stage.append(stationFxHandle.el);
  // Phase 09 切符ポスト本体（採用済み駅背景は改変せず別レイヤー配置。
  // クリック判定は下のSVGポリゴンが担い、画像は判定を妨げない）
  const postImg = imgEl(ticketPostFile('facility.ticket-post'),
    'station-ticket-post', '切符ポスト');
  postImg.dataset.testid = 'station-ticket-post';
  stage.append(postImg);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1672 941');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.classList.add('station-svg');
  for (const [id, label, points, lx, ly] of FACILITIES) {
    const g = document.createElementNS(NS, 'g');
    g.classList.add('facility-area');
    if (facility === id) g.classList.add('selected');
    g.dataset.testid = `facility-${id}`;
    g.dataset.facility = id;
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', label);
    const poly = document.createElementNS(NS, 'polygon');
    poly.setAttribute('points', points);
    poly.classList.add('facility-poly');
    const text = document.createElementNS(NS, 'text');
    text.setAttribute('x', lx); text.setAttribute('y', ly);
    text.setAttribute('text-anchor', 'middle');
    text.classList.add('facility-label');
    text.textContent = label;
    g.append(poly, text);
    const go = () => {
      g.classList.add('flash');
      const move = () => {
        if (!g.isConnected || screen !== 'station') return;
        if (id === 'train' && tutorialActive() && tut().stage === 'station') {
          // Phase 09.1: 列車乗車口（客車デッキ編成とは分離）→行き先選択
          const res = commitTutorial('チュートリアル乗車', () => {
            tutorialSetStage('destination');
          }, { kind: 'stop' });
          if (res.ok) { screen = 'tutorial-destination'; render(); }
          return;
        }
        if (id === 'train') { enterWorldSelect(); return; }
        if (id === 'carriage') deckRoomState = null; // 入室時は選択画面
        if (id === 'ticketpost') ensureQuestState('select');
        facility = id; trackEvent('facility_enter', { facility_id: id }); render();
      };
      // 編成室に未保存変更がある場合は保存/破棄確認を挟む
      if (facility === 'carriage' && id !== 'carriage' && deckRoomDirty()) {
        deckRoomGuard(move);
        return;
      }
      setTimeout(move, 180);
    };
    g.addEventListener('click', go);
    g.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); }
    });
    svg.append(g);
  }
  stage.append(svg);
  // 境界駅の大時計クリックでイベントCGギャラリー（逆回転演出は維持）
  const clockBtn = el('button', 'station-clock-btn');
  clockBtn.dataset.testid = 'station-clock-gallery';
  clockBtn.setAttribute('aria-label', '大時計（イベントCGギャラリー）');
  clockBtn.title = 'イベントCGギャラリー';
  clockBtn.addEventListener('click', () => {
    galleryState = { characterId: 'doll-girl', viewCgId: null };
    render();
  });
  stage.append(clockBtn);
  return stage;
}
function resourcesRow() {
  const res = el('div', 'leader-row resources');
  res.dataset.testid = 'resources';
  const unlockedCards = profUnlockedCards();
  const collectible = CARDS.filter(c => !isTokenCard(c, c.cardId)).length;
  res.append(el('span', '', `🪙 金貨 ${profGold()}`),
             el('span', '', `🧩 ${MATERIAL_NAME} ${profMaterials()}`),
             el('span', '', `✨ ${MEMORY_NAME} ${profMemory()}`),
             el('span', '', `🃏 所持カード ${unlockedCards.size} / ${collectible}種`),
             el('span', '', `🎟 回想の切符 ${profile?.skip?.tickets ?? 0}枚`),
             el('span', 'meta',
               `${leaderName(profLeaderId())} Lv${leaderLevelOf(profile, profLeaderId())}` +
               `（法則：${lawName(profLawId())}）`));
  return res;
}
function renderStation(root) {
  // Phase 03.3G: 施設画面の独立化。施設入室中は駅画面を追加表示せず、
  // 施設画面だけを単一画面として表示する（戻るは各施設左下＋Esc）。
  if (facility && facility !== 'train') {
    const panelWrap = el('div', 'station-panel facility-screen');
    panelWrap.dataset.facility = facility;
    root.append(panelWrap);
    if (facility === 'library') renderLibrary(panelWrap);
    else if (facility === 'workshop') renderWorkshop(panelWrap);
    else if (facility === 'restroom') renderRestRoom(panelWrap);
    else if (facility === 'carriage') renderCarriage(panelWrap);
    else if (facility === 'tickets') renderTickets(panelWrap);
    else if (facility === 'ticketpost') renderTicketPost(panelWrap);
    return;
  }
  const hero = el('section', 'panel hero station-hub');
  hero.dataset.testid = 'station-hub';
  hero.append(resourcesRow());
  if (saveStatus) hero.append(el('div', 'meta save-status', saveStatus));
  hero.append(stationStageEl());
  root.append(hero);
  renderSaveDebug(root);
}
function backToStationBtn() {
  return btn('境界駅へ戻る', 'back-station', () => { facility = null; screen = 'station'; render(); window.scrollTo({ top: 0 }); }, 'small');
}
// ---------- 時空航路室（Phase 03.1 世界選択） ----------
// 駅機関車→航路室→出発。駅の大時計演出は航路室への入室時に一度だけ再生し、
// 実際の出発では列車が航路上を移動する演出に一本化する（二重にしない）。
let enteringWorld = false;
function enterWorldSelect() {
  if (enteringWorld || screen !== 'station') return;
  const fxMs = stationFxHandle?.departFx?.() ?? 0;
  const go = () => {
    enteringWorld = false;
    worldEntrySeq++; worldInitialApplied = new Set();
    facility = 'train'; screen = 'world'; trackEvent('facility_enter', { facility_id: 'route-room' }); render();
    window.scrollTo({ top: 0 });
  };
  if (fxMs > 0) {
    enteringWorld = true;
    document.querySelector('[data-testid="station-stage"]')
      ?.scrollIntoView({ block: 'start' });
    setTimeout(go, fxMs);
  } else go();
}
function worldFxMs(kind) {
  if (fxSpeed === 'skip') return 0;
  const def = WORLD_SELECT_DEFS[kind];
  return fxSpeed === 'short' ? def.shortDurationMs : def.durationMs;
}
function renderWorldSelect(root) {
  const still = fxSpeed === 'skip';
  const section = el('section', 'panel world-room');
  section.dataset.testid = 'world-room';
  section.append(resourcesRow());
  const stage = el('div', 'world-stage' + (still ? ' fx-still' : ''));
  stage.dataset.testid = 'world-select';
  stage.dataset.fxMode = still ? 'still' : fxSpeed;
  const bg = imgEl(assetFile('bg.route-room'), 'world-bg', '時空航路室');
  bg.dataset.testid = 'world-bg';
  stage.append(bg);

  // 左の大きな窓（クリップ内側だけに島・航路・星を描く）
  const win = el('div', 'world-window');
  win.dataset.testid = 'world-window';
  const wd = WORLD_SELECT_DEFS.window;
  Object.assign(win.style, { left: `${wd.left}%`, top: `${wd.top}%`,
    width: `${wd.width}%`, height: `${wd.height}%` });
  const starLayer = el('div', 'world-stars');
  const starCount = fxSpeed === 'short'
    ? WORLD_SELECT_DEFS.stars.shortCount : WORLD_SELECT_DEFS.stars.count;
  for (let i = 0; i < starCount; i++) {
    const st = el('span', 'world-star');
    // 決定的な疑似配置（乱数・セーブに影響しない表示専用）
    st.style.left = `${(i * 37.7 + 11) % 97}%`;
    st.style.top = `${(i * 23.3 + 7) % 92}%`;
    st.style.animationDelay = `${(i % 9) * 0.37}s`;
    st.style.animationDuration = `${2.4 + (i % 5) * 0.55}s`;
    starLayer.append(st);
  }
  win.append(starLayer);
  const NS = 'http://www.w3.org/2000/svg';
  const routeSvg = document.createElementNS(NS, 'svg');
  routeSvg.setAttribute('viewBox', '0 0 100 100');
  routeSvg.setAttribute('preserveAspectRatio', 'none');
  routeSvg.classList.add('world-route');
  const pts = WORLD_SELECT_DEFS.routePoints.map(p => p.join(',')).join(' ');
  for (const cls of ['world-route-base', 'world-route-light']) {
    const line = document.createElementNS(NS, 'polyline');
    line.setAttribute('points', pts);
    line.classList.add(cls);
    routeSvg.append(line);
  }
  win.append(routeSvg);
  const islands = el('div', 'world-islands');
  islands.dataset.testid = 'world-islands';
  win.append(islands);
  const train = imgEl(worldSelectFile('icon.train'), 'world-train', '列車');
  train.dataset.testid = 'world-train';
  win.append(train);
  stage.append(win);
  // ランタンの光の揺らぎ（左壁・右掲示板下のランタン位置）
  for (const [lx, ly] of [[3.6, 25], [93.5, 72]]) {
    const glow = el('div', 'world-lantern-glow');
    glow.style.left = `${lx}%`; glow.style.top = `${ly}%`;
    stage.append(glow);
  }

  // 右の情報掲示板
  const board = el('div', 'world-board');
  board.dataset.testid = 'world-board';
  const bd = WORLD_SELECT_DEFS.board;
  Object.assign(board.style, { left: `${bd.left}%`, top: `${bd.top}%`,
    width: `${bd.width}%`, height: `${bd.height}%` });
  const tabs = el('div', 'world-tabs');
  const tabInfo = btn('国の情報', 'world-tab-info', () => { worldTab = 'info'; refreshBoard(); }, 'world-tab');
  const tabRewards = btn('報酬', 'world-tab-rewards', () => { worldTab = 'rewards'; refreshBoard(); }, 'world-tab');
  tabs.append(tabInfo, tabRewards);
  const boardBody = el('div', 'world-board-body');
  boardBody.dataset.testid = 'world-board-body';
  board.append(tabs, boardBody);
  stage.append(board);

  // 手前のテーブル: 戻る／ランクダイヤル／切符／出発
  const table = el('div', 'world-table');
  const backBtn = btn('← 境界駅へ戻る', 'back-station', () => {
    facility = null; screen = 'station'; render(); window.scrollTo({ top: 0 });
  }, 'world-back');
  const rankPrev = btn('◀', 'rank-prev', () => setRank(worldRank - 1), 'world-rank-btn');
  rankPrev.setAttribute('aria-label', '前の世界ランク');
  const rankNext = btn('▶', 'rank-next', () => setRank(worldRank + 1), 'world-rank-btn');
  rankNext.setAttribute('aria-label', '次の世界ランク');
  const dialWrap = el('div', 'world-dial-wrap');
  const dial = btn('', 'rank-dial', () => {
    const max = Math.max(...WORLD_RANKS.map(r => r.rank));
    setRank(worldRank >= max ? Math.min(...WORLD_RANKS.map(r => r.rank)) : worldRank + 1);
  }, 'world-dial');
  dial.setAttribute('aria-label', '世界ランク切替ダイヤル');
  dial.append(imgEl(worldSelectFile('ui.rank_dial'), 'world-dial-img', 'ランク切替ダイヤル'));
  const needle = el('span', 'world-dial-needle');
  needle.dataset.testid = 'rank-needle';
  const ruby = el('span', 'world-dial-ruby');
  dial.append(needle, ruby);
  const rankLabel = el('div', 'world-rank-label');
  rankLabel.dataset.testid = 'world-rank-label';
  dialWrap.append(dial, rankLabel);
  // Phase 39 難易度切符カルーセル: 常に最大2枚表示、左右矢印・
  // キーボード左右キー・横スワイプで移動。選択中は発光枠。
  const carousel = el('div', 'world-ticket-carousel');
  carousel.dataset.testid = 'ticket-carousel';
  const ticketPrev = btn('‹', 'difficulty-prev', () => moveTickets(-1),
    'world-ticket-arrow');
  ticketPrev.setAttribute('aria-label', '前の難易度切符');
  const ticketNext = btn('›', 'difficulty-next', () => moveTickets(1),
    'world-ticket-arrow');
  ticketNext.setAttribute('aria-label', '次の難易度切符');
  const tickets = el('div', 'world-tickets');
  tickets.dataset.testid = 'ticket';
  tickets.tabIndex = 0;
  tickets.setAttribute('aria-label', '難易度切符（左右キーで移動）');
  const ticketBtns = {};
  for (const diff of DIFFICULTIES) {
    const b = btn('', `difficulty-${diff.difficultyId}`, () => {
      const country = selectedCountry();
      if (!country?.playable) return;
      chooseDifficulty(country.countryId, diff.difficultyId);
    }, `world-ticket ticket-${diff.difficultyId}`);
    b.dataset.testid = `difficulty-${diff.difficultyId}`;
    b.dataset.difficultyId = diff.difficultyId;
    b.append(imgEl(worldSelectFile(`ticket.${diff.difficultyId}`),
      'world-ticket-img', `${diff.name}乗車切符`));
    const text = el('span', 'world-ticket-text');
    text.dataset.testid = `ticket-text-${diff.difficultyId}`;
    const badge = el('span', 'world-ticket-new', 'NEW');
    badge.dataset.testid = `ticket-new-${diff.difficultyId}`;
    badge.hidden = true;
    b.append(text, badge);
    ticketBtns[diff.difficultyId] = { b, text, badge };
    tickets.append(b);
  }
  carousel.append(ticketPrev, tickets, ticketNext);
  tickets.addEventListener('keydown', ev => {
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    ev.preventDefault(); ev.stopPropagation();
    moveTickets(ev.key === 'ArrowRight' ? 1 : -1, true);
  });
  let ticketSwipeX = null;
  tickets.addEventListener('pointerdown', ev => { ticketSwipeX = ev.clientX; });
  tickets.addEventListener('pointerup', ev => {
    if (ticketSwipeX === null) return;
    const dx = ev.clientX - ticketSwipeX; ticketSwipeX = null;
    if (Math.abs(dx) > 40) moveTickets(dx < 0 ? 1 : -1);
  });
  const lastDep = lastDepartureOf(profile);
  const departBtn = btn(
    '通常攻略' + (lastDep?.controlMode === 'manual' ? '（前回）' : ''),
    'depart', () => depart(), 'world-depart primary');
  departBtn.title = 'この切符で出発する';
  departBtn.dataset.lastMode = lastDep?.controlMode || '';
  const skipBtn = btn('回想の旅', 'skip-open', () => {
    const country = selectedCountry();
    if (!countryDepartable(country)) return;
    skipState = { mode: 'setup', countryId: country.countryId,
      difficulty: routeDifficulty, leaderId: profLeaderId(),
      runCount: 1, result: null, busy: false };
    screen = 'skip'; render(); window.scrollTo({ top: 0 });
  }, 'world-depart world-skip');
  // Phase 06.3: 攻略方式3ボタンは掲示板から分離し、下部テーブル上に横並び。
  const autoBtn = btn(
    'オート攻略' + (lastDep?.controlMode === 'auto' ? '（前回）' : ''),
    'auto-open', () => {
    const country = selectedCountry();
    if (!countryDepartable(country)) return;
    // 前回オート出発時のリーダー・設定を初期値として復元
    const dep = lastDepartureOf(profile);
    const leaderId = dep?.controlMode === 'auto' &&
        profile.unlockedLeaders?.includes(dep.leaderId)
      ? dep.leaderId : profLeaderId();
    autoState = { mode: 'setup', countryId: country.countryId,
      difficulty: routeDifficulty, leaderId,
      settings: normalizeAutoSettings(
        dep?.controlMode === 'auto' ? dep.settings
          : profile?.auto?.settings || {}) };
    screen = 'auto'; render(); window.scrollTo({ top: 0 });
  }, 'world-depart world-auto');
  autoBtn.dataset.lastMode = lastDep?.controlMode || '';
  const departStack = el('div', 'world-depart-stack');
  departStack.dataset.testid = 'world-depart-row';
  departStack.append(departBtn, autoBtn, skipBtn);
  table.append(backBtn, rankPrev, dialWrap, rankNext, carousel, departStack);
  stage.append(table);
  section.append(stage);
  root.append(section);
  renderSaveDebug(root);

  const selectedCountry = () =>
    worldSlotsForRank(COUNTRIES, worldRank,
      WORLD_RANKS.find(r => r.rank === worldRank)?.maxWorlds ?? 5)
      .find(c => c.countryId === selectedWorldId) || null;
  // Phase 39: 攻略状況ごとの初期表示を入室・国切替時に1回だけ適用
  function applyInitialTickets(countryId) {
    if (!countryId || worldInitialApplied.has(countryId)) return;
    worldInitialApplied.add(countryId);
    ensureDifficultyProgress(profile);
    const init = initialTicketWindow(profile, countryId);
    const st = profile.difficultyProgress[countryId];
    if (st) { st.windowStart = init.windowStart; st.selected = init.selected; }
    routeDifficulty = init.selected;
  }
  function persistDifficultySelection(countryId) {
    // 変更復元型: 保存失敗時は選択を復元し、成功演出・遷移はしない
    const res = commitSave('難易度選択', () => {}, { kind: 'restore' });
    if (!res.ok) notice = '難易度選択を保存できませんでした。';
    return res.ok;
  }
  function chooseDifficulty(countryId, difficultyId) {
    const status = difficultyStatus(profile, countryId, difficultyId);
    if (!status?.appeared) return;
    selectDifficulty(profile, countryId, difficultyId);
    routeDifficulty = difficultyId;
    if (status.state === 'preparing')
      notice = `${status.name}は準備中です。${status.description}`;
    else if (status.state === 'locked')
      notice = `${status.name}は未解放です。${status.unlockText}。`;
    persistDifficultySelection(countryId);
    refreshBoard(); refreshTickets(); renderMessage();
  }
  function moveTickets(dir, focusSelected = false) {
    const country = selectedCountry();
    if (!country?.playable) return;
    const visible = visibleDifficultyIds(profile, country.countryId);
    const cur = visible.indexOf(routeDifficulty);
    const nextId = visible[Math.min(visible.length - 1,
      Math.max(0, cur + dir))];
    if (nextId && nextId !== routeDifficulty) {
      chooseDifficulty(country.countryId, nextId);
    } else if (moveTicketWindow(profile, country.countryId, dir)) {
      routeDifficulty =
        profile.difficultyProgress[country.countryId].selected;
      persistDifficultySelection(country.countryId);
      refreshBoard(); refreshTickets();
    }
    tickets.classList.remove('slide-left', 'slide-right');
    if (!still) {
      void tickets.offsetWidth;
      tickets.classList.add(dir > 0 ? 'slide-left' : 'slide-right');
    }
    if (focusSelected)
      ticketBtns[routeDifficulty]?.b.focus();
  }
  // Phase 39 新難易度出現演出: pendingは初回クリア報酬と共に保存済み。
  // 約2秒のCSSアニメーション後に消費を保存し、二重実行しない。
  // 演出省略（fx=skip）時はアニメーションなしでNEW・解放条件のみ表示。
  function maybePlayDifficultyFx(countryId) {
    if (!countryId) return;
    const pending = pendingDifficultyFx(profile, countryId);
    if (!pending || difficultyFxShown.has(pending.processId)) return;
    difficultyFxShown.add(pending.processId);
    const st = profile.difficultyProgress[countryId];
    const visible = visibleDifficultyIds(profile, countryId);
    const idx = visible.indexOf(pending.difficultyId);
    if (st && idx >= 0) {
      st.windowStart = Math.min(idx, Math.max(0, visible.length - 2));
      st.selected = pending.difficultyId;
      routeDifficulty = pending.difficultyId;
    }
    stage.dataset.difficultyFx = pending.difficultyId;
    stage.classList.add('difficulty-appear', `appear-${pending.difficultyId}`);
    refreshBoard(); refreshTickets();
    if (still) return; // 省略設定: NEW表示を残し、選択時に消費
    const ms = fxSpeed === 'short' ? 1000 : 2000;
    if (difficultyFxTimer) clearTimeout(difficultyFxTimer);
    difficultyFxTimer = setTimeout(() => {
      difficultyFxTimer = null;
      stage.classList.remove('difficulty-appear',
        `appear-${pending.difficultyId}`);
      delete stage.dataset.difficultyFx;
      // 消費は共通保存基盤経由。失敗時はpendingを復元し次回再試行
      // （同一セッションでは shown 済みのため再演出しない）。
      commitSave('新難易度出現', () => {
        consumePendingDifficultyFx(profile, countryId, pending.processId);
      }, { kind: 'restore', processId: pending.processId });
      if (screen === 'world') { refreshBoard(); refreshTickets(); }
    }, ms);
  }
  function refreshIslands(dir = 0) {
    islands.innerHTML = '';
    islands.classList.remove('slide-left', 'slide-right');
    if (dir && !still) {
      void islands.offsetWidth; // アニメーション再始動
      islands.classList.add(dir > 0 ? 'slide-left' : 'slide-right');
      starLayer.classList.remove('flow-left', 'flow-right');
      void starLayer.offsetWidth;
      starLayer.classList.add(dir > 0 ? 'flow-left' : 'flow-right');
    }
    const slots = worldSlotsForRank(COUNTRIES, worldRank,
      WORLD_RANKS.find(r => r.rank === worldRank)?.maxWorlds ?? 5);
    slots.forEach((country, i) => {
      const pos = WORLD_SELECT_DEFS.slots[i];
      const unlock = countryUnlockOf(country);
      const b = btn('', `route-${country.countryId}`, () => {
        selectedWorldId = country.countryId;
        if (country.playable) applyInitialTickets(country.countryId);
        if (unlock.unlocked) routeCountry = country.countryId;
        else notice = country.playable
          ? `${country.name}は未解放です。${unlock.unlockText}。`
          : `${country.name}は未解放・未公開のため出発できません。`;
        refreshIslands(); refreshBoard(); refreshTickets(); renderMessage();
        if (country.playable) maybePlayDifficultyFx(country.countryId);
      }, 'world-island' + (selectedWorldId === country.countryId ? ' selected' : '') +
        (unlock.unlocked ? '' : ' locked'));
      b.dataset.countryId = country.countryId;
      b.dataset.unlocked = unlock.unlocked ? '1' : '0';
      Object.assign(b.style, { left: `${pos.x}%`, top: `${pos.y}%`, width: `${pos.w}%` });
      b.style.animationDelay = `${i * 0.7}s`;
      b.append(imgEl(worldSelectFile(country.assetId || 'world.locked'),
        'world-island-img', country.name));
      b.append(el('span', 'world-island-name',
        unlock.unlocked ? country.name : `🔒 ${country.name}`));
      islands.append(b);
    });
    needle.style.transform = `rotate(${dialAngleForRank(worldRank)}deg)`;
    needle.dataset.angle = String(dialAngleForRank(worldRank));
    rankLabel.textContent =
      WORLD_RANKS.find(r => r.rank === worldRank)?.label || `Rank ${worldRank}`;
    stage.dataset.selectedSlot = String(Math.max(0,
      slots.findIndex(c => c.countryId === selectedWorldId)));
    rankPrev.disabled = worldRank <= Math.min(...WORLD_RANKS.map(r => r.rank));
    rankNext.disabled = worldRank >= Math.max(...WORLD_RANKS.map(r => r.rank));
  }
  function refreshBoard() {
    tabInfo.classList.toggle('selected', worldTab === 'info');
    tabRewards.classList.toggle('selected', worldTab === 'rewards');
    const country = selectedCountry();
    boardBody.innerHTML = '';
    if (!country || !country.playable) {
      boardBody.append(el('h4', '', '🔒 未公開の国'),
        el('p', '', 'この国の情報は未公開です。'),
        el('p', 'meta', '国数・解放条件は後続の企画で決定します。出発はできません。'));
      return;
    }
    const unlock = countryUnlockOf(country);
    if (!unlock.unlocked) {
      const h = el('h4', '', `🔒 ${country.name}（未解放）`);
      h.dataset.testid = 'world-locked-title';
      const cond = el('p', 'world-unlock-condition',
        `解放条件：${unlock.unlockText}`);
      cond.dataset.testid = 'world-unlock-condition';
      boardBody.append(h, el('p', 'world-country-desc', country.description),
        cond, el('p', 'meta', '解放されるまで通常攻略・オート攻略・回想の旅は開始できません。'));
      return;
    }
    const stats = countryStats(profile, country.countryId, 'normal');
    if (worldTab === 'info') {
      boardBody.append(el('h4', '', country.name),
        el('p', 'world-country-desc', country.description));
      const feat = el('p', 'world-feature');
      feat.append(el('span', 'world-feature-label', '戦術的特徴'));
      for (const kw of String(country.feature || '').split('・').filter(Boolean))
        feat.append(el('span', 'world-feature-chip', kw));
      boardBody.append(feat);
      // Phase 39 選択中難易度の情報（解放条件は右情報欄に表示）
      const ds = difficultyStatus(profile, country.countryId, routeDifficulty);
      if (ds) {
        const box = el('div', 'world-difficulty-info');
        box.dataset.testid = 'world-difficulty-info';
        box.dataset.difficultyId = ds.difficultyId;
        box.dataset.state = ds.state;
        const stateLabel = { challengeable: '挑戦可能', preparing: '準備中',
          locked: '未解放', hidden: '未出現' }[ds.state];
        box.append(
          el('p', 'world-difficulty-title',
            `${ds.isNew ? 'NEW ' : ''}${ds.name}・${country.name}（${stateLabel}）`),
          el('p', 'meta', ds.mode === 'boss'
            ? '戦闘形式：最終ボス直接対決1戦（通常形態・覚醒形態を連続して攻略）'
            : '戦闘形式：既存ルート攻略'),
          el('p', 'meta', `解放条件：${ds.unlockText}`),
          el('p', 'meta', `クリア ${ds.clears}回${ds.firstClear ? '・初回クリア済み' : ''}`),
          el('p', 'meta', ds.description));
        boardBody.append(box);
      }
      // 出発画面は名称と簡潔な紹介のみ。HP・覚醒条件等の詳細はボス前準備画面で確認する
      for (const boss of country.bosses || [])
        boardBody.append(el('p', 'meta world-boss-brief',
          `${boss.role}「${boss.name}」：${boss.brief || ''}`));
      const record = el('p', 'meta world-record',
        `${stats.clears > 0 ? '攻略済み' : '未攻略'}・Normalクリア ${stats.clears}回` +
        `${stats.firstClear ? '（初回クリア済み）' : ''}・強敵勝利 ${stats.eliteWins}回`);
      record.dataset.testid = 'world-record';
      boardBody.append(record);
    } else {
      boardBody.append(el('h4', '', `${country.name}の報酬`));
      for (const line of country.rewards?.firstClear || [])
        boardBody.append(el('p', '', line));
      boardBody.append(
        el('p', '', `入手可能カード：${country.rewards?.cards || '未公開'}`),
        el('p', '', `難易度別報酬：${country.rewards?.byDifficulty || '未公開'}`),
        el('p', '', country.rewards?.outfit || '限定衣装：未公開'));
    }
  }
  function refreshTickets() {
    const country = selectedCountry();
    const visible = country?.playable
      ? visibleDifficultyIds(profile, country.countryId) : ['normal', 'hard'];
    const st = country?.playable
      ? profile.difficultyProgress?.[country.countryId] : null;
    const windowStart = Math.min(st?.windowStart || 0,
      Math.max(0, visible.length - 2));
    const windowIds = visible.slice(windowStart, windowStart + 2);
    tickets.dataset.visible = visible.join(',');
    tickets.dataset.window = windowIds.join(',');
    tickets.dataset.selected = routeDifficulty;
    for (const diff of DIFFICULTIES) {
      const { b, text, badge } = ticketBtns[diff.difficultyId];
      const inWindow = windowIds.includes(diff.difficultyId);
      b.hidden = !inWindow;
      b.classList.toggle('in-window', inWindow);
      const ds = country?.playable
        ? difficultyStatus(profile, country.countryId, diff.difficultyId)
        : null;
      const sub = !ds ? ''
        : ds.state === 'preparing' ? `準備中・クリア ${ds.clears}回`
        : ds.state === 'locked' ? `🔒 ${ds.unlockText}`
        : `クリア ${ds.clears}回${ds.firstClear ? '・初回済み' : '・挑戦可能'}`;
      text.innerHTML = '';
      text.append(el('span', 'world-ticket-diff', diff.name),
        el('span', 'world-ticket-country',
          country?.playable ? country.name : '未公開の国'),
        el('span', 'world-ticket-sub', sub));
      badge.hidden = !ds?.isNew;
      b.dataset.state = ds?.state || 'hidden';
      b.classList.toggle('selected', routeDifficulty === diff.difficultyId);
      b.classList.toggle('locked', ds?.state === 'locked');
      b.classList.toggle('preparing', ds?.state === 'preparing');
      b.setAttribute('aria-pressed',
        routeDifficulty === diff.difficultyId ? 'true' : 'false');
    }
    ticketPrev.disabled = windowStart <= 0 &&
      visible.indexOf(routeDifficulty) <= 0;
    ticketNext.disabled = windowStart >= Math.max(0, visible.length - 2) &&
      visible.indexOf(routeDifficulty) >= visible.length - 1;
    const ds = country?.playable
      ? difficultyStatus(profile, country.countryId, routeDifficulty) : null;
    const canDepart = countryDepartable(country) && !!ds?.canDepart;
    departBtn.disabled = !canDepart || departing;
    departBtn.dataset.canDepart = canDepart ? '1' : '0';
    departBtn.title = ds?.state === 'preparing'
      ? `${ds.name}は準備中のため出発できません`
      : ds?.state === 'locked' ? `${ds.name}は未解放です` : 'この切符で出発する';
    const skipSt = countryDepartable(country)
      ? skipStatus(profile, country.countryId, routeDifficulty, run) : null;
    skipBtn.disabled = !canDepart || departing;
    skipBtn.dataset.unlocked = skipSt?.unlocked ? '1' : '0';
    skipBtn.textContent = skipSt?.unlocked
      ? `回想の旅（切符 ${skipSt.tickets}枚）`
      : `回想の旅（未解放・切符 ${skipSt?.tickets ?? profile?.skip?.tickets ?? 0}枚）`;
    skipBtn.title = skipSt?.reason || '回想の切符でスキップ攻略';
    const autoUnlock = countryDepartable(country)
      ? autoUnlockStatus(profile, country.countryId, routeDifficulty) : null;
    autoBtn.disabled = !canDepart || departing;
    autoBtn.dataset.unlocked = autoUnlock?.unlocked ? '1' : '0';
    autoBtn.textContent = autoUnlock?.unlocked
      ? 'オート攻略' + (lastDepartureOf(profile)?.controlMode === 'auto'
          ? '（前回）' : '')
      : 'オート攻略（未解放）';
    departBtn.textContent = '通常攻略' +
      (lastDepartureOf(profile)?.controlMode === 'manual' ? '（前回）' : '');
    autoBtn.title = autoUnlock?.unlocked
      ? 'AIが冒険を自動攻略します（利用料なし）'
      : '手動1回クリアで解放されます';
  }
  function setRank(next) {
    const clamped = clampWorldRank(next, WORLD_RANKS);
    if (clamped === worldRank) return;
    const dir = clamped > worldRank ? 1 : -1;
    worldRank = clamped;
    const slots = worldSlotsForRank(COUNTRIES, worldRank,
      WORLD_RANKS.find(r => r.rank === worldRank)?.maxWorlds ?? 5);
    selectedWorldId = slots[0].countryId;
    if (slots[0].playable) applyInitialTickets(slots[0].countryId);
    if (countryDepartable(slots[0])) routeCountry = slots[0].countryId;
    refreshIslands(dir); refreshBoard(); refreshTickets();
  }
  // スワイプでランク切替（窓内のみ。島のクリックとは競合しない移動量で判定）
  let swipeX = null;
  win.addEventListener('pointerdown', ev => { swipeX = ev.clientX; });
  win.addEventListener('pointerup', ev => {
    if (swipeX === null) return;
    const dx = ev.clientX - swipeX; swipeX = null;
    if (Math.abs(dx) > 60) setRank(worldRank + (dx < 0 ? 1 : -1));
  });
  {
    const country = selectedCountry();
    if (country?.playable) applyInitialTickets(country.countryId);
  }
  refreshIslands(); refreshBoard(); refreshTickets();
  {
    const country = selectedCountry();
    if (country?.playable) maybePlayDifficultyFx(country.countryId);
  }
}

// ---------- Phase 06 回想の旅（スキップ攻略） ----------
// 確定・保存を演出より前に完了させる。演出は表示専用で、結果は保存済み
// オブジェクトから表示するため、中断・再読み込みで二重付与は起きない。
function skipBackToWorld() {
  if (skipFxTimer) { clearTimeout(skipFxTimer); skipFxTimer = null; }
  skipState = null;
  facility = 'train'; screen = 'world'; render(); window.scrollTo({ top: 0 });
}
function executeSkipFromUi() {
  const st = skipState;
  // 設定画面からの実行と、結果画面からの「同じ回数でもう一度」の両方を受ける。
  // 周回数は st.runCount（直前の実行回数）をそのまま使い、切符不足は
  // executeSkip 側の検証で拒否される（ボタンも無効化する）。
  if (!st || st.busy || !['setup', 'result'].includes(st.mode)) return;
  st.busy = true; render();
  const snapshot = structuredClone(profile);
  let result;
  try {
    result = executeSkip(profile, {
      countryId: st.countryId, difficulty: st.difficulty,
      leaderId: st.leaderId, runCount: st.runCount, activeRun: run,
    });
  } catch (e) {
    st.busy = false;
    notice = `回想の旅を実行できません：${e.message}`;
    render(); return;
  }
  if (!saveCheckpoint('回想の旅')) {
    // 保存失敗時はメモリ側も巻き戻す（切符だけ失われる状態を作らない）
    profile = snapshot;
    st.busy = false;
    notice = '保存に失敗したため、回想の旅を取り消しました。';
    render(); return;
  }
  trackEvent('skip_complete', {
    country_id: result.countryId, difficulty: result.difficulty,
    leader_id: result.leaderId, skip_count: result.runCount,
    tickets_spent: result.ticketsSpent, coins_gained: result.coins,
    fragments_gained: result.fragments, memory_gained: result.memory,
    exp_gained: result.exp, cards_n: result.cardsN, cards_r: result.cardsR,
  }, 'skip:' + result.executionSeq);
  st.result = result;
  st.busy = false;
  const fxMs = fxSpeed === 'skip' ? 0 : fxSpeed === 'short' ? 700 : 1500;
  if (fxMs > 0) {
    st.mode = 'fx'; render();
    skipFxTimer = setTimeout(() => {
      skipFxTimer = null;
      if (skipState === st && st.mode === 'fx') { st.mode = 'result'; render(); }
    }, fxMs);
  } else {
    st.mode = 'result'; render();
  }
}
function renderSkip(root) {
  if (!skipState) {
    skipState = { mode: 'setup', countryId: routeCountry,
      difficulty: routeDifficulty, leaderId: profLeaderId(),
      runCount: 1, result: null, busy: false };
  }
  const st = skipState;
  const section = el('section', 'panel skip-room');
  section.dataset.testid = 'skip-room';
  section.append(resourcesRow());
  const stage = el('div', 'skip-stage' + (fxSpeed === 'skip' ? ' fx-still' : ''));
  stage.dataset.testid = 'skip-stage';
  stage.append(imgEl(assetFile('bg.route-room'), 'skip-bg', '時空航路室'));
  const panel = el('div', 'skip-panel');
  panel.dataset.testid = 'skip-panel';
  const country = COUNTRIES.find(c => c.countryId === st.countryId);
  const diff = DIFFICULTIES.find(d => d.difficultyId === st.difficulty);
  const head = el('div', 'skip-head');
  head.append(imgEl(worldSelectFile(`ticket.${st.difficulty}`),
    'skip-ticket-icon', '回想の切符（仮素材）'));
  const titleWrap = el('div', 'skip-title-wrap');
  titleWrap.append(el('h2', 'skip-title', '回想の旅'),
    el('div', 'meta', `${country?.name || st.countryId}・${diff?.name || st.difficulty}`));
  head.append(titleWrap);
  panel.append(head);

  if (st.mode === 'fx') {
    const fx = el('div', 'skip-fx');
    fx.dataset.testid = 'skip-fx';
    const book = el('div', 'skip-book');
    for (let i = 0; i < 5; i++) {
      const page = el('span', 'skip-page');
      page.style.animationDelay = `${i * 0.16}s`;
      book.append(page);
    }
    fx.append(book, el('p', 'skip-fx-text', '絵本の記憶を辿っています…'));
    for (let i = 0; i < 24; i++) {
      const star = el('span', 'skip-star', '✦');
      star.style.left = `${(i * 41.3 + 5) % 95}%`;
      star.style.top = `${(i * 29.7 + 8) % 88}%`;
      star.style.animationDelay = `${(i % 8) * 0.14}s`;
      fx.append(star);
    }
    panel.append(fx);
  } else if (st.mode === 'result' && st.result) {
    const r = st.result;
    panel.classList.add('skip-result-panel');
    const body = el('div', 'skip-body skip-result-body');
    body.dataset.testid = 'skip-result';
    // 上段: 国・難易度・周回数＋固定報酬アイコン横並び＋リーダーLv変化
    const summary = el('div', 'skip-result-summary');
    summary.dataset.testid = 'skip-result-summary';
    summary.append(el('div', 'skip-result-route',
      `${country?.name || r.countryId}・${diff?.name || r.difficulty}・${r.runCount}周`));
    const rewardRow = el('div', 'skip-reward-row');
    const rewardItem = (icon, label, value, testid, note = '') => {
      const item = el('div', 'skip-reward-item');
      item.dataset.testid = testid;
      item.append(el('span', 'skip-reward-icon', icon),
        el('span', 'skip-reward-label', label),
        el('b', 'skip-reward-value', value));
      if (note) item.append(el('span', 'skip-reward-note', note));
      return item;
    };
    rewardRow.append(
      rewardItem('🪙', '金貨', `+${r.coins}`, 'skip-reward-coins'),
      rewardItem('🧩', MATERIAL_NAME, `+${r.fragments}`, 'skip-reward-fragments',
        r.convertedFragments
          ? `固定+${r.baseFragments}／変換+${r.convertedFragments}` : ''),
      rewardItem('✨', MEMORY_NAME, `+${r.memory}`, 'skip-reward-memory'),
      rewardItem('⭐', 'リーダーEXP', `+${r.exp}`, 'skip-reward-exp'));
    summary.append(rewardRow);
    const lvLine = el('div', 'skip-result-leader',
      `${leaderName(r.leaderId)} Lv${r.leaderLevelBefore} → Lv${r.leaderLevelAfter}` +
      (r.leaderLevelAfter > r.leaderLevelBefore ? '（レベルアップ）' : ''));
    lvLine.dataset.testid = 'skip-result-leader';
    summary.append(lvLine);
    body.append(summary);
    // 中央: 獲得カード画像（同種集約・枚数はカード下・NEW・上限変換区別）
    body.append(el('h3', 'skip-subhead', '獲得カード'));
    if (!r.cards.length) {
      const none = el('p', 'skip-no-cards', '獲得カードなし');
      none.dataset.testid = 'skip-no-cards';
      body.append(none);
    } else {
      const agg = new Map();
      for (const c of r.cards) {
        const a = agg.get(c.cardId) ||
          { count: 0, converted: 0, materials: 0, isNew: false };
        a.count++; a.isNew ||= c.isNew;
        if (c.converted) { a.converted++; a.materials += c.materials; }
        agg.set(c.cardId, a);
      }
      const grid = el('div', 'skip-result-cards');
      grid.dataset.testid = 'skip-result-cards';
      for (const [cardId, a] of agg) {
        const cell = el('button', 'skip-result-card' +
          (st.detailCardId === cardId ? ' selected' : ''));
        cell.type = 'button';
        cell.dataset.testid = 'skip-result-card';
        cell.dataset.cardId = cardId;
        cell.setAttribute('aria-label',
          `${cardName(cardId)} ×${a.count} 詳細を表示`);
        const cardWrap = el('span', 'skip-result-card-art');
        cardWrap.append(cardEl(cardId, { cls: 'mini' }));
        if (a.isNew) {
          const mark = el('span', 'skip-new-mark', 'NEW');
          mark.dataset.testid = 'skip-new-mark';
          cardWrap.append(mark);
        }
        cell.append(cardWrap);
        const count = el('span', 'skip-card-count', `×${a.count}`);
        count.dataset.testid = 'skip-card-count';
        cell.append(count);
        if (a.converted) {
          const note = el('span', 'skip-converted-note',
            `上限変換 ${a.converted}枚 → ${MATERIAL_NAME}+${a.materials}`);
          note.dataset.testid = 'skip-converted-note';
          cell.append(note);
        }
        cell.addEventListener('click', () => {
          st.detailCardId = st.detailCardId === cardId ? null : cardId;
          render();
        });
        grid.append(cell);
      }
      body.append(grid);
      if (st.detailCardId && agg.has(st.detailCardId)) {
        const cardId = st.detailCardId;
        const def = resolvedDef(cardId);
        const detail = el('div', 'skip-card-detail');
        detail.dataset.testid = 'skip-card-detail';
        detail.append(cardEl(cardId, { cls: 'mini' }));
        const info = el('div', 'skip-card-detail-info');
        info.append(
          el('b', '', `${def?.name || cardName(cardId)}（${def?.rarity || ''}・${factionLabel(def)}）`),
          el('p', '', def?.text || '効果なし'),
          el('span', 'meta', `所持 ${ownedOf(cardId)} / 3枚`));
        detail.append(info);
        body.append(detail);
      }
    }
    panel.append(body);
    // 下段: 消費・残り切符＋戻る／同じ回数でもう一度
    const foot = el('div', 'skip-result-foot');
    const ticketLine = el('div', 'skip-ticket-line');
    const spent = el('span', '', `🎟 消費 ${r.ticketsSpent}枚`);
    spent.dataset.testid = 'skip-tickets-spent';
    const remaining = el('span', '', `残り ${r.ticketsRemaining}枚`);
    remaining.dataset.testid = 'skip-tickets-remaining';
    ticketLine.append(spent, remaining);
    foot.append(ticketLine);
    const actions = el('div', 'skip-actions');
    const againBtn = btn(`同じ回数でもう一度（${r.runCount}周）`,
      'skip-again', () => { st.detailCardId = null; executeSkipFromUi(); },
      'skip-btn skip-btn-primary');
    againBtn.disabled = st.busy || r.ticketsRemaining < r.ticketsSpent;
    if (againBtn.disabled && !st.busy)
      againBtn.title = '回想の切符が不足しています';
    actions.append(
      btn('戻る', 'skip-back', skipBackToWorld, 'skip-btn'), againBtn);
    foot.append(actions);
    panel.append(foot);
  } else {
    const status = skipStatus(profile, st.countryId, st.difficulty, run);
    const base = skipBaseReward(st.difficulty) ||
      { coins: 0, fragments: 0, memory: 0, exp: 0 };
    const need = (status.ticketCostPerRun || 0) * st.runCount;
    const body = el('div', 'skip-body');
    body.dataset.testid = 'skip-setup';
    const row = (k, v, testid) => {
      const r = el('div', 'skip-row');
      r.append(el('span', 'skip-row-key', k));
      const val = el('span', 'skip-row-val', v);
      if (testid) val.dataset.testid = testid;
      r.append(val); return r;
    };
    body.append(
      row('対象国', country?.name || st.countryId),
      row('難易度', diff?.name || st.difficulty),
      row('回想の切符の所持数', `${status.tickets}枚`, 'skip-tickets'),
      row('必要切符数', `${need}枚`, 'skip-need'),
      row('消費後の所持数', status.tickets >= need
        ? `${status.tickets - need}枚`
        : `0枚（${need - status.tickets}枚不足）`, 'skip-after'),
      row('獲得予定の固定育成報酬',
        `金貨 +${base.coins * st.runCount}／${MATERIAL_NAME} +${base.fragments * st.runCount}` +
        `／${MEMORY_NAME} +${base.memory * st.runCount}／EXP +${base.exp * st.runCount}`,
        'skip-fixed-reward'),
      row('カード抽選（1周ごと）',
        `N ${SKIP_CONFIG.cardDraw.rarity.N}%／R ${SKIP_CONFIG.cardDraw.rarity.R}%` +
        `／なし ${SKIP_CONFIG.cardDraw.rarity.none}%（SR・UR・限定カードは出ません）`));
    body.append(el('h3', 'skip-subhead', '育成対象リーダー'));
    const leaderRow = el('div', 'skip-choice-row');
    for (const leader of leaderEntries()
        .filter(l => profile.unlockedLeaders.includes(l._id))) {
      const b = btn(`${leader.name} Lv${leaderLevelOf(profile, leader._id)}`,
        `skip-leader-${leader._id}`, () => { st.leaderId = leader._id; render(); },
        'skip-choice' + (st.leaderId === leader._id ? ' selected' : ''));
      leaderRow.append(b);
    }
    body.append(leaderRow);
    body.append(el('h3', 'skip-subhead', '周回数'));
    const countRow = el('div', 'skip-choice-row');
    for (const n of SKIP_CONFIG.runCountOptions) {
      countRow.append(btn(`${n}周`, `skip-count-${n}`,
        () => { st.runCount = n; render(); },
        'skip-choice' + (st.runCount === n ? ' selected' : '')));
    }
    body.append(countRow);
    const insufficient = status.tickets < need;
    if (!status.unlocked || status.activeRunBlocked)
      body.append(el('p', 'skip-reason', status.reason));
    else if (insufficient)
      body.append(el('p', 'skip-reason',
        `回想の切符が${need - status.tickets}枚不足しています。`));
    panel.append(body);
    const actions = el('div', 'skip-actions');
    const execBtn = btn('回想の旅を実行する', 'skip-execute',
      executeSkipFromUi, 'skip-btn skip-btn-primary');
    execBtn.disabled = st.busy || !status.unlocked ||
      status.activeRunBlocked || insufficient;
    actions.append(
      btn('戻る', 'skip-back', skipBackToWorld, 'skip-btn'), execBtn);
    panel.append(actions);
  }
  stage.append(panel);
  section.append(stage);
  root.append(section);
  renderSaveDebug(root);
}


// ---------- Phase 06.1 オート攻略 ----------
// 既存画面フローを駆動するコントローラ。別エンジン・不可視ランナーは作らず、
// 手動と同一の状態・保存・報酬確定経路を通すため、双方向切替が可能。
// 周回管理はセッション内のみ保持し、再読み込みでは勝手に再開しない。
let autoTimer = null, autoGeneration = 0, autoActing = false;
let autoConfirmArm = false;

function autoSettingsOf() {
  return normalizeAutoSettings(run?.control?.settings || profile?.auto?.settings || {});
}
// Phase 16: ボスまで完全オート。自動停止を全OFFにして共通保存基盤
// （変更復元型）で保存する。敗北時設定・方針・速度・周回数は保持する。
// 保存失敗時は profile/run を退避状態へ復元し、成功表示を出さない。
function applyFullAutoPreset({ draftSettings = null, resume = false } = {}) {
  const prevDraftStops = draftSettings
    ? { ...normalizeAutoSettings(draftSettings).autoStops } : null;
  const prevSession = autoSession ? {
    settings: structuredClone(autoSession.settings),
    autoStoppedNodeId: autoSession.autoStoppedNodeId,
    bypassAutoStopNodeId: autoSession.bypassAutoStopNodeId,
    paused: autoSession.paused, stopped: autoSession.stopped,
  } : null;
  const committed = commitSave('ボスまで完全オート設定', () => {
    if (profile?.auto)
      profile.auto.settings = fullAutoSettings(profile.auto.settings);
    if (draftSettings) {
      const full = fullAutoSettings(draftSettings);
      draftSettings.autoStops = { ...full.autoStops };
    }
    if (run?.control)
      run.control.settings = fullAutoSettings(run.control.settings);
    if (autoSession) {
      autoSession.settings = fullAutoSettings(autoSession.settings);
      if (resume) {
        if (autoSession.autoStoppedNodeId)
          autoSession.bypassAutoStopNodeId = autoSession.autoStoppedNodeId;
        autoSession.autoStoppedNodeId = null;
        autoSession.paused = false;
        autoSession.stopped = false;
      }
    }
    if (resume && run?.control) run.control.mode = 'auto';
  });
  if (!committed.ok) {
    if (draftSettings && prevDraftStops)
      draftSettings.autoStops = prevDraftStops;
    if (autoSession && prevSession) Object.assign(autoSession, prevSession);
    notice = '保存に失敗したため、自動停止設定は変更されていません。';
    render();
    return false;
  }
  notice = '自動停止を全OFFにしました。ボスまで完全オートで進みます。';
  if (resume && run?.control?.mode === 'auto') {
    applyAutoFx();
    render();
    scheduleAutoStep(0);
  } else {
    render();
  }
  return true;
}
function autoUnlockedNow() {
  if (!profile) return false;
  return autoUnlockStatus(profile, run?.country || routeCountry,
    run?.difficulty || routeDifficulty).unlocked;
}
function autoDriving() {
  return !!(autoSession && !autoSession.paused && !autoSession.stopped &&
    run?.control?.mode === 'auto') ||
    !!(questSession?.autoDriving && screen === 'battle');
}
function autoClassLabel() {
  if (!run?.control) return '手動';
  const cls = runControlClass(run);
  return cls === 'manual' ? '完全手動' : cls === 'auto' ? '完全オート' : '手動・オート併用';
}
function cancelAutoTimer() {
  if (autoTimer !== null) { clearTimeout(autoTimer); autoTimer = null; }
  autoGeneration++;
}
function applyAutoFx() {
  fxSpeed = autoSpeedTiming(autoSettingsOf().speed).fxMode;
  animationManager.setMode(fxSpeed);
}
function restoreManualFx() {
  fxSpeed = manualFxSpeed;
  animationManager.setMode(fxSpeed);
}
function ensureAutoSession(fromDepart = false) {
  if (!autoSession || autoSession.stopped) {
    const settings = autoSettingsOf();
    autoSession = {
      total: fromDepart ? settings.runCount : 1,
      current: 1, settings, results: [], paused: false, stopped: false,
      fromDepart, seedBase: run?.seed ?? Math.floor(Math.random() * 2 ** 31),
      leaderId: run?.leaderId || profLeaderId(),
      lawId: run?.lawId ?? selectedDeckLawId(profile, run?.leaderId || profLeaderId()),
      country: run?.country || routeCountry,
      difficulty: run?.difficulty || routeDifficulty,
      autoStoppedNodeId: null, bypassAutoStopNodeId: null,
      newCardStoppedKey: null, resultRecordedSeed: null,
      battleActions: 0, battleNodeId: null, pendingNodeId: null,
    };
  }
  return autoSession;
}
function setAutoManual({ markManual = false, noticeText = '' } = {}) {
  cancelAutoTimer();
  if (run?.control) {
    run.control.mode = 'manual';
    if (markManual) markRunManual(run);
  }
  if (autoSession) autoSession.paused = false;
  restoreManualFx();
  if (noticeText) notice = noticeText;
}
function toggleAuto() {
  if (!run || battleCtx?.debug) return;
  const control = ensureRunControl(run);
  if (control.mode === 'auto') {
    setAutoManual({ markManual: true,
      noticeText: '手動操作に戻しました（オート使用履歴は保持されます）。' });
    saveCheckpoint('オート解除');
    render();
    return;
  }
  if (!autoUnlockedNow()) {
    notice = 'オート攻略は、対象の国・難易度を手動で1回クリアすると解放されます。';
    renderMessage();
    return;
  }
  if (!control.usedAuto && !autoConfirmArm) {
    autoConfirmArm = true;
    notice = 'オートを使うと、この冒険では回想の切符・初回クリア報酬・星座収集の'
      + '完全手動条件を満たさなくなります。もう一度AUTOを押すと開始します。';
    render();
    return;
  }
  autoConfirmArm = false;
  // Phase 57: 保存失敗時は開始せず変更復元型で戻す（進行停止）
  const beforeControl = structuredClone(control);
  const session = ensureAutoSession(false);
  const beforeSession = { paused: session.paused, stopped: session.stopped,
    autoStoppedNodeId: session.autoStoppedNodeId,
    bypassAutoStopNodeId: session.bypassAutoStopNodeId };
  session.paused = false; session.stopped = false;
  if (session.autoStoppedNodeId)
    session.bypassAutoStopNodeId = session.autoStoppedNodeId;
  session.autoStoppedNodeId = null;
  control.settings = normalizeAutoSettings(session.settings);
  control.mode = 'auto';
  markRunAutoUsed(run, battleCtx?.node?.id || null);
  selection = null;
  if (!saveCheckpoint('オート開始')) {
    run.control = beforeControl;
    Object.assign(session, beforeSession, { paused: true });
    cancelAutoTimer(); restoreManualFx();
    pendingSaveFailure = { reason: 'オート開始',
      continuation: () => { autoConfirmArm = true; toggleAuto(); },
      conflict: !!saveConflictFlag };
    notice = '保存できないためオート攻略を開始しませんでした。';
    render();
    return;
  }
  applyAutoFx();
  notice = 'オート攻略を開始しました。';
  render();
  scheduleAutoStep(0);
}
function pauseAuto() {
  if (!autoSession) return;
  autoSession.paused = true;
  cancelAutoTimer();
  notice = 'オート攻略を一時停止しました。';
  render();
}
function resumeAuto() {
  if (!autoSession || !run) return;
  if (run.control?.mode !== 'auto') { toggleAuto(); return; }
  autoSession.paused = false; autoSession.stopped = false;
  if (!saveCheckpoint('オート再開')) {
    autoSession.paused = true; cancelAutoTimer();
    pendingSaveFailure = { reason: 'オート再開',
      continuation: () => resumeAuto(), conflict: !!saveConflictFlag };
    notice = '保存できないためオート攻略を再開しませんでした。';
    render(); return;
  }
  applyAutoFx();
  notice = 'オート攻略を再開しました。';
  render();
  scheduleAutoStep(0);
}
function endAutoSession() {
  if (run?.control?.mode === 'auto')
    setAutoManual({ markManual: true });
  else cancelAutoTimer();
  if (autoSession) { autoSession.stopped = true; autoSession.paused = false; }
  notice = 'オート攻略を終了しました（冒険は手動で続けられます）。';
  saveCheckpoint('オート終了');
  render();
}
function autoStatusText() {
  if (!run?.control) return '手動操作中';
  if (autoSession?.autoStoppedNodeId && run.settled?.[autoSession.autoStoppedNodeId] &&
      screen === 'map')
    autoSession.autoStoppedNodeId = null;
  if (autoSession?.paused) return 'AUTO一時停止中';
  if (autoSession?.autoStoppedNodeId) return '自動停止中（手動操作可）';
  if (run.control.mode === 'auto') return 'AUTO攻略中';
  return '手動操作中';
}
function autoBarEl(extraCls = '') {
  const bar = el('div', 'auto-bar' + (extraCls ? ' ' + extraCls : ''));
  bar.dataset.testid = 'auto-bar';
  if (!run || battleCtx?.debug) { bar.hidden = true; return bar; }
  const control = ensureRunControl(run);
  const status = el('span', 'auto-status', autoStatusText());
  status.dataset.testid = 'auto-status';
  bar.append(status);
  const cls = el('span', 'auto-class', autoClassLabel());
  cls.dataset.testid = 'auto-class';
  bar.append(cls);
  // Phase 16: 自動停止状態を常時表示し、停止設定が残っていれば
  // その場でボスまで完全オートへ切り替えられるようにする。
  const stopSummary = autoStopSummary(autoSettingsOf());
  const stopStatus = el('span', 'auto-stop-status', stopSummary.label);
  stopStatus.dataset.testid = 'auto-stop-status';
  bar.append(stopStatus);
  if (!stopSummary.fullAuto && control.usedAuto)
    bar.append(btn('ボスまで完全オート', 'auto-full-preset-bar',
      () => applyFullAutoPreset({ resume: true }), 'auto-btn auto-full-preset'));
  if (autoSession && autoSession.total > 1) {
    const prog = el('span', 'auto-progress',
      `${autoSession.current}/${autoSession.total}周`);
    prog.dataset.testid = 'auto-progress';
    bar.append(prog);
  }
  const toggle = btn(
    control.mode === 'auto' ? 'AUTO OFF'
      : autoConfirmArm && !control.usedAuto ? 'AUTO ON（再クリックで確定）' : 'AUTO ON',
    'auto-toggle', toggleAuto,
    'auto-btn' + (control.mode === 'auto' ? ' is-on' : ''));
  toggle.disabled = control.mode !== 'auto' && !autoUnlockedNow();
  toggle.title = toggle.disabled
    ? '手動1回クリアで解放されます' : '手動・オート切替';
  bar.append(toggle);
  if (autoSession && (control.mode === 'auto' || autoSession.paused)) {
    bar.append(autoSession.paused
      ? btn('再開', 'auto-resume', resumeAuto, 'auto-btn')
      : btn('一時停止', 'auto-pause', pauseAuto, 'auto-btn'));
    bar.append(btn('終了', 'auto-end', endAutoSession, 'auto-btn'));
  }
  const speedSel = document.createElement('select');
  speedSel.dataset.testid = 'auto-speed';
  speedSel.className = 'auto-speed';
  speedSel.setAttribute('aria-label', 'オート演出速度');
  for (const speed of AUTO_SPEEDS) {
    const o = document.createElement('option');
    o.value = speed; o.textContent = AUTO_SPEED_LABELS[speed];
    if (autoSettingsOf().speed === speed) o.selected = true;
    speedSel.append(o);
  }
  speedSel.addEventListener('change', () => {
    const settings = { ...autoSettingsOf(), speed: speedSel.value };
    if (run?.control) run.control.settings = normalizeAutoSettings(settings);
    if (autoSession) autoSession.settings = normalizeAutoSettings(settings);
    if (profile?.auto) profile.auto.settings = normalizeAutoSettings(settings);
    if (control.mode === 'auto') applyAutoFx();
    saveCheckpoint('オート速度変更', { minor: true });
    render();
    if (autoDriving()) scheduleAutoStep(0);
  });
  bar.append(speedSel);
  if (autoSession?.results?.length)
    bar.append(btn('まとめ', 'auto-summary-open', () => {
      if (autoDriving()) { autoSession.paused = true; cancelAutoTimer(); }
      autoState = { mode: 'summary', returnScreen: screen };
      screen = 'auto'; render();
    }, 'auto-btn'));
  return bar;
}

function autoBackToWorld() {
  autoState = null;
  facility = 'train'; screen = 'world'; render(); window.scrollTo({ top: 0 });
}
function startAutoFromSetup() {
  const st = autoState;
  if (!st || run?.status === 'active') return;
  const unlock = autoUnlockStatus(profile, st.countryId, st.difficulty);
  if (!unlock.unlocked) {
    notice = 'オート攻略は手動1回クリアで解放されます。'; renderMessage(); return;
  }
  if (st.leaderId !== profLeaderId()) {
    try { selectProfileLeader(profile, st.leaderId); }
    catch (e) { notice = `リーダーを選択できません：${e.message}`; renderMessage(); return; }
  }
  profile.auto.settings = normalizeAutoSettings(st.settings);
  routeCountry = st.countryId; routeDifficulty = st.difficulty;
  autoSession = null;
  const session = ensureAutoSession(true);
  session.settings = normalizeAutoSettings(st.settings);
  session.total = session.settings.runCount;
  session.leaderId = st.leaderId;
  session.lawId = selectedDeckLawId(profile, session.leaderId);
  session.country = st.countryId; session.difficulty = st.difficulty;
  session.seedBase = Math.floor(Math.random() * 2 ** 31);
  autoState = null;
  departNow(`${session.seedBase}:0`, {
    controlMode: 'auto', autoSettings: session.settings,
    leaderId: session.leaderId, lawId: session.lawId,
    country: session.country, difficulty: session.difficulty,
  });
  if (run?.control?.mode === 'auto') scheduleAutoStep(0);
  else autoSession = null;
}
function renderAuto(root) {
  if (!autoState) autoState = { mode: 'setup', countryId: routeCountry,
    difficulty: routeDifficulty, leaderId: profLeaderId(),
    settings: normalizeAutoSettings(profile?.auto?.settings || {}) };
  const st = autoState;
  const section = el('section', 'panel skip-room auto-room');
  section.dataset.testid = 'auto-room';
  section.append(resourcesRow());
  const stage = el('div', 'skip-stage');
  stage.dataset.testid = 'auto-stage';
  stage.append(imgEl(assetFile('bg.route-room'), 'skip-bg', '時空航路室'));
  const panel = el('div', 'skip-panel auto-panel');
  panel.dataset.testid = 'auto-panel';
  const head = el('div', 'skip-head');
  const titleWrap = el('div', 'skip-title-wrap');
  titleWrap.append(el('h2', 'skip-title',
    st.mode === 'summary' ? 'オート攻略まとめ' : 'オート攻略'));
  head.append(titleWrap);
  panel.append(head);
  const body = el('div', 'skip-body');
  body.dataset.testid = st.mode === 'summary' ? 'auto-summary' : 'auto-setup';
  const row = (k, v, testid) => {
    const r = el('div', 'skip-row');
    r.append(el('span', 'skip-row-key', k));
    const val = el('span', 'skip-row-val', v);
    if (testid) val.dataset.testid = testid;
    r.append(val); return r;
  };
  if (st.mode === 'summary') {
    const results = autoSession?.results || [];
    const totals = results.reduce((a, r) => ({
      coins: a.coins + r.earned.coins, fragments: a.fragments + r.earned.fragments,
      memory: a.memory + r.earned.memory, exp: a.exp + r.earned.exp,
      cardsN: a.cardsN + r.cardsN, cardsR: a.cardsR + r.cardsR,
      clears: a.clears + (r.cleared ? 1 : 0),
    }), { coins: 0, fragments: 0, memory: 0, exp: 0, cardsN: 0, cardsR: 0, clears: 0 });
    body.append(
      row('完了周回', `${results.length}周（クリア ${totals.clears}回）`, 'auto-summary-runs'),
      row('金貨', `+${totals.coins}`),
      row(MATERIAL_NAME, `+${totals.fragments}`),
      row(MEMORY_NAME, `+${totals.memory}`),
      row('リーダーEXP', `+${totals.exp}`),
      row('入手カード', `N ${totals.cardsN}枚／R ${totals.cardsR}枚（SR・UR・限定なし）`));
    results.forEach((r, i) => {
      body.append(row(`${i + 1}周目`,
        `${r.cleared ? 'クリア' : r.returnReason === 'retreat' ? '撤退' : '敗北'}` +
        `・${r.adventureClass === 'auto' ? '完全オート' : r.adventureClass === 'mixed' ? '併用' : '完全手動'}` +
        `・金貨+${r.earned.coins}・${MATERIAL_NAME}+${r.earned.fragments}`));
    });
    if (!results.length)
      body.append(el('p', 'meta', '完了した周回はまだありません。'));
    panel.append(body);
    const actions = el('div', 'skip-actions');
    // Phase 06.5 オート終了後も開始時の条件で再挑戦できる
    if (!run) {
      const dep = lastDepartureOf(profile);
      if (dep?.controlMode === 'auto')
        actions.append(btn('再挑戦する（オート）', 'retry', () => {
          autoState = { mode: 'setup', countryId: dep.country,
            difficulty: dep.difficulty, leaderId: dep.leaderId,
            settings: normalizeAutoSettings(dep.settings || {}) };
          startAutoFromSetup();
        }, 'skip-btn'));
    }
    const backLabel = run ? '冒険に戻る' : '境界駅へ戻る';
    actions.append(btn(backLabel, 'auto-summary-back', () => {
      const target = st.returnScreen;
      autoState = null;
      if (run && target && target !== 'auto') { screen = target; render(); }
      else if (run?.status === 'active') { screen = 'map'; render(); }
      else if (run) { screen = 'result'; render(); }
      else { screen = 'station'; render(); }
    }, 'skip-btn skip-btn-primary'));
    panel.append(actions);
  } else {
    const settings = st.settings;
    const country = COUNTRIES.find(c => c.countryId === st.countryId);
    const diff = DIFFICULTIES.find(d => d.difficultyId === st.difficulty);
    const unlock = autoUnlockStatus(profile, st.countryId, st.difficulty);
    const deck = getSelectedSavedDeck(profile, st.leaderId);
    body.append(
      row('対象国', country?.name || st.countryId),
      row('難易度', diff?.name || st.difficulty),
      row('使用デッキ', deck ? `${deck.name}（25枚）` : '未設定', 'auto-deck-name'),
      row('報酬制限',
        '金貨・欠片・EXPは通常同量／カードはN・Rのみ（SR・UR・限定・星座・切符なし）'));
    const choiceRow = (label, options, current, onPick, testidPrefix) => {
      body.append(el('h3', 'skip-subhead', label));
      const r = el('div', 'skip-choice-row');
      for (const [value, text] of options)
        r.append(btn(text, `${testidPrefix}-${value}`,
          () => { onPick(value); render(); },
          'skip-choice' + (current === value ? ' selected' : '')));
      body.append(r);
    };
    choiceRow('リーダー',
      leaderEntries().filter(l => profile.unlockedLeaders.includes(l._id))
        .map(l => [l._id, `${l.name} Lv${leaderLevelOf(profile, l._id)}`]),
      st.leaderId, v => { st.leaderId = v; }, 'auto-leader');
    choiceRow('攻略方針', AUTO_POLICIES.map(p => [p, AUTO_POLICY_LABELS[p]]),
      settings.policy, v => { settings.policy = v; }, 'auto-policy');
    choiceRow('演出速度', AUTO_SPEEDS.map(s => [s, AUTO_SPEED_LABELS[s]]),
      settings.speed, v => { settings.speed = v; }, 'auto-speed-choice');
    choiceRow('周回数', AUTO_RUN_COUNT_OPTIONS.map(n => [n, `${n}周`]),
      settings.runCount, v => { settings.runCount = v; }, 'auto-count');
    choiceRow('敗北時', [[true, '停止する'], [false, '続行する']],
      settings.stopOnDefeat, v => { settings.stopOnDefeat = v; }, 'auto-stop-defeat');
    body.append(el('h3', 'skip-subhead', '自動停止設定'));
    const stopRow = el('div', 'skip-choice-row');
    for (const key of AUTO_STOP_KEYS)
      stopRow.append(btn(
        `${settings.autoStops[key] ? '■' : '□'} ${AUTO_STOP_LABELS[key]}`,
        `auto-stop-${key}`,
        () => { settings.autoStops[key] = !settings.autoStops[key]; render(); },
        'skip-choice' + (settings.autoStops[key] ? ' selected' : '')));
    body.append(stopRow);
    if (!unlock.unlocked)
      body.append(el('p', 'skip-reason',
        '未解放：対象の国・難易度を手動で1回クリアすると解放されます。'));
    if (run?.status === 'active')
      body.append(el('p', 'skip-reason', '冒険が進行中のため開始できません。'));
    panel.append(body);
    // Phase 16: 既存セーブで自動停止がONでも、開始ボタンの直上で
    // 状態が一目で分かり、1ボタンで全OFFにして保存できる。
    // パネル内スクロールの下に隠れない常時表示領域に置く。
    // 敗北時設定は保持する。
    const stopSummary = autoStopSummary(settings);
    const presetArea = el('div', 'auto-full-preset-area');
    const stopStatus = el('p', 'skip-reason auto-stop-status-text',
      stopSummary.label +
      '／敗北時は「' + (settings.stopOnDefeat ? '停止する' : '続行する') +
      '」設定のままです。');
    stopStatus.dataset.testid = 'auto-stop-status';
    presetArea.append(stopStatus);
    presetArea.append(btn(
      stopSummary.fullAuto
        ? 'ボスまで完全オート（設定済み）'
        : 'ボスまで完全オート（自動停止を全OFF）',
      'auto-full-preset',
      () => applyFullAutoPreset({ draftSettings: settings }),
      'skip-choice auto-full-preset' + (stopSummary.fullAuto ? ' selected' : '')));
    panel.append(presetArea);
    const actions = el('div', 'skip-actions');
    const startBtn = btn('オート攻略を開始する', 'auto-start',
      startAutoFromSetup, 'skip-btn skip-btn-primary');
    startBtn.disabled = !unlock.unlocked || run?.status === 'active';
    actions.append(btn('戻る', 'auto-back', autoBackToWorld, 'skip-btn'), startBtn);
    panel.append(actions);
  }
  stage.append(panel);
  section.append(stage);
  root.append(section);
  renderSaveDebug(root);
}

function scheduleAutoStep(delay = 0) {
  if (!autoDriving()) return;
  cancelAutoTimer();
  const gen = autoGeneration;
  autoTimer = setTimeout(() => {
    autoTimer = null;
    if (gen !== autoGeneration || !autoDriving()) return;
    autoStep();
  }, Math.max(0, delay));
}
function autoExternalSaveChanged() {
  try {
    const raw = storage.getItem(CHECKPOINT_KEY);
    if (!raw || !lastSavedAt) return false;
    const savedAt = JSON.parse(raw)?.savedAt;
    return !!savedAt && savedAt !== lastSavedAt;
  } catch { return false; }
}
function stopAutoAt(reason, nodeId = null) {
  cancelAutoTimer();
  if (run?.control) run.control.mode = 'manual';
  if (autoSession) autoSession.autoStoppedNodeId = nodeId;
  restoreManualFx();
  notice = `自動停止：${reason}。手動操作できます（AUTO再開も可能です）。`;
  saveCheckpoint('オート自動停止');
  render();
}
function autoStopForNode(node) {
  // Phase 09.2: 明示ONの項目だけ停止。新規設定は全OFFのため
  // 強敵・中ボス・最終ボス（覚醒含む）までオートを維持する。
  return autoStopReasonForNode(node, autoSettingsOf());
}
function autoNewCardStop(cards, key) {
  if (!autoSettingsOf().autoStops.newCard) return false;
  if (!cards?.some(c => c.isNew)) return false;
  if (autoSession?.newCardStoppedKey === key) return false;
  if (autoSession) autoSession.newCardStoppedKey = key;
  stopAutoAt('未入手カードを獲得しました', run?.position || null);
  return true;
}
function recordAutoSessionResult() {
  if (!autoSession || !run) return null;
  if (autoSession.resultRecordedSeed === String(run.seed))
    return autoSession.results[autoSession.results.length - 1] || null;
  const cards = { N: 0, R: 0 };
  for (const entry of run.rewardsLog || []) {
    const rarity = safeCard(entry.cardId)?.rarity;
    if (rarity === 'N' || rarity === 'R') cards[rarity]++;
  }
  const result = {
    seed: run.seed, cleared: run.returnReason === 'cleared',
    returnReason: run.returnReason, adventureClass: runControlClass(run),
    earned: { ...run.earned }, cardsN: cards.N, cardsR: cards.R,
  };
  autoSession.results.push(result);
  autoSession.resultRecordedSeed = String(run.seed);
  if (run.control?.usedAuto)
    trackEvent('auto_complete', {
      country_id: run.country, difficulty: run.difficulty,
      leader_id: run.leaderId, control_mode: result.adventureClass,
      result: result.cleared ? 'clear' : result.returnReason,
      policy: autoSettingsOf().policy, speed: autoSettingsOf().speed,
      coins_gained: run.earned.coins, fragments_gained: run.earned.fragments,
      memory_gained: run.earned.memory, exp_gained: run.earned.exp,
      cards_n: cards.N, cards_r: cards.R,
    }, 'auto:' + run.seed);
  return result;
}
function autoConfirmReward() {
  const r = rewardData;
  if (!saveCheckpoint('報酬確定')) {
    // Phase 06.7: 保存失敗時は報酬候補を保持したままオートを一時停止し、
    // 次マス・次周回へ進まない。再抽選・二重取得はしない。
    if (rewardData) rewardData.saveFailed = true;
    if (autoSession) autoSession.paused = true;
    cancelAutoTimer();
    notice = '報酬の保存に失敗したため、オート攻略を一時停止しました。' +
      '「保存を再試行する」から復旧できます。';
    render();
    return;
  }
  const next = r?.next || 'map';
  rewardData = null;
  if (run && pendingExchangeOffers(run).length) {
    exchangeNext = next; screen = 'exchange'; render();
  } else if (next === 'result') showResultScreen(resultData || { outcome: 'clear' });
  else { screen = 'map'; render(); }
}
function autoStep() {
  if (pendingSaveFailure) { pauseAutoForSave(); return; }
  if (!autoDriving()) return;
  if (autoExternalSaveChanged()) {
    if (autoSession) autoSession.paused = true;
    cancelAutoTimer();
    notice = '別のタブでセーブが更新されたため、オート攻略を一時停止しました。';
    render();
    return;
  }
  const timing = autoSpeedTiming(autoSettingsOf().speed);
  const fast = !!(params.get('autotest') || params.get('fast'));
  const playerDelay = fast ? 0 : timing.playerDelay;
  try {
    autoActing = true;
    if (screen === 'map' && run?.status === 'active') {
      if (mapViewMode === 'overview') { mapViewMode = 'focus'; render(); }
      const node = chooseRouteNode(run, autoSettingsOf());
      if (!node) throw new Error('進めるマスがありません');
      const stopReason = autoStopForNode(node);
      if (stopReason && autoSession.bypassAutoStopNodeId !== node.id) {
        autoActing = false;
        stopAutoAt(stopReason, node.id);
        return;
      }
      autoSession.bypassAutoStopNodeId = null;
      if (autoSession.pendingNodeId !== node.id && timing.mapDelay > 0 && !fast) {
        autoSession.pendingNodeId = node.id;
        mapSelectedNodeId = node.id;
        render();
        autoActing = false;
        scheduleAutoStep(timing.mapDelay);
        return;
      }
      autoSession.pendingNodeId = null;
      mapSelectedNodeId = node.id;
      selectNode(node);
    } else if (screen === 'bossprep' && bossPrepNode) {
      const target = bossPrepNode;
      bossPrepNode = null; deckEdit = null;
      startRunBattle(target);
    } else if (screen === 'battle' && battle) {
      if (battle.phase === 'finished' || battle.winner !== null) {
        autoActing = false;
        scheduleAutoStep(fast ? 30 : 200);
        return;
      }
      if (busy || (battle.phase === 'battle' && battle.current === 1)) {
        autoActing = false;
        scheduleAutoStep(fast ? 30 : Math.max(60, timing.enemyDelay));
        return;
      }
      const side = battle.phase === 'mulligan' ? 0 : battle.current;
      if (side !== 0) { autoActing = false; scheduleAutoStep(100); return; }
      if (autoSession.battleNodeId !== battleCtx?.node?.id) {
        autoSession.battleNodeId = battleCtx?.node?.id || null;
        autoSession.battleActions = 0;
      }
      if (++autoSession.battleActions > AUTO_CONFIG.maxBattleActions)
        throw new Error('戦闘行動数の上限に達しました');
      const legal = battle.legalActions(0);
      const action = autoBattleAgent.choose(
        battle.observation(0), legal, autoSettingsOf());
      if (!action) throw new Error('AIが合法手を選択できませんでした');
      act(action);
    } else if (screen === 'reward') {
      if (autoNewCardStop(rewardData?.cards, `reward:${run?.seed}:${run?.position}`)) {
        autoActing = false;
        return;
      }
      autoConfirmReward();
    } else if (screen === 'exchange') {
      for (const offer of pendingExchangeOffers(run)) {
        applyExchange(profile, run, offer.id, null);
      }
      if (!saveCheckpoint('即時交換スキップ（オート）')) {
        pendingSaveFailure = { reason: '即時交換スキップ（オート）',
          continuation: () => { screen = exchangeNext === 'result' ? 'result' : 'map';
            if (autoSession) { autoSession.paused = false; scheduleAutoStep(0); }
            render(); }, conflict: !!saveConflictFlag };
        pauseAutoForSave(); render(); return;
      }
      if (exchangeNext === 'result') showResultScreen(resultData || { outcome: 'clear' });
      else if (run?.prepNodeId) {
        bossPrepNode = run.map.layers.flat().find(n => n.id === run.prepNodeId) || null;
        screen = bossPrepNode ? 'bossprep' : 'map'; render();
      } else { screen = 'map'; render(); }
    } else if (screen === 'event') {
      if (eventResult) {
        if (autoNewCardStop(eventResult.reward?.cards,
            `event:${run?.seed}:${run?.position}`)) {
          autoActing = false;
          return;
        }
        eventResult = null; eventState = null;
        if (runFinished() || (runHp() !== null && runHp() <= 0)) {
          resultData = { outcome: 'lose' }; screen = 'result';
        } else screen = 'map';
        render();
      } else {
        pendingTempChoice = null;
        const eventDef = EVENTS.find(e => e.eventId === eventNode?.eventId);
        const choice = chooseEventChoice(profile, run, eventNode, eventDef,
          autoSettingsOf(),
          { buffCandidateIds: availableTempBuffs().map(b => b._id) });
        const applied = applyEvent({ id: choice.choiceId },
          choice.opts.targetCardId || null, choice.opts.buffId || null);
        if (!applied) {
          const leave = eventDef.choices.find(c => ['leave', 'watch'].includes(c.id));
          if (!leave) throw new Error('イベントの代替選択肢がありません');
          applyEvent({ id: leave.id });
        }
        if (!eventResult) throw new Error('イベント結果を確定できませんでした');
      }
    } else if (screen === 'rest' && restNode) {
      const ret = restChoice(profile, run, nodeIdOf(restNode), 'heal');
      captureConstellation(ret);
      notice = ret?.healed ? `HPが${ret.healed}回復しました。` : '回復しました。';
      trackRoute(restNode);
      if (!saveCheckpoint('休憩（回復）')) {
        pendingSaveFailure = { reason: '休憩（回復）',
          continuation: () => { screen = 'map';
            if (autoSession) { autoSession.paused = false; scheduleAutoStep(0); }
            render(); }, conflict: !!saveConflictFlag };
        pauseAutoForSave(); render(); return;
      }
      screen = 'map'; render();
    } else if (screen === 'result' && run) {
      const result = recordAutoSessionResult();
      const more = autoSession.current < autoSession.total;
      const stopByDefeat = autoSettingsOf().stopOnDefeat && !result?.cleared;
      if (more && !stopByDefeat) {
        // Phase 06.7.1 P0: 帰還保存成功後のみ次周回。失敗時は冒険を復元し停止。
        const snap = { profile: structuredClone(profile),
          run: structuredClone(run), resultData, returnedFlag };
        finishReturnSafe();
        run = null; resultData = null; deckEdit = null;
        pendingConstellationComplete = null; pendingStarFx = null;
        if (!saveCheckpoint('帰還（オート周回）')) {
          profile = snap.profile; run = snap.run;
          resultData = snap.resultData; returnedFlag = snap.returnedFlag;
          pendingSaveFailure = { reason: '帰還（オート周回）',
            continuation: () => { if (autoSession) {
              autoSession.paused = false; scheduleAutoStep(0); } },
            conflict: !!saveConflictFlag };
          pauseAutoForSave(); render(); return;
        }
        autoSession.current++;
        autoSession.battleNodeId = null; autoSession.battleActions = 0;
        autoActing = false;
        departNow(`${autoSession.seedBase}:${autoSession.current - 1}`, {
          controlMode: 'auto', autoSettings: autoSession.settings,
          leaderId: autoSession.leaderId, lawId: autoSession.lawId,
          country: autoSession.country, difficulty: autoSession.difficulty,
        });
        if (run?.control?.mode === 'auto') scheduleAutoStep(playerDelay);
        return;
      }
      if (autoSession.fromDepart || autoSession.total > 1) {
        const snap = { profile: structuredClone(profile),
          run: structuredClone(run), resultData, returnedFlag };
        finishReturnSafe();
        run = null; resultData = null; deckEdit = null;
        pendingConstellationComplete = null; pendingStarFx = null;
        if (!saveCheckpoint('帰還（オート終了）')) {
          profile = snap.profile; run = snap.run;
          resultData = snap.resultData; returnedFlag = snap.returnedFlag;
          pendingSaveFailure = { reason: '帰還（オート終了）',
            continuation: () => { if (autoSession) {
              autoSession.paused = false; scheduleAutoStep(0); } },
            conflict: !!saveConflictFlag };
          pauseAutoForSave(); render(); return;
        }
        autoSession.stopped = true;
        restoreManualFx();
        autoState = { mode: 'summary', returnScreen: 'station' };
        screen = 'auto'; render();
        autoActing = false;
        return;
      }
      // 手動冒険から切り替えた単発オートは結果画面で手動帰還する
      setAutoManual({});
      render();
      autoActing = false;
      return;
    } else {
      autoActing = false;
      return;
    }
  } catch (e) {
    autoActing = false;
    setAutoManual({ noticeText: `オート攻略を停止しました：${e.message}` });
    if (autoSession) autoSession.stopped = true;
    saveCheckpoint('オート停止');
    render();
    return;
  }
  autoActing = false;
  scheduleAutoStep(screen === 'battle' ? playerDelay : Math.max(playerDelay, fast ? 0 : 120));
}

// ---------- 時空の記憶書庫（Phase 03.3B コレクション施設） ----------
// 初期画面は中央テーブルの共通見開き絵本のみ。クリックで光と星屑の
// 召喚演出の後、各国の絵本が星空の前へ浮かび上がる。閲覧は共通見開き
// 絵本へ動的UIを重ねる5章構成。図鑑は閲覧・収集管理のみで、強化や
// デッキ編成とは機能を分ける。未入手カードは共通シルエットのみ表示し、
// 名称・レア度・イラスト・効果・入手方法を一切出さない。
let libraryState = null;
let libraryTimers = [];
function resetLibraryState() {
  libraryState = { mode: 'initial', offset: 0, bookId: null,
    chapter: 'world', page: 0, personIndex: 0, selectedCardId: null,
    rewardsOpen: false, completeFxBook: null, pageTurn: 0 };
}
resetLibraryState();
function clearLibraryTimers() {
  for (const t of libraryTimers) clearTimeout(t);
  libraryTimers = [];
}
function libraryFxMs(def) {
  if (fxSpeed === 'skip') return 0;
  return fxSpeed === 'short' ? def.shortDurationMs : def.durationMs;
}
function libraryAfter(ms, fn) {
  if (ms <= 0) { fn(); return; }
  libraryTimers.push(setTimeout(fn, ms));
}
function renderLibrary(root) {
  const still = fxSpeed === 'skip';
  const status = libraryStatus(profile);
  const st = libraryState;
  const section = el('section', 'panel library-room');
  section.dataset.testid = 'library';
  const stage = el('div', 'library-stage' + (still ? ' fx-still' : ''));
  stage.dataset.testid = 'library-stage';
  stage.dataset.mode = st.mode;
  stage.dataset.fxMode = still ? 'still' : fxSpeed;
  const bg = imgEl(assetFile('bg.memory-library'), 'library-bg', '時空の記憶書庫');
  bg.dataset.testid = 'library-bg';
  stage.append(bg);
  // 星空の瞬き・ランタンの揺らぎ（背景描き込みは動かさず追加レイヤー）
  const starLayer = el('div', 'library-stars');
  const starCount = fxSpeed === 'short'
    ? LIBRARY_DEFS.stars.shortCount : LIBRARY_DEFS.stars.count;
  for (let i = 0; i < starCount; i++) {
    const s = el('span', 'library-star');
    s.style.left = `${24 + (i * 29.7) % 52}%`;
    s.style.top = `${8 + (i * 17.3) % 52}%`;
    s.style.animationDelay = `${(i % 9) * 0.41}s`;
    s.style.animationDuration = `${2.6 + (i % 5) * 0.5}s`;
    starLayer.append(s);
  }
  stage.append(starLayer);
  for (const [lx, ly] of [[17.5, 18], [82.5, 18], [15, 44], [85, 44]]) {
    const glow = el('div', 'library-lantern-glow');
    glow.style.left = `${lx}%`; glow.style.top = `${ly}%`;
    stage.append(glow);
  }
  const title = el('div', 'library-title', '時空の記憶書庫');
  title.dataset.testid = 'library-title';
  stage.append(title);
  // 境界駅へ戻るボタンは全画面共通で左下
  const backBtn = btn('← 境界駅へ戻る', 'back-station', () => {
    clearLibraryTimers();
    facility = null; screen = 'station'; render(); window.scrollTo({ top: 0 });
  }, 'library-back-station');
  stage.append(backBtn);

  const bookStatus = id => status.books.find(b => b.bookId === id);
  const coverFile = book => libraryFile(
    book.completeCoverUnlocked && book.completeCoverAssetId
      ? book.completeCoverAssetId : book.coverAssetId);

  function startCompleteFxIfPending() {
    const pending = status.pendingCompleteFx[0];
    if (!pending || st.completeFxBook) return;
    st.completeFxBook = pending;
    render();
    const ms = libraryFxMs(LIBRARY_DEFS.completeFx);
    if (ms > 0) libraryAfter(ms, () => finishCompleteFx());
  }
  function finishCompleteFx() {
    if (profile?.library?.pendingCompleteFx)
      profile.library.pendingCompleteFx =
        profile.library.pendingCompleteFx.filter(id => id !== st.completeFxBook);
    st.completeFxBook = null;
    saveCheckpoint('完全収集表紙解放');
    render();
  }

  if (st.mode === 'initial' || st.mode === 'summoning') {
    // 初期画面: 各国の絵本は表示せず、中央テーブルの見開き絵本のみ
    const shadow = el('div', 'library-open-shadow');
    stage.append(shadow);
    const openBtn = btn('', 'library-open-book', () => {
      if (st.mode !== 'initial') return; // 連打防止
      st.mode = 'summoning';
      render();
      libraryAfter(libraryFxMs(LIBRARY_DEFS.summonFx), () => {
        if (libraryState.mode !== 'summoning') return;
        libraryState.mode = 'select';
        render();
        startCompleteFxIfPending();
      });
    }, 'library-open-book' + (st.mode === 'summoning' ? ' summoning' : ''));
    openBtn.setAttribute('aria-label', '見開き絵本を開いて絵本を召喚する');
    const od = LIBRARY_DEFS.openBook;
    Object.assign(openBtn.style, { left: `${od.left}%`, top: `${od.top}%`,
      width: `${od.width}%` });
    openBtn.append(imgEl(libraryFile('library.open-book'),
      'library-open-book-img', '共通見開き絵本'));
    if (st.mode === 'initial')
      openBtn.append(el('span', 'library-open-hint', '絵本に触れる'));
    stage.append(openBtn);
    if (st.mode === 'summoning') {
      const fx = el('div', 'library-summon-fx');
      fx.dataset.testid = 'library-summon-fx';
      fx.append(imgEl(constellationFile('map.fx.big-star'),
        'library-summon-light', ''));
      fx.append(imgEl(constellationFile('map.fx.stardust'),
        'library-summon-dust', ''));
      for (let i = 0; i < (fxSpeed === 'short'
          ? LIBRARY_DEFS.particles.shortCount : LIBRARY_DEFS.particles.count); i++) {
        const p = el('span', 'library-particle');
        p.style.left = `${38 + (i * 13.7) % 24}%`;
        p.style.top = `${58 + (i * 7.1) % 12}%`;
        p.style.animationDelay = `${(i % 7) * 0.09}s`;
        fx.append(p);
      }
      stage.append(fx);
    }
  } else if (st.mode === 'select' || st.mode === 'opening') {
    const view = visibleBooks(status.books, st.offset);
    st.offset = view.offset;
    const booksWrap = el('div', 'library-books');
    booksWrap.dataset.testid = 'library-books';
    view.visible.forEach((book, i) => {
      const pos = LIBRARY_DEFS.bookSlots[i];
      const b = btn('', `library-book-${book.bookId}`, () => {
        if (st.mode !== 'select' || st.completeFxBook) return;
        if (book.locked) {
          notice = '未解放の絵本です。内容は未公開です。';
          renderMessage();
          return;
        }
        st.bookId = book.bookId;
        st.mode = 'opening';
        render();
        libraryAfter(libraryFxMs(LIBRARY_DEFS.openFx), () => {
          if (libraryState.mode !== 'opening') return;
          libraryState.mode = 'reader';
          libraryState.chapter = 'world';
          libraryState.page = 0;
          libraryState.personIndex = 0;
          libraryState.selectedCardId = null;
          render();
        });
      }, 'library-book' + (book.locked ? ' locked' : '') +
        (book.completeCoverUnlocked ? ' complete' : '') +
        (st.mode === 'opening' && st.bookId === book.bookId ? ' opening' : '') +
        (st.mode === 'opening' && st.bookId !== book.bookId ? ' fading' : ''));
      b.dataset.bookId = book.bookId;
      Object.assign(b.style, { left: `${pos.x}%`, top: `${pos.y}%`,
        width: `${pos.w}%` });
      b.style.animationDelay = `${i * 0.8}s`;
      b.append(imgEl(coverFile(book), 'library-book-img',
        book.locked ? '未解放の絵本' : book.name));
      b.append(el('span', 'library-book-name',
        book.locked ? '🔒 未解放の絵本' : book.name));
      b.append(el('span', 'library-book-progress', book.locked
        ? '未公開'
        : `収集 ${book.count} / ${book.total}種` +
          (book.complete ? '・完全収集' : '')));
      booksWrap.append(b);
    });
    stage.append(booksWrap);
    if (view.canPrev || view.canNext) {
      const prev = btn('◀', 'library-slide-prev', () => {
        st.offset = Math.max(0, st.offset - 1); render();
      }, 'library-slide-btn prev');
      prev.disabled = !view.canPrev;
      prev.setAttribute('aria-label', '前の絵本');
      const next = btn('▶', 'library-slide-next', () => {
        st.offset = Math.min(view.maxOffset, st.offset + 1); render();
      }, 'library-slide-btn next');
      next.disabled = !view.canNext;
      next.setAttribute('aria-label', '次の絵本');
      stage.append(prev, next);
    }
    // テーブル付近: 全体収集状況と報酬確認、絵本選択を閉じる操作
    const summary = el('div', 'library-summary');
    summary.dataset.testid = 'library-summary';
    summary.append(el('span', 'library-summary-text',
      `全体収集 ${status.total.count} / ${status.total.total}種`));
    summary.append(btn('収集報酬', 'library-rewards-toggle', () => {
      st.rewardsOpen = !st.rewardsOpen; render();
    }, 'library-summary-btn'));
    stage.append(summary);
    // 「絵本を閉じる」は大型化して右下へ固定（状態遷移は従来どおり初期画面へ）
    stage.append(btn('絵本を閉じる', 'library-close', () => {
      if (st.mode !== 'select') return;
      st.mode = 'initial'; st.rewardsOpen = false; render();
    }, 'library-summary-btn library-close-btn'));
    if (st.rewardsOpen) stage.append(libraryRewardsPanel(status, st));
    if (st.completeFxBook) {
      const book = bookStatus(st.completeFxBook);
      const fx = el('div', 'library-complete-fx');
      fx.dataset.testid = 'library-complete-fx';
      fx.append(imgEl(constellationFile('map.fx.magic-circle'),
        'library-complete-circle', ''));
      fx.append(imgEl(constellationFile('map.fx.stardust'),
        'library-complete-dust', ''));
      const before = imgEl(libraryFile(book.coverAssetId),
        'library-complete-before', '');
      const after = imgEl(libraryFile(book.completeCoverAssetId),
        'library-complete-after', '完全収集版表紙');
      fx.append(before, after);
      const banner = el('div', 'library-complete-banner');
      banner.append(el('div', 'library-complete-title',
        `✨ ${book.name} 完全収集！`));
      banner.append(el('div', 'meta',
        '限定絵本表紙を解放しました。国限定カード裏面・限定称号・記念装飾は未制作のため権利のみ記録しています。'));
      banner.append(btn('閉じる', 'library-complete-close',
        () => finishCompleteFx(), 'small'));
      fx.append(banner);
      stage.append(fx);
    }
  } else if (st.mode === 'reader') {
    stage.append(libraryReaderEl(status, st, bookStatus(st.bookId)));
  }
  section.append(stage);
  root.append(section);
}

// 収集報酬の確認・受領（未制作報酬は権利の記録のみ、素材は付与しない）
function libraryRewardsPanel(status, st) {
  const panel = el('div', 'library-rewards');
  panel.dataset.testid = 'library-rewards';
  const titleRow = el('div', 'library-rewards-title-row');
  titleRow.append(el('div', 'library-rewards-title', '収集報酬'),
    btn('閉じる', 'library-rewards-close', () => {
      st.rewardsOpen = false; render();
    }, 'small library-rewards-close'));
  panel.append(titleRow);
  const row = (scope, def) => {
    const r = el('div', 'library-reward-row');
    r.append(el('span', 'library-reward-name', def.name));
    if (def.claimed) r.append(el('span', 'meta', '受領済み'));
    else if (def.achieved) {
      const b = btn('受け取る', `library-claim-${scope}-${def.rewardId}`, () => {
        if (b.disabled) return;
        b.disabled = true; // 連打・二重取得防止
        try {
          const before = snapshotProfile();
          // Phase 57: 変更復元型。保存失敗時は受領・成功通知をしない
          const committed = commitSave('収集報酬受領', () =>
            claimLibraryReward(profile, scope, def.rewardId));
          if (!committed.ok) throw committed.error;
          const grant = committed.result;
          grant.cardResults?.forEach(c => trackGrant(c, 'collection'));
          trackResources(before, 'collection');
          notice = '収集報酬を受け取りました（未制作報酬は権利のみ記録）。';
        } catch (e) { notice = `収集報酬を受け取れませんでした：${e.message}`; }
        render();
      }, 'small library-claim-btn');
      r.append(b);
    } else r.append(el('span', 'meta', '未達成'));
    return r;
  };
  for (const book of status.books.filter(b => b.faction && !b.locked)) {
    panel.append(el('div', 'library-rewards-head',
      `${book.name}（${book.count}/${book.total}種）`));
    for (const def of book.rewards) panel.append(row(book.bookId, def));
  }
  panel.append(el('div', 'library-rewards-head',
    `累計収集（${status.total.count}種類）`));
  for (const def of status.total.rewards) panel.append(row('total', def));
  panel.append(el('div', 'meta',
    '報酬の素材量・称号名は未確定のため、仮条件と管理枠のみ実装しています。'));
  return panel;
}

// 閲覧画面（共通見開き絵本＋動的UI、5章）
function libraryReaderEl(status, st, book) {
  const wrap = el('div', 'library-reader');
  wrap.dataset.testid = 'library-reader';
  wrap.dataset.bookId = book.bookId;
  wrap.dataset.chapter = st.chapter;
  const rd = LIBRARY_DEFS.reader;
  Object.assign(wrap.style, { left: `${rd.left}%`, top: `${rd.top}%`,
    width: `${rd.width}%` });
  wrap.append(imgEl(libraryFile('library.open-book'),
    'library-reader-book', '共通見開き絵本'));
  const head = el('div', 'library-reader-head',
    `${book.name} ― ${LIBRARY_CHAPTERS.find(c => c.chapterId === st.chapter)?.name || ''}`);
  wrap.append(head);
  // 章インデックス（絵本側面）
  const index = el('div', 'library-chapter-index');
  for (const ch of LIBRARY_CHAPTERS) {
    const b = btn(ch.name, `library-chapter-${ch.chapterId}`, () => {
      if (st.chapter === ch.chapterId) return;
      st.chapter = ch.chapterId; st.page = 0;
      st.personIndex = 0; st.selectedCardId = null;
      st.pageTurn = 1;
      render();
      libraryAfter(libraryFxMs(LIBRARY_DEFS.pageFx), () => {
        libraryState.pageTurn = 0;
        document.querySelector('.library-pages')
          ?.classList.remove('turning');
      });
    }, 'library-chapter-btn' + (st.chapter === ch.chapterId ? ' selected' : ''));
    index.append(b);
  }
  wrap.append(index);
  const pages = el('div', 'library-pages' + (st.pageTurn ? ' turning' : ''));
  pages.dataset.testid = 'library-pages';
  const left = el('div', 'library-page left');
  const right = el('div', 'library-page right');
  const ld = LIBRARY_DEFS.pageLeft, rdd = LIBRARY_DEFS.pageRight;
  Object.assign(left.style, { left: `${ld.left}%`, top: `${ld.top}%`,
    width: `${ld.width}%`, height: `${ld.height}%` });
  Object.assign(right.style, { left: `${rdd.left}%`, top: `${rdd.top}%`,
    width: `${rdd.width}%`, height: `${rdd.height}%` });
  pages.append(left, right);
  wrap.append(pages);
  // 閲覧→絵本選択に戻る操作（境界駅へ戻るとは別）
  const backSelect = btn('絵本選択へ戻る', 'library-back-select', () => {
    st.mode = 'select'; st.selectedCardId = null; render();
  }, 'library-back-select');
  wrap.append(backSelect);

  const unlocked = profUnlockedCards();
  if (st.chapter === 'world') {
    // 世界の記憶: 飛び出す絵本（浮遊島・施設を別レイヤーで立体配置）
    const scene = el('div', 'library-world-scene');
    if (book.countryId) {
      const country = COUNTRIES.find(c => c.countryId === book.countryId);
      scene.append(imgEl(worldSelectFile(country?.assetId || 'world.toy'),
        'library-world-island', `${book.name}の浮遊島`));
      const facRow = el('div', 'library-world-facilities');
      const facIds = book.countryId === 'magic'
        ? ['map.facility.magic-town', 'map.facility.magic-lab',
           'map.facility.magic-spring', 'map.facility.magic-palace']
        : ['map.facility.town', 'map.facility.shop',
           'map.facility.garden', 'map.facility.castle'];
      for (const fid of facIds) {
        facRow.append(imgEl(constellationFile(fid),
          'library-world-facility', ''));
      }
      scene.append(facRow);
    } else {
      const portrait = characterAssetFile('traveler');
      if (portrait) scene.append(imgEl(portrait,
        'library-world-portrait', '絵本の旅人'));
      scene.append(imgEl(libraryFile(book.coverAssetId),
        'library-world-cover', book.name));
    }
    left.append(scene);
    right.append(el('h4', 'library-page-title', book.name),
      el('p', 'library-page-text', book.description),
      el('p', 'library-page-text', `特徴：${book.feature}`),
      el('p', 'library-page-text',
        `カード収集：${book.count} / ${book.total}種`));
    if (book.countryId) {
      const stats = countryStats(profile, book.countryId, 'normal');
      const country = COUNTRIES.find(c => c.countryId === book.countryId);
      right.append(el('p', 'library-page-text',
        `攻略状況：Normalクリア ${stats.clears}回` +
        `${stats.firstClear ? '（初回クリア済み）' : ''}／強敵勝利 ${stats.eliteWins}回`));
      for (const boss of country?.bosses || [])
        right.append(el('p', 'library-page-text meta',
          `${boss.role}「${boss.name}」：${boss.text}`));
    } else {
      right.append(el('p', 'library-page-text meta',
        '無属性カードは初期デッキの基盤です。'));
    }
  } else if (st.chapter === 'cards') {
    // 魔法のカード: 見開き8枚。未入手は共通シルエットのみ（情報非公開）
    const targets = collectionTargetCards(book.bookId);
    const spread = spreadPage(targets, st.page);
    st.page = spread.page;
    const fillPage = (pageEl, cards) => {
      const grid = el('div', 'library-card-grid');
      for (const card of cards) {
        if (unlocked.has(card.cardId)) {
          const wrapCard = el('div', 'library-card-item');
          wrapCard.dataset.testid = 'library-card';
          wrapCard.dataset.cardId = card.cardId;
          const c = cardEl(card.cardId, {
            cls: 'library-card-face', level: profCardLevel(card.cardId),
            onClick: () => { st.selectedCardId = card.cardId; render(); },
          });
          c.tabIndex = 0;
          c.setAttribute('role', 'button');
          c.setAttribute('aria-label', `${card.name}の詳細`);
          c.addEventListener('keydown', ev => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault(); st.selectedCardId = card.cardId; render();
            }
          });
          wrapCard.append(c);
          wrapCard.append(el('div', 'library-card-meta',
            `Lv${profCardLevel(card.cardId)}・所持×${ownedOf(card.cardId)}`));
          grid.append(wrapCard);
        } else {
          // C案: 共通シルエットのみ。ID・名称・レア度等はDOMにも出さない
          const sil = el('div', 'library-card-item locked');
          sil.dataset.testid = 'library-card-locked';
          sil.setAttribute('aria-label', '未入手カード');
          const shape = el('div', 'library-card-silhouette');
          shape.append(el('span', 'library-card-silhouette-mark', '？'));
          sil.append(shape, el('div', 'library-card-meta', '未入手'));
          grid.append(sil);
        }
      }
      pageEl.append(grid);
    };
    fillPage(left, spread.left);
    fillPage(right, spread.right);
    wrap.append(libraryPageNav(st, spread));
    if (st.selectedCardId && unlocked.has(st.selectedCardId))
      wrap.append(libraryCardDetailEl(st, st.selectedCardId));
  } else if (st.chapter === 'people') {
    const people = LIBRARY_PEOPLE.filter(p => p.bookId === book.bookId);
    const idx = Math.min(Math.max(0, st.personIndex), people.length - 1);
    st.personIndex = idx;
    const person = people[idx];
    const revealed = personRevealed(person, {
      unlockedLeaders: [...profUnlockedLeaders()],
      encounteredEnemies: status.encounteredEnemies,
    });
    const isLeader = person.role === 'リーダー';
    const def = isLeader ? null : enemyById(person.personId);
    const portrait = revealed
      ? (isLeader
          ? outfitAssetFile(profile.selectedOutfit?.[person.personId]) ||
            characterAssetFile(person.personId)
          : characterAssetFile(person.personId))
      : null;
    if (portrait) {
      const img = imgEl(portrait, 'library-person-portrait',
        isLeader ? leaderName(person.personId) : def?.name || '');
      left.append(img);
    } else {
      const sil = el('div', 'library-person-silhouette');
      sil.dataset.testid = 'library-person-locked';
      sil.append(el('span', '', '？'));
      left.append(sil);
    }
    left.append(el('div', 'library-person-role', person.role));
    if (!revealed) {
      right.append(el('h4', 'library-page-title', '？？？'),
        el('p', 'library-page-text',
          isLeader ? '解放すると詳細が記録されます。'
                   : '遭遇すると詳細が記録されます。'));
    } else if (isLeader) {
      const lv = leaderLevelOf(profile, person.personId);
      const leader = resolveLeader(person.personId, lv);
      right.append(el('h4', 'library-page-title',
          `${leader.name}（Lv${lv}）`),
        el('p', 'library-page-text', leader.text),
        el('p', 'library-page-text',
          `最大HP ${leader.maxHp}`),
        el('p', 'library-page-text', `受動：${leader.passive.text}`),
        el('p', 'library-page-text',
          `技能「${leader.active.name}」：${leader.active.text}`));
      const outfits = OUTFITS.filter(o => o.leaderId === person.personId &&
        profile.unlockedOutfits?.includes(o.outfitId));
      right.append(el('p', 'library-page-text',
        `解放済み衣装：${outfits.map(o => o.name).join('、') || 'なし'}`));
    } else {
      right.append(el('h4', 'library-page-title', def?.name || person.personId),
        el('p', 'library-page-text', def?.text || ''),
        el('p', 'library-page-text', `最大HP ${def?.maxHp ?? '?'}`));
      const bossInfo = BOSS_PUBLIC_INFO[person.personId];
      if (bossInfo) {
        right.append(el('p', 'library-page-text', bossInfo.tactics));
        for (const a of bossInfo.abilities)
          right.append(el('p', 'library-page-text meta', a));
      }
    }
    const selector = el('div', 'library-person-selector');
    people.forEach((p, i) => {
      const rev = personRevealed(p, {
        unlockedLeaders: [...profUnlockedLeaders()],
        encounteredEnemies: status.encounteredEnemies,
      });
      const label = rev
        ? (p.role === 'リーダー' ? leaderName(p.personId)
                                  : enemyById(p.personId)?.name || p.personId)
        : '？？？';
      const b = btn(label, `library-person-${i}`, () => {
        st.personIndex = i; render();
      }, 'small library-person-btn' + (i === idx ? ' selected' : ''));
      selector.append(b);
    });
    right.append(selector);
  } else if (st.chapter === 'stars') {
    if (!book.countryId) {
      left.append(el('p', 'library-page-text',
        'この絵本に対応する星座は未制作です。'));
      right.append(el('p', 'library-page-text meta',
        '星座の記録は国の絵本で閲覧できます。'));
    } else {
      // 星の足跡: 恒久収集データを参照する閲覧のみ（移動・報酬獲得不可）。
      // Phase 37: 魔法の国は提供星座画像を見開き全面へ拡大し、
      // その上にルート（3-3-1-3-1の地点・接続）を重ねる。
      const def = constellationDef(book.countryId);
      const normal = constellationStatus(profile, book.countryId, 'normal');
      const hard = constellationStatus(profile, book.countryId, 'hard');
      const wide = book.bookId === 'magic';
      const scene = el('div', 'library-stars-scene' + (wide ? ' wide' : ''));
      scene.dataset.testid = 'library-stars';
      scene.dataset.bookId = book.bookId;
      const silFile = book.constellationAssetId
        ? libraryFile(book.constellationAssetId)
        : constellationFile(def.silhouetteAssetId);
      const sil = imgEl(silFile,
        'library-stars-silhouette' + (wide ? ' wide' : ''), def.name);
      sil.dataset.testid = 'library-stars-silhouette';
      scene.append(sil);
      const NS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 100 100');
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.classList.add('library-stars-routes');
      svg.dataset.testid = 'library-stars-routes';
      const byId = Object.fromEntries(def.positions.map(p => [p.positionId, p]));
      for (const pos of def.positions) {
        for (const to of pos.links) {
          const a = libraryStarDisplayPos(book.bookId, pos);
          const b = libraryStarDisplayPos(book.bookId, byId[to]);
          const line = document.createElementNS(NS, 'line');
          line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
          line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
          line.classList.add('library-stars-route');
          line.dataset.testid = 'library-stars-route';
          if (normal.collected.includes(pos.positionId) &&
              normal.collected.includes(to))
            line.classList.add('lit');
          svg.append(line);
        }
      }
      scene.append(svg);
      for (const pos of def.positions) {
        if (pos.layer === 0) continue;
        const lit = normal.collected.includes(pos.positionId);
        const star = imgEl(constellationFile(
          lit ? 'map.star.gold' : 'map.star.silver'),
          'library-stars-star' + (lit ? ' lit' : ' dim'), '');
        star.dataset.testid = 'library-star';
        star.dataset.positionId = pos.positionId;
        star.dataset.lit = lit ? '1' : '0';
        const dp = libraryStarDisplayPos(book.bookId, pos);
        Object.assign(star.style, {
          left: `${dp.x}%`, top: `${dp.y}%` });
        const count = normal.counts[pos.positionId];
        star.title = lit
          ? `攻略済み${count ? `（${count}回）` : '（回数未記録）'}`
          : '未攻略';
        scene.append(star);
      }
      const stats = countryStats(profile, book.countryId, 'normal');
      // Phase 42: Hard完成度は実装状態で出し分ける（おもちゃ=1星・
      // 最終ボス直接対決／魔法=準備中）。判定はマスター由来。
      const hardText = hardStarCompletionText(book.countryId, hard);
      const info = wide ? el('div', 'library-stars-info-wide') : right;
      if (wide) info.dataset.testid = 'library-stars-info';
      info.append(el('h4', 'library-page-title', def.name),
        el('p', 'library-page-text',
          `Normal完成度：${normal.count} / ${normal.total}星` +
          `（${Math.round(normal.rate * 100)}%）` +
          (wide ? `／${hardText}` : '')));
      if (!wide)
        info.append(el('p', 'library-page-text',
          hardText));
      info.append(el('p', 'library-page-text',
        `攻略回数：Normalクリア ${stats.clears}回／戦闘勝利 ${stats.battlesWon}回`));
      for (const r of normal.rewards)
        info.append(el('p', 'library-page-text meta',
          `${r.name}：${r.achieved ? '達成済み' : '未達成'}` +
          '（報酬内容は未確定）'));
      info.append(el('p', 'library-page-text meta',
        'この画面は閲覧のみです。冒険中の移動や報酬の獲得はできません。'));
      if (wide) {
        // 見開き全面（左右ページをまたぐ）へ拡大表示する
        scene.classList.add('library-stars-wide-wrap');
        wrap.append(scene, info);
      } else {
        left.append(scene);
      }
    }
  } else if (st.chapter === 'story') {
    // 忘れられた物語: 経験済みイベントの記録のみ。本編は独断作成しない。
    const experienced = book.countryId === 'toy'
      ? EVENTS.filter(e => status.experiencedEvents.includes(e.eventId))
      : [];
    if (!experienced.length) {
      left.append(el('p', 'library-page-text',
        'まだ記録された物語はありません。'));
      right.append(el('p', 'library-page-text meta',
        '正式な文章・挿絵は未制作のため、経験済みイベントの記録と未解放表示のみ用意しています。'));
    } else {
      const spread = spreadPage(experienced, st.page, 2);
      st.page = spread.page;
      const fillStory = (pageEl, events) => {
        for (const ev of events) {
          const item = el('div', 'library-story-item');
          item.dataset.testid = 'library-story';
          item.append(el('h4', 'library-page-title', ev.name),
            el('p', 'library-page-text', ev.text));
          pageEl.append(item);
        }
      };
      fillStory(left, spread.left);
      fillStory(right, spread.right);
      wrap.append(libraryPageNav(st, spread));
    }
  }
  return wrap;
}
function libraryPageNav(st, spread) {
  const nav = el('div', 'library-page-nav');
  const prev = btn('◀ 前のページ', 'library-page-prev', () => {
    if (!spread.canPrev) return;
    st.page = spread.page - 1; st.pageTurn = -1; render();
    libraryAfter(libraryFxMs(LIBRARY_DEFS.pageFx), () => {
      libraryState.pageTurn = 0;
      document.querySelector('.library-pages')?.classList.remove('turning');
    });
  }, 'small');
  prev.disabled = !spread.canPrev;
  const next = btn('次のページ ▶', 'library-page-next', () => {
    if (!spread.canNext) return;
    st.page = spread.page + 1; st.pageTurn = 1; render();
    libraryAfter(libraryFxMs(LIBRARY_DEFS.pageFx), () => {
      libraryState.pageTurn = 0;
      document.querySelector('.library-pages')?.classList.remove('turning');
    });
  }, 'small');
  next.disabled = !spread.canNext;
  nav.append(prev,
    el('span', 'library-page-indicator',
      `${spread.page + 1} / ${spread.pageCount}`),
    next);
  return nav;
}
function libraryCardDetailEl(st, cardId) {
  const card = safeCard(cardId);
  const def = resolvedDef(cardId, profCardLevel(cardId));
  const box = el('div', 'library-card-detail');
  box.dataset.testid = 'library-card-detail';
  box.append(cardEl(cardId, {
    cls: 'library-detail-card', level: profCardLevel(cardId) }));
  const info = el('div', 'library-detail-info');
  info.append(el('div', 'library-detail-name',
    `${def.name}（${def.rarity}・${factionLabel(def)}・Lv${profCardLevel(cardId)}・所持×${ownedOf(cardId)}/3枚）`),
    el('div', 'meta',
      `${def.kind === 'unit' ? 'ユニット' : 'スペル'}・コスト ${def.cost}` +
      (def.kind === 'unit' ? `・攻撃 ${def.atk} / HP ${def.hp}` : '')),
    el('div', 'library-detail-text', def.text || '（効果なし）'),
    el('div', 'meta', `入手方法：${cardObtainMethod(card)}`),
    el('div', 'meta', '設定文：未制作'));
  box.append(info);
  box.append(btn('閉じる', 'library-card-detail-close', () => {
    st.selectedCardId = null; render();
  }, 'small'));
  return box;
}

// ---------- 修復工房（Phase 05.5 A案一覧＋B案比較＋C案演出） ----------
// 選択画面と強化画面を分離。背景は既存正式背景を維持し、演出は別レイヤー。
// プレビューは planUpgrade（表示専用）、確定時のみ upgradeCardTo が
// 全条件検証後にまとめて消費・保存する。費用・成長テーブル・上限は不変。
function workshopFxMs() {
  if (fxSpeed === 'skip') return 0;
  const d = WORKSHOP_DEFS.upgradeFx;
  return fxSpeed === 'short' ? d.shortDurationMs : d.durationMs;
}
function renderWorkshop(root) {
  const still = fxSpeed === 'skip';
  const section = el('section', 'panel workshop-room');
  section.dataset.testid = 'workshop';
  const stage = el('div', 'workshop-stage ws55-stage' + (still ? ' fx-still' : ''));
  stage.dataset.testid = 'workshop-stage';
  stage.dataset.fxMode = still ? 'still' : fxSpeed;
  stage.dataset.view = workshopView;
  const bg = imgEl(assetFile('bg.repair-workshop'), 'workshop-bg', '修復工房');
  bg.dataset.testid = 'workshop-bg';
  stage.append(bg, el('div', 'ws55-shade'));

  const collectible = CARDS.filter(c => !isTokenCard(c, c.cardId));
  const unlocked = profUnlockedCards();
  const ownedCards = collectible.filter(c => unlocked.has(c.cardId));
  if (!workshopSelected || !collectible.some(c => c.cardId === workshopSelected))
    workshopSelected = ownedCards[0]?.cardId ?? collectible[0]?.cardId ?? null;
  const inRun = () => !!(run && !runFinished());
  const levelsMap = () => Object.fromEntries(
    collectible.map(c => [c.cardId, profCardLevel(c.cardId)]));
  const inDeckSet = () => {
    const ids = new Set();
    const leaderId = profLeaderId();
    const deck = getSelectedSavedDeck(profile, leaderId);
    if (deck) for (const id of Object.keys(deck.cards || {})) ids.add(id);
    return ids;
  };

  // 共通ヘッダー（題名＋素材数）
  const header = el('div', 'ws55-head');
  header.append(el('div', 'ws55-title', '修復工房'));
  const materialsBox = el('div', 'ws55-materials');
  materialsBox.dataset.testid = 'workshop-materials';
  materialsBox.append(
    imgEl(workshopFile('item.story-fragment'), 'ws55-materials-icon', ''),
    el('span', '', `${profMaterials()}`));
  materialsBox.title = MATERIAL_NAME;
  header.append(materialsBox);
  stage.append(header);

  const resultBanner = el('div', 'ws55-result');
  resultBanner.dataset.testid = 'workshop-result';
  resultBanner.textContent = workshopLastResult || '';
  resultBanner.classList.toggle('show', !!workshopLastResult);
  stage.append(resultBanner);

  const goDeck = () => {
    if (workshopBusy) return;
    workshopReturnDeck = false;
    facility = 'carriage'; screen = 'station';
    trackEvent('facility_enter', { facility_id: 'carriage' });
    render(); window.scrollTo({ top: 0 });
  };
  const goStation = () => {
    if (workshopBusy) return;
    workshopReturnDeck = false; workshopView = 'list';
    facility = null; screen = 'station'; render();
    window.scrollTo({ top: 0 });
  };

  if (workshopView === 'list') {
    // ===== A案: カード選択画面 =====
    const bar = el('div', 'ws55-filter-bar');
    const search = document.createElement('input');
    search.type = 'search'; search.placeholder = 'カード検索';
    search.value = workshopFilter.query;
    search.dataset.testid = 'workshop-search';
    search.setAttribute('aria-label', 'カード検索');
    search.addEventListener('input', () => {
      workshopFilter.query = search.value; refreshGrid();
    });
    bar.append(search);
    const mkSelect = (testid, label, values, key) => {
      const sel = document.createElement('select');
      sel.dataset.testid = testid; sel.setAttribute('aria-label', label);
      for (const [v, text] of values) {
        const o = document.createElement('option');
        o.value = v; o.textContent = text;
        o.selected = String(workshopFilter[key]) === String(v);
        sel.append(o);
      }
      sel.addEventListener('change', () => {
        workshopFilter[key] = sel.value; refreshGrid();
      });
      return sel;
    };
    bar.append(
      mkSelect('workshop-filter-faction', '国',
        factionFilterOptions('国'), 'faction'),
      mkSelect('workshop-filter-cost', 'コスト',
        [['all', 'コスト'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'],
         ['5', '5'], ['6', '6'], ['7+', '7+']], 'cost'),
      mkSelect('workshop-filter-level', 'Lv',
        [['all', 'Lv'], ...Array.from({ length: 10 }, (_, i) =>
          [String(i + 1), `Lv.${i + 1}`])], 'level'));
    const upToggle = btn('強化可能', 'workshop-filter-upgradeable', () => {
      workshopFilter.upgradeable = !workshopFilter.upgradeable;
      upToggle.classList.toggle('selected', workshopFilter.upgradeable);
      refreshGrid();
    }, 'ws55-toggle' + (workshopFilter.upgradeable ? ' selected' : ''));
    bar.append(upToggle);
    const detailToggle = btn('詳細', 'workshop-filter-detail-toggle', () => {
      workshopDetailFilterOpen = !workshopDetailFilterOpen; render();
    }, 'ws55-toggle' + (workshopDetailFilterOpen ? ' selected' : ''));
    bar.append(detailToggle);
    stage.append(bar);
    if (workshopDetailFilterOpen) {
      const bar2 = el('div', 'ws55-filter-bar ws55-filter-detail');
      bar2.dataset.testid = 'workshop-filter-detail';
      bar2.append(
        mkSelect('workshop-filter-rarity', 'レア度',
          [['all', '全レア度'], ['N', 'N'], ['R', 'R'], ['SR', 'SR'], ['UR', 'UR']],
          'rarity'),
        mkSelect('workshop-filter-kind', '種類',
          [['all', '全種類'], ['unit', 'ユニット'], ['spell', 'スペル']], 'kind'),
        // Phase 33: 編成と同じタグ選択肢（詠唱・魔力連鎖含む）
        mkSelect('workshop-filter-tag', 'シナジータグ',
          [['all', '全タグ'],
            ...SYNERGY_TAGS.map(t => [t.id, t.label])], 'tag'),
        mkSelect('workshop-sort', '並び替え',
          [['rarity', 'レア度順'], ['level-desc', 'Lv高い順'],
           ['level-asc', 'Lv低い順'], ['cost-asc', 'コスト低い順'],
           ['cost-desc', 'コスト高い順'], ['name', '名前順']], 'sort'));
      const mkToggle = (testid, label, key) => {
        const b = btn(label, testid, () => {
          workshopFilter[key] = !workshopFilter[key];
          b.classList.toggle('selected', workshopFilter[key]);
          refreshGrid();
        }, 'ws55-toggle' + (workshopFilter[key] ? ' selected' : ''));
        return b;
      };
      bar2.append(
        mkToggle('workshop-filter-unupgraded', '未強化', 'unupgraded'),
        mkToggle('workshop-filter-indeck', '使用中デッキ', 'inDeckOnly'));
      stage.append(bar2);
    }

    const grid = el('div', 'ws55-grid' +
      (workshopDetailFilterOpen ? ' with-detail' : ''));
    grid.dataset.testid = 'workshop-list';
    stage.append(grid);

    const footer = el('div', 'ws55-footer');
    footer.append(
      btn('← 境界駅', 'workshop-back-station', goStation, 'ws55-nav-btn'),
      btn('デッキ編成へ →', 'workshop-to-deck', goDeck, 'ws55-nav-btn'));
    stage.append(footer);
    section.append(stage);
    root.append(section);
    renderSaveDebug(root);

    function refreshGrid() {
      const scroll = grid.scrollTop || workshopListScroll;
      grid.innerHTML = '';
      const cards = filterWorkshopCards(ownedCards,
        { ...workshopFilter, levels: levelsMap(), unlocked,
          materials: profMaterials(), inDeck: inDeckSet() });
      grid.dataset.count = String(cards.length);
      if (!cards.length)
        grid.append(el('div', 'ws55-empty', '該当するカードがありません'));
      for (const base of cards) {
        const level = profCardLevel(base.cardId);
        const canUp = level < CARD_MAX_LEVEL &&
          planUpgrade({ cardId: base.cardId, fromLevel: level, mode: 'one',
            materials: profMaterials(), unlocked: true }).ok;
        const item = el('button', 'ws55-item' +
          (workshopSelected === base.cardId ? ' selected' : ''));
        item.dataset.testid = 'workshop-card';
        item.dataset.cardId = base.cardId;
        item.setAttribute('aria-label',
          `${base.name} Lv${level} 所持${ownedOf(base.cardId)}枚` +
          (canUp ? ' 強化可能' : ''));
        const face = cardEl(base.cardId, { level, cls: 'ws55-face' });
        const meta = el('div', 'ws55-item-meta');
        meta.append(el('span', 'ws55-item-lv',
          level >= CARD_MAX_LEVEL ? 'Lv.MAX' : `Lv.${level}`),
          el('span', 'ws55-item-owned', `×${ownedOf(base.cardId)}`));
        item.append(face, meta);
        if (canUp) {
          const mark = el('span', 'ws55-up-mark', '↑');
          mark.dataset.testid = 'workshop-up-mark';
          item.append(mark);
        }
        item.addEventListener('click', () => {
          if (workshopBusy) return;
          workshopSelected = base.cardId; workshopMode = 'one';
          workshopView = 'detail'; workshopListScroll = grid.scrollTop;
          playSe('se_select'); render();
        });
        grid.append(item);
      }
      grid.scrollTop = scroll;
    }
    refreshGrid();
    grid.scrollTop = workshopListScroll;
    return;
  }

  // ===== B案: カード強化画面 =====
  const id = workshopSelected;
  const level = profCardLevel(id);
  const owned = unlocked.has(id);
  const targets = workshopTargets(level);
  if (!targets.some(t => t.mode === workshopMode)) workshopMode = 'one';
  const plan = planUpgrade({ cardId: id, fromLevel: level, mode: workshopMode,
    materials: profMaterials(), unlocked: owned });
  const diff = upgradeDiff(plan.before, plan.after);

  const compare = el('div', 'ws55-compare');
  compare.dataset.testid = 'workshop-detail';
  const mkSide = (def, lv, cls, testid) => {
    const side = el('div', `ws55-side ${cls}`);
    side.append(el('div', 'ws55-side-lv',
      lv >= CARD_MAX_LEVEL ? 'Lv.MAX' : `Lv.${lv}`));
    const face = cardEl(id, { def, cls: 'ws55-compare-face' });
    face.dataset.testid = testid;
    side.append(face);
    // Phase 06.2: 強化前後の能力全文を常時表示
    const full = el('div', 'ws55-side-text', def.text || '（効果なし）');
    full.dataset.testid = testid + '-text';
    side.append(full);
    return side;
  };
  const center = el('div', 'ws55-center');
  center.append(el('div', 'ws55-arrow', '→'));
  const diffBox = el('div', 'ws55-diff');
  diffBox.dataset.testid = 'workshop-diff';
  if (level >= CARD_MAX_LEVEL)
    diffBox.append(el('div', 'ws55-diff-row max', 'MAX'));
  else if (!diff.rows.length && !diff.textChanged)
    diffBox.append(el('div', 'ws55-diff-row none', '性能変化なし'));
  else {
    for (const row of diff.rows)
      diffBox.append(el('div', 'ws55-diff-row changed', row.text));
    if (diff.textChanged) {
      const details = document.createElement('details');
      details.dataset.testid = 'workshop-effect-details';
      const summary = document.createElement('summary');
      summary.textContent = '能力変化';
      details.append(summary,
        el('p', '', `現在：${diff.beforeText || '（効果なし）'}`),
        el('p', '', `強化後：${diff.afterText || '（効果なし）'}`));
      diffBox.append(details);
    }
  }
  center.append(diffBox);
  compare.append(
    mkSide(plan.before, level, 'before', 'workshop-before-card'),
    center,
    mkSide(plan.after, plan.toLevel, 'after', 'workshop-after-card'));
  stage.append(compare);

  // 中央下部: 既存絵本＋修復演出レイヤー（正式画像は改変しない）
  const bookWrap = el('div', 'ws55-book-wrap');
  const book = imgEl(workshopFile('workshop.book'), 'ws55-book', '修復用の絵本');
  book.dataset.testid = 'workshop-book';
  const fxLayer = el('div', 'ws55-fx-layer');
  fxLayer.dataset.testid = 'workshop-fx-layer';
  bookWrap.append(book, fxLayer);
  stage.append(bookWrap);

  // 下部固定: 強化方法・必要素材・強化ボタン
  const bottom = el('div', 'ws55-bottom');
  if (level >= CARD_MAX_LEVEL) {
    bottom.append(el('div', 'ws55-max', 'MAX'));
  } else {
    const modeRow = el('div', 'ws55-mode-row');
    for (const t of targets) {
      const b = btn(t.label, `workshop-mode-${t.mode}`, () => {
        if (workshopBusy) return;
        workshopMode = t.mode; render();
      }, 'ws55-mode' + (workshopMode === t.mode ? ' selected' : ''));
      b.disabled = workshopBusy;
      b.dataset.toLevel = String(t.toLevel);
      modeRow.append(b);
    }
    bottom.append(modeRow);
    const shortage = Math.max(0, plan.cost - profMaterials());
    const label = !owned ? '未解放'
      : inRun() ? '冒険中は強化できません'
      : shortage > 0
        ? `必要 ✦${plan.cost}／所持 ${profMaterials()}　修復する　不足${shortage}`
        : `必要 ✦${plan.cost}／所持 ${profMaterials()}　修復する`;
    const upBtn = btn(label, 'workshop-upgrade',
      () => executeUpgrade(plan), 'ws55-upgrade primary');
    upBtn.disabled = workshopBusy || !plan.ok || inRun();
    upBtn.dataset.planCost = String(plan.cost);
    upBtn.dataset.planToLevel = String(plan.toLevel);
    upBtn.dataset.shortage = String(shortage);
    bottom.append(upBtn);
  }
  stage.append(bottom);

  // 左下: 一覧へ戻る／編成へ戻る。前後カード移動。
  const footer = el('div', 'ws55-footer');
  const backLabel = workshopReturnDeck ? '← デッキ編成へ戻る' : '← 一覧';
  footer.append(btn(backLabel, 'workshop-back-list', () => {
    if (workshopBusy) return;
    if (workshopReturnDeck) { goDeck(); return; }
    workshopView = 'list'; render();
  }, 'ws55-nav-btn'));
  const nav = el('div', 'ws55-card-nav');
  const idx = ownedCards.findIndex(c => c.cardId === id);
  const move = delta => {
    if (workshopBusy || !ownedCards.length) return;
    const next = ownedCards[(idx + delta + ownedCards.length) % ownedCards.length];
    workshopSelected = next.cardId; workshopMode = 'one'; render();
  };
  const prevBtn = btn('‹ 前のカード', 'workshop-prev-card',
    () => move(-1), 'ws55-nav-btn');
  const nextBtn = btn('次のカード ›', 'workshop-next-card',
    () => move(1), 'ws55-nav-btn');
  prevBtn.disabled = nextBtn.disabled = workshopBusy || ownedCards.length < 2;
  nav.append(prevBtn, nextBtn);
  footer.append(nav);
  stage.append(footer);
  section.append(stage);
  root.append(section);
  renderSaveDebug(root);

  function executeUpgrade(plan) {
    if (workshopBusy || !plan.ok || inRun()) return;
    let result;
    try {
      const before = snapshotProfile();
      const committed = commitSave('カード強化', () =>
        upgradeCardTo(profile, plan.cardId, plan.toLevel,
          run && !runFinished() ? run : null));
      if (!committed.ok) throw committed.error;
      result = committed.result;
      trackResources(before, 'upgrade');
      trackEvent('card_upgrade', { card_id: result.before?.id || plan.cardId,
        rarity: result.before?.rarity, from_level: result.fromLevel,
        to_level: result.toLevel, materials_spent: result.cost });
    } catch (e) {
      notice = `強化できません：${e.message}`;
      renderMessage(); render();
      return;
    }
    const tier = upgradeFxTier(result.fromLevel, result.toLevel);
    playSe(tier === 'rainbow' ? 'se_get_ur' : 'se_upgrade');
    workshopLastResult =
      `${result.before.name} Lv${result.fromLevel} → Lv${result.toLevel} に修復しました` +
      `（${MATERIAL_NAME}-${result.cost}）`;
    notice = workshopLastResult;
    const ms = workshopFxMs();
    if (!ms) { render(); return; }
    // C案演出: 絵本発光→紙片/魔法陣→カード発光→結果表示。
    // 確定・保存は完了済みで、演出は結果・素材消費に影響しない。
    workshopBusy = true;
    stage.dataset.upgrading = '1';
    stage.dataset.fxTier = tier;
    stage.querySelectorAll('button').forEach(b => { b.disabled = true; });
    bookWrap.classList.add('glow');
    const fxId = tier === 'rainbow' ? 'workshop.fx.circle-rainbow'
      : tier === 'gold' ? 'workshop.fx.circle-gold'
      : 'workshop.fx.paper-swirl';
    const fxImg = imgEl(workshopFile(fxId), `ws55-fx-main tier-${tier}`, '');
    fxImg.dataset.testid = 'workshop-fx-main';
    fxImg.dataset.tier = tier;
    fxLayer.append(fxImg);
    const light = imgEl(workshopFile('workshop.fx.star-light'),
      'ws55-fx-light', '');
    light.dataset.testid = 'workshop-fx-light';
    fxLayer.append(light);
    for (let i = 0; i < 5; i++) {
      const frag = imgEl(workshopFile('item.story-fragment'),
        'ws55-flying-fragment', '');
      frag.style.left = `${38 + i * 6}%`;
      frag.style.animationDelay = `${i * 0.09}s`;
      frag.style.animationDuration = `${ms * 0.55}ms`;
      fxLayer.append(frag);
    }
    compare.querySelector('.ws55-side.after')?.classList.add('burst');
    workshopFxTimer = setTimeout(() => {
      workshopFxTimer = null; workshopBusy = false;
      render();
    }, ms);
  }
}
// ---------- 旅人の休憩室（Phase 03.3D 正式UI） ----------
// 共通個室背景＋家具選択（ベッド=リーダー切替／記憶の宝箱=育成／
// クローゼット=衣装コレクション／全身鏡=プレビュー・鑑賞）。
// リーダー固有小物は別レイヤーの装飾のみ。育成プレビューは無消費で、
// 確定時のみ useMemoryFragments が消費・保存する（二重消費防止）。
// 衣装の試着・鑑賞中の一時表示は恒久セーブを書き換えない。
let restRoomState = null;
let restRoomFxTimer = null;
function ensureRestRoomState() {
  if (!restRoomState) restRoomState = {
    panel: null, // null|'leaders'|'growth'|'costume'|'appreciate'
    mode: 'one', count: 1, target: null,
    previewOutfitId: null, appreciateOutfitId: null,
    zoom: 1, hideUi: false, expression: 'normal',
    conversation: null, busy: false, fxResult: '', message: '', fade: false,
  };
  return restRoomState;
}
function resetRestRoomState() {
  if (restRoomFxTimer) { clearTimeout(restRoomFxTimer); restRoomFxTimer = null; }
  if (typeof bondFxTimer !== 'undefined' && bondFxTimer) {
    clearTimeout(bondFxTimer); bondFxTimer = null;
  }
  restRoomState = null;
}
function restFxMs() {
  if (fxSpeed === 'skip') return 0;
  return fxSpeed === 'short' ? 600 : 1300;
}
function outfitNameOf(outfitId) {
  return OUTFITS.find(o => o.outfitId === outfitId)?.name || outfitId;
}

const giftImg = (gift, cls) => imgEl(`assets/affection/gifts/${gift.giftId}.png`, cls, gift.name);
// Phase 06.5 獲得贈り物グリッド（参考モック: 資源の下段に画像+数量）
function giftGridEl(drops) {
  const list = (drops || []).filter(d => d?.giftId && GIFT_MAP[d.giftId]);
  if (!list.length) return null;
  const wrap = el('div', 'gift-reward-wrap');
  wrap.dataset.testid = 'gift-reward-grid';
  wrap.append(el('h4', '', '獲得した贈り物'));
  const grid = el('div', 'gift-reward-grid');
  for (const d of list) {
    const gift = GIFT_MAP[d.giftId];
    const cell = el('div', 'gift-reward-cell');
    cell.dataset.testid = `gift-reward-${d.giftId}`;
    cell.append(giftImg(gift, 'gift-reward-img'),
      el('span', 'gift-reward-name', gift.name),
      el('span', 'gift-reward-count', `×${d.count || 1}`));
    grid.append(cell);
  }
  wrap.append(grid);
  return wrap;
}
const bondIcon = (name, cls = 'bond-menu-icon') =>
  imgEl(`assets/affection/icons/${name}.png`, cls, '');
// Phase 06.3 絆（好感度）パネル。対象は人形の少女のみ、Lvと独立。
function trackAffection(result, source) {
  if (!result?.rankUp) return;
  trackEvent('affection_rank_up', { character_id: result.characterId,
    from_rank: result.fromRank, to_rank: result.toRank, source });
  for (const rank of result.unlockedRewards || [])
    trackEvent('bond_reward_unlock',
      { character_id: result.characterId, rank });
}
// Phase 06.4: 好感度演出は実際の加算確定時のみ発動し、
// 一定時間で状態を消去する（再描画・無関係クリックで再発動しない）。
// Phase 06.7.4: 贈り物送信時の好感度上昇エフェクト（fx_affection）は
// 表示しない。贈り物でRank上昇・報酬解放した場合は専用演出を維持し、
// 特別会話等の贈り物以外の加算時演出も維持する。素材自体は保持する。
let bondFxTimer = null;
function triggerBondFx(st, result, options = {}) {
  if (!result || !(result.points > 0)) return;
  const fx = result.unlockedRewards?.length ? 'fx_bond_reward'
    : result.rankUp ? 'fx_rank_up'
    : options.suppressAffectionFx ? null : 'fx_affection';
  if (!fx) { clearBondFx(st); return; }
  st.bondFx = fx;
  st.bondFxSeq = (st.bondFxSeq || 0) + 1;
  const seq = st.bondFxSeq;
  if (bondFxTimer) clearTimeout(bondFxTimer);
  const ms = fxSpeed === 'skip' ? 0
    : st.bondFx === 'fx_bond_reward' ? 2500
    : st.bondFx === 'fx_rank_up' ? 1500 : 900;
  if (!ms) { st.bondFx = null; return; }
  bondFxTimer = setTimeout(() => {
    bondFxTimer = null;
    if (restRoomState && restRoomState.bondFxSeq === seq) {
      restRoomState.bondFx = null;
      if (facility === 'restroom') render();
    }
  }, ms);
}
// 衣装解放通知（Rank到達で新たに解放したときのみ。fx_bond_reward併用）
function outfitUnlockText(result) {
  const ids = result?.newlyUnlockedOutfits || [];
  if (!ids.length) return '';
  return ` 衣装「${ids.map(id => outfitNameOf(id)).join('」「')}」を解放！` +
    '衣装変更から着替えられます。';
}
function clearBondFx(st) {
  if (bondFxTimer) { clearTimeout(bondFxTimer); bondFxTimer = null; }
  st.bondFx = null;
}
// 会話開始（立ち絵クリックと小型メニュー共通）。加算は特別会話初回のみ。
function startBondTalk(st, leaderId) {
  const special = SPECIAL_CONVERSATIONS
    .find(c => c.characterId === leaderId);
  if (special && !profile.affectionEvents[leaderId]
      .conversations[special.conversationId]) {
    try {
      const r = completeAffectionEvent(profile, leaderId,
        'conversations', special.conversationId);
      saveCheckpoint('特別会話');
      trackAffection(r, 'special-conversation');
      st.message = r.points > 0
        ? `特別会話（仮台詞）好感度+${r.points}pt` + outfitUnlockText(r)
        : '';
      st.conversation = { lineId: special.conversationId,
        text: special.text, trigger: 'special' };
      st.bondExpression = 'doll_shy';
      triggerBondFx(st, r);
    } catch (e) { st.message = e.message; }
  } else {
    const picked = pickConversation(profile, leaderId);
    if (picked.line) {
      try { recordConversationSeen(profile, picked.line.lineId);
        saveCheckpoint('会話', { minor: true }); } catch { /* 継続 */ }
      st.conversation = { ...picked.line, trigger: picked.trigger };
      st.message = '';
    }
  }
  st.panel = null;
  render();
}
// 絆の詳細パネル（初期非表示。絆アイコン押下時のみ表示）
function bondDetailPanel(st, leaderId) {
  ensureAffection(profile);
  const status = affectionStatus(profile, leaderId);
  if (!status.unlocked) return null;
  const panel = el('div', 'bond-panel');
  panel.dataset.testid = 'bond-panel';
  const head = el('div', 'bond-panel-head');
  const bondTitle = el('div', 'bond-title');
  bondTitle.append(bondIcon('icon_bond', 'bond-title-icon'),
    el('span', '', `${characterDisplayName(profile, leaderId)}との絆`));
  head.append(bondTitle,
    btn('閉じる', 'bond-panel-close', () => {
      st.panel = null; render();
    }, 'small bond-close-btn'));
  panel.append(head);
  const rankRow = el('div', 'bond-rank');
  rankRow.dataset.testid = 'bond-rank';
  rankRow.dataset.rank = String(status.rank);
  rankRow.textContent = status.isMax
    ? `Rank ${status.rank}（最大）` : `Rank ${status.rank}`;
  panel.append(rankRow);
  const bar = el('div', 'bond-bar');
  bar.dataset.testid = 'bond-gauge';
  const fill = el('div', 'bond-bar-fill');
  fill.style.width = status.isMax ? '100%'
    : `${Math.min(100, status.pointsInRank / status.requiredForNext * 100)}%`;
  bar.append(fill); panel.append(bar);
  panel.append(el('div', 'meta', status.isMax
    ? `累計 ${status.totalPoints}pt`
    : `次のRankまで ${status.pointsToNext}pt（累計 ${status.totalPoints}pt）`));
  const nextSlot = BOND_REWARD_SLOTS
    .find(s => s.rank === status.nextRewardRank);
  const next = el('div', 'meta', status.nextRewardRank
    ? `次回報酬：Rank${status.nextRewardRank} ${nextSlot?.contentId
        ? nextSlot.label : '（内容未定・準備中）'}`
    : '次回報酬：なし（最大Rank到達）');
  next.dataset.testid = 'bond-next-reward';
  panel.append(next);
  if (!status.guideShown) {
    const guide = el('div', 'bond-guide',
      '好感度はリーダーLvと独立しています。手動戦闘の勝利や贈り物で上がり、' +
      '下がることはありません。戦闘性能には影響しません。');
    guide.dataset.testid = 'bond-guide';
    panel.append(guide);
    profile.affection[leaderId].guideShown = true;
    try { saveCheckpoint('好感度案内', { minor: true }); } catch { /* 表示継続 */ }
  }
  const list = el('div', 'bond-reward-list');
  list.dataset.testid = 'bond-reward-list';
  for (const slot of bondRewardStatus(profile, leaderId)) {
    const row = el('div', 'bond-reward-row');
    row.dataset.testid = `bond-reward-${slot.rank}`;
    row.dataset.state = slot.state;
    const stateLabel = { locked: '未到達',
      unimplemented: '到達済み・準備中',
      unlocked: '解放済み', viewed: '閲覧済み', claimed: '受取済み' }[slot.state];
    row.append(el('span', '', slot.contentId
        ? `Rank${slot.rank} ${slot.label}` : `Rank${slot.rank}`),
      el('span', 'meta', stateLabel));
    list.append(row);
  }
  panel.append(list);
  return panel;
}
// 小型交流メニュー（制作済みアイコン＋短い機能名）
function bondMenu(st, leaderId) {
  ensureAffection(profile);
  if (!affectionStatus(profile, leaderId).unlocked) return null;
  const menu = el('nav', 'bond-menu');
  menu.dataset.testid = 'bond-menu';
  menu.setAttribute('aria-label', '交流メニュー');
  const toggle = (panel) => {
    st.panel = st.panel === panel ? null : panel;
    st.message = '';
    render();
  };
  const items = [
    ['会話', 'bond-talk', 'icon_talk', null,
      () => startBondTalk(st, leaderId)],
    ['贈り物', 'bond-gift', 'icon_gift', 'gift', () => {
      if (st.panel === 'gift') { toggle('gift'); return; }
      st.panel = 'gift'; st.giftSelected = GIFTS[0].giftId;
      st.giftCount = 1; st.message = ''; render();
    }],
    ['お出かけ', 'bond-outing', 'icon_outing', 'outing',
      () => toggle('outing')],
    ['思い出', 'bond-album', 'icon_memories', 'album',
      () => toggle('album')],
    ['衣装', 'bond-costume', 'icon_costume', 'costume', () => {
      if (st.panel === 'costume') { toggle('costume'); return; }
      st.panel = 'costume';
      st.previewOutfitId = profile.selectedOutfit?.[leaderId];
      st.message = ''; render();
    }],
    ['育成', 'bond-growth', null, 'growth', () => toggle('growth')],
    ['絆', 'bond-detail', 'icon_bond', 'bond', () => toggle('bond')],
  ];
  for (const [label, testid, icon, panelKey, fn] of items) {
    const b = el('button', 'bond-menu-btn' +
      (panelKey && st.panel === panelKey ? ' selected' : ''));
    b.dataset.testid = testid;
    b.setAttribute('aria-label', label);
    if (panelKey) b.setAttribute('aria-expanded',
      String(st.panel === panelKey));
    if (icon) b.append(bondIcon(icon));
    else {
      const img = imgEl(restRoomFile('item.memory-fragment'),
        'bond-menu-icon', '');
      b.append(img);
    }
    b.append(el('span', 'bond-menu-label', label));
    b.addEventListener('click', () => { if (!st.busy) fn(); });
    menu.append(b);
  }
  return menu;
}
function giftPanel(st, leaderId) {
  const panel = restPanelShell(st, 'gift-panel', '贈り物を渡す');
  panel.classList.add('gift-panel');
  // Phase 09: 切符ポストのクエスト「贈り物の庭」へ直接移動できる導線
  const questLink = el('div', 'gift-quest-link');
  const questBtn = btn('🌹 贈り物の庭へ（切符ポスト）', 'gift-quest-link',
    () => enterQuestFromRestroom(), 'small');
  questLink.append(questBtn,
    el('span', 'meta',
      `ピンクの切符 ${questTicketCount(profile, 'pink')}枚／勝利で贈り物×3`));
  panel.append(questLink);
  const grid = el('div', 'gift-grid');
  for (const gift of GIFTS) {
    const owned = profile.giftInventory?.[gift.giftId] || 0;
    const cell = el('button', 'gift-cell' +
      (st.giftSelected === gift.giftId ? ' selected' : ''));
    cell.dataset.testid = `gift-${gift.giftId}`;
    cell.dataset.owned = String(owned);
    cell.append(giftImg(gift, 'gift-icon-img'),
      el('span', 'gift-name', gift.name),
      el('span', 'meta', `${gift.rarity}・所持×${owned}`));
    cell.addEventListener('click', () => { st.giftSelected = gift.giftId;
      st.giftCount = 1; render(); });
    grid.append(cell);
  }
  panel.append(grid);
  const gift = GIFT_MAP[st.giftSelected] || GIFTS[0];
  const info = giftPointsFor(leaderId, gift.giftId);
  const owned = profile.giftInventory?.[gift.giftId] || 0;
  const prefLabel = { normal: '普通', favorite: '好物',
    beloved: '大好物' }[info.preference];
  const detail = el('div', 'gift-detail');
  detail.dataset.testid = 'gift-detail';
  const detailHead = el('div', 'gift-detail-head');
  detailHead.append(giftImg(gift, 'gift-detail-img'),
    el('div', 'ticket-row-name', `${gift.name}（${gift.rarity}）`));
  detail.append(detailHead,
    el('div', 'meta', `好み：${prefLabel}／1個で好感度+${info.points}pt`));
  const countRow = el('div', 'gift-count-row');
  const dec = btn('−', 'gift-count-dec', () => {
    st.giftCount = Math.max(1, (st.giftCount || 1) - 1); render(); }, 'small');
  const countLabel = el('span', '', `×${st.giftCount || 1}`);
  countLabel.dataset.testid = 'gift-count';
  const inc = btn('＋', 'gift-count-inc', () => {
    st.giftCount = Math.min(Math.max(owned, 1), (st.giftCount || 1) + 1);
    render(); }, 'small');
  countRow.append(dec, countLabel, inc,
    el('span', 'meta', `合計+${info.points * (st.giftCount || 1)}pt`));
  detail.append(countRow);
  const send = btn('贈り物を渡す', 'gift-send', null, 'primary');
  send.disabled = owned < (st.giftCount || 1);
  guardOnce(send, () => {
    try {
      const committed = commitSave('贈り物', () =>
        sendGift(profile, leaderId, gift.giftId, st.giftCount || 1));
      if (!committed.ok) throw committed.error;
      const r = committed.result;
      trackEvent('gift_send', { character_id: leaderId, gift_id: gift.giftId,
        count: r.count, points: r.pointsTotal, rank_after: r.toRank });
      trackAffection(r, 'gift');
      st.message = `${gift.name}を渡した。好感度+${r.pointsTotal}pt` +
        (r.rankUp ? ` Rank${r.toRank}になった！` : '') +
        outfitUnlockText(r);
      st.bondExpression = r.rankUp ? 'doll_happy'
        : info.preference === 'beloved' ? 'doll_shy'
        : info.preference === 'favorite' ? 'doll_happy' : 'doll_smile';
      triggerBondFx(st, { ...r, points: r.pointsTotal },
        { suppressAffectionFx: true });
      st.giftCount = 1;
    } catch (e) { st.message = `渡せません：${e.message}`; }
    render();
  });
  detail.append(send);
  if (owned === 0)
    detail.append(el('div', 'meta',
      '所持していません。交換所・宝箱・戦闘報酬などで入手できます。'));
  panel.append(detail);
  return panel;
}
function albumPanel(st, leaderId) {
  const panel = restPanelShell(st, 'album-panel', '思い出のアルバム');
  panel.append(el('p', 'meta',
    '個別ストーリーは絆Rank10ごとに1話解放され、順番に閲覧できます。'));
  const list = el('div', 'story-list');
  list.dataset.testid = 'story-list';
  for (const s of storyEpisodeStatus(profile, leaderId)) {
    const row = el('button', 'story-row' +
      (s.state === 'locked' ? ' locked' : ''));
    row.dataset.testid = `story-episode-${s.episode}`;
    row.dataset.state = s.state;
    row.disabled = s.state === 'locked';
    const stateLabel = { locked: s.lockReason, unread: '未読',
      read: '読了済み（再閲覧可）' }[s.state];
    row.append(
      el('span', 'story-row-title',
        s.state === 'locked' ? `第${s.episode}話（未解放）`
          : `第${s.episode}話「${s.title}」`),
      el('span', 'meta', `絆Rank${s.requiredRank}／${stateLabel}`));
    if (s.state !== 'locked')
      row.addEventListener('click', () => startNovel(s.storyId));
    list.append(row);
  }
  panel.append(list);
  return panel;
}
function outingPanel(st, leaderId) {
  const panel = restPanelShell(st, 'outing-panel', 'お出かけ');
  panel.append(el('p', 'meta',
    '管理基盤のみ実装済みです。正式な場所・イベントは今後追加されます。'));
  for (const o of OUTINGS.filter(x => x.characterId === leaderId)) {
    const row = el('div', 'ticket-row');
    row.dataset.testid = `outing-${o.outingId}`;
    row.append(el('span', 'ticket-row-name',
        `お出かけ（Rank${o.requiredRank}解放予定）`),
      el('span', 'meta', '未実装'));
    panel.append(row);
  }
  return panel;
}

// ---------- Phase 09 切符ポスト共通クエスト ----------
// クエスト・切符・難易度・敵・報酬は quest-masters.js のデータ定義で
// 拡張する。画面・戦闘・保存確定はここで共通化し、個別クエストごとに
// 作り直さない。保存失敗時動作:
//  - 切符購入: 変更復元型（restore）
//  - 戦闘結果確定: 進行停止型（stop）。保存成功後のみ次周回・結果へ進み、
//    失敗時は同一候補を保持して再保存のみ（再抽選・二重付与なし）。
function questAutoUnlocked() {
  return autoUnlockStatus(profile, 'toy', 'normal').unlocked;
}
function ensureQuestState(view = null) {
  ensureTicketPost(profile);
  const quests = implementedQuests();
  if (!questState) {
    const last = profile.ticketPost?.lastSettings;
    const quest = questDef(last?.questId) || quests[0];
    questState = {
      view: 'select',
      questId: quest?.questId,
      difficultyId: questDifficultyDef(quest, last?.difficultyId)
        ?.difficultyId || quest?.difficulties.find(d => d.implemented)
        ?.difficultyId,
      leaderId: profile.unlockedLeaders.includes(last?.leaderId)
        ? last.leaderId : profLeaderId(),
      deckId: last?.deckId || null,
      controlMode: last?.controlMode === 'auto' ? 'auto' : 'manual',
      runCount: QUEST_CONFIG.runCountOptions.includes(last?.runCount)
        ? last.runCount : 1,
      message: '', result: null,
    };
  }
  const quest = questDef(questState.questId) || quests[0];
  questState.questId = quest?.questId;
  if (!questDifficultyDef(quest, questState.difficultyId)?.implemented)
    questState.difficultyId =
      quest?.difficulties.find(d => d.implemented)?.difficultyId;
  if (!profile.unlockedLeaders.includes(questState.leaderId))
    questState.leaderId = profLeaderId();
  const decks = listSavedDecks(profile, questState.leaderId);
  if (!decks.some(d => d.deckId === questState.deckId))
    questState.deckId =
      getSelectedSavedDeck(profile, questState.leaderId)?.deckId ||
      decks[0]?.deckId || null;
  if (view) questState.view = view;
  return questState;
}
function enterQuestFromRestroom() {
  // 休憩室の贈り物メニューから「贈り物の庭」の出発準備へ直接移動する。
  ensureQuestState('prep');
  questState.questId = 'gift-garden';
  ensureQuestState('prep');
  facility = 'ticketpost';
  screen = 'station';
  trackEvent('facility_enter', { facility_id: 'ticketpost' });
  render();
  window.scrollTo({ top: 0 });
}
function questTicketChipEl(quest) {
  const ticket = questTicketDef(quest.ticketId);
  const chip = el('div', 'quest-ticket-chip');
  chip.dataset.testid = 'quest-ticket-count';
  chip.dataset.ticketId = quest.ticketId;
  chip.dataset.count = String(questTicketCount(profile, quest.ticketId));
  const img = imgEl(ticketPostFile(ticket.assetId), 'quest-ticket-img',
    ticket.name);
  chip.append(img, el('span', '',
    `${ticket.name}　${questTicketCount(profile, quest.ticketId)}枚`));
  return chip;
}
function buyQuestTicketFromPost(st, quest) {
  const ticket = questTicketDef(quest.ticketId);
  try {
    const committed = commitSave('切符購入',
      () => purchaseQuestTicket(profile, quest.ticketId),
      { kind: 'restore' });
    if (!committed.ok) throw committed.error;
    const r = committed.result;
    trackEvent('shop_purchase', {
      product_id: 'special_ticket_' + quest.ticketId,
      price_currency: 'gold', price_amount: r.priceGold });
    st.message = `${ticket.name}を購入しました（所持${r.count}枚）。`;
  } catch (e) {
    st.message = `購入できません：${e.message}`;
  }
  render();
}
function renderTicketPost(root) {
  const st = ensureQuestState();
  const quest = questDef(st.questId);
  const stage = el('div', 'quest-stage');
  stage.dataset.testid = 'ticket-post';
  const bg = imgEl(ticketPostFile(quest.backgroundAssetId),
    'quest-stage-bg', quest.name);
  stage.append(bg);
  const panel = el('section', 'panel quest-panel');
  const head = el('div', 'quest-head');
  head.append(el('h2', 'quest-title', '切符ポスト'));
  head.append(questTicketChipEl(quest));
  const ticket = questTicketDef(quest.ticketId);
  const buy = btn(
    `${ticket.name}を購入（金貨${ticket.priceGold}）`,
    'quest-ticket-buy', null, 'small');
  buy.disabled = profile.coins < ticket.priceGold;
  buy.title = buy.disabled ? '金貨が不足しています' : '共通購入基盤で購入';
  guardOnce(buy, () => buyQuestTicketFromPost(st, quest));
  head.append(buy);
  panel.append(head);
  if (st.message) {
    const msg = el('div', 'ticket-message', st.message);
    msg.dataset.testid = 'quest-message';
    panel.append(msg);
  }
  if (st.view === 'prep') panel.append(questPrepEl(st, quest));
  else if (st.view === 'result' && st.result)
    panel.append(questResultEl(st, quest));
  else panel.append(questSelectEl(st, quest));
  stage.append(panel);
  stage.append(backToStationBtn());
  root.append(stage);
}
function questSelectEl(st, quest) {
  const wrap = el('div', 'quest-select');
  wrap.dataset.testid = 'quest-select';
  // 左: クエスト一覧（実装済みのみ表示）
  const list = el('div', 'quest-list');
  list.append(el('h3', '', 'クエスト一覧'));
  for (const q of implementedQuests()) {
    const b = btn(q.name, `quest-item-${q.questId}`, () => {
      st.questId = q.questId;
      st.difficultyId =
        q.difficulties.find(d => d.implemented)?.difficultyId;
      st.message = '';
      render();
    }, 'quest-item' + (q.questId === st.questId ? ' selected' : ''));
    list.append(b);
  }
  wrap.append(list);
  // 中央: 敵（花園の管理人）
  const difficulty = questDifficultyDef(quest, st.difficultyId);
  const center = el('div', 'quest-enemy');
  const portrait = characterAssetFile(difficulty.enemy.enemyId);
  if (portrait) {
    const img = imgEl(portrait, 'quest-enemy-img', difficulty.enemy.name);
    img.dataset.testid = 'quest-enemy-img';
    center.append(img);
  }
  center.append(el('div', 'quest-enemy-name', difficulty.enemy.name));
  wrap.append(center);
  // 右: クエスト詳細
  const detail = el('div', 'quest-detail');
  detail.append(el('h3', 'quest-name', quest.name));
  detail.append(el('p', 'meta', quest.description));
  const diffRow = el('div', 'quest-option-row');
  diffRow.append(el('span', 'quest-option-label', '難易度'));
  for (const d of quest.difficulties.filter(x => x.implemented)) {
    const b = btn(d.name, `quest-difficulty-${d.difficultyId}`, () => {
      st.difficultyId = d.difficultyId; render();
    }, 'small' + (d.difficultyId === st.difficultyId ? ' selected' : ''));
    diffRow.append(b);
  }
  detail.append(diffRow);
  const reward = difficulty.reward;
  const rewardText = reward?.type === 'gift'
    ? `勝利報酬：贈り物×${reward.count}` : '勝利報酬：なし';
  const rewardEl = el('div', 'quest-reward', rewardText);
  rewardEl.dataset.testid = 'quest-reward';
  detail.append(rewardEl);
  const ticket = questTicketDef(quest.ticketId);
  detail.append(el('div', 'meta',
    `勝利時のみ${ticket.name}を${difficulty.ticketCostPerWin}枚消費します。` +
    '敗北・撤退・引き分けでは消費しません。'));
  const stats = profile.ticketPost?.stats?.[quest.questId]
    ?.[st.difficultyId];
  if (stats?.attempts)
    detail.append(el('div', 'meta',
      `これまでの記録：${stats.attempts}戦 ${stats.wins}勝`));
  const prep = btn('出発準備', 'quest-to-prep', () => {
    st.view = 'prep'; st.message = ''; render();
  }, 'primary big');
  detail.append(prep);
  wrap.append(detail);
  return wrap;
}
// Phase 09.2 切符不足時の購入導線。出発準備の設定（リーダー・デッキ・
// 世界法則はデッキ選択に含む・難易度・攻略方法・周回数）は questState に
// 保持したまま切符売り場の該当切符購入画面へ直接移動し、購入完了・
// キャンセル後は元の出発準備へ戻る。自動購入・自動出発はしない。
function openQuestTicketPurchase(st, quest, shortage) {
  const ts = ensureTicketState();
  ts.panel = 'routes';
  ts.message = '';
  ts.specialQty = ts.specialQty || {};
  ts.specialQty[quest.ticketId] = shortage.purchaseInitialCount;
  ts.questReturn = { ticketId: quest.ticketId };
  facility = 'tickets';
  screen = 'station';
  trackEvent('facility_enter', { facility_id: 'tickets' });
  render();
  window.scrollTo({ top: 0 });
}
function returnToQuestPrep(message = '') {
  const ts = ensureTicketState();
  ts.questReturn = null;
  ts.panel = null;
  const st = ensureQuestState('prep');
  st.message = message;
  facility = 'ticketpost';
  screen = 'station';
  render();
  window.scrollTo({ top: 0 });
}
function questPrepEl(st, quest) {
  const wrap = el('div', 'quest-prep');
  wrap.dataset.testid = 'quest-prep';
  const difficulty = questDifficultyDef(quest, st.difficultyId);
  wrap.append(el('h3', 'quest-name',
    `${quest.name}（${difficulty.name}）出発準備`));
  // 使用リーダー
  const leaderRow = el('div', 'quest-option-row');
  leaderRow.append(el('span', 'quest-option-label', '使用リーダー'));
  for (const leaderId of profile.unlockedLeaders) {
    const b = btn(
      `${leaderName(leaderId)} Lv${leaderLevelOf(profile, leaderId)}`,
      `quest-leader-${leaderId}`, () => {
        st.leaderId = leaderId; st.deckId = null;
        ensureQuestState(); render();
      }, 'small' + (leaderId === st.leaderId ? ' selected' : ''));
    leaderRow.append(b);
  }
  wrap.append(leaderRow);
  // 使用デッキ（変更可。保存デッキの選択状態は変更しない）
  const deckRow = el('div', 'quest-option-row');
  deckRow.append(el('span', 'quest-option-label', '使用デッキ'));
  const deckSelect = document.createElement('select');
  deckSelect.dataset.testid = 'quest-deck-select';
  deckSelect.setAttribute('aria-label', '使用デッキ');
  for (const deck of listSavedDecks(profile, st.leaderId)) {
    const o = document.createElement('option');
    o.value = deck.deckId;
    o.textContent = deck.name +
      (deck.lawId ? `（法則：${lawName(deck.lawId)}）` : '');
    if (deck.deckId === st.deckId) o.selected = true;
    deckSelect.append(o);
  }
  deckSelect.addEventListener('change', () => {
    st.deckId = deckSelect.value; render();
  });
  deckRow.append(deckSelect);
  wrap.append(deckRow);
  // 攻略方法
  const controlRow = el('div', 'quest-option-row');
  controlRow.append(el('span', 'quest-option-label', '攻略方法'));
  for (const [mode, label] of [['manual', '手動'], ['auto', 'オート']]) {
    const b = btn(label, `quest-control-${mode}`, () => {
      st.controlMode = mode; render();
    }, 'small' + (st.controlMode === mode ? ' selected' : ''));
    if (mode === 'auto' && !questAutoUnlocked()) {
      b.disabled = true;
      b.title = 'おもちゃの国Normalを手動で1回クリアすると解放されます';
    }
    controlRow.append(b);
  }
  if (!questAutoUnlocked())
    controlRow.append(el('span', 'meta',
      'オートはおもちゃの国Normal手動クリアで解放'));
  else if (st.controlMode === 'auto')
    controlRow.append(el('span', 'meta',
      'オート使用時の贈り物はNのみ（既存制限と共通）'));
  wrap.append(controlRow);
  // 周回数
  const runRow = el('div', 'quest-option-row');
  runRow.append(el('span', 'quest-option-label', '周回数'));
  for (const n of QUEST_CONFIG.runCountOptions) {
    const b = btn(`${n}周`, `quest-runs-${n}`, () => {
      st.runCount = n; render();
    }, 'small' + (st.runCount === n ? ' selected' : ''));
    runRow.append(b);
  }
  wrap.append(runRow);
  // 予定消費・獲得予定・不足明示
  const status = questChallengeStatus(profile, quest.questId,
    st.difficultyId);
  const ticket = questTicketDef(quest.ticketId);
  const plannedCost = st.runCount * difficulty.ticketCostPerWin;
  const plannedGifts = difficulty.reward?.type === 'gift'
    ? st.runCount * difficulty.reward.count : 0;
  const summary = el('div', 'quest-prep-summary');
  summary.dataset.testid = 'quest-prep-summary';
  summary.append(
    el('div', '', `予定消費切符：最大${plannedCost}枚` +
      `（所持${status.ticketCount}枚）`),
    el('div', '', `獲得予定の贈り物：最大${plannedGifts}個`),
    el('div', 'meta', '敗北時は切符を消費せず、周回を終了します。'));
  // Phase 09.2 最低挑戦可能枚数の不足と予定周回分の不足を区別して表示
  const shortage = questTicketShortage(profile, quest.questId,
    st.difficultyId, st.runCount);
  if (!status.canChallenge) {
    const lack = el('div', 'quest-shortage',
      `挑戦に必要な最低${status.ticketCostPerWin}枚に対して` +
      `${ticket.name}が${shortage.minimumShortage}枚不足しています。` +
      `予定${st.runCount}周分では${shortage.plannedShortage}枚不足です。`);
    lack.dataset.testid = 'quest-shortage-minimum';
    summary.append(lack);
  } else if (shortage.plannedShortage > 0) {
    const lack = el('div', 'quest-shortage',
      `挑戦は可能ですが、予定${st.runCount}周分には` +
      `${ticket.name}が${shortage.plannedShortage}枚不足しています` +
      `（勝利が続いても最大${status.maxWinsByTickets}周で終了します）。`);
    lack.dataset.testid = 'quest-shortage-planned';
    summary.append(lack);
  }
  wrap.append(summary);
  const actions = el('div', 'quest-actions');
  actions.append(btn('戻る', 'quest-prep-back', () => {
    st.view = 'select'; st.message = ''; render();
  }));
  if (!status.canChallenge) {
    // 最低枚数不足時は無効な「挑戦する」の代わりに購入導線を出す
    const buyBtn = btn('切符を購入する', 'quest-buy-ticket', () => {
      st.message = '';
      openQuestTicketPurchase(st, quest, shortage);
    }, 'primary big');
    actions.append(buyBtn);
  } else {
    if (shortage.plannedShortage > 0)
      actions.append(btn('切符を購入する', 'quest-buy-ticket', () => {
        st.message = '';
        openQuestTicketPurchase(st, quest, shortage);
      }, ''));
    const challenge = btn('挑戦する', 'quest-challenge', null, 'primary big');
    challenge.disabled = !st.deckId;
    guardOnce(challenge, () => startQuestSession());
    actions.append(challenge);
  }
  wrap.append(actions);
  return wrap;
}
function questResultEl(st, quest) {
  const r = st.result;
  const wrap = el('div', 'quest-result');
  wrap.dataset.testid = 'quest-result';
  const title = r.wins === r.runCount ? 'クエスト完了！'
    : r.wins > 0 ? 'クエスト終了' : 'クエスト失敗';
  wrap.append(el('h3', 'quest-name', `${quest.name} ${title}`));
  const summary = el('div', 'quest-result-summary');
  summary.dataset.testid = 'quest-result-summary';
  const outcomeLabel = { win: '勝利', lose: '敗北', draw: '引き分け',
    retreat: '撤退' }[r.lastOutcome] || '';
  summary.append(
    el('div', '', `勝利数：${r.wins} / ${r.runCount}周` +
      (outcomeLabel ? `（最終戦：${outcomeLabel}）` : '')),
    el('div', '', `消費切符：${r.ticketsSpent}枚`),
    el('div', '', `獲得贈り物：${r.giftTotal}個`));
  if (r.stoppedReason === 'ticket-shortage')
    summary.append(el('div', 'meta',
      '切符が不足したため周回を終了しました。'));
  wrap.append(summary);
  const drops = Object.entries(r.gifts)
    .map(([giftId, count]) => ({ giftId, count }));
  const grid = giftGridEl(drops);
  if (grid) wrap.append(grid);
  else wrap.append(el('p', 'meta', '贈り物は獲得していません。'));
  const ticket = questTicketDef(quest.ticketId);
  const remain = el('div', 'quest-result-remain',
    `残り${ticket.name}：${questTicketCount(profile, quest.ticketId)}枚`);
  remain.dataset.testid = 'quest-result-tickets';
  wrap.append(remain);
  const actions = el('div', 'quest-actions');
  actions.append(btn('戻る', 'quest-result-back', () => {
    st.view = 'select'; st.result = null; st.message = ''; render();
  }));
  const retry = btn('同じ条件で再挑戦', 'quest-result-retry', () => {
    st.view = 'prep'; st.result = null; st.message = ''; render();
  }, 'primary');
  actions.append(retry);
  wrap.append(actions);
  return wrap;
}
function startQuestSession() {
  const st = ensureQuestState();
  const quest = questDef(st.questId);
  const difficulty = questDifficultyDef(quest, st.difficultyId);
  let status;
  try {
    status = questChallengeStatus(profile, quest.questId, st.difficultyId);
  } catch (e) {
    st.message = e.message; render(); return;
  }
  if (!status.canChallenge) {
    st.message = `${questTicketDef(quest.ticketId).name}が不足しています。`;
    render(); return;
  }
  const deck = getSavedDeck(profile, st.deckId);
  if (!deck || deck.leaderId !== st.leaderId) {
    st.message = '使用デッキを確認してください。'; render(); return;
  }
  if (st.controlMode === 'auto' && !questAutoUnlocked()) {
    st.message = 'オート攻略は未解放です。'; render(); return;
  }
  questSession = {
    questId: quest.questId, difficultyId: st.difficultyId,
    leaderId: st.leaderId, deckId: st.deckId,
    deckCards: Object.entries(deck.cards)
      .flatMap(([cardId, n]) => Array(n).fill(cardId)),
    lawId: deck.lawId ?? null,
    controlMode: st.controlMode, runCount: st.runCount,
    currentLoop: 1, wins: 0, losses: 0, draws: 0, retreats: 0,
    ticketsSpent: 0, gifts: {}, giftTotal: 0,
    usedAutoCurrent: false, usedAutoAny: false,
    autoDriving: st.controlMode === 'auto',
    lastOutcome: null, stoppedReason: null,
    seq: `${Date.now().toString(36)}-` +
      Math.floor(Math.random() * 1e9).toString(36),
  };
  st.message = '';
  if (questSession.autoDriving) applyAutoFx();
  startQuestBattle();
}
function startQuestBattle() {
  const session = questSession;
  if (!session) return;
  const quest = questDef(session.questId);
  const difficulty = questDifficultyDef(quest, session.difficultyId);
  session.usedAutoCurrent = session.autoDriving;
  if (session.autoDriving) session.usedAutoAny = true;
  questRetreatArm = false;
  const seedText = `quest:${session.seq}:${session.currentLoop}`;
  const seed = [...seedText].reduce(
    (h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
  let config;
  try {
    config = buildQuestBattleConfig(profile, {
      questId: session.questId, difficultyId: session.difficultyId,
      leaderId: session.leaderId, deckCards: session.deckCards,
      lawId: session.lawId, seed,
    });
  } catch (e) {
    notice = `クエスト戦闘を開始できません：${e.message}`;
    questSession = null;
    facility = 'ticketpost'; screen = 'station';
    ensureQuestState('prep');
    render();
    return;
  }
  const enemy = { enemyId: difficulty.enemy.enemyId,
    _id: difficulty.enemy.enemyId, name: difficulty.enemy.name,
    kind: 'quest' };
  beginBattle(config, { node: null, enemy,
    style: difficulty.enemy.aiStyle, debug: false, quest: true });
  if (session.autoDriving) scheduleQuestAuto(0);
}
function questBarEl() {
  const session = questSession;
  const bar = el('div', 'auto-bar quest-bar battle-auto-bar');
  bar.dataset.testid = 'quest-bar';
  if (!session) { bar.hidden = true; return bar; }
  const quest = questDef(session.questId);
  const difficulty = questDifficultyDef(quest, session.difficultyId);
  const progress = el('span', 'auto-status',
    `${quest.name}（${difficulty.name}） ${session.currentLoop}/${session.runCount}周` +
    `／勝利${session.wins}回`);
  progress.dataset.testid = 'quest-progress';
  bar.append(progress);
  const ticket = questTicketDef(quest.ticketId);
  bar.append(el('span', 'auto-class',
    `${ticket.name} ${questTicketCount(profile, quest.ticketId)}枚` +
    '（勝利時のみ消費）'));
  const toggle = btn(session.autoDriving ? 'AUTO OFF' : 'AUTO ON',
    'quest-auto-toggle', () => toggleQuestAuto(),
    'auto-btn' + (session.autoDriving ? ' is-on' : ''));
  toggle.disabled = !session.autoDriving && !questAutoUnlocked();
  toggle.title = toggle.disabled
    ? 'おもちゃの国Normal手動クリアで解放されます'
    : '手動・オート切替（オート使用時の贈り物はNのみ）';
  bar.append(toggle);
  const retreat = btn(
    questRetreatArm ? 'もう一度押すと撤退（消費なし・周回終了）' : '撤退',
    'quest-retreat', () => retreatQuest(), 'small');
  retreat.disabled = battle?.phase === 'finished' || !!pendingSaveFailure;
  bar.append(retreat);
  return bar;
}
function toggleQuestAuto() {
  const session = questSession;
  if (!session || screen !== 'battle') return;
  if (session.autoDriving) {
    session.autoDriving = false;
    if (questAutoTimer !== null) {
      clearTimeout(questAutoTimer); questAutoTimer = null;
    }
    restoreManualFx();
    notice = '手動操作に戻しました（この戦闘の報酬はオート制限のままです）。';
    render();
    return;
  }
  if (!questAutoUnlocked()) {
    notice = 'オート攻略は、おもちゃの国Normalを手動で1回クリアすると解放されます。';
    renderMessage();
    return;
  }
  session.autoDriving = true;
  session.usedAutoCurrent = true;
  session.usedAutoAny = true;
  applyAutoFx();
  notice = 'オート攻略を開始しました（この戦闘の贈り物はNのみになります）。';
  render();
  scheduleQuestAuto(0);
}
function scheduleQuestAuto(delay = 0) {
  if (!questSession?.autoDriving) return;
  if (questAutoTimer !== null) clearTimeout(questAutoTimer);
  questAutoTimer = setTimeout(() => {
    questAutoTimer = null;
    questAutoStep();
  }, Math.max(0, delay));
}
function questAutoStep() {
  const session = questSession;
  if (!session?.autoDriving || screen !== 'battle' || !battleCtx?.quest)
    return;
  if (pendingSaveFailure) return; // 保存失敗時は停止（再保存後に再開）
  if (!battle || battle.phase === 'finished' || battle.winner !== null)
    return;
  if (busy || (battle.phase === 'battle' && battle.current === 1)) {
    scheduleQuestAuto(150);
    return;
  }
  const legal = battle.legalActions(0);
  if (!legal.length) { scheduleQuestAuto(150); return; }
  const action = autoBattleAgent.choose(
    battle.observation(0), legal, autoSettingsOf());
  if (!action) { scheduleQuestAuto(150); return; }
  const fast = !!(params.get('autotest') || params.get('fast'));
  autoActing = true;
  try { act(action); } finally { autoActing = false; }
  if (questSession?.autoDriving && screen === 'battle')
    scheduleQuestAuto(fast ? 0 :
      autoSpeedTiming(autoSettingsOf().speed).playerDelay);
}
function retreatQuest() {
  const session = questSession;
  if (!session || !battleCtx?.quest || battleCtx.finishedHandled) return;
  if (!questRetreatArm) {
    questRetreatArm = true;
    render();
    return;
  }
  questRetreatArm = false;
  battleCtx.finishedHandled = true;
  stopEnemyLoop();
  if (questAutoTimer !== null) {
    clearTimeout(questAutoTimer); questAutoTimer = null;
  }
  settleQuestLoop('retreat');
}
function finishQuestBattle(result) {
  const outcome = result.winner === 'player' ? 'win'
    : result.winner === 'draw' ? 'draw' : 'lose';
  settleQuestLoop(outcome);
}
// 戦闘結果の確定（進行停止型）。保存成功後のみ次周回・結果へ進む。
function settleQuestLoop(outcome) {
  const session = questSession;
  if (!session) return;
  if (questAutoTimer !== null) {
    clearTimeout(questAutoTimer); questAutoTimer = null;
  }
  const processId = `quest:${session.seq}:${session.currentLoop}`;
  const settings = {
    questId: session.questId, difficultyId: session.difficultyId,
    leaderId: session.leaderId, deckId: session.deckId,
    controlMode: session.controlMode, runCount: session.runCount,
  };
  const committed = commitSave('クエスト結果確定', () =>
    settleQuestBattle(profile, {
      questId: session.questId, difficultyId: session.difficultyId,
      outcome, usedAuto: session.usedAutoCurrent, processId, settings,
    }), { kind: 'stop', processId });
  if (committed.ok) {
    afterQuestSettle(committed.result);
    return;
  }
  // 保存失敗: 同一候補を保持し、共通ダイアログから再保存のみ行う。
  pendingSaveFailure = {
    reason: 'クエスト結果確定',
    conflict: !!committed.conflict,
    retryFn: () => committed.retry(),
    continuation: result => afterQuestSettle(result),
  };
  pauseAutoForSave();
  render();
}
function afterQuestSettle(result) {
  const session = questSession;
  if (!session) return;
  if (!result || result.duplicate) {
    // 確定済み処理の再実行は集計へ二重に数えない。
    finishQuestSession('duplicate');
    return;
  }
  session.lastOutcome = result.outcome;
  session.ticketsSpent += result.ticketsSpent;
  if (result.outcome === 'win') session.wins += 1;
  else if (result.outcome === 'lose') session.losses += 1;
  else if (result.outcome === 'draw') session.draws += 1;
  else session.retreats += 1;
  for (const g of result.gifts) {
    session.gifts[g.giftId] = (session.gifts[g.giftId] || 0) + g.count;
    session.giftTotal += g.count;
    trackEvent('gift_acquire', { gift_id: g.giftId, source: 'quest',
      count: g.count, rarity: g.rarity },
      `quest-gift:${result.processId}:${g.giftId}`);
  }
  const quest = questDef(session.questId);
  const difficulty = questDifficultyDef(quest, session.difficultyId);
  const ticketCount = questTicketCount(profile, quest.ticketId);
  const canContinue = result.outcome === 'win' &&
    session.wins < session.runCount;
  if (canContinue && ticketCount < difficulty.ticketCostPerWin) {
    session.stoppedReason = 'ticket-shortage';
    finishQuestSession('ticket-shortage');
    return;
  }
  if (canContinue) {
    session.currentLoop += 1;
    const fast = !!(params.get('autotest') || params.get('fast'));
    notice = `勝利！ ${session.currentLoop}/${session.runCount}周目を開始します。`;
    render();
    setTimeout(() => {
      if (questSession === session) startQuestBattle();
    }, fast ? 60 : 900);
    return;
  }
  finishQuestSession(result.outcome);
}
function finishQuestSession(reason) {
  const session = questSession;
  if (!session) return;
  const st = ensureQuestState();
  st.result = {
    questId: session.questId, difficultyId: session.difficultyId,
    runCount: session.runCount, wins: session.wins,
    losses: session.losses, draws: session.draws,
    retreats: session.retreats, ticketsSpent: session.ticketsSpent,
    gifts: { ...session.gifts }, giftTotal: session.giftTotal,
    lastOutcome: session.lastOutcome,
    stoppedReason: session.stoppedReason,
  };
  st.view = 'result';
  st.message = '';
  trackEvent('quest_complete', {
    quest_id: session.questId, difficulty: session.difficultyId,
    leader_id: session.leaderId,
    control_mode: session.usedAutoAny
      ? (session.controlMode === 'auto' ? 'auto' : 'mixed') : 'manual',
    result: session.wins === session.runCount ? 'clear'
      : session.lastOutcome || reason,
    wins: session.wins, tickets_spent: session.ticketsSpent,
    gifts_gained: session.giftTotal,
  }, `quest-complete:${session.seq}`);
  questSession = null;
  battle = null; battleCtx = null;
  restoreManualFx();
  facility = 'ticketpost';
  screen = 'station';
  render();
  window.scrollTo({ top: 0 });
}

// ---------- Phase 06.6 ノベルシステム（個別ストーリー共通） ----------
// 本文・演出命令は story-masters.js のデータ。ここは再生のみを担う。
let novelState = null; // {storyId,index,chars,auto,logOpen,hideUi,finished,result}
let novelTimer = null;
let galleryState = null; // {characterId,viewCgId} キャラクター別管理（将来のリーダー追加対応）
function clearNovelTimer() {
  if (novelTimer) { clearTimeout(novelTimer); novelTimer = null; }
}
function novelSceneAt(ep, index) {
  const scene = { bg: ep.bg, filter: null, cg: null,
    outfit: ep.outfit, expr: 'doll_neutral' };
  for (let i = 0; i <= index && i < ep.lines.length; i++) {
    const l = ep.lines[i];
    if (l.bg !== undefined) scene.bg = l.bg;
    if (l.filter !== undefined) scene.filter = l.filter;
    if (l.cg !== undefined) scene.cg = l.cg;
    if (l.outfit !== undefined) scene.outfit = l.outfit;
    if (l.expr !== undefined) scene.expr = l.expr;
  }
  return scene;
}
function novelSpeakerName(ep, line) {
  if (line.speaker === 'hero') return '主人公';
  if (line.speaker === 'unknown') return '？？？';
  // 名付け前（第1・2話と第3話の名付け場面まで）は「人形の少女」
  if (ep.episode < 3) return '人形の少女';
  if (ep.episode === 3 && !line.nameAfter) return '人形の少女';
  return 'ルディア';
}
function startNovel(storyId) {
  const ep = STORY_EPISODE_MAP[storyId];
  if (!ep || !canReadStory(profile, 'doll-girl', storyId)) return;
  const read = storyEpisodeStatus(profile, 'doll-girl')
    .find(s => s.storyId === storyId)?.read;
  const resume = read ? 0 : storyResumeOf(profile, 'doll-girl', storyId);
  novelState = { storyId, index: Math.min(resume, ep.lines.length - 1),
    chars: 0, auto: false, logOpen: false, hideUi: false,
    finished: false, result: null, typedFor: -1 };
  try { audioManager.setBgm('bgm_facility'); } catch { /* 無音継続 */ }
  render();
}
function closeNovel() {
  if (!novelState) return;
  clearNovelTimer();
  if (!novelState.finished) {
    saveStoryResume(profile, 'doll-girl', novelState.storyId,
      novelState.index);
    try { saveCheckpoint('ストーリー中断位置', { minor: true }); } catch { /* 継続 */ }
  }
  novelState = null;
  render();
}
function finishNovel() {
  const ep = STORY_EPISODE_MAP[novelState.storyId];
  clearNovelTimer();
  try {
    const committed = commitSave('個別ストーリー読了', () =>
      completeStory(profile, 'doll-girl', ep.storyId));
    if (!committed.ok) throw committed.error;
    const result = committed.result;
    if (result.firstTime) {
      trackEvent('character_story_complete',
        { character_id: 'doll-girl', story_id: ep.storyId,
          rank_after: result.toRank });
      trackAffection({ rankUp: result.rankUp, characterId: 'doll-girl',
        fromRank: result.fromRank, toRank: result.toRank,
        unlockedRewards: [] }, 'story');
    }
    novelState.finished = true;
    novelState.result = result;
  } catch (e) { notice = `ストーリーを完了できません：${e.message}`; }
  render();
}
function advanceNovel() {
  if (!novelState || novelState.finished) return;
  const ep = STORY_EPISODE_MAP[novelState.storyId];
  const line = ep.lines[novelState.index];
  if (novelState.chars < line.text.length) {
    novelState.chars = line.text.length; // まず全文表示
    const textEl = document.querySelector('[data-testid="novel-text"]');
    if (textEl) textEl.textContent = line.text;
    scheduleNovelAuto();
    return;
  }
  if (novelState.index >= ep.lines.length - 1) { finishNovel(); return; }
  const next = ep.lines[novelState.index + 1];
  // Phase 57: CG解放の保存が確定するまでストーリーを進めない（変更復元型）
  if (next.cg) {
    const committed = commitSave('イベントCG解放', () =>
      markStoryCgSeen(profile, 'doll-girl', next.cg));
    if (!committed.ok) {
      clearNovelTimer(); novelState.auto = false;
      notice = '保存できないためストーリーを進めませんでした。';
      render(); return;
    }
  }
  novelState.index++;
  novelState.chars = 0;
  novelState.typedFor = -1;
  if (next.se) playSe(next.se);
  render();
}
function scheduleNovelAuto() {
  clearNovelTimer();
  if (!novelState?.auto || novelState.finished) return;
  const ep = STORY_EPISODE_MAP[novelState.storyId];
  const line = ep.lines[novelState.index];
  const wait = Math.max(1400, line.text.length * 90) + (line.wait || 0);
  novelTimer = setTimeout(() => advanceNovel(), wait);
}
function novelEl() {
  const ep = STORY_EPISODE_MAP[novelState.storyId];
  const wrap = el('div', 'novel-wrap');
  wrap.dataset.testid = 'novel';
  wrap.dataset.storyId = ep.storyId;
  if (novelState.finished) {
    const r = novelState.result || {};
    const panel = el('div', 'novel-finish');
    panel.dataset.testid = 'novel-finish';
    panel.append(el('h3', '', `第${ep.episode}話「${ep.title}」読了`));
    if (r.firstTime)
      panel.append(el('p', '', `好感度+${r.points}pt` +
        (r.rankUp ? `／絆Rank${r.toRank}になった！` : '')));
    else panel.append(el('p', 'meta', '再閲覧のため報酬はありません。'));
    if (r.cgId)
      panel.append(el('p', '',
        `イベントCG「${STORY_CG_MAP[r.cgId]?.name}」を解放しました。`));
    for (const id of r.newlyUnlockedOutfits || [])
      panel.append(el('p', '',
        `衣装「${outfitNameOf(id)}」を解放しました。衣装変更から着替えられます。`));
    if (r.nameRevealed)
      panel.append(el('p', '', 'これからは「ルディア」と表示されます。'));
    panel.append(btn('思い出のアルバムへ戻る', 'novel-finish-close',
      () => closeNovel(), 'primary'));
    wrap.append(panel);
    return wrap;
  }
  const index = novelState.index;
  const line = ep.lines[index];
  const scene = novelSceneAt(ep, index);
  const stage = el('div', 'novel-stage' +
    (scene.filter ? ` novel-filter-${scene.filter}` : '') +
    (line.fade && fxSpeed !== 'skip' ? ' novel-fade' : ''));
  stage.dataset.testid = 'novel-stage';
  stage.dataset.index = String(index);
  stage.dataset.bg = scene.bg || '';
  stage.dataset.cg = scene.cg || '';
  stage.tabIndex = 0;
  stage.setAttribute('role', 'button');
  stage.setAttribute('aria-label', 'クリックで次の文章へ');
  const bgFile = scene.cg ? STORY_CG_MAP[scene.cg]?.file
    : STORY_BACKGROUNDS[scene.bg];
  if (bgFile) {
    const bg = imgEl(bgFile, 'novel-bg',
      scene.cg ? STORY_CG_MAP[scene.cg].name : '背景');
    bg.dataset.testid = scene.cg ? 'novel-cg' : 'novel-bg';
    if (scene.cg) bg.dataset.cgId = scene.cg;
    stage.append(bg);
  }
  if (!scene.cg) { // Phase 15: 主人公台詞時も現在のキャラを表示し続ける
    const portrait = (!scene.outfit ||
        scene.outfit === 'doll-girl-default')
      ? `assets/affection/expressions/${scene.expr}.png`
      : outfitAssetFile(scene.outfit);
    if (portrait) {
      const img = imgEl(portrait, 'novel-standee', 'ルディア');
      img.dataset.testid = 'novel-standee';
      img.dataset.outfitId = scene.outfit || '';
      img.dataset.expr = scene.expr;
      stage.append(img);
    }
  }
  // 操作ボタン（右上コンパクト）
  if (!novelState.hideUi) {
    const tools = el('div', 'novel-tools');
    const mk = (label, testid, fn, active) => {
      const b = btn(label, testid, ev => { ev.stopPropagation(); fn(); },
        'small novel-tool' + (active ? ' selected' : ''));
      tools.append(b);
    };
    mk(novelState.auto ? 'オート中' : 'オート', 'novel-auto', () => {
      novelState.auto = !novelState.auto;
      if (novelState.auto) {
        if (novelState.chars >= line.text.length) scheduleNovelAuto();
      } else clearNovelTimer();
      render();
    }, novelState.auto);
    mk('ログ', 'novel-log-toggle', () => {
      novelState.logOpen = !novelState.logOpen; render();
    }, novelState.logOpen);
    mk('スキップ', 'novel-skip', () => {
      // CG到達分は解放し、最終行へ進める（読了確定は通常どおり）
      // Phase 57: 保存失敗時は解放も進行もしない（変更復元型）
      const committed = commitSave('イベントCG解放', () => {
        for (const l of ep.lines)
          if (l.cg) markStoryCgSeen(profile, 'doll-girl', l.cg);
      });
      if (!committed.ok) {
        notice = '保存できないためスキップできませんでした。';
        render(); return;
      }
      novelState.index = ep.lines.length - 1;
      novelState.chars = ep.lines[novelState.index].text.length;
      novelState.typedFor = novelState.index;
      render();
    });
    mk('UI非表示', 'novel-hide-ui', () => {
      novelState.hideUi = true; render();
    });
    mk('閉じる', 'novel-close', () => closeNovel());
    stage.append(tools);
    const title = el('div', 'novel-title',
      `第${ep.episode}話「${ep.title}」`);
    title.dataset.testid = 'novel-title';
    stage.append(title);
  }
  if (novelState.logOpen && !novelState.hideUi) {
    const log = el('div', 'novel-log');
    log.dataset.testid = 'novel-log';
    for (let i = 0; i <= index; i++) {
      const l = ep.lines[i];
      const row = el('div', 'novel-log-row');
      if (l.type === 'dialogue')
        row.append(el('span', 'novel-log-name',
          novelSpeakerName(ep, l)), el('span', '', l.text));
      else row.append(el('span', 'meta', l.text));
      log.append(row);
    }
    stage.append(log);
  }
  if (!novelState.hideUi) {
    const box = el('div', 'novel-box');
    box.dataset.testid = 'novel-box';
    if (line.type === 'dialogue')
      box.append(el('div', 'novel-name', novelSpeakerName(ep, line)));
    const textEl = el('div', 'novel-text' +
      (line.type !== 'dialogue' ? ' novel-narration' : ''));
    textEl.dataset.testid = 'novel-text';
    const full = line.text;
    if (fxSpeed === 'skip' || novelState.typedFor === index) {
      novelState.chars = full.length;
      textEl.textContent = full;
    } else {
      novelState.typedFor = index;
      novelState.chars = 0;
      textEl.textContent = '';
      const step = () => {
        if (!novelState || novelState.index !== index) return;
        novelState.chars = Math.min(full.length, novelState.chars + 1);
        const t = document.querySelector('[data-testid="novel-text"]');
        if (t) t.textContent = full.slice(0, novelState.chars);
        if (novelState.chars < full.length)
          novelTimer = setTimeout(step, 28);
        else scheduleNovelAuto();
      };
      clearNovelTimer();
      novelTimer = setTimeout(step, 28);
    }
    box.append(textEl,
      el('div', 'novel-next', index >= ep.lines.length - 1 ? '▼ 読了' : '▼'));
    stage.append(box);
  }
  stage.addEventListener('click', () => {
    if (novelState.hideUi) { novelState.hideUi = false; render(); return; }
    advanceNovel();
  });
  stage.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'ArrowRight') {
      ev.preventDefault(); advanceNovel();
    } else if (ev.key === 'Escape') { ev.preventDefault(); closeNovel(); }
    else if (ev.key === 'l' || ev.key === 'L') {
      novelState.logOpen = !novelState.logOpen; render();
    } else if (ev.key === 'h' || ev.key === 'H') {
      novelState.hideUi = !novelState.hideUi; render();
    } else if (ev.key === 'a' || ev.key === 'A') {
      novelState.auto = !novelState.auto;
      if (!novelState.auto) clearNovelTimer();
      render();
    }
  });
  wrap.append(stage);
  requestAnimationFrame(() => stage.focus?.());
  return wrap;
}
// ---------- 時計CGギャラリー ----------
function galleryEl() {
  const wrap = el('div', 'novel-wrap gallery-wrap');
  wrap.dataset.testid = 'cg-gallery';
  const panel = el('div', 'gallery-panel');
  const head = el('div', 'gallery-head');
  head.append(el('h3', '', 'イベントCGギャラリー'));
  // Phase 06.7.3: 日常イベントCGは実装しない方針のためタブを廃止し、
  // 個別ストーリーCGのみを一覧表示する。キャラクター別管理は維持。
  head.append(btn('閉じる', 'gallery-close', () => {
    galleryState = null; render();
  }, 'small'));
  panel.append(head);
  if (galleryState.viewCgId) {
    const cg = STORY_CG_MAP[galleryState.viewCgId];
    const view = el('div', 'gallery-view');
    view.dataset.testid = 'gallery-view';
    const img = imgEl(cg.file, 'gallery-view-img', cg.name);
    img.dataset.testid = 'gallery-view-img';
    view.append(img, el('div', 'gallery-view-name',
      `CG「${cg.name}」（第${cg.episode}話）`),
      btn('一覧へ戻る', 'gallery-back', () => {
        galleryState.viewCgId = null; render();
      }, 'small'));
    panel.append(view);
  } else {
    const grid = el('div', 'gallery-grid');
    for (const cg of storyGalleryStatus(profile, galleryState.characterId)) {
      const cell = el('button', 'gallery-cell' +
        (cg.unlocked ? '' : ' locked'));
      cell.dataset.testid = `gallery-cg-${cg.cgId}`;
      cell.dataset.unlocked = String(cg.unlocked);
      if (cg.unlocked) {
        cell.append(imgEl(cg.file, 'gallery-thumb', cg.name),
          el('span', 'gallery-cell-name',
            `「${cg.name}」第${cg.episode}話`));
        cell.addEventListener('click', () => {
          galleryState.viewCgId = cg.cgId; render();
        });
      } else {
        cell.disabled = true;
        cell.append(el('span', 'gallery-placeholder', '？'),
          el('span', 'gallery-cell-name',
            `未解放（第${cg.episode}話・絆Rank${cg.requiredRank}）`));
      }
      grid.append(cell);
    }
    panel.append(grid);
  }
  wrap.append(panel);
  return wrap;
}

function renderRestRoom(root) {
  const still = fxSpeed === 'skip';
  ensureRestRoom(profile);
  const st = ensureRestRoomState();
  const leaderId = profLeaderId();
  const leaderLevel = leaderLevelOf(profile, leaderId);
  const leaderDef = resolveLeader(leaderId, leaderLevel);
  const currentOutfitId = profile.selectedOutfit?.[leaderId];
  const section = el('section', 'panel rest-room');
  section.dataset.testid = 'restroom';
  const stage = el('div', 'rest-stage' + (still ? ' fx-still' : ''));
  stage.dataset.testid = 'rest-room-stage';
  stage.dataset.fxMode = still ? 'still' : fxSpeed;
  stage.dataset.leaderId = leaderId;
  const bg = imgEl(assetFile('bg.traveler-room'), 'rest-bg', '旅人の休憩室');
  bg.dataset.testid = 'rest-room-bg';
  stage.append(bg);

  // 星空の瞬き（窓の内側だけ追加レイヤー。背景の星雲は動かさない）
  const starLayer = el('div', 'rr-stars');
  for (let i = 0; i < (fxSpeed === 'short' ? 14 : 26); i++) {
    const s = el('span', 'rr-star');
    s.style.left = `${34 + ((i * 27.3 + 3) % 32)}%`;
    s.style.top = `${10 + ((i * 15.9 + 2) % 34)}%`;
    s.style.animationDelay = `${(i % 8) * 0.47}s`;
    s.style.animationDuration = `${2.7 + (i % 5) * 0.6}s`;
    starLayer.append(s);
  }
  stage.append(starLayer);
  // ランタンの光の揺らぎ（背景の照明位置への追加グロー）
  for (const [lx, ly] of [[3.5, 47], [52, 5], [97.5, 24]]) {
    const glow = el('div', 'rr-lantern-glow');
    glow.style.left = `${lx}%`; glow.style.top = `${ly}%`;
    stage.append(glow);
  }

  // リーダー固有小物（装飾のみ・操作を妨げない）
  const propsLayer = el('div', 'rest-props');
  propsLayer.dataset.testid = 'rest-props';
  propsLayer.dataset.leaderId = leaderId;
  for (const prop of REST_ROOM_PROPS[leaderId] || []) {
    const img = imgEl(restRoomFile(prop.assetId), 'rest-prop', prop.label);
    img.dataset.testid = 'rest-prop';
    img.dataset.assetId = prop.assetId;
    img.title = prop.label;
    Object.assign(img.style, { left: `${prop.left}%`,
      bottom: `${prop.bottom}%`, width: `${prop.width}%` });
    propsLayer.append(img);
  }
  stage.append(propsLayer);

  // 左手前机上の記憶の宝箱（育成入口。クリックで素材・報酬は得られない）
  const chestBtn = el('button', 'rest-chest-btn');
  chestBtn.dataset.testid = 'rest-memory-chest';
  chestBtn.setAttribute('aria-label', '記憶の宝箱（リーダー育成）');
  Object.assign(chestBtn.style, {
    left: `${REST_ROOM_DEFS.memoryChest.left}%`,
    bottom: `${REST_ROOM_DEFS.memoryChest.bottom}%`,
    width: `${REST_ROOM_DEFS.memoryChest.width}%` });
  const chestImg = imgEl(restRoomFile('room.memory-chest'),
    'rest-chest-img', '記憶の宝箱');
  chestBtn.append(chestImg);
  chestBtn.addEventListener('click', () => {
    if (st.busy) return;
    st.panel = st.panel === 'growth' ? null : 'growth';
    st.message = ''; render();
  });
  stage.append(chestBtn);

  // 中央: リーダー全身立ち絵（接地影＋穏やかな光＋軽い呼吸）
  const leaderWrap = el('div', 'rest-leader-wrap' + (st.fade ? ' fade-in' : ''));
  leaderWrap.dataset.testid = 'rest-leader-wrap';
  Object.assign(leaderWrap.style, {
    left: `${REST_ROOM_DEFS.leader.left}%`,
    bottom: `${REST_ROOM_DEFS.leader.bottom}%`,
    height: `${REST_ROOM_DEFS.leader.height}%` });
  const leaderGlow = el('div', 'rest-leader-glow');
  const leaderShadow = el('div', 'rest-leader-shadow');
  const standeeBtn = el('button', 'rest-leader-btn');
  standeeBtn.dataset.testid = 'rest-leader-standee';
  standeeBtn.dataset.leaderId = leaderId;
  standeeBtn.dataset.outfitId = currentOutfitId || '';
  standeeBtn.setAttribute('aria-label',
    `${characterDisplayName(profile, leaderId) !== leaderId
      ? characterDisplayName(profile, leaderId) : leaderName(leaderId)}と話す`);
  const portrait = (leaderId === 'doll-girl' && st.bondExpression &&
      (!currentOutfitId || currentOutfitId === 'doll-girl-default'))
    ? `assets/affection/expressions/${st.bondExpression}.png`
    : outfitAssetFile(currentOutfitId) ||
      portraitFor({ leaderId, name: leaderName(leaderId) });
  if (portrait) {
    const img = imgEl(portrait, 'rest-leader-img', leaderName(leaderId));
    img.dataset.testid = 'rest-leader-img';
    standeeBtn.append(img);
  }
  standeeBtn.addEventListener('click', () => {
    if (st.busy) return;
    if (leaderId === 'doll-girl') { startBondTalk(st, leaderId); return; }
    const picked = pickConversation(profile, leaderId);
    if (!picked.line) return;
    try {
      recordConversationSeen(profile, picked.line.lineId);
      saveCheckpoint('会話', { minor: true });
    } catch (e) { notice = `会話を記録できません：${e.message}`; }
    st.conversation = { ...picked.line, trigger: picked.trigger };
    st.panel = null;
    render();
  });
  leaderWrap.append(leaderGlow, leaderShadow, standeeBtn);
  stage.append(leaderWrap);

  // 家具の操作領域（通常時枠なし、ホバー/フォーカスで白輪郭＋機能名）
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1672 941');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.classList.add('rest-svg');
  const openPanel = (panel) => {
    if (st.busy) return;
    st.panel = st.panel === panel ? null : panel;
    st.message = ''; st.fxResult = '';
    if (panel === 'costume') st.previewOutfitId = currentOutfitId;
    if (panel === 'appreciate') {
      st.appreciateOutfitId = currentOutfitId;
      st.zoom = 1; st.hideUi = false; st.expression = 'normal';
    }
    render();
  };
  for (const furn of REST_ROOM_FURNITURE) {
    const g = document.createElementNS(NS, 'g');
    g.classList.add('rest-furniture');
    if (st.panel === { bed: 'leaders', chest: 'growth',
        closet: 'costume', mirror: 'appreciate' }[furn.id])
      g.classList.add('selected');
    g.dataset.testid = `rest-furniture-${furn.id}`;
    g.dataset.furniture = furn.id;
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', furn.label);
    const poly = document.createElementNS(NS, 'polygon');
    poly.setAttribute('points', furn.points);
    poly.classList.add('rest-furniture-poly');
    const text = document.createElementNS(NS, 'text');
    text.setAttribute('x', furn.labelX); text.setAttribute('y', furn.labelY);
    text.setAttribute('text-anchor', 'middle');
    text.classList.add('rest-furniture-label');
    text.textContent = furn.label;
    g.append(poly, text);
    const go = () => openPanel({ bed: 'leaders', chest: 'growth',
      closet: 'costume', mirror: 'appreciate' }[furn.id]);
    g.addEventListener('click', go);
    g.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); }
    });
    svg.append(g);
  }
  stage.append(svg);

  // 上部: リーダー名・状態の簡潔表示
  const status = el('div', 'rest-status');
  status.dataset.testid = 'rest-status';
  const prog = leaderExpProgress(leaderExpOf(profile, leaderId));
  status.append(
    el('span', 'rest-status-name',
      `${leaderId === 'doll-girl'
        ? characterDisplayName(profile, leaderId)
        : leaderName(leaderId)} Lv${leaderLevel}`),
    el('span', 'rest-status-meta',
      prog.isMax ? 'EXP 最大' : `次Lvまで EXP ${prog.expToNext}`),
    el('span', 'rest-status-meta', `衣装：${outfitNameOf(currentOutfitId)}`));
  const memBox = el('span', 'rest-status-memory');
  memBox.dataset.testid = 'rest-memory-count';
  memBox.append(imgEl(restRoomFile('item.memory-fragment'),
    'rest-memory-icon', ''),
    el('span', '', `${MEMORY_NAME} ${profMemory()}`));
  status.append(memBox);
  stage.append(status);

  // 左下: 境界駅へ戻る（他施設と共通位置）
  const backBtn = btn('← 境界駅へ戻る', 'back-station', () => {
    if (st.busy) return;
    facility = null; screen = 'station'; render(); window.scrollTo({ top: 0 });
  }, 'rest-back');
  stage.append(backBtn);

  // 育成演出レイヤー（欠片の光・宝箱の粒子・キャラ周囲の光）
  const fxLayer = el('div', 'rest-fx-layer');
  fxLayer.dataset.testid = 'rest-fx-layer';
  stage.append(fxLayer);
  if (st.fxResult) {
    const banner = el('div', 'rest-result', st.fxResult);
    banner.dataset.testid = 'rest-result';
    stage.append(banner);
  }
  if (st.bondFx && fxSpeed !== 'skip') {
    const fx = imgEl(`assets/affection/fx/${st.bondFx}.png`, 'bond-fx', '');
    fx.dataset.testid = 'bond-fx'; fx.dataset.fx = st.bondFx;
    stage.append(fx);
  }
  if (st.message) {
    const msg = el('div', 'rest-message', st.message);
    msg.dataset.testid = 'rest-message';
    stage.append(msg);
  }

  // 会話（画面下部。クリックで閉じる。仮台詞である旨を明示）
  if (st.conversation) {
    const talk = el('button', 'rest-talk');
    talk.dataset.testid = 'rest-conversation';
    talk.dataset.lineId = st.conversation.lineId;
    talk.dataset.trigger = st.conversation.trigger;
    talk.append(
      el('span', 'rest-talk-name', leaderId === 'doll-girl'
        ? characterDisplayName(profile, leaderId) : leaderName(leaderId)),
      el('span', 'rest-talk-text', st.conversation.text),
      el('span', 'rest-talk-note', '（仮台詞）クリックで閉じる'));
    talk.addEventListener('click', () => { st.conversation = null; render(); });
    stage.append(talk);
  }

  // ----- パネル群 -----
  if (st.panel === 'leaders') stage.append(restLeaderPanel(st, leaderId));
  else if (st.panel === 'growth')
    stage.append(restGrowthPanel(st, leaderId, fxLayer, stage));
  else if (st.panel === 'costume')
    stage.append(restCostumePanel(st, leaderId, currentOutfitId, fxLayer, stage));
  else if (st.panel === 'appreciate')
    stage.append(restAppreciatePanel(st, leaderId, currentOutfitId));
  // Phase 06.4 小型交流メニュー＋絆詳細（初期非表示・単一パネル）
  if (leaderId === 'doll-girl') {
    const menu = bondMenu(st, leaderId);
    if (menu) stage.append(menu);
  }
  if (st.panel === 'bond' && leaderId === 'doll-girl') {
    const bond = bondDetailPanel(st, leaderId);
    if (bond) stage.append(bond);
  }
  else if (st.panel === 'gift') stage.append(giftPanel(st, leaderId));
  else if (st.panel === 'album') stage.append(albumPanel(st, leaderId));
  else if (st.panel === 'outing') stage.append(outingPanel(st, leaderId));

  section.append(stage);
  root.append(section);
  renderSaveDebug(root);
}

function restPanelShell(st, testid, title) {
  const panel = el('div', 'rest-panel');
  panel.dataset.testid = testid;
  const head = el('div', 'rest-panel-head');
  head.append(el('span', 'rest-panel-title', title),
    btn('閉じる', 'rest-panel-close', () => {
      if (st.busy) return;
      st.panel = null; st.previewOutfitId = null; render();
    }, 'small'));
  panel.append(head);
  return panel;
}

// ベッド: リーダー切替（未解放は変更禁止）
function restLeaderPanel(st, leaderId) {
  const panel = restPanelShell(st, 'rest-leader-panel', 'リーダー切替');
  const unlockedLeaders = profUnlockedLeaders();
  for (const entry of playerLeaderEntries()) {
    const id = entry._id;
    const unlocked = unlockedLeaders.has(id);
    const level = leaderLevelOf(profile, id);
    const def = resolveLeader(id, level);
    const card = el('div', 'rest-leader-card' +
      (leaderId === id ? ' selected' : '') + (unlocked ? '' : ' locked'));
    card.dataset.testid = 'restroom-leader';
    card.dataset.leaderId = id;
    const portrait = outfitAssetFile(profile.selectedOutfit?.[id]) ||
      portraitFor({ leaderId: id, name: entry.name });
    if (portrait && unlocked)
      card.append(imgEl(portrait, 'rest-leader-card-img', entry.name));
    else card.append(el('div', 'rest-leader-card-silhouette', '？'));
    const info = el('div', 'rest-leader-card-info');
    info.append(el('div', 'rest-leader-card-name',
      unlocked ? `${entry.name} Lv${level}` : `🔒 ${entry.name}`));
    info.append(el('div', 'meta', unlocked
      ? `最大HP ${def.maxHp}／衣装：${outfitNameOf(profile.selectedOutfit?.[id])}`
      : '最終ボス初回討伐で解放'));
    const selBtn = btn(leaderId === id ? '選択中' : 'このリーダーにする',
      'leader-select', () => {
        if (!unlocked) {
          st.message = '未解放のリーダーには変更できません。'; render(); return;
        }
        if (id === leaderId) return;
        const c = commitSave('リーダー変更', () =>
          selectProfileLeader(profile, id));
        if (!c.ok) { st.message = `保存できません：${c.error.message}`; render(); return; }
        st.panel = null; st.conversation = null; st.fade = true;
        st.fxResult = ''; st.message = '';
        render();
      }, 'small' + (leaderId === id ? ' selected' : ''));
    selBtn.dataset.leaderId = id;
    selBtn.disabled = !unlocked || leaderId === id || st.busy;
    info.append(selBtn);
    card.append(info);
    panel.append(card);
  }
  return panel;
}

// 記憶の宝箱: リーダー育成（プレビュー無消費・確定時のみ消費）
function restGrowthPanel(st, leaderId, fxLayer, stage) {
  const panel = restPanelShell(st, 'rest-growth-panel', 'リーダー育成');
  const exp = leaderExpOf(profile, leaderId);
  const level = leaderLevelOf(profile, leaderId);
  const def = resolveLeader(leaderId, level);
  const prog = leaderExpProgress(exp);
  if (st.target === null || st.target <= level)
    st.target = Math.min(LEADER_MAX_LEVEL, level + 1);
  const plan = planMemoryUse({ leaderId, exp, fragments: profMemory(),
    mode: st.mode, count: st.count, targetLevel: st.target });
  const inRun = !!(run && !runFinished());

  const head = el('div', 'rest-growth-head');
  head.append(imgEl(restRoomFile('item.memory-fragment'),
    'rest-growth-icon', ''),
    el('span', '', `${leaderName(leaderId)} Lv${level}`),
    el('span', 'meta', prog.isMax
      ? `EXP ${exp}（最大Lv）`
      : `EXP ${prog.expInLevel} / ${prog.nextLevelExp}（次Lvまで ${prog.expToNext}）`));
  panel.append(head);
  const expBar = el('div', 'rest-exp-bar');
  expBar.dataset.testid = 'rest-exp-bar';
  const fill = el('div', 'rest-exp-fill');
  fill.style.width = prog.isMax ? '100%'
    : `${Math.min(100, prog.expInLevel / prog.nextLevelExp * 100)}%`;
  expBar.append(fill);
  panel.append(expBar);
  panel.append(el('div', 'meta',
    `最大HP ${def.maxHp}／パッシブ：${def.passive.text}`));
  panel.append(el('div', 'meta',
    `技能「${def.active.name}」：${def.active.text}`));
  panel.append(el('div', 'meta', plan.nextGrowthLevel
    ? `次に性能が成長するLv：Lv${plan.nextGrowthLevel}` +
      '（それ以外のLvは性能変化なし）'
    : '性能成長は完了しています。'));

  // 方式切替（1個／個数指定／目標Lv／最大）
  const modeRow = el('div', 'rest-mode-row');
  for (const mode of MEMORY_MODES) {
    const b = btn(mode.label, `rest-memory-mode-${mode.id}`, () => {
      if (st.busy) return;
      st.mode = mode.id; render();
    }, 'small' + (st.mode === mode.id ? ' selected' : ''));
    b.disabled = st.busy || prog.isMax;
    modeRow.append(b);
  }
  panel.append(modeRow);
  if (st.mode === 'count' && !prog.isMax) {
    const row = el('div', 'rest-stepper-row');
    const minus = btn('−', 'rest-count-minus', () => {
      st.count = Math.max(1, st.count - 1); render();
    }, 'small');
    minus.disabled = st.busy || st.count <= 1;
    const value = el('span', 'rest-stepper-value', `${st.count}個`);
    value.dataset.testid = 'rest-count-value';
    const plus = btn('＋', 'rest-count-plus', () => {
      st.count = Math.min(9999, st.count + 1); render();
    }, 'small');
    plus.disabled = st.busy;
    row.append(minus, value, plus);
    panel.append(row);
  }
  if (st.mode === 'target' && !prog.isMax) {
    const row = el('div', 'rest-stepper-row');
    const minus = btn('−', 'rest-target-minus', () => {
      st.target = Math.max(level + 1, st.target - 1); render();
    }, 'small');
    minus.disabled = st.busy || st.target <= level + 1;
    const value = el('span', 'rest-stepper-value', `目標 Lv${st.target}`);
    value.dataset.testid = 'rest-target-value';
    const plus = btn('＋', 'rest-target-plus', () => {
      st.target = Math.min(LEADER_MAX_LEVEL, st.target + 1); render();
    }, 'small');
    plus.disabled = st.busy || st.target >= LEADER_MAX_LEVEL;
    row.append(minus, value, plus);
    panel.append(row);
  }

  // プレビュー（無消費）
  const preview = el('div', 'rest-growth-preview');
  preview.dataset.testid = 'rest-growth-preview';
  preview.dataset.planCount = String(plan.count);
  preview.dataset.planToLevel = String(plan.toLevel);
  if (prog.isMax) {
    preview.append(el('div', '', '最大Lvです。これ以上育成できません。'));
  } else {
    preview.append(el('div', '',
      `${MEMORY_NAME} ${plan.count}個使用（所持 ${profMemory()} → 残り ${plan.remaining}）` +
      `／EXP+${plan.expGain}／Lv${plan.fromLevel} → Lv${plan.toLevel}`));
    if (plan.capped)
      preview.append(el('div', 'meta',
        '最大Lvを超える分は消費しません。'));
    if (plan.wastedExp > 0)
      preview.append(el('div', 'meta',
        `上限を超える余剰EXP ${plan.wastedExp} は消えます（既存仕様）。`));
    if (plan.diffs.length)
      for (const d of plan.diffs)
        preview.append(el('div', 'rest-growth-diff', d));
    else
      preview.append(el('div', 'meta',
        'この範囲では性能は変化しません（次の性能成長Lvを参照）。'));
  }
  panel.append(preview);
  const reason = inRun ? '冒険中は育成できません（出発時スナップショット維持）。'
    : plan.reason === 'not-enough-fragments'
      ? `${MEMORY_NAME}が不足しています。` : '';
  if (reason) panel.append(el('div', 'rest-note warn', reason));

  const useBtn = btn(prog.isMax ? '最大Lvです'
      : `${MEMORY_NAME}を使う（${plan.count}個）`,
    'memory-use', () => executeMemoryUse(st, leaderId, plan, fxLayer, stage),
    'primary rest-memory-use');
  useBtn.disabled = st.busy || !plan.ok || inRun;
  panel.append(useBtn);
  panel.append(el('div', 'meta',
    `${MEMORY_NAME}1個＝EXP10。冒険で使用したリーダーにもEXPが入ります。`));
  return panel;
}
function executeMemoryUse(st, leaderId, plan, fxLayer, stage) {
  if (st.busy || !plan.ok) return;
  let result;
  try {
    // 確定時に全条件を再検証し、まとめて消費・反映・保存する（二重消費防止）
    const before = snapshotProfile();
    const committed = commitSave('リーダー育成', () =>
      useMemoryFragments(profile, leaderId, plan.count));
    if (!committed.ok) throw committed.error;
    result = committed.result;
    trackResources(before, 'leader_training');
    if (result.afterLevel > result.beforeLevel) {
      trackEvent('leader_level_up', { leader_id: leaderId,
        from_level: result.beforeLevel, to_level: result.afterLevel });
      playSe('se_leader_levelup');
    }
  } catch (e) {
    st.message = `育成できません：${e.message}`; render(); return;
  }
  st.fxResult = `${leaderName(leaderId)} Lv${result.beforeLevel} → ` +
    `Lv${result.afterLevel}（EXP+${result.amount}・${MEMORY_NAME}-${result.consumed}）`;
  st.message = '';
  const ms = restFxMs();
  if (!ms) { render(); return; }
  // 演出: 欠片が光る→宝箱から粒子→キャラ周囲へ光が集まる→結果表示。
  // 一括育成でも1回の演出。確定・保存は完了済みのため二重消費は起きない。
  st.busy = true;
  stage.dataset.upgrading = '1';
  stage.querySelectorAll('.rest-panel button, .rest-back')
    .forEach(b => { b.disabled = true; });
  for (let i = 0; i < 6; i++) {
    const frag = imgEl(restRoomFile('item.memory-fragment'),
      'rest-flying-fragment', '');
    frag.style.left = `${14 + (i % 3) * 2}%`;
    frag.style.bottom = `${22 + (i % 2) * 3}%`;
    frag.style.animationDelay = `${i * 0.08}s`;
    frag.style.animationDuration = `${ms * 0.7}ms`;
    fxLayer.append(frag);
  }
  const burst = imgEl(constellationFile('map.fx.stardust'),
    'rr-stardust-burst', '');
  fxLayer.append(burst);
  const banner = el('div', 'rest-result', st.fxResult);
  banner.dataset.testid = 'rest-result';
  stage.append(banner);
  restRoomFxTimer = setTimeout(() => {
    restRoomFxTimer = null; st.busy = false; render();
  }, ms);
}

// クローゼット: 衣装コレクション（試着は恒久セーブ無変更、確定で切替）
function restCostumePanel(st, leaderId, currentOutfitId, fxLayer, stage) {
  const panel = restPanelShell(st, 'rest-costume-panel', '衣装コレクション');
  panel.classList.add('rest-costume-panel');
  const previewId = st.previewOutfitId || currentOutfitId;
  const list = el('div', 'rest-costume-list');
  for (const outfit of OUTFITS.filter(o => o.leaderId === leaderId)) {
    const owned = profile.unlockedOutfits?.includes(outfit.outfitId);
    // Phase 45: 検証版では未解放衣装も立ち絵表示・試着・着せ替え可能
    const usable = owned || lockedOutfitPreview;
    const selected = currentOutfitId === outfit.outfitId;
    const item = el('button', 'rest-costume-item' +
      (previewId === outfit.outfitId ? ' previewing' : '') +
      (usable ? '' : ' locked') +
      (!owned && usable ? ' preview-locked' : ''));
    item.dataset.testid = 'outfit-select';
    item.dataset.outfitId = outfit.outfitId;
    if (!owned) item.dataset.locked = '1';
    item.setAttribute('aria-label',
      usable ? outfit.name + (owned ? '' : lockedOutfitPreviewLabel)
             : `未解放衣装（${outfit.unlockText}）`);
    const frame = imgEl(restRoomFile('room.costume-frame'),
      'rest-costume-frame', '');
    item.append(frame);
    const file = usable ? outfitAssetFile(outfit.outfitId) : null;
    if (file) item.append(imgEl(file, 'rest-costume-img', outfit.name));
    else item.append(el('div', 'rest-costume-silhouette', '？'));
    item.append(el('span', 'rest-costume-name',
      usable ? outfit.name + (selected ? '（着用中）' : '') +
               (owned ? '' : lockedOutfitPreviewLabel)
            : '未解放衣装'));
    item.append(el('span', 'rest-costume-unlock', outfit.unlockText || ''));
    item.addEventListener('click', () => {
      if (st.busy) return;
      if (!usable) {
        st.message = `未解放の衣装は使用できません。${outfit.unlockText || ''}`;
        render(); return;
      }
      st.previewOutfitId = outfit.outfitId;
      st.message = ''; render();
    });
    list.append(item);
  }
  panel.append(list);

  // 魔法の鏡プレビュー（確定するまで恒久セーブは書き換えない）
  const mirror = el('div', 'rest-mirror');
  mirror.dataset.testid = 'rest-costume-mirror';
  mirror.dataset.outfitId = previewId || '';
  const previewFile = outfitAssetFile(previewId);
  if (previewFile)
    mirror.append(imgEl(previewFile, 'rest-mirror-img',
      outfitNameOf(previewId)));
  mirror.append(el('div', 'rest-mirror-name',
    `鏡プレビュー：${outfitNameOf(previewId)}` +
    (previewId === currentOutfitId ? '（着用中）' : '（試着中）')));
  panel.append(mirror);
  panel.append(el('div', 'meta',
    '衣装は性能に影響しません。戦闘・編成室・休憩室等の表示に反映されます。'));
  const row = el('div', 'rest-costume-actions');
  const confirm = btn('この衣装に着替える', 'outfit-confirm', () => {
    if (st.busy || previewId === currentOutfitId) return;
    try {
      const committed = commitSave('衣装変更', () =>
        selectOutfit(profile, leaderId, previewId, saveValidationOpts));
      if (!committed.ok) throw committed.error;
    } catch (e) {
      st.message = `着替えできません：${e.message}`; render(); return;
    }
    st.fxResult = `衣装を「${outfitNameOf(previewId)}」にしました` +
      '（性能は変わりません）。';
    st.message = '';
    const ms = restFxMs();
    if (!ms) { render(); return; }
    st.busy = true;
    stage.querySelectorAll('.rest-panel button, .rest-back')
      .forEach(b => { b.disabled = true; });
    const burst = imgEl(constellationFile('map.fx.stardust'),
      'rr-stardust-burst', '');
    fxLayer.append(burst);
    const banner = el('div', 'rest-result', st.fxResult);
    banner.dataset.testid = 'rest-result';
    stage.append(banner);
    restRoomFxTimer = setTimeout(() => {
      restRoomFxTimer = null; st.busy = false; render();
    }, Math.min(ms, 800));
  }, 'primary');
  confirm.disabled = st.busy || previewId === currentOutfitId;
  const cancel = btn('キャンセル', 'outfit-cancel', () => {
    if (st.busy) return;
    st.previewOutfitId = currentOutfitId;
    st.message = ''; render();
  }, 'small');
  row.append(confirm, cancel);
  panel.append(row);
  return panel;
}

// 全身鏡: 鑑賞モード（一時表示は衣装選択状態と分離）
function restAppreciatePanel(st, leaderId, currentOutfitId) {
  const panel = el('div', 'rest-appreciate' + (st.hideUi ? ' ui-hidden' : ''));
  panel.dataset.testid = 'rest-appreciate';
  const outfitId = st.appreciateOutfitId || currentOutfitId;
  const file = outfitAssetFile(outfitId) ||
    portraitFor({ leaderId, name: leaderName(leaderId) });
  const fig = el('div', 'rest-appreciate-fig');
  fig.dataset.outfitId = outfitId || '';
  if (file) {
    const img = imgEl(file, 'rest-appreciate-img', leaderName(leaderId));
    img.dataset.testid = 'rest-appreciate-img';
    img.style.transform = `scale(${st.zoom})`;
    fig.append(img);
  }
  panel.append(fig);
  const controls = el('div', 'rest-appreciate-controls');
  controls.append(el('span', 'rest-appreciate-name',
    `${leaderName(leaderId)}／${outfitNameOf(outfitId)}`));
  const zoomOut = btn('−', 'rest-zoom-out', () => {
    st.zoom = Math.max(0.6, Math.round((st.zoom - 0.2) * 10) / 10); render();
  }, 'small');
  const zoomVal = el('span', 'rest-zoom-value', `${Math.round(st.zoom * 100)}%`);
  zoomVal.dataset.testid = 'rest-zoom-value';
  const zoomIn = btn('＋', 'rest-zoom-in', () => {
    st.zoom = Math.min(2.4, Math.round((st.zoom + 0.2) * 10) / 10); render();
  }, 'small');
  controls.append(zoomOut, zoomVal, zoomIn);
  for (const outfit of OUTFITS.filter(o => o.leaderId === leaderId &&
      (lockedOutfitPreview ||
       profile.unlockedOutfits?.includes(o.outfitId)))) {
    const b = btn(outfit.name +
      (profile.unlockedOutfits?.includes(outfit.outfitId)
        ? '' : lockedOutfitPreviewLabel),
      'rest-appreciate-outfit', () => {
      st.appreciateOutfitId = outfit.outfitId; render();
    }, 'small' + (outfitId === outfit.outfitId ? ' selected' : ''));
    b.dataset.outfitId = outfit.outfitId;
    controls.append(b);
  }
  // 表情差分は未制作のため通常のみ（差分を新規生成しない）
  const expr = document.createElement('select');
  expr.dataset.testid = 'rest-expression';
  expr.setAttribute('aria-label', '表情差分');
  for (const [v, label, disabled] of [
      ['normal', '通常', false],
      ['smile', '笑顔（未制作）', true],
      ['sad', '悲しみ（未制作）', true]]) {
    const o = document.createElement('option');
    o.value = v; o.textContent = label; o.disabled = disabled;
    o.selected = st.expression === v;
    expr.append(o);
  }
  expr.addEventListener('change', () => { st.expression = expr.value; render(); });
  controls.append(expr);
  controls.append(btn(st.hideUi ? 'UIを表示' : 'UIを隠す', 'rest-ui-toggle',
    () => { st.hideUi = !st.hideUi; render(); }, 'small'));
  controls.append(btn('通常画面へ戻る', 'rest-appreciate-back', () => {
    st.panel = null; st.appreciateOutfitId = null; st.hideUi = false; render();
  }, 'small'));
  panel.append(controls);
  if (st.hideUi) {
    const show = btn('UIを表示', 'rest-ui-show', () => {
      st.hideUi = false; render();
    }, 'small rest-ui-show');
    panel.append(show);
  }
  return panel;
}

// ---------- デッキ編成室（Phase 05.3 選択画面＋編集C案） ----------
// 入室時はリーダーごと9枠（3列×3行）の選択画面。空き枠は4構築方法、
// 保存済みは操作メニューから共通編集画面へ進む。編集中は一時ドラフト
// （deckRoomState）で保持し、保存確定まで保存デッキと profile.deck
// ミラーを書き換えない。工房へ移動してもドラフトは保持される。
let deckRoomState = null;
let deckDragInfo = null; // {cardId, from:'owned'|'deck'}
let deckSuppressClickUntil = 0;

const DECK_FILTER_DEFAULT = () => ({
  query: '', faction: 'all', kind: 'all', rarity: 'all', cost: 'all',
  tag: 'all', ownedState: 'all', inDeckState: 'all', level: 'all',
  sort: 'cost',
});
const sameDeckCounts = (a, b) => {
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  return [...keys].every(k => (a?.[k] || 0) === (b?.[k] || 0));
};
function deckRoomDirty() {
  const st = deckRoomState;
  if (!st || st.mode !== 'edit') return false;
  if (st.runMode)
    return !sameDeckCounts(st.counts, st.initialCounts);
  const saved = st.deckId ? getSavedDeck(profile, st.deckId) : null;
  if (!saved) return deckTotalCount(st.counts) > 0 ||
    st.name !== st.initialName || !!st.coverCardId;
  return st.name !== saved.name ||
    !sameDeckCounts(st.counts, saved.cards) ||
    (st.coverCardId || null) !== (saved.coverCardId || null);
}
function defaultDeckDraftName(leaderId) {
  const used = new Set(listSavedDecks(profile, leaderId).map(d => d.name));
  let n = 1;
  while (used.has(`デッキ${n}`)) n++;
  return `デッキ${n}`;
}
function uniqueDeckName(leaderId, base) {
  const used = new Set(listSavedDecks(profile, leaderId).map(d => d.name));
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}${n}`.slice(0, 24);
    if (!used.has(candidate)) return candidate;
  }
}
function deckRoomSelectState(leaderId, message = '', selectSlot = null) {
  deckRoomState = {
    mode: 'select', leaderId, deckId: null, name: '', initialName: '',
    // Phase 05.9: 選択中スロット（右パネル表示対象）。使用中デッキとは別概念で、
    // 選択しただけでは使用デッキを変更しない。
    selectSlot: selectSlot ?? deckRoomState?.selectSlot ?? 0,
    counts: {}, coverCardId: null, detailCardId: null,
    filter: deckRoomState?.filter ?? DECK_FILTER_DEFAULT(),
    analysisOpen: false, dialog: null, pendingAction: null,
    message, savedFlash: false, autoInfo: null,
    history: createDeckHistory({}),
    scroll: deckRoomState?.scroll ?? { owned: 0, strip: 0 },
  };
  return deckRoomState;
}
function loadDeckRoomDraft(leaderId, deck, extra = {}) {
  const counts = { ...(extra.counts ?? deck?.cards ?? {}) };
  deckRoomState = {
    mode: 'edit', leaderId, deckId: deck?.deckId ?? extra.deckId ?? null,
    name: extra.name ?? deck?.name ?? defaultDeckDraftName(leaderId),
    initialName: deck?.name ?? extra.name ??
      defaultDeckDraftName(leaderId),
    counts,
    lawId: extra.lawId !== undefined ? extra.lawId : (deck?.lawId ?? null),
    coverCardId: extra.coverCardId ?? deck?.coverCardId ?? null,
    detailCardId: null,
    filter: deckRoomState?.filter ?? DECK_FILTER_DEFAULT(),
    analysisOpen: false, dialog: null, pendingAction: null,
    message: extra.message || '', savedFlash: false,
    autoInfo: extra.autoInfo || null,
    history: createDeckHistory(counts),
    scroll: { owned: 0, strip: 0 },
  };
  return deckRoomState;
}
function ensureDeckRoomState() {
  if (deckRoomState?.runMode) return deckRoomState;
  const leaderId = profLeaderId();
  if (!deckRoomState || deckRoomState.leaderId !== leaderId)
    deckRoomSelectState(leaderId);
  return deckRoomState;
}
// Phase 05.4/06.6: 冒険中専用デッキ編集（C案UI再利用）。
// 保存枠・リーダー変更・工房移動はない。確定時は冒険中デッキと
// 出発時の保存デッキの両方へ反映し、次回攻略へ引き継ぐ。
// Lvは出発時スナップショット
// （冒険中新規解放はLv1）で表示・評価する。
function runDeckLevelOf(cardId) {
  return run?.growthSnapshot?.cardLevels?.[cardId] ?? 1;
}
function openRunDeckEdit(context, offerId = null) {
  const counts = {};
  for (const id of run.deck) counts[id] = (counts[id] || 0) + 1;
  deckRoomState = {
    mode: 'edit', runMode: context, offerId,
    leaderId: run.leaderId, deckId: null,
    name: context === 'reward' ? '冒険中デッキ編集（カード獲得）'
      : '冒険中デッキ編集（ボス直前）',
    initialName: '', counts, initialCounts: { ...counts },
    deckSize: run.deck.length, coverCardId: null, detailCardId: null,
    filter: deckRoomState?.filter ?? DECK_FILTER_DEFAULT(),
    analysisOpen: false, dialog: null, pendingAction: null,
    message: '解放済みカードから自由に編成できます。' +
      'カードLvは出発時スナップショット（新規解放はLv1）です。' +
      '確定すると出発時の保存デッキにも反映され、次回攻略へ引き継がれます。',
    savedFlash: false, autoInfo: null,
    history: createDeckHistory(counts),
    scroll: { owned: 0, strip: 0 },
  };
  screen = 'rundeck';
  render();
}
function closeRunDeckEdit(nextScreen) {
  const wasTutorial = deckRoomState?.runMode === 'tutorial';
  deckRoomState = null;
  screen = wasTutorial ? 'reward' : nextScreen;
  if (wasTutorial && !rewardData) rewardData = tutorialRewardData();
  render();
}
// 未保存変更がある遷移は確認ダイアログを挟む。action は実行関数。
function deckRoomGuard(action) {
  if (!deckRoomDirty()) { action(); return; }
  deckRoomState.pendingAction = action;
  deckRoomState.dialog = { type: 'unsaved' };
  render();
}
function deckRoomSaveDraft() {
  const st = deckRoomState;
  if (st.runMode === 'tutorial') {
    // Phase 09.1: 25枚・所持・同一上限を検証し、保存デッキへ反映。
    // 保存失敗時は完了扱いにせず編集画面に留まる（進行停止型）。
    const deck = Object.entries(st.counts)
      .flatMap(([id, n]) => Array(n).fill(id));
    const check = validateTutorialDeck(profile, deck);
    if (!check.ok) { st.message = `確定できません：${check.errors.join('／')}`; return false; }
    const res = commitTutorial('チュートリアル編成確定', () => {
      profile.deck = [...deck];
      const saved = getSelectedSavedDeck(profile, 'traveler');
      if (saved) saveSavedDeck(profile, saved.deckId,
        { name: saved.name, cards: { ...st.counts },
          coverCardId: saved.coverCardId ?? null,
          lawId: saved.lawId ?? null });
      selectSavedDeck(profile, saved.deckId);
      const t = tut();
      t.deckConfirmed = true; t.stage = 'final-map';
      t.mapPosition = 'final';
    }, { kind: 'stop' });
    if (!res.ok) {
      st.message = '保存に失敗したため確定していません。再試行してください。';
      return false;
    }
    deckRoomState = null; screen = 'tutorial-map';
    notice = '編成を確定しました。終着駅へ進みましょう。';
    return true;
  }
  if (st.runMode) {
    // Phase 06.2: 保存失敗時は確定を取り消して編集画面に留まる
    // （画面遷移して成功に見せ、再読込で巻き戻る経路を塞ぐ）
    const runSnapshot = structuredClone(run);
    const profileSnapshot = structuredClone(profile);
    try {
      const deck = Object.entries(st.counts)
        .flatMap(([id, n]) => Array(n).fill(id));
      if (st.runMode === 'reward')
        applyExchangeDeckEdit(profile, run, st.offerId, deck);
      else bossPrepDeckEdit(profile, run, deck);
      if (!saveCheckpoint(st.runMode === 'reward'
          ? 'カード獲得時デッキ編集' : 'ボス前編集')) {
        run = runSnapshot; profile = profileSnapshot;
        st.message = '保存に失敗したため確定を取り消しました。' +
          '編集内容はこの画面に保持されています。';
        return false;
      }
      notice = 'デッキを更新しました。';
      closeRunDeckEdit(st.runMode === 'reward' ? 'exchange' : 'bossprep');
      return true;
    } catch (e) {
      run = runSnapshot; profile = profileSnapshot;
      st.message = `確定できません：${e.message}`;
      return false;
    }
  }
  const profileSnapshot = structuredClone(profile);
  try {
    let deck;
    if (st.deckId) {
      deck = saveSavedDeck(profile, st.deckId,
        { name: st.name, cards: st.counts, coverCardId: st.coverCardId,
          lawId: st.lawId ?? null });
    } else {
      deck = createSavedDeck(profile, st.leaderId,
        { name: st.name, cards: st.counts, coverCardId: st.coverCardId,
          lawId: st.lawId ?? null });
    }
    selectSavedDeck(profile, deck.deckId);
    if (!saveCheckpoint('編成保存')) {
      profile = profileSnapshot;
      st.message = '保存に失敗したため編成保存を取り消しました。' +
        '編集内容はこの画面に保持されています。';
      return false;
    }
    trackEvent('deck_save', { leader_id: st.leaderId,
      deck_card_count: deckTotalCount(st.counts),
      unique_card_count: Object.keys(st.counts).length,
      average_level: deckAverageLevel(profile, st.counts) });
    const leaderId = st.leaderId;
    const savedSlot = listSavedDecks(profile, leaderId)
      .findIndex(d => d.deckId === deck.deckId);
    deckRoomSelectState(leaderId, `「${deck.name}」を保存しました。`,
      savedSlot >= 0 ? savedSlot : 0);
    deckRoomState.savedFlash = true;
    notice = '編成を保存しました。';
    return true;
  } catch (e) {
    profile = profileSnapshot;
    st.message = `保存できません：${e.message}`;
    return false;
  }
}
function lawRowEl(st, refreshMessage) {
  // Phase 06.3: 共通装備ボタンは廃止。法則はデッキごとに装備し、
  // ここは説明案内のみ（変更は右側詳細パネル）。
  const lawRow = el('div', 'deck-law-row deck53-law');
  lawRow.dataset.testid = 'deck-law-row';
  lawRow.append(el('span', 'deck-law-label',
    '世界法則はデッキごとに装備できます（右側パネルで変更）'));
  const guideBtn = btn('世界法則の説明', 'law-guide-open', () => {
    lawGuideView = profUnlockedLaws().values().next().value || 'endless-play';
    render();
  }, 'deck-law-btn');
  lawRow.append(guideBtn);
  return lawRow;
}
function leaderSwitchEl(st, refreshMessage) {
  const wrap = el('div', 'deck-leader-switch deck53-leader-switch');
  for (const entry of playerLeaderEntries()) {
    const id = entry._id;
    const unlocked = profUnlockedLeaders().has(id);
    const b = btn(unlocked ? entry.name : `🔒 ${entry.name}`,
      'deck-leader-select', () => {
        if (id === st.leaderId) return;
        if (!unlocked) {
          st.message = 'このリーダーは未解放のため編成できません。';
          refreshMessage(); return;
        }
        deckRoomGuard(() => {
          const c = commitSave('リーダー変更', () =>
            selectProfileLeader(profile, id));
          if (!c.ok) { st.message = `保存できません：${c.error.message}`; render(); return; }
          deckRoomSelectState(id);
          render();
        });
      }, 'deck-leader-btn' + (id === st.leaderId ? ' selected' : '') +
        (unlocked ? '' : ' locked'));
    b.dataset.leaderId = id;
    wrap.append(b);
  }
  return wrap;
}

function deckManaBars(analysisData) {
  const wrap = el('div', 'deck-mana-bars');
  const max = Math.max(1, ...analysisData.manaCurve.map(b => b.count));
  for (const bucket of analysisData.manaCurve) {
    const col = el('div', 'deck-mana-col');
    col.dataset.cost = bucket.label;
    col.dataset.count = String(bucket.count);
    const bar = el('div', 'deck-mana-bar');
    bar.style.height = `${Math.round(bucket.count / max * 100)}%`;
    col.append(el('span', 'deck-mana-count',
      bucket.count ? String(bucket.count) : ''),
      bar, el('span', 'deck-mana-label', bucket.label));
    wrap.append(col);
  }
  return wrap;
}
function deckAnalysisContent(counts, leaderId, levelOf = null) {
  const a = analyzeDeck(profile, counts, levelOf);
  const frag = document.createDocumentFragment();
  frag.append(el('div', 'deck-analysis-label',
    `マナ分布（平均コスト ${a.averageCost.toFixed(2)}／` +
    `平均Lv${a.averageLevel.toFixed(1)}）`), deckManaBars(a));
  const rows = [
    ['ユニット／スペル',
      `${a.units}枚（${Math.round(a.unitRatio * 100)}%）／` +
      `${a.spells}枚（${Math.round(a.spellRatio * 100)}%）`],
    ['国別', CARD_FACTION_DEFS.map(f => `${f.label} ${a.byFaction[f.id] || 0}枚`).join('／')],
    ['レア度別',
      `N ${a.byRarity.N}／R ${a.byRarity.R}／SR ${a.byRarity.SR}／UR ${a.byRarity.UR}`],
    ['役割分布',
      `ドロー${a.roles.draw}・回復${a.roles.heal}・防壁${a.roles.guard}・` +
      `疾走${a.roles.rush}・強化${a.roles.buff}・破壊${a.roles.destroy}・` +
      `再召喚${a.roles.resurrect}・召喚${a.roles.summon}`],
  ];
  for (const [label, value] of rows) {
    const row = el('div', 'deck-analysis-row');
    row.append(el('span', '', label), el('b', '', value));
    frag.append(row);
  }
  frag.append(el('div', 'deck-analysis-label', '主要シナジー（作る側／利用する側）'));
  const syn = a.mainSynergies.slice(0, 6);
  if (!syn.length) frag.append(el('div', 'deck-analysis-note', 'なし'));
  for (const s of syn) {
    const row = el('div', 'deck-analysis-row');
    row.dataset.tag = s.tag;
    row.append(el('span', '', s.label),
      el('b', '', `作る${s.maker}枚／利用${s.user}枚`));
    frag.append(row);
  }
  frag.append(el('div', 'deck-analysis-label',
    `${leaderName(leaderId)}の固有能力と関連するカード`));
  for (const rel of leaderRelatedCards(profile, counts, leaderId)) {
    const row = el('div', 'deck-analysis-relation');
    row.dataset.tag = rel.tag;
    row.append(el('div', 'deck-relation-head', `${rel.label}：${rel.copies}枚`),
      el('div', 'deck-relation-cards',
        rel.cards.length
          ? rel.cards.map(c => `${c.name}×${c.count}`).join('、')
          : '編成中カードにはありません'));
    frag.append(row);
  }
  frag.append(el('div', 'deck-analysis-note',
    '分析は現在のカードLvの実性能で集計しています。勝率を断定するものではありません。'));
  return frag;
}

function renderCarriage(root) {
  const still = fxSpeed === 'skip';
  ensureDeckRoom(profile);
  const st = ensureDeckRoomState();
  const leaderId = st.leaderId;
  const runMode = st.runMode || null;
  const editDeckSize = runMode ? st.deckSize : PLAYER_DECK_SIZE;
  const editLevelOf = runMode ? runDeckLevelOf : null;
  const section = el('section', 'panel deck-room' +
    (runMode ? ' run-deck-edit' : ''));
  if (runMode) section.dataset.runMode = runMode;
  section.dataset.testid = 'deck-room';
  const stage = el('div', 'deck-stage deck53-stage' + (still ? ' fx-still' : ''));
  stage.dataset.testid = 'deck-room-stage';
  stage.dataset.mode = st.mode;
  stage.dataset.fxMode = still ? 'still' : fxSpeed;
  const bg = imgEl(assetFile('bg.deck-room'), 'deck-bg', 'デッキ編成室');
  bg.dataset.testid = 'deck-room-bg';
  stage.append(bg, el('div', 'deck53-shade'));
  const title = el('div', 'deck-room-title',
    st.runMode ? '冒険中デッキ編集' : 'デッキ編成室');
  title.dataset.testid = 'deck-room-title';
  stage.append(title);
  const dialog = el('div', 'deck-dialog deck53-dialog');
  dialog.dataset.testid = 'deck-dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.hidden = true;
  const message = el('div', 'deck-message deck53-message');
  message.dataset.testid = 'deck-message';
  const refreshMessage = () => { message.textContent = st.message || ''; };
  const flash = el('div', 'deck-save-flash' + (st.savedFlash ? ' show' : ''),
    '✨ 編成を保存しました');
  flash.dataset.testid = 'deck-save-flash';

  const goWorkshop = (scroll) => {
    if (scroll) st.scroll = scroll;
    facility = 'workshop'; screen = 'station';
    trackEvent('facility_enter', { facility_id: 'workshop' });
    render(); window.scrollTo({ top: 0 });
  };
  const backStation = () => {
    deckRoomGuard(() => {
      deckRoomState = null;
      facility = null; screen = 'station'; render();
      window.scrollTo({ top: 0 });
    });
  };

  // ---------- ダイアログ（選択・編集共通） ----------
  function closeDialog() { st.dialog = null; refreshDialog(); }
  function startDraft(draft, message = '') {
    loadDeckRoomDraft(leaderId, null, {
      name: uniqueDeckName(leaderId, draft.name ||
        defaultDeckDraftName(leaderId)),
      counts: draft.counts, coverCardId: draft.coverCardId,
      lawId: draft.lawId ?? null,
      autoInfo: draft.autoInfo,
      message: message || (draft.warnings?.length
        ? draft.warnings.join(' ') : ''),
    });
    render();
  }
  function refreshDialog() {
    dialog.innerHTML = '';
    dialog.classList.remove('wide');
    const d = st.dialog;
    if (!d) { dialog.hidden = true; return; }
    dialog.hidden = false;
    const cancelBtn = (label = 'キャンセル') =>
      btn(label, 'deck-dialog-cancel', closeDialog);
    const title = text => el('div', 'deck-dialog-title', text);
    const note = text => el('div', 'deck-dialog-note', text);
    const rowOf = (...buttons) => {
      const row = el('div', 'deck-dialog-row');
      row.append(...buttons);
      return row;
    };

    if (d.type === 'copy-source') {
      dialog.append(title('複製元のデッキを選択'));
      const list = el('div', 'deck53-dialog-list');
      for (const deck of listSavedDecks(profile, leaderId)) {
        const b = btn(`${deck.name}（${deckTotalCount(deck.cards)}枚）`,
          'deck-copy-source', () => startDraft(buildDeckDraft(profile, {
            leaderId, method: 'copy', sourceDeck: deck })));
        b.dataset.deckId = deck.deckId;
        list.append(b);
      }
      dialog.append(list, rowOf(cancelBtn('戻る')));
      return;
    }
    if (d.type === 'theme') {
      dialog.append(title('テーマを選択'));
      const list = el('div', 'deck53-dialog-list deck53-theme-list');
      for (const theme of DECK_THEMES) {
        const b = btn('', 'deck-theme-option', () =>
          startDraft(buildDeckDraft(profile, {
            leaderId, method: 'theme', themeId: theme.id })),
          'deck53-theme-option');
        b.dataset.themeId = theme.id;
        b.append(el('span', 'deck53-method-label', theme.label),
          el('span', 'deck53-method-desc', theme.description));
        list.append(b);
      }
      dialog.append(list, rowOf(cancelBtn('戻る')));
      return;
    }
    if (d.type === 'detail') {
      const deck = getSavedDeck(profile, d.deckId);
      if (!deck) { closeDialog(); return; }
      dialog.classList.add('wide');
      dialog.append(title(`デッキ詳細「${deck.name}」`),
        deckAnalysisContent(deck.cards, leaderId));
      const list = el('div', 'deck53-detail-list');
      list.dataset.testid = 'deck-detail-list';
      for (const entry of deckEntries(profile, deck.cards))
        list.append(el('div', 'deck53-detail-row',
          `コスト${entry.def.cost} ${entry.def.name} ×${entry.count}` +
          `（Lv${entry.level}）`));
      dialog.append(list, rowOf(cancelBtn('閉じる')));
      return;
    }
    if (d.type === 'rename') {
      const deck = getSavedDeck(profile, d.deckId);
      if (!deck) { closeDialog(); return; }
      const input = document.createElement('input');
      input.type = 'text'; input.value = deck.name; input.maxLength = 24;
      input.dataset.testid = 'deck-rename-input';
      input.setAttribute('aria-label', '新しいデッキ名');
      const error = el('div', 'deck-warning');
      error.dataset.testid = 'deck-dialog-error';
      dialog.append(title('名前変更'), input, error, rowOf(
        btn('変更する', 'deck-rename-confirm', () => {
          try {
            const c = commitSave('デッキ名変更', () =>
              renameSavedDeck(profile, deck.deckId, input.value));
            if (!c.ok) throw c.error;
            st.dialog = null;
            st.message = 'デッキ名を変更しました。';
            render();
          } catch (e) { error.textContent = e.message; }
        }, 'primary'),
        cancelBtn()));
      return;
    }
    if (d.type === 'cover') {
      const deck = getSavedDeck(profile, d.deckId);
      if (!deck) { closeDialog(); return; }
      dialog.classList.add('wide');
      dialog.append(title('代表カードを選択'),
        note('デッキ内のカードから選んでください。'));
      const grid = el('div', 'deck53-cover-grid');
      for (const entry of deckEntries(profile, deck.cards)) {
        const b = btn('', 'deck-cover-option', () => {
          try {
            const c = commitSave('代表カード変更', () =>
              setSavedDeckCover(profile, deck.deckId, entry.cardId));
            if (!c.ok) throw c.error;
            st.dialog = null;
            st.message = `代表カードを「${entry.def.name}」にしました。`;
            render();
          } catch (e) { st.message = e.message; closeDialog(); refreshMessage(); }
        }, 'deck53-cover-option' +
          (deckCoverCardId(profile, deck) === entry.cardId ? ' selected' : ''));
        b.dataset.cardId = entry.cardId;
        b.append(cardEl(entry.cardId,
          { cls: 'deck53-cover-face', def: entry.def }),
          el('span', '', `${entry.def.name}×${entry.count}`));
        grid.append(b);
      }
      dialog.append(grid, rowOf(cancelBtn()));
      return;
    }
    if (d.type === 'code') {
      const deck = getSavedDeck(profile, d.deckId);
      if (!deck) { closeDialog(); return; }
      dialog.classList.add('wide');
      let codeText = '';
      try {
        codeText = encodeDeckCode({ name: deck.name, cards: deck.cards,
          coverCardId: deck.coverCardId ?? null, lawId: deck.lawId ?? null });
      } catch (e) { codeText = ''; }
      const exportArea = document.createElement('textarea');
      exportArea.readOnly = true; exportArea.rows = 3;
      exportArea.value = codeText;
      exportArea.dataset.testid = 'deck-code-export';
      exportArea.setAttribute('aria-label', 'デッキコード（発行）');
      const importArea = document.createElement('textarea');
      importArea.rows = 3;
      importArea.placeholder = '読み込むデッキコードを貼り付け';
      importArea.dataset.testid = 'deck-code-import';
      importArea.setAttribute('aria-label', 'デッキコード（読込）');
      const error = el('div', 'deck-warning deck53-code-error');
      error.dataset.testid = 'deck-code-error';
      const copyBtn = btn('コードをコピー', 'deck-code-copy', async () => {
        exportArea.select();
        try {
          await navigator.clipboard.writeText(codeText);
          error.textContent = 'コピーしました。';
        } catch {
          error.textContent = '選択したコードを手動でコピーしてください。';
        }
      });
      const importBtn = btn('コードを読み込む', 'deck-code-import-btn', () => {
        try {
          const decoded = importDeckCode(profile, importArea.value);
          const lawUnlocked = !decoded.lawId ||
            profUnlockedLaws().has(decoded.lawId);
          const importLawId = lawUnlocked ? (decoded.lawId ?? null) : null;
          const lawNotice = lawUnlocked ? ''
            : `コード内の世界法則「${lawName(decoded.lawId)}」は未解放のため` +
              '未装備で読み込みました。';
          const hasEmptySlot =
            listSavedDecks(profile, leaderId).length < DECK_SLOTS_PER_LEADER;
          if (hasEmptySlot) {
            startDraft({ name: decoded.name, counts: decoded.cards,
              coverCardId: decoded.coverCardId, lawId: importLawId,
              autoInfo: null, warnings: [] },
              'デッキコードを読み込みました。保存で空き枠へ登録されます。' + lawNotice);
          } else {
            loadDeckRoomDraft(leaderId, deck, {
              name: decoded.name, counts: decoded.cards,
              coverCardId: decoded.coverCardId, lawId: importLawId,
              message: '空き枠がないため、このデッキへの上書きとして' +
                '読み込みました。保存時に確認します。' + lawNotice,
            });
            render();
          }
        } catch (e) {
          error.textContent = e.message;
        }
      }, 'primary');
      dialog.append(title('デッキコード'),
        note('カードID・枚数・名前・代表カード・装備法則のみを含みます。' +
          '所持不足のコードは不足分を明示して取り込みません。'),
        el('div', 'deck-analysis-label', '発行・共有'),
        exportArea, rowOf(copyBtn),
        el('div', 'deck-analysis-label', '読込'),
        importArea, error, rowOf(importBtn, cancelBtn('閉じる')));
      return;
    }
    if (d.type === 'delete') {
      const deck = getSavedDeck(profile, d.deckId);
      dialog.append(title(`デッキ「${deck?.name || ''}」を削除しますか？`),
        note('削除した保存デッキは戻せません。'),
        rowOf(
          btn('削除する', 'deck-delete-confirm', () => {
            try {
              const c = commitSave('デッキ削除', () =>
                deleteSavedDeck(profile, d.deckId));
              if (!c.ok) throw c.error;
              st.dialog = null;
              st.message = 'デッキを削除しました。';
            } catch (e) {
              st.dialog = null;
              st.message = `削除できません：${e.message}`;
            }
            render();
          }, 'danger'),
          cancelBtn()));
      return;
    }
    if (d.type === 'overwrite') {
      const saved = getSavedDeck(profile, st.deckId);
      dialog.append(
        title(`「${saved?.name || st.name}」を上書き保存しますか？`),
        note('保存済みの編成は新しい内容に置き換わります。'),
        rowOf(
          btn('上書き保存', 'deck-overwrite-confirm', () => {
            st.dialog = null;
            if (deckRoomSaveDraft()) render();
            else { refreshDialog(); refreshMessage(); }
          }, 'primary'),
          cancelBtn()));
      return;
    }
    if (d.type === 'unsaved' && st.pendingAction) {
      const canSave = deckWarnings(st.counts, editDeckSize).length === 0 && !!st.name.trim();
      dialog.append(title('未保存の変更があります'),
        note(canSave ? '編成を保存してから移動しますか？'
          : `${editDeckSize}枚編成が完成していないため確定できません。破棄して戻りますか？`));
      const saveGo = btn('保存して移動', 'deck-unsaved-save', () => {
        const action = st.pendingAction;
        st.pendingAction = null; st.dialog = null;
        if (deckRoomSaveDraft()) action(); else render();
      }, 'primary');
      saveGo.disabled = !canSave;
      dialog.append(rowOf(saveGo,
        btn('破棄して移動', 'deck-unsaved-discard', () => {
          const action = st.pendingAction;
          st.pendingAction = null; st.dialog = null;
          action();
        }),
        btn('キャンセル', 'deck-dialog-cancel', () => {
          st.pendingAction = null; closeDialog();
        })));
      return;
    }
    dialog.hidden = true;
  }


  // ---------- 選択画面（Phase 05.9: 左20%リーダー／中央55% 9枠／右25%操作） ----------
  // 大型ポップアップは廃止。スロット選択で右パネルだけが更新され、
  // 画面全体を暗くしない。選択だけでは使用デッキを変更しない。
  if (st.mode === 'select') {
    const decks = listSavedDecks(profile, leaderId);
    const selectedId = profile.deckRoom.selectedDeckIdByLeader[leaderId];
    if (!(st.selectSlot >= 0 && st.selectSlot < DECK_SLOTS_PER_LEADER))
      st.selectSlot = Math.max(0, decks.findIndex(d => d.deckId === selectedId));
    const header = el('div', 'deck53-select-head deck59-head');
    header.append(lawRowEl(st, refreshMessage));
    const savedCount = el('div', 'deck53-saved-count',
      `保存 ${decks.length} / ${DECK_SLOTS_PER_LEADER}`);
    savedCount.dataset.testid = 'deck-saved-count';
    savedCount.dataset.count = String(decks.length);
    header.append(savedCount);
    stage.append(header);

    const leaderPanel = el('div', 'deck53-leader-panel deck59-leader');
    leaderPanel.dataset.testid = 'deck-leader-window';
    const portrait = portraitFor({ leaderId, name: leaderName(leaderId) });
    if (portrait) {
      const img = imgEl(portrait, 'deck-leader-portrait deck53-portrait',
        leaderName(leaderId));
      img.dataset.testid = 'deck-leader-portrait';
      img.dataset.leaderId = leaderId;
      leaderPanel.append(img);
    }
    const leaderLevel = leaderLevelOf(profile, leaderId);
    const leaderDef = resolveLeader(leaderId, leaderLevel);
    const leaderInfo = el('div', 'deck-leader-info deck53-leader-info');
    leaderInfo.dataset.testid = 'deck-leader-info';
    leaderInfo.append(
      el('div', 'deck-leader-name', `${leaderName(leaderId)} Lv${leaderLevel}`),
      el('div', 'deck-leader-ability',
        `最大HP ${leaderDef.maxHp}／${leaderDef.passive?.text || ''}`),
      el('div', 'deck-leader-ability', leaderDef.active?.text || ''));
    leaderPanel.append(leaderInfo, leaderSwitchEl(st, refreshMessage));
    stage.append(leaderPanel);

    const grid = el('div', 'deck53-slot-grid deck59-grid');
    grid.dataset.testid = 'deck-slot-grid';
    for (let i = 0; i < DECK_SLOTS_PER_LEADER; i++) {
      const deck = decks[i];
      const isFocus = st.selectSlot === i;
      if (deck) {
        const isSelected = selectedId === deck.deckId;
        const slot = btn('', 'deck-slot', () => {
          st.selectSlot = i; st.dialog = null; render();
        }, 'deck53-slot' + (isFocus ? ' focus' : '') +
          (isSelected ? ' in-use' : ''));
        slot.dataset.deckId = deck.deckId;
        slot.dataset.slot = String(i);
        slot.setAttribute('aria-pressed', String(isFocus));
        const coverId = deckCoverCardId(profile, deck);
        if (coverId) {
          const cover = cardEl(coverId, { cls: 'deck53-slot-cover',
            level: profCardLevel(coverId) });
          cover.dataset.testid = 'deck-slot-cover';
          cover.dataset.cardId = coverId;
          slot.append(cover);
        }
        const info = el('span', 'deck53-slot-info');
        info.append(
          el('span', 'deck53-slot-name', deck.name),
          el('span', 'deck53-slot-meta',
            `${deckTotalCount(deck.cards)} / ${PLAYER_DECK_SIZE}枚` +
            `・平均Lv${deckAverageLevel(profile, deck.cards).toFixed(1)}`),
          el('span', 'deck53-slot-cover-name',
            coverId ? `代表：${cardName(coverId)}` : ''),
          el('span', 'deck53-slot-law',
            deck.lawId ? `📜 ${lawName(deck.lawId)}` : '装備法則：未装備'));
        if (isSelected)
          info.append(el('span', 'deck53-slot-badge', '◆ 使用中'));
        slot.append(info);
        grid.append(slot);
      } else {
        const slot = btn('', 'deck-slot-empty', () => {
          st.selectSlot = i; st.dialog = null; render();
        }, 'deck53-slot empty' + (isFocus ? ' focus' : ''));
        slot.dataset.slot = String(i);
        slot.setAttribute('aria-pressed', String(isFocus));
        slot.append(el('span', 'deck53-slot-plus', '＋'),
          el('span', 'deck53-slot-empty-label', '空きデッキ枠'));
        grid.append(slot);
      }
    }
    stage.append(grid);

    // 右パネル: 選択デッキの詳細・操作／空き枠の構築方法
    const panel = el('div', 'deck59-panel');
    panel.dataset.testid = 'deck-select-panel';
    const focusDeck = decks[st.selectSlot];
    if (focusDeck) {
      const isSelected = selectedId === focusDeck.deckId;
      const coverId = deckCoverCardId(profile, focusDeck);
      panel.dataset.deckId = focusDeck.deckId;
      if (coverId) {
        const cover = cardEl(coverId, { cls: 'deck59-panel-cover',
          level: profCardLevel(coverId) });
        cover.dataset.testid = 'deck-panel-cover';
        cover.dataset.cardId = coverId;
        panel.append(cover);
      }
      const panelName = el('div', 'deck59-panel-name', focusDeck.name);
      panelName.dataset.testid = 'deck-panel-name';
      const panelMeta = el('div', 'deck59-panel-meta',
        `${deckTotalCount(focusDeck.cards)} / ${PLAYER_DECK_SIZE}枚` +
        `　平均Lv${deckAverageLevel(profile, focusDeck.cards).toFixed(1)}` +
        (coverId ? `　代表：${cardName(coverId)}` : ''));
      panelMeta.dataset.testid = 'deck-panel-meta';
      panel.append(panelName, panelMeta);
      if (isSelected) {
        const badge = el('div', 'deck59-panel-badge', '◆ 使用中');
        badge.dataset.testid = 'deck-panel-in-use';
        panel.append(badge);
      }
      const lawBox = el('div', 'deck59-law-box');
      lawBox.dataset.testid = 'deck-panel-law';
      lawBox.append(el('div', 'deck59-law-current',
        focusDeck.lawId ? `📜 装備中：${lawName(focusDeck.lawId)}`
          : '装備法則：未装備'));
      if (focusDeck.lawId) {
        const lawFile = worldLawAssetFile(focusDeck.lawId);
        if (lawFile) {
          const limg = imgEl(lawFile, 'deck59-law-img',
            lawName(focusDeck.lawId));
          limg.dataset.testid = 'deck-law-img';
          lawBox.append(limg);
        }
        lawBox.append(el('div', 'deck59-law-text', lawText(focusDeck.lawId)));
      }
      const lawBtns = el('div', 'deck59-law-btns');
      const mkLawBtn = (lawId, label, unlocked) => {
        const b = btn(label, 'deck-law-equip', () => {
          if (!unlocked) {
            st.message = 'この法則は未解放のため装備できません。';
            refreshMessage(); return;
          }
          try {
            const committed = commitSave('世界法則装備', () =>
              setSavedDeckLaw(profile, focusDeck.deckId, lawId));
            if (!committed.ok) throw committed.error;
            st.message = lawId
              ? `「${focusDeck.name}」に「${lawName(lawId)}」を装備しました。`
              : `「${focusDeck.name}」の法則装備を外しました。`;
          } catch (e) { st.message = `装備できません：${e.message}`; }
          render();
        }, 'deck59-law-btn' +
          ((focusDeck.lawId ?? null) === lawId ? ' selected' : '') +
          (unlocked ? '' : ' locked'));
        b.dataset.lawId = lawId || '';
        b.dataset.deckId = focusDeck.deckId;
        return b;
      };
      lawBtns.append(mkLawBtn(null, '未装備', true));
      for (const law of Object.values(WORLD_LAWS)) {
        const unlocked = profUnlockedLaws().has(law.lawId);
        const lb = mkLawBtn(law.lawId,
          unlocked ? `📜 ${law.name}` : `🔒 ${law.name}`, unlocked);
        if (!unlocked && law.unlock)
          lb.title = `解放条件：${law.unlock.countryId === 'magic'
            ? '魔法の国' : 'おもちゃの国'}Normal初回クリア`;
        lawBtns.append(lb);
      }
      lawBox.append(lawBtns);
      panel.append(lawBox);
      const item = (testid, label, onClick, cls = '') =>
        btn(label, testid, onClick, 'deck59-op ' + cls);
      const useBtn = item('deck-menu-use', '使用デッキに設定', () => {
        const c = commitSave('デッキ選択', () =>
          selectSavedDeck(profile, focusDeck.deckId));
        if (!c.ok) { st.message = `保存できません：${c.error.message}`; render(); return; }
        st.message = `「${focusDeck.name}」を使用デッキに設定しました。`;
        render();
      });
      useBtn.disabled = isSelected;
      const deleteBtn = item('deck-menu-delete', '削除', () => {
        st.dialog = { type: 'delete', deckId: focusDeck.deckId };
        refreshDialog();
      }, 'deck59-op-danger');
      deleteBtn.disabled = decks.length <= 1;
      panel.append(
        item('deck-menu-edit', 'デッキを編集', () => {
          loadDeckRoomDraft(leaderId, focusDeck);
          render();
        }, 'deck59-op-primary'),
        useBtn,
        item('deck-menu-detail', '詳細・分析', () => {
          st.dialog = { type: 'detail', deckId: focusDeck.deckId };
          refreshDialog();
        }));
      const small = el('div', 'deck59-op-small');
      small.append(
        item('deck-menu-rename', '名前変更', () => {
          st.dialog = { type: 'rename', deckId: focusDeck.deckId };
          refreshDialog();
        }),
        item('deck-menu-cover', '代表カード変更', () => {
          st.dialog = { type: 'cover', deckId: focusDeck.deckId };
          refreshDialog();
        }),
        item('deck-menu-code', 'デッキコード発行・共有／読込', () => {
          st.dialog = { type: 'code', deckId: focusDeck.deckId };
          refreshDialog();
        }),
        deleteBtn);
      panel.append(small);
      if (deleteBtn.disabled)
        panel.append(el('div', 'deck59-panel-note',
          '最後の1枠は削除できません（出発デッキを残すため）。'));
    } else {
      panel.append(el('div', 'deck59-panel-plus', '＋'),
        el('div', 'deck59-panel-name', '空きデッキ枠'),
        el('div', 'deck59-panel-meta', '新しいデッキの作り方'));
      const mk = (testid, label, desc, onClick) => {
        const b = btn('', testid, onClick, 'deck59-op deck59-method');
        b.append(el('span', 'deck59-method-label', label),
          el('span', 'deck59-method-desc', desc));
        return b;
      };
      panel.append(
        mk('deck-create-manual', '自分で構築', '0枚から自由に編成', () =>
          startDraft(buildDeckDraft(profile, { leaderId, method: 'manual' }))),
        mk('deck-create-copy', 'デッキ複製', '保存済みデッキを選んで複製', () => {
          st.dialog = { type: 'copy-source' }; refreshDialog();
        }),
        mk('deck-create-auto', 'おまかせ編成', '所持カードから自動構築', () =>
          startDraft(buildDeckDraft(profile, { leaderId, method: 'auto' }))),
        mk('deck-create-theme', 'テーマ別編成', 'テーマを選んで自動構築', () => {
          st.dialog = { type: 'theme' }; refreshDialog();
        }));
      panel.append(el('div', 'deck59-panel-note',
        '保存を確定するまで空き枠には書き込まれません。'));
    }
    stage.append(panel);

    const footer = el('div', 'deck53-footer');
    footer.append(
      btn('← 境界駅へ戻る', 'back-station', backStation, 'deck-back-btn'),
      message,
      btn('修復工房へ →', 'deck-to-workshop', () => goWorkshop(),
        'deck-to-workshop-btn'));
    stage.append(footer, flash, dialog);
    section.append(stage);
    root.append(section);
    refreshMessage();
    refreshDialog();
    if (st.savedFlash) setTimeout(() => {
      flash.classList.remove('show');
      if (deckRoomState) deckRoomState.savedFlash = false;
    }, fxSpeed === 'skip' ? 60 : 1400);
    return;
  }

  // ---------- 編集画面（C案） ----------
  const header = el('div', 'deck53-edit-head');
  const backSelectBtn = btn(
    runMode ? '← キャンセル' : '← デッキ一覧', 'deck-back-select', () => {
    if (runMode) {
      deckRoomGuard(() =>
        closeRunDeckEdit(runMode === 'reward' ? 'exchange' : 'bossprep'));
    } else {
      deckRoomGuard(() => { deckRoomSelectState(leaderId); render(); });
    }
  }, 'deck53-head-btn');
  const nameInput = document.createElement('input');
  nameInput.type = 'text'; nameInput.value = st.name; nameInput.maxLength = 24;
  nameInput.dataset.testid = 'deck-name-input';
  nameInput.setAttribute('aria-label', 'デッキ名');
  nameInput.addEventListener('input', () => {
    st.name = nameInput.value; refreshSaveState();
  });
  if (runMode) { nameInput.readOnly = true; nameInput.disabled = true; }
  const countLabel = el('span', 'deck-count-label deck53-count');
  countLabel.dataset.testid = 'deck-count';
  const toWorkshopBtn = btn('修復工房へ →', 'deck-to-workshop', () =>
    goWorkshop({ owned: ownedList.scrollTop, strip: stripList.scrollTop }),
    'deck-to-workshop-btn deck53-head-btn');
  // 冒険中は工房移動・恒久強化不可のためボタンを出さない
  if (runMode) header.append(backSelectBtn, nameInput, countLabel, message);
  else header.append(backSelectBtn, nameInput, countLabel, message, toWorkshopBtn);
  stage.append(header);

  const filterBar = el('div', 'deck53-filter-bar');
  const search = document.createElement('input');
  search.type = 'search'; search.placeholder = '名前・能力文・タグで検索';
  search.value = st.filter.query;
  search.dataset.testid = 'deck-search';
  search.setAttribute('aria-label', 'カード検索');
  search.addEventListener('input', () => {
    st.filter.query = search.value; refreshOwned();
  });
  filterBar.append(search);
  const mkSelect = (testid, label, values, current, onChange) => {
    const sel = document.createElement('select');
    sel.dataset.testid = testid; sel.setAttribute('aria-label', label);
    for (const [v, text] of values) {
      const o = document.createElement('option');
      o.value = v; o.textContent = text; o.selected = v === current;
      sel.append(o);
    }
    sel.addEventListener('change', () => { onChange(sel.value); refreshOwned(); });
    return sel;
  };
  filterBar.append(
    mkSelect('deck-filter-faction', '国',
      factionFilterOptions('全国'),
      st.filter.faction, v => { st.filter.faction = v; }),
    mkSelect('deck-filter-kind', '種別',
      [['all', '全種別'], ['unit', 'ユニット'], ['spell', 'スペル']],
      st.filter.kind, v => { st.filter.kind = v; }),
    mkSelect('deck-filter-rarity', 'レア度',
      [['all', '全レア度'], ['N', 'N'], ['R', 'R'], ['SR', 'SR'], ['UR', 'UR']],
      st.filter.rarity, v => { st.filter.rarity = v; }),
    mkSelect('deck-filter-cost', 'コスト',
      [['all', '全コスト'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'],
        ['5', '5'], ['6', '6'], ['7+', '7+']],
      st.filter.cost, v => { st.filter.cost = v; }),
    mkSelect('deck-filter-tag', 'シナジータグ',
      [['all', '全タグ'],
        ...SYNERGY_TAGS.map(t => [t.id, t.label])],
      st.filter.tag, v => { st.filter.tag = v; }),
    mkSelect('deck-filter-owned', '所持状態',
      [['all', '所持:全て'], ['full', '所持3枚'], ['partial', '所持2枚以下']],
      st.filter.ownedState, v => { st.filter.ownedState = v; }),
    mkSelect('deck-filter-indeck', '編成状態',
      [['all', '編成:全て'], ['in', '編成済み'], ['out', '未編成'],
        ['addable', '追加可能']],
      st.filter.inDeckState, v => { st.filter.inDeckState = v; }),
    mkSelect('deck-filter-level', 'Lv',
      [['all', '全Lv'], ['1', 'Lv1'], ['2-4', 'Lv2-4'],
        ['5-9', 'Lv5-9'], ['10', 'Lv10']],
      st.filter.level, v => { st.filter.level = v; }),
    mkSelect('deck-sort', '並び替え',
      DECK_SORTS.map(s => [s.id, s.label]),
      st.filter.sort, v => { st.filter.sort = v; }));
  stage.append(filterBar);

  const ownedList = el('div', 'deck53-owned-grid');
  ownedList.dataset.testid = 'deck-owned-list';
  ownedList.dataset.drop = 'owned';
  stage.append(ownedList);

  // Phase 06.7.2: カード詳細は右側常設パネルを廃止し、初期非表示。
  // カード画像クリック／タップ時のみ画面中央にポップアップ表示する。
  const detailOverlay = el('div', 'deck-detail-overlay');
  detailOverlay.dataset.testid = 'deck-detail-overlay';
  detailOverlay.hidden = true;
  const detailWrap = el('div', 'deck53-detail deck-detail-popup');
  detailWrap.dataset.testid = 'deck-detail-card';
  detailWrap.setAttribute('role', 'dialog');
  detailWrap.setAttribute('aria-modal', 'true');
  detailOverlay.append(detailWrap);
  detailOverlay.addEventListener('click', ev => {
    if (ev.target === detailOverlay) closeDeckDetail();
  });
  stage.append(detailOverlay);

  const strip = el('div', 'deck53-strip');
  strip.dataset.drop = 'deck';
  const stripHead = el('div', 'deck53-strip-head');
  const warnBox = el('div', 'deck-warnings deck53-warnings');
  warnBox.dataset.testid = 'deck-warnings';
  const undoBtn = btn('↩ 戻す', 'deck-undo', () => {
    st.history = undoDeckHistory(st.history);
    st.counts = { ...st.history.present };
    refreshAll();
  }, 'deck-mini-btn');
  const redoBtn = btn('↪ 進む', 'deck-redo', () => {
    st.history = redoDeckHistory(st.history);
    st.counts = { ...st.history.present };
    refreshAll();
  }, 'deck-mini-btn');
  const analysisBtn = btn('分析', 'deck-analysis-toggle', () => {
    st.analysisOpen = !st.analysisOpen; refreshAnalysis();
  }, 'deck-mini-btn');
  const saveBtn = btn(runMode
    ? (runMode === 'tutorial' ? '編成を確定する'
      : runMode === 'reward' ? '確定して冒険へ戻る' : '確定してボス前準備へ戻る')
    : '編成を保存', 'deck-save', () => {
    if (!runMode && st.deckId && deckRoomDirty()) {
      st.dialog = { type: 'overwrite' };
      refreshDialog();
      return;
    }
    if (deckRoomSaveDraft()) render(); else refreshMessage();
  }, 'deck-save-btn primary');
  stripHead.append(warnBox, undoBtn, redoBtn, analysisBtn, saveBtn);
  const stripList = el('div', 'deck53-strip-list');
  stripList.dataset.testid = 'deck-current-list';
  strip.append(stripHead, stripList);
  stage.append(strip);

  const analysis = el('div', 'deck-analysis deck53-analysis');
  analysis.dataset.testid = 'deck-analysis';
  analysis.hidden = true;
  stage.append(analysis, flash, dialog);
  section.append(stage);
  root.append(section);

  stage.addEventListener('keydown', ev => {
    if (!(ev.ctrlKey || ev.metaKey)) return;
    if (ev.target.closest('input, textarea, select')) return;
    if (ev.key.toLowerCase() === 'z' && !ev.shiftKey) {
      ev.preventDefault(); undoBtn.click();
    } else if (ev.key.toLowerCase() === 'y' ||
        (ev.key.toLowerCase() === 'z' && ev.shiftKey)) {
      ev.preventDefault(); redoBtn.click();
    }
  });

  const clickSuppressed = () => Date.now() < deckSuppressClickUntil;
  function applyCounts(next) {
    st.counts = next;
    st.history = pushDeckHistory(st.history, next);
    st.message = '';
    refreshAll();
  }
  function tryAdd(cardId) {
    const check = canAddToDeck(profile, st.counts, cardId, editDeckSize);
    if (!check.ok) { st.message = check.reason; refreshMessage(); return false; }
    applyCounts(addToDeckCounts(profile, st.counts, cardId, editDeckSize));
    return true;
  }
  function tryRemove(cardId) {
    const next = removeFromDeckCounts(st.counts, cardId);
    if (!next) return false;
    applyCounts(next);
    return true;
  }
  function wireDrag(node, cardId, from) {
    node.draggable = true;
    node.addEventListener('dragstart', ev => {
      deckDragInfo = { cardId, from };
      ev.dataTransfer?.setData('text/plain', cardId);
      if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
      node.classList.add('dragging');
    });
    node.addEventListener('dragend', () => {
      deckDragInfo = null;
      deckSuppressClickUntil = Date.now() + 250;
      node.classList.remove('dragging');
      stage.querySelectorAll('.drop-target')
        .forEach(n => n.classList.remove('drop-target'));
    });
  }
  // Phase 06.7.2: カード本体クリック／タップ・右クリック・長押し・
  // Enter/Space（共通kb基盤）で中央詳細ポップアップを開く。
  // ホバー（mouseenter）での自動表示は廃止。枚数変更は＋/−ボタンのみ。
  let detailTrigger = null;
  function openDeckDetail(cardId, trigger = null) {
    st.detailCardId = cardId;
    detailTrigger = trigger;
    refreshDetail();
    detailWrap.querySelector('[data-testid="deck-detail-close"]')
      ?.focus({ preventScroll: true });
  }
  function closeDeckDetail() {
    // 編成・スクロール・検索条件は再描画せずそのまま保持する
    st.detailCardId = null;
    refreshDetail();
    if (detailTrigger?.isConnected)
      detailTrigger.focus({ preventScroll: true });
    detailTrigger = null;
  }
  function wireCardDetail(node, cardId, label) {
    node.setAttribute('role', 'button');
    node.tabIndex = 0;
    node.setAttribute('aria-label', label);
    const openDetail = () => {
      deckSuppressClickUntil = Date.now() + 350;
      openDeckDetail(cardId, node);
    };
    node.addEventListener('contextmenu', ev => {
      ev.preventDefault(); ev.stopPropagation(); openDetail();
    });
    let pressTimer = null;
    const clearPress = () => { if (pressTimer) clearTimeout(pressTimer); pressTimer = null; };
    node.addEventListener('pointerdown', ev => {
      if (ev.pointerType === 'mouse') return;
      if (ev.target.closest('button')) return;
      clearPress();
      pressTimer = setTimeout(openDetail, 550);
    });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave'])
      node.addEventListener(t, clearPress);
    // カード画像クリック／タップで詳細。＋/−等のボタン操作では開かない。
    // ドラッグ・長押し直後のクリックは抑制（deckSuppressClickUntil）。
    node.addEventListener('click', ev => {
      if (ev.target.closest('button')) return;
      if (!clickSuppressed()) openDeckDetail(cardId, node);
    });
  }
  // ＋/−/詳細ボタンはTab到達時のEnter/Spaceを共通kb基盤に奪わせず
  // ネイティブのボタン決定で枚数変更できるようにする
  function wireOpsKey(b) {
    b.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === ' ') ev.stopPropagation();
    });
  }
  for (const [board, target] of [[ownedList, 'owned'], [strip, 'deck']]) {
    board.addEventListener('dragover', ev => {
      if (!deckDragInfo) return;
      ev.preventDefault();
      board.classList.add('drop-target');
    });
    board.addEventListener('dragleave', () =>
      board.classList.remove('drop-target'));
    board.addEventListener('drop', ev => {
      ev.preventDefault();
      board.classList.remove('drop-target');
      if (!deckDragInfo) return;
      const { cardId, from } = deckDragInfo;
      deckDragInfo = null;
      deckSuppressClickUntil = Date.now() + 250;
      if (target === 'deck' && from === 'owned') tryAdd(cardId);
      else if (target === 'owned' && from === 'deck') tryRemove(cardId);
    });
  }
  function refreshSaveState() {
    const total = deckTotalCount(st.counts);
    countLabel.textContent = `${total} / ${editDeckSize}枚` +
      (deckRoomDirty() ? (runMode ? '（未確定）' : '（未保存）') : '');
    countLabel.dataset.total = String(total);
    countLabel.dataset.dirty = String(deckRoomDirty());
    const warnings = deckWarnings(st.counts, editDeckSize);
    warnBox.innerHTML = '';
    for (const w of warnings)
      warnBox.append(el('div', 'deck-warning', `⚠ ${w}`));
    if (!warnings.length)
      warnBox.append(el('div', 'deck-warning ok',
        runMode ? '✓ 確定できる編成です' : '✓ 保存できる編成です'));
    saveBtn.disabled = warnings.length > 0 || !st.name.trim();
    undoBtn.disabled = !st.history.past.length;
    redoBtn.disabled = !st.history.future.length;
    analysisBtn.textContent = st.analysisOpen ? '分析を閉じる' : '分析';
    refreshMessage();
  }
  function refreshOwned() {
    const scroll = ownedList.scrollTop;
    ownedList.innerHTML = '';
    const entries = sortOwnedCards(
      filterOwnedCards(ownedCardEntries(profile, st.counts, editLevelOf), st.filter),
      st.filter.sort);
    ownedList.dataset.count = String(entries.length);
    if (!entries.length)
      ownedList.append(el('div', 'deck-empty', '該当する所持カードがありません'));
    for (const entry of entries) {
      const { def } = entry;
      const canAdd = canAddToDeck(profile, st.counts, entry.cardId, editDeckSize).ok;
      const item = el('div', 'deck53-owned-item' + (canAdd ? '' : ' full') +
        (entry.inDeck ? ' in-deck' : ''));
      item.dataset.testid = 'deck-owned-card';
      item.dataset.cardId = entry.cardId;
      item.title = 'クリックで詳細／＋・−で枚数変更';
      const face = cardEl(entry.cardId,
        { cls: 'deck53-owned-face', def });
      face.dataset.testid = 'deck-owned-face';
      const meta = el('div', 'deck53-owned-meta',
        `Lv${entry.level}・所持×${entry.owned}・編成×${entry.inDeck}`);
      const ops = el('div', 'deck53-owned-ops');
      const minus = btn('−', 'deck-remove-btn', ev => {
        ev.stopPropagation();
        if (!clickSuppressed()) tryRemove(entry.cardId);
      }, 'deck-mini-btn');
      minus.dataset.cardId = entry.cardId;
      minus.disabled = !entry.inDeck;
      minus.setAttribute('aria-label', `${def.name}を1枚外す`);
      const detailBtn = btn('詳細', 'deck-detail-btn', ev => {
        ev.stopPropagation();
        openDeckDetail(entry.cardId, item);
      }, 'deck-mini-btn');
      detailBtn.dataset.cardId = entry.cardId;
      const addBtn = btn('＋', 'deck-add-btn', ev => {
        ev.stopPropagation();
        if (!clickSuppressed()) tryAdd(entry.cardId);
      }, 'deck-mini-btn add');
      addBtn.dataset.cardId = entry.cardId;
      addBtn.disabled = !canAdd;
      addBtn.setAttribute('aria-label', `${def.name}を追加`);
      for (const b of [minus, detailBtn, addBtn]) {
        b.dataset.kbSkip = ''; wireOpsKey(b);
      }
      ops.append(minus, detailBtn, addBtn);
      item.append(face, meta, ops);
      wireCardDetail(item, entry.cardId,
        `${def.name}。Enterで詳細表示、＋・−ボタンで枚数変更`);
      wireDrag(item, entry.cardId, 'owned');
      ownedList.append(item);
    }
    ownedList.scrollTop = scroll;
  }
  function refreshStrip() {
    const scroll = stripList.scrollLeft;
    stripList.innerHTML = '';
    const entries = deckEntries(profile, st.counts, editLevelOf);
    stripList.dataset.unique = String(entries.length);
    stripList.dataset.total = String(deckTotalCount(st.counts));
    if (!entries.length)
      stripList.append(el('div', 'deck-empty deck53-strip-empty',
        '編成済みカードはここに表示されます'));
    for (const entry of entries) {
      const item = el('div', 'deck53-strip-item');
      item.dataset.testid = 'deck-card';
      item.dataset.cardId = entry.cardId;
      item.dataset.count = String(entry.count);
      item.title = 'クリックで詳細／＋・−で枚数変更';
      const face = cardEl(entry.cardId,
        { cls: 'deck53-strip-face', def: entry.def });
      // Phase 05.8: 大きな重なりバッジを廃止し、修復工房一覧と同じく
      // カード下に左「Lv.x」右「×n」を小さく表示する
      const meta = el('div', 'deck53-strip-meta');
      meta.dataset.testid = 'deck-strip-meta';
      meta.append(el('span', 'deck53-strip-lv',
        entry.level >= CARD_MAX_LEVEL ? 'Lv.MAX' : `Lv.${entry.level}`),
        el('span', 'deck53-strip-count', `×${entry.count}`));
      const ops = el('div', 'deck53-strip-ops');
      const minus = btn('−', 'deck-remove-btn', ev => {
        ev.stopPropagation();
        if (!clickSuppressed()) tryRemove(entry.cardId);
      }, 'deck-mini-btn');
      minus.dataset.cardId = entry.cardId;
      const plus = btn('＋', 'deck-add-btn', ev => {
        ev.stopPropagation();
        if (!clickSuppressed()) tryAdd(entry.cardId);
      }, 'deck-mini-btn add');
      plus.dataset.cardId = entry.cardId;
      plus.disabled = !canAddToDeck(profile, st.counts, entry.cardId, editDeckSize).ok;
      for (const b of [minus, plus]) { b.dataset.kbSkip = ''; wireOpsKey(b); }
      ops.append(minus, plus);
      item.append(face, meta, ops);
      wireCardDetail(item, entry.cardId,
        `${entry.def.name} Lv${entry.level} ${entry.count}枚編成。` +
        'Enterで詳細表示、＋・−ボタンで枚数変更');
      wireDrag(item, entry.cardId, 'deck');
      stripList.append(item);
    }
    stripList.scrollLeft = scroll;
  }
  function refreshDetail() {
    detailWrap.innerHTML = '';
    const cardId = st.detailCardId;
    if (!cardId || !safeCard(cardId)) { detailOverlay.hidden = true; return; }
    detailOverlay.hidden = false;
    const level = runMode ? runDeckLevelOf(cardId) : profCardLevel(cardId);
    const def = resolvedDef(cardId, runMode ? level : undefined);
    detailWrap.setAttribute('aria-label', `${def.name}の詳細`);
    const head = el('div', 'deck-detail-head');
    head.append(el('span', 'deck-detail-name', def.name),
      btn('×', 'deck-detail-close-x', () => closeDeckDetail(),
        'deck-detail-x'));
    const card = cardEl(cardId, { cls: 'deck-detail-face', level });
    card.dataset.testid = 'deck-detail-face';
    card.dataset.cardId = cardId;
    const tags = synergyTagsOf(def)
      .map(t => SYNERGY_TAG_LABELS[t]).join('・');
    const info = el('div', 'deck-detail-info');
    info.append(
      el('div', 'deck53-detail-meta',
        `${def.rarity}・${factionLabel(def)}・` +
        `${def.kind === 'unit' ? 'ユニット' : 'スペル'}`),
      el('div', 'deck-detail-lv',
        level >= CARD_MAX_LEVEL ? 'Lv.MAX' : `Lv.${level}`),
      el('div', 'deck-detail-stats',
        `コスト ${def.cost}` +
        (def.kind === 'unit' ? `　攻撃力 ${def.atk}　HP ${def.hp}` : '')),
      el('div', 'deck-detail-effect-label', 'カード効果'),
      el('div', 'deck53-detail-text', cardFullText(def)));
    if (tags) info.append(el('div', 'deck53-detail-tags', `タグ：${tags}`));
    const counts = el('div', 'deck-detail-counts');
    const countRow = (label, n, testid) => {
      const row = el('div', 'deck-detail-count-row');
      row.dataset.testid = testid;
      row.append(el('span', '', label), el('span', '', `${n}枚`));
      return row;
    };
    counts.append(
      countRow('所持枚数', ownedOf(cardId), 'deck-detail-owned-count'),
      countRow('編成枚数', st.counts[cardId] || 0, 'deck-detail-indeck-count'));
    info.append(counts);
    if (!runMode) {
      const upBtn = btn('↑ このカードを強化', 'deck-to-workshop-card', () => {
        st.scroll = { owned: ownedList.scrollTop, strip: stripList.scrollLeft };
        st.detailCardId = null; // 戻った際に詳細を再表示しない
        workshopSelected = cardId; workshopMode = 'one';
        workshopView = 'detail'; workshopReturnDeck = true;
        facility = 'workshop'; screen = 'station';
        trackEvent('facility_enter', { facility_id: 'workshop' });
        render(); window.scrollTo({ top: 0 });
      }, 'deck-mini-btn deck-detail-upgrade');
      upBtn.dataset.cardId = cardId;
      info.append(upBtn);
    }
    const body = el('div', 'deck-detail-body');
    body.append(card, info);
    detailWrap.append(head, body,
      btn('閉じる', 'deck-detail-close', () => closeDeckDetail(),
        'deck-detail-close-btn'));
  }
  function refreshAnalysis() {
    analysis.hidden = !st.analysisOpen;
    analysisBtn.textContent = st.analysisOpen ? '分析を閉じる' : '分析';
    if (!st.analysisOpen) return;
    analysis.innerHTML = '';
    const head = el('div', 'deck-analysis-head');
    head.append(el('span', '', `デッキ分析「${st.name}」`),
      btn('閉じる', 'deck-analysis-close', () => {
        st.analysisOpen = false; refreshAnalysis(); refreshSaveState();
      }, 'deck-mini-btn'));
    analysis.append(head, deckAnalysisContent(st.counts, leaderId, editLevelOf));
    if (st.autoInfo) {
      const box = el('div', 'deck53-auto-info');
      box.dataset.testid = 'deck-auto-info';
      box.append(el('div', 'deck-analysis-label',
        `自動構築（${st.autoInfo.themeLabel}）の採用理由`));
      for (const w of st.autoInfo.warnings)
        box.append(el('div', 'deck-warning', `⚠ ${w}`));
      for (const r of st.autoInfo.reasons) {
        const row = el('div', 'deck53-auto-row');
        row.dataset.cardId = r.cardId;
        row.append(el('span', '', `${r.name}×${r.count}`),
          el('span', 'deck53-auto-reason',
            `${r.score.toFixed(2)}：${r.reason}`));
        box.append(row);
      }
      analysis.append(box);
    }
  }
  function refreshAll() {
    refreshOwned(); refreshStrip(); refreshSaveState();
    if (st.detailCardId) refreshDetail();
    if (st.analysisOpen) refreshAnalysis();
  }
  refreshAll();
  refreshDetail();
  refreshDialog();
  ownedList.scrollTop = st.scroll?.owned || 0;
  stripList.scrollLeft = st.scroll?.strip || 0;

}

// ---------- 切符売り場・交換所・召喚（Phase 03.3E） ----------
// 左=時空召喚機 / 中央=切符購入・路線解放 / 右=記念切符コレクション /
// 手前カウンター=交換所。価格・確率は仮値（設定ファイルで変更可能）。
let ticketState = null;
function ensureTicketState() {
  if (!ticketState) ticketState = {
    panel: null, message: '', busy: false,
    summonPhase: null, // null | 'fx' | 'result'
    summonTimer: null, memorialSelected: null, bannerId: 'normal',
    gachaSession: null, // Phase 47 開帳演出セッション
    specialQty: {}, // Phase 09.2 特別切符の購入数
    questReturn: null, // クエスト出発準備から購入に来た場合の戻り先
  };
  ticketState.specialQty ||= {};
  return ticketState;
}
function ticketMachineEl(cls = '', active = false) {
  const wrap = el('div', `ticket-machine ${cls}${active ? ' active' : ''}`);
  wrap.dataset.testid = 'summon-machine';
  const body = imgEl(ticketOfficeFile('summon.machine.body'),
    'ticket-machine-body', '時空召喚機');
  body.dataset.testid = 'summon-machine-body';
  const ring = imgEl(ticketOfficeFile('summon.machine.ring'),
    'ticket-machine-ring', '');
  ring.dataset.testid = 'summon-machine-ring';
  const core = imgEl(ticketOfficeFile('summon.machine.core'),
    'ticket-machine-core', '');
  core.dataset.testid = 'summon-machine-core';
  wrap.append(body, ring, core);
  return wrap;
}
function ticketCurrencyEl() {
  const st = ticketOfficeStatus(profile);
  const box = el('div', 'ticket-currency');
  box.dataset.testid = 'ticket-currency';
  const item = (assetId, label, value, testid) => {
    const span = el('span', 'ticket-currency-item');
    span.dataset.testid = testid;
    span.append(imgEl(ticketOfficeFile(assetId), 'ticket-currency-icon', ''),
      el('span', '', `${label} ${value}`));
    return span;
  };
  box.append(
    item('currency.gold', '金貨', st.coins, 'currency-gold'),
    item('ticket.summon', '召喚切符', st.summonTickets, 'currency-summon-ticket'),
    item('currency.exchange-point', '交換ポイント',
      st.exchangePoints.normal || 0, 'currency-exchange-point'));
  return box;
}
function ticketPanelShell(st, title, testid) {
  const panel = el('div', 'ticket-panel');
  panel.dataset.testid = testid;
  const head = el('div', 'ticket-panel-head');
  head.append(el('span', 'ticket-panel-title', title),
    btn('閉じる', 'ticket-panel-close', () => {
      if (st.busy) return;
      // Phase 09.2 購入キャンセル時は元の出発準備へ戻る
      if (st.questReturn) { returnToQuestPrep('購入をキャンセルしました。'); return; }
      st.panel = null; st.message = ''; render();
    }, 'small'));
  panel.append(head);
  if (st.message) {
    const msg = el('div', 'ticket-message', st.message);
    msg.dataset.testid = 'ticket-message';
    panel.append(msg);
  }
  return panel;
}
function ticketAction(st, fn, okMessage, onSuccess = null) {
  if (st.busy) return;
  st.busy = true;
  let result = null, succeeded = false;
  try {
    const before = snapshotProfile();
    const committed = commitSave('切符売り場', fn);
    if (!committed.ok) throw committed.error;
    result = committed.result;
    succeeded = true;
    trackResources(before, 'shop');
    st.message = typeof okMessage === 'function'
      ? okMessage(result) : okMessage;
  } catch (e) {
    st.message = e.message;
  } finally {
    st.busy = false;
  }
  // Phase 09.2 購入完了後は出発準備へ戻す等の遷移を許可する
  // （保存失敗時は遷移せず、この画面で再操作できる）。
  if (succeeded && onSuccess) onSuccess(result);
  else render();
}
function ticketRoutesPanel(st) {
  const panel = ticketPanelShell(st, '切符購入・路線解放', 'ticket-routes');
  panel.append(el('p', 'meta',
    '路線解放と出発時のNormal・Hard選択は別々に管理します。' +
    '解放済み路線の再挑戦は無料です。価格は仮値です。'));
  for (const route of routeStatus(profile)) {
    const row = el('div', 'ticket-row');
    row.dataset.testid = `route-${route.countryId}`;
    row.append(el('span', 'ticket-row-name', route.name),
      el('span', 'meta', route.unlocked
        ? '解放済み（永続・再購入不要）'
        : route.implemented
          ? `${route.conditionText}／金貨${route.priceGold}（仮価格）`
          : '未制作・ロック中（購入不可）'));
    if (route.purchasable) {
      const b = btn(`路線を購入（金貨${route.priceGold}）`,
        `route-buy-${route.countryId}`, null, 'small primary');
      guardOnce(b, () => ticketAction(st,
        () => purchaseRoute(profile, route.countryId),
        r => { trackEvent('shop_purchase', { product_id: 'route_' + route.countryId, price_currency: 'gold', price_amount: route.priceGold }); return '路線を解放しました。発着場から出発できます。'; }));
      row.append(b);
    }
    panel.append(row);
  }
  panel.append(el('h4', '', '特別切符（消費型）'));
  panel.append(el('p', 'meta',
    'ピンクの切符は切符ポストのクエスト「贈り物の庭」で、' +
    '勝利した時のみ1枚消費します（敗北・撤退・引き分けでは消費しません）。' +
    'その他の特別切符は特殊ルール未確定のため未実装です。'));
  // Phase 09.2 クエスト出発準備から来た場合は戻り先を明示する
  if (st.questReturn) {
    const banner = el('div', 'ticket-message',
      'クエストの出発準備から購入しています。' +
      '購入完了またはキャンセルで出発準備へ戻ります。');
    banner.dataset.testid = 'quest-purchase-banner';
    panel.append(banner);
  }
  const owned = ticketOfficeStatus(profile).specialTickets;
  for (const def of SPECIAL_TICKETS) {
    const row = el('div', 'ticket-row');
    row.dataset.testid = `special-ticket-${def.ticketId}`;
    const img = imgEl(ticketOfficeFile(def.assetId), 'ticket-img', def.name);
    row.append(img,
      el('span', 'ticket-row-name', def.name),
      el('span', 'meta', `${def.text}／所持 ${owned[def.ticketId] || 0}枚`));
    if (def.implemented) {
      // 購入数（クエスト不足分が初期値。複数購入は一体で確定）
      const qty = Math.max(1, Math.min(99,
        st.specialQty[def.ticketId] || 1));
      st.specialQty[def.ticketId] = qty;
      const qtyBox = el('span', 'gift-qty');
      const minus = btn('−', `special-ticket-qty-minus-${def.ticketId}`,
        () => { st.specialQty[def.ticketId] = Math.max(1, qty - 1); render(); },
        'small');
      minus.disabled = qty <= 1;
      const plus = btn('＋', `special-ticket-qty-plus-${def.ticketId}`,
        () => { st.specialQty[def.ticketId] = Math.min(99, qty + 1); render(); },
        'small');
      const qtyNum = el('span', 'gift-qty-num', String(qty));
      qtyNum.dataset.testid = `special-ticket-qty-${def.ticketId}`;
      qtyBox.append(minus, qtyNum, plus);
      row.append(qtyBox);
      const total = def.priceGold * qty;
      const b = btn(
        `購入（金貨${total}${qty > 1 ? `＝${def.priceGold}×${qty}` : ''}）`,
        `special-ticket-buy-${def.ticketId}`, null, 'small');
      b.disabled = profile.coins < total;
      b.title = b.disabled
        ? `金貨が不足しています（必要${total}／所持${profile.coins}）` : '';
      guardOnce(b, () => ticketAction(st,
        // 購入は共通基盤（切符ポスト側と同一の所持数を参照する）
        () => purchaseQuestTicket(profile, def.ticketId, qty),
        r => { trackEvent('shop_purchase', {
            product_id: 'special_ticket_' + def.ticketId,
            price_currency: 'gold', price_amount: r.totalPrice });
          return `${def.name}を${r.purchased}枚購入しました` +
            `（所持${r.count}枚）。`; },
        // 購入完了後は元の出発準備へ戻り、挑戦可否を再評価する
        // （自動出発はしない）。
        st.questReturn?.ticketId === def.ticketId
          ? r => returnToQuestPrep(
              `${def.name}を${r.purchased}枚購入しました（所持${r.count}枚）。`)
          : null));
      row.append(b);
    } else {
      const b = btn('未実装', `special-ticket-buy-${def.ticketId}`,
        null, 'small');
      b.disabled = true;
      row.append(b);
    }
    panel.append(row);
  }
  if (st.questReturn) {
    const cancel = btn('購入をキャンセルして出発準備へ戻る',
      'quest-purchase-cancel',
      () => returnToQuestPrep('購入をキャンセルしました。'), 'small');
    panel.append(cancel);
  }
  // 従来の切符売り場情報（攻略記録・条件達成報酬）も維持する
  panel.append(el('h4', '', '攻略記録・条件達成報酬'));
  for (const country of COUNTRIES.filter(c => c.playable)) {
    for (const diff of DIFFICULTIES) {
      const stats = countryStats(profile, country.countryId, diff.difficultyId);
      const line = el('p', 'meta', diff.playable
        ? `${country.name} ${diff.name}：クリア ${stats.clears}回／強敵討伐 ${stats.eliteWins}勝` +
          `／中ボス討伐 ${stats.midbossWins}勝／勝利戦闘 ${stats.battlesWon}戦` +
          (stats.firstClear ? '／初回クリア済み' : '')
        : `${country.name} ${diff.name}：未実装（記録なし）`);
      line.dataset.testid = `country-stats-${country.countryId}-${diff.difficultyId}`;
      panel.append(line);
    }
  }
  if (profile.legacyUnknown)
    panel.append(el('p', 'meta',
      '旧セーブから移行したため、移行前の周回数・強敵討伐数は未記録です（最低限の記録のみ表示）。'));
  for (const status of conditionRewardStatus(profile)) {
    const progress = status.condition.type === 'countryClears'
      ? `${Math.min(countryStats(profile, 'toy', 'normal').clears, status.condition.count)} / ${status.condition.count}回`
      : `${Math.min(countryStats(profile, 'toy', 'normal').eliteWins, status.condition.count)} / ${status.condition.count}勝`;
    panel.append(el('p', 'meta',
      `${status.claimed ? '✅ 取得済み' : '⬜ 未取得'} ${status.name}（${progress}）：${status.description}`));
  }
  return panel;
}
function shopProductRow(st, product) {
  const row = el('div', 'ticket-row');
  row.dataset.testid = `shop-product-${product.productId}`;
  const name = product.cardId
    ? `${cardName(product.cardId)}（${product.name}）` : product.name;
  row.append(el('span', 'ticket-row-name', name),
    el('span', 'meta', (product.text || '') +
      (product.cardId ? `（所持×${ownedOf(product.cardId)}/3枚）` : '')));
  if (product.kind === 'limited' && product.implemented !== false)
    row.append(el('span', 'meta',
      product.purchased ? '購入済み'
        : product.conditionSatisfied ? `解放条件達成：${product.conditionText}`
        : `未解放：${product.conditionText}`));
  if (product.kind === 'rotating' && product.purchased)
    row.append(el('span', 'meta', '購入済み（帰還時に更新）'));
  const buyable = product.implemented !== false && !product.purchased &&
    (product.kind !== 'limited' || product.conditionSatisfied);
  const b = btn(product.implemented === false ? '未制作'
      : `購入（金貨${product.priceGold}）`,
    `shop-buy-${product.productId}`, null, 'small' + (buyable ? ' primary' : ''));
  b.disabled = !buyable || profile.coins < product.priceGold;
  if (buyable) guardOnce(b, () => ticketAction(st,
    () => purchaseShopProduct(profile, product.productId),
    r => { if (r.applied?.card) trackGrant(r.applied.card, 'shop');
      trackEvent('shop_purchase', { product_id: product.productId,
      price_currency: 'gold', price_amount: r.priceGold });
      return `購入しました（金貨${r.priceGold}）。残り金貨${r.coins}。` +
      (r.applied?.card ? ` ${grantLabel(r.applied.card)}` : ''); }));
  row.append(b);
  return row;
}
function ticketShopPanel(st) {
  const panel = ticketPanelShell(st, 'アイテム・限定カード交換所', 'ticket-shop');
  const shop = shopStatus(profile);
  panel.append(el('p', 'meta',
    '価格は仮値です。更新商品は冒険から帰還した際に更新され、' +
    '画面を開き直しても更新されません。'));
  panel.append(el('h4', '', '常設商品'));
  for (const p of shop.permanent) panel.append(shopProductRow(st, p));
  panel.append(el('h4', '', `更新商品（第${shop.refreshCount}回更新）`));
  for (const p of shop.rotating) panel.append(shopProductRow(st, p));
  panel.append(el('h4', '', '限定商品'));
  for (const p of shop.limited) panel.append(shopProductRow(st, p));
  panel.append(el('h4', '', '贈り物カテゴリ（好感度・回数制限なし）'));
  st.giftQty ||= {};
  for (const gift of GIFTS.filter(g => g.exchange)) {
    const row = el('div', 'ticket-row');
    row.dataset.testid = `gift-shop-${gift.giftId}`;
    const qty = Math.max(1, Math.min(99, st.giftQty[gift.giftId] || 1));
    st.giftQty[gift.giftId] = qty;
    const total = gift.exchange.price * qty;
    row.append(giftImg(gift, 'gift-shop-img'), el('span', 'ticket-row-name', gift.name),
      el('span', 'meta',
        `${gift.rarity}・好感度+${gift.basePoints}・所持×${profile.giftInventory?.[gift.giftId] || 0}`));
    const qtyBox = el('span', 'gift-qty');
    const minus = btn('−', `gift-qty-minus-${gift.giftId}`, () => {
      st.giftQty[gift.giftId] = Math.max(1, qty - 1); render();
    }, 'small');
    minus.disabled = qty <= 1;
    const plus = btn('＋', `gift-qty-plus-${gift.giftId}`, () => {
      st.giftQty[gift.giftId] = Math.min(99, qty + 1); render();
    }, 'small');
    qtyBox.append(minus, el('span', 'gift-qty-num', String(qty)), plus);
    row.append(qtyBox);
    const b = btn(`交換（金貨${total}）`,
      `gift-buy-${gift.giftId}`, null, 'small primary');
    b.disabled = profile.coins < total;
    if (profile.coins < total) b.title = '金貨が不足しています';
    guardOnce(b, () => ticketAction(st,
      () => buyGift(profile, gift.giftId, qty),
      r => { trackEvent('gift_acquire', { gift_id: gift.giftId,
          source: 'exchange', count: qty, rarity: gift.rarity });
        return `${gift.name}×${qty}を交換しました（金貨${r.totalPrice}・所持×${r.ownedAfter}）。`; }));
    row.append(b);
    panel.append(row);
  }
  return panel;
}
function ticketMemorialPanel(st) {
  const panel = ticketPanelShell(st, '記念切符コレクション', 'ticket-memorial');
  panel.append(el('p', 'meta',
    '記念切符は消費されません。未入手はシルエットで表示します。'));
  const grid = el('div', 'ticket-memorial-grid');
  for (const m of memorialTicketStatus(profile)) {
    const cell = el('button',
      'ticket-memorial-cell' + (m.obtained ? '' : ' locked') +
      (st.memorialSelected === m.memorialId ? ' selected' : ''));
    cell.dataset.testid = `memorial-${m.memorialId}`;
    cell.dataset.obtained = String(m.obtained);
    cell.append(imgEl(ticketOfficeFile(m.assetId), 'ticket-memorial-img',
        m.obtained ? m.name : '未入手の記念切符'),
      el('span', '', m.obtained ? m.name : '？？？'));
    cell.addEventListener('click', () => {
      st.memorialSelected = m.memorialId; render();
    });
    grid.append(cell);
  }
  panel.append(grid);
  const selected = memorialTicketStatus(profile)
    .find(m => m.memorialId === st.memorialSelected);
  if (selected) {
    const detail = el('div', 'ticket-memorial-detail');
    detail.dataset.testid = 'memorial-detail';
    detail.append(
      el('div', 'ticket-row-name',
        selected.obtained ? selected.name : '未入手の記念切符'),
      el('p', 'meta', `獲得条件：${selected.conditionText}`),
      el('p', 'meta', selected.text));
    panel.append(detail);
  }
  return panel;
}
// Phase 47 ガチャ演出「幻想の絵本」開帳。
// 抽選・チケット消費・カード付与・保存は executeSummon の commitSave で
// 確定済み。保存失敗時はここへ到達せず演出も開始しない。
// 演出は表示専用で、スキップ・省略・再読み込みでも結果は変化しない
// （pending保存済み。途中離脱しても結果確認導線から確認できる）。
// 10連・100連でも開帳動画は最高レアリティのものを1回のみ再生する。
// UR昇格演出は実際にURが抽選された場合のみ（演出専用乱数・結果不変）。
function gachaQuality() { return loadGachaQuality(storage); }
function startSummonFx(st, pending) {
  clearTimeout(st.summonTimer);
  st.gachaSession?.finish('superseded');
  st.gachaSession = null;
  const quality = fxSpeed === 'skip' ? 'off' : gachaQuality();
  if (quality === 'off') {
    // 演出完全省略（または既存の演出省略設定）: 動画なしで結果へ。
    playSe(pending.results.some(r => r.rarity === 'UR') ? 'se_get_ur'
      : pending.results.some(r => r.rarity === 'SR') ? 'se_get_sr'
      : 'se_summon_gacha');
    st.summonPhase = 'result';
    render();
    return;
  }
  st.summonPhase = 'fx';
  const hasUR = pending.results.some(r => r.rarity === 'UR');
  const session = new GachaBookPerformance({
    quality,
    promotion: hasUR && Math.random() < GACHA_PROMOTION_RATE,
    playSe: id => playSe(id),
    stopSe: () => { try { audioManager.stopSe(); } catch { /* noop */ } },
    onCards: () => {
      // 結果画面への遷移はモジュール側で1回だけ保証される
      if (st.gachaSession === session) st.gachaSession = null;
      st.summonPhase = 'result';
      render();
    },
    onFinish: reason => {
      if (st.gachaSession === session) st.gachaSession = null;
      if (reason === 'leave' || reason === 'superseded') {
        // 離脱時は結果を確定済みpendingのまま保持する
        if (st.summonPhase === 'fx') st.summonPhase = null;
      }
    },
  });
  st.gachaSession = session;
  render();
  // ルートは body 直下の固定オーバーレイ。再描画で動画を壊さない。
  session.start(document.body, pending.results);
}
// 画質設定UI（召喚画面・設定画面共通）。保存先は公開版／検証版で
// 分離済みの storage ラッパ経由（検証版は検証専用キー配下）。
function gachaQualitySettingsEl() {
  const box = el('div', 'gacha-quality-settings');
  box.dataset.testid = 'gacha-quality-settings';
  box.append(el('h4', '', 'ガチャ演出画質'));
  const current = gachaQuality();
  const row = el('div', 'gacha-quality-row');
  for (const q of GACHA_BOOK_QUALITIES) {
    const b = btn(GACHA_BOOK_QUALITY_LABELS[q], `gacha-quality-${q}`, () => {
      saveGachaQuality(q, storage);
      playSe('se_select');
      render();
    }, 'small gacha-quality-btn' + (q === current ? ' selected' : ''));
    b.setAttribute('aria-pressed', String(q === current));
    row.append(b);
  }
  box.append(row, el('p', 'meta',
    '初期設定はPCが高画質（1440p）、スマートフォンが標準画質（1080p）です。' +
    '動画は演出開始時に必要なものだけ読み込みます。'));
  return box;
}
// 個別排出率の表示（UR各1/6%のような割り切れない率は分数で正確に示す）
function fmtSummonRate(rate, rarity, banner) {
  if (banner?.bannerId === 'limited-neutral' && rarity === 'UR')
    return '1/6%（約0.17%）';
  return `${rate.toFixed(2)}%`;
}
// Phase 15: 召喚実行の共通経路（結果画面からの連続召喚でも再利用）。
// ackFirst 時は前回結果確認と次召喚を同一 commit に入れ、保存失敗時は
// 前回 pending ごとロールバックして再抽選・二重付与を防ぐ（結果保持型）。
function executeSummon(st, count, ackFirst = false) {
  if (st.busy || count < 1) return;
  st.busy = true;
  try {
    const before = snapshotProfile();
    const processId = `summon:${st.bannerId}:${Date.now()}:` +
      `${(st.summonSeq = (st.summonSeq || 0) + 1)}`;
    const committed = commitSave('召喚', () => {
      if (ackFirst) acknowledgeSummonResult(profile);
      return performSummon(profile, st.bannerId, count, null, undefined,
        { processId });
    }, { kind: 'hold', processId });
    if (!committed.ok) throw committed.error;
    const result = committed.result;
    const rarityCounts = Object.fromEntries(['N','R','SR','UR'].map(r =>
      ['count_' + r.toLowerCase(),
       result.results.filter(x => x.rarity === r).length]));
    trackEvent('summon_complete',
      { banner_id: st.bannerId, count, ticket_id: 'summon', ...rarityCounts });
    result.results.forEach(r => trackGrant(r, 'summon'));
    trackResources(before, 'summon');
    st.message = '';
    st.busy = false;
    // 結果SEは開帳動画の再生開始時に演出側で1回だけ再生する
    // （絵本を開く前に最高レアリティを漏らさない）。
    startSummonFx(st, result);
  } catch (e) {
    st.message = e.message;
    st.busy = false;
    render();
  }
}
function ticketSummonPanel(st) {
  const panel = ticketPanelShell(st, '時空召喚', 'ticket-summon');
  // Phase 10: 通常召喚／おもちゃの国限定召喚の切替（未開催枠は表示しない）
  const bannerTabs = el('div', 'ticket-banner-tabs');
  for (const banner of SUMMON_BANNERS.filter(b => b.active && summonStatus(profile, b.bannerId).unlocked)) {
    const b = btn(banner.name,
      `summon-banner-${banner.bannerId}`, () => {
        st.bannerId = banner.bannerId; st.message = '';
        st.summonRatesOpen = false; st.summonCeilingOpen = false; render();
      }, 'small' + (st.bannerId === banner.bannerId ? ' selected' : ''));
    bannerTabs.append(b);
  }
  panel.append(bannerTabs);
  const status = summonStatus(profile, st.bannerId);
  const banner = status.banner;
  const isLimited = banner.kind === 'limited';
  if (!status.active || !status.unlocked) {
    panel.append(el('p', 'ticket-locked-note',
      status.unlockText || 'この召喚は未開催のため使用できません。'));
    return panel;
  }
  // バナー（限定召喚は限定カード絵を大きく表示。選択で詳細）
  if (banner.bannerCardIds?.length) {
    const bannerEl = el('div', 'summon-banner');
    bannerEl.dataset.testid = 'summon-banner-art';
    const arts = el('div', 'summon-banner-arts');
    for (const cardId of banner.bannerCardIds) {
      const art = cardUiArt(cardId);
      const cell = el('button', 'summon-banner-card');
      cell.dataset.testid = `summon-banner-card-${cardId}`;
      cell.dataset.cardId = cardId;
      if (art.file) cell.append(imgEl(art.file, 'summon-banner-img',
        cardName(cardId)));
      cell.append(el('span', 'summon-banner-card-name', cardName(cardId)));
      cell.addEventListener('click', () =>
        showCardDetailPop(cardId, cell, true));
      arts.append(cell);
    }
    const caption = el('div', 'summon-banner-caption');
    caption.append(
      el('div', 'summon-banner-title', banner.bannerTitle || banner.name),
      el('div', 'summon-banner-sub',
        `UR ${banner.rates.UR}% ・ SR ${banner.rates.SR}% ・ 限定カード${status.pool.filter(c => c.acquisition === 'limited-gacha').length}種類`));
    bannerEl.append(arts, caption);
    panel.append(bannerEl);
  }
  panel.append(el('p', 'meta', banner.text));
  const rates = banner.rates;
  const info = el('div', 'ticket-summon-info');
  info.dataset.testid = 'summon-info';
  info.append(el('span', '', `召喚切符 ${status.summonTickets}枚（共通）`));
  if (status.pointExchangeCost !== null)
    info.append(el('span', '',
      `既存交換ポイント ${status.exchangePoints} / ${status.pointExchangeCost}`));
  const ceilInfo = el('span', '',
    `天井ポイント ${status.ceilingPoints} / ${status.ceilingPointsMax}`);
  ceilInfo.dataset.testid = 'summon-ceiling-points';
  info.append(ceilInfo);
  info.append(el('span', '', status.pityThreshold === null
    ? 'UR確定天井なし'
    : `天井まであと ${status.pityRemaining}回`));
  info.append(el('span', '', `累計 ${status.totalCount}回`));
  panel.append(info);
  panel.append(el('p', 'meta',
    `排出率：N ${rates.N}% / R ${rates.R}% / SR ${rates.SR}% / UR ${rates.UR}%` +
    '（同レアリティ内は均等）。所持上限は3枚で、4枚目以降は絵本の欠片へ変換されます。' +
    (banner.bannerId === 'limited-neutral'
      ? 'N/Rは既存の無属性カード、SR/URは新規限定カードのみ排出されます（既存SR・URは含まれません）。'
      : isLimited ? '既存SR・URは排出されません。'
      : '通常召喚にURは含まれないため、UR抽選時はSRへ繰り下がります。')));
  const actions = el('div', 'ticket-summon-actions');
  const buy1 = btn(`召喚切符を購入（金貨${TICKET_OFFICE_CONFIG.summonTicketPriceGold}）`,
    'summon-ticket-buy', null, 'small');
  buy1.disabled = profile.coins < TICKET_OFFICE_CONFIG.summonTicketPriceGold;
  guardOnce(buy1, () => ticketAction(st, () => buySummonTickets(profile, 1),
    r => { trackEvent('shop_purchase', { product_id: 'summon_ticket', price_currency: 'gold', price_amount: TICKET_OFFICE_CONFIG.summonTicketPriceGold }); return '召喚切符を購入しました。'; }));
  actions.append(buy1);
  for (const count of [1, 10, 100]) {
    // Phase 15: 100連は所持分だけ引く（85枚なら85連）。0枚は不可表示。
    const actual = count === 100
      ? Math.min(100, status.summonTickets) : count;
    const label = count === 100 && status.summonTickets < 100
      ? (status.summonTickets > 0
        ? `${actual}回召喚（100連・所持分／切符${actual}枚）`
        : '100回召喚（切符不足）')
      : `${count}回召喚（切符${count}枚）`;
    const b = btn(label, `summon-run-${count}`, null, 'primary');
    b.dataset.count = String(actual);
    b.disabled = actual < 1 || status.summonTickets < actual ||
      !!status.pending;
    if (status.summonTickets < count && count !== 100)
      b.title = `召喚切符が${count - status.summonTickets}枚不足しています`;
    guardOnce(b, () => executeSummon(st, actual));
    actions.append(b);
  }
  const ratesBtn = btn(st.summonRatesOpen ? '排出カード一覧へ戻る' : '提供割合',
    'summon-rates-btn', () => {
      st.summonRatesOpen = !st.summonRatesOpen;
      if (st.summonRatesOpen) st.summonCeilingOpen = false;
      render();
    }, 'small');
  actions.append(ratesBtn);
  // Phase 15: 提供割合の横に天井ポイント交換への導線
  const ceilingBtn = btn(
    st.summonCeilingOpen ? '排出カード一覧へ戻る'
      : `天井ポイント（${status.ceilingPoints}/${status.ceilingPointsMax}）`,
    'summon-ceiling-btn', () => {
      st.summonCeilingOpen = !st.summonCeilingOpen;
      if (st.summonCeilingOpen) st.summonRatesOpen = false;
      render();
    }, 'small');
  actions.append(ceilingBtn);
  panel.append(actions);
  panel.append(gachaQualitySettingsEl());
  if (status.summonTickets < 1) {
    const shortage = el('p', 'ticket-locked-note',
      '召喚切符が不足しています（1回召喚には1枚必要です）。');
    shortage.dataset.testid = 'summon-shortage';
    panel.append(shortage);
  } else if (status.summonTickets < 10) {
    const shortage = el('p', 'meta',
      `10回召喚にはあと${10 - status.summonTickets}枚必要です` +
      `（100連は所持分${status.summonTickets}回まで引けます）。`);
    shortage.dataset.testid = 'summon-shortage';
    panel.append(shortage);
  }
  if (status.pending) {
    panel.append(el('p', 'meta',
      '前回の召喚結果が未確認です。結果を確認すると次の召喚ができます。'));
    const show = btn('召喚結果を確認する', 'summon-pending-show', () => {
      st.summonPhase = 'result'; render();
    }, 'small primary');
    panel.append(show);
  }
  if (st.summonRatesOpen) {
    panel.append(summonRatesPanel(st, status));
    return panel;
  }
  if (st.summonCeilingOpen) {
    panel.append(summonCeilingPanel(st, status));
    return panel;
  }
  panel.append(el('h4', '', isLimited
    ? '排出カード一覧（カード選択で詳細）'
    : `排出カード一覧・既存交換ポイントで指定カード交換（${status.pointExchangeCost}ポイント・仮値）`));
  const poolGrid = el('div', 'ticket-pool-grid');
  poolGrid.dataset.testid = 'summon-pool';
  const rateOf = Object.fromEntries(
    status.cardRates.map(c => [c.cardId, c.rate]));
  for (const card of status.pool) {
    const cell = el('div', 'ticket-pool-cell');
    cell.dataset.cardId = card.cardId;
    const cardNode = cardEl(card.cardId, { cls: 'mini' });
    cardNode.addEventListener('click', () =>
      showCardDetailPop(card.cardId, cardNode, true));
    cell.append(cardNode);
    const owned = ownedOf(card.cardId);
    cell.append(el('span', 'meta',
      `${card.rarity}・${fmtSummonRate(rateOf[card.cardId], card.rarity, banner)}` +
      `${owned ? `・所持×${owned}` : '・未入手'}`));
    if (status.pointExchangeCost !== null) {
      const ex = btn('交換', `summon-exchange-${card.cardId}`, null, 'small');
      ex.disabled = status.exchangePoints < status.pointExchangeCost;
      guardOnce(ex, () => ticketAction(st,
        () => exchangeSummonPoints(profile, st.bannerId, card.cardId),
        r => { trackGrant(r, 'exchange'); trackEvent('shop_purchase', { product_id: 'exchange_' + card.cardId, price_currency: 'exchange_points', price_amount: r.cost }); return `「${cardName(card.cardId)}」：${grantLabel(r)}`; }));
      cell.append(ex);
    }
    poolGrid.append(cell);
  }
  panel.append(poolGrid);
  return panel;
}
// Phase 15 天井ポイント交換画面（ガチャごと・上限1000・1回ごとに1pt）。
// 既存交換ポイント（通常召喚のみ・100pt指定交換）とは別管理。
function summonCeilingPanel(st, status) {
  const wrap = el('div', 'summon-ceiling');
  wrap.dataset.testid = 'summon-ceiling';
  wrap.append(el('h4', '', `天井ポイント交換（${status.banner.name}）`));
  const cur = el('p', 'ticket-summon-info',
    `現在の天井ポイント ${status.ceilingPoints} / ${status.ceilingPointsMax}` +
    `（召喚1回ごとに${status.ceilingPointsPerSummon}ポイント）`);
  cur.dataset.testid = 'summon-ceiling-current';
  wrap.append(cur, el('p', 'meta',
    '交換レート：N 5pt / R 10pt / SR 50pt / UR 100pt。' +
    '対象はこのガチャの排出カードのみです。所持上限3枚を超える分は' +
    '既存仕様どおり絵本の欠片へ変換されます。'));
  for (const rarity of ['UR', 'SR', 'R', 'N']) {
    const cards = status.pool.filter(c => c.rarity === rarity);
    if (!cards.length) continue;
    const cost = status.ceilingExchangeCostByRarity[rarity];
    wrap.append(el('div', 'summon-rates-head',
      `${rarity}：${cost}ポイント（${cards.length}種類）`));
    const grid = el('div', 'ticket-pool-grid');
    for (const card of cards) {
      const cell = el('div', 'ticket-pool-cell');
      cell.dataset.cardId = card.cardId;
      const cardNode = cardEl(card.cardId, { cls: 'mini' });
      cardNode.addEventListener('click', () =>
        showCardDetailPop(card.cardId, cardNode, true));
      const owned = ownedOf(card.cardId);
      cell.append(cardNode, el('span', 'meta',
        `${card.rarity}・${cost}pt${owned ? `・所持×${owned}` : '・未入手'}`));
      const ex = btn(`${cost}ptで交換`,
        `summon-ceiling-exchange-${card.cardId}`, null, 'small');
      ex.disabled = status.ceilingPoints < cost;
      guardOnce(ex, () => ticketAction(st,
        () => exchangeCeilingPoints(profile, st.bannerId, card.cardId),
        r => { trackGrant(r, 'ceiling-exchange');
          trackEvent('shop_purchase', { product_id: 'ceiling_' + card.cardId,
            price_currency: 'ceiling_points', price_amount: r.cost });
          return `天井ポイント交換「${cardName(card.cardId)}」：${grantLabel(r)}` +
            `（残り${r.ceilingPoints}pt）`; }));
      cell.append(ex);
      grid.append(cell);
    }
    wrap.append(grid);
  }
  return wrap;
}
// 提供割合（レアリティ別・個別率）。カード選択で詳細を表示する。
function summonRatesPanel(st, status) {
  const wrap = el('div', 'summon-rates');
  wrap.dataset.testid = 'summon-rates';
  wrap.append(el('h4', '', `提供割合（${status.banner.name}）`));
  const rateOf = Object.fromEntries(
    status.cardRates.map(c => [c.cardId, c.rate]));
  for (const rarity of ['UR', 'SR', 'R', 'N']) {
    const cards = status.pool.filter(c => c.rarity === rarity);
    if (!cards.length) continue;
    wrap.append(el('div', 'summon-rates-head',
      `${rarity}：${status.banner.rates[rarity]}%（${cards.length}種類・各${fmtSummonRate(rateOf[cards[0].cardId], rarity, status.banner)}）`));
    const grid = el('div', 'summon-rates-grid');
    for (const card of cards) {
      const row = el('button', 'summon-rate-row');
      row.dataset.testid = 'summon-rate-row';
      row.dataset.cardId = card.cardId;
      row.append(el('span', 'summon-rate-name', cardName(card.cardId)),
        el('span', 'summon-rate-value',
          fmtSummonRate(rateOf[card.cardId], card.rarity, status.banner)));
      row.addEventListener('click', () =>
        showCardDetailPop(card.cardId, row, true));
      grid.append(row);
    }
    wrap.append(grid);
  }
  wrap.append(el('p', 'meta',
    '1回ごとに独立して抽選します。10回・100回召喚も回数分の独立抽選で、確定枠はありません。'));
  return wrap;
}
function ticketSummonFxOverlay(st, pending) {
  // Phase 47: 開帳演出本体は body 直下の固定オーバーレイ
  // （GachaBookPerformance）。ステージ側は場所確保のみで、
  // 待機中は最高レアリティを表示しない。
  const overlay = el('div', 'ticket-summon-fx gacha-book-stage-placeholder');
  overlay.dataset.testid = 'summon-fx-placeholder';
  overlay.append(el('div', 'ticket-summon-fx-label',
    '幻想の絵本が星空に浮かんでいます…'));
  return overlay;
}
function ticketSummonResultOverlay(st, pending) {
  const overlay = el('div', 'ticket-summon-result');
  overlay.dataset.testid = 'summon-result';
  overlay.append(el('div', 'ticket-panel-title',
    `召喚結果（${pending.count}回` +
    `${pending.pointsGained ? `・既存交換ポイント+${pending.pointsGained}` : ''}` +
    `${pending.ceilingPointsGained ? `・天井ポイント+${pending.ceilingPointsGained}` : ''}）`));
  const grid = el('div', 'ticket-result-grid' +
    (pending.count > 10 ? ' many' : ''));
  pending.results.forEach((r, i) => {
    const cell = el('div', `ticket-result-cell rarity-${r.rarity}`);
    // カード出現演出の順次表示（既存カード画像・フレーム使用）
    cell.style.animationDelay =
      `${Math.min(i, pending.count > 10 ? 20 : 10) * (pending.count > 10 ? 30 : 70)}ms`;
    cell.dataset.testid = 'summon-result-card';
    cell.dataset.cardId = r.cardId;
    if (r.isNew || r.kind === 'new') {
      const badge = el('span', 'summon-new-badge', 'NEW');
      badge.dataset.testid = 'summon-result-new';
      cell.append(badge);
    }
    const cardNode = cardEl(r.cardId, { cls: 'mini' });
    cardNode.addEventListener('click', () =>
      showCardDetailPop(r.cardId, cardNode, true));
    cell.append(cardNode, el('span', 'meta', grantLabel(r)));
    grid.append(cell);
  });
  overlay.append(grid);
  // Phase 15: 結果画面から連続召喚（もう10連／100連・所持分）
  const again = el('div', 'ticket-summon-actions summon-again-actions');
  const ticketsLeft = profile.ticketOffice.tickets.summon;
  for (const count of [10, 100]) {
    const actual = count === 100 ? Math.min(100, ticketsLeft) : count;
    const label = count === 100 && ticketsLeft < 100
      ? (ticketsLeft > 0 ? `もう${actual}回引く（100連・所持分）`
        : 'もう100回引く（切符不足）')
      : `もう${count}回引く`;
    const b = btn(label, `summon-again-${count}`, null, 'primary');
    b.dataset.count = String(actual);
    b.disabled = actual < 1 || ticketsLeft < actual;
    guardOnce(b, () => executeSummon(st, actual, true));
    again.append(b);
  }
  overlay.append(again);
  const close = btn('結果を確認して閉じる', 'summon-result-close', () => {
    acknowledgeSummonResult(profile);
    saveCheckpoint('召喚結果確認');
    st.summonPhase = null;
    render();
  }, 'primary');
  overlay.append(close);
  return overlay;
}
function renderTickets(root) {
  const still = fxSpeed === 'skip';
  ensureTicketOffice(profile);
  const st = ensureTicketState();
  const section = el('section', 'panel ticket-office');
  section.dataset.testid = 'tickets';
  const stage = el('div', 'ticket-stage' + (still ? ' fx-still' : ''));
  stage.dataset.testid = 'ticket-office-stage';
  stage.dataset.fxMode = still ? 'still' : fxSpeed;
  const bg = imgEl(assetFile('bg.ticket-office'), 'ticket-bg', '切符売り場');
  bg.dataset.testid = 'ticket-office-bg';
  stage.append(bg);
  // 窓の外の星の瞬き・星雲の緩やかな移動（追加レイヤー）
  const starLayer = el('div', 'ticket-stars');
  for (let i = 0; i < (fxSpeed === 'short' ? 16 : 30); i++) {
    const s = el('span', 'ticket-star');
    s.style.left = `${8 + ((i * 31.7 + 5) % 84)}%`;
    s.style.top = `${3 + ((i * 13.9 + 2) % 20)}%`;
    s.style.animationDelay = `${(i % 8) * 0.43}s`;
    s.style.animationDuration = `${2.6 + (i % 5) * 0.6}s`;
    starLayer.append(s);
  }
  stage.append(starLayer, el('div', 'ticket-nebula'));
  // ランタンの光の揺らぎ
  for (const [lx, ly] of [[18, 8], [62, 10], [82, 8]]) {
    const glow = el('div', 'ticket-lantern-glow');
    glow.style.left = `${lx}%`; glow.style.top = `${ly}%`;
    stage.append(glow);
  }
  // 天井の天球儀の緩やかな回転（歯車素材を流用した追加レイヤー）
  const armillary = imgEl(ticketOfficeFile('summon.machine.ring'),
    'ticket-armillary', '');
  armillary.dataset.testid = 'ticket-armillary';
  stage.append(armillary);
  // 左アーチ内へ時空召喚機を設置（歯車回転・魔力コア明滅）
  const machine = ticketMachineEl('stage-machine', st.panel === 'summon');
  stage.append(machine);
  // 施設選択領域（通常時枠なし、ホバー/フォーカスで白輪郭＋施設名）
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1672 941');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.classList.add('ticket-svg');
  for (const area of TICKET_OFFICE_AREAS) {
    const g = document.createElementNS(NS, 'g');
    g.classList.add('ticket-area');
    if (st.panel === area.id) g.classList.add('selected');
    g.dataset.testid = `ticket-area-${area.id}`;
    g.dataset.area = area.id;
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', area.label);
    const poly = document.createElementNS(NS, 'polygon');
    poly.setAttribute('points', area.points);
    poly.classList.add('ticket-area-poly');
    const text = document.createElementNS(NS, 'text');
    text.setAttribute('x', area.labelX);
    text.setAttribute('y', area.labelY);
    text.setAttribute('text-anchor', 'middle');
    text.classList.add('ticket-area-label');
    text.textContent = area.label;
    g.append(poly, text);
    const go = () => {
      if (st.busy || st.summonPhase) return;
      st.panel = st.panel === area.id ? null : area.id;
      st.message = '';
      render();
    };
    g.addEventListener('click', go);
    g.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); }
    });
    svg.append(g);
  }
  stage.append(svg);
  stage.append(ticketCurrencyEl());
  const backBtn = btn(
    st.questReturn ? '← 出発準備へ戻る' : '← 境界駅へ戻る',
    'back-station', () => {
    if (st.busy || st.summonPhase) return;
    if (st.questReturn) {
      returnToQuestPrep('購入をキャンセルしました。'); return;
    }
    facility = null; screen = 'station'; render();
    window.scrollTo({ top: 0 });
  }, 'ticket-back');
  stage.append(backBtn);
  if (!st.summonPhase && st.panel === 'routes') stage.append(ticketRoutesPanel(st));
  else if (!st.summonPhase && st.panel === 'shop') stage.append(ticketShopPanel(st));
  else if (!st.summonPhase && st.panel === 'summon') stage.append(ticketSummonPanel(st));
  else if (!st.summonPhase && st.panel === 'memorial') stage.append(ticketMemorialPanel(st));
  const pending = profile.ticketOffice.summon.pending;
  if (st.summonPhase === 'fx' && pending)
    stage.append(ticketSummonFxOverlay(st, pending));
  else if (st.summonPhase === 'result' && pending)
    stage.append(ticketSummonResultOverlay(st, pending));
  section.append(stage);
  root.append(section);
}

// ---------- Phase 09.1 基本チュートリアル（はじまりの島） ----------
// 状態は profile.tutorial（src/run/tutorial.js）。保存は共通保存
// ステートマシン経由: モード選択=変更復元型 / 固定報酬=結果保持型 /
// 島進行・デッキ確定・完了=進行停止型。保存成功前に次画面へ進めない。
let tutorialModeChoice = 'basic';
let tutorialInfoOpen = false;
let tutorialWorldTab = 'info'; // Phase 09.3 行き先画面（航路室UI）のタブ
const tut = () => (profile ? ensureTutorial(profile) : null);
const tutorialActive = () => tut()?.status === 'active';
// Phase 09.3: 途中のスキップ導線を削除（開始時の案内方法選択のみ）。
// 旧セーブの battleSkipped は互換のため保持するが案内判定には使わない。
const tutorialGuided = () => tutorialActive() && tut().mode === 'basic';
function commitTutorial(reason, applyFn, { kind = 'stop', processId = null,
    onCommit = null } = {}) {
  const res = commitSave(reason, applyFn, { kind, processId, onCommit });
  if (!res.ok && (kind === 'hold' || kind === 'stop')) {
    // 結果保持型/進行停止型: 同一候補のまま再試行できるよう保持する
    pendingSaveFailure = { reason, conflict: !!saveConflictFlag,
      retryFn: () => retrySave(`commit:${reason}`),
      continuation: () => { onCommit?.(); render(); } };
    render();
  }
  return res;
}
function tutorialSetStage(stage, stepId = null) {
  const t = tut(); if (!t) return;
  t.stage = stage; t.stepId = stepId;
  if (stepId && !t.completedSteps.includes(stepId))
    t.completedSteps.push(stepId);
}
function startTutorialMode(mode, { fromSettings = false } = {}) {
  if (mode === 'skip') {
    // 全省略でも初回旅立ち支援を一度だけ付与（通常報酬・実績と区別）
    const res = commitTutorial('チュートリアル省略', () => {
      const t = tut();
      const grant = grantTutorialReward(profile, 'skip-support');
      t.mode = 'skip'; t.status = 'skipped'; t.stage = 'done';
      t.battleState = null; t.completedAt = new Date().toISOString();
      return grant;
    }, { kind: 'hold', processId: tut().rewardGranted ? null : TUTORIAL_REWARD.processId,
      onCommit: () => {
        battle = null; battleCtx = null; facility = null;
        screen = 'station';
        notice = 'チュートリアルを省略しました。旅立ち支援を受け取りました。';
      } });
    if (res.ok) { battle = null; battleCtx = null; facility = null;
      screen = 'station'; render(); }
    return res;
  }
  const res = commitTutorial('チュートリアル開始', () => {
    const t = tut();
    t.mode = mode; t.status = 'active'; t.stage = 'station';
    t.stepId = null; t.ackSteps = []; t.battleSkipped = false;
    t.battleState = null; t.mapPosition = 'arrival';
    t.startedAt = new Date().toISOString(); t.completedAt = null;
    if (!fromSettings) t.deckConfirmed = t.deckConfirmed || false;
  }, { kind: 'restore' });
  if (res.ok) {
    battle = null; battleCtx = null; facility = null; screen = 'station';
    notice = mode === 'basic'
      ? '基本チュートリアルを開始します。' : '本作の機能の案内を開始します。';
    render();
  }
  return res;
}
function completeTutorial() {
  const res = commitTutorial('チュートリアル完了', () => {
    const t = tut();
    t.status = 'completed'; t.stage = 'done'; t.battleState = null;
    t.completedAt = new Date().toISOString();
  }, { kind: 'stop' });
  if (res.ok) {
    battle = null; battleCtx = null; deckRoomState = null;
    facility = null; screen = 'station'; tutorialInfoOpen = true;
    notice = 'チュートリアル完了！おもちゃの国へ出発できます。';
    render();
  }
  return res;
}
function tutorialRewardData() {
  return { tutorial: true, title: '🎉 勝利！報酬',
    text: '新しいカードを獲得しました。デッキに加えてみましょう。',
    cards: [{ cardId: TUTORIAL_REWARD.cardId, isNew: true,
      ownedAfter: profile?.ownedCardCounts?.[TUTORIAL_REWARD.cardId] ?? 1 }],
    fixed: [], gold: TUTORIAL_REWARD.coins,
    materials: TUTORIAL_REWARD.materials, memory: 0, exp: null,
    conditionRewards: [], exchangeOffers: [], skipTickets: null,
    giftDrops: [], affection: null, saveFailed: false, next: 'tutorial-deck' };
}
function openTutorialDeckEdit() {
  const counts = {};
  for (const id of profile.deck) counts[id] = (counts[id] || 0) + 1;
  deckRoomState = {
    mode: 'edit', runMode: 'tutorial', offerId: null,
    leaderId: 'traveler', deckId: null,
    name: '冒険中デッキ編集（はじまりの島）', initialName: '',
    counts, initialCounts: { ...counts }, deckSize: 25,
    coverCardId: null, detailCardId: null,
    filter: deckRoomState?.filter ?? DECK_FILTER_DEFAULT(),
    analysisOpen: false, dialog: null, pendingAction: null,
    message: '獲得したカードを加えて、編成を確定しましょう。',
    savedFlash: false, autoInfo: null,
    history: createDeckHistory(counts), scroll: { owned: 0, strip: 0 },
  };
  screen = 'rundeck';
}
function beginTutorialBattle() {
  const t = tut();
  t.attempts += 1; t.battleSkipped = t.battleSkipped || false;
  tutorialSetStage('battle');
  beginBattle(buildTutorialBattleConfig(), {
    tutorial: true, enemy: enemyById(TUTORIAL_ENEMY_ID), style: null,
    debug: false,
  });
  syncTutorialBattleState();
  saveCheckpoint('チュートリアル戦闘開始');
  render();
}
function syncTutorialBattleState() {
  if (!battleCtx?.tutorial || !battle) return;
  const t = tut(); if (!t) return;
  try { t.battleState = battle.serialize(); } catch { /* 維持 */ }
  const step = currentTutorialStep();
  if (step) t.stepId = step.id;
}
function finishTutorialBattle(result) {
  const t = tut();
  if (result.winner === 'player') {
    const res = commitTutorial('チュートリアル報酬', () => {
      const grant = grantTutorialReward(profile, 'tutorial');
      const tt = tut();
      tt.stage = 'reward'; tt.mapPosition = 'reward'; tt.battleState = null;
      return grant;
    }, { kind: 'hold', processId: tut().rewardGranted ? null : TUTORIAL_REWARD.processId });
    if (!res.ok) {
      // 結果保持型: 報酬候補を保持し、再試行まで結果画面で止める
      resultData = { outcome: 'win', tutorial: true, saveFailed: true,
        result, enemyName: '迷子の紙兵' };
      screen = 'result'; render(); return;
    }
    rewardData = tutorialRewardData();
    battle = null; battleCtx = null;
    screen = 'reward'; render();
  } else {
    commitTutorial('チュートリアル敗北', () => {
      const tt = tut();
      tt.stage = 'battle'; tt.battleState = null;
    }, { kind: 'stop' });
    resultData = { outcome: result.winner === 'draw' ? 'draw' : 'lose',
      tutorial: true, result, enemyName: '迷子の紙兵' };
    screen = 'result'; render();
  }
}
// 現在の案内ステップを画面・戦闘状態から導出する（誤操作でも
// 状態に合わせて案内が追随し、進行不能にならない）。
function currentTutorialStep() {
  const t = tut();
  if (!t || t.status !== 'active') return null;
  const basic = t.mode === 'basic';
  const byId = id => tutorialStepById(id);
  if (screen === 'station' && !facility && t.stage === 'station')
    return byId(basic ? 'station-train' : 'feat-station');
  if (screen === 'tutorial-destination')
    return byId(basic ? 'destination-depart' : 'feat-destination');
  if (screen === 'tutorial-map') {
    if (t.stage === 'final-map') return byId(basic ? 'final-node' : 'feat-final');
    return byId(basic ? 'map-to-battle' : 'feat-map');
  }
  if (screen === 'reward' && rewardData?.tutorial)
    return byId(basic ? 'reward-deck' : 'feat-reward');
  if (screen === 'rundeck' && deckRoomState?.runMode === 'tutorial') {
    if (!basic) return byId('feat-deck');
    const counts = deckRoomState.counts;
    const total = deckTotalCount(counts);
    if (total === 25 && !counts[TUTORIAL_REWARD.cardId]) {
      const step = byId('deck-remove');
      return counts[TUTORIAL_REMOVE_CARD_ID] ? step
        : { ...step, target: '[data-testid="deck-remove-btn"]',
            text: '新しいカードを入れるため、デッキから1枚外しましょう。' };
    }
    if (total < 25 && !counts[TUTORIAL_REWARD.cardId])
      return byId('deck-add');
    return byId('deck-save');
  }
  if (screen === 'battle' && battleCtx?.tutorial && battle) {
    if (!basic)
      return t.ackSteps.includes('feat-battle') ? null : byId('feat-battle');
    if (battle.phase === 'mulligan') {
      const highIdx = battle.hand[0].indexOf('neu_u05');
      return byId(highIdx >= 0 && mulliganMarks.has(highIdx)
        ? 'mulligan-confirm' : 'mulligan-select');
    }
    if (battle.phase !== 'battle' || battle.winner !== null) return null;
    if (battle.current === 1) return null; // 敵ターン中は案内を出さない
    const own = battle.ownTurns[0];
    const ack = id => t.ackSteps.includes(id);
    if (own === 1) {
      if (!battle.board[0].length)
        return byId(ack('t1-mana') ? 't1-summon' : 't1-mana');
      if (!ack('t1-sick')) return byId('t1-sick');
      return byId('t1-end');
    }
    if (own === 2) {
      const guard = battle.board[1].find(u => u.keywords.includes('guard'));
      if (guard) {
        if (!ack('t2-guard')) return byId('t2-guard');
        return byId(selection?.kind === 'card' &&
          battle.hand[0][selection.handIndex] === 'neu_s01'
          ? 't2-spell-target' : 't2-spell');
      }
      const ready = battle.board[0].filter(u => battle.canAttack(u));
      if (ready.length && !battle.board[0].some(u => u.attacked))
        return byId(selection?.kind === 'unit'
          ? 't2-attack-target' : 't2-attack-select');
      if (battle.mana[0] >= 1 && battle.hand[0].includes('neu_u01') &&
          battle.board[0].length < 3)
        return byId('t2-summon');
      return byId('t2-end');
    }
    if (own === 3 && !battle.skillUsed[0] && battle.mana[0] >= 2)
      return byId('t3-skill');
    return byId('t3-free');
  }
  return null;
}
// 案内中の操作制限（基本モードのみ）。対象外クリックは止めるが、
// 説明の「次へ」・選択取消・行き先画面から駅へ戻る操作は常時可能で
// 進行不能にしない（Phase 09.3で途中スキップは削除）。
function tutorialClickAllowed(targetEl) {
  const t = tut();
  if (!t) return true;
  const tid = targetEl?.closest?.('[data-testid]')?.dataset?.testid || '';
  if (tid.startsWith('tutorial-') || tid === 'save-panel-toggle' ||
      tid === 'save-panel-close') return true;
  if (t.status === 'undecided' && screen === 'station' && !debugOn) return false;
  if (!tutorialGuided()) return true;
  const step = currentTutorialStep();
  if (!step) return true;
  const el = targetEl?.closest?.('[data-testid]');
  const cardId = el?.dataset?.cardId;
  switch (step.id) {
    case 'station-train': return tid === 'facility-train';
    case 'destination-depart':
      return tid === 'tutorial-depart' || tid === 'tutorial-back';
    case 'map-to-battle': return tid === 'tutorial-node-battle';
    case 'final-node': return tid === 'tutorial-node-final';
    case 'mulligan-select':
      return (tid === 'hand-card' && cardId === 'neu_u05') ||
        tid === 'mulligan-confirm';
    case 'mulligan-confirm':
      return tid === 'mulligan-confirm' ||
        (tid === 'hand-card' && cardId === 'neu_u05');
    case 't1-mana': case 't1-sick': case 't2-guard': return false;
    case 't1-summon': case 't2-summon':
      return tid === 'hand-card' && cardId === 'neu_u01';
    case 't1-end': case 't2-end': return tid === 'end-turn';
    case 't2-spell': return tid === 'hand-card' && cardId === 'neu_s01';
    case 't2-spell-target':
      return tid === 'enemy-unit' || tid === 'selection-cancel' ||
        (tid === 'hand-card' && cardId === 'neu_s01');
    case 't2-attack-select': return tid === 'ally-unit';
    case 't2-attack-target':
      return tid === 'enemy-leader' || tid === 'ally-unit' ||
        tid === 'selection-cancel';
    case 't3-skill': return tid === 'leader-skill';
    case 't3-free': return true;
    case 'reward-deck':
      return tid === 'tutorial-deck-edit' || tid === 'reward-confirm';
    case 'deck-remove':
      return tid === 'deck-remove-btn' &&
        (cardId === TUTORIAL_REMOVE_CARD_ID ||
         !deckRoomState.counts[TUTORIAL_REMOVE_CARD_ID]);
    case 'deck-add':
      return tid === 'deck-add-btn' && cardId === TUTORIAL_REWARD.cardId;
    case 'deck-save': return tid === 'deck-save';
    default: return true;
  }
}
function tutorialModeModalEl() {
  const overlay = el('div', 'save-dialog-overlay tutorial-overlay');
  const panel = el('section', 'tutorial-mode-panel');
  panel.dataset.testid = 'tutorial-mode-select';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', '旅を始める前に');
  panel.append(el('h2', 'tutorial-mode-title', '旅を始める前に'));
  panel.append(el('p', 'tutorial-mode-sub',
    'チュートリアルの案内方法を選択してください。'));
  const list = el('div', 'tutorial-mode-list');
  for (const def of TUTORIAL_MODE_DEFS) {
    const b = btn('', `tutorial-mode-${def.id}`, () => {
      tutorialModeChoice = def.id; render();
    }, 'tutorial-mode-option' +
      (tutorialModeChoice === def.id ? ' selected' : ''));
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(tutorialModeChoice === def.id));
    const head = el('span', 'tutorial-mode-head');
    head.append(el('span', 'tutorial-mode-radio',
      tutorialModeChoice === def.id ? '✓' : ''),
      el('span', 'tutorial-mode-label', def.label),
      el('span', 'tutorial-mode-badge', def.badge));
    b.append(head, el('span', 'tutorial-mode-desc', def.desc));
    list.append(b);
  }
  panel.append(list);
  panel.append(el('p', 'tutorial-mode-note',
    '案内方法は後から設定画面で変更できます。'));
  panel.append(btn('旅を始める', 'tutorial-start', () =>
    startTutorialMode(tutorialModeChoice), 'tutorial-start-btn primary'));
  overlay.append(panel);
  return overlay;
}
function tutorialGuideEl(step) {
  const wrap = el('div', 'tutorial-guide-wrap');
  wrap.dataset.testid = 'tutorial-guide';
  wrap.dataset.step = step.id;
  // 対象以外を軽く暗転する4枚のマスク（対象位置は実要素から取得）
  for (const pos of ['top', 'left', 'right', 'bottom']) {
    const mask = el('div', `tutorial-dim tutorial-dim-${pos}`);
    mask.dataset.pos = pos;
    wrap.append(mask);
  }
  const arrow = el('div', 'tutorial-arrow', '▲');
  arrow.dataset.testid = 'tutorial-arrow';
  wrap.append(arrow);
  const panel = el('div', 'tutorial-guide-panel');
  panel.dataset.testid = 'tutorial-guide-panel';
  panel.append(el('p', 'tutorial-guide-text', step.text));
  const ops = el('div', 'tutorial-guide-ops');
  if (step.ack)
    ops.append(btn('次へ', 'tutorial-next', () => {
      const t = tut();
      if (!t.ackSteps.includes(step.id)) t.ackSteps.push(step.id);
      saveCheckpoint('チュートリアル案内', { minor: true });
      render();
    }, 'primary small'));
  if (ops.childNodes.length) panel.append(ops);
  wrap.append(panel);
  requestAnimationFrame(() => positionTutorialGuide(step));
  return wrap;
}
function positionTutorialGuide(step) {
  const wrap = document.querySelector('[data-testid="tutorial-guide"]');
  if (!wrap || wrap.dataset.step !== step.id) return;
  const target = document.querySelector(step.target);
  const panel = wrap.querySelector('.tutorial-guide-panel');
  const arrow = wrap.querySelector('.tutorial-arrow');
  document.querySelectorAll('.tutorial-target')
    .forEach(e => e.classList.remove('tutorial-target'));
  if (!target) {
    wrap.querySelectorAll('.tutorial-dim')
      .forEach(m => { m.style.display = 'none'; });
    if (arrow) arrow.style.display = 'none';
    return;
  }
  target.classList.add('tutorial-target');
  target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  const r = target.getBoundingClientRect();
  const pad = 6;
  const x = Math.max(0, r.x - pad), y = Math.max(0, r.y - pad);
  const right = Math.min(innerWidth, r.right + pad);
  const bottom = Math.min(innerHeight, r.bottom + pad);
  const set = (pos, style) => {
    const m = wrap.querySelector(`.tutorial-dim-${pos}`);
    if (m) Object.assign(m.style, style);
  };
  set('top', { left: '0', top: '0', width: '100%', height: `${y}px` });
  set('bottom', { left: '0', top: `${bottom}px`, width: '100%',
    height: `${Math.max(0, innerHeight - bottom)}px` });
  set('left', { left: '0', top: `${y}px`, width: `${x}px`,
    height: `${bottom - y}px` });
  set('right', { left: `${right}px`, top: `${y}px`,
    width: `${Math.max(0, innerWidth - right)}px`,
    height: `${bottom - y}px` });
  if (arrow) {
    arrow.style.display = '';
    arrow.style.left = `${x + (right - x) / 2}px`;
    const below = bottom + 46 < innerHeight;
    arrow.style.top = below ? `${bottom + 2}px` : `${y - 30}px`;
    arrow.textContent = below ? '▲' : '▼';
  }
  if (panel) {
    // 説明パネルが対象を覆わない側へ寄せる
    panel.classList.toggle('tutorial-guide-top', r.y > innerHeight * 0.55);
  }
}
// Phase 09.3: 行き先選択は通常の時空航路室（renderWorldSelect）と同じ
// 見た目・構成にする。窓内には「はじまりの島」が1つだけ浮いており
// 選択できる。未公開の国は表示せず、Hard・オート攻略・回想の旅は
// 通常画面同様ロック／未解放表示（操作不可）とする。出発は通常攻略
// ボタン（tutorial-depart）から行い、切符消費・世界法則・オートはない。
function renderTutorialDestination(root) {
  const still = fxSpeed === 'skip';
  const section = el('section', 'panel world-room');
  section.dataset.testid = 'tutorial-destination';
  section.append(resourcesRow());
  const stage = el('div', 'world-stage' + (still ? ' fx-still' : ''));
  stage.dataset.testid = 'tutorial-world-select';
  stage.append(imgEl(assetFile('bg.route-room'), 'world-bg', '時空航路室'));
  // 左の大きな窓: 島は1つだけ
  const win = el('div', 'world-window');
  win.dataset.testid = 'world-window';
  const wd = WORLD_SELECT_DEFS.window;
  Object.assign(win.style, { left: `${wd.left}%`, top: `${wd.top}%`,
    width: `${wd.width}%`, height: `${wd.height}%` });
  const starLayer = el('div', 'world-stars');
  const starCount = fxSpeed === 'short'
    ? WORLD_SELECT_DEFS.stars.shortCount : WORLD_SELECT_DEFS.stars.count;
  for (let i = 0; i < starCount; i++) {
    const st = el('span', 'world-star');
    st.style.left = `${(i * 37.7 + 11) % 97}%`;
    st.style.top = `${(i * 23.3 + 7) % 92}%`;
    st.style.animationDelay = `${(i % 9) * 0.37}s`;
    st.style.animationDuration = `${2.4 + (i % 5) * 0.55}s`;
    starLayer.append(st);
  }
  win.append(starLayer);
  const NS = 'http://www.w3.org/2000/svg';
  const routeSvg = document.createElementNS(NS, 'svg');
  routeSvg.setAttribute('viewBox', '0 0 100 100');
  routeSvg.setAttribute('preserveAspectRatio', 'none');
  routeSvg.classList.add('world-route');
  for (const cls of ['world-route-base', 'world-route-light']) {
    const line = document.createElementNS(NS, 'polyline');
    line.setAttribute('points', '4,82 30,64 50,50 74,36 99,20');
    line.classList.add(cls);
    routeSvg.append(line);
  }
  win.append(routeSvg);
  const islands = el('div', 'world-islands');
  islands.dataset.testid = 'world-islands';
  const island = btn('', 'tutorial-island', () => {
    notice = 'はじまりの島を選択中です。「通常攻略」で出発しましょう。';
    renderMessage();
  }, 'world-island selected tutorial-island-single');
  island.dataset.countryId = 'tutorial-island';
  Object.assign(island.style,
    { left: '50%', top: '47%', width: '36%' });
  island.setAttribute('aria-label', 'はじまりの島（選択中）');
  island.append(imgEl(tutorialFile('tutorial.island-icon'),
    'world-island-img', 'はじまりの島'));
  island.append(el('span', 'world-island-name', 'はじまりの島'));
  islands.append(island);
  win.append(islands);
  const train = imgEl(worldSelectFile('icon.train'), 'world-train', '列車');
  train.dataset.testid = 'world-train';
  win.append(train);
  stage.append(win);
  for (const [lx, ly] of [[3.6, 25], [93.5, 72]]) {
    const glow = el('div', 'world-lantern-glow');
    glow.style.left = `${lx}%`; glow.style.top = `${ly}%`;
    stage.append(glow);
  }
  // 右の情報掲示板（国の情報／報酬タブ）
  const board = el('div', 'world-board');
  board.dataset.testid = 'world-board';
  const bd = WORLD_SELECT_DEFS.board;
  Object.assign(board.style, { left: `${bd.left}%`, top: `${bd.top}%`,
    width: `${bd.width}%`, height: `${bd.height}%` });
  const tabs = el('div', 'world-tabs');
  const tabInfo = btn('国の情報', 'tutorial-tab-info',
    () => { tutorialWorldTab = 'info'; render(); }, 'world-tab' +
      (tutorialWorldTab === 'info' ? ' selected' : ''));
  const tabRewards = btn('報酬', 'tutorial-tab-rewards',
    () => { tutorialWorldTab = 'rewards'; render(); }, 'world-tab' +
      (tutorialWorldTab === 'rewards' ? ' selected' : ''));
  tabs.append(tabInfo, tabRewards);
  const boardBody = el('div', 'world-board-body');
  boardBody.dataset.testid = 'world-board-body';
  if (tutorialWorldTab === 'info') {
    boardBody.append(el('h4', '', 'はじまりの島'),
      el('p', 'world-country-desc',
        '冒険の基本を学ぶための島です。列車はこの島にだけ停まります。' +
        '戦闘・報酬・デッキ編成の流れを、実際に操作しながら確認できます。'));
    const feat = el('p', 'world-feature');
    feat.append(el('span', 'world-feature-label', '戦術的特徴'));
    for (const kw of ['基本操作', '冒険', '編成'])
      feat.append(el('span', 'world-feature-chip', kw));
    boardBody.append(feat,
      el('p', 'meta world-boss-brief',
        '練習相手「迷子の紙兵」：基本操作の練習に付き合ってくれる紙の兵士。'),
      el('p', 'meta',
        '絵本の旅人・初期デッキ／切符消費なし／世界法則なし／' +
        '何度でも練習できます'),
      el('p', 'meta world-record', '未攻略・Normal（練習）'));
  } else {
    boardBody.append(el('h4', '', 'はじまりの島の報酬'),
      el('p', '', '勝利報酬：金貨10枚・絵本の欠片5個・新規カード1枚'),
      el('p', '', '固定報酬は一度だけ付与されます。'),
      el('p', '', '通常の国のクリア回数・実績には加算されません。'));
  }
  board.append(tabs, boardBody);
  stage.append(board);
  // 手前のテーブル: 戻る／ランクダイヤル／切符／出発（通常画面と同じ構成）
  const table = el('div', 'world-table');
  const backBtn = btn('← 境界駅へ戻る', 'tutorial-back', () => {
    const res = commitTutorial('チュートリアル駅へ戻る', () => {
      tutorialSetStage('station');
    }, { kind: 'stop' });
    if (res.ok) { facility = null; screen = 'station'; render();
      window.scrollTo({ top: 0 }); }
  }, 'world-back');
  const rankPrev = btn('◀', 'tutorial-rank-prev', () => {}, 'world-rank-btn');
  rankPrev.disabled = true;
  rankPrev.setAttribute('aria-label', '前の世界ランク（チュートリアルでは固定）');
  const rankNext = btn('▶', 'tutorial-rank-next', () => {}, 'world-rank-btn');
  rankNext.disabled = true;
  rankNext.setAttribute('aria-label', '次の世界ランク（チュートリアルでは固定）');
  const dialWrap = el('div', 'world-dial-wrap');
  const dial = btn('', 'tutorial-rank-dial', () => {}, 'world-dial');
  dial.disabled = true;
  dial.setAttribute('aria-label', '世界ランク切替ダイヤル（チュートリアルでは固定）');
  dial.append(imgEl(worldSelectFile('ui.rank_dial'), 'world-dial-img',
    'ランク切替ダイヤル'));
  const needle = el('span', 'world-dial-needle');
  needle.dataset.testid = 'rank-needle';
  needle.style.transform = `rotate(${dialAngleForRank(1)}deg)`;
  needle.dataset.angle = String(dialAngleForRank(1));
  const ruby = el('span', 'world-dial-ruby');
  dial.append(needle, ruby);
  const rankLabel = el('div', 'world-rank-label', 'Rank I');
  rankLabel.dataset.testid = 'world-rank-label';
  dialWrap.append(dial, rankLabel);
  const tickets = el('div', 'world-tickets');
  tickets.dataset.testid = 'ticket';
  // Phase 42: はじまりの島はNormal（練習）のみ。切符は初期出現の
  // Normal・Hardの2枚（上位難易度は出現条件どおり出さない）、選択中はNormalのみ。
  for (const diff of tutorialTicketDifficulties()) {
    const ts = tutorialTicketState(diff.difficultyId);
    const b = btn('', `tutorial-difficulty-${diff.difficultyId}`, () => {
      if (ts.notice) { notice = ts.notice; renderMessage(); }
    }, `world-ticket ticket-${diff.difficultyId}` +
      (ts.selected ? ' selected' : ' locked'));
    b.dataset.state = ts.selected ? 'selected' : 'locked';
    b.append(imgEl(worldSelectFile(`ticket.${diff.difficultyId}`),
      'world-ticket-img', `${diff.name}乗車切符`));
    const text = el('span', 'world-ticket-text');
    text.dataset.testid = `ticket-text-${diff.difficultyId}`;
    text.append(el('span', 'world-ticket-diff',
      ts.locked ? `🔒 ${diff.name}` : diff.name),
      el('span', 'world-ticket-country', 'はじまりの島'),
      el('span', 'world-ticket-sub', ts.subText));
    b.append(text);
    tickets.append(b);
  }
  const departBtn = btn('通常攻略', 'tutorial-depart', () => {
    const res = commitTutorial('チュートリアル出発', () => {
      tutorialSetStage('map'); tut().mapPosition = 'arrival';
    }, { kind: 'stop' });
    if (res.ok) { screen = 'tutorial-map'; render(); }
  }, 'world-depart primary');
  departBtn.title = 'はじまりの島へ出発する';
  const autoBtn = btn('オート攻略（未解放）', 'tutorial-auto-open',
    () => {}, 'world-depart world-auto');
  autoBtn.disabled = true;
  autoBtn.dataset.unlocked = '0';
  autoBtn.title = 'チュートリアルではオート攻略は使えません';
  const skipBtn = btn(
    `回想の旅（未解放・切符 ${profile?.skip?.tickets ?? 0}枚）`,
    'tutorial-memory-open', () => {}, 'world-depart world-skip');
  skipBtn.disabled = true;
  skipBtn.dataset.unlocked = '0';
  skipBtn.title = 'チュートリアルでは回想の旅は使えません';
  const departStack = el('div', 'world-depart-stack');
  departStack.dataset.testid = 'world-depart-row';
  departStack.append(departBtn, autoBtn, skipBtn);
  table.append(backBtn, rankPrev, dialWrap, rankNext, tickets, departStack);
  stage.append(table);
  section.append(stage);
  root.append(section);
  renderSaveDebug(root);
}
function renderTutorialMap(root) {
  const t = tut();
  const section = el('section', 'tutorial-stage tutorial-map-stage');
  section.dataset.testid = 'tutorial-map';
  const bg = tutorialFile('tutorial.map-bg');
  if (bg) section.style.backgroundImage = `url("${bg}")`;
  section.append(el('h2', 'tutorial-map-title', 'はじまりの島'));
  const nodes = [
    { id: 'arrival', label: '到着駅', x: 12, y: 68 },
    { id: 'battle', label: '練習戦闘', x: 38, y: 46 },
    { id: 'reward', label: '報酬・編成', x: 63, y: 58 },
    { id: 'final', label: '終着駅', x: 86, y: 34 },
  ];
  const order = ['arrival', 'battle', 'reward', 'final'];
  const currentIdx = t.stage === 'final-map' ? 3
    : t.stage === 'reward' || t.stage === 'deck' ? 2 : 1;
  const line = el('div', 'tutorial-map-route');
  section.append(line);
  nodes.forEach((node, i) => {
    const state = i < currentIdx ? 'done'
      : i === currentIdx ? 'current' : 'locked';
    const b = btn('', `tutorial-node-${node.id}`, () => {
      if (node.id === 'battle' && state === 'current')
        beginTutorialBattle();
      else if (node.id === 'final' && state === 'current')
        completeTutorial();
    }, `tutorial-node ${state}`);
    b.style.left = `${node.x}%`; b.style.top = `${node.y}%`;
    b.dataset.state = state;
    b.disabled = state !== 'current';
    b.append(el('span', 'tutorial-node-dot', state === 'done' ? '✓' : '●'),
      el('span', 'tutorial-node-label', node.label));
    section.append(b);
  });
  root.append(section);
}
function tutorialInfoEl() {
  const overlay = el('div', 'save-dialog-overlay tutorial-overlay');
  const panel = el('section', 'panel save-dialog tutorial-info');
  panel.dataset.testid = 'tutorial-info';
  panel.setAttribute('role', 'dialog');
  panel.append(el('h3', '', '冒険の準備ができました'));
  panel.append(el('p', '',
    '境界駅の施設でデッキ編成・カード修復・交流ができます。' +
    '世界法則はデッキごとに装備でき、国のクリアで解放されます。'));
  panel.append(el('p', '',
    '国を手動でクリアすると、オート攻略と回想の旅が使えるようになります。' +
    '絆・贈り物は休憩室、クエストは切符ポストで確認できます。'));
  panel.append(el('p', 'meta',
    '案内方法の変更・再練習は設定（セーブデータ管理）から行えます。'));
  panel.append(btn('境界駅へ', 'tutorial-info-close', () => {
    tutorialInfoOpen = false; render();
  }, 'primary'));
  overlay.append(panel);
  return overlay;
}
function tutorialSettingsEl() {
  const box = el('div', 'tutorial-settings');
  box.dataset.testid = 'tutorial-settings';
  box.append(el('h4', '', 'チュートリアル案内方法'));
  const t = tut();
  const modeLabel = TUTORIAL_MODE_DEFS.find(d => d.id === t?.mode)?.label ||
    '未選択';
  const statusLabel = { undecided: '未選択', active: '案内中',
    completed: '完了', skipped: '省略', legacy: '既存セーブ（強制なし）' }
    [t?.status] || t?.status;
  box.append(el('p', 'meta', `現在：${modeLabel}（${statusLabel}）`));
  const row = el('div', 'leader-row');
  for (const def of TUTORIAL_MODE_DEFS) {
    const b = btn(def.label, `tutorial-setting-${def.id}`, () => {
      savePanelOpen = false;
      startTutorialMode(def.id, { fromSettings: true });
    }, 'small' + (t?.mode === def.id ? ' primary' : ''));
    row.append(b);
  }
  box.append(row);
  box.append(el('p', 'meta',
    '基本／本作の機能を選ぶと、はじまりの島で再練習できます（報酬は一度だけ）。'));
  return box;
}
// 再読み込み時の復帰: 最後の正常チェックポイント（stage）から再開する。
function resumeTutorial() {
  const t = tut();
  if (!t || t.status !== 'active' || run) return false;
  facility = null;
  switch (t.stage) {
    case 'station': screen = 'station'; return true;
    case 'destination': screen = 'tutorial-destination'; return true;
    case 'map': case 'final-map': screen = 'tutorial-map'; return true;
    case 'battle': {
      if (t.battleState) {
        try {
          battleGeneration++;
          battle = Battle.deserialize(structuredClone(t.battleState));
          battleCtx = { tutorial: true, enemy: enemyById(TUTORIAL_ENEMY_ID),
            style: null, debug: false, finishedHandled: false };
          selection = null; mulliganMarks.clear(); busy = false;
          logSeen = 0; logLines.length = 0; circleGlowSeen = [-1, -1];
          analyticsEventSeen = battle.publicEvents?.length || 0;
          fxSeen = battle.publicEvents?.length || 0;
          animationManager.reset(battleGeneration);
          screen = 'battle';
          if (battle.phase === 'finished' || battle.winner !== null)
            scheduleBattleFinish(battleGeneration);
          else maybeEnemyTurn(battleGeneration);
          return true;
        } catch { t.battleState = null; }
      }
      screen = 'tutorial-map'; return true;
    }
    case 'reward':
      rewardData = tutorialRewardData(); screen = 'reward'; return true;
    case 'deck': openTutorialDeckEdit(); return true;
    default: return false;
  }
}

// ---------- タイトル画面（Closed Beta 0.1） ----------
function continueStatusText() {
  if (!hasExistingSave) return 'セーブデータがありません';
  const countryName = COUNTRIES.find(c =>
    c.countryId === (run?.country || 'toy'))?.name || 'おもちゃの国';
  if (pendingResume?.battle) return `${countryName}・戦闘中`;
  if (run && runStatus() === 'active') return `${countryName}・冒険中`;
  return '境界駅';
}
function titleContinue() {
  if (!pendingResume) return;
  const resume = pendingResume; pendingResume = null; titleConfirm = null;
  adoptResume(resume);
  if (resume.returned) saveCheckpoint('帰還確定');
  render();
}
function titleStationRestart() {
  if (run && runStatus() === 'active' && titleConfirm !== 'station') {
    titleConfirm = 'station'; render(); return;
  }
  if (run?.status === 'active') trackRunEnd('abandon');
  titleConfirm = null; pendingResume = null;
  stopEnemyLoop(); battleGeneration++;
  battle = null; battleCtx = null; run = null; returnedFlag = false;
  facility = null; screen = 'station';
  saveCheckpoint('境界駅から再開');
  notice = '境界駅から再開しました。';
  render();
}
function titleNewGame() {
  if (hasExistingSave && titleConfirm !== 'new') {
    titleConfirm = 'new'; render(); return;
  }
  if (run?.status === 'active') trackRunEnd('abandon');
  titleConfirm = null; pendingResume = null;
  try { saveStore.backupCurrent(); } catch { /* best effort */ }
  stopEnemyLoop(); battleGeneration++;
  battle = null; battleCtx = null;
  profile = createProfile(); run = null; returnedFlag = false;
  playSecondsBase = 0; facility = null; screen = 'station';
  ensureProfileDefaults();
  saveCheckpoint('はじめから');
  notice = '新しい冒険の準備ができました。境界駅で出発先を選んでください。';
  render();
}

function consentDialogEl() {
  const overlay = el('div', 'save-dialog-overlay consent-overlay');
  const panel = el('section', 'panel save-dialog consent-dialog');
  panel.dataset.testid = 'analytics-consent';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.append(el('h3', '', 'プレイ状況の送信について'));
  panel.append(el('p', '',
    'βテスト改善のため、同意いただいた場合のみ、起動・実プレイ時間・画面遷移・' +
    '冒険進行・戦闘結果・カードの使用・獲得・育成・エラー分類・ゲームバージョンを' +
    'Google Analytics 4へ送信します。端末・ブラウザ・アクセス元の分類にも利用されます。氏名・連絡先などの個人を直接識別する情報、' +
    '手札や山札の順序、セーブデータ全体は送信しません。'));
  panel.append(el('p', 'meta',
    '同意しなくても全機能をそのまま遊べます。設定（セーブデータ管理）から' +
    'いつでも送信を停止できます。集計は同意した方のデータのみが対象です。'));
  const row = el('div', 'leader-row');
  row.append(
    btn('同意する', 'consent-grant', () => {
      changeAnalyticsConsent(true); render();
    }, 'primary'),
    btn('同意しない', 'consent-deny', () => {
      changeAnalyticsConsent(false); render();
    }));
  panel.append(row);
  overlay.append(panel);
  return overlay;
}
function lawGuideDialogEl(lawId, firstTime) {
  const law = lawDef(lawId);
  if (!law) return el('div', '');
  const overlay = el('div', 'save-dialog-overlay law-guide-overlay');
  const panel = el('section', 'panel save-dialog law-guide-dialog');
  panel.dataset.testid = 'law-guide-dialog';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', `世界法則「${law.name}」の説明`);
  panel.append(el('div', 'law-guide-kicker',
    firstTime ? '新しい世界法則を解放しました' : '世界法則'));
  const lawFile = worldLawAssetFile(lawId);
  if (lawFile) {
    const limg = imgEl(lawFile, 'law-guide-img', law.name);
    limg.dataset.testid = 'law-guide-img';
    panel.append(limg);
  } else panel.append(el('div', 'law-guide-icon', '📜'));
  panel.append(el('h3', 'law-guide-name', law.name));
  panel.append(el('div', 'law-guide-source', law.source || '世界法則'));
  if (law.flavor) panel.append(el('p', 'law-guide-flavor', law.flavor));
  panel.append(el('p', 'law-guide-text', law.text));
  panel.append(el('p', 'meta',
    '世界法則はデッキごとに1つ装備できます。デッキ編成室のデッキ選択画面で、' +
    '右側パネルから装備・変更してください。解放しても自動では装備されません。'));
  const dismiss = () => {
    profile.lawGuideShown = { ...(profile.lawGuideShown || {}), [lawId]: true };
    if (profile.lawGuidePending === lawId) profile.lawGuidePending = null;
    lawGuideView = null;
    saveCheckpoint('世界法則案内', { minor: true });
  };
  const row = el('div', 'law-guide-actions');
  row.append(
    btn('デッキ編成室へ移動', 'law-guide-to-deck', () => {
      dismiss();
      deckRoomState = null;
      facility = 'carriage'; screen = 'station'; render();
      window.scrollTo({ top: 0 });
    }, 'primary'),
    btn('後で設定する', 'law-guide-later', () => { dismiss(); render(); }));
  panel.append(row);
  overlay.append(panel);
  return overlay;
}
function guideDialogEl() {
  const overlay = el('div', 'save-dialog-overlay');
  const panel = el('section', 'panel save-dialog guide-dialog');
  panel.dataset.testid = 'guide-dialog';
  panel.setAttribute('role', 'dialog');
  panel.append(el('h3', '', '操作説明'));
  panel.append(el('p', '',
    '境界駅でリーダー・デッキを整え、機関車から出発します。星座マップで' +
    '進むマスを選び、通常戦・強敵・イベント・宝箱・休憩を越えて' +
    '中ボスと最終ボスを目指します。'));
  panel.append(el('p', '',
    '戦闘ではマナを使ってカードを出し、ユニットで攻撃します。防壁がいる間は' +
    '防壁を先に攻撃します。敵ターン開始時に小型人形が2体いると合体人形に' +
    '合成されます。最終ボスはHPが半分以下になると覚醒します。'));
  panel.append(el('p', '',
    'カードは所持3枚まで編成でき、4枚目以降は絵本の欠片へ変換されます。' +
    '工房でカード強化、編成室でデッキ編集ができます。進行は自動保存され、' +
    '戦闘の途中からでも再開できます。'));
  panel.append(el('p', '',
    '世界法則は国の最終ボス初回クリアで解放され、デッキごとに1つ装備できます。' +
    '装備・変更はデッキ編成室のデッキ選択画面（右側パネル）で行います。' +
    '出発時に使用デッキの装備が冒険へ引き継がれます。'));
  if (profUnlockedLaws().size) {
    const lawId = profUnlockedLaws().values().next().value;
    panel.append(btn(`世界法則「${lawName(lawId)}」の説明を見る`,
      'guide-law-detail', () => { guideOpen = false; lawGuideView = lawId; render(); }));
  }
  panel.append(el('p', 'meta',
    'キーボード：矢印キーで選択、Enter/Spaceで決定、Escで戻る、Q/Eで切替。'));
  panel.append(btn('読了', 'guide-close', () => {
    guideOpen = false;
    trackEvent('tutorial_complete', { source: 'title', play_seconds: guideClock?.timer.seconds },
      `guide:${sessionStartedAt}`);
    render();
  }, 'primary'));
  overlay.append(panel);
  return overlay;
}
function reportDialogEl() {
  const overlay = el('div', 'save-dialog-overlay');
  const panel = el('section', 'panel save-dialog report-dialog');
  panel.dataset.testid = 'report-dialog';
  panel.setAttribute('role', 'dialog');
  panel.append(el('h3', '', '不具合・感想を報告'));
  panel.append(el('p', '',
    '報告用JSONを書き出して、開発者へ共有してください。自動では外部送信されません。' +
    'セーブデータは含まれません（必要な場合はセーブデータ管理から、' +
    '内容を確認のうえ明示的に書き出して共有してください）。'));
  const ta = document.createElement('textarea');
  ta.rows = 4; ta.placeholder = '感想・不具合の内容（任意、JSONへ含めます）';
  ta.dataset.testid = 'report-text';
  panel.append(ta);
  const row = el('div', 'leader-row');
  row.append(
    btn('報告JSONを書き出す', 'report-export', () => {
      const report = buildTestReport({
        version: analytics.config.gameVersion, leaderId: profLeaderId(), deck: profDeck(),
        runSeed: run?.seed ?? null, screen,
        battle: battle ? { phase: battle.phase, current: battle.current,
          winner: battle.winner, hp: [...battle.hp], log: [...logLines] } : null,
        playSeconds: currentPlaySeconds(), rewards: run?.history ?? null,
        errors: [...errorLog], savedAt: lastSavedAt,
      });
      report.comment = ta.value;
      downloadText('storybook-report.json', JSON.stringify(report, null, 2));
      notice = '報告JSONを書き出しました。';
      renderMessage();
    }, 'primary'),
    btn('閉じる', 'report-close', () => { reportOpen = false; render(); }));
  panel.append(row);
  overlay.append(panel);
  return overlay;
}

function renderTitle(root) {
  const section = el('section', 'title-screen');
  section.dataset.testid = 'title-screen';
  const bg = assetFile('bg.title');
  if (bg) section.style.backgroundImage = `url("${bg}")`;
  // 背景無改変の別レイヤー演出（星・ライト・蒸気・線路の光）
  const fx = el('div', `title-fx${fxSpeed === 'skip' ? ' fx-off' : ''}`);
  fx.setAttribute('aria-hidden', 'true');
  fx.innerHTML = '<span class="title-stars"></span><span class="title-lamp"></span>' +
    '<span class="title-steam s1"></span><span class="title-steam s2"></span>' +
    '<span class="title-rail-light"></span>';
  section.append(fx);
  const panel = el('div', 'title-panel');
  panel.append(el('h1', 'title-logo', '境界列車と幻想の絵本'));
  const menu = el('nav', 'title-menu');
  menu.setAttribute('aria-label', 'タイトルメニュー');
  const cont = btn('', 'title-continue', titleContinue, 'title-menu-btn primary');
  cont.append(el('span', 'title-menu-main', 'つづきから'),
    el('span', 'title-menu-sub', continueStatusText()));
  cont.disabled = !hasExistingSave;
  const station = btn('', 'title-station', titleStationRestart, 'title-menu-btn');
  station.append(el('span', 'title-menu-main',
    titleConfirm === 'station' ? '冒険を放棄して境界駅へ（再クリック）' : '境界駅から再開'));
  const fresh = btn('', 'title-new', titleNewGame, 'title-menu-btn');
  fresh.append(el('span', 'title-menu-main',
    titleConfirm === 'new' ? 'セーブを初期化して開始（再クリック）' : 'はじめから'));
  const saveBtn = btn('', 'title-save', () => { savePanelOpen = true; render(); },
    'title-menu-btn');
  saveBtn.append(el('span', 'title-menu-main', 'セーブデータ管理'));
  const guideBtn = btn('', 'title-guide', () => {
    guideOpen = true;
    guideClock = clockStart('guide', sessionStartedAt);
    trackEvent('tutorial_start', { source: 'title' },
      `guide:${sessionStartedAt}`);
    render();
  }, 'title-menu-btn');
  guideBtn.append(el('span', 'title-menu-main', '操作説明'));
  const reportBtn = btn('', 'title-report', () => { reportOpen = true; render(); },
    'title-menu-btn');
  reportBtn.append(el('span', 'title-menu-main', '不具合・感想を報告'));
  const audioBtn = btn('', 'title-audio', () => { audioPanelOpen = true; render(); },
    'title-menu-btn');
  audioBtn.append(el('span', 'title-menu-main', '音響設定'));
  const devBtn = btn('', 'title-dev-mode', () => { devModeConfirmOpen = true; render(); },
    'title-menu-btn');
  devBtn.append(el('span', 'title-menu-main', '検証モード'),
    el('span', 'title-menu-sub', '開発・動作確認用（通常データに影響しません）'));
  menu.append(cont, station, fresh, saveBtn, guideBtn, reportBtn, audioBtn);
  if (!DEV_MODE) menu.append(devBtn);
  panel.append(menu);
  if (titleConfirm === 'station')
    panel.append(el('p', 'title-note',
      '進行中の冒険を放棄して境界駅から再開します。恒久データは保持されます。'));
  if (titleConfirm === 'new')
    panel.append(el('p', 'title-note',
      '現在のセーブを初期化します。直前のデータはバックアップへ退避されます。'));
  const ver = el('p', 'title-version', GAME_VERSION_LABEL + ' / ' + BUILD_PHASE_LABEL + ' / Analytics 1');
  ver.dataset.testid = 'title-version';
  panel.append(ver);
  section.append(panel);
  root.append(section);
  if (analytics.needsConsent && !DEV_MODE) root.append(consentDialogEl());
  if (guideOpen) root.append(guideDialogEl());
  if (reportOpen) root.append(reportDialogEl());
  if (savePanelOpen) renderSaveDebug(root, { bar: false });
  if (audioPanelOpen) root.append(audioSettingsDialogEl());
  if (devModeConfirmOpen && !DEV_MODE) root.append(devModeConfirmDialogEl());
}

// Phase 13: 検証版への遷移確認。通常版はリンクのみで検証ロジックを持たない。
function devModeConfirmDialogEl() {
  const overlay = el('div', 'save-dialog-overlay');
  const panel = el('section', 'panel save-dialog');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', '検証モード');
  panel.dataset.testid = 'dev-mode-dialog';
  panel.append(el('h3', '', '検証モード'),
    el('p', '', '開発・動作確認用のモードです。'),
    el('p', '', 'カードやアイテム、戦闘条件を自由に変更できます。通常プレイのデータには影響しません。'));
  const row = el('div', 'leader-row');
  row.append(
    btn('キャンセル', 'dev-mode-cancel', () => {
      devModeConfirmOpen = false; render();
    }, 'small'),
    btn('開始する', 'dev-mode-start', () => {
      window.location.href = 'dev.html';
    }, 'small primary'));
  panel.append(row);
  overlay.append(panel);
  overlay.addEventListener('click', ev => {
    if (ev.target === overlay) { devModeConfirmOpen = false; render(); }
  });
  return overlay;
}

// Phase 05.1 音響設定UI（タイトル／ゲーム内設定共通）
function audioSettingsEl() {
  const box = el('div', 'audio-settings');
  box.dataset.testid = 'audio-settings';
  box.append(el('h4', '', '音響設定'));
  const st = audioManager.settings;
  const row = (label, key, testid) => {
    const wrap = el('label', 'audio-volume-row');
    const input = document.createElement('input');
    input.type = 'range'; input.min = '0'; input.max = '100'; input.step = '1';
    input.value = String(Math.round(st[key] * 100));
    input.dataset.testid = testid;
    input.setAttribute('aria-label', label);
    const val = el('span', 'audio-volume-value', `${input.value}%`);
    input.addEventListener('input', () => {
      audioManager.setSettings({ [key]: Number(input.value) / 100 });
      val.textContent = `${input.value}%`;
    });
    input.addEventListener('change', () => playSe('se_select'));
    wrap.append(el('span', '', label), input, val);
    return wrap;
  };
  box.append(row('マスター音量', 'master', 'audio-master'),
    row('BGM音量', 'bgm', 'audio-bgm'),
    row('効果音音量', 'se', 'audio-se'));
  const muteRow = el('div', 'leader-row');
  const muteBtn = btn(st.muted ? 'ミュート解除' : 'ミュートする', 'audio-mute', () => {
    audioManager.setMuted(!audioManager.settings.muted);
    render();
  }, 'small');
  muteBtn.setAttribute('aria-pressed', String(st.muted));
  muteRow.append(muteBtn,
    btn('効果音テスト', 'audio-se-test', () => playSe('se_confirm'), 'small'));
  box.append(muteRow);
  box.append(gachaQualitySettingsEl());
  return box;
}
function audioSettingsDialogEl() {
  const overlay = el('div', 'save-dialog-overlay');
  const panel = el('section', 'panel save-dialog audio-dialog');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', '音響設定');
  panel.dataset.testid = 'audio-dialog';
  const head = el('div', 'save-dialog-head');
  head.append(el('h3', '', '音響設定'),
    btn('閉じる', 'audio-panel-close', () => { audioPanelOpen = false; render(); }, 'small'));
  panel.append(head, audioSettingsEl());
  overlay.append(panel);
  overlay.addEventListener('click', ev => {
    if (ev.target === overlay) { audioPanelOpen = false; render(); }
  });
  return overlay;
}

function renderSaveDebug(root, opts = {}) {
  // 施設画面内では表示しない（施設は単一画面。セーブ/デバッグは駅ホームと航路室のみ）
  if (screen === 'station' && facility) return;
  if (opts.bar !== false) {
    const bar = el('div', 'save-panel-bar');
    bar.append(btn('セーブデータ管理', 'save-panel-toggle', () => {
      savePanelOpen = true; render();
    }, 'small'));
    if (debugAllowed) {
      bar.append(btn(debugOn ? 'デバッグを閉じる' : 'デバッグ', 'debug-toggle',
        () => { debugOn = !debugOn; render(); }, 'small'));
    }
    root.append(bar);
  }
  // デバッグパネルはモーダルにせず駅画面下へ表示する（?debug=1 のみ。
  // キーボード操作や施設選択を塞がないため。セーブJSONはダイアログのまま）
  if (debugAllowed && debugOn) root.append(debugPanelEl());
  if (!savePanelOpen) return;
  const overlay = el('div', 'save-dialog-overlay');
  const savePanel = el('section', 'panel save-dialog');
  savePanel.setAttribute('role', 'dialog');
  savePanel.setAttribute('aria-modal', 'true');
  savePanel.setAttribute('aria-label', 'セーブデータ管理');
  savePanel.dataset.testid = 'save-dialog';
  const head = el('div', 'save-dialog-head');
  head.append(el('h3', '', 'セーブデータ管理'),
    btn('閉じる', 'save-panel-close', () => {
      savePanelOpen = false; confirmArm = ''; render();
    }, 'small'));
  savePanel.append(head);
  const saveMeta = el('p', 'meta',
    `${GAME_VERSION_LABEL}／通常はブラウザ内に自動保存されます。旧セーブは自動移行されます。` +
    `最終保存：${lastSavedAt ? new Date(lastSavedAt).toLocaleString('ja-JP') : 'なし'}`);
  saveMeta.dataset.testid = 'save-last-saved';
  savePanel.append(saveMeta);
  const ta = document.createElement('textarea');
  ta.id = 'save-json'; ta.rows = 5; ta.placeholder = 'セーブJSONをここに貼り付け';
  ta.dataset.testid = 'save-json';
  savePanel.append(ta);
  const saveBtns = el('div', 'leader-row');
  saveBtns.append(
    btn('JSONを書き出す', 'save-export', () => {
      try {
        ta.value = JSON.stringify(JSON.parse(serializeCheckpoint(
          profile, run && !returnedFlag ? run : null, battleCheckpoint(),
          { savedAt: lastSavedAt, playSeconds: currentPlaySeconds() },
          saveValidationOpts)), null, 2);
        ta.select();
        notice = 'セーブJSONを書き出しました。コピーして保管してください。'; renderMessage();
      } catch (e) { notice = `書き出し失敗：${e.message}`; renderMessage(); }
    }),
    btn('JSONを読み込む', 'save-import', () => importSave(ta.value)),
    btn('ファイルへ書き出す', 'save-export-file', () => {
      try {
        const raw = serializeCheckpoint(profile,
          run && !returnedFlag ? run : null, battleCheckpoint(),
          { savedAt: lastSavedAt, playSeconds: currentPlaySeconds() },
          saveValidationOpts);
        downloadText('storybook-save.json', raw);
        notice = 'セーブJSONファイルを書き出しました。'; renderMessage();
      } catch (e) { notice = `書き出し失敗：${e.message}`; renderMessage(); }
    }),
    btn('ファイルから読み込む', 'save-import-file', () => {
      const input = document.createElement('input');
      input.type = 'file'; input.accept = 'application/json,.json';
      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (file) importSave(await file.text());
      });
      input.click();
    }),
    btn('テスト情報JSON', 'test-report-export', () => {
      const report = buildTestReport({
        version: analytics.config.gameVersion, leaderId: profLeaderId(), deck: profDeck(),
        runSeed: run?.seed ?? null, screen,
        battle: battle ? { phase: battle.phase, current: battle.current,
          winner: battle.winner, hp: [...battle.hp],
          log: [...logLines] } : null,
        playSeconds: currentPlaySeconds(),
        rewards: run?.history ?? null, errors: [...errorLog],
        savedAt: lastSavedAt,
      });
      downloadText('storybook-test-report.json', JSON.stringify(report, null, 2));
      notice = 'テスト情報を書き出しました（個人情報は含まれません）。';
      renderMessage();
    }),
    btn(confirmArm === 'reset' ? '本当に初期化する（再クリック）' : 'プロフィール初期化',
      'profile-reset', () => {
        if (confirmArm !== 'reset') { confirmArm = 'reset'; render(); return; }
        confirmArm = ''; savePanelOpen = false;
        try { profile = callByParams(createProfile, bag(), [{}]) || {}; }
        catch { profile = {}; }
        run = null; returnedFlag = false; deckEdit = null; deckRoomState = null;
        ensureProfileDefaults(); saveCheckpoint('初期化');
        notice = 'プロフィールを初期化しました。'; render();
      }, 'danger'),
  );
  savePanel.append(saveBtns);
  const analyticsBox = el('div', 'analytics-settings');
  analyticsBox.append(el('h4', '', 'プレイ状況の送信（分析）'));
  analyticsBox.append(el('p', 'meta',
    analytics.measurementIdConfigured && analytics.environmentAllowed
      ? `現在の設定：${analytics.consent === 'granted' ? '送信する' : '送信しない'}（同意者のみ集計）`
      : '現在の設定：測定ID未設定または開発環境のため外部送信は行われません。'));
  const testerInput = document.createElement('input');
  testerInput.placeholder = 'テスター名（任意・この端末内のみ保存）';
  testerInput.value = analytics.getTesterName();
  testerInput.dataset.testid = 'tester-name';
  testerInput.addEventListener('change', () =>
    analytics.setTesterName(testerInput.value));
  const analyticsRow = el('div', 'leader-row');
  analyticsRow.append(testerInput,
    btn('送信に同意する', 'analytics-grant', () => {
      changeAnalyticsConsent(true); render();
    }, 'small'),
    btn('送信を停止する', 'analytics-deny', () => {
      changeAnalyticsConsent(false); render();
    }, 'small'),
    btn('不具合・感想を報告', 'save-report-open', () => {
      savePanelOpen = false; reportOpen = true;
      if (screen !== 'title') { /* 報告はタイトルでも駅でも開ける */ }
      render();
    }, 'small'));
  analyticsBox.append(analyticsRow);
  savePanel.append(analyticsBox);
  savePanel.append(tutorialSettingsEl());
  savePanel.append(audioSettingsEl());
  overlay.append(savePanel);
  overlay.addEventListener('click', ev => {
    if (ev.target === overlay) { savePanelOpen = false; confirmArm = ''; render(); }
  });
  root.append(overlay);
}
function downloadText(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function importSave(text) {
  try {
    // 全体を一時候補として検証してから採用する。失敗時は現在の状態・保存を保持。
    const candidate = deserializeCheckpoint(text, saveValidationOpts);
    const resume = prepareResume(candidate.profile, candidate.run,
      candidate.battle, saveValidationOpts);
    try { saveStore.backupCurrent(); } catch { /* best effort */ }
    playSecondsBase = candidate.playSeconds ?? playSecondsBase;
    pendingResume = null;
    adoptResume(resume);
    const persisted = saveCheckpoint('読み込み');
    notice = persisted ? 'セーブJSONを読み込みました。'
      : 'セーブJSONをメモリ上に読み込みましたが、自動保存できませんでした。';
    savePanelOpen = false;
    render();
  } catch (e) {
    notice = `読み込み失敗：${e.message}`; renderMessage();
  }
}
let departing = false; // 出発演出中の二重クリック防止（ラン二重生成防止）
function depart(fixedSeed = null) {
  if (departing) return;
  // 時空航路室からの出発: 切符選択後、列車が航路上を選択中の島へ移動してから遷移。
  // 駅の大時計演出は航路室への入室時に再生済みのため、ここでは二重に再生しない。
  // 演出省略時は0msで即時遷移し、既存フロー・乱数・保存には影響しない。
  if (screen === 'world') {
    const fxMs = worldFxMs('depart');
    if (fxMs > 0) {
      departing = true;
      const stage = document.querySelector('[data-testid="world-select"]');
      const train = document.querySelector('[data-testid="world-train"]');
      const slot = WORLD_SELECT_DEFS.slots[Number(stage?.dataset.selectedSlot || 0)];
      document.querySelector('[data-testid="depart"]')?.setAttribute('disabled', '');
      if (train && slot) {
        train.classList.add('departing');
        train.style.transitionDuration = `${fxMs}ms`;
        requestAnimationFrame(() => {
          train.style.left = `${slot.x}%`;
          train.style.top = `${slot.y + 16}%`;
        });
      }
      setTimeout(() => { departing = false; departNow(fixedSeed); }, fxMs);
      return;
    }
    departNow(fixedSeed);
    return;
  }
  // 駅画面からの直接出発（デバッグ固定シード等）は従来の大時計演出を使う。
  const fxMs = screen === 'station' ? (stationFxHandle?.departFx?.() ?? 0) : 0;
  if (fxMs > 0) {
    departing = true;
    document.querySelector('[data-testid="station-stage"]')
      ?.scrollIntoView({ block: 'start' });
    setTimeout(() => { departing = false; departNow(fixedSeed); }, fxMs);
    return;
  }
  departNow(fixedSeed);
}
function departNow(fixedSeed = null, opts = {}) {
  const seed = fixedSeed ?? Math.floor(Math.random() * 2 ** 31);
  returnedFlag = false;
  try {
    const departOpts = {
      seed, leaderId: opts.leaderId ?? profLeaderId(),
      lawId: opts.lawId, // 未指定時は使用保存デッキの装備法則（createRun）
      deck: profDeck(), country: opts.country ?? routeCountry,
      difficulty: opts.difficulty ?? routeDifficulty,
      controlMode: opts.controlMode || 'manual',
      autoSettings: opts.autoSettings || null,
    };
    // callByParamsは分割代入の既定値で切れるため、確定APIを直接呼ぶ
    const ret = createRun(profile, departOpts);
    adoptReturn(ret);
    if (!run && ret && typeof ret === 'object' && !ret.profile) run = ret;
    if (!run) throw new Error('ランを作成できませんでした');
  } catch (e) {
    notice = `出発できません：${e.message}`; renderMessage(); return;
  }
  mapCam = null; mapCamKey = ''; mapSelectedNodeId = null; mapViewMode = 'focus'; mapLastPosition = undefined;
  pendingStarFx = null; pendingConstellationComplete = null;
  runClock = analytics.enabled ? clockStart('run', run.seed) : null;
  // Phase 57: 出発の保存が確定するまで画面遷移・成功通知をしない（進行停止型）
  const finishDepart = () => {
    trackEvent('run_start', { ...runParams(), leader_level: run.growthSnapshot?.leaderLevel, control_mode: run.control?.mode || 'manual' }, `run:${run?.seed}`);
    if (run.control?.mode === 'auto') applyAutoFx();
    notice = run.control?.mode === 'auto'
      ? 'オート攻略を開始しました。'
      : `${COUNTRIES.find(c => c.countryId === run.country)?.name || 'おもちゃの国'}に到着しました。進むマスを選んでください。`;
    screen = 'map'; render();
    if (run.control?.mode === 'auto') {
      if (autoSession) autoSession.paused = false;
      scheduleAutoStep(0);
    }
  };
  if (!saveCheckpoint('出発')) {
    pendingSaveFailure = { reason: '出発', continuation: finishDepart,
      conflict: !!saveConflictFlag };
    pauseAutoForSave();
    notice = '保存できないため出発を確定できませんでした。';
    render(); return;
  }
  finishDepart();
}

// ---------- マップ ----------
const NODE_LABELS = {
  battle: '通常戦闘', normal: '通常戦闘', enemy: '通常戦闘', fight: '通常戦闘',
  elite: '強敵', strong: '強敵', miniboss: '強敵',
  midboss: '中ボス', mid_boss: '中ボス', boss1: '中ボス',
  finalboss: '最終ボス', final_boss: '最終ボス', boss: 'ボス', lastboss: '最終ボス',
  event: 'イベント', chest: '宝箱', treasure: '宝箱', rest: '休憩', heal: '休憩',
};
const nodeType = n => String(n?.type ?? n?.kind ?? n?.nodeType ?? '').toLowerCase().replace(/[\s-]/g, '_');
const nodeIdOf = n => n?.id ?? n?.nodeId ?? n?.key;
function isBattleNode(n) {
  return ['battle', 'normal', 'enemy', 'fight', 'elite', 'strong', 'miniboss',
    'midboss', 'mid_boss', 'boss1', 'finalboss', 'final_boss', 'boss', 'lastboss']
    .includes(nodeType(n));
}
function mapLayers() {
  const raw = pick(run, ['map', 'layers', 'nodes', 'route'], null);
  let nodes = [];
  if (Array.isArray(raw) && raw.length && Array.isArray(raw[0])) {
    raw.forEach((layer, i) => asArray(layer).forEach(n =>
      nodes.push({ ...n, _layer: n.layer ?? n.depth ?? i })));
  } else if (Array.isArray(raw)) {
    nodes = raw.map(n => ({ ...n, _layer: n.layer ?? n.depth ?? 0 }));
  } else if (raw && typeof raw === 'object') {
    const layers = raw.layers ?? raw.nodes ?? [];
    if (Array.isArray(layers) && layers.length && Array.isArray(layers[0]))
      layers.forEach((layer, i) => asArray(layer).forEach(n =>
        nodes.push({ ...n, _layer: n.layer ?? n.depth ?? i })));
    else nodes = asArray(layers).map(n => ({ ...n, _layer: n.layer ?? n.depth ?? 0 }));
  }
  const byLayer = new Map();
  for (const n of nodes) {
    const l = Number(n._layer) || 0;
    if (!byLayer.has(l)) byLayer.set(l, []);
    byLayer.get(l).push(n);
  }
  return [...byLayer.entries()].sort((a, b) => a[0] - b[0]).map(([, ns]) => ns);
}
function availableNodeIds() {
  try {
    const r = callByParams(availableNodes, bag(), [run]);
    const ids = new Set(asArray(r).map(n => typeof n === 'object' ? nodeIdOf(n) : n).filter(x => x !== undefined));
    if (ids.size) return ids;
  } catch { /* フォールバックへ */ }
  const ids = new Set();
  for (const layer of mapLayers()) for (const n of layer)
    if (['available', 'selectable', 'open', 'current'].includes(String(n.status ?? n.state ?? '')))
      ids.add(nodeIdOf(n));
  return ids;
}

// ---------- ボス直前準備（情報公開→自由編集→開始/戻る） ----------
function renderBossPrep(root) {
  const node = bossPrepNode;
  if (!node || !run) { screen = 'map'; renderMap(root); return; }
  const enemy = getEnemy(node.enemyId);
  const hardBoss = run?.country === 'toy' && run?.difficulty === 'hard' &&
    node.type === 'finalboss';
  const info = hardBoss ? TOY_HARD_BOSS_PUBLIC_INFO
    : BOSS_PUBLIC_INFO[node.enemyId] || {};
  const enemyName = hardBoss ? TOY_HARD_BOSS.name : enemy?.name;
  const enemyMaxHp = hardBoss ? TOY_HARD_BOSS.maxHp : enemy?.maxHp;
  const panel = el('section', 'panel boss-prep');
  panel.dataset.testid = 'boss-prep';
  if (hardBoss) panel.dataset.difficulty = 'hard';
  panel.append(el('h3', '', `⚔ ボス直前準備：${enemyName || ''}`));
  panel.append(autoBarEl());
  const portrait = hardBoss
    ? assetFile(TOY_HARD_BOSS.appearance.normalAssetId)
    : portraitFor({ enemy, name: enemy?.name, variant: 'leaderIcon' });
  if (portrait) {
    const img = imgEl(portrait, 'boss-prep-portrait', enemyName);
    img.dataset.testid = 'boss-prep-portrait';
    if (hardBoss) img.dataset.assetId = TOY_HARD_BOSS.appearance.normalAssetId;
    panel.append(img);
  }
  panel.append(el('p', '', `最大HP ${enemyMaxHp}／戦術傾向：${info.tactics || ''}`));
  for (const ability of info.abilities || [])
    panel.append(el('p', 'meta', `・${ability}`));
  panel.append(el('h4', '', '代表カード（一部公開）'));
  const pub = el('div', 'deck-grid');
  for (const id of info.publicCards || []) {
    const c = cardEl(id, { cls: 'mini', level: 1 });
    c.dataset.testid = 'boss-public-card'; c.dataset.cardId = id;
    pub.append(c);
  }
  panel.append(pub);
  for (const hint of info.hints || [])
    panel.append(el('p', 'meta hint', `💡 ${hint}`));
  panel.append(el('p', 'meta',
    `あなたのHP ${run.hp} / ${run.maxHp}・${leaderName(run.leaderId)} Lv${run.growthSnapshot?.leaderLevel ?? 1}` +
    '（準備画面では回復しません）'));
  {
    const grid = el('div', 'deck-grid');
    const counts = {};
    for (const id of run.deck) counts[id] = (counts[id] || 0) + 1;
    for (const id of Object.keys(counts).sort()) {
      const c = cardEl(id, { cls: 'mini', level: displayLevel(id) });
      c.append(el('div', 'count-badge', `×${counts[id]}`));
      c.dataset.testid = 'deck-card'; c.dataset.cardId = id;
      grid.append(c);
    }
    panel.append(el('h4', '', '現在のデッキ'), grid);
    const ops = el('div', 'leader-row');
    ops.append(
      btn('デッキを自由編集する', 'bossprep-edit-open', () => {
        openRunDeckEdit('bossprep');
      }),
      btn('戦闘開始', 'bossprep-start', () => {
        const target = bossPrepNode;
        bossPrepNode = null; deckEdit = null;
        startRunBattle(target);
      }, 'primary'),
      btn('マップへ戻る', 'bossprep-back', () => {
        closeBossPrep(run); bossPrepNode = null; deckEdit = null;
        saveCheckpoint('ボス前準備を閉じる');
        screen = 'map'; render();
      }),
    );
    panel.append(ops);
  }
  root.append(panel);
}

// ---------- 即時交換（強敵/宝箱/中ボス報酬のみ・1枠1枚） ----------
function renderExchange(root) {
  const offers = run ? pendingExchangeOffers(run) : [];
  if (!offers.length) {
    if (exchangeNext === 'result') showResultScreen(resultData || { outcome: 'clear' });
    else if (run?.prepNodeId) {
      bossPrepNode = run.map.layers.flat().find(n => n.id === run.prepNodeId) || null;
      screen = bossPrepNode ? 'bossprep' : 'map';
      if (bossPrepNode) renderBossPrep(root); else renderMap(root);
    } else { screen = 'map'; renderMap(root); }
    return;
  }
  const offer = offers[0];
  const panel = el('section', 'panel exchange-panel');
  panel.dataset.testid = 'exchange';
  panel.append(el('h3', '', '🔄 即時交換'));
  panel.append(autoBarEl());
  panel.append(el('p', 'meta',
    '獲得したカードを含め、解放済みカードから現在のデッキを自由に編集できます。' +
    '従来どおり報酬カードとデッキの1枚を交換することも、そのまま進むこともできます。' +
    '獲得したカードは編集・交換しなくても所持カードとして保存されます。'));
  panel.append(el('p', 'meta', `交換候補の所持枚数：${ownedOf(offer.cardId)} / 3枚`));
  const cand = el('div', 'exchange-candidate');
  cand.append(el('div', 'meta', '交換候補'));
  const candCard = cardEl(offer.cardId, { level: displayLevel(offer.cardId) });
  candCard.dataset.testid = 'exchange-candidate'; candCard.dataset.cardId = offer.cardId;
  cand.append(candCard);
  panel.append(cand);
  panel.append(el('h4', '', '交換先のデッキカードを選ぶ'));
  const grid = el('div', 'deck-grid');
  run.deck.forEach((id, index) => {
    const c = cardEl(id, { cls: 'mini', level: displayLevel(id), onClick: () => {
      const runSnapshot = structuredClone(run);
      const profileSnapshot = structuredClone(profile);
      try {
        applyExchange(profile, run, offer.id, index);
        if (!saveCheckpoint('即時交換')) {
          run = runSnapshot; profile = profileSnapshot;
          notice = '保存に失敗したため交換を取り消しました。';
        } else notice = `${cardName(id)}と${cardName(offer.cardId)}を交換しました。`;
      } catch (e) {
        run = runSnapshot; profile = profileSnapshot;
        notice = /invalid deck/.test(e.message)
          ? '交換できません：同一カード3枚・所持枚数の制限を満たしません。'
          : `交換できません：${e.message}`;
      }
      render();
    } });
    c.dataset.testid = 'exchange-deck-card';
    c.dataset.cardId = id; c.dataset.index = index;
    grid.append(c);
  });
  panel.append(grid);
  const exchangeOps = el('div', 'leader-row exchange-ops');
  exchangeOps.append(btn('デッキを編集する', 'exchange-edit-deck', () => {
    openRunDeckEdit('reward', offer.id);
  }, 'primary'));
  panel.append(exchangeOps);
  panel.append(btn('そのまま進む（交換しない）', 'exchange-skip', () => {
    const runSnapshot = structuredClone(run);
    try {
      applyExchange(profile, run, offer.id, null);
      if (!saveCheckpoint('即時交換スキップ')) {
        run = runSnapshot;
        notice = '保存に失敗したため取り消しました。';
      }
    } catch (e) { run = runSnapshot; notice = `スキップできません：${e.message}`; }
    render();
  }));
  root.append(panel);
}
function renderLegacyMap(root) {
  const hero = el('section', 'panel hero map-hero');
  hero.style.backgroundImage =
    `linear-gradient(rgba(255,248,231,.6),rgba(255,248,231,.88)),url(${ASSETS.bg})`;
  const legacyCountry = COUNTRIES.find(c =>
    c.countryId === (run?.country || 'toy'));
  hero.append(el('h2', '', `${run?.country === 'magic' ? '🔮' : '🧸'} ${legacyCountry?.name || 'おもちゃの国'}`));
  hero.append(el('p', 'meta', legacyCountry?.description ||
    '誰にも遊んでもらえなくなった玩具たちの国。守護者の試練を越えて、人形の少女に会いに行きましょう。'));
  root.append(hero, runEffectsPanel());
  const avail = availableNodeIds();
  const completed = idSet(pick(run, ['completedNodeIds', 'visitedNodeIds', 'visited', 'clearedNodeIds'], []));
  const currentId = pick(run, ['currentNodeId', 'position', 'currentNode'], null);
  const mapPanel = el('section', 'panel map-panel');
  mapPanel.dataset.testid = 'map';
  const layers = mapLayers();
  if (!layers.length) mapPanel.append(el('p', 'meta', 'マップ情報を取得できませんでした。'));
  layers.forEach((nodes, li) => {
    const row = el('div', 'map-layer');
    row.append(el('div', 'map-layer-label', `第${li + 1}層`));
    const nodesRow = el('div', 'map-nodes');
    for (const n of nodes) {
      const id = nodeIdOf(n);
      const type = nodeType(n);
      const status = String(n.status ?? n.state ?? '');
      const isAvail = avail.has(id);
      const isDone = completed.has(id) || ['completed', 'cleared', 'done', 'visited'].includes(status);
      const isCurrent = id === currentId || status === 'current';
      const enemy = enemyById(n.enemyId ?? n.enemy);
      const label = NODE_LABELS[type] || n.label || n.name || type || 'マス';
      const b = el('button', `map-node node-${type}${isAvail ? ' available' : ''}${isDone ? ' done' : ''}${isCurrent ? ' current' : ''}`);
      b.dataset.testid = 'map-node'; b.dataset.nodeId = id ?? ''; b.dataset.nodeType = type;
      const icon = { event: '🎪', chest: '🎁', treasure: '🎁', rest: '🛋', heal: '🛋' }[type]
        || (type.includes('boss') ? '👑' : type === 'elite' || type === 'strong' ? '⚔' : '🧩');
      b.append(el('div', 'node-icon', isDone ? '✓' : icon));
      b.append(el('div', 'node-label', label));
      if (enemy?.name) b.append(el('div', 'meta', enemy.name));
      else if (n.name && n.name !== label) b.append(el('div', 'meta', n.name));
      b.append(el('div', 'node-status',
        isDone ? '攻略済み' : isCurrent ? '現在地' : isAvail ? '選択できます' : '先の候補'));
      const portrait = portraitFor({ enemy, name: enemy?.name, variant: 'battle' });
      if (portrait && enemy) b.prepend(imgEl(portrait, 'node-portrait', enemy?.name || '')); // 敵マスは立ち絵を表示
      b.disabled = !isAvail;
      if (isAvail) b.title = `${label}${enemy?.name ? `「${enemy.name}」` : ''}へ進む`;
      guardOnce(b, () => selectNode(n));
      nodesRow.append(b);
    }
    row.append(nodesRow);
    mapPanel.append(row);
  });
  root.append(mapPanel);
  const ops = el('div', 'leader-row');
  ops.append(btn(confirmArm === 'retreat' ? '本当に撤退する（再クリック）' : '撤退して帰還する',
    'retreat', () => {
      if (confirmArm !== 'retreat') { confirmArm = 'retreat'; render(); return; }
      confirmArm = ''; doRetreat();
    }, 'danger'));
  ops.append(el('span', 'meta', '撤退しても、取得済みの報酬は保持されます。'));
  root.append(ops, autoBarEl());
}
// ---------- 星座型冒険マップ（Phase 03.2） ----------
// レイヤー: 地形背景 → 星座シルエット → 光の航路 → 星・施設 → 列車 →
// 選択/発光/移動エフェクト → 最小限UI。接続線・星・施設は動的配置し、
// 画像へ合成しない。閲覧（ドラッグ/ホイール/タッチ）と移動は分離する。
const mapFxMs = kind => {
  if (run?.control?.mode === 'auto' && autoSession && !autoSession.paused)
    return kind === 'move' ? autoSpeedTiming(autoSettingsOf().speed).mapDelay : 0;
  return fxSpeed === 'skip' ? 0
    : kind === 'move'
      ? (fxSpeed === 'short' ? CONSTELLATION_MAP_DEFS.moveShortMs : CONSTELLATION_MAP_DEFS.moveMs)
      : CONSTELLATION_MAP_DEFS.completeMs;
};
function constellationNodes() {
  if (!run?.map?.arrival) return [];
  return [run.map.arrival, ...run.map.layers.flat()];
}
function currentMapNode() {
  const nodes = constellationNodes();
  return nodes.find(n => n.id === run.position) || run.map.arrival;
}
function captureConstellation(ret) {
  const c = ret?.constellation;
  if (!c) return;
  if (c.newly) pendingStarFx = c.positionId;
  if (c.completedNow) pendingConstellationComplete = c;
  if (c.halfNow) notice = `⭐ 星座収集50%達成（${c.count}/${c.total}）。段階報酬は未確定のため仮表示です。`;
}
function renderMap(root) {
  if (run?.map?.kind !== 'constellation') { renderLegacyMap(root); return; }
  const def = constellationDef(run.country || 'toy');
  const nodes = constellationNodes();
  const byId = new Map(nodes.map(n => [n.id, n]));
  const avail = availableNodeIds();
  const completed = new Set(run.visited || []);
  const current = currentMapNode();
  if (mapLastPosition !== (run.position || null)) {
    mapLastPosition = run.position || null;
    mapSelectedNodeId = [...avail][0] || current.id; // 到着時は次の候補を初期選択
  }
  if (!mapSelectedNodeId || !byId.has(mapSelectedNodeId))
    mapSelectedNodeId = [...avail][0] || current.id;
  const status = constellationStatus(profile, run.country || 'toy', run.difficulty || 'normal');
  const overview = mapViewMode === 'overview';

  const wrap = el('div', `map-screen${overview ? ' overview' : ''}`);
  wrap.dataset.testid = 'map-screen';
  wrap.dataset.viewMode = mapViewMode;
  const stage = el('section', 'constellation-stage');
  const mapBg = assetFile(def?.backgroundAssetId || 'bg.toy-country');
  stage.style.backgroundImage =
    `linear-gradient(rgba(10,12,34,.78),rgba(10,12,34,.88)),url(${mapBg})`;
  stage.dataset.testid = 'map';
  stage.dataset.constellation = def?.name || '';
  stage.dataset.viewMode = mapViewMode;
  const world = el('div', 'constellation-world');
  world.dataset.testid = 'constellation-world';
  world.style.width = `${CONSTELLATION_MAP_DEFS.world.width}px`;
  world.style.height = `${CONSTELLATION_MAP_DEFS.world.height}px`;
  const bg = imgEl(mapBg, 'constellation-bg', '');
  bg.dataset.testid = 'constellation-bg';
  world.append(bg);
  world.append(el('div', 'constellation-shade'));
  const sil = CONSTELLATION_MAP_DEFS.silhouette;
  const silImg = imgEl(constellationFile(def.silhouetteAssetId),
    'constellation-silhouette', def.name);
  silImg.dataset.testid = 'constellation-silhouette';
  silImg.style.left = `${sil.x}px`;
  silImg.style.top = `${sil.y}px`;
  silImg.style.height = `${def.silhouetteHeight ?? sil.height}px`;
  silImg.style.opacity = pendingConstellationComplete ? sil.glowOpacity : sil.opacity;
  if (pendingConstellationComplete) silImg.classList.add('glowing');
  world.append(silImg);
  // 光の航路（移動可能ルートは金色発光、全体マップでも同じ）
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'constellation-routes');
  svg.setAttribute('viewBox',
    `0 0 ${CONSTELLATION_MAP_DEFS.world.width} ${CONSTELLATION_MAP_DEFS.world.height}`);
  svg.dataset.testid = 'constellation-routes';
  const visitedPath = ['arrival', ...(run.visited || [])];
  const traveled = new Set();
  for (let i = 0; i + 1 < visitedPath.length; i++)
    traveled.add(`${visitedPath[i]}>${visitedPath[i + 1]}`);
  let edgeIndex = 0;
  for (const node of nodes) {
    for (const linkId of node.links || []) {
      const target = byId.get(linkId);
      if (!target) continue;
      const line = document.createElementNS(svgNS, 'line');
      line.setAttribute('x1', node.x); line.setAttribute('y1', node.y);
      line.setAttribute('x2', target.x); line.setAttribute('y2', target.y);
      const isTraveled = traveled.has(`${node.id}>${linkId}`);
      const isNext = node.id === current.id && avail.has(linkId);
      line.setAttribute('class',
        `constellation-route${isTraveled ? ' traveled' : ''}${isNext ? ' next' : ''}` +
        `${pendingConstellationComplete ? ' completing' : ''}`);
      line.style.animationDelay = `${edgeIndex * 90}ms`;
      line.dataset.from = node.id; line.dataset.to = linkId;
      svg.append(line);
      edgeIndex++;
    }
  }
  world.append(svg);
  // 星・施設（全体マップは閲覧専用: 選択・移動を受け付けない）
  for (const node of nodes) {
    const isAvail = avail.has(node.id);
    const isDone = completed.has(node.id);
    const isCurrent = node.id === current.id;
    const isSelected = node.id === mapSelectedNodeId;
    const facility = nodeFacilityFor(run?.country || 'toy', node.type);
    const b = el('button',
      `map-node cnode node-${node.type}${isAvail ? ' available' : ''}` +
      `${isDone ? ' done' : ''}${isCurrent ? ' current' : ''}${isSelected ? ' selected' : ''}`);
    b.dataset.testid = 'map-node';
    b.dataset.nodeId = node.id;
    b.dataset.nodeType = node.type;
    b.dataset.available = isAvail ? 'true' : 'false';
    if (overview) { b.dataset.kbSkip = 'true'; b.tabIndex = -1; b.setAttribute('aria-disabled', 'true'); }
    else if (isAvail) b.dataset.kbPriority = '8';
    b.style.left = `${node.x}px`;
    b.style.top = `${node.y}px`;
    const width = (node.type === 'midboss' || node.type === 'finalboss')
      ? CONSTELLATION_MAP_DEFS.bossFacilityWidth
      : CONSTELLATION_MAP_DEFS.facilityWidth;
    b.style.width = `${width}px`;
    b.append(el('div', 'cnode-shadow'));
    if (node.type !== 'arrival') {
      const fac = imgEl(constellationFile(facility.assetId), 'cnode-facility',
        facility.name || '');
      fac.dataset.testid = 'map-facility';
      b.append(fac);
      const starId = starAssetForNode(node,
        { cleared: isDone, available: isAvail, selected: isSelected });
      const star = imgEl(constellationFile(starId),
        `cnode-star${isAvail && !isDone ? ' pulsing' : ''}` +
        `${!isDone && !isAvail && node.type === 'battle' ? ' dim' : ''}`, '');
      star.dataset.testid = 'map-star';
      star.style.width = `${CONSTELLATION_MAP_DEFS.starSize}px`;
      b.append(star);
      if (pendingStarFx === node.id) {
        const fx = imgEl(constellationFile('map.fx.big-star'), 'cnode-lightfx', '');
        fx.dataset.testid = 'map-star-light';
        b.append(fx);
      }
    } else {
      b.append(el('div', 'cnode-arrival', '✦'));
    }
    const label = el('div', 'cnode-label');
    label.append(el('div', 'node-label', facility.name || node.type));
    const info = nodePublicInfo(run, node.id);
    const sub = isCurrent ? '現在地'
      : info.enemy ? `${facility.label}「${info.enemy.name}」`
      : `${facility.label || ''}${isDone ? '・攻略済み' : isAvail ? '・進めます' : ''}`;
    label.append(el('div', 'node-status', sub));
    b.append(label);
    b.title = overview ? `${facility.name}（全体マップ・閲覧専用）`
      : isAvail ? `${facility.name}を選択（もう一度／「進む」／Enterで決定）`
      : `${facility.name}の情報を見る`;
    b.addEventListener('click', () => {
      if (overview || mapMoving) return; // 全体マップは閲覧専用・進行なし
      if (isAvail && mapSelectedNodeId === node.id) {
        moveTrainToNode(node, stage, world); return;
      }
      mapSelectedNodeId = node.id;
      render();
    });
    world.append(b);
  }
  // 列車（現在地に大きく表示）
  const train = imgEl(worldSelectFile('icon.train'), 'constellation-train', '境界列車');
  train.dataset.testid = 'map-train';
  train.style.left = `${current.x + 92}px`;
  train.style.top = `${current.y + 58}px`;
  train.style.width = `${CONSTELLATION_MAP_DEFS.trainWidth}px`;
  world.append(train);
  if (pendingConstellationComplete) {
    const circle = imgEl(constellationFile('map.fx.magic-circle'),
      'constellation-complete-circle', '');
    circle.dataset.testid = 'constellation-complete-fx';
    world.append(circle, imgEl(constellationFile('map.fx.stardust'),
      'constellation-complete-dust', ''));
  }
  stage.append(world);
  // 上部バー: 国名・収集率（左）／全体マップ切替（右上）
  const head = el('div', 'map-head');
  const title = el('div', 'map-title', `${COUNTRIES.find(c => c.countryId === (run.country || 'toy'))?.name || 'おもちゃの国'} ― ${def?.name || '星座'}マップ`);
  const collection = el('span', 'constellation-collection',
    `⭐ 星座収集 ${status.count}/${status.total}`);
  collection.dataset.testid = 'constellation-collection';
  head.append(title, collection);
  const toggle = overview
    ? btn('攻略画面へ戻る', 'map-back-focus', () => { mapViewMode = 'focus'; render(); }, 'map-toggle')
    : btn('全体マップ', 'map-overview', () => { mapViewMode = 'overview'; render(); }, 'map-toggle');
  toggle.dataset.kbPriority = '-6';
  head.append(toggle);
  stage.append(head);
  stage.append(autoBarEl('map-auto-bar'));
  // 下部: 操作ヒント（左）と撤退（左下）
  const hint = el('div', 'map-hint', overview
    ? '全体マップ（閲覧専用）　Esc / 「攻略画面へ戻る」で戻ります'
    : '← → 選択　Enter 決定');
  hint.dataset.testid = 'map-hint';
  stage.append(hint);
  const retreat = btn(confirmArm === 'retreat' ? '本当に撤退する（再クリック）' : '撤退して帰還する',
    'retreat', () => {
      if (confirmArm !== 'retreat') { confirmArm = 'retreat'; render(); return; }
      confirmArm = ''; doRetreat();
    }, 'danger map-retreat');
  retreat.dataset.kbPriority = '-6';
  stage.append(retreat);
  if (pendingConstellationComplete) {
    const banner = el('div', 'constellation-complete-banner');
    banner.dataset.testid = 'constellation-complete';
    banner.append(el('h3', '', `🌟 ${def.name} 完成！`));
    banner.append(el('p', '',
      `恒久収集 ${pendingConstellationComplete.count}/${pendingConstellationComplete.total}` +
      '（100%）。完成報酬の内容は未確定のため仮表示です。'));
    banner.append(btn('閉じる', 'constellation-complete-close', () => {
      pendingConstellationComplete = null; render();
    }, 'primary'));
    stage.append(banner);
  }
  wrap.append(stage);
  if (!overview)
    wrap.append(constellationInfoPanel(byId.get(mapSelectedNodeId), status,
      avail, () => {
        const node = byId.get(mapSelectedNodeId);
        if (node && avail.has(node.id) && !mapMoving)
          moveTrainToNode(node, stage, world);
      }));
  root.append(wrap);
  // 自動カメラ: 攻略=現在地＋移動可能＋その先、全体=全地点。手動操作なし。
  const camKey = `${run.seed}:${run.position || 'arrival'}:${mapViewMode}:` +
    `${pendingConstellationComplete ? 'complete' : ''}`;
  requestAnimationFrame(() => {
    if (!stage.isConnected) return;
    const viewW = stage.clientWidth, viewH = stage.clientHeight;
    const target = (overview || pendingConstellationComplete)
      ? overviewCamera(viewW, viewH, nodes)
      : frameCamera(viewW, viewH, mapFramePoints(current, avail, byId));
    const animate = mapCam && mapCamKey !== camKey && mapFxMs('move') > 0;
    mapCam = target; mapCamKey = camKey;
    applyMapCamera(stage, world, animate ? mapFxMs('move') : 0);
    if (pendingStarFx) {
      const doneFx = pendingStarFx;
      setTimeout(() => { if (pendingStarFx === doneFx) pendingStarFx = null; },
        mapFxMs('complete'));
    }
  });
}
// 攻略画面でフレームに入れる地点: 現在地＋移動可能施設（その先は画面端に予告表示）
function mapFramePoints(current, avail, byId) {
  const pts = [current];
  for (const id of avail) { const n = byId.get(id); if (n) pts.push(n); }
  return pts;
}
function applyMapCamera(stage, world, animateMs = 0) {
  if (!mapCam) return;
  world.style.transition = animateMs > 0 ? `transform ${animateMs}ms ease-in-out` : '';
  world.style.transform =
    `translate(${mapCam.tx}px, ${mapCam.ty}px) scale(${mapCam.k})`;
  stage.dataset.camera = `${mapCam.k.toFixed(3)},${Math.round(mapCam.tx)},${Math.round(mapCam.ty)}`;
}
function moveTrainToNode(node, stage, world) {
  const ms = mapFxMs('move');
  if (ms <= 0) { selectNode(node); return; }
  mapMoving = true;
  const train = stage.querySelector('[data-testid="map-train"]');
  if (train) {
    train.classList.add('moving');
    train.style.transitionDuration = `${ms}ms`;
    requestAnimationFrame(() => {
      train.style.left = `${node.x + 92}px`;
      train.style.top = `${node.y + 58}px`;
    });
  }
  // 列車移動に合わせてカメラも滑らかに追従（到着後のフレームへ）
  const byId = new Map(constellationNodes().map(n => [n.id, n]));
  const nextAvail = new Set(node.links || []);
  mapCam = frameCamera(stage.clientWidth, stage.clientHeight,
    mapFramePoints(node, nextAvail, byId));
  applyMapCamera(stage, world, ms);
  setTimeout(() => {
    mapMoving = false;
    selectNode(node);
  }, ms);
}
function constellationInfoPanel(node, status, avail, onGo) {
  const panel = el('section', 'panel constellation-info');
  panel.dataset.testid = 'constellation-info';
  if (!node) return panel;
  const facility = nodeFacilityFor(run?.country || 'toy', node.type);
  const info = nodePublicInfo(run, node.id);
  const head = el('div', 'constellation-info-head');
  if (node.type !== 'arrival')
    head.append(imgEl(constellationFile(facility.assetId), 'constellation-info-facility', ''));
  const titleBox = el('div', '');
  titleBox.append(el('h3', '', facility.name || ''));
  titleBox.append(el('p', 'constellation-info-kind', facility.label || ''));
  head.append(titleBox);
  panel.append(head);
  const body = el('div', 'constellation-info-body');
  if (info.enemy) {
    const enemy = enemyById(info.enemy.enemyId);
    const portrait = info.enemy.appearance?.normalAssetId
      ? assetFile(info.enemy.appearance.normalAssetId)
      : portraitFor({ enemy, name: info.enemy.name, variant: 'battle' });
    if (portrait) {
      const img = imgEl(portrait, 'node-portrait constellation-info-portrait',
        info.enemy.name);
      img.dataset.testid = 'constellation-info-portrait';
      if (info.enemy.appearance?.normalAssetId)
        img.dataset.assetId = info.enemy.appearance.normalAssetId;
      body.append(img);
    }
    body.append(el('p', '', `敵「${info.enemy.name}」最大HP ${info.enemy.maxHp}`));
    if (info.enemy.tactics) body.append(el('p', 'meta', `戦術傾向：${info.enemy.tactics}`));
    for (const ability of info.enemy.abilities || [])
      body.append(el('p', 'meta', `・${ability}`));
  } else if (node.type === 'battle' || node.type === 'elite') {
    body.append(el('p', 'meta', '敵の名称と能力は、隣接した時に公開されます。'));
  } else if (node.type === 'event') {
    body.append(el('p', 'meta', info.event
      ? `イベント「${info.event.name}」` : '不思議な出来事'));
  } else if (node.type === 'chest') {
    body.append(el('p', 'meta', info.chestContents
      ? `開封済み：${info.chestContents.map(cardName).join('、')}`
      : '宝箱の中身は開封時に公開されます。'));
  } else if (node.type === 'rest') {
    body.append(el('p', 'meta', 'HPを回復できます（最大HPの30%）。'));
  } else if (node.type === 'arrival') {
    body.append(el('p', 'meta', '境界列車で到着した駅。ここから星座の航路へ進みます。'));
  }
  body.append(el('p', 'meta',
    `第${node.layer}段階・星座収集 ${status.count}/${status.total}` +
    `（${Math.round(status.rate * 100)}%）` +
    (status.collected.includes(node.positionId) ? '・この星は点灯済み' : '')));
  const rewards = el('p', 'meta',
    '星座報酬：' + status.rewards.map(r =>
      `${r.name}${r.achieved ? '（達成・仮）' : `（${Math.round(r.rate * 100)}%で達成・仮）`}`)
      .join('／'));
  rewards.dataset.testid = 'constellation-rewards';
  body.append(rewards);
  panel.append(body);
  panel.append(runEffectsPanel());
  const canGo = avail?.has(node.id);
  const go = btn(canGo ? '進む' : 'ここへは進めません', 'map-go',
    () => { if (canGo) onGo?.(); }, 'primary map-go');
  go.disabled = !canGo;
  go.dataset.kbPriority = '-4';
  panel.append(go);
  return panel;
}

function selectNode(node) {
  if (!autoActing && run) {
    markRunManual(run);
    if (autoSession) autoSession.autoStoppedNodeId = null;
    if (run.control?.mode === 'auto') setAutoManual({});
  }
  confirmArm = '';
  const type = nodeType(node);
  if (type === 'midboss' || type === 'finalboss') {
    try {
      openBossPrep(run, nodeIdOf(node));
      bossPrepNode = node; deckEdit = null;
      saveCheckpoint('ボス前準備');
      screen = 'bossprep'; render();
    } catch (e) { notice = `準備画面を開けません：${e.message}`; renderMessage(); }
    return;
  }
  if (isBattleNode(node)) { startRunBattle(node); return; }
  if (type === 'event') { openEvent(node); return; }
  if (type === 'chest' || type === 'treasure') { openChestNode(node); return; }
  if (type === 'rest' || type === 'heal') { restNode = node; restMode = 'choice'; deckEdit = null; screen = 'rest'; render(); return; }
  notice = `未対応のマス種別です：${type}`; renderMessage();
}

// ---------- 戦闘 ----------
function stopEnemyLoop() {
  if (enemyTimer !== null) { clearTimeout(enemyTimer); enemyTimer = null; }
  if (finishTimer !== null) { clearTimeout(finishTimer); finishTimer = null; }
  enemyLoopGeneration = null;
  busy = false;
  // 演出・糸の残留防止（表示専用。状態には触れない）
  animationManager.cancel();
  document.querySelectorAll('.fx-layer, .fx-ghost, .anim-layer, .anim-dim, .anim-cutin')
    .forEach(n => n.remove());
  clearThread();
}
function enemyDisplayName() {
  if (battle?.bossState?.awakeningUsed &&
      battle?.boss?.awakenedMaxHp != null &&
      battle?.boss?.awakeningName)
    return battle.boss.awakeningName;
  return battle?.leaders?.[1]?.name || battleCtx?.enemy?.name || '敵';
}
function fmtEvent(ev) {
  const who = ev.side === 0 ? 'あなた' : enemyDisplayName();
  const nm = id => cardName(id);
  switch (ev.type) {
    case 'game_start': return '戦闘開始。絵本のページが開かれた。';
    case 'mulligan': return `マリガン：${ev.count}枚を交換した。`;
    case 'turn_start': return `― ${who}のターン（マナ${ev.maxMana}）―`;
    case 'draw': return ev.reason === 'initial' ? null : `${who}は1枚引いた。`;
    case 'burn': return `${who}の手札が満杯のため、引いたカードは失効した。`;
    case 'card_played': return `${who}は「${nm(ev.cardId)}」を使った。`;
    case 'summon': return `${who}の「${nm(ev.cardId)}」が登場。`;
    case 'damage': return `ユニットに${ev.amount}ダメージ（残りHP ${Math.max(ev.hp ?? 0, 0)}）。`;
    case 'unit_died': return `「${nm(ev.cardId)}」は倒れた。`;
    case 'attack_unit': return `${who}のユニットが攻撃（${ev.dealt}ダメージ、反撃${ev.taken}）。`;
    case 'attack_leader': return `${who}のユニットがリーダーを攻撃（${ev.amount}ダメージ、残りHP ${Math.max(ev.hp ?? 0, 0)}）。`;
    case 'heal_leader': return `${who}のリーダーHPが${ev.amount}回復（HP ${ev.hp}）。`;
    case 'buff': return '味方ユニットが強化された。';
    case 'buff_others': return `他の味方ユニット全体の攻撃力+${ev.amount}。`;
    case 'bounce': return `「${nm(ev.cardId)}」は手札に戻った。`;
    case 'bounce_burn': return `手札が満杯のため「${nm(ev.cardId)}」は失効した。`;
    case 'leader_skill': return `${who}はリーダースキル「${ev.name || ''}」を使った。`;
    case 'fatigue': return `${who}は山札切れで疲労${ev.amount}ダメージ（HP ${Math.max(ev.hp ?? 0, 0)}）。`;
    case 'effect_fizzle':
      return ev.reason === 'condition' && ev.destroyedCount !== undefined
        ? `「${nm(ev.source)}」の効果は味方累計破壊数が不足しているため不発になった（現在${ev.destroyedCount}体）。`
        : '効果は対象がなく不発になった。';
    case 'resummon': case 'revive': case 'reSummon': case 'resurrect':
      return `${who}の「${nm(ev.cardId)}」が墓地から再召喚された。`;
    case 'gauge': case 'gauge_gain': return `修理ゲージが${ev.gauge ?? ev.value ?? ''}になった。`;
    case 'gauge_spend': return `修理ゲージを${ev.spent ?? ''}消費した（残り${ev.gauge ?? ''}）。`;
    case 'doll_fusion': return `${who}の人形合成！ 小型人形2体が合体し「合体人形」（3/3・即時攻撃）が誕生した。`;
    case 'token_generated': return `${who}の「${nm(ev.cardId)}」が生成された。`;
    case 'token_vanished': return ev.reason === 'fusion'
      ? `「${nm(ev.cardId)}」は人形合成の素材として除外された（破壊ではない）。`
      : `「${nm(ev.cardId)}」は消滅した。`;
    case 'transform':
      return `「${nm(ev.fromCardId)}」は「${nm(ev.toCardId)}」へ変身した（破壊ではない）。`;
    case 'destroy_unit':
      return `「${nm(ev.cardId)}」は確定破壊された。`;
    case 'sacrifice':
      return `${who}は「${nm(ev.cardId)}」を犠牲にした。`;
    case 'hand_choice_pending':
      return `${who}は「${nm(ev.sourceCardId)}」の効果で、手札1枚を山札の底へ戻す選択をしている。`;
    case 'hand_to_deck_bottom':
      return `${who}は手札1枚を山札の底へ戻した（破壊ではない）。`;
    case 'copy_summoned':
      return `${who}の「${nm(ev.cardId)}」がもう1体現れた（追加の1体はトークン扱い）。`;
    case 'stats_modified':
      return `「${nm(ev.cardId)}」の能力値が変化した（攻撃力${ev.atk}・HP${Math.max(ev.hp ?? 0, 0)}）。`;
    case 'destroy_all':
      return `「${nm(ev.sourceCardId)}」により全てのユニットが破壊される。`;
    case 'board_swapped':
      return `「${nm(ev.sourceCardId)}」により両盤面のユニットが入れ替わった（召喚・破壊ではない）。`;
    case 'leader_aura_granted':
      if (ev.kind === 'drawIfHandLowAtTurnStart')
        return `${who}のリーダーに「${nm(ev.sourceCardId)}」の永続効果が付与された（自分のターン開始時、通常ドロー後に手札2枚以下なら1枚引く）。`;
      if (ev.kind === 'drawOnFirstDeckDeath')
        return `${who}のリーダーに「${nm(ev.sourceCardId)}」の永続効果が付与された（各ターン、最初に味方のデッキ由来ユニットが破壊されたとき1枚引く）。`;
      if (ev.kind === 'dotEnemyLeader')
        return `${who}のリーダーに「${nm(ev.sourceCardId)}」の永続効果が付与された（敵ターン開始時、敵リーダーに2ダメージ）。`;
      if (ev.kind === 'generateCardAtTurnStart')
        return `${who}のリーダーに「${nm(ev.sourceCardId)}」の永続効果が付与された（自分のターン開始時、「${nm(ev.cardId)}」1枚を手札に加える）。`;
      if (ev.kind === 'consumeMagicBlastAtTurnEnd')
        return `${who}のリーダーに「${nm(ev.sourceCardId)}」の永続効果が付与された（自分のターン終了時、蓄積魔力をすべて消費して敵全体にダメージ）。`;
      return `${who}のリーダーに「${nm(ev.sourceCardId)}」の永続効果が付与された（自分のターン終了時、味方累計破壊数5体以上で小型人形カード1枚を手札へ追加）。`;
    case 'leader_aura_not_granted':
      return `「${nm(ev.sourceCardId)}」は味方累計破壊数が5体未満（現在${ev.destroyedCount ?? ''}体）のため、永続効果は付与されなかった。`;
    case 'leader_aura_duplicate':
      return `「${nm(ev.sourceCardId)}」の永続効果は重複しないため、追加では付与されなかった。`;
    case 'leader_aura_trigger':
      if (ev.kind === 'drawIfHandLowAtTurnStart')
        return `${who}のリーダー付与効果「${nm(ev.sourceCardId)}」が発動し、カードを引いた（手札${ev.handCount ?? ''}枚）。`;
      if (ev.kind === 'drawOnFirstDeckDeath')
        return `${who}のリーダー付与効果「${nm(ev.sourceCardId)}」が発動し、カードを引いた。`;
      if (ev.kind === 'dotEnemyLeader')
        return `${who}のリーダー付与効果「${nm(ev.sourceCardId)}」が発動した。`;
      if (ev.kind === 'generateCardAtTurnStart')
        return `${who}のリーダー付与効果「${nm(ev.sourceCardId)}」が発動し、「${nm(ev.cardId)}」を手札に加えた。`;
      if (ev.kind === 'consumeMagicBlastAtTurnEnd')
        return `${who}のリーダー付与効果「${nm(ev.sourceCardId)}」が発動し、魔力${ev.amount ?? ''}を消費して敵全体に${ev.amount ?? ''}ダメージを与えた。`;
      return `${who}のリーダー付与効果「${nm(ev.sourceCardId)}」が発動した（味方累計破壊数${ev.destroyedCount ?? ''}体）。`;
    case 'keyword_granted':
      return `「${nm(ev.cardId)}」は${ev.keyword === 'rush' ? '疾走' : ev.keyword}を得た。`;
    case 'board_filled':
      return `${who}の「${nm(ev.sourceCardId)}」：小型人形${ev.summonedUids?.length ?? 0}体が現れ、味方全体が+${ev.amountAtk}/+${ev.amountHp}された（味方累計破壊数${ev.destroyedCount}体）。`;
    case 'tier_awaken':
      return `${who}の「${nm(ev.cardId)}」が覚醒した（味方累計破壊数${ev.destroyedCount}体・攻撃力${ev.atk}）。`;
    case 'tier_blast':
      return `${who}の「${nm(ev.sourceCardId)}」：敵ユニット全体に${ev.amount}ダメージ（味方累計破壊数${ev.destroyedCount}体）。`;
    case 'attack_trigger':
      return `${who}の「${nm(ev.cardId)}」の攻撃時効果が発動した（自身を除く全ユニットに${ev.amount}ダメージ）。`;
    case 'leader_aura_removed':
      return `${who}のリーダー付与効果「${nm(ev.sourceCardId)}」は戦闘終了により解除された。`;
    case 'generate_card':
      return ev.side === 0
        ? `「${nm(ev.cardId)}」が手札に生成された。`
        : `${who}の手札にカードが生成された。`;
    case 'return_to_hand':
      return `墓地の「${nm(ev.cardId)}」が手札に戻った。`;
    case 'return_to_deck':
      return `墓地のカード${ev.count ?? ev.cardIds?.length ?? 0}枚が山札に戻った。`;
    case 'heal_unit':
      return `「${nm(ev.cardId)}」のHPが${ev.amount}回復した。`;
    case 'damage_leader':
      return `${who}のリーダーに${ev.amount}ダメージ（残りHP ${Math.max(ev.hp ?? 0, 0)}）。`;
    case 'fuse_dolls':
      return `${who}の人形合成！ 小型人形2体が「合体人形」（3/3・即時攻撃）になった。`;
    case 'magic_circle_trigger': {
      const nm2 = { flame: '炎の魔法陣', healing: '癒しの魔法陣',
        knowledge: '知識の魔法陣', amplification: '増幅の魔法陣' }[ev.circleId] || ev.circleId;
      if (ev.circleId === 'flame')
        return `${who}の${nm2} Lv${ev.level}が発動し、スペルダメージが+${ev.amount}された。`;
      if (ev.circleId === 'healing')
        return `${who}の${nm2} Lv${ev.level}が発動した（ターン終了時HP回復）。`;
      if (ev.circleId === 'knowledge')
        return `${who}の${nm2} Lv${ev.level}が発動し、カードを${ev.level}枚引く。`;
      return `${who}の${nm2} Lv${ev.level}が発動した。`;
    }
    case 'magic_circle_installed': {
      const nm2 = { flame: '炎の魔法陣', healing: '癒しの魔法陣',
        knowledge: '知識の魔法陣', amplification: '増幅の魔法陣' }[ev.circleId] || ev.circleId;
      return `${who}に${nm2} Lv${ev.level}が設置された。`;
    }
    case 'magic_circle_enhanced': {
      const nm2 = { flame: '炎の魔法陣', healing: '癒しの魔法陣',
        knowledge: '知識の魔法陣', amplification: '増幅の魔法陣' }[ev.circleId] || ev.circleId;
      return `${who}の${nm2}がLv${ev.level}に強化された。`;
    }
    case 'magic_circle_destroyed': {
      const nm2 = { flame: '炎の魔法陣', healing: '癒しの魔法陣',
        knowledge: '知識の魔法陣', amplification: '増幅の魔法陣' }[ev.circleId] || ev.circleId;
      return `${who}の${nm2}が破壊された。`;
    }
    case 'law_trigger':
      return ev.law === 'endless-quest'
        ? `世界法則「尽きない探求」が発動し、魔力連鎖が追加で+1された（連鎖${ev.chain ?? ''}）。`
        : '世界法則「終わらない遊び」が発動した。';
    case 'enemy_awakening':
      return ev.formName
        ? `覚醒「紅月の覚醒」！ ${who}は「${ev.formName}」（HP ${Math.max(ev.hp ?? 0, 0)}/${ev.maxHp ?? ''}）となり、戦場は夜に包まれた。`
        : `${who}が覚醒した。`;
    case 'leader_passive_trigger':
      return ev.passive === 'roseliaDayNightBoundary'
        ? (ev.phase === 'day'
          ? `${who}のパッシブ「昼夜の境界」：昼の光でHPを回復する。`
          : `${who}のパッシブ「昼夜の境界」：夜の闇が「${nm(ev.targetCardId)}」を襲う。`)
        : ev.passive === 'bloodThirst'
        ? `${who}のパッシブ「血の渇望」：「${nm(ev.targetCardId)}」に1ダメージ。`
        : ev.passive === 'moonRule'
        ? `${who}のパッシブ「月下の支配」：「${nm(ev.cardId)}」に疾走を付与した。`
        : ev.passive === 'twoBloodlines'
        ? `${who}のパッシブ「二つの血統」：「${nm(ev.cardId)}」を` +
          `+${ev.amountAtk ?? 0}/+${ev.amountHp ?? 0}した。`
        : null;
    case 'boss_action':
      return ev.action === 'repair'
        ? `${who}は墓地のユニットを修理して再召喚する（${ev.attempt}回目）。`
        : ev.text || ev.message || 'ボスの特殊行動が発動した。';
    case 'boss_awakening_reserved': {
      const name = ev.awakeningName || battle?.boss?.awakeningName || '忘れられたお友達';
      const summon = battle?.boss?.awakeningSummonCount ?? 3;
      const atk = battle?.boss?.awakeningBuffAtk ?? 1;
      const hp = battle?.boss?.awakeningBuffHp ?? 2;
      const awakenedHp = battle?.boss?.awakenedMaxHp
        ? `HP${battle.boss.awakenedMaxHp}となり、` : '';
      return `覚醒予告：「${name}」が予約された。次の${who}のターン開始時に${awakenedHp}小型ぬいぐるみを最大${summon}体召喚し、味方全体+${atk}/+${hp}。`;
    }
    case 'boss_awakening_start':
      return `${who}「もう、ひとりにはなりたくない……！」覚醒「${ev.awakeningName || '忘れられたお友達'}」！`;
    case 'boss_awakening':
      return `小型ぬいぐるみ${ev.summonedUids?.length ?? 0}体が現れ、味方ユニット全体が+${ev.amountAtk ?? 1}/+${ev.amountHp ?? 2}された。`;
    case 'boss_summon': case 'boss_repair': case 'boss_buff':
      return ev.text || ev.message || 'ボスの特殊行動が発動した。';
    case 'run_effect': return ev.text || ev.message || null;
    case 'announcement': case 'boss_announce': case 'boss_action':
      return ev.text || ev.message || ev.name || null;
    case 'day_night_changed':
      return ev.phase === 'night'
        ? '🌙 夜になった。紅い月が昇り、擬態が解けていく…'
        : '☀ 昼になった。暖かな光が王都を照らす。';
    case 'day_night_unchanged':
      return ev.phase === 'night' ? 'すでに夜のため、昼夜は変わらなかった。'
        : 'すでに昼のため、昼夜は変わらなかった。';
    case 'day_night_counter':
      return `次の自然切替まであと${ev.roundsUntilSwitch}ラウンド。`;
    case 'day_night_stop':
      return '昼夜の自然切替が止まった（次の自分のターン終了まで）。';
    case 'day_night_stop_ended':
      return '昼夜の自然切替が再開した。';
    case 'unit_transformed':
      return `「${nm(ev.cardId)}」は${ev.phase === 'night' ? '夜' : '昼'}の姿になった（攻撃${ev.atk}・HP${Math.max(ev.hp ?? 0, 0)}）。`;
    case 'self_harm':
      return `${who}は自傷${ev.amount}（自傷${ev.selfHarmCount}回・累計${ev.selfHarmDamage}）。`;
    case 'lifesteal':
      return `「${nm(ev.cardId)}」の吸血！ 与えたダメージ${ev.amount}分だけ回復する。`;
    case 'blood_crystal_gain':
      return `${who}の血晶が+${ev.amount}（${ev.bloodCrystal}/${ev.maxBloodCrystal}）。`;
    case 'blood_crystal_spend':
      return `${who}は血晶を${ev.amount}消費した（残り${ev.bloodCrystal}）。`;
    case 'night_turn_counted':
      return `${who}の夜の経過ターン数が${ev.nightTurns}になった。`;
    case 'game_end':
      return ev.winner === 'draw' ? '引き分け。' : ev.winner === 0 ? '勝利！' : '敗北…';
    default: return ev.text || ev.message || null;
  }
}
function syncLog() {
  if (!battle) return;
  for (; logSeen < (battle.publicEvents?.length || 0); logSeen++) {
    const line = fmtEvent(battle.publicEvents[logSeen]);
    if (line) logLines.push(line);
  }
}
function legalNow() {
  return battle && battle.phase === 'battle' && battle.current === 0 && !busy &&
    !(autoDriving() && !autoActing)
    ? battle.legalActions(0) : [];
}
function effectiveCostOf(handIndex, cardId) {
  const base = safeCard(cardId)?.cost;
  if (typeof battle?.effectiveCost === 'function') {
    try {
      const v = callByParams(battle.effectiveCost.bind(battle),
        bag({ side: 0, handIndex, cardId, card: safeCard(cardId) }), [0, handIndex]);
      if (Number.isFinite(v) && v >= 0 && v <= 99) return v;
    } catch { /* 基礎コストへ */ }
  }
  return base;
}
function targetActions() {
  if (!selection || !battle) return [];
  const legal = battle.legalActions(0);
  if (selection.kind === 'card')
    return legal.filter(a => a.type === 'play' && a.handIndex === selection.handIndex && a.target);
  if (selection.kind === 'unit')
    return legal.filter(a => a.type === 'attack' && a.uid === selection.uid);
  if (selection.kind === 'skill')
    return legal.filter(a => a.type === 'leaderSkill' && a.target &&
      (selection.skillId === undefined || a.skillId === selection.skillId));
  return [];
}
// Beta 0.2 複数対象（身代わり・人形合成カード版）: 合法手の targets を
// 順に確定し、最後の対象を選ぶまでエンジンへ渡さない。途中キャンセルや
// 選択済み対象の再クリックではマナ・カード・盤面を変更しない。
function partialTargets() { return selection?.partialTargets || []; }
function actionMatchesPartial(a) {
  if (!Array.isArray(a.target?.targets)) return partialTargets().length === 0;
  return partialTargets().every((t, i) =>
    a.target.targets[i]?.side === t.side && a.target.targets[i]?.uid === t.uid);
}
function candidateTargetActions() {
  return targetActions().filter(actionMatchesPartial);
}
function nextTargetOf(a) {
  if (!Array.isArray(a.target?.targets)) return a.target;
  return a.target.targets[partialTargets().length] || null;
}
function isPartialSelected(side, uid) {
  return partialTargets().some(t => t.side === side && t.uid === uid);
}
function chooseBoardTarget(action, side, uid) {
  // Phase 52: 可変長対象（白夜と紅月の守護姫・夜の最大2体）では、
  // クリックした対象を次の対象に含む合法手のうち最も長いものを選ぶ。
  // 1体用合法手を先に拾うと1体目クリックで即確定してしまうため。
  const longer = candidateTargetActions()
    .filter(a => Array.isArray(a.target?.targets) &&
      a.target.targets[partialTargets().length]?.side === side &&
      a.target.targets[partialTargets().length]?.uid === uid)
    .sort((x, y) => y.target.targets.length - x.target.targets.length)[0];
  if (longer) action = longer;
  const targets = action.target?.targets;
  if (Array.isArray(targets) && partialTargets().length < targets.length - 1) {
    selection = { ...selection,
      partialTargets: [...partialTargets(), { side, uid }] };
    clearThread(); render(); return;
  }
  act(action);
}
const isLeaderTarget = (a, side) => a.target && a.target.side === side &&
  (a.target.kind === 'leader' || a.target.uid === undefined || a.target.uid === null) &&
  a.target.graveyardUid === undefined;
// Phase 02.2: ページ上の2.5Dユニット（奥2・手前3、足元アンカー＋接地影）
const SLOT_POS = [ // [left%, bottom%, scale] 奥2体・手前3体の千鳥配置（盤面順に対応）
  // 最大5体UI改善: 基準幅1600の設計座標で、ページ幅550・ユニット幅160に対し
  // 同列の中心間隔170.5を確保し、奥列（34.5/65.5%）と手前列（19/50/81%）を
  // 半間隔ずらす。左右端のユニットもページ内に収まり、リーダー専用領域へ
  // はみ出さない。配置は表示専用で、戦闘ルール上の配置制約は追加しない。
  [34.5, 48, 0.76], [65.5, 48, 0.76], [19, 11, 1.0], [50, 9.5, 1.05], [81, 11, 1.0],
];
// 状態はアイコンのみ常時表示し、名称はホバー/選択時の詳細で確認する
const STATE_ICONS = { '防壁': '🛡', '疾走': '⚡', '即時攻撃': '⚡',
  '防壁貫通': '🗡', '吸血': '🩸', '攻撃済み': '💤', '召喚酔い': '🌀', 'トークン': '✦' };
function unitFigureEl(u, side) {
  const c = safeCard(u.cardId) || {};
  // Phase 51 月影二重形態は戦闘中の昼夜で盤面立ち絵も切り替える
  const art = standeeArt(u.cardId,
    battle?.moon?.enabled ? battle.moon.phase : null);
  const fig = el('div', 'unit-figure');
  if (art.displayScale) fig.style.setProperty('--unit-scale', art.displayScale);
  if (art.file) fig.append(imgEl(art.file, 'unit-art', c.name || ''));
  else {
    const sil = el('div', 'unit-silhouette', art.icon || '🃏');
    sil.title = '仮素材（イラスト制作待ち）';
    fig.append(sil);
  }
  return fig;
}
function boardEl(side) {
  const page = el('div', `book-page page-${side === 0 ? 'ally' : 'enemy'}`);
  page.dataset.testid = side === 0 ? 'ally-page' : 'enemy-page';
  const legal = legalNow();
  const units = battle.board?.[side] || [];
  for (let i = 0; i < 5; i++) {
    const [left, bottom, scale] = SLOT_POS[i];
    const slot = el('div', 'unit-slot');
    slot.style.left = left + '%'; slot.style.bottom = bottom + '%';
    // 前後関係: 足元が手前（bottomが小さい）ほど前に描画する
    slot.style.zIndex = String(10 + Math.round((100 - bottom)));
    slot.dataset.depth = i < 2 ? 'back' : 'front';
    slot.dataset.slotIndex = i;
    slot.style.setProperty('--slot-scale', scale);
    const u = units[i];
    if (!u) { slot.append(el('div', 'slot-mark')); page.append(slot); continue; }
    let cls = `unit-standee depth-${i < 2 ? 'back' : 'front'}`, onClick = null;
    if (side === 0 && legal.some(a => a.type === 'attack' && a.uid === u.uid)) {
      cls += ' attackable';
      onClick = () => {
        showDetail(u.cardId, u); // 名前・効果は選択時の詳細で確認できる
        selection = selection?.kind === 'unit' && selection.uid === u.uid
          ? null : { kind: 'unit', uid: u.uid };
        render();
      };
    }
    if (selection?.kind === 'unit' && selection.uid === u.uid) cls += ' selected';
    if (isPartialSelected(side, u.uid)) {
      cls += ' selected target-selected';
      // 選択済み対象の再クリックは1段階戻すだけ（状態変更なし）
      onClick = () => {
        selection = { ...selection,
          partialTargets: partialTargets().slice(0, -1) };
        clearThread(); render();
      };
    }
    const targetAction = candidateTargetActions().find(a => {
      const t = nextTargetOf(a);
      return t?.uid === u.uid && t?.side === side && t?.graveyardUid === undefined;
    });
    if (targetAction) {
      cls += ' targetable';
      onClick = () => chooseBoardTarget(targetAction, side, u.uid);
    }
    const canAtk = typeof battle.canAttack === 'function' ? battle.canAttack(u) : !u.attacked;
    const exhausted = u.attacked || (side === 0 && battle.current === 0 && !canAtk && battle.phase === 'battle');
    if (exhausted) cls += ' exhausted';
    const c = safeCard(u.cardId) || {};
    const unit = el('div', cls);
    unit.dataset.testid = side === 0 ? 'ally-unit' : 'enemy-unit';
    unit.dataset.uid = u.uid; unit.dataset.cardId = u.cardId;
    unit.dataset.selectedTarget = String(isPartialSelected(side, u.uid));
    unit.tabIndex = 0;
    unit.setAttribute('role', 'button');
    unit.dataset.level = String(u.level ?? 1);
    unit.setAttribute('aria-label', `${c.name || u.cardId}${(u.level ?? 1) > 1 ? ` Lv${u.level}` : ''} 攻撃${u.atk} HP${u.hp}`);
    unit.style.setProperty('--attack-dir', side === 0 ? 1 : -1);
    unit.style.setProperty('--idle-delay', `${((i * 0.37 + side * 0.53) % 2.4).toFixed(2)}s`);
    // 影は2層: 光源（左上）から右下へ伸びる投影影＋足元の接地影
    unit.append(el('div', 'unit-cast-shadow'));
    unit.append(el('div', 'unit-shadow'));
    unit.append(unitFigureEl(u, side));
    const plate = el('div', 'unit-plate');
    const kw = keywordLabel(c, u, side);
    const stateLabel = u.attacked ? '攻撃済み'
      : (side === 0 && battle.current === 0 && !canAtk && battle.phase === 'battle') ? '召喚酔い' : '';
    const badges = [...kw, ((u.level ?? 1) > 1 ? `Lv${u.level}` : ''), stateLabel,
      ((u.isToken ?? u.token ?? isTokenCard(c, u.cardId)) ? 'トークン' : '')].filter(Boolean);
    // 名前は常時表示しない（プレート同士の重なり防止）。攻撃力・HP・状態アイコンのみ。
    unit.title = c.name || u.cardId;
    plate.innerHTML = `<span class="unit-plate-main">` +
      `<span class="unit-stats"><b class="atk">⚔${u.atk}</b><b class="hpv">♥${u.hp}</b></span>` +
      (badges.length ? `<span class="unit-badges">${badges.map(b =>
        `<span class="unit-badge" data-state="${esc(b)}" title="${esc(b)}" ` +
        `aria-label="${esc(b)}">${/^Lv\d+$/.test(b) ? esc(b) : (STATE_ICONS[b] || '•')}</span>`).join('')}</span>` : '') +
      `</span>`;
    unit.append(plate);
    if (onClick) unit.addEventListener('click', onClick);
    unit.addEventListener('mouseenter', () => { showDetail(u.cardId, u, null, side); drawThreadTo(unit); });
    unit.addEventListener('mouseleave', () => { clearDetail(); clearThread(); });
    unit.addEventListener('focus', () => { showDetail(u.cardId, u, null, side); drawThreadTo(unit); });
    unit.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onClick?.(); }
    });
    slot.append(unit);
    page.append(slot);
  }
  return page;
}
// Phase 08: リーダー付与永続効果の表示文（リーダー詳細・戦闘情報で共用）
function leaderAuraLines(side) {
  const auras = battle?.leaderAuras?.[side] || [];
  return auras.map(aura => {
    const destroyed = battle?.destroyedCount?.[side] ?? 0;
    const name = cardName(aura.sourceCardId);
    if (aura.kind === 'drawOnFirstDeckDeath')
      return { aura,
        text: `付与効果「${name}」：各ターン、最初に味方のデッキ由来ユニットが破壊されたとき、カードを${aura.value ?? 1}枚引く（重複しない・戦闘終了まで）`,
        short: `付与効果「${name}」（破壊時ドロー）` };
    if (aura.kind === 'dotEnemyLeader')
      return { aura,
        text: `付与効果「${name}」：敵ターン開始時、敵リーダーに${aura.value ?? 2}ダメージ（重複しない・戦闘終了まで）`,
        short: `付与効果「${name}」（継続${aura.value ?? 2}ダメージ）` };
    if (aura.kind === 'generateCardAtTurnStart')
      return { aura,
        text: `付与効果「${name}」：自分のターン開始時、「${cardName(aura.generateCardId)}」${aura.value ?? 1}枚を手札に加える（重複しない・戦闘終了まで）`,
        short: `付与効果「${name}」（開始時「${cardName(aura.generateCardId)}」生成）` };
    if (aura.kind === 'consumeMagicBlastAtTurnEnd') {
      const power = battle?.magic?.[side]?.power;
      return { aura,
        text: `付与効果「${name}」：自分のターン終了時、蓄積魔力をすべて消費し、消費量と同じダメージを敵リーダーと敵フォロワーすべてに与える（現在魔力${power ?? 'なし'}、重複しない・戦闘終了まで）`,
        short: `付与効果「${name}」（終了時魔力消費ダメージ）` };
    if (aura.kind === 'healAtTurnEnd')
      return { text: `血の契約「${name}」：自分のターン終了時、リーダーのHPを${aura.value ?? 1}回復（重複しない・戦闘終了まで）`,
        short: `血の契約「${name}」（終了時回復）` };
    if (aura.kind === 'redMoonContract')
      return { text: `血の契約「${name}」：自分のターン終了時、夜なら敵リーダーに2ダメージを与え、自分のリーダーを2回復（重複しない・戦闘終了まで）`,
        short: `血の契約「${name}」（夜・終了時）` };
    if (aura.kind === 'primalBloodContract')
      return { text: `血の契約「${name}」：自分のターン開始時自傷2。自傷するたび敵リーダーに1ダメージ。自分のターン終了時、夜ならリーダー2回復（重複しない・戦闘終了まで）`,
        short: `血の契約「${name}」（自傷反応）` };
    if (aura.kind === 'bloodCalamity')
      return { text: `血の契約「${name}」：自傷したとき、そのダメージと同じ数値を敵フォロワーへ割り振る（敵不在時は敵リーダー。重複しない・戦闘終了まで）`,
        short: `血の契約「${name}」（自傷割り振り）` };
    }
    if (aura.kind === 'drawEvery3Spells')
      return { aura,
        text: `付与効果「${name}」：自分のターン中にスペルを3回使用するたび、カードを${aura.value ?? 1}枚引く（重複しない・戦闘終了まで）`,
        short: `付与効果「${name}」（スペル3回でドロー）` };
    if (aura.kind === 'drawIfHandLowAtTurnStart') {
      const hand = battle?.hand?.[side]?.length ?? 0;
      return { aura,
        text: `付与効果「${name}」：自分のターン開始時、通常ドローの後に手札が${aura.threshold ?? 2}枚以下ならカードを${aura.value ?? 1}枚引く（現在手札${hand}枚、重複しない・戦闘終了まで）`,
        short: `付与効果「${name}」（手札${aura.threshold ?? 2}枚以下でドロー）` };
    }
    const met = destroyed >= 5;
    return {
      aura,
      text: `付与効果「${name}」：自分のターン終了時、味方累計破壊数が5体以上なら小型人形カード1枚を手札へ追加（現在${destroyed}体${met ? '・達成済み' : `・あと${5 - destroyed}体`}、重複しない）`,
      short: `付与効果「${name}」（破壊累計${destroyed}/5）`,
    };
  });
}
function gaugeInfo(side) {
  const g = battle?.gauge;
  if (g === undefined || g === null) return null;
  let value = null, max = battle.gaugeMax ?? 5;
  if (Array.isArray(g)) value = g[side];
  else if (typeof g === 'number') value = side === 0 ? g : null;
  else if (typeof g === 'object') {
    value = g[side] ?? (side === 0 ? g.player ?? g.value ?? g.current : g.enemy);
    max = g.max ?? max;
  }
  return Number.isFinite(value) ? { value, max } : null;
}
function leaderRow(side) {
  const L = battle.leaders?.[side] || {};
  const row = el('div', 'leader-row');
  // P0-1維持: 通常攻撃の対象は敵リーダー（side===1）のみ。自リーダーは対象にならない。
  const faceAction = side === 1 && selection?.kind === 'unit'
    ? targetActions().find(a => isLeaderTarget(a, 1)) : null;
  const name = side === 0 ? (L.name || leaderName(profLeaderId())) : enemyDisplayName();
  const leaderSpan = el('span', `leader${faceAction ? ' leader-target' : ''}`,
    `${side === 0 ? '🧳' : '👑'} ${name}${L.level > 1 ? ` Lv${L.level}` : ''}`);
  leaderSpan.id = `leader-${side}`;
  leaderSpan.dataset.testid = side === 0 ? 'ally-leader' : 'enemy-leader';
  const portrait = portraitFor({ enemy: side === 1 ? battleCtx?.enemy : null,
    leaderId: L.leaderId, name, variant: 'leaderIcon' });
  if (portrait) row.classList.add('has-portrait');
  if (portrait) row.append(imgEl(portrait, 'leader-portrait face-icon', name));
  row.append(leaderSpan);
  if (faceAction) leaderSpan.addEventListener('click', () => act(faceAction));
  row.append(el('span', 'hp', `♥ ${Math.max(battle.hp[side], 0)} / ${battle.maxHp[side]}`));
  row.append(el('span', 'mana', `マナ ${battle.mana[side]} / ${battle.maxMana[side]}`));
  const gauge = gaugeInfo(side);
  if (gauge && (L.active?.gaugeCost || gauge.value > 0)) {
    const pips = '●'.repeat(Math.min(gauge.value, gauge.max)) +
      '○'.repeat(Math.max(0, gauge.max - gauge.value));
    const gEl = el('span', 'gauge', `修理ゲージ ${pips} ${gauge.value}/${gauge.max}`);
    gEl.dataset.testid = 'gauge';
    row.append(gEl);
  }
  row.append(el('span', 'meta',
    `山札 ${battle.deck?.[side]?.length ?? '?'}枚・手札 ${battle.hand?.[side]?.length ?? 0}枚` +
    (battle.fatigue ? `・疲労 ${battle.fatigue[side]}` : '')));
  return row;
}
function graveyardEl(side) {
  const instances = battle.graveyardInstances?.[side];
  const entries = Array.isArray(instances) && instances.length
    ? instances.map(g => ({ uid: g.graveyardUid ?? g.uid ?? g.instanceId, cardId: g.cardId ?? g.id, level: g.level ?? 1 }))
    : asArray(battle.graveyard?.[side]).map(cardId => ({ uid: null, cardId: handCardId(cardId) }));
  const wrap = el('div', 'graveyard');
  wrap.dataset.testid = side === 0 ? 'ally-graveyard' : 'enemy-graveyard';
  wrap.append(el('span', 'meta', side === 0 ? `🪦 あなたの墓地（${entries.length}）` : `敵の墓地（${entries.length}）`));
  const candidates = new Map();
  if (side === 0) for (const a of candidateTargetActions())
    if (a.target?.graveyardUid !== undefined) candidates.set(a.target.graveyardUid, a);
  if (candidates.size) {
    const selectedCardId = selection?.kind === 'card'
      ? handCardId(battle.hand?.[0]?.[selection.handIndex]) : null;
    const hint = selectedCardId === 'neu_s08'
      ? '山札へ戻す墓地カードを選んでください'
      : selectedCardId === 'toy_u14'
        ? '手札へ戻す墓地ユニットを選んでください'
        : '再召喚するカードを選んでください';
    wrap.append(el('span', 'meta target-hint', hint));
  }
  for (const entry of entries) {
    const action = entry.uid !== null && entry.uid !== undefined ? candidates.get(entry.uid) : null;
    const c = cardEl(entry.cardId, {
      level: entry.level ?? (side === 0 ? displayLevel(entry.cardId) : 1),
      cls: 'mini grave' + (action ? ' targetable' : ''),
      onClick: action ? () => act(action) : null,
    });
    c.dataset.testid = 'graveyard-card';
    if (entry.uid !== null && entry.uid !== undefined) c.dataset.graveyardUid = entry.uid;
    c.dataset.cardId = entry.cardId;
    wrap.append(c);
  }
  return wrap;
}
function announcementsEl() {
  let list = [];
  try {
    if (typeof battle.announcements === 'function') list = asArray(battle.announcements());
    else if (battle.announcement) list = asArray(battle.announcement);
  } catch { list = []; }
  const texts = list.map(a => typeof a === 'string' ? a
    : a?.text || a?.message || (a?.name ? `予告：「${a.name}」${a.turn ? `（${a.turn}ターン目）` : ''}` : ''))
    .filter(Boolean);
  if (!texts.length) return null;
  const banner = el('div', 'announcement');
  banner.dataset.testid = 'announcements';
  for (const t of texts) banner.append(el('div', '', `⚠ ${t}`));
  return banner;
}
function bossIntroEl() {
  // ボス登場・短い会話。採用素材を全身が切れない contain 表示で出す。
  const enemy = battleCtx?.enemy;
  const kind = enemy?.kind || nodeType(battleCtx?.node || {});
  const isFinal = kind === 'finalboss' || enemy?._id === 'forgotten-doll-girl';
  const isMid = kind === 'midboss' || enemy?._id === 'plush-guardian';
  if (!isFinal && !isMid) return null;
  const isMagicFinal = enemy?._id === 'magic-final-boss' ||
    enemy?.enemyId === 'magic-final-boss';
  const isMoonFinal = enemy?._id === 'roselia-final-boss' ||
    enemy?.enemyId === 'roselia-final-boss';
  const awakened = isFinal && (battle.bossState?.awakeningUsed ||
    battle.enemyAwakeningState?.awakened);
  const appearancePortrait = enemyAppearancePortrait(awakened);
  const portrait = appearancePortrait || (awakened && !isMagicFinal &&
      !isMoonFinal
    ? assetFile('char.toy-doll-girl', 'awakened')
    : portraitFor({ enemy, name: enemyDisplayName(),
        variant: awakened ? 'awakened' : 'battle' }));
  // 戦闘開始後（マリガン終了後）は自動で折りたたみ、盤面を遮らない。
  // 折りたたみバーからいつでも再展開できる（表示専用）。
  const expanded = bossIntroExpanded ?? (battle.phase === 'mulligan');
  const panel = el('section', 'panel boss-intro boss-entrance' +
    (expanded ? '' : ' collapsed') + (awakened ? ' is-awakened' : ''));
  panel.dataset.testid = 'boss-intro';
  panel.dataset.awakened = String(!!awakened);
  if (isToyHardBattle()) panel.dataset.difficulty = 'hard';
  panel.dataset.expanded = String(expanded);
  if (!expanded) {
    panel.append(el('span', 'boss-intro-bar-name',
      `${isFinal ? '最終ボス' : '中ボス'}「${enemyDisplayName()}」`));
    panel.append(btn('説明を開く', 'boss-intro-expand',
      () => { bossIntroExpanded = true; render(); }, 'small'));
    return panel;
  }
  if (portrait) {
    const img = imgEl(portrait, 'boss-intro-portrait', enemyDisplayName());
    img.dataset.testid = 'boss-intro-portrait';
    const appearance = battle?.enemyAppearance || battle?.config?.enemyAppearance;
    if (appearance) img.dataset.assetId = awakened
      ? appearance.awakenedAssetId : appearance.normalAssetId;
    panel.append(img);
  }
  const text = el('div', 'boss-intro-text');
  text.append(el('div', 'select-name', `${isFinal ? '最終ボス' : '中ボス'}「${enemyDisplayName()}」`));
  text.append(el('p', '', isMagicFinal
    ? '天才魔法少女。台詞は未確定です。'
    : isMoonFinal
    ? 'ロゼリア・ヴァルクレア。台詞は未確定です。'
    : isFinal
    ? '「みんな、置いていかれたの。だから私が直して、守ってあげるの……あなたも一緒に遊ぶ？」'
    : '「この先は、少女の部屋。試練を越えられるかな？」'));
  text.append(el('div', 'meta', isMagicFinal
    ? `最大HP${battle.maxHp[1]}。HP50%以下で覚醒し「世界改変の詠唱」を設置します（ボス自身の短縮・即時発動対象外）。`
    : isMoonFinal
    ? '通常形態「白薔薇の令嬢」HP32。パッシブ「昼夜の境界」（ターン終了時：昼はHP1回復／夜は敵フォロワー1体に1ダメージ）、アクティブ「月影の支配者」（血晶3：昼夜切替＋1ドロー）。HP16以下で覚醒「紅月の吸血姫」HP18となり、強制的に夜へ切り替え血晶を5まで獲得します。覚醒後は「血の渇望」「月下の支配」とアクティブ「終わらない夜」（血晶4：夜化＋敵全体2ダメージ＋HP2回復）を使います。'
    : isFinal
    ? (isToyHardBattle()
      ? '最大HP40。3・6・9・12ターンに墓地のコスト4以下を再召喚（最大4回）。HP16以下で覚醒「忘れられたお友達」：次のターンにHP20となり、小型ぬいぐるみ最大3体＋味方全体+2/+2。'
      : '最大HP32。4ターンごとに墓地から再召喚。HP16以下で覚醒「忘れられたお友達（仮）」：次のターンに小型ぬいぐるみ最大3体＋味方全体+1/+2。')
    : '予告される特殊行動に注意してください。'));
  if (!isMagicFinal && !isMoonFinal) text.append(el('div', 'meta', isFinal
    ? '敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚（1ターン最大1回、除外は破壊ではない）。処理順序は再召喚→覚醒→人形合成。'
    : '敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚（1ターン最大1回、除外は破壊ではない）。'));
  text.append(btn('折りたたむ', 'boss-intro-collapse',
    () => { bossIntroExpanded = false; render(); }, 'small'));
  panel.append(text);
  return panel;
}
// ---------- Phase 02.2: リーダー立ち絵・詳細・糸・演出 ----------
const LEADER_STATE_VARIANT = { normal:'normal', conversation:'conversation',
  victory:'victory', defeat:'defeat', hurt:'hurt', skill:'skill' };
function leaderStandeeEl(side) {
  const L = battle.leaders?.[side] || {};
  const name = side === 0 ? (L.name || leaderName(profLeaderId())) : enemyDisplayName();
  const state = battle.phase === 'finished'
    ? (battle.winner === side ? 'victory' : battle.winner === 'draw' ? 'normal' : 'defeat')
    : leaderFxState[side] || 'normal';
  const enemyKind = battleCtx?.enemy?.kind || nodeType(battleCtx?.node || {});
  const isBoss = side === 1 && (enemyKind === 'midboss' || enemyKind === 'finalboss');
  const bs = side === 1 ? battle.bossState : null;
  const isFinalBoss = isBoss && bs?.kind === 'final';
  const awakened = !!((isFinalBoss && bs.awakeningUsed) ||
    (side === 1 && battle.enemyAwakeningState?.awakened));
  const awakeningReserved = !!(isFinalBoss && bs.awakeningReserved && !bs.awakeningUsed);
  const wrap = el('div', `leader-standee side-${side} state-${state}` +
    (isBoss ? ' is-boss' : '') + (awakened ? ' is-awakened' : '') +
    (awakeningReserved ? ' is-awakening-reserved' : ''));
  wrap.dataset.leaderState = state;
  wrap.dataset.awakened = String(awakened);
  wrap.dataset.awakeningReserved = String(awakeningReserved);
  wrap.dataset.character = L.leaderId || battleCtx?.enemy?._id || '';
  wrap.style.setProperty('--attack-dir', side === 0 ? 1 : -1);
  const appearancePortrait = side === 1
    ? enemyAppearancePortrait(awakened) : null;
  const portrait = appearancePortrait ||
    (awakened && side === 1 && battleCtx?.enemy?.countryId === 'toy'
    ? assetFile('char.toy-doll-girl', 'awakened')
    : portraitFor({ enemy: side === 1 ? battleCtx?.enemy : null,
        leaderId: L.leaderId, name,
        variant: awakened ? 'awakened'
          : LEADER_STATE_VARIANT[state] || 'normal' }));
  const faceAction = side === 1 &&
    (selection?.kind === 'unit' || selection?.kind === 'card')
    ? targetActions().find(a => isLeaderTarget(a, 1)) : null;
  const fig = el('div', 'leader-figure' + (faceAction ? ' leader-target' : ''));
  fig.id = `leader-${side}`;
  fig.dataset.testid = side === 0 ? 'ally-leader' : 'enemy-leader';
  fig.setAttribute('role', faceAction ? 'button' : 'img');
  fig.setAttribute('aria-label', `${name} HP${Math.max(battle.hp[side],0)}`);
  fig.append(el('div', 'unit-cast-shadow leader-cast-shadow'));
  fig.append(el('div', 'unit-shadow leader-shadow'));
  if (portrait) {
    const img = imgEl(portrait, 'leader-full', name);
    img.dataset.testid = side === 0 ? 'ally-leader-portrait' : 'enemy-leader-portrait';
    const appearance = side === 1
      ? battle?.enemyAppearance || battle?.config?.enemyAppearance : null;
    if (appearance) img.dataset.assetId = awakened
      ? appearance.awakenedAssetId : appearance.normalAssetId;
    fig.append(img);
  }
  else fig.append(el('div', 'leader-silhouette', side === 0 ? '🧭' : '👑'));
  if (faceAction) { fig.tabIndex = 0; fig.addEventListener('click', () => act(faceAction)); }
  fig.addEventListener('mouseenter', () => drawThreadTo(fig));
  wrap.append(fig);
  const plate = el('div', 'leader-plate');
  plate.title = name;
  const hpNow = Math.max(battle.hp[side], 0), hpMax = battle.maxHp[side] || 1;
  const hpBar = el('div', 'hp-gauge');
  hpBar.dataset.testid = side === 0 ? 'ally-hp-gauge' : 'enemy-hp-gauge';
  hpBar.setAttribute('role', 'progressbar');
  hpBar.setAttribute('aria-label', `${name} HP ${hpNow} / ${hpMax}`);
  hpBar.setAttribute('aria-valuenow', hpNow);
  hpBar.setAttribute('aria-valuemax', hpMax);
  const hpFill = el('i', 'hp-gauge-fill');
  hpFill.style.width = `${Math.max(0, Math.min(100, hpNow / hpMax * 100))}%`;
  hpBar.append(hpFill, el('span', 'leader-hp', `♥ ${hpNow}/${hpMax}`));
  plate.append(hpBar);
  const gauge = gaugeInfo(side);
  if (gauge && (L.active?.gaugeCost || gauge.value > 0)) {
    const pips = '●'.repeat(Math.min(gauge.value, gauge.max)) +
      '○'.repeat(Math.max(0, gauge.max - gauge.value));
    const gEl = el('div', 'gauge', `修理ゲージ ${pips} ${gauge.value}/${gauge.max}`);
    gEl.dataset.testid = 'gauge';
    plate.append(gEl);
  }
  if (side === 0 && Array.isArray(L.actives) && L.actives.length) {
    // Phase 55 ロゼリア4種選択式: ボタンでスキル一覧を展開する
    const open = selection?.kind === 'skillMenu' ||
      selection?.kind === 'skill';
    const skill = btn(`リーダースキル ${open ? '▲' : '▼'}`,
      'leader-skill', () => {
        selection = selection?.kind === 'skillMenu' ? null
          : { kind: 'skillMenu' };
        render();
      }, 'small');
    skill.id = 'leader-skill';
    skill.dataset.testid = 'leader-skill';
    skill.setAttribute('aria-expanded', String(open));
    skill.disabled = battle.phase !== 'battle' || battle.current !== 0 || busy;
    // 説明は展開パネル側に集約し、ホバー説明でパネルを覆わない
    skill.setAttribute('aria-label',
      `リーダースキル（4種から1つ・1ターン1回）${battle.skillUsed?.[0] ? '・使用済み' : ''}`);
    const wrap = el('div', 'leader-skill-wrap');
    wrap.append(skill);
    plate.append(wrap);
  } else if (side === 0 && L.active) {

    const skillActions = legalNow().filter(a => a.type === 'leaderSkill');
    const costLabel = L.active.bloodCrystalCost
      ? `血晶${L.active.bloodCrystalCost}`
      : L.active.magicCost
      ? `魔力${L.active.magicCost}`
      : L.active.gaugeCost
        ? `ゲージ${L.active.gaugeCost}` : `${L.active.cost ?? 0}マナ`;
    const skillLabel = `「${L.active.name}」 ${costLabel}`;
    const skill = btn(skillLabel.length >= 13 ? `「${L.active.name}」\n${costLabel}` : skillLabel, 'leader-skill', () => {
      if (skillActions.length === 1 && !skillActions[0].target) act(skillActions[0]);
      else if (skillActions.some(a =>
          a.target?.graveyardUid !== undefined ||
          a.target?.circleId !== undefined)) {
        selection = selection?.kind === 'skill' ? null : { kind: 'skill' }; render();
      } else if (skillActions.length) act(skillActions[0]);
    }, 'small');
    skill.id = 'leader-skill';
    skill.disabled = !skillActions.length;
    // 説明はボタン右側のポップオーバーに出し、ボタン自体を隠さない。
    // ホバー・フォーカス・スキル選択中のみ表示（常時表示しない）。
    const wrap = el('div', 'leader-skill-wrap' +
      (selection?.kind === 'skill' ? ' is-selected' : ''));
    const desc = el('div', 'leader-skill-desc');
    desc.dataset.testid = 'leader-skill-desc';
    desc.id = 'leader-skill-desc';
    desc.setAttribute('role', 'tooltip');
    desc.append(el('div', 'leader-skill-desc-head',
      `技能「${L.active.name}」（${costLabel}・1ターン1回）`));
    desc.append(el('div', '', L.active.text || ''));
    if (L.passive?.text)
      desc.append(el('div', 'meta', `常時能力：${L.passive.text}`));
    for (const { text } of leaderAuraLines(0)) {
      const line = el('div', 'meta leader-aura-desc', text);
      line.dataset.testid = 'leader-aura-desc';
      desc.append(line);
    }
    if (battle.skillUsed?.[0])
      desc.append(el('div', 'meta', 'このターンは使用済みです'));
    else if (!skillActions.length)
      desc.append(el('div', 'meta', '現在は使用できません'));
    skill.setAttribute('aria-describedby', desc.id);
    wrap.append(skill, desc);
    plate.append(wrap);
  }
  // Phase 48 月影の国: 血晶ゲージ（ロゼリア固有）
  if (battle.moon?.bloodCrystal?.[side] !== null &&
      battle.moon?.bloodCrystal?.[side] !== undefined) {
    const value = battle.moon.bloodCrystal[side];
    const max = battle.moon.bloodCrystalMax[side] ?? 5;
    const pips = '◆'.repeat(Math.min(value, max)) +
      '◇'.repeat(Math.max(0, max - value));
    const g = el('div', 'magic-chip blood-crystal-chip',
      `血晶 ${pips} ${value}/${max}`);
    g.dataset.testid = side === 0 ? 'ally-blood-crystal' : 'enemy-blood-crystal';
    g.title = '自傷・吸血が発生するたび+1（1ターンの獲得上限3）';
    plate.append(g);
  }
  // 魔法の国: 魔力ゲージ・魔法陣・詠唱枠（不要時は非表示）
  {
    const magic = battle.magic?.[side];
    if (magic?.power !== null && magic?.power !== undefined) {
      const pips = '●'.repeat(Math.min(magic.power, magic.maxPower)) +
        '○'.repeat(Math.max(0, magic.maxPower - magic.power));
      const g = el('div', 'magic-chip magic-power',
        `魔力 ${pips} ${magic.power}/${magic.maxPower}`);
      g.dataset.testid = side === 0 ? 'ally-magic-power' : 'enemy-magic-power';
      plate.append(g);
    }
    // Phase 25: 自分の魔法陣は魔法リーダー使用時のみ。敵は初期魔法陣を常時表示。
    // Phase 43: 魔法陣は最大2つまでチップを並べて表示する。
    const circleList = (side === 1 ||
      magic?.power !== null && magic?.power !== undefined)
      ? (magic?.circles ?? []) : [];
    circleList.forEach((circle, circleIndex) => {
      const def = (__sb_exports.MAGIC_CIRCLES || [])
        .find(c => c.circleId === circle.circleId);
      const latestTrigger = [...(battle.publicEvents || [])].reverse()
        .find(e => e.type === 'magic_circle_trigger' && e.side === side &&
          e.circleId === circle.circleId);
      const glow = latestTrigger &&
        latestTrigger.seq > (circleGlowSeen[side] ?? -1);
      if (glow) circleGlowSeen[side] = latestTrigger.seq;
      const chip = el('div',
        `magic-chip magic-circle circle-${circle.circleId}` +
        (glow ? ' circle-triggered' : '') +
        (side === 1 && battle.enemyAwakeningState?.awakened
          ? ' is-awakened' : ''),
        `${def?.name || circle.circleId} Lv${circle.level}`);
      chip.dataset.testid = (side === 0 ? 'ally-magic-circle' : 'enemy-magic-circle') +
        (circleIndex ? `-${circleIndex}` : '');
      chip.dataset.circleIndex = circleIndex;
      chip.dataset.circleId = circle.circleId;
      const circleFile = magicCircleAssetFile(circle.circleId);
      if (circleFile) {
        const cimg = imgEl(circleFile, 'magic-circle-img',
          def?.name || circle.circleId);
        cimg.dataset.testid = side === 0
          ? 'ally-magic-circle-img' : 'enemy-magic-circle-img';
        chip.prepend(cimg);
      }
      chip.title = def?.text?.[circle.level - 1] || '';
      chip.tabIndex = 0;
      chip.setAttribute('role', 'button');
      chip.setAttribute('aria-label',
        `${def?.name || circle.circleId} Lv${circle.level} ${chip.title}`);
      const showCircle = () => {
        const box = document.querySelector('[data-testid="card-detail"]');
        if (!box) return;
        detailCard = null;
        box.innerHTML = '';
        box.classList.remove('is-empty');
        box.classList.add('is-circle-detail');
        // Phase 32: 画像を左、名称・現在Lv・効果文を右に置き、
        // 手札上の大きな詳細パネルで全文が見えるようにする。
        const wrap = el('div', 'detail-circle-wrap');
        if (circleFile) {
          const dimg = imgEl(circleFile, 'magic-circle-detail-img',
            def?.name || circle.circleId);
          dimg.dataset.testid = 'magic-circle-detail-img';
          wrap.append(dimg);
        }
        const info = el('div', 'detail-info');
        info.append(el('div', 'detail-head',
          `${def?.name || circle.circleId} Lv${circle.level}`));
        info.append(el('div', 'meta',
          `${side === 0 ? 'あなたの魔法陣' : '敵の魔法陣'}・現在Lv${circle.level}`));
        info.append(el('div', 'detail-text', chip.title));
        wrap.append(info);
        box.append(wrap);
      };
      chip.addEventListener('click', showCircle);
      chip.addEventListener('mouseenter', showCircle);
      chip.addEventListener('focus', showCircle);
      plate.append(chip);
    });
    if ((magic?.chain ?? 0) > 0) {
      const chainChip = el('div', 'magic-chip magic-chain-chip',
        `魔力連鎖 ${magic.chain}`);
      chainChip.dataset.testid = side === 0
        ? 'ally-magic-chain' : 'enemy-magic-chain';
      plate.append(chainChip);
    }
    const chanting = magic?.chanting || [];
    // Phase 25: 空の詠唱枠は魔法リーダーのみ。詠唱中カードは常時表示（妨害対象）。
    const showChant = chanting.length > 0 ||
      (magic?.power !== null && magic?.power !== undefined);
    if (showChant) {
      for (let i = 0; i < 2; i++) {
        const entry = chanting[i];
        const chip = el('div', 'magic-chip chant' +
          (entry && candidateTargetActions().some(a =>
            a.target?.chantUid === entry.uid) ? ' targetable' : ''),
          entry ? `詠唱 ${cardName(entry.cardId)} 残り${entry.remaining}${safeCard(entry.cardId)?.chantRepeat ? '（繰り返し）' : ''}`
            : '詠唱枠（空）');
        chip.dataset.testid = side === 0 ? 'ally-chant-slot' : 'enemy-chant-slot';
        if (entry) {
          chip.dataset.chantUid = entry.uid;
          chip.title = safeCard(entry.cardId)?.text || '';
          chip.addEventListener('click', () => {
            const action = candidateTargetActions()
              .find(a => a.target?.chantUid === entry.uid);
            if (action) act(action);
            else showDetail(entry.cardId);
          });
        }
        plate.append(chip);
      }
    }
  }
  for (const { text, short } of leaderAuraLines(side)) {
    const chip = el('div', 'leader-aura-chip', short);
    chip.dataset.testid = side === 0 ? 'ally-leader-aura' : 'enemy-leader-aura';
    chip.title = text;
    plate.append(chip);
  }
  // Phase 54: ロゼリアの形態名（白薔薇の令嬢／紅月の吸血姫）を表示
  if (side === 1 && L.formName) {
    const formChip = el('div', 'boss-awakening-chip' +
      (awakened ? ' awakened' : ''), `「${L.formName}」`);
    formChip.dataset.testid = 'enemy-form-name';
    plate.append(formChip);
  }
  // 形態名チップがある場合（ロゼリア）は覚醒チップと重複させない
  if ((awakened && !L.formName) || awakeningReserved) {
    const chip = el('div', 'boss-awakening-chip' + (awakened ? ' awakened' : ' reserved'),
      awakened
        ? (battle.enemyAwakeningState?.awakened
          ? `覚醒「${L.formName || battle.enemyAwakening?.awakenedName || '紅月の吸血姫'}」`
          : `覚醒「${battle.boss?.awakeningName || '忘れられたお友達'}」`)
        : '覚醒予告：次のターンに覚醒…');
    chip.dataset.testid = 'boss-awakening-chip';
    plate.append(chip);
  }
  if (side === 1) {
    plate.append(el('div', 'meta',
      `手札 ${battle.hand?.[1]?.length ?? 0}・山札 ${battle.deck?.[1]?.length ?? '?'}`));
    const backs = el('div', 'enemy-backs');
    backs.dataset.testid = 'enemy-hand-backs';
    for (let i = 0; i < (battle.hand?.[1]?.length || 0); i++)
      backs.append(cardBackEl('card-back-mini'));
    plate.append(backs);
  }
  wrap.append(plate);
  return wrap;
}
const GLOSSARY = {
  '防壁': '防壁：敵の通常攻撃は防壁ユニットを優先して攻撃しなければならない。',
  '即時攻撃': '即時攻撃：召喚したターンから攻撃できる。',
  '疾走': '疾走：召喚したターンから敵ユニット・リーダーを攻撃できる。',
  '防壁貫通': '防壁貫通：防壁を無視して他の敵ユニット・リーダーを攻撃できる。',
  'トークン': 'トークン：戦闘中に生成される。盤面を離れると消滅し、墓地・手札に戻らない。',
  '再召喚': '再召喚：墓地のユニットを盤面へ戻す。HP全快・召喚酔いあり・登場時効果が発動する。',
  '破壊時': '破壊時：このユニットが破壊されたときに発動する。',
  // Phase 53: 登場時効果の発動経路を明示（生成・コピー召喚では不発）
  '登場時': '登場時：手札召喚・再召喚で発動。生成・コピー召喚では不発。',
  '吸血': '吸血：攻撃で実際に与えたダメージと同じ数値だけ、自分のリーダーのHPを回復する（過剰ダメージ分は含まない）。場に出したターンから敵フォロワーに攻撃できるが、敵リーダーには攻撃できない（疾走も持つ場合は可能）。',
  '自傷': '自傷：自分のカード・能力によって自分のリーダーが受けたダメージ。回数と累計ダメージを分けて数える。',
  '擬態': '擬態（二重形態）：昼夜に応じて性能が変わる。変身してもダメージ・強化・攻撃済み状態は維持され、登場時効果は再発動しない。',
  '血晶': '血晶：血の女王ロザリア固有のゲージ。自傷・吸血が発生するたび+1（1ターンの獲得上限3、最大5）。',
  '血の契約': '血の契約：リーダーへの永続付与。同名は重複せず、異なる契約は同時に保持できる。戦闘終了まで有効。',
};
function showDetail(cardId, unit = null, cost = null, side = 0) {
  detailCard = { cardId, atk: unit?.atk, hp: unit?.hp, cost, side, uid: unit?.uid,
    level: unit?.level ?? (side === 0 ? displayLevel(cardId) : 1) };
  const box = document.querySelector('[data-testid="card-detail"]');
  if (box) fillDetail(box);
}
function clearDetail() { // ホバーを外したら小さなヒントへ戻し、盤面を遮らない
  detailCard = null;
  const box = document.querySelector('[data-testid="card-detail"]');
  if (box) fillDetail(box);
}
function fillDetail(box) {
  box.innerHTML = '';
  box.classList.remove('is-circle-detail');
  box.classList.toggle('is-empty', !detailCard);
  if (!detailCard) { box.append(el('div', 'meta', 'カードに触れると詳細')); return; }
  const c = resolvedDef(detailCard.cardId, detailCard.level) || {};
  const art = cardUiArt(detailCard.cardId);
  const wrap = el('div', 'detail-card-wrap');
  wrap.append(cardEl(detailCard.cardId, {
    cls: 'detail-card', cost: detailCard.cost ?? c.cost, def: c,
    atk: detailCard.atk, hp: detailCard.hp,
  }));
  const info = el('div', 'detail-info');
  info.append(el('div', 'detail-head', c.name || detailCard.cardId));
  info.append(el('div', 'meta',
    `レアリティ ${c.rarity || ''}・所属国 ${factionLabel(c)}・種別 ${c.kind === 'unit' ? 'ユニット' : 'スペル'}・Lv${c.level || detailCard.level || 1}・コスト ${detailCard.cost ?? c.cost ?? '?'}` +
    (c.kind === 'unit' ? `・攻撃 ${detailCard.atk ?? c.atk} / HP ${detailCard.hp ?? c.hp}` : '') +
    (isTokenCard(c, detailCard.cardId) ? '・トークン' : '')));
  info.append(el('div', 'detail-text', c.text || '（効果なし）'));
  // Phase 52: 盤面ユニットの現在の実効キーワード（常時付与含む）を表示する
  if (battle && detailCard.uid !== undefined && detailCard.uid !== null) {
    const du = (battle.board?.[detailCard.side] || [])
      .find(u => u.uid === detailCard.uid);
    if (du) {
      const kwLabels = keywordLabel(c, du, detailCard.side);
      if (kwLabels.length) {
        const line = el('div', 'detail-current-keywords',
          `現在の能力：${kwLabels.join('・')}`);
        line.dataset.testid = 'detail-current-keywords';
        info.append(line);
      }
      // Phase 58: 吸血の召喚ターン即時攻撃（敵フォロワーのみ）を
      // 疾走付与と混同しないよう、該当個体の詳細に明示する。
      if (kwLabels.includes('吸血') && !kwLabels.includes('疾走') &&
          du.summonedTurn === battle.playerTurns && !du.attacked) {
        const line = el('div', 'detail-lifesteal-note',
          '吸血により、召喚したターンでも敵フォロワーへ攻撃できます' +
          '（敵リーダーへは攻撃不可。疾走ではありません）');
        line.dataset.testid = 'detail-lifesteal-note';
        info.append(line);
      }
    }
  }
  // Phase 48 二重形態は昼夜両形態の性能を確認できる
  if (c.dualForm) {
    const kw = list => (list || []).map(k =>
      ({ guard: '防壁', rush: '疾走', guardPierce: '防壁貫通',
         lifesteal: '吸血' }[k] || k)).join('・');
    const cur = battle?.moon?.phase;
    for (const ph of ['day', 'night']) {
      const f = c.dualForm[ph];
      const line = el('div', 'detail-dual-form' +
        (cur === ph ? ' is-current' : ''),
        `${ph === 'day' ? '☀ 昼の姿' : '🌙 夜の姿'}：攻撃${f.atk} / HP${f.hp}` +
        (kw(f.keywords) ? `・${kw(f.keywords)}` : '') +
        (cur === ph ? '（現在）' : ''));
      line.dataset.testid = `detail-dual-form-${ph}`;
      info.append(line);
    }
  }
  if (c.playablePhase) {
    const line = el('div', 'detail-dual-form',
      c.playablePhase === 'day' ? '☀ 昼のみ使用可能' : '🌙 夜のみ使用可能');
    line.dataset.testid = 'detail-playable-phase';
    info.append(line);
  }
  // 条件付きカードの選択・ホバー時は関連条件の現在値だけを追加表示する。
  if (battle && detailCard.side !== 1) {
    const conds = [...new Set((c.effects || []).flatMap(e => [
      e.condition, e.auraCondition,
      e.effect === 'fillBoardWithTokens' ? `destroyedCount>=${e.value}` : null,
      ...(e.tiers || []).filter(t => t.min > 0)
        .map(t => `destroyedCount>=${t.min}`),
    ]).filter(Boolean))];
    for (const cond of conds) {
      const text = conditionStatusText(cond);
      if (!text) continue;
      const line = el('div', 'detail-condition', `条件：${text}`);
      line.dataset.testid = 'detail-condition-status';
      info.append(line);
    }
  }
  for (const [term, desc] of Object.entries(GLOSSARY))
    if ((c.text || '').includes(term) || (c.keywords || []).some(k =>
      (k === 'guard' && term === '防壁') || (k === 'rush' && term === '即時攻撃')))
      info.append(el('div', 'meta glossary', desc));
  if (art.status !== 'approved')
    info.append(el('div', 'meta', art.adoptedCrop
      ? 'イラスト：切り出し検証素材'
      : art.file ? 'イラスト：仮素材' : 'イラスト：制作待ち（仮アイコン）'));
  wrap.append(info);
  box.append(wrap);
}
// ---------- 戦闘条件ステータス（Phase 05.2） ----------
// 条件情報は常時表示せず「戦闘情報」ポップオーバーと、条件付きカードの
// 詳細表示でのみ出す。表示文の生成はここに一本化し、達成済みを明示する。
const CONDITION_LABELS = {
  destroyedCount: '味方累計破壊数', summonsThisTurn: 'このターンの召喚数',
  spellsThisTurn: 'このターンのスペル使用数', allyCount: '味方盤面',
  boardCount: '味方盤面', handCount: '手札',
};
function conditionValues() {
  return {
    destroyedCount: battle?.destroyedCount?.[0] ?? 0,
    summonsThisTurn: battle?.turnStats?.[0]?.summons ?? 0,
    spellsThisTurn: battle?.turnStats?.[0]?.spells ?? 0,
    allyCount: battle?.board?.[0]?.length ?? 0,
    boardCount: battle?.board?.[0]?.length ?? 0,
    handCount: battle?.hand?.[0]?.length ?? 0,
  };
}
// 1条件分の表示文。例: 「味方累計破壊数 4体（5体以上で達成：あと1体）」
// 達成時は「味方累計破壊数 5体（達成済み）」とし「残り0体」とは書かない。
function conditionStatusText(condition) {
  const m = /^(allyCount|handCount|summonsThisTurn|spellsThisTurn|destroyedCount|boardCount)(>=|<=)(\d+)$/
    .exec(condition || '');
  if (!m) return null;
  const [, key, op, num] = m;
  const need = Number(num), value = conditionValues()[key];
  const unit = key === 'handCount' ? '枚' : key === 'spellsThisTurn' ? '回' : '体';
  const label = CONDITION_LABELS[key];
  const met = op === '>=' ? value >= need : value <= need;
  if (met) return `${label} ${value}${unit}（達成済み）`;
  return op === '>='
    ? `${label} ${value}${unit}（${need}${unit}以上で達成：あと${need - value}${unit}）`
    : `${label} ${value}${unit}（${need}${unit}以下で達成：あと${value - need}${unit}減らす）`;
}
function battleInfoEl() {
  const details = el('details', 'battle-info-details');
  const summary = el('summary', '', '戦闘情報');
  summary.dataset.testid = 'battle-info-toggle';
  const pop = el('div', 'battle-info-pop');
  const cond = el('div', 'battle-condition-status');
  cond.dataset.testid = 'battle-condition-status';
  cond.dataset.destroyedAlly = String(battle?.destroyedCount?.[0] ?? 0);
  cond.dataset.destroyedEnemy = String(battle?.destroyedCount?.[1] ?? 0);
  cond.append(
    el('div', 'battle-info-head', '戦闘情報'),
    el('div', '', conditionStatusText('destroyedCount>=5')),
    el('div', '', `敵累計破壊数 ${battle?.destroyedCount?.[1] ?? 0}体`),
    el('div', '', conditionStatusText('summonsThisTurn>=2')),
    el('div', '', `このターンのスペル使用数 ${battle?.turnStats?.[0]?.spells ?? 0}回`),
    el('div', '', conditionStatusText('allyCount>=3')),
    el('div', '', conditionStatusText('handCount<=2')),
  );
  // Phase 48 昼夜・自傷・夜累計・血晶（戦闘情報から確認可能）
  if (battle?.moon?.enabled) {
    const mo = battle.moon;
    const lines = [
      `現在：${mo.phase === 'night' ? '🌙 夜' : '☀ 昼'}（次の自然切替まであと${mo.roundsUntilSwitch}ラウンド${mo.naturalStoppedUntil ? '・自然切替停止中' : ''}）`,
      `あなたの自傷：${mo.selfHarmCount[0]}回・累計${mo.selfHarmDamage[0]}ダメージ／夜の経過ターン数 ${mo.nightTurns[0]}`,
      `敵の自傷：${mo.selfHarmCount[1]}回・累計${mo.selfHarmDamage[1]}ダメージ／夜の経過ターン数 ${mo.nightTurns[1]}`,
    ];
    if (mo.bloodCrystal[0] !== null)
      lines.push(`あなたの血晶：${mo.bloodCrystal[0]}/${mo.bloodCrystalMax[0]}`);
    if (mo.bloodCrystal[1] !== null)
      lines.push(`敵の血晶：${mo.bloodCrystal[1]}/${mo.bloodCrystalMax[1]}`);
    for (const text of lines) {
      const line = el('div', 'battle-moon-info', text);
      line.dataset.testid = 'battle-moon-info';
      cond.append(line);
    }
  }
  for (const side of [0, 1])
    for (const { text } of leaderAuraLines(side)) {
      const line = el('div', 'leader-aura-info',
        `${side === 0 ? 'あなた' : '敵'}の${text}`);
      line.dataset.testid = side === 0 ? 'ally-leader-aura-info' : 'enemy-leader-aura-info';
      cond.append(line);
    }
  pop.append(cond);
  if (run && !battleCtx?.debug) {
    const fx = runEffects();
    const lawId = pick(run, ['lawId'], profLawId());
    const rows = [
      chipsRow('祝福', fx.blessings, 'blessing'),
      chipsRow('呪い', fx.curses, 'curse'),
      chipsRow('一時強化', fx.tempBuffs, 'temp'),
      lawId ? chipsRow('法則', [{ name: lawName(lawId), text: lawText(lawId) }], 'law') : null,
    ].filter(Boolean);
    if (rows.length) {
      const box = el('div', 'battle-effects');
      box.dataset.testid = 'run-effects';
      rows.forEach(r => box.append(r));
      pop.append(box);
    }
  }
  details.append(summary, pop);
  return details;
}
function detailPanelEl() {
  const box = el('aside', 'card-detail');
  box.dataset.testid = 'card-detail';
  fillDetail(box);
  return box;
}
// 運命の糸: 選択元→ホバー中の合法対象へ曲線。合法対象以外には引かない。
function threadKind() {
  if (selection?.kind === 'unit') return 'attack';
  if (selection?.kind === 'skill') return 'effect';
  if (selection?.kind === 'card') {
    const cardId = handCardId(battle.hand?.[0]?.[selection.handIndex]);
    const c = safeCard(cardId);
    if ((c?.effects || []).some(e => /heal|buff/.test(e.effect || ''))) return 'heal';
    return 'effect';
  }
  return 'effect';
}
function selectionSourceEl() {
  if (!selection) return null;
  if (selection.kind === 'unit')
    return document.querySelector(`[data-testid="ally-unit"][data-uid="${selection.uid}"]`);
  if (selection.kind === 'card')
    return document.querySelector(`[data-testid="hand-card"][data-hand-index="${selection.handIndex}"]`);
  if (selection.kind === 'skill') return document.querySelector('[data-testid="ally-leader"]');
  return null;
}
function clearThread() {
  document.querySelectorAll('.fate-thread-layer').forEach(n => n.remove());
}
function drawThreadTo(targetEl) {
  clearThread();
  if (!selection || !targetEl || !battle) return;
  const legal = targetEl.classList.contains('targetable') ||
    targetEl.classList.contains('leader-target');
  if (!legal) return; // 防壁を無視した対象など、非合法対象には糸を引かない
  const src = selectionSourceEl();
  if (!src) return;
  const a = src.getBoundingClientRect(), b = targetEl.getBoundingClientRect();
  const x1 = a.left + a.width / 2, y1 = a.top + a.height / 2;
  const x2 = b.left + b.width / 2, y2 = b.top + b.height / 2;
  const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 70;
  const kind = threadKind();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', `fate-thread-layer thread-${kind}`);
  svg.dataset.testid = 'fate-thread';
  svg.dataset.threadKind = kind;
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`);
  svg.append(path);
  const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  label.setAttribute('x', mx); label.setAttribute('y', my + 14);
  label.textContent = kind === 'attack' ? '攻撃' : kind === 'heal' ? '回復・強化' : '効果';
  svg.append(label);
  document.body.append(svg);
}
// ---------- AnimationManager 連携（表示専用） ----------
// エンジン公開イベントだけを入力とし、状態・合法手・乱数・報酬に触れない。
// 対象不在・不発時はマネージャ側で成功演出を計画しない。
// Phase 05.1 戦闘SE: エンジン公開イベント（確定済み行動）に対応して再生。
// 不発（effect_fizzle）では成功系SEを鳴らさない。間引きはマネージャ側。
function playBattleEventSe(events) {
  const seen = new Set();
  const once = id => { if (!seen.has(id)) { seen.add(id); playSe(id); } };
  for (const ev of events) {
    switch (ev.type) {
      case 'draw': if (ev.reason !== 'initial') once('se_draw'); break;
      case 'card_played': {
        const c = safeCard(ev.cardId);
        once(c?.kind === 'spell' ? 'se_magic' : 'se_card_play');
        break;
      }
      case 'summon': case 'resurrect': once('se_summon'); break;
      case 'attack_unit': {
        once('se_attack');
        const target = safeCard(ev.targetCardId);
        if (target?.keywords?.includes('guard')) once('se_guard');
        break;
      }
      case 'attack_leader': once('se_attack'); break;
      case 'damage': case 'damage_leader': case 'fatigue': once('se_damage'); break;
      case 'unit_died': case 'destroy_unit': case 'sacrifice': once('se_destroy'); break;
      case 'heal_unit': case 'heal_leader': once('se_heal'); break;
      case 'buff': case 'buff_others': once('se_buff'); break;
      case 'leader_skill': case 'law_trigger': once('se_magic'); break;
      case 'doll_fusion': case 'fuse_dolls': once('se_fusion'); break;
      case 'boss_awakening_start': case 'enemy_awakening':
        once('se_awaken'); syncBgm(); break;
      case 'turn_end': if (ev.side === 0) once('se_turn_end'); break;
      default: break;
    }
  }
}
function queueFxFromEvents() {
  if (!battle) return;
  const events = battle.publicEvents || [];
  const fresh = events.slice(fxSeen);
  fxSeen = events.length;
  for (const ev of fresh) {
    if (ev.type === 'attack_leader' && ev.side !== undefined)
      leaderFxState[1 - ev.side] = 'hurt';
    if (ev.type === 'leader_skill' && ev.side !== undefined)
      leaderFxState[ev.side] = 'skill';
  }
  playBattleEventSe(fresh);
  animationManager.enqueue(fresh, {
    generation: battleGeneration,
    cardInfo: cardId => safeCard(cardId),
  });
}
function fxUnitEl(uid) {
  return uid !== undefined && uid !== null
    ? document.querySelector(`.unit-standee[data-uid="${uid}"]`) : null;
}
function fxLeaderEl(side) {
  return document.querySelector(
    `[data-testid="${side === 0 ? 'ally' : 'enemy'}-leader"]`);
}
function fxStageEl() { return document.querySelector('[data-testid="battle-stage"]'); }
function fxRectCenter(elm) {
  if (!elm) return null;
  const r = elm.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, r };
}
// 撃破演出: 盤面から消えたユニットを直前位置にゴースト表示して倒す（表示専用）
function fxGhostEl(step) {
  const rec = lastUnitRects.get(step.uid);
  if (!rec) return null;
  const ghost = el('div', `fx-ghost side-${rec.side} motif-${step.motif || 'paper'}`);
  ghost.dataset.testid = 'fx-ghost';
  ghost.style.left = (rec.docLeft - scrollX) + 'px';
  ghost.style.top = (rec.docTop - scrollY) + 'px';
  ghost.style.width = rec.width + 'px';
  ghost.style.height = rec.height + 'px';
  ghost.style.setProperty('--fx-duration', step.duration + 'ms');
  const stageEl = fxStageEl();
  if (stageEl) ghost.style.setProperty('--px',
    getComputedStyle(stageEl).getPropertyValue('--px'));
  ghost.append(el('div', 'unit-cast-shadow'));
  ghost.append(el('div', 'unit-shadow'));
  const fig = el('div', 'unit-figure');
  const art = standeeArt(step.targetCardId || step.cardId,
    battle?.moon?.enabled ? battle.moon.phase : null);
  if (art.displayScale) fig.style.setProperty('--unit-scale', art.displayScale);
  if (art.file) fig.append(imgEl(art.file, 'unit-art', ''));
  else fig.append(el('div', 'unit-silhouette', art.icon || '🃏'));
  ghost.append(fig);
  document.body.append(ghost);
  return ghost;
}
function captureUnitRects() {
  document.querySelectorAll('.unit-standee[data-uid]').forEach(unit => {
    const r = unit.getBoundingClientRect();
    lastUnitRects.set(Number(unit.dataset.uid), {
      side: unit.dataset.testid === 'ally-unit' ? 0 : 1,
      docLeft: r.left + scrollX, docTop: r.top + scrollY,
      width: r.width, height: r.height,
    });
  });
}
// 決定論的な疑似乱数（表示専用。ゲーム乱数には触れない）
function fxRand(seed, i) {
  let x = (seed * 2654435761 + i * 40503 + 12345) >>> 0;
  x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0;
  return x / 4294967296;
}
function animLayer(step, x, y) {
  const layer = el('div', `anim-layer anim-${step.kind} motif-${step.motif || 'common'} side-${step.side ?? 0}`);
  layer.dataset.testid = 'anim-layer';
  layer.dataset.animKind = step.kind;
  if (step.cardId) layer.dataset.cardId = step.cardId;
  layer.style.left = x + 'px';
  layer.style.top = y + 'px';
  layer.style.setProperty('--anim-duration', step.duration + 'ms');
  document.body.append(layer);
  return layer;
}
function animParticles(layer, step, { count = null, mode = 'burst' } = {}) {
  const def = animationDefFor(step.cardId);
  const glyphs = def?.glyphs || ['✦', '✧', '◇'];
  const colors = def?.colors || ['#ffd76a', '#fff3c4', '#e8c98a'];
  const n = count ?? Math.min(rarityAnimation(step.rarity).particles, 28);
  const seed = (step.seq ?? 1) + 7;
  for (let i = 0; i < n; i++) {
    const p = el('span', `anim-particle particle-${mode}`,
      glyphs[i % glyphs.length]);
    const angle = fxRand(seed, i) * Math.PI * 2;
    const dist = 34 + fxRand(seed, i + 50) * 74;
    p.style.color = colors[i % colors.length];
    p.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px');
    p.style.setProperty('--dy', Math.round(
      mode === 'rise' ? -(46 + fxRand(seed, i + 90) * 66)
        : Math.sin(angle) * dist - 18) + 'px');
    p.style.setProperty('--rot', Math.round(fxRand(seed, i + 130) * 260 - 130) + 'deg');
    p.style.animationDelay = Math.round(fxRand(seed, i + 170) * step.duration * 0.28) + 'ms';
    p.style.fontSize = (13 + Math.round(fxRand(seed, i + 210) * 15)) + 'px';
    layer.append(p);
  }
}
function animPop(layer, text, cls = '') {
  if (!text) return;
  layer.append(el('div', `anim-pop ${cls}`, text));
}
function animRing(layer, cls = '') {
  layer.append(el('div', `anim-ring ${cls}`));
}
// VFX静止画スプライト（512×512透過PNG）。連続コマ再生はせず、
// CSS変形（回転・拡大・scaleY・反転・フェード）で動きを付ける。
function animVfx(layer, step, ids = step.vfx) {
  for (const id of ids || []) {
    const file = vfxFile(id);
    if (!file) continue;
    const img = imgEl(file, `vfx-sprite vfx-${id}`, '');
    img.dataset.testid = 'vfx-sprite';
    img.dataset.vfxId = id;
    img.style.setProperty('--anim-duration', step.duration + 'ms');
    layer.append(img);
  }
}
// 2点間へ金色の糸／波紋の線を引く（修理・人形劇・鼓笛隊）
function animThread(x1, y1, x2, y2, step, cls = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', `anim-thread ${cls}`);
  svg.dataset.testid = 'anim-thread';
  const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 56;
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`);
  svg.append(path);
  document.body.append(svg);
  return svg;
}
// カードが手札／山札から目的地へ飛ぶ（敵ドローは裏面のみで内容を出さない）
function animFlyingCard(step, from, to, { back = false } = {}) {
  if (!from || !to) return null;
  const fly = back ? cardBackEl('anim-flying-card')
    : cardEl(step.cardId, { cls: 'anim-flying-card' });
  fly.dataset.testid = 'anim-flying-card';
  fly.style.left = from.x + 'px';
  fly.style.top = from.y + 'px';
  document.body.append(fly);
  const dx = to.x - from.x, dy = to.y - from.y;
  fly.animate?.([
    { transform: 'translate(-50%,-50%) rotate(-4deg) scale(.72)', opacity: 0 },
    { transform: 'translate(-50%,-78%) rotate(0deg) scale(.92)', opacity: 1, offset: .3 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(2deg) scale(.8)`,
      opacity: .96 },
  ], { duration: step.duration, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
  return fly;
}
function animUnitClass(uid, cls, step, cleanups) {
  const elm = fxUnitEl(uid);
  if (!elm) return;
  elm.style.setProperty('--fx-duration', step.duration + 'ms');
  elm.style.setProperty('--fx-rise-duration', step.duration + 'ms');
  elm.classList.add(cls);
  cleanups.push(() => elm.classList.remove(cls));
}
function stepTargetCenter(step) {
  if (step.uid !== null && step.uid !== undefined) {
    const c = fxRectCenter(fxUnitEl(step.uid));
    if (c) return c;
    const rec = lastUnitRects.get(step.uid);
    if (rec) return { x: rec.docLeft - scrollX + rec.width / 2,
      y: rec.docTop - scrollY + rec.height / 2 };
  }
  if (step.targetKind === 'leader' || step.kind === 'heal' || step.kind === 'skill')
    return fxRectCenter(fxLeaderEl(step.side ?? 0));
  const page = document.querySelector(
    `[data-testid="${step.side === 1 ? 'enemy' : 'ally'}-page"]`);
  return fxRectCenter(page) || fxRectCenter(fxStageEl()) ||
    { x: innerWidth / 2, y: innerHeight / 2 };
}
// 1ステップの再生。Promise は step.duration 後に解決する。
function playAnimationStep(step, generation) {
  return new Promise(resolve => {
    const cleanups = [];
    const nodes = [];
    const add = n => { if (n) nodes.push(n); return n; };
    const finish = () => {
      for (const fn of cleanups) { try { fn(); } catch { /* 表示掃除 */ } }
      for (const n of nodes) n.remove();
      resolve();
    };
    try {
      const center = stepTargetCenter(step);
      const handCenter = fxRectCenter(document.querySelector('[data-testid="fan-hand"]'));
      const deckCenter = fxRectCenter(document.querySelector('.battle-left-info'));
      switch (step.kind) {
        case 'card-use': {
          const from = step.side === 0 ? handCenter
            : fxRectCenter(fxLeaderEl(1));
          const to = step.side === 0
            ? fxRectCenter(document.querySelector('[data-testid="ally-page"]'))
            : fxRectCenter(document.querySelector('[data-testid="enemy-page"]'));
          add(animFlyingCard(step, from, to || center));
          const layer = add(animLayer(step, (to || center).x, (to || center).y));
          animParticles(layer, step, { count: 8 });
          animPop(layer, step.label, 'anim-pop-name');
          break;
        }
        case 'summon':
        case 'token-summon':
        case 'resummon': {
          animUnitClass(step.uid, 'fx-rising', step, cleanups);
          const layer = add(animLayer(step, center.x, center.y));
          const bossMotif = step.motif === 'boss-repair' || step.motif === 'boss-awakening';
          animRing(layer, bossMotif ? 'ring-awakening'
            : step.kind === 'resummon' ? 'ring-resummon' : '');
          animVfx(layer, step);
          animParticles(layer, step, {
            mode: step.kind === 'resummon' ? 'converge' : 'burst' });
          if (bossMotif) {
            // 赤紫の魔力の糸をボス立ち絵から対象へ引く
            const lc = fxRectCenter(fxLeaderEl(step.side ?? 1));
            if (lc) add(animThread(lc.x, lc.y - 40, center.x, center.y, step,
              'thread-awakening'));
            layer.classList.add('anim-awakening-particles');
          }
          animPop(layer, step.label, 'anim-pop-name');
          break;
        }
        case 'doll-fusion': {
          // 素材の小型人形ゴーストが合体地点へ集結し、光の粒子とともに
          // 合体人形が出現する（表示専用、結果には影響しない）
          for (const mUid of step.materialUids || []) {
            const ghost = add(fxGhostEl({ uid: mUid, cardId: 'toy_t01',
              motif: 'doll-fusion', duration: step.duration }));
            if (!ghost) continue;
            ghost.classList.add('fx-fusion-ghost');
            ghost.dataset.testid = 'fx-fusion-ghost';
            const gr = ghost.getBoundingClientRect();
            const dx = center.x - (gr.left + gr.width / 2);
            const dy = center.y - (gr.top + gr.height / 2);
            requestAnimationFrame(() => {
              ghost.style.transform =
                `translate(${dx}px, ${dy}px) scale(.55)`;
              ghost.style.opacity = '0';
            });
          }
          animUnitClass(step.uid, 'fx-rising', step, cleanups);
          const layer = add(animLayer(step, center.x, center.y));
          layer.dataset.testid = 'anim-doll-fusion';
          layer.classList.add('anim-fusion-particles');
          animRing(layer, 'ring-fusion');
          animParticles(layer, step, { count: 22, mode: 'converge' });
          animPop(layer, step.label, 'anim-pop-awakening');
          animPop(layer, step.perTargetLabel || '', 'anim-pop-small');
          break;
        }
        case 'boss-awakening-warning': {
          const lc = fxRectCenter(fxLeaderEl(step.side ?? 1)) || center;
          const leaderEl = fxLeaderEl(step.side ?? 1);
          if (leaderEl) {
            leaderEl.classList.add('fx-awakening-warning');
            cleanups.push(() => leaderEl.classList.remove('fx-awakening-warning'));
          }
          const layer = add(animLayer(step, lc.x, lc.y - 60));
          layer.classList.add('anim-awakening-particles');
          animRing(layer, 'ring-awakening');
          animParticles(layer, step, { count: 16, mode: 'rise' });
          animPop(layer, step.label, 'anim-pop-awakening');
          animPop(layer, step.perTargetLabel || '', 'anim-pop-small');
          break;
        }
        case 'boss-awakening-start': {
          const dim = el('div', 'anim-dim anim-dim-awakening');
          dim.dataset.testid = 'anim-dim-awakening';
          dim.style.setProperty('--anim-duration',
            (step.dimDuration || step.duration) + 'ms');
          document.body.append(dim);
          setTimeout(() => dim.remove(), step.dimDuration || step.duration);
          const cutin = el('div', 'anim-awakening-cutin');
          cutin.dataset.testid = 'anim-awakening-cutin';
          cutin.style.setProperty('--anim-duration', step.duration + 'ms');
          const isMagicBoss = battleCtx?.enemy?.countryId === 'magic' ||
            battleCtx?.enemy?._id === 'magic-final-boss';
          const isMoonBoss = battleCtx?.enemy?.countryId === 'moonshadow' ||
            battleCtx?.enemy?._id === 'roselia-final-boss';
          const art = enemyAppearancePortrait(true) || (isMagicBoss || isMoonBoss
            ? portraitFor({ enemy: battleCtx?.enemy, name: enemyDisplayName(),
                variant: 'awakened' })
            : assetFile('char.toy-doll-girl', 'awakened'));
          if (art) cutin.append(imgEl(art, 'anim-awakening-art',
            isMoonBoss ? '覚醒した紅月の吸血姫'
              : isMagicBoss ? '覚醒した天才魔法少女'
              : '覚醒した忘れられた人形の少女'));
          const text = el('div', 'anim-awakening-text');
          text.append(el('div', 'anim-awakening-line', step.label));
          text.append(el('div', 'anim-awakening-sub', step.perTargetLabel || ''));
          cutin.append(text);
          document.body.append(cutin); add(cutin);
          const lc = fxRectCenter(fxLeaderEl(step.side ?? 1)) || center;
          const layer = add(animLayer(step, lc.x, lc.y - 40));
          layer.classList.add('anim-awakening-particles');
          animParticles(layer, step, { count: 24, mode: 'rise' });
          break;
        }
        case 'boss-awakening-buff': {
          const lc = fxRectCenter(fxLeaderEl(step.side ?? 1)) || center;
          const srcLayer = add(animLayer(step, lc.x, lc.y - 40));
          srcLayer.classList.add('anim-awakening-particles');
          animParticles(srcLayer, step, { count: 16, mode: 'rise' });
          animPop(srcLayer, step.label, 'anim-pop-awakening');
          for (const uid of step.targetUids || []) {
            const tc = fxRectCenter(fxUnitEl(uid));
            if (!tc) continue;
            add(animThread(lc.x, lc.y - 40, tc.x, tc.y, step, 'thread-awakening'));
            const layer = add(animLayer(step, tc.x, tc.y));
            layer.classList.add('anim-awakening-particles');
            animRing(layer, 'ring-awakening');
            animParticles(layer, step, { count: 8, mode: 'rise' });
            animPop(layer, step.perTargetLabel || '', 'anim-pop-buff');
            animUnitClass(uid, 'fx-buffed', step, cleanups);
          }
          break;
        }
        case 'boss-defeat': {
          const dim = el('div', 'anim-dim anim-dim-defeat');
          dim.dataset.testid = 'anim-dim-defeat';
          dim.style.setProperty('--anim-duration', step.duration + 'ms');
          document.body.append(dim); add(dim);
          const leaderEl = fxLeaderEl(1);
          if (leaderEl) {
            leaderEl.classList.add('fx-boss-defeat');
            cleanups.push(() => leaderEl.classList.remove('fx-boss-defeat'));
          }
          const close = el('div', 'anim-book-close');
          close.dataset.testid = 'anim-book-close';
          close.style.setProperty('--anim-duration', step.duration + 'ms');
          close.append(el('div', 'anim-book-page page-left'));
          close.append(el('div', 'anim-book-page page-right'));
          close.append(el('div', 'anim-book-close-label', step.label));
          document.body.append(close); add(close);
          const lc = fxRectCenter(fxLeaderEl(1)) || center;
          const layer = add(animLayer(step, lc.x, lc.y - 40));
          animParticles(layer, step, { count: 20, mode: 'rise' });
          break;
        }
        case 'guard': {
          const layer = add(animLayer(step, center.x, center.y));
          animRing(layer, 'ring-guard');
          animVfx(layer, step);
          layer.append(el('div', 'anim-shield', '🛡'));
          animPop(layer, step.label, 'anim-pop-small');
          break;
        }
        case 'attack': {
          animUnitClass(step.uid, 'fx-attacking', step, cleanups);
          const targetEl = step.targetKind === 'leader'
            ? fxLeaderEl(1 - (step.side ?? 0)) : fxUnitEl(step.targetUid);
          const tc = fxRectCenter(targetEl) || center;
          if (targetEl) {
            targetEl.style.setProperty('--fx-duration', step.duration + 'ms');
            targetEl.classList.add('fx-hit');
            cleanups.push(() => targetEl.classList.remove('fx-hit'));
          }
          const layer = add(animLayer(step, tc.x, tc.y));
          if (step.motif === 'paper-slash')
            layer.append(el('div', 'anim-slash', ''));
          else animRing(layer, 'ring-impact');
          animVfx(layer, step);
          animParticles(layer, step, { count: 10 });
          animPop(layer, `-${step.amount ?? ''}`, 'anim-pop-damage');
          if (step.taken) {
            const ac = fxRectCenter(fxUnitEl(step.uid));
            if (ac) {
              const back = add(animLayer(step, ac.x, ac.y));
              animPop(back, `-${step.taken}`, 'anim-pop-damage small');
            }
          }
          break;
        }
        case 'damage': {
          animUnitClass(step.uid, 'fx-hit', step, cleanups);
          const layer = add(animLayer(step, center.x, center.y));
          if (step.motif === 'ink-slash')
            layer.append(el('div', 'anim-slash anim-slash-ink', ''));
          animVfx(layer, step);
          animParticles(layer, step, { count: 8 });
          animPop(layer, step.label, 'anim-pop-damage');
          break;
        }
        case 'death': {
          add(fxGhostEl(step));
          const layer = add(animLayer(step, center.x, center.y));
          animVfx(layer, step);
          animParticles(layer, step, { mode: 'scatter' });
          if (step.cardId === 'toy_u07')
            layer.append(el('div', 'anim-crown-fade', '♛'));
          animPop(layer, step.label, 'anim-pop-name');
          break;
        }
        case 'buff': {
          animUnitClass(step.uid, 'fx-buffed', step, cleanups);
          const layer = add(animLayer(step, center.x, center.y));
          animVfx(layer, step);
          animParticles(layer, step, {
            mode: step.motif === 'gear' ? 'converge' : 'rise' });
          animPop(layer, step.perTargetLabel || step.label, 'anim-pop-buff');
          if (step.label && step.label !== '強化')
            animPop(layer, step.label, 'anim-pop-small');
          break;
        }
        case 'buff-others': {
          const src = fxRectCenter(fxUnitEl(step.uid)) || center;
          const srcLayer = add(animLayer(step, src.x, src.y));
          if (step.motif === 'drum') {
            srcLayer.append(el('div', 'anim-drum', '🥁'));
            animRing(srcLayer, 'ring-drum');
          }
          animVfx(srcLayer, step, (step.vfx || []).filter(id => id === 'musical_notes'));
          animParticles(srcLayer, step, { count: 14 });
          animPop(srcLayer, step.label, 'anim-pop-name');
          for (const uid of step.targetUids || []) {
            const tc = fxRectCenter(fxUnitEl(uid));
            if (!tc) continue;
            add(animThread(src.x, src.y, tc.x, tc.y, step, 'thread-gold'));
            const layer = add(animLayer(step, tc.x, tc.y));
            animVfx(layer, step, (step.vfx || []).filter(id => id !== 'musical_notes'));
            animParticles(layer, step, { count: 7, mode: 'rise' });
            animPop(layer, step.perTargetLabel || '', 'anim-pop-buff');
            animUnitClass(uid, 'fx-buffed', step, cleanups);
          }
          break;
        }
        case 'heal': {
          const lc = fxRectCenter(fxLeaderEl(step.side ?? 0)) || center;
          const layer = add(animLayer(step, lc.x, lc.y - 30));
          if (step.motif === 'bookmark')
            layer.append(el('div', 'anim-bookmark', '🔖'));
          animRing(layer, 'ring-heal');
          animVfx(layer, step);
          animParticles(layer, step, { mode: 'rise' });
          animPop(layer, step.perTargetLabel || step.label, 'anim-pop-heal');
          break;
        }
        case 'repair-phantom': {
          const tc = fxRectCenter(fxUnitEl(step.uid)) || center;
          const grave = fxRectCenter(
            document.querySelector('[data-testid="ally-graveyard"]')) || deckCenter;
          if (grave) add(animThread(grave.x, grave.y, tc.x, tc.y, step, 'thread-gold'));
          const phantom = cardEl(step.phantomCardId || step.cardId,
            { cls: 'anim-phantom-card' });
          phantom.dataset.testid = 'anim-phantom';
          phantom.style.left = tc.x + 'px';
          phantom.style.top = tc.y + 'px';
          document.body.append(phantom); add(phantom);
          const layer = add(animLayer(step, tc.x, tc.y));
          animVfx(layer, step);
          animParticles(layer, step, { mode: 'converge' });
          animPop(layer, step.label, 'anim-pop-name');
          break;
        }
        case 'night-dim': {
          const dim = el('div', 'anim-dim');
          dim.dataset.testid = 'anim-dim';
          dim.style.setProperty('--anim-duration',
            (step.dimDuration || step.duration) + 'ms');
          document.body.append(dim);
          // 照明は後続の再召喚ステップ終了まで弱め、その後通常へ戻す
          setTimeout(() => dim.remove(), step.dimDuration || step.duration);
          const top = { x: innerWidth / 2, y: 30 };
          for (const uid of step.targetUids || []) {
            const tc = fxRectCenter(fxUnitEl(uid));
            if (tc) add(animThread(top.x, top.y, tc.x, tc.y - 60, step, 'thread-gold'));
          }
          const layer = add(animLayer(step, innerWidth / 2, innerHeight * 0.3));
          animVfx(layer, step);
          animParticles(layer, step, { count: 18 });
          animPop(layer, step.label, 'anim-pop-name');
          break;
        }
        case 'cutin': {
          const cutin = el('div', 'anim-cutin');
          cutin.dataset.testid = 'anim-cutin';
          cutin.style.setProperty('--anim-duration', step.duration + 'ms');
          const art = cardUiArt(step.cardId);
          if (art.file) cutin.append(imgEl(art.file, 'anim-cutin-art', ''));
          const text = el('div', 'anim-cutin-text');
          text.append(el('div', 'anim-cutin-name', cardName(step.cardId)));
          text.append(el('div', 'anim-cutin-sub',
            `破壊累計強化 +${step.amount ?? 0}/+${step.amount ?? 0}`));
          cutin.append(text);
          document.body.append(cutin); add(cutin);
          const layer = add(animLayer(step, center.x, center.y));
          animVfx(layer, step, ['summon_circle', 'gold_sparkles']);
          animParticles(layer, step, { count: 26 });
          break;
        }
        case 'draw': {
          const from = step.side === 0 ? deckCenter
            : fxRectCenter(fxLeaderEl(1));
          const to = step.side === 0 ? handCenter
            : fxRectCenter(document.querySelector('[data-testid="enemy-hand-backs"]'));
          const fly = add(animFlyingCard(step, from, to || center, { back: true }));
          if (step.motif === 'next-page') {
            fly?.classList.add('anim-page-flip');
            const layer = add(animLayer(step, (to || center).x, (to || center).y - 40));
            animVfx(layer, step);
            animParticles(layer, step, { count: 10, mode: 'rise' });
            animPop(layer, step.label, 'anim-pop-name');
          }
          break;
        }
        case 'skill': {
          const lc = fxRectCenter(fxLeaderEl(step.side ?? 0)) || center;
          const layer = add(animLayer(step, lc.x, lc.y - 40));
          animRing(layer, 'ring-skill');
          animParticles(layer, step, { count: 14, mode: 'rise' });
          animPop(layer, step.label, 'anim-pop-name');
          break;
        }
        case 'bounce': {
          if (step.motif === 'margin-vanish') {
            const ghost = add(fxGhostEl(step));
            ghost?.classList.add('fx-margin-vanish');
          }
          const layer = add(animLayer(step, center.x, center.y));
          animVfx(layer, step);
          animParticles(layer, step, { count: 10, mode: 'rise' });
          animPop(layer, step.label, 'anim-pop-name');
          break;
        }
        case 'fizzle': {
          const layer = add(animLayer(step, center.x, center.y));
          animPop(layer, step.label, 'anim-pop-fizzle');
          break;
        }
        case 'transform':
        case 'destroy-unit':
        case 'sacrifice':
        case 'heal-unit':
        case 'damage-leader': {
          const tc = step.kind === 'damage-leader'
            ? fxRectCenter(fxLeaderEl(1 - (step.side ?? 0))) || center : center;
          if (step.uid !== null && step.uid !== undefined)
            animUnitClass(step.uid, step.kind === 'heal-unit' ? 'fx-buffed' : 'fx-hit', step, cleanups);
          const layer = add(animLayer(step, tc.x, tc.y));
          animRing(layer, step.kind === 'transform' ? 'ring-resummon'
            : step.kind === 'heal-unit' ? 'ring-heal' : 'ring-impact');
          animParticles(layer, step, { count: 14,
            mode: step.kind === 'transform' ? 'converge' : 'burst' });
          animPop(layer, step.label, step.kind === 'heal-unit'
            ? 'anim-pop-heal' : 'anim-pop-name');
          break;
        }
        case 'generate-card':
        case 'return-to-hand': {
          const from = fxRectCenter(document.querySelector('[data-testid="ally-graveyard"]')) || deckCenter;
          const to = handCenter || center;
          add(animFlyingCard(step, step.kind === 'generate-card' ? center : from, to,
            { back: step.side !== 0 }));
          const layer = add(animLayer(step, to.x, to.y - 40));
          animParticles(layer, step, { count: 10, mode: 'rise' });
          animPop(layer, step.label, 'anim-pop-name');
          break;
        }
        case 'return-to-deck': {
          const from = fxRectCenter(document.querySelector('[data-testid="ally-graveyard"]')) || center;
          const to = deckCenter || center;
          add(animFlyingCard(step, from, to, { back: true }));
          const layer = add(animLayer(step, to.x, to.y - 30));
          animRing(layer, 'ring-heal');
          animParticles(layer, step, { count: 12, mode: 'converge' });
          animPop(layer, step.label, 'anim-pop-name');
          break;
        }
        case 'fuse-dolls': {
          for (const mUid of step.materialUids || []) {
            const ghost = add(fxGhostEl({ uid: mUid, cardId: 'toy_t01',
              motif: 'doll-fusion', duration: step.duration }));
            if (!ghost) continue;
            ghost.classList.add('fx-fusion-ghost');
            const gr = ghost.getBoundingClientRect();
            const dx = center.x - (gr.left + gr.width / 2);
            const dy = center.y - (gr.top + gr.height / 2);
            requestAnimationFrame(() => {
              ghost.style.transform = `translate(${dx}px, ${dy}px) scale(.55)`;
              ghost.style.opacity = '0';
            });
          }
          animUnitClass(step.uid, 'fx-rising', step, cleanups);
          const layer = add(animLayer(step, center.x, center.y));
          animRing(layer, 'ring-fusion');
          animParticles(layer, step, { count: 22, mode: 'converge' });
          animPop(layer, step.label, 'anim-pop-awakening');
          break;
        }
        default: {
          const layer = add(animLayer(step, center.x, center.y));
          animParticles(layer, step, { count: 8 });
          animPop(layer, step.label, 'anim-pop-name');
        }
      }
    } catch { /* 表示失敗で戦闘を止めない */ }
    setTimeout(finish, Math.max(step.duration, 0));
  });
}
const animationManager = new AnimationManager({
  mode: fxSpeed,
  playStep: playAnimationStep,
  onCancel: () => document
    .querySelectorAll('.anim-layer, .anim-dim, .anim-cutin, .anim-thread, ' +
      '.anim-awakening-cutin, .anim-book-close, ' +
      '.anim-flying-card, .anim-phantom-card, .fx-ghost, .vfx-sprite')
    .forEach(n => n.remove()),
});
function handCardEl(entry, i) {
  const cardId = handCardId(entry);
  const c = resolvedDef(cardId) || { name: cardId, kind: 'unit', rarity: 'N', cost: '?', text: '' };
  const legal = legalNow();
  let cls = `hand-card-fan sb-card ${c.kind === 'unit' ? 'is-unit' : 'is-spell'} rarity-${c.rarity || 'N'}`, onClick = null;
  if (battle.phase === 'mulligan') {
    if (mulliganMarks.has(i)) cls += ' marked';
    onClick = () => { mulliganMarks.has(i) ? mulliganMarks.delete(i) : mulliganMarks.add(i); render(); };
  } else if (battle.pendingChoice?.side === 0) {
    // Phase 17: 選択可能な手札だけ強調（禁書の欠片はスペルのみ）
    const selectable = legal.some(a =>
      a.type === 'chooseHand' && a.handIndex === i);
    cls += selectable ? ' playable pending-choice' : ' unplayable';
    if (selectable) onClick = () => clickHand(i);
  } else if (legal.some(a => a.type === 'play' && a.handIndex === i)) {
    cls += ' playable' + (selection?.kind === 'card' && selection.handIndex === i ? ' selected' : '');
    onClick = () => clickHand(i);
  } else cls += ' unplayable';
  const eff = battle.phase === 'battle' ? effectiveCostOf(i, cardId) : c.cost;
  const card = el('div', cls);
  card.dataset.testid = 'hand-card'; card.dataset.handIndex = i; card.dataset.cardId = cardId;
  if (c.level) card.dataset.level = c.level;
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', `${c.name} ${c.rarity || ''} ${c.kind === 'unit' ? 'ユニット' : 'スペル'} コスト${eff}`);
  card.innerHTML = cardFaceHtml(cardId, c, { cost: eff, baseCost: c.cost });
  wireCardImages(card);
  if (onClick) card.addEventListener('click', onClick);
  const show = () => showDetail(cardId, null, eff);
  card.addEventListener('mouseenter', show);
  card.addEventListener('mouseleave', clearDetail);
  card.addEventListener('focus', show);
  card.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onClick?.(); }
  });
  return card;
}

// Phase 55 ロゼリア4種スキル展開パネル（UIイメージ準拠）。
// HP・昼夜・血晶ゲージ・各スキル消費と概要・使用不可理由を表示する。
function roseliaSkillMenuEl() {
  const L = battle.leaders[0];
  const held = battle.moon?.bloodCrystal?.[0] ?? 0;
  const max = battle.moon?.bloodCrystalMax?.[0] ?? 5;
  const panel = el('div', 'roselia-skill-menu');
  panel.dataset.testid = 'roselia-skill-menu';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'リーダースキル選択');
  const head = el('div', 'roselia-skill-head');
  head.append(el('span', 'roselia-skill-name', L.name));
  const phase = battle.moon?.phase === 'night' ? '夜' : '昼';
  const phaseChip = el('span',
    `roselia-phase-chip is-${battle.moon?.phase || 'day'}`, phase);
  phaseChip.dataset.testid = 'roselia-skill-phase';
  head.append(phaseChip);
  panel.append(head);
  const hpLine = el('div', 'roselia-skill-hp',
    `♥ ${Math.max(battle.hp[0], 0)}/${battle.maxHp[0]}`);
  hpLine.dataset.testid = 'roselia-skill-hp';
  panel.append(hpLine);
  const gauge = el('div', 'roselia-blood-gauge');
  const gaugeHead = el('div', 'roselia-blood-head');
  gaugeHead.append(el('span', '', '血晶ゲージ'),
    el('span', 'roselia-blood-count', `${held}/${max}`));
  gauge.append(gaugeHead);
  const pips = el('div', 'roselia-blood-pips');
  for (let i = 0; i < max; i++) {
    const pip = el('span',
      'roselia-blood-pip' + (i < held ? ' filled' : ''));
    pip.dataset.filled = String(i < held);
    pips.append(pip);
  }
  gauge.append(pips);
  gauge.dataset.testid = 'roselia-blood-gauge';
  panel.append(gauge);
  if (L.passive?.text) {
    const passive = el('div', 'roselia-skill-passive',
      `常時能力「${L.passive.name}」：自分のターン中、最初に召喚した味方フォロワーを昼+0/+1・夜+1/+0（各ターン1回）`);
    passive.dataset.testid = 'roselia-skill-passive';
    panel.append(passive);
  }
  const legal = legalNow().filter(a => a.type === 'leaderSkill');
  for (const sk of L.actives) {
    const actions = legal.filter(a => a.skillId === sk.skillId);
    const costLabel = sk.bloodCrystalCost === 'all' ? '全'
      : String(sk.bloodCrystalCost ?? 0);
    const summary = sk.skillId === 'blood-crystal-release'
      ? `敵フォロワーに${held}ダメージ` : (sk.summary || sk.text);
    let reason = '';
    if (battle.skillUsed?.[0]) reason = 'このターンは使用済み';
    else if (!actions.length) {
      const need = sk.bloodCrystalCost === 'all' ? 1
        : (sk.bloodCrystalCost ?? 0);
      reason = held < need ? '血晶不足' : '対象がいない';
    }
    const b = btn('', `roselia-skill-${sk.skillId}`, () => {
      if (sk.target === 'allyUnit' || sk.target === 'enemyUnit') {
        selection = { kind: 'skill', skillId: sk.skillId };
        render();
      } else if (actions.length) act(actions[0]);
    }, 'roselia-skill-choice');
    b.dataset.testid = `roselia-skill-${sk.skillId}`;
    b.dataset.skillId = sk.skillId;
    b.disabled = !actions.length;
    b.title = sk.text;
    b.setAttribute('aria-label',
      `${sk.name} 血晶${costLabel} ${summary}${reason ? `（${reason}）` : ''}`);
    const cost = el('span', 'roselia-skill-cost', costLabel);
    const body = el('span', 'roselia-skill-body');
    body.append(el('span', 'roselia-skill-title', sk.name),
      el('span', 'roselia-skill-summary', summary));
    if (reason) body.append(el('span', 'roselia-skill-reason', reason));
    b.append(cost, body);
    panel.append(b);
  }
  panel.append(el('div', 'roselia-skill-guide',
    battle.skillUsed?.[0]
      ? 'このターンは使用済みです（1ターンに1つまで）'
      : '使用するスキルを選択してください'));
  return panel;
}
function renderBattle(root) {
  syncLog();
  clearThread();
  const theme = battleTheme(battleCtx?.themeId || battleCtx?.node?.themeId ||
    (battleCtx?.enemy?.countryId === 'magic' ? 'magic-academy-city'
      : battleCtx?.enemy?.countryId === 'moonshadow' ? 'moonshadow' : 'toy'));
  const stage = el('section', 'battle-stage');
  stage.dataset.testid = 'battle-stage';
  stage.style.setProperty('--ally-color', theme.palette.ally);
  stage.style.setProperty('--enemy-color', theme.palette.enemy);
  stage.style.setProperty('--accent-color', theme.palette.accent);
  // 上部バー
  const top = el('div', 'battle-topbar');
  const enemyKind = battleCtx?.enemy?.kind || nodeType(battleCtx?.node || {});
  top.append(el('span', 'battle-enemy-chip', battleCtx?.quest && questSession
    ? `${questDef(questSession.questId)?.name}　${questDifficultyDef(questDef(questSession.questId), questSession.difficultyId)?.name}　${enemyDisplayName()}`
    : battleCtx?.tutorial ? `はじまりの島　${enemyDisplayName()}（練習戦闘）`
    : `${battleCtx?.enemy?.countryId === 'magic' ? '魔法の国'
        : battleCtx?.enemy?.countryId === 'moonshadow' ? '月影の国'
        : 'おもちゃの国'}　${enemyDisplayName()}${enemyKind && !['battle','normal'].includes(enemyKind) ? `（${NODE_LABELS[enemyKind] || enemyKind}）` : ''}`));
  const turnPill = el('span', 'turn-pill',
    battle.phase === 'mulligan' ? 'マリガン' : battle.phase === 'finished' ? '戦闘終了'
      : battle.pendingChoice?.side === 0
        ? (battle.pendingChoice.kind === 'reduceHandSpell'
            ? 'コストを軽減するスペルを選択' : '手札を選択')
      : selection ? '対象を選択'
      : battle.current === 0 ? 'あなたのターン' : `${enemyDisplayName()}のターン`);
  turnPill.dataset.testid = 'turn-indicator';
  top.append(turnPill);
  // Phase 48 昼夜表示（上部・太陽/月アイコン・残りラウンド）
  if (battle.moon?.enabled) {
    const mo = battle.moon;
    const dn = el('span', `day-night-chip is-${mo.phase}`,
      mo.phase === 'night'
        ? `🌙 夜（あと${mo.roundsUntilSwitch}ラウンドで昼${mo.naturalStoppedUntil ? '・停止中' : ''}）`
        : `☀ 昼（あと${mo.roundsUntilSwitch}ラウンドで夜${mo.naturalStoppedUntil ? '・停止中' : ''}）`);
    dn.dataset.testid = 'day-night-indicator';
    dn.dataset.phase = mo.phase;
    dn.dataset.roundsUntilSwitch = String(mo.roundsUntilSwitch);
    dn.title = '昼夜は2ラウンドごとに自然に切り替わります。任意切替で残りラウンドは2に戻ります。';
    top.append(dn);
    stage.classList.add(`day-night-${mo.phase}`);
  }
  const speedLabel = el('label', 'meta fx-speed', '演出 ');
  const speedSel = document.createElement('select');
  speedSel.dataset.testid = 'fx-speed';
  for (const [v, label] of [['normal', '通常'], ['short', '短縮'], ['skip', '省略']]) {
    const o = document.createElement('option'); o.value = v; o.textContent = label;
    if (fxSpeed === v) o.selected = true;
    speedSel.append(o);
  }
  speedSel.disabled = run?.control?.mode === 'auto' ||
    !!questSession?.autoDriving;
  speedSel.addEventListener('change', () => {
    fxSpeed = speedSel.value; manualFxSpeed = fxSpeed;
    animationManager.setMode(fxSpeed); if (screen === 'station') render(); });
  speedLabel.append(speedSel);
  top.append(speedLabel);
  stage.append(top);
  stage.append(battleCtx?.quest ? questBarEl() : autoBarEl('battle-auto-bar'));
  const intro = bossIntroEl();
  if (intro) stage.append(intro);
  const ann = announcementsEl();
  if (ann) { stage.classList.add('has-announcement'); stage.append(ann); }
  // 見開き絵本ステージ
  const arena = el('div', 'book-arena' +
    (battle.moon?.enabled ? ` day-night-${battle.moon.phase}` : ''));
  const bookBg = battleCtx?.quest && questSession
    ? ticketPostFile(questDef(questSession.questId)?.backgroundAssetId)
    : battleCtx?.tutorial ? tutorialFile('tutorial.battle-bg')
    : assetFile(theme.backgroundAssetId);
  if (bookBg) arena.style.backgroundImage = `url(${bookBg})`;
  arena.append(leaderStandeeEl(0));
  const book = el('div', 'open-book');
  book.append(boardEl(0), boardEl(1));
  arena.append(book);
  arena.append(leaderStandeeEl(1));
  arena.append(detailPanelEl());
  if (selection?.kind === 'skillMenu' &&
      Array.isArray(battle.leaders?.[0]?.actives))
    arena.append(roseliaSkillMenuEl());
  stage.append(arena);
  // 下部: 左=マナ/山札/墓地/ラン効果 中央=扇状手札 右=操作
  const bottom = el('div', 'battle-bottom');
  const leftInfo = el('div', 'battle-left-info');
  const manaBox = el('div', 'mana-crystals');
  manaBox.dataset.testid = 'mana-crystals';
  manaBox.setAttribute('aria-label', `マナ ${battle.mana[0]} / ${battle.maxMana[0]}`);
  const crystalTotal = Math.max(battle.maxMana[0], battle.mana[0]);
  for (let i = 0; i < crystalTotal; i++) {
    const crystal = el('span',
      'mana-crystal' + (i < battle.mana[0] ? ' filled' : ' empty'));
    crystal.dataset.filled = String(i < battle.mana[0]);
    manaBox.append(crystal);
  }
  manaBox.append(el('span', 'mana-count', `${battle.mana[0]}/${battle.maxMana[0]}`));
  leftInfo.append(manaBox);
  const deckLine = el('div', 'meta battle-deck-line',
    `山札 ${battle.deck?.[0]?.length ?? '?'}枚・墓地 ${battle.graveyard?.[0]?.length ?? battle.graveyardInstances?.[0]?.length ?? 0}枚` +
    ((battle.fatigue?.[0] ?? 0) > 0 ? `・疲労 ${battle.fatigue[0]}` : ''));
  deckLine.dataset.testid = 'deck-graveyard-line';
  leftInfo.append(deckLine);
  // 条件情報・ラン効果は常時表示せず「戦闘情報」ポップオーバーへ集約する。
  // 左下欄の高さを固定し、内容量で上方向へ伸びてリーダー欄へ重ならない。
  const infoRow = el('div', 'battle-info-row');
  infoRow.append(battleInfoEl());
  const graveDetails = el('details', 'graveyard-details');
  const graveSummary = el('summary', '', '墓地を見る');
  const gravePop = el('div', 'graveyard-pop');
  gravePop.append(graveyardEl(0), graveyardEl(1));
  graveDetails.append(graveSummary, gravePop);
  if (candidateTargetActions().some(a => a.target?.graveyardUid !== undefined))
    graveDetails.open = true;
  infoRow.append(graveDetails);
  leftInfo.append(infoRow);
  bottom.append(leftInfo);
  // 扇状手札
  const handWrap = el('div', 'fan-hand-wrap');
  const hand = el('div', 'fan-hand' + (battle.phase === 'mulligan' ? ' mulligan' : '') +
    (battle.current === 1 || busy ? ' enemy-turn' : ''));
  hand.id = 'my-hand';
  hand.dataset.testid = 'fan-hand';
  const entries = asArray(battle.hand?.[0]);
  const n = entries.length;
  entries.forEach((entry, i) => {
    const card = handCardEl(entry, i);
    const center = (n - 1) / 2;
    const offset = i - center;
    const angle = n > 1 ? offset * Math.min(36 / Math.max(n - 1, 1), 9) : 0;
    const lift = Math.abs(offset) * Math.abs(offset) * 1.2;
    card.style.setProperty('--fan-angle', `${Math.max(-18, Math.min(18, angle))}deg`);
    card.style.setProperty('--fan-lift', `${lift}px`);
    card.style.zIndex = String(20 + i);
    hand.append(card);
  });
  if (!n) hand.append(el('span', 'meta', '手札なし'));
  handWrap.append(hand);
  bottom.append(handWrap);
  // 右下操作
  const ops = el('div', 'battle-ops');
  if (battle.phase === 'mulligan') {
    const b = btn(mulliganMarks.size ? `${mulliganMarks.size}枚を交換して開始` : '交換なしで開始',
      'mulligan-confirm',
      () => act({ type: 'mulligan', indices: [...mulliganMarks].sort((a, b2) => a - b2) }), 'primary big');
    b.id = 'mulligan-confirm';
    b.disabled = autoDriving();
    ops.append(b);
  } else if (battle.phase === 'finished') {
    ops.append(el('span', 'meta', '戦闘終了…'));
  } else if (battle.current === 1 || busy) {
    ops.append(el('span', 'meta', `${enemyDisplayName()}のターン…`));
  } else {
    if (selection?.kind === 'skill') {
      for (const a of targetActions().filter(x => x.target?.circleId)) {
        const def = (__sb_exports.MAGIC_CIRCLES || [])
          .find(c => c.circleId === a.target.circleId);
        // Phase 43: 満杯時は入れ替える既存魔法陣も表示して選択する
        const replaced = a.target.replaceIndex !== null &&
          a.target.replaceIndex !== undefined
          ? battle.magic?.[0]?.circles?.[a.target.replaceIndex] : null;
        const replacedDef = replaced && (__sb_exports.MAGIC_CIRCLES || [])
          .find(c => c.circleId === replaced.circleId);
        const label = replaced
          ? `${def?.name || a.target.circleId}（${replacedDef?.name || replaced.circleId} Lv${replaced.level}と入替）`
          : `${def?.name || a.target.circleId}`;
        const b = btn(label,
          `magic-circle-choice-${a.target.circleId}` +
          (replaced ? `-replace-${a.target.replaceIndex}` : ''),
          () => act(a), 'small');
        b.title = def?.text?.[0] || '';
        const choiceFile = magicCircleAssetFile(a.target.circleId);
        if (choiceFile) {
          const cimg = imgEl(choiceFile, 'magic-circle-choice-img',
            def?.name || a.target.circleId);
          cimg.dataset.testid =
            `magic-circle-choice-img-${a.target.circleId}`;
          b.prepend(cimg);
        }
        ops.append(b);
      }
    }
    // Phase 43: 魔法陣Lv+1カードの対象選択（強化可能な魔法陣が2つある場合）
    if (selection?.kind === 'card') {
      for (const a of targetActions().filter(x =>
          x.target?.circleIndex !== undefined)) {
        const circle = battle.magic?.[0]?.circles?.[a.target.circleIndex];
        if (!circle) continue;
        const def = (__sb_exports.MAGIC_CIRCLES || [])
          .find(c => c.circleId === circle.circleId);
        const b = btn(
          `${def?.name || circle.circleId} Lv${circle.level}→Lv${circle.level + 1}`,
          `magic-circle-enhance-choice-${a.target.circleIndex}`,
          () => act(a), 'small');
        b.title = def?.text?.[circle.level] || '';
        ops.append(b);
      }
    }
    // Phase 48 紅月の吸血姫: 登場時の昼夜選択
    if (selection?.kind === 'card') {
      for (const a of targetActions().filter(x =>
          x.target?.dayNight !== undefined)) {
        const b = btn(a.target.dayNight === 'day'
            ? '☀ 昼にする（防壁・回復）' : '🌙 夜にする（疾走・吸血）',
          `day-night-choice-${a.target.dayNight}`, () => act(a), 'small');
        ops.append(b);
      }
      // Phase 48 白夜と紅月の守護姫（夜）: 最大2体の確定（0・1体でも可）
      const guardianActions = targetActions().filter(x =>
        Array.isArray(x.target?.targets));
      if (guardianActions.length) {
        const partial = partialTargets();
        const exact = guardianActions.find(a =>
          a.target.targets.length === partial.length &&
          a.target.targets.every((t, i) =>
            t.side === partial[i].side && t.uid === partial[i].uid));
        if (exact) {
          const b = btn(partial.length
              ? `この${partial.length}体を破壊して確定` : '破壊せずに召喚する',
            'guardian-confirm', () => act(exact), 'small');
          ops.append(b);
        }
      }
    }
    if (selection) ops.append(btn('選択を取消（Esc）', 'selection-cancel',
      () => { selection = null; clearThread(); render(); }));
    const end = guardOnce(btn('ターン終了', 'end-turn', null, 'primary big'),
      () => { clearThread(); act({ type: 'endTurn' }); });
    end.id = 'end-turn';
    end.disabled = autoDriving() || battle.pendingChoice?.side === 0;
    ops.append(end);
  }
  const logDetails = el('details', 'log-details');
  logDetails.append(el('summary', '', '📜 戦闘ログ'));
  const log = el('div', '', '');
  log.id = 'log';
  log.innerHTML = logLines.map(l => `<div>${esc(l)}</div>`).join('');
  const logPop = el('div', 'log-pop');
  logPop.append(log);
  logDetails.append(logPop);
  ops.append(logDetails);
  bottom.append(ops);
  stage.append(bottom);
  root.append(stage);
  log.scrollTop = log.scrollHeight;
  if (debugOn) {
    const drawer = el('details', 'debug-drawer');
    drawer.dataset.testid = 'debug-drawer';
    const drawerToggle = el('summary', 'debug-drawer-toggle', '🛠');
    drawerToggle.dataset.testid = 'debug-drawer-toggle';
    drawerToggle.title = 'デバッグ（通常プレイとは分離）';
    drawer.append(drawerToggle, debugPanelEl());
    root.append(drawer);
  }
  captureUnitRects();
  queueFxFromEvents();
}
function battleMessage() {
  if (!battle) return '';
  if (battle.phase === 'mulligan')
    return `初期手札：交換したいカードを選んでください（選択中 ${mulliganMarks.size}枚）`;
  if (battle.phase === 'finished') return '戦闘終了';
  if (battle.pendingChoice?.side === 0)
    return '星屑の羅針盤：山札の底へ戻す手札1枚を選んでください（破壊扱いにはなりません）';
  if (battle.current === 1 || busy) return `${enemyDisplayName()}のターン…`;
  if (selection?.kind === 'skillMenu')
    return '使用するスキルを選択してください（Escで閉じる）';
  if (selection?.kind === 'skill') {
    if (selection.skillId === 'crimson-blessing')
      return '紅月の祝福：+1/+1し吸血を付与する味方フォロワーを選んでください';
    if (selection.skillId === 'blood-crystal-release')
      return '血晶の解放：ダメージを与える敵フォロワーを選んでください';
    return battle.leaders?.[0]?.active?.effect === 'installMagicCircle'
      ? ((battle.magic?.[0]?.circles?.length ?? 0) >= 2
          ? '設置する魔法陣と、入れ替える既存の魔法陣を選んでください'
          : '設置する魔法陣を選んでください')
      : '墓地から再召喚するカードを選んでください';
  }
  if (selection?.kind === 'card') {
    const cardId = handCardId(battle.hand?.[0]?.[selection.handIndex]);
    const partial = partialTargets().length;
    if (cardId === 'toy_s05' || cardId === 'toy_s10') {
      const label = cardId === 'toy_s05' ? '身代わり' : 'ほどかれた運命';
      return partial === 0
        ? `${label}（1/2）：破壊する味方ユニットを選んでください`
        : `${label}（2/2）：同時に破壊する敵ユニットを選んでください`;
    }
    if (cardId === 'toy_s07')
      return `人形合成：小型人形を選んでください（${partial}/2）`;
    if (cardId === 'neu_s08') return '墓地から山札へ戻すカードを選んでください';
    if (cardId === 'toy_u14') return '墓地から手札へ戻すユニットを選んでください';
    if (cardId === 'toy_u17') return '防壁人形へ変身させる味方または敵を選んでください';
    if (cardId === 'toy_s06') return '確定破壊する敵ユニットを選んでください';
    if (cardId === 'neu_s09') return '犠牲にする味方ユニットを選んでください';
    if (cardId === 'toy_u10') return '回復する他の味方ユニットを選んでください';
    if (cardId === 'neu_l05')
      return '歪みの錬金術師：攻撃力+2・HP-2する味方または敵ユニットを選んでください';
    if (cardId === 'neu_l02') return '時空の断裂：3ダメージを与える敵ユニットを選んでください';
    if (cardId === 'moon_ur01') return '紅月の吸血姫：昼と夜、どちらにするか選んでください';
    if (cardId === 'moon_gur01' && battle.moon?.phase === 'night')
      return `白夜と紅月の守護姫：破壊する敵フォロワーを最大2体選んでください（${partial}/2・確定ボタンで0〜1体も可）`;
  }
  if (selection?.kind === 'card' &&
      targetActions().some(a => a.target?.circleIndex !== undefined))
    return 'Lvを上げる魔法陣を選んでください（Escで取消）';
  if (selection) return '対象を選んでください（Escで取消）';
  return 'あなたのターン：光っているカード／ユニットを選べます';
}
function clickHand(i) {
  if (autoDriving() && !autoActing) return;
  if (selection?.kind === 'card' && selection.handIndex !== i) {
    const action = candidateTargetActions()
      .find(a => a.target?.handIndex === i);
    if (action) { act(action); return; }
  }
  showDetail(handCardId(battle.hand?.[0]?.[i]));
  if (battle.pendingChoice?.side === 0) {
    act({ type: 'chooseHand', handIndex: i });
    return;
  }
  if (selection?.kind === 'card' && selection.handIndex === i) { selection = null; render(); return; }
  const plays = battle.legalActions(0).filter(a => a.type === 'play' && a.handIndex === i);
  if (plays.length === 1 && !plays[0].target) act(plays[0]);
  else { selection = { kind: 'card', handIndex: i, partialTargets: [] }; render(); }
}
let analyticsEventSeen = 0;
function trackBattleEvents() {
  if (!battle?.publicEvents) return;
  for (; analyticsEventSeen < battle.publicEvents.length; analyticsEventSeen++) {
    const ev = battle.publicEvents[analyticsEventSeen];
    if (ev.type === 'doll_fusion' && battleCtx?.node)
      trackEvent('doll_fusion', { enemy_id: battleCtx.node.enemyId,
        leader_id: profLeaderId(), turns: ev.ownTurn, board_before: battleTelemetryDetails(battle, ev.seq).boardBefore },
        `fusion:${run?.seed}:${battleCtx?.node?.id}:${analyticsEventSeen}`);
    if (ev.type === 'boss_awakening_start' && battleCtx?.node)
      trackEvent('boss_awaken', { enemy_id: battleCtx?.node?.enemyId,
        leader_id: profLeaderId(), turns: ev.ownTurn, boss_hp: battleTelemetryDetails(battle, ev.seq).bossHp },
        `awaken:${run?.seed}:${battleCtx?.node?.id}`);
  }
}
function act(action) {
  if (busy || !battle) return;
  if (autoDriving() && !autoActing) return; // 予約済みAI処理と競合させない
  if (!autoActing && run && battleCtx?.node) {
    markRunManual(run);
    if (run.control?.mode === 'auto') setAutoManual({});
  }
  const gen = battleGeneration;
  const cardLevel = action.type === 'play' ? battle.handCardLevel(0, action.handIndex) : undefined;
  const eventStart = battle.publicEvents?.length ?? 0;
  try { battle.apply(action); }
  catch (e) { notice = `その行動はできません：${e.message}`; renderMessage(); return; }
  selection = null; mulliganMarks.clear();
  clearThread();
  if (action.type === 'play') {
    const played = battle.publicEvents?.slice(eventStart).find(e => e.type === 'card_played' && e.side === 0);
    if (played && battleCtx?.node) trackEvent('card_play', { card_id: played.cardId, card_level: cardLevel,
      rarity: safeCard(played.cardId)?.rarity, cost: played.cost, enemy_id: battleCtx.node.enemyId },
      `play:${run?.seed}:${battleCtx?.node?.id}:${battle.actionCount}`);
  }
  trackBattleEvents();
  syncTutorialBattleState();
  if (!saveCheckpoint('戦闘行動')) {
    // Phase 06.7.1: 戦闘中保存失敗は安全に一時停止（敵ターンを進めない）
    pendingSaveFailure = { reason: '戦闘行動',
      continuation: () => { render();
        if (battle?.phase === 'finished' || battle?.winner !== null)
          scheduleBattleFinish(gen); else maybeEnemyTurn(gen); },
      conflict: !!saveConflictFlag };
    pauseAutoForSave(); render(); return;
  }
  render();
  if (gen !== battleGeneration) return;
  if (battle.phase === 'finished' || battle.winner !== null) scheduleBattleFinish(gen);
  else maybeEnemyTurn(gen);
}
function maybeEnemyTurn(gen = battleGeneration) {
  if (gen !== battleGeneration || !battle) return;
  if (battle.phase !== 'battle' || battle.current !== 1 || battle.winner !== null) return;
  if (enemyLoopGeneration === gen) return; // ループは1本に制限
  enemyLoopGeneration = gen;
  busy = true; render();
  const finish = () => {
    if (gen !== battleGeneration) return;
    enemyTimer = null; enemyLoopGeneration = null; busy = false; render();
    if (battle.phase === 'finished' || battle.winner !== null) scheduleBattleFinish(gen);
  };
  const step = () => {
    enemyTimer = null;
    if (gen !== battleGeneration) return;
    if (battle.phase !== 'battle' || battle.current !== 1 || battle.winner !== null) { finish(); return; }
    let a = null;
    if (battleCtx?.tutorial) {
      // Phase 09.1: 敵固定行動（通常AIは変更しない）
      try { a = nextTutorialEnemyAction(battle); } catch { a = null; }
      if (a?.tutorialGuard) delete a.tutorialGuard;
    } else {
      try { a = chooseAction(battle.observation(1), battle.legalActions(1), battleCtx?.style); }
      catch { a = null; }
    }
    const isLegal = a && (typeof battle.isLegal === 'function'
      ? battle.isLegal(a, 1)
      : battle.legalActions(1).some(x => JSON.stringify(x) === JSON.stringify(a)));
    if (!isLegal) {
      a = battle.legalActions(1).find(x => x.type === 'endTurn') || null;
      if (!a) { finish(); return; }
    }
    try { battle.apply(a); } catch { finish(); return; }
    if (gen !== battleGeneration) return;
    if (battleCtx?.tutorial) {
      applyTutorialGuardAdjustment(battle);
      syncTutorialBattleState();
    }
    trackBattleEvents();
    // Phase 57: 敵行動の保存失敗時は次行動へ進まず進行停止する
    if (!saveCheckpoint('敵行動')) {
      enemyLoopGeneration = null; busy = false;
      pendingSaveFailure = { reason: '敵行動',
        continuation: () => { render();
          if (run?.control?.mode === 'auto' && autoSession)
            autoSession.paused = false;
          if (battle?.phase === 'finished' || battle?.winner !== null)
            scheduleBattleFinish(gen); else maybeEnemyTurn(gen); },
        conflict: !!saveConflictFlag };
      pauseAutoForSave(); render(); return;
    }
    render();
    if (battle.phase === 'battle' && battle.current === 1 && battle.winner === null)
      enemyTimer = setTimeout(step, enemyDelay());
    else finish();
  };
  enemyTimer = setTimeout(step, enemyDelay());
}
function scheduleBattleFinish(gen) {
  if (battleCtx?.finishedHandled || finishTimer !== null) return;
  const isFinalWin = battle?.bossState?.kind === 'final' && battle?.winner === 0;
  const delay = params.get('fast') || params.get('autotest') ? 60
    : questSession?.autoDriving
      ? ({ normal: 900, x2: 400, x4: 150, skip: 60 })[autoSettingsOf().speed] ?? 400
    : run?.control?.mode === 'auto'
      ? ({ normal: 900, x2: 400, x4: 150, skip: 60 })[autoSettingsOf().speed] ?? 400
    : isFinalWin && fxSpeed === 'normal' ? 1250
    : isFinalWin && fxSpeed === 'short' ? 800 : 900;
  finishTimer = setTimeout(() => {
    finishTimer = null;
    if (gen !== battleGeneration) return;
    onBattleFinished();
  }, delay);
}
function beginBattle(config, ctx) {
  stopEnemyLoop();
  battleGeneration++;
  battle = createBattle(config);
  battleCtx = { finishedHandled: false, ...ctx };
  selection = null; mulliganMarks.clear(); busy = false;
  logSeen = 0; logLines.length = 0; circleGlowSeen = [-1, -1];
  analyticsEventSeen = 0;
  fxSeen = 0; animationManager.reset(battleGeneration); detailCard = null;
  bossIntroExpanded = null; lastUnitRects = new Map();
  leaderFxState = { 0: 'normal', 1: 'conversation' };
  screen = 'battle';
  if (ctx.node) {
    if (analytics.enabled) battleClock = clockStart('battle', run.seed + ':' + ctx.node.id);
    trackRoute(ctx.node);
    trackEvent('battle_start', { ...runParams(), enemy_id: ctx.node.enemyId, enemy_kind: nodeType(ctx.node),
      stage: ctx.node.layer, start_hp: battle.hp?.[0], control_mode: run?.control?.currentBattle?.usedAuto ? 'auto' : 'manual' }, `battle-start:${run?.seed}:${ctx.node.id}`);
  }
  // Phase 57: 戦闘開始の保存失敗時は敵ターンを進めず進行停止する
  if (!saveCheckpoint('戦闘開始')) {
    const gen = battleGeneration;
    pendingSaveFailure = { reason: '戦闘開始',
      continuation: () => { render();
        if (run?.control?.mode === 'auto' && autoSession)
          autoSession.paused = false;
        maybeEnemyTurn(gen); },
      conflict: !!saveConflictFlag };
    pauseAutoForSave(); render(); return;
  }
  render();
  maybeEnemyTurn(battleGeneration);
}
function startRunBattle(node) {
  if (run && !autoActing) {
    markRunManual(run);
    if (run.control?.mode === 'auto') setAutoManual({});
  }
  if (run) beginRunBattleControl(run, nodeIdOf(node));
  const enemyId = node.enemyId ?? node.enemy;
  let config = null, meta = {};
  try {
    const ret = callByParams(buildBattleConfig,
      bag({ node, nodeId: nodeIdOf(node), enemyId }), [run, node]);
    if (ret && typeof ret === 'object' && ret.config) { config = ret.config; meta = ret; }
    else config = ret;
  } catch (e) {
    notice = `戦闘を開始できません：${e.message}`; renderMessage(); return;
  }
  if (!config || typeof config !== 'object') {
    notice = '戦闘設定を取得できませんでした。'; renderMessage(); return;
  }
  const enemy = enemyById(enemyId ?? config.enemyId ?? meta.enemyId);
  const style = config.aiStyle ?? config.style ?? meta.aiStyle ?? meta.style ??
    enemy?.aiStyle ?? enemy?.style;
  try {
    beginBattle(config, { node, enemy, style, debug: false, themeId: node.themeId || null });
  } catch (e1) {
    // 設定にメタ情報が混ざってエンジンが拒否する場合は既知キーだけに絞って再試行
    const known = ['seed', 'firstPlayer', 'shuffle', 'decks', 'leaders', 'maxHp',
      'startHp', 'deckSize', 'maxCopies', 'enemyId', 'leaderId', 'lawId', 'cardLevels',
      'blessings', 'curses', 'tempBuffs', 'runEffects', 'effects'];
    const filtered = {};
    for (const k of known) if (config[k] !== undefined) filtered[k] = config[k];
    try { beginBattle(filtered, { node, enemy, style, debug: false, themeId: node.themeId || null }); }
    catch (e2) { notice = `戦闘を開始できません：${e2.message}`; screen = 'map'; render(); }
  }
}

// ---------- 報酬の正規化・表示 ----------
function normalizeReward(ret, before) {
  const src = (ret && typeof ret === 'object' && !Array.isArray(ret.reward) && ret.reward) || ret || {};
  const rawCards = asArray(src.cards ?? src.drops ?? src.cardRewards ?? src.items ??
    (Array.isArray(src.rewards) ? src.rewards : null) ?? src.cardIds);
  const cards = rawCards.map(c => {
    if (typeof c === 'string') return { cardId: c };
    return {
      cardId: c.cardId ?? c.id,
      isNew: c.isNew ?? c.new ?? c.firstTime,
      duplicate: c.duplicate ?? c.isDuplicate,
      materials: c.materials ?? c.materialConverted ?? c.convertedMaterials ?? c.material,
      kind: c.kind, converted: c.converted,
      ownedBefore: c.ownedBefore, ownedAfter: c.ownedAfter,
    };
  }).filter(c => c.cardId);
  const fixedRaw = asArray(src.fixedRewards ?? src.fixed ?? src.unlocks ?? src.fixedUnlocks);
  const fixed = fixedRaw.filter(f => f?.type !== 'gift' && f?.type !== 'affection').map(f => typeof f === 'string' ? { id: f } : {
    type: f.type ?? (f.cardId ? 'card' : undefined),
    id: f.id ?? f.cardId ?? f.leaderId ?? f.lawId ?? f.outfitId,
    cardId: f.cardId, leaderId: f.leaderId, lawId: f.lawId,
    outfitId: f.outfitId, name: f.name,
    isNew: f.isNew, materials: f.materials, grantKind: f.kind,
    converted: f.converted, ownedAfter: f.ownedAfter,
  });
  // 固定報酬がフラグ形式で来た場合も拾う
  if (src.unlockedCardId) fixed.push({ type: 'card', cardId: src.unlockedCardId, id: src.unlockedCardId });
  if (src.unlockedLeaderId) fixed.push({ type: 'leader', leaderId: src.unlockedLeaderId, id: src.unlockedLeaderId });
  if (src.unlockedLawId) fixed.push({ type: 'law', lawId: src.unlockedLawId, id: src.unlockedLawId });
  let gold = src.coins ?? src.gold ?? src.coinsDelta ?? src.goldGained;
  let materials = src.materials ?? src.material ?? src.materialsGained;
  if (before) {
    if (gold === undefined) gold = Math.max(0, profGold() - before.gold);
    if (materials === undefined) materials = Math.max(0, profMaterials() - before.materials);
    const nowUnlocked = profUnlockedCards();
    for (const c of cards) if (c.isNew === undefined)
      c.isNew = !before.unlocked.has(c.cardId) && nowUnlocked.has(c.cardId);
  }
  for (const c of cards) if (c.duplicate === undefined && c.isNew !== undefined) c.duplicate = !c.isNew;
  const acquisitionSource = battleCtx?.node?.id === run?.position ? 'battle' : (eventNode?.id === run?.position ? 'event' : 'chest');
  const grants = [...cards, ...fixed.filter(c => c.cardId), ...asArray(src.conditionRewards).filter(c => c.cardId)];
  grants.forEach((c, i) => trackGrant(c, acquisitionSource, `reward:${run?.seed}:${run?.position}:${i}`));
  const giftDrops = asArray(src.giftDrops).length ? asArray(src.giftDrops)
    : (src.giftDrop ? [src.giftDrop] : []);
  giftDrops.forEach((d, i) => trackEvent('gift_acquire',
    { gift_id: d.giftId, source: d.source, count: d.count,
      rarity: GIFT_MAP[d.giftId]?.rarity },
    `gift:${run?.seed}:${run?.position}:${i}`));
  if (src.affection?.rankUp) trackAffection(src.affection, 'battle');
  trackResources(before, acquisitionSource);
  if (before && profLeaderId() && leaderLevelOf(profile, profLeaderId()) > before.leaderLevel) {
    trackEvent('leader_level_up', { leader_id: profLeaderId(), from_level: before.leaderLevel, to_level: leaderLevelOf(profile, profLeaderId()) });
    playSe('se_leader_levelup');
  }
  // Phase 05.1 カード獲得SE（レア度で分岐）
  if (grants.length) {
    const rarities = grants.map(c => safeCard(c.cardId)?.rarity);
    playSe(rarities.includes('UR') ? 'se_get_ur'
      : rarities.includes('SR') ? 'se_get_sr' : 'se_card_get');
  }
  return { cards, fixed, gold: gold ?? 0, materials: materials ?? 0,
           memory: src.memoryFragments ?? src.memory ?? 0,
           exp: src.exp ?? null,
           conditionRewards: asArray(src.conditionRewards),
           exchangeOffers: asArray(src.exchangeOffers),
           skipTickets: src.skipTickets ?? null,
           giftDrop: giftDrops[0] ?? null, giftDrops,
           affection: src.affection ?? null,
           text: src.text ?? src.message ?? '' };
}
function rewardCardsEl(reward) {
  const wrap = el('div', 'reward-cards');
  for (const c of reward.cards) {
    const card = safeCard(c.cardId);
    const box = el('div', 'reward-card-box');
    box.append(cardEl(c.cardId, {}));
    const tags = [];
    if (card) tags.push(`${card.rarity}・${factionLabel(card)}`);
    tags.push(grantLabel(c));
    box.append(el('div', 'reward-tags', tags.join('　')));
    wrap.append(box);
  }
  for (const f of reward.fixed) {
    const box = el('div', 'reward-card-box fixed-reward');
    const cardId = f.cardId || (f.type === 'card' ? f.id : null) ||
      (f.id === 'toy_u08' ? 'toy_u08' : null);
    if (cardId && safeCard(cardId)) {
      box.append(cardEl(cardId, {}));
      box.append(el('div', 'reward-tags', `🎁 中ボス撃破報酬（撃破のたびに獲得）・${grantLabel({ kind: f.grantKind, isNew: f.isNew, converted: f.converted, materials: f.materials, ownedAfter: f.ownedAfter, cardId })}`));
    } else if (f.outfitId || f.type === 'outfit') {
      // Phase 44: 難易度クリア報酬衣装（Hard初回完全手動クリア等）
      const outfitImg = imgEl(outfitAssetFile(f.outfitId),
        'reward-portrait', f.name || outfitNameOf(f.outfitId));
      outfitImg.dataset.testid = 'reward-outfit-portrait';
      outfitImg.dataset.outfitId = f.outfitId;
      box.append(outfitImg);
      box.append(el('div', 'reward-tags',
        `🎁 衣装解放「${f.name || outfitNameOf(f.outfitId)}」` +
        '（休憩室の衣装コレクションで着替えられます）'));
    } else if (f.leaderId || f.type === 'leader' || /doll|girl/.test(f.id || '')) {
      const id = f.leaderId || f.id;
      const leaderPortrait = portraitFor({ leaderId: id, name: leaderName(id),
        variant: 'smile' }) || assetFile('char.toy-doll-girl', 'smile');
      const leaderImg = imgEl(leaderPortrait, 'reward-portrait', leaderName(id));
      leaderImg.dataset.testid = 'reward-leader-portrait';
      leaderImg.dataset.leaderId = id;
      box.append(leaderImg);
      box.append(el('div', 'reward-tags', `🎁 リーダー解放「${f.name || leaderName(id)}」`));
    } else if (f.lawId || f.type === 'law' || lawDef(f.id)) {
      const id = f.lawId || f.id;
      box.append(el('div', 'reward-law', `📜 世界法則「${f.name || lawName(id)}」`));
      if (lawText(id)) box.append(el('div', 'meta', lawText(id)));
      box.append(el('div', 'reward-tags', '🎁 固定報酬（初回限定）'));
    } else if (f.type === 'flag') {
      box.append(el('div', 'reward-law', '🎁 上位国への道が開かれた（未制作）'));
    } else {
      box.append(el('div', 'reward-law', `🎁 ${f.name || f.id || '固定報酬'}`));
    }
    wrap.append(box);
  }
  return wrap;
}
function renderReward(root) {
  const r = rewardData || { cards: [], fixed: [], gold: 0, materials: 0, title: '報酬' };
  const panel = el('section', 'panel reward-panel');
  panel.dataset.testid = 'reward';
  panel.append(el('h2', '', r.title || '🎉 報酬'));
  panel.append(autoBarEl());
  if (r.text) panel.append(el('p', '', r.text));
  if (r.cards.length || r.fixed.length) panel.append(rewardCardsEl(r));
  else panel.append(el('p', 'meta', 'カード報酬はありませんでした。'));
  const gains = el('div', 'leader-row resources');
  gains.append(el('span', '', `🪙 金貨 +${r.gold}`));
  if (r.materials) gains.append(el('span', '', `🧩 ${MATERIAL_NAME} +${r.materials}`));
  if (r.memory) gains.append(el('span', '', `✨ ${MEMORY_NAME} +${r.memory}`));
  if (r.exp?.amount) gains.append(el('span', '',
    `EXP +${r.exp.amount}${r.exp.afterLevel > r.exp.beforeLevel
      ? `（${leaderName(r.exp.leaderId)} Lv${r.exp.beforeLevel}→Lv${r.exp.afterLevel}）` : ''}`));
  if (r.affection?.points) gains.append(el('span', '',
    `💗 好感度 +${r.affection.points}pt${r.affection.rankUp ? `（Rank${r.affection.toRank}）` : ''}`));
  if (r.skipTickets?.amount) gains.append(el('span', '',
    `🎟 回想の切符 +${r.skipTickets.amount}${r.skipTickets.firstGrant ? '（初回ボーナス含む）' : ''}（所持 ${r.skipTickets.balance}枚）`));
  panel.append(gains);
  const giftGrid = giftGridEl(r.giftDrops);
  if (giftGrid) panel.append(giftGrid);
  for (const cr of r.conditionRewards || [])
    panel.append(el('p', 'meta', `🏆 条件達成報酬「${cr.name}」：${cr.description}`));
  if (r.saveFailed) {
    const warn = el('p', 'meta warn',
      '報酬の保存に失敗しています。報酬は確定前の候補として保持され、' +
      '再抽選・二重取得は行われません。保存を再試行してください。');
    warn.dataset.testid = 'reward-save-failed';
    panel.append(warn);
    panel.append(btn('セーブJSONを書き出す', 'reward-save-export', () => {
      try {
        downloadText('storybook-save.json', serializeCheckpoint(
          profile, run && !returnedFlag ? run : null, null,
          { savedAt: lastSavedAt, playSeconds: currentPlaySeconds() },
          saveValidationOpts));
        notice = 'セーブJSONファイルを書き出しました。';
      } catch (e) { notice = `書き出し失敗：${e.message}`; }
      renderMessage();
    }, 'small'));
  }
  if (r.tutorial) {
    panel.append(btn('デッキを編集する', 'tutorial-deck-edit', () => {
      const res = commitTutorial('チュートリアル編成へ', () => {
        tutorialSetStage('deck');
      }, { kind: 'stop' });
      if (res.ok) { openTutorialDeckEdit(); render(); }
    }, 'primary big'));
  }
  panel.append(guardOnce(btn(r.saveFailed ? '保存を再試行する' : '報酬を受け取る',
      'reward-confirm', null, 'primary big'), () => {
    if (!saveCheckpoint('報酬確定')) {
      // 保存失敗中は次のマスへ進まず、同じ報酬候補で再試行できる
      r.saveFailed = true;
      notice = '保存に失敗しました。報酬候補は保持されています。';
      render();
      return;
    }
    r.saveFailed = false;
    if (r.tutorial) {
      const res = commitTutorial('チュートリアル編成へ', () => {
        tutorialSetStage('deck');
      }, { kind: 'stop' });
      if (res.ok) { openTutorialDeckEdit(); render(); }
      return;
    }
    const next = r.next || 'map';
    rewardData = null;
    if (run && pendingExchangeOffers(run).length) {
      exchangeNext = next; screen = 'exchange'; render();
    } else if (next === 'result') showResultScreen(resultData || { outcome: 'clear' });
    else { screen = 'map'; render(); }
  }));
  root.append(panel);
}
function onBattleFinished() {
  if (!battleCtx || battleCtx.finishedHandled) return;
  battleCtx.finishedHandled = true;
  stopEnemyLoop();
  const result = typeof battle.result === 'function' ? battle.result()
    : { winner: battle.winner === 'draw' ? 'draw' : battle.winner === 0 ? 'player' : 'enemy',
        hp: [...battle.hp], maxHp: [...battle.maxHp] };
  if (battleCtx.debug) {
    resultData = { outcome: result.winner === 'player' ? 'win' : result.winner,
      debug: true, result, enemyName: enemyDisplayName() };
    screen = 'result'; render(); return;
  }
  if (battleCtx.quest) { finishQuestBattle(result); return; }
  if (battleCtx.tutorial) { finishTutorialBattle(result); return; }
  const node = battleCtx.node;
  const before = snapshotProfile();
  let ret = null;
  try {
    ret = callByParams(completeBattle, bag({
      winner: result.winner, endHp: result.hp?.[0],
      result: { ...result, nodeId: nodeIdOf(node), enemyId: node?.enemyId ?? node?.enemy,
                playerHp: result.hp?.[0] },
      node, nodeId: nodeIdOf(node), enemyId: node?.enemyId ?? node?.enemy,
    }), [run, profile, result]);
    adoptReturn(ret);
  } catch (e) {
    trackEvent('game_error', { error_kind: 'battle_commit', screen });
    notice = `戦闘結果の確定でエラー：${e.message}`;
  }
  if (ret) {
    trackEvent('battle_end', { ...runParams(), enemy_id: node?.enemyId,
      enemy_kind: nodeType(node), stage: node.layer, result: result.winner === 'player' ? 'win' : result.winner === 'enemy' ? 'lose' : 'draw',
      turns: battle.playerTurns, player_hp: result.hp?.[0], boss_awakened: !!battle.bossState?.awakeningUsed,
      fusion_count: battle.publicEvents?.filter(e => e.type === 'doll_fusion').length,
      battle_seconds: battleClock?.timer.seconds, control_mode: ret.controlMode || 'manual', adventure_class: ret.adventureClass || 'manual' }, `battle-end:${run?.seed}:${node?.id}`);
    battleClock = null;
    if (run?.returnReason) trackRunEnd(({cleared:'clear',defeat:'lose',draw:'draw',retreat:'abandon'})[run.returnReason]);
  }
  captureConstellation(ret);
  const reward = normalizeReward(ret, before);
  const nodeSaved = saveCheckpoint('ノード完了');
  const type = nodeType(node);
  if (result.winner === 'player') {
    const isFinal = type === 'finalboss' || type === 'final_boss' || runFinished();
    rewardData = { ...reward, saveFailed: !nodeSaved,
      title: type.includes('boss') ? `🎉 ${enemyDisplayName()}を倒した！` : '🎉 勝利！報酬',
      next: isFinal ? 'result' : 'map' };
    if (isFinal) resultData = { outcome: 'clear', result, enemyName: enemyDisplayName(),
      country: run?.country || 'toy', difficulty: run?.difficulty || 'normal',
      // Phase 39: 新難易度出現は保存成功後にのみリザルトへ表示する
      newDifficulty: nodeSaved
        ? pendingDifficultyFx(profile, run?.country || 'toy') : null };
    screen = 'reward'; render();
  } else {
    resultData = { outcome: result.winner === 'draw' ? 'draw' : 'lose',
      result, enemyName: enemyDisplayName(), saveFailed: !nodeSaved,
      country: run?.country || 'toy', difficulty: run?.difficulty || 'normal' };
    screen = 'result'; render();
  }
}

// ---------- 宝箱 ----------
function openChestNode(node) {
  const before = snapshotProfile();
  let ret = null;
  try {
    ret = callByParams(openChest, bag({ node, nodeId: nodeIdOf(node) }), [run, profile]);
    adoptReturn(ret);
  } catch (e) {
    notice = `宝箱を開けられません：${e.message}`; renderMessage(); return;
  }
  captureConstellation(ret);
  playSe('se_chest');
  trackRoute(node);
  const chestSaved = saveCheckpoint('宝箱');
  rewardData = { ...normalizeReward(ret, before), title: '🎁 宝箱', next: 'map',
    saveFailed: !chestSaved };
  screen = 'reward'; render();
}

// ---------- イベント ----------
function normalizeEventState(ret, node) {
  let s = ret && typeof ret === 'object' ? (ret.event ?? ret.state ?? ret) : null;
  if (!s || (!s.choices && !s.options)) {
    const def = masterLookup(EVENTS, node?.eventId ?? node?.event ?? s?.eventId ?? s?.id);
    if (def) s = { ...def, ...(s || {}) };
  }
  if (!s) return null;
  const choices = asArray(s.choices ?? s.options).map((c, i) => typeof c === 'string'
    ? { id: c, label: c }
    : { ...c, id: c.id ?? c.choiceId ?? c.key ?? i,
        label: c.label ?? c.text ?? c.name ?? `選択肢${i + 1}` });
  return {
    id: s.id ?? s.eventId, title: s.title ?? s.name ?? 'イベント',
    text: s.text ?? s.description ?? s.body ?? '', choices,
  };
}
function openEvent(node) {
  eventNode = node; eventResult = null; pendingTempChoice = null;
  let ret = null;
  try {
    ret = callByParams(getEventState, bag({ node, nodeId: nodeIdOf(node) }), [run]);
    adoptReturn(ret);
  } catch (e) {
    notice = `イベントを取得できません：${e.message}`; renderMessage(); return;
  }
  eventState = normalizeEventState(ret, node);
  if (!eventState) { notice = 'イベント情報を取得できませんでした。'; renderMessage(); return; }
  screen = 'event'; render();
}
function choiceNeedsTarget(choice) {
  return choice.id === 'buff' || !!(choice.requiresTarget || choice.needsTarget ||
    choice.targetType || choice.tempBuffId || choice.kind === 'tempBuff');
}
function applyEvent(choice, targetCardId = null, buffId = null) {
  if (!autoActing && run) {
    markRunManual(run);
    if (run.control?.mode === 'auto') setAutoManual({});
  }
  const before = snapshotProfile();
  let ret = null;
  try {
    ret = callByParams(applyEventChoice, bag({
      choice, choiceId: choice.id, targetCardId, buffId, node: eventNode,
      nodeId: nodeIdOf(eventNode), type: choice.id,
    }), [profile, run, nodeIdOf(eventNode), choice.id,
         { targetCardId: targetCardId ?? undefined, buffId: buffId ?? undefined }]);
    adoptReturn(ret);
  } catch (e) {
    notice = `その選択はできません：${e.message}`; renderMessage(); return false;
  }
  if (ret && typeof ret === 'object' && (ret.needsTarget || ret.requiresTarget)) {
    pendingTempChoice = { choice, candidates: ret.candidates ?? ret.targets ?? null };
    render(); return;
  }
  captureConstellation(ret);
  const reward = normalizeReward(ret, before);
  const text = typeof ret === 'string' ? ret
    : ret?.text ?? ret?.message ?? ret?.resultText ?? reward.text ?? '結果が確定しました。';
  eventResult = { text, reward };
  pendingTempChoice = null;
  trackRoute(eventNode);
  if (run?.returnReason) trackRunEnd(({cleared:'clear',defeat:'lose',draw:'draw',retreat:'abandon'})[run.returnReason]);
  if (!saveCheckpoint('イベント完了')) eventResult.saveFailed = true;
  render();
  return true;
}
function tempTargetCandidates(choice, explicit, buffId = null) {
  let ids = explicit ? asArray(explicit).map(c => typeof c === 'string' ? c : c.cardId ?? c.id)
    : [...new Set(runDeck())];
  const buffDef = masterLookup(TEMP_BUFFS, buffId ?? choice?.tempBuffId);
  if (buffDef?.targetKind === 'unit') ids = ids.filter(id => safeCard(id)?.kind === 'unit');
  return ids.filter(id => safeCard(id));
}
function availableTempBuffs() {
  const owned = run?.tempBuffs && typeof run.tempBuffs === 'object' && !Array.isArray(run.tempBuffs)
    ? Object.keys(run.tempBuffs) : asArray(run?.tempBuffs).map(b => b?.id ?? b);
  return toEntries(TEMP_BUFFS).filter(b => !owned.includes(b._id));
}
function renderEvent(root) {
  const panel = el('section', 'panel event-panel');
  panel.dataset.testid = 'event';
  panel.style.backgroundImage =
    `linear-gradient(rgba(255,248,231,.78),rgba(255,248,231,.94)),url(${ASSETS.bg})`;
  panel.append(el('h2', '', `🎪 ${eventState?.title || 'イベント'}`));
  panel.append(autoBarEl());
  if (eventState?.text) panel.append(el('p', '', eventState.text));
  root.append(runEffectsPanel(), panel);
  if (eventResult) {
    const box = el('div', 'event-result');
    box.dataset.testid = 'event-result';
    box.append(el('p', '', eventResult.text));
    if (eventResult.reward.cards.length || eventResult.reward.fixed.length)
      box.append(rewardCardsEl(eventResult.reward));
    if (eventResult.reward.gold || eventResult.reward.materials)
      box.append(el('div', 'meta',
        `金貨 +${eventResult.reward.gold}　${MATERIAL_NAME} +${eventResult.reward.materials}`));
    const eventGiftGrid = giftGridEl(eventResult.reward.giftDrops);
    if (eventGiftGrid) box.append(eventGiftGrid);
    if (eventResult.saveFailed) box.append(el('p', 'meta warn',
      'イベント報酬の保存に失敗しています。再試行してください（再抽選されません）。'));
    box.append(btn(eventResult.saveFailed ? '保存を再試行する' : 'マップへ戻る',
      'event-confirm', () => {
      if (eventResult.saveFailed) {
        if (!saveCheckpoint('イベント完了')) { render(); return; }
        eventResult.saveFailed = false;
      }
      eventResult = null; eventState = null;
      if (runFinished() || (runHp() !== null && runHp() <= 0)) {
        resultData = { outcome: 'lose' }; screen = 'result';
      } else screen = 'map';
      render();
    }, 'primary'));
    panel.append(box);
    return;
  }
  if (pendingTempChoice) {
    if (!pendingTempChoice.buffId) {
      panel.append(el('h3', '', '一時強化の種類を選んでください'));
      const buffs = availableTempBuffs();
      if (!buffs.length) {
        panel.append(el('p', 'meta', '得られる一時強化が残っていないため、代替として金貨5を受け取れます。'));
        panel.append(btn('金貨5を受け取る', 'temp-buff-alternative',
          () => applyEvent(pendingTempChoice.choice), 'primary'));
      } else {
        const list = el('div', 'choice-list');
        for (const b of buffs) {
          const bb = el('button', 'choice-btn');
          bb.dataset.testid = 'temp-buff'; bb.dataset.buffId = b._id;
          bb.append(el('div', 'select-name', b.name));
          if (b.text) bb.append(el('div', 'meta', b.text));
          bb.addEventListener('click', () => { pendingTempChoice.buffId = b._id; render(); });
          list.append(bb);
        }
        panel.append(list);
      }
    } else {
      const buffDef = masterLookup(TEMP_BUFFS, pendingTempChoice.buffId);
      panel.append(el('h3', '', `一時強化「${buffDef?.name || pendingTempChoice.buffId}」の対象カードを選んでください`));
      const grid = el('div', 'deck-grid');
      const candidates = tempTargetCandidates(
        pendingTempChoice.choice, pendingTempChoice.candidates, pendingTempChoice.buffId);
      for (const id of candidates) {
        const c = cardEl(id, { cls: 'mini',
          onClick: () => applyEvent(pendingTempChoice.choice, id, pendingTempChoice.buffId) });
        c.dataset.testid = 'temp-target'; c.dataset.cardId = id;
        grid.append(c);
      }
      if (!candidates.length) {
        panel.append(el('p', 'meta', '対象にできるカードがデッキにありません。代替として金貨5を受け取れます。'));
        panel.append(btn('金貨5を受け取る', 'temp-buff-alternative',
          () => applyEvent(pendingTempChoice.choice), 'primary'));
      }
      panel.append(grid);
      panel.append(btn('強化の種類へ戻る', 'temp-buff-back',
        () => { pendingTempChoice.buffId = null; render(); }));
    }
    panel.append(btn('選択肢へ戻る', 'temp-target-cancel',
      () => { pendingTempChoice = null; render(); }));
    return;
  }
  const list = el('div', 'choice-list');
  for (const choice of eventState?.choices || []) {
    const costParts = [];
    const goldCost = choice.goldCost ?? choice.cost?.gold ??
      (typeof choice.cost === 'number' ? choice.cost : null) ??
      (choice.id === 'heal' && ['repair-shop', 'toy-train-stop'].includes(eventState?.id) ? 5 : null);
    const hpCost = choice.hpCost ?? choice.cost?.hp;
    if (goldCost) costParts.push(`金貨${goldCost}`);
    if (hpCost) costParts.push(`HP${hpCost}`);
    const b = el('button', 'choice-btn');
    b.dataset.testid = 'event-choice'; b.dataset.choiceId = choice.id;
    b.append(el('div', 'select-name', choice.label));
    const desc = choice.description ?? choice.detail ?? choice.effectText ??
      (choice.text && choice.text !== choice.label ? choice.text : '');
    if (desc) b.append(el('div', 'meta', desc));
    if (costParts.length) b.append(el('div', 'meta cost-label', `費用：${costParts.join('・')}`));
    const disabledReason = choice.disabled ? (choice.disabledReason || choice.reason || '選択できません')
      : goldCost && profGold() < goldCost ? '金貨が足りません' : '';
    if (disabledReason) { b.disabled = true; b.append(el('div', 'meta', disabledReason)); }
    guardOnce(b, () => {
      if (choiceNeedsTarget(choice)) { pendingTempChoice = { choice, candidates: null }; render(); }
      else applyEvent(choice);
    });
    list.append(b);
  }
  panel.append(list);
}

// ---------- 休憩 ----------
// Phase 05.4: 休憩マスはHP回復専用（デッキ変更は廃止）。
// 回復量は従来どおり最大HPの30%切上・上限まで。
function renderRest(root) {
  root.append(runEffectsPanel());
  const panel = el('section', 'panel rest-panel');
  panel.dataset.testid = 'rest';
  panel.append(el('h2', '', '🛋 休憩地点'));
  panel.append(autoBarEl());
  panel.append(el('p', '', 'HPを回復できます。'));
  const hp = runHp(), maxHp = runMaxHp();
  const healAmount = maxHp ? Math.ceil(maxHp * 0.3) : null;
  const list = el('div', 'choice-list');
  const heal = el('button', 'choice-btn');
  heal.dataset.testid = 'rest-heal';
  heal.append(el('div', 'select-name', '♥ 回復する'));
  heal.append(el('div', 'meta',
    `最大HPの30%${healAmount ? `（${healAmount}）` : ''}回復` +
    (hp !== null && maxHp ? `（現在 ${Math.max(hp, 0)} / ${maxHp}）` : '')));
  guardOnce(heal, () => {
    try {
      const ret = callByParams(restChoice,
        bag({ type: 'heal', node: restNode, nodeId: nodeIdOf(restNode) }),
        [profile, run, nodeIdOf(restNode), 'heal']);
      adoptReturn(ret); captureConstellation(ret);
      const healed = ret?.healed ?? ret?.healAmount;
      notice = healed ? `HPが${healed}回復しました。` : '回復しました。';
    } catch (e) {
      notice = `回復できません：${e.message}`; renderMessage(); return;
    }
    trackRoute(restNode);
    if (!saveCheckpoint('休憩（回復）')) {
      notice = '保存に失敗しました。回復結果は保持されています。再試行してください。';
      render(); return;
    }
    screen = 'map'; render();
  });
  list.append(heal);
  panel.append(list);
  root.append(panel);
}

// ---------- 結果・帰還・撤退 ----------
function gainsSummary() {
  const lines = [];
  const history = pick(run, ['rewardsLog', 'history', 'rewards', 'gained'], null);
  if (Array.isArray(history) && history.length) {
    for (const h of history) {
      if (typeof h === 'string') lines.push(h);
      else if (h?.cardId) lines.push(`カード「${cardName(h.cardId)}」${h.kind ? `（${grantLabel(h)}）` : h.isNew ? '（新規）' : ''}`);
      else if (h?.text || h?.name) lines.push(h.text || h.name);
    }
  }
  if (run?.earned) {
    const earned = run.earned;
    // 永続化済みランの累計獲得値を参照し、再読込後も表示を維持する。
    // 金貨は獲得総額であり、支出を含む純増ではない。
    const newCards = [...new Set((run.rewardsLog || [])
      .filter(r => r.isNew).map(r => r.cardId))];
    if (newCards.length) lines.push(`新規獲得カード：${newCards.map(cardName).join('、')}`);
    lines.push(`金貨 獲得+${earned.coins}（現在 ${profGold()}）`);
    if (earned.fragments) lines.push(`${MATERIAL_NAME} +${earned.fragments}（現在 ${profMaterials()}）`);
    if (earned.memory) lines.push(`${MEMORY_NAME} +${earned.memory}（現在 ${profMemory()}）`);
    if (earned.exp) lines.push(
      `リーダーEXP +${earned.exp}（${leaderName(run.leaderId)} Lv${leaderLevelOf(profile, run.leaderId)}）`);
  }
  // Phase 06.5 獲得贈り物・好感度（冒険終了画面）
  const giftTotals = {};
  for (const d of run?.giftLog || [])
    if (GIFT_MAP[d.giftId]) giftTotals[d.giftId] =
      (giftTotals[d.giftId] || 0) + (d.count || 1);
  for (const [giftId, n] of Object.entries(giftTotals))
    lines.push(`贈り物「${GIFT_MAP[giftId].name}」×${n}（所持×${profile.giftInventory?.[giftId] || 0}）`);
  const affLog = run?.affectionLog || [];
  if (affLog.length) {
    const total = affLog.reduce((s, a) => s + (a.points || 0), 0);
    const last = affLog[affLog.length - 1];
    const clearAff = affLog.find(a => a.clear);
    lines.push(`好感度 +${total}pt${clearAff ? `（クリア分 +${clearAff.points}pt）` : ''}` +
      `（${leaderName(last.characterId || run.leaderId)} Rank${last.toRank}` +
      `${affLog.some(a => a.rankUp) ? '・Rank上昇' : ''}）`);
  }
  return lines;
}
function showResultScreen(data) {
  resultData = data; screen = 'result'; render();
}
function renderResult(root) {
  const d = resultData || { outcome: 'lose' };
  // Phase 29: 国名・立ち絵・本文は攻略した国で切り替える（おもちゃ固定の修正）
  const countryId = d.country || run?.country || 'toy';
  const countryName = COUNTRIES.find(c => c.countryId === countryId)?.name
    || 'おもちゃの国';
  const titles = {
    clear: `🎉 ${countryName}${(d.difficulty || run?.difficulty) === 'hard' ? ' Hard' : ''}を制覇！`, win: '🎉 勝利！', lose: '敗北…',
    draw: '引き分け', retreat: '撤退して帰還',
  };
  const panel = el('section', 'panel result-panel');
  panel.dataset.testid = 'result';
  panel.dataset.country = countryId;
  panel.dataset.difficulty = d.difficulty || run?.difficulty || 'normal';
  if (d.outcome === 'clear') {
    const isMagic = countryId === 'magic';
    const portrait = isMagic
      ? portraitFor({ leaderId: 'magic-girl', name: '天才魔法少女' })
      : assetFile('char.toy-doll-girl', 'smile');
    if (portrait) {
      const img = imgEl(portrait, 'result-portrait',
        isMagic ? '天才魔法少女' : '忘れられた人形の少女');
      img.dataset.testid = 'result-portrait';
      img.dataset.country = countryId;
      panel.append(img);
    }
  }
  const titleEl = el('h2', '', titles[d.outcome] || '結果');
  titleEl.dataset.testid = 'result-title';
  panel.append(titleEl);
  // Phase 39 新難易度出現（保存成功後のみ resultData に入る）
  if (d.newDifficulty && !d.saveFailed) {
    const nd = DIFFICULTIES.find(
      x => x.difficultyId === d.newDifficulty.difficultyId);
    const banner = el('div',
      `result-new-difficulty appear-${d.newDifficulty.difficultyId}`);
    banner.dataset.testid = 'result-new-difficulty';
    banner.append(el('p', 'result-new-difficulty-title',
        '新たな難易度が出現しました'),
      el('p', '', `${nd?.name || d.newDifficulty.difficultyId}・${countryName}`),
      el('p', 'meta', '世界選択画面で新しい切符を確認できます。'));
    panel.append(banner);
  }
  if (!d.debug) panel.append(autoBarEl());
  if (d.outcome === 'clear')
    panel.append(el('p', '', countryId === 'magic'
      ? '天才魔法少女との戦いを制し、魔法の国の冒険を終えました。また遊びに来てください。'
      : '少女は外の世界に興味を持ち、一緒に旅をすることになりました。また遊びに来てください。'));
  else if (d.outcome === 'lose' || d.outcome === 'draw')
    panel.append(el('p', '', '取得済みの報酬は保持したまま、境界駅へ帰還します。'));
  else if (d.outcome === 'retreat')
    panel.append(el('p', '', '取得済みの報酬は保持されます。'));
  if (d.result?.hp) panel.append(el('p', 'meta',
    `終了HP：あなた ${Math.max(d.result.hp[0], 0)} / ${d.result.maxHp?.[0] ?? '?'}・` +
    `${d.enemyName || '敵'} ${Math.max(d.result.hp[1], 0)} / ${d.result.maxHp?.[1] ?? '?'}`));
  if (!d.debug && run?.map?.kind === 'constellation') {
    // 通常クリア時は今回通った航路を発光させ、星座完成時は完成情報を出す
    const status = constellationStatus(profile, run.country || 'toy',
      run.difficulty || 'normal');
    const routeBox = el('div', 'result-constellation');
    routeBox.dataset.testid = 'result-constellation';
    const nodes = constellationNodes();
    const byId = new Map(nodes.map(n => [n.id, n]));
    const path = ['arrival', ...(run.visited || [])]
      .map(id => byId.get(id)).filter(Boolean);
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 1600 1250');
    svg.setAttribute('class', 'result-route-svg');
    for (const node of nodes) for (const linkId of node.links || []) {
      const t = byId.get(linkId); if (!t) continue;
      const line = document.createElementNS(svgNS, 'line');
      line.setAttribute('x1', node.x); line.setAttribute('y1', node.y);
      line.setAttribute('x2', t.x); line.setAttribute('y2', t.y);
      line.setAttribute('class', 'constellation-route');
      svg.append(line);
    }
    const poly = document.createElementNS(svgNS, 'polyline');
    poly.setAttribute('points', path.map(n => `${n.x},${n.y}`).join(' '));
    poly.setAttribute('class',
      `result-route-glow${d.outcome === 'clear' ? ' cleared' : ''}`);
    poly.dataset.testid = 'result-route-glow';
    svg.append(poly);
    routeBox.append(svg);
    routeBox.append(el('p', 'meta',
      `⭐ 星座収集 ${status.count}/${status.total}（${Math.round(status.rate * 100)}%）`));
    if (pendingConstellationComplete) {
      const done = el('p', 'constellation-complete-text',
        `🌟 ${status.name} 完成！恒久収集100%（完成報酬は未確定のため仮表示）`);
      done.dataset.testid = 'constellation-complete';
      routeBox.append(done);
    }
    panel.append(routeBox);
  }
  if (!d.debug) {
    const gains = gainsSummary();
    if (gains.length) {
      panel.append(el('h3', '', '今回の獲得物'));
      const ul = el('ul', 'gains');
      for (const g of gains) ul.append(el('li', '', g));
      panel.append(ul);
    }
  }
  if (d.saveFailed) panel.append(el('p', 'meta warn',
    '結果の保存に失敗しています。結果は保持されています。' +
    '下のボタンで保存を再試行してから進んでください。'));
  const ops = el('div', 'leader-row');
  if (d.tutorial) {
    panel.append(el('p', '', d.outcome === 'win'
      ? '報酬の保存を再試行してください。'
      : '消費・ペナルティはありません。再挑戦できます。'));
    if (d.outcome !== 'win')
      ops.append(btn('再挑戦する', 'tutorial-retry', () => {
        resultData = null; beginTutorialBattle();
      }, 'primary big'));
  } else if (d.debug) {
    ops.append(btn('同じ敵と再戦', 'debug-rematch', () => {
      const ctx = battleCtx;
      startDebugBattle(ctx?.enemy?._id, Number($('#debug-seed')?.value || 1) + 1);
    }, 'primary'));
    ops.append(btn('境界駅へ戻る', 'return-station', () => { screen = 'station'; render(); }));
  } else {
    const dep = retryDeparture();
    const modeLabel = dep.controlMode === 'auto' ? 'オート' : '手動';
    ops.append(guardOnce(btn('境界駅へ戻る', 'return-station', null, 'primary big'),
      () => doReturn(false)));
    const retryBtn = guardOnce(
      btn(`再挑戦する（${modeLabel}）`, 'retry', null), () => doReturn(true));
    retryBtn.dataset.controlMode = dep.controlMode;
    ops.append(retryBtn);
    if (retryConfirm) {
      const box = el('div', 'retry-confirm');
      box.dataset.testid = 'retry-confirm';
      box.append(el('p', '',
        '前回の攻略条件をそのまま使えません：' +
        retryConfirm.reasons.join('／')));
      box.append(el('p', 'meta',
        `現在のリーダー・デッキで${modeLabel}のまま再挑戦しますか？`));
      const row = el('div', 'leader-row');
      row.append(btn('現在の設定で再挑戦', 'retry-confirm-yes', () => {
        const c = retryConfirm; retryConfirm = null;
        doReturn(true, { fallback: true, departure: c.departure });
      }, 'primary'));
      row.append(btn('やめる', 'retry-confirm-no', () => {
        retryConfirm = null; render();
      }, 'small'));
      box.append(row);
      panel.append(box);
    }
  }
  panel.append(ops);
  root.append(panel);
}
function finishReturnSafe() {
  if (!run || returnedFlag) return;
  try {
    const ret = callByParams(finishReturn,
      bag({ result: resultData }), [run, profile]);
    adoptReturn(ret);
    if (ret && typeof ret === 'object' && !ret.profile && !ret.run &&
        (ret.gold !== undefined || ret.unlockedCards !== undefined)) profile = ret;
  } catch { /* 既に帰還処理済みの場合などは無視して駅へ戻す */ }
  returnedFlag = true;
}
// Phase 06.5 再挑戦: 開始時に記録した攻略条件を引き継ぐ。
// 途中切替（最終ボスのみ手動等）では開始時の方法が復元される。
let retryConfirm = null;
function retryDeparture() {
  const d = lastDepartureOf(profile);
  if (d) return d;
  // 旧セーブ等で記録がない場合は開始時方式から推定する
  return {
    controlMode: run?.control?.startedAuto ? 'auto' : 'manual',
    country: run?.country || routeCountry,
    difficulty: run?.difficulty || routeDifficulty,
    leaderId: run?.leaderId || profLeaderId(),
    deckId: run?.growthSnapshot?.deckId || null,
    settings: normalizeAutoSettings(profile?.auto?.settings || {}),
  };
}
function departureUnavailableReasons(d) {
  const reasons = [];
  if (!profile.unlockedLeaders?.includes(d.leaderId))
    reasons.push('前回のリーダーが使用できません');
  if (d.deckId) {
    const deck = getSavedDeck(profile, d.deckId);
    if (!deck || deck.leaderId !== d.leaderId)
      reasons.push('前回の使用デッキがありません');
  }
  if (!COUNTRIES.some(c => c.countryId === d.country && countryDepartable(c)) ||
      !DIFFICULTIES.some(x => x.difficultyId === d.difficulty && x.playable))
    reasons.push('前回の国・難易度へ出発できません');
  if (d.controlMode === 'auto' &&
      !autoUnlockStatus(profile, d.country, d.difficulty).unlocked)
    reasons.push('オート攻略が未解放です');
  return reasons;
}
function doReturn(retry, opts = {}) {
  const dep = opts.departure || retryDeparture();
  if (retry && !opts.fallback) {
    const reasons = departureUnavailableReasons(dep);
    if (reasons.length) {
      // 確認画面を表示し、帰還確定はまだ行わない
      retryConfirm = { departure: dep, reasons };
      render();
      return;
    }
  }
  retryConfirm = null;
  // Phase 06.7.1 P0: 保存成功前に冒険データを破棄しない。
  // 失敗時は退避状態へ復元し、結果画面で再試行できる。
  const snap = { profile: structuredClone(profile),
    run: run ? structuredClone(run) : null, resultData, returnedFlag };
  const restoreSnap = () => { profile = snap.profile; run = snap.run;
    resultData = snap.resultData; returnedFlag = snap.returnedFlag; };
  finishReturnSafe();
  run = null; resultData = null; deckEdit = null;
  pendingConstellationComplete = null; pendingStarFx = null;
  cancelAutoTimer();
  autoSession = null;
  restoreManualFx();
  if (!retry) {
    // 攻略条件は profile.auto.lastDeparture に保存済み。
    // 次回出発画面の初期設定として復元し、冒険は自動再開しない。
    restoreLastDepartureToWorld();
    if (!saveCheckpoint('帰還')) {
      restoreSnap();
      pendingSaveFailure = { reason: '帰還',
        continuation: () => doReturn(false), conflict: !!saveConflictFlag };
      render(); return;
    }
    screen = 'station';
    notice = '境界駅に戻りました。HPは全回復しています。';
    render();
    return;
  }
  // 再挑戦は新しい冒険として開始（前回の状態・報酬確定は引き継がない）
  const leaderId = opts.fallback ? profLeaderId() : dep.leaderId;
  const country = COUNTRIES.some(c => c.countryId === dep.country && countryDepartable(c))
    ? dep.country : routeCountry;
  const difficulty = DIFFICULTIES.some(
    x => x.difficultyId === dep.difficulty && x.playable)
    ? dep.difficulty : routeDifficulty;
  const mode = dep.controlMode === 'auto' &&
      autoUnlockStatus(profile, country, difficulty).unlocked
    ? 'auto' : 'manual';
  try {
    if (leaderId !== profLeaderId()) selectProfileLeader(profile, leaderId);
    if (!opts.fallback && dep.deckId) selectSavedDeck(profile, dep.deckId);
  } catch (e) {
    if (!saveCheckpoint('帰還')) {
      restoreSnap();
      pendingSaveFailure = { reason: '帰還',
        continuation: () => doReturn(false), conflict: !!saveConflictFlag };
      render(); return;
    }
    screen = 'station';
    notice = `再挑戦の準備ができませんでした：${e.message}`;
    render();
    return;
  }
  routeCountry = country; routeDifficulty = difficulty;
  selectedWorldId = country;
  if (!saveCheckpoint('帰還')) {
    // 保存成功前に新しい冒険を生成しない
    restoreSnap();
    pendingSaveFailure = { reason: '帰還',
      continuation: () => doReturn(true, opts), conflict: !!saveConflictFlag };
    render(); return;
  }
  if (mode === 'auto') {
    profile.auto.settings = normalizeAutoSettings(dep.settings);
    const session = ensureAutoSession(true);
    session.settings = normalizeAutoSettings(dep.settings);
    session.total = session.settings.runCount;
    session.current = 1; session.results = [];
    session.paused = false; session.stopped = false;
    session.leaderId = leaderId;
    session.lawId = selectedDeckLawId(profile, leaderId);
    session.country = country; session.difficulty = difficulty;
    session.seedBase = Math.floor(Math.random() * 2 ** 31);
    departNow(`${session.seedBase}:0`, {
      controlMode: 'auto', autoSettings: session.settings,
      leaderId, lawId: session.lawId, country, difficulty,
    });
    if (run?.control?.mode === 'auto') scheduleAutoStep(0);
    else autoSession = null;
  } else {
    departNow(null, { controlMode: 'manual', leaderId, country, difficulty });
  }
}
function doRetreat() {
  let ret = null;
  try {
    ret = callByParams(retreat, bag({ result: { winner: 'retreat' } }), [run, profile]);
    adoptReturn(ret);
  } catch (e) {
    notice = `撤退できません：${e.message}`; renderMessage(); return;
  }
  const saved = saveCheckpoint('撤退');
  trackRunEnd('abandon');
  showResultScreen({ outcome: 'retreat', saveFailed: !saved });
}

// ---------- デバッグ（通常プレイと分離） ----------
function startDebugBattle(enemyId, seed) {
  const enemy = enemyById(enemyId);
  let config = { seed, enemyId };
  if (enemy) {
    const myLeader = leaderEntries().find(l => l._id === profLeaderId()) || leaderEntries()[0];
    config = { seed, boss: enemy.boss ?? null,
      enemyAbility: enemy.ability
        ? { abilityId: enemy.ability.abilityId, side: 1 } : null,
      enemyAwakening: enemy.awakening
        ? { awakeningId: enemy.awakening.awakeningId, side: 1 } : null,
      enemyCircle: enemy.initialCircle
        ? { circleId: enemy.initialCircle, side: 1, level: 1 } : null,
      decks: [profDeck(), enemy.deck],
      deckLevels: [profDeck().map(id => profCardLevel(id)),
                   [...(enemy.deckLevels ?? enemy.deck.map(() => 1))]],
      leaders: [myLeader, { leaderId: enemy.leaderId || enemy._id, name: enemy.name,
        maxHp: enemy.maxHp,
        passive: enemy.leaderPassive ? { ...enemy.leaderPassive } : null,
        ...(enemy.awakenedLeaderPassive
          ? { awakenedPassive: { ...enemy.awakenedLeaderPassive } } : {}),
        ...(enemy.formName ? { formName: enemy.formName } : {}),
        active: enemy.leaderSkill ? { ...enemy.leaderSkill } : null,
        ...(enemy.awakenedLeaderSkill
          ? { awakenedActive: { ...enemy.awakenedLeaderSkill } } : {}),
        ...(enemy.bloodCrystal
          ? { bloodCrystal: { ...enemy.bloodCrystal } } : {}),
        enemyKind: enemy.kind,
        ...(enemy.countryId ? { countryId: enemy.countryId } : {}) }],
      dayNight: enemy.countryId === 'moonshadow',
      fusionSide: enemy.countryId === 'toy' ? 1 : null,
      maxHp: [myLeader.maxHp, enemy.maxHp] };
  }
  const style = enemy?.aiStyle ?? enemy?.style;
  try { beginBattle(config, { node: null, enemy, style, debug: true }); }
  catch {
    try { beginBattle({ seed }, { node: null, enemy, style, debug: true }); }
    catch (e) { notice = `デバッグ戦闘を開始できません：${e.message}`; renderMessage(); }
  }
}
function applyScenario(name) {
  // 局面テスト用（デバッグ戦闘内でのみ）
  if (!battle || !battleCtx?.debug) return;
  try {
    if (battle.phase === 'mulligan') battle.apply({ type: 'mulligan', indices: [] });
    const mk = (cardId, over = {}) => {
      const c = safeCard(cardId);
      return { uid: battle.nextUid++, cardId, atk: c?.atk ?? 1, hp: c?.hp ?? 1,
        maxHp: c?.hp ?? 1, keywords: [...(c?.keywords || [])],
        attacked: false, summonedTurn: 0, ...over };
    };
    if (name === 'win') { battle.hp[1] = 2; battle.hand[0] = ['neu_u04', 'neu_s01']; battle.mana[0] = 8; battle.maxMana[0] = 8; }
    if (name === 'boss-awakening') {
      // 最終ボス覚醒検証（テスト局面）: HP18のボスを攻撃してHP16で予約→
      // ターン終了で覚醒（クマ3体＋全体+1/+2）を確認する
      battle.hp[1] = 18;
      battle.board[0] = [mk('neu_u01'), mk('neu_u02')];
      battle.board[1] = [mk('toy_u01')];
      battle.hand[0] = ['neu_u01', 'neu_s04'];
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name === 'boss-defeat') {
      // 最終ボス敗北演出検証（テスト局面）
      battle.hp[1] = 2;
      battle.board[0] = [mk('neu_u01')];
      battle.board[1] = [mk('toy_u01')];
      battle.hand[0] = ['neu_s04'];
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name === 'fusion') {
      // Phase 04.2 人形合成検証: 敵盤面5体（小型人形2体含む）で
      // プレイヤーがターン終了すると合成→4体＋合体人形が出現する
      const doll = () => mk('toy_t01', { token: true, deckOrigin: false, generated: true, level: 1 });
      battle.board[1] = [mk('toy_u01'), doll(), mk('toy_u02'), doll(), mk('toy_u03')];
      battle.board[0] = [mk('toy_u02')];
      battle.hand[0] = ['neu_u01']; battle.hand[1] = []; battle.deck[1] = [];
      battle.mana[0] = 3; battle.maxMana[0] = 3;
    }
    if (name === 'guard-ai') {
      // Phase 04.2 敵AI防壁攻撃検証: 2/1+1/1 で防壁1/3を集中攻撃する局面
      battle.board[1] = [mk('toy_u01'),
        mk('toy_t01', { token: true, deckOrigin: false, generated: true, level: 1 })];
      battle.board[0] = [mk('toy_u02')];
      battle.hand[0] = ['neu_u01']; battle.hand[1] = [];
      battle.mana[0] = 3; battle.maxMana[0] = 3;
    }
    if (name === 'puppet-director' || name === 'puppet-director-early') {
      // Phase 08検証局面: 演出家の登場時永続付与（5体以上／5体未満）
      battle.destroyedCount[0] = name === 'puppet-director' ? 5 : 4;
      battle.board[0] = []; battle.board[1] = [mk('neu_u02')];
      battle.hand[0] = ['toy_u15', 'neu_u01'];
      battle.handCardLevels[0] = [1, 1];
      battle.handGenerated[0] = [false, false];
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name === 'phase10-limited') {
      // Phase 10検証局面: 限定7種を手札に、累計破壊10・敵防壁あり
      battle.destroyedCount[0] = 10;
      battle.leaderAuras = [[], []];
      battle.board[0] = [mk('neu_u01')];
      battle.board[1] = [mk('toy_u02'), mk('neu_u02')];
      battle.hand[0] = ['toy_s10', 'toy_u18', 'toy_u19', 'toy_u20',
        'toy_u21', 'toy_u22', 'toy_s11'];
      battle.handCardLevels[0] = battle.hand[0].map(() => 1);
      battle.handGenerated[0] = battle.hand[0].map(() => false);
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name === 'phase12-sr') {
      // Phase 12検証局面: 無属性限定SR6種を手札に、味方1・敵2
      battle.leaderAuras = [[], []];
      battle.pendingChoice = null;
      battle.destroyedCount = [0, 0]; battle.destroyedDeckCount = [0, 0];
      battle.board[0] = [mk('neu_l03')];
      battle.board[1] = [mk('neu_u02'), mk('neu_u06')];
      battle.hand[0] = ['neu_l01', 'neu_l02', 'neu_l03', 'neu_l04',
        'neu_l05', 'neu_l06'];
      battle.handCardLevels[0] = battle.hand[0].map(() => 1);
      battle.handGenerated[0] = battle.hand[0].map(() => false);
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name === 'phase12-ur') {
      // Phase 12検証局面: 無属性限定UR6種を手札に
      battle.leaderAuras = [[], []];
      battle.pendingChoice = null;
      battle.destroyedCount = [0, 0]; battle.destroyedDeckCount = [0, 0];
      battle.board[0] = [mk('neu_u01')];
      battle.board[1] = [mk('neu_u04'), mk('neu_u02')];
      battle.hand[0] = ['neu_l07', 'neu_l08', 'neu_l09', 'neu_l10',
        'neu_l11', 'neu_l12'];
      battle.handCardLevels[0] = battle.hand[0].map(() => 1);
      battle.handGenerated[0] = battle.hand[0].map(() => false);
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name === 'phase122-standees') {
      // Phase 12.2検証局面: 立ち絵7種を最大盤面5対5に配置
      battle.leaderAuras = [[], []];
      battle.pendingChoice = null;
      battle.destroyedCount = [0, 0]; battle.destroyedDeckCount = [0, 0];
      battle.board[0] = ['neu_l03', 'neu_l04', 'neu_l05', 'neu_l07', 'neu_l09']
        .map(id => mk(id));
      battle.board[1] = ['neu_l11', 'neu_l12', 'neu_l04', 'neu_l03', 'neu_l09']
        .map(id => mk(id));
      battle.hand[0] = ['neu_l04', 'neu_l12'];
      battle.handCardLevels[0] = [1, 1];
      battle.handGenerated[0] = [false, false];
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name === 'phase123-standees') {
      // Phase 12.3検証局面: おもちゃ限定立ち絵5種を最大盤面5対5に配置
      battle.leaderAuras = [[], []];
      battle.pendingChoice = null;
      battle.destroyedCount = [0, 0]; battle.destroyedDeckCount = [0, 0];
      battle.board[0] = ['toy_u18', 'toy_u19', 'toy_u20', 'toy_u21', 'toy_u22']
        .map(id => mk(id));
      battle.board[1] = ['toy_u22', 'toy_u21', 'toy_u20', 'toy_u19', 'toy_u18']
        .map(id => mk(id));
      battle.hand[0] = ['toy_u18', 'toy_u22'];
      battle.handCardLevels[0] = [1, 1];
      battle.handGenerated[0] = [false, false];
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name === 'phase20-standees-a' || name === 'phase20-standees-b') {
      // Phase 20検証局面: 魔法フォロワー立ち絵20種を2局面の最大盤面5対5に配置
      battle.leaderAuras = [[], []];
      battle.pendingChoice = null;
      battle.destroyedCount = [0, 0]; battle.destroyedDeckCount = [0, 0];
      const ally = name.endsWith('-a')
        ? ['mgc_n01', 'mgc_n02', 'mgc_n03', 'mgc_n04', 'mgc_r01']
        : ['mgc_sr02', 'mgc_sr03', 'mgc_sr05', 'mgc_sr06', 'mgc_sr07'];
      const enemy = name.endsWith('-a')
        ? ['mgc_r02', 'mgc_r03', 'mgc_r04', 'mgc_r05', 'mgc_sr01']
        : ['mgc_ur01', 'mgc_ur03', 'mgc_t02', 'mgc_t03', 'mgc_t04'];
      battle.board[0] = ally.map(id => mk(id));
      battle.board[1] = enemy.map(id => mk(id));
      battle.hand[0] = ['mgc_n01', 'mgc_ur01'];
      battle.handCardLevels[0] = [1, 1];
      battle.handGenerated[0] = [false, false];
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name === 'lose') { battle.hp[0] = 2; battle.board[1] = [mk('neu_u02')]; battle.hand[0] = ['neu_u01']; }
    if (name === 'full') {
      // 最大盤面・最大手札の表示検証用（テスト局面）
      battle.board[0] = [mk('neu_u06'), mk('toy_u02'), mk('neu_u02'), mk('toy_u03'), mk('toy_t01')];
      battle.board[1] = [mk('neu_u07'), mk('toy_u06'), mk('neu_u01'), mk('toy_t02'), mk('neu_u04')];
      battle.hand[0] = ['neu_u01', 'neu_u03', 'neu_s01', 'neu_u04', 'toy_s01', 'neu_s03', 'toy_u04', 'neu_s05'];
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name === 'cardfull') {
      // カードUI最大配置検証（テスト局面）: 採用7種＋未制作フォールバック1枚
      battle.board[0] = [mk('neu_u06'), mk('toy_u02'), mk('neu_u02'), mk('toy_u03'), mk('toy_t01')];
      battle.board[1] = [mk('neu_u07'), mk('toy_u06'), mk('neu_u01'), mk('toy_t02'), mk('neu_u04')];
      battle.hand[0] = ['neu_u01', 'toy_u04', 'toy_u06', 'toy_u07', 'neu_s04', 'toy_s02', 'toy_s03', 'neu_u03'];
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name === 'neutral6') {
      // 無属性6種の盤面立ち絵・最大配置検証（テスト局面）
      battle.board[0] = [mk('neu_u04'), mk('neu_u07'), mk('neu_u02'), mk('neu_u06'), mk('neu_u03')];
      battle.board[1] = [mk('neu_u05'), mk('neu_u06'), mk('neu_u04'), mk('neu_u07'), mk('neu_u02')];
      battle.hand[0] = ['neu_u02', 'neu_u03', 'neu_u04', 'neu_u05', 'neu_u06', 'neu_u07', 'neu_u01', 'neu_s04'];
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name === 'neutral6summon') {
      // 無属性6種の召喚実体化・防壁発光検証（テスト局面）
      battle.board[0] = [mk('neu_u02')];
      battle.board[1] = [mk('neu_u06')];
      battle.hand[0] = ['neu_u06', 'neu_u07', 'neu_u04'];
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name.startsWith('hand')) {
      const counts = { hand0: 0, hand1: 1, hand4: 4, hand8: 8 };
      const adopted = ['neu_u01', 'toy_u04', 'toy_u06', 'toy_u07', 'neu_s04', 'toy_s02', 'toy_s03', 'neu_u03'];
      battle.hand[0] = adopted.slice(0, counts[name] ?? 0);
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    if (name === 'cardactions') {
      // 召喚・対象選択・墓地再召喚・全体強化の操作検証（テスト局面）
      battle.board[0] = [mk('neu_u02')];
      battle.board[1] = [mk('neu_u06'), mk('neu_u02')];
      battle.hand[0] = ['neu_u01', 'toy_u04', 'neu_s04', 'toy_s02', 'toy_s03', 'neu_s01'];
      battle.mana[0] = 8; battle.maxMana[0] = 8;
      battle.hp[0] = Math.min(battle.maxHp[0], battle.hp[0] - 4);
      if (Array.isArray(battle.graveyardInstances?.[0])) {
        battle.graveyardInstances[0] = [
          { uid: battle.nextUid++, cardId: 'neu_u01', order: battle.nextGraveOrder++ },
          { uid: battle.nextUid++, cardId: 'toy_u03', order: battle.nextGraveOrder++ },
        ];
      }
      if (Array.isArray(battle.graveyard?.[0])) battle.graveyard[0] = ['neu_u01', 'toy_u03'];
    }
    if (name === 'carddeath') {
      // 破壊時効果検証（テスト局面）: ぜんまい人形が相打ちで小型人形を残す
      battle.board[0] = [mk('toy_u03')];
      battle.board[1] = [mk('neu_u02')];
      battle.hand[0] = ['neu_u01'];
      battle.mana[0] = 8; battle.maxMana[0] = 8;
    }
    // 演出検証局面（デバッグ戦闘内のみ。通常プレイへは出ない）
    if (name.startsWith('anim-')) {
      battle.mana[0] = 16; battle.maxMana[0] = 8;
      battle.board[0] = []; battle.board[1] = []; battle.hand[0] = [];
      if (name === 'anim-paper') {
        battle.board[0] = [mk('neu_u01')];
        battle.board[1] = [mk('neu_u02')];
      } else if (name === 'anim-drum') {
        battle.board[0] = [mk('neu_u02'), mk('neu_u06')];
        battle.hand[0] = ['toy_u04'];
      } else if (name === 'anim-knight') {
        battle.board[0] = [mk('neu_u02')];
        battle.hand[0] = ['toy_u06'];
      } else if (name === 'anim-knight-buff') {
        battle.board[0] = [mk('toy_u06'), mk('toy_u03')];
        battle.board[1] = [mk('neu_u02')];
      } else if (name === 'anim-king') {
        battle.destroyedCount[0] = 4;
        battle.board[0] = [mk('neu_u02')];
        battle.hand[0] = ['toy_u07', 'toy_u07'];
      } else if (name === 'anim-king-death') {
        battle.board[0] = [mk('toy_u07', { hp: 1 })];
        battle.board[1] = [mk('neu_u02')];
      } else if (name === 'anim-heal') {
        battle.hp[0] = Math.max(1, battle.maxHp[0] - 4);
        battle.hand[0] = ['neu_s04'];
      } else if (name === 'anim-repair' || name === 'anim-night' ||
                 name === 'anim-repair-fizzle') {
        battle.board[0] = [mk('neu_u02')];
        const grave = name === 'anim-repair' ? ['neu_u01']
          : name === 'anim-night' ? ['neu_u01', 'toy_u03', 'neu_u06'] : [];
        if (Array.isArray(battle.graveyardInstances?.[0]))
          battle.graveyardInstances[0] = grave.map(cardId =>
            ({ uid: battle.nextUid++, cardId, order: battle.nextGraveOrder++ }));
        if (Array.isArray(battle.graveyard?.[0])) battle.graveyard[0] = [...grave];
        battle.hand[0] = [name === 'anim-night' ? 'toy_s03' : 'toy_s02'];
      }
    }
    if (name === 'spell5' || name === 'spellmax') {
      // 無属性スペル5種の使用演出・最大配置検証（テスト局面）
      battle.board[0] = name === 'spellmax'
        ? [mk('neu_u04'), mk('neu_u07'), mk('neu_u02'), mk('neu_u06'), mk('neu_u03')]
        : [mk('neu_u02'), mk('neu_u06')];
      battle.board[1] = name === 'spellmax'
        ? [mk('neu_u05'), mk('neu_u06'), mk('neu_u04'), mk('neu_u07'), mk('neu_u02')]
        : [mk('neu_u06'), mk('neu_u02'), mk('neu_u03')];
      battle.hand[0] = name === 'spellmax'
        ? ['neu_s01', 'neu_s02', 'neu_s03', 'neu_s05', 'neu_s06', 'neu_u01', 'neu_s04', 'toy_s02']
        : ['neu_s01', 'neu_s02', 'neu_s03', 'neu_s05', 'neu_s06'];
      battle.mana[0] = 16; battle.maxMana[0] = 8;
    }
    if (name === 'toy4' || name === 'toy4actions') {
      // おもちゃの国4種の立ち絵・最大配置・実操作検証（テスト局面）
      battle.board[0] = name === 'toy4'
        ? [mk('toy_u03'), mk('toy_u02'), mk('toy_u01'), mk('neu_u06'), mk('toy_t02')]
        : [mk('neu_u02')];
      battle.board[1] = name === 'toy4'
        ? [mk('toy_u01'), mk('toy_u03'), mk('toy_u02'), mk('neu_u07'), mk('toy_t01')]
        : [mk('neu_u02')];
      battle.hand[0] = name === 'toy4'
        ? ['toy_u01', 'toy_u02', 'toy_u03', 'toy_s01', 'neu_u01', 'neu_s04', 'toy_u04', 'neu_s01']
        : ['toy_u01', 'toy_u02', 'toy_u03', 'toy_s01'];
      battle.mana[0] = 16; battle.maxMana[0] = 8;
    }
    if (name === 'craftsman' || name === 'craftsman-actions') {
      // 玩具職人・守護者の立ち絵・最大配置・実操作検証（テスト局面）
      battle.board[0] = name === 'craftsman'
        ? [mk('toy_u08'), mk('toy_u03'), mk('toy_u05'), mk('neu_u06'), mk('toy_t02')]
        : [mk('neu_u02'), mk('neu_u06')];
      battle.board[1] = name === 'craftsman'
        ? [mk('toy_u05'), mk('neu_u07'), mk('toy_u08'), mk('toy_t01'), mk('neu_u04')]
        : [mk('neu_u02', { atk: 6, hp: 6, maxHp: 6 })];
      battle.hand[0] = name === 'craftsman'
        ? ['toy_u05', 'toy_u08', 'toy_u01', 'neu_s04', 'toy_u04', 'neu_s01', 'toy_s01', 'neu_u03']
        : ['toy_u05', 'toy_u08'];
      battle.mana[0] = 16; battle.maxMana[0] = 8;
    }
    if (name === 'mageknight' || name === 'mageknight-actions') {
      // 旅の魔法使い・星灯の騎士・玩具の王の立ち絵・最大配置・実操作検証（テスト局面）
      battle.board[0] = name === 'mageknight'
        ? [mk('neu_u09'), mk('toy_u03'), mk('neu_u08'), mk('toy_u07'), mk('toy_t02')]
        : [mk('neu_u02'), mk('neu_u06')];
      battle.board[1] = name === 'mageknight'
        ? [mk('neu_u08'), mk('neu_u07'), mk('neu_u09'), mk('toy_t01'), mk('neu_u04')]
        : [mk('neu_u02', { atk: 6, hp: 6, maxHp: 6 })];
      battle.hand[0] = name === 'mageknight'
        ? ['neu_u08', 'neu_u09', 'toy_u07', 'neu_s04', 'toy_u04', 'neu_s01', 'toy_s01', 'neu_u03']
        : ['neu_u08', 'neu_u09', 'toy_u07'];
      battle.hp[0] = Math.max(1, battle.maxHp[0] - 5);
      battle.destroyedCount[0] = 4;
      battle.mana[0] = 16; battle.maxMana[0] = 8;
    }
    if (name === 'standees' || name === 'standees-actions') {
      // 紙片の兵士・鼓笛隊・からくり騎士・小型人形の立ち絵・最大配置・実操作検証（テスト局面）
      battle.board[0] = name === 'standees'
        ? [mk('toy_u06'), mk('toy_t01'), mk('neu_u01'), mk('toy_u04'), mk('toy_t02')]
        : [mk('neu_u02')];
      battle.board[1] = name === 'standees'
        ? [mk('neu_u01'), mk('neu_u07'), mk('toy_u06'), mk('toy_t01'), mk('toy_u04')]
        : [mk('neu_u02', { atk: 6, hp: 6, maxHp: 6 })];
      battle.hand[0] = name === 'standees'
        ? ['neu_u01', 'toy_u04', 'toy_u06', 'toy_s01', 'neu_s04', 'neu_s01', 'toy_u03', 'neu_u03']
        : ['neu_u01', 'toy_u04', 'toy_u06', 'toy_s01'];
      battle.mana[0] = 16; battle.maxMana[0] = 8;
    }
    if (name === 'beta02') {
      // Beta 0.2検証局面（デバッグ戦闘内のみ）: 身代わり2段階・合成2体・
      // 変身・墓地選択・生成・累計破壊表示を1画面で実操作確認する。
      const doll = () => mk('toy_t01', { token: true, deckOrigin: false, generated: true, level: 1 });
      battle.board[0] = [doll(), doll(), mk('toy_u09')];
      battle.board[1] = [mk('toy_u07'), mk('neu_u02')];
      battle.hand[0] = ['toy_s05', 'toy_s07', 'toy_u17', 'neu_s08', 'toy_s09'];
      battle.handCardLevels[0] = battle.hand[0].map(() => 1);
      battle.handGenerated[0] = battle.hand[0].map(() => false);
      battle.graveyard[0] = ['neu_u01', 'neu_u02'];
      battle.graveyardInstances[0] = battle.graveyard[0].map(cardId =>
        ({ uid: battle.nextUid++, cardId, order: battle.nextGraveOrder++, level: 1, generated: false }));
      battle.destroyedCount = [4, 1];
      battle.turnStats = [{ summons: 0, spells: 0 }, { summons: 0, spells: 0 }];
      battle.mana[0] = 16; battle.maxMana[0] = 8;
    }
    if (name === 'beta022' || name === 'beta022b') {
      // Beta 0.2.2 立ち絵14種の盤面表示・最大配置検証（テスト局面）。
      // beta022: おもちゃ10種、beta022b: 無属性4種を両陣営＋横幅最大級。
      // 手札8枚にはBeta 0.2.3でカード絵登録した4種を含め、表示も確認する
      const tok = id => mk(id, { token: true, deckOrigin: false, generated: true, level: 1 });
      if (name === 'beta022') {
        battle.board[0] = [mk('toy_u09'), mk('toy_u10'), mk('toy_u11'), mk('toy_u12'), mk('toy_u13')];
        battle.board[1] = [mk('toy_u14'), mk('toy_u17'), mk('toy_u15'), mk('toy_u16'), tok('toy_t04')];
      } else {
        battle.board[0] = [mk('neu_u10'), mk('neu_u11'), mk('neu_u12'), mk('neu_u13'), mk('toy_u16')];
        battle.board[1] = [mk('neu_u13'), mk('neu_u12'), mk('neu_u11'), mk('neu_u10'), tok('toy_t04')];
      }
      battle.hand[0] = ['toy_u09', 'toy_u10', 'toy_u11', 'toy_u12',
        'toy_u13', 'toy_u17', 'neu_u13', 'toy_s05'];
      battle.handCardLevels[0] = battle.hand[0].map(() => 1);
      battle.handGenerated[0] = battle.hand[0].map(() => false);
      battle.mana[0] = 16; battle.maxMana[0] = 8;
    }
    if (name === 'mid') {
      battle.board[0] = [mk('neu_u06'), mk('neu_u02', { hp: 1 })];
      battle.board[1] = [mk('neu_u07'), mk('neu_u01')];
      battle.hand[0] = ['neu_u03', 'neu_s01', 'neu_s03', 'neu_u04'];
      battle.mana[0] = 5; battle.maxMana[0] = 5;
    }
    logSeen = battle.publicEvents?.length || 0;
    fxSeen = battle.publicEvents?.length || 0;
    selection = null; render();
  } catch (e) { notice = `局面を適用できません：${e.message}`; renderMessage(); }
}
function debugPanelEl() {
  const panel = el('section', 'panel debug-panel');
  panel.dataset.testid = 'debug-panel';
  panel.append(el('h3', '', '🛠 デバッグ（通常プレイとは分離）'));
  const row = el('div', 'leader-row');
  const seedLabel = el('label', '', '固定シード ');
  const seedInput = document.createElement('input');
  seedInput.type = 'number'; seedInput.id = 'debug-seed'; seedInput.value = params.get('seed') || 1;
  seedInput.dataset.testid = 'debug-seed';
  seedLabel.append(seedInput);
  const enemyLabel = el('label', '', '敵 ');
  const enemySelect = document.createElement('select');
  enemySelect.id = 'debug-enemy'; enemySelect.dataset.testid = 'debug-enemy';
  for (const e of toEntries(ALL_ENEMIES)) {
    const o = document.createElement('option');
    o.value = e._id; o.textContent = e.name || e._id;
    enemySelect.append(o);
  }
  if (!enemySelect.options.length) {
    const o = document.createElement('option');
    o.value = ''; o.textContent = '（敵マスター未着）';
    enemySelect.append(o);
  }
  enemyLabel.append(enemySelect);
  row.append(seedLabel, enemyLabel,
    btn('単独戦闘を開始', 'debug-start-battle',
      () => startDebugBattle(enemySelect.value || null, Number(seedInput.value || 1))),
    btn('固定シードで出発', 'debug-depart', () => depart(Number(seedInput.value || 1))),
  );
  panel.append(row);
  const crow = el('div', 'leader-row');
  crow.append(el('span', 'meta', 'カードUI検証：'),
    btn('採用7枚グリッド', 'debug-card-grid', () => { screen = 'cardgrid'; render(); }));
  panel.append(crow);
  if (screen === 'battle' && battleCtx?.debug) {
    const srow = el('div', 'leader-row');
    srow.append(el('span', 'meta', '局面テスト：'),
      btn('演出家・破壊5', 'debug-scenario-puppet-director', () => applyScenario('puppet-director')),
      btn('演出家・破壊4', 'debug-scenario-puppet-director-early', () => applyScenario('puppet-director-early')),
      btn('限定7種・破壊10', 'debug-scenario-phase10-limited', () => applyScenario('phase10-limited')),
      btn('無属性限定SR6種', 'debug-scenario-phase12-sr', () => applyScenario('phase12-sr')),
      btn('無属性限定UR6種', 'debug-scenario-phase12-ur', () => applyScenario('phase12-ur')),
      btn('限定立ち絵7種最大', 'debug-scenario-phase122-standees', () => applyScenario('phase122-standees')),
      btn('おもちゃ立ち絵5種最大', 'debug-scenario-phase123-standees', () => applyScenario('phase123-standees')),
      btn('魔法立ち絵20種最大A', 'debug-scenario-phase20-standees-a', () => applyScenario('phase20-standees-a')),
      btn('魔法立ち絵20種最大B', 'debug-scenario-phase20-standees-b', () => applyScenario('phase20-standees-b')),
      btn('勝利直前', 'debug-scenario-win', () => applyScenario('win')),
      btn('敗北直前', 'debug-scenario-lose', () => applyScenario('lose')),
      btn('中盤局面', 'debug-scenario-mid', () => applyScenario('mid')),
      btn('最大盤面', 'debug-scenario-full', () => applyScenario('full')),
      btn('カードUI最大', 'debug-scenario-cardfull', () => applyScenario('cardfull')),
      btn('無属性6種最大', 'debug-scenario-neutral6', () => applyScenario('neutral6')),
      btn('無属性6種召喚', 'debug-scenario-neutral6summon', () => applyScenario('neutral6summon')),
      btn('スペル5種', 'debug-scenario-spell5', () => applyScenario('spell5')),
      btn('スペル最大', 'debug-scenario-spellmax', () => applyScenario('spellmax')),
      btn('おもちゃ4種最大', 'debug-scenario-toy4', () => applyScenario('toy4')),
      btn('おもちゃ4種操作', 'debug-scenario-toy4actions', () => applyScenario('toy4actions')),
      btn('職人・守護者最大', 'debug-scenario-craftsman', () => applyScenario('craftsman')),
      btn('職人・守護者操作', 'debug-scenario-craftsman-actions', () => applyScenario('craftsman-actions')),
      btn('魔法使い・騎士・王最大', 'debug-scenario-mageknight', () => applyScenario('mageknight')),
      btn('魔法使い・騎士・王操作', 'debug-scenario-mageknight-actions', () => applyScenario('mageknight-actions')),
      btn('立ち絵4種最大', 'debug-scenario-standees', () => applyScenario('standees')),
      btn('立ち絵4種操作', 'debug-scenario-standees-actions', () => applyScenario('standees-actions')),
      btn('手札0', 'debug-scenario-hand0', () => applyScenario('hand0')),
      btn('手札1', 'debug-scenario-hand1', () => applyScenario('hand1')),
      btn('手札4', 'debug-scenario-hand4', () => applyScenario('hand4')),
      btn('手札8', 'debug-scenario-hand8', () => applyScenario('hand8')),
      btn('カード操作', 'debug-scenario-cardactions', () => applyScenario('cardactions')),
      btn('破壊時効果', 'debug-scenario-carddeath', () => applyScenario('carddeath')),
      btn('演出:紙兵', 'debug-scenario-anim-paper', () => applyScenario('anim-paper')),
      btn('演出:鼓笛隊', 'debug-scenario-anim-drum', () => applyScenario('anim-drum')),
      btn('演出:騎士召喚', 'debug-scenario-anim-knight', () => applyScenario('anim-knight')),
      btn('演出:騎士強化', 'debug-scenario-anim-knight-buff', () => applyScenario('anim-knight-buff')),
      btn('演出:王', 'debug-scenario-anim-king', () => applyScenario('anim-king')),
      btn('演出:王破壊', 'debug-scenario-anim-king-death', () => applyScenario('anim-king-death')),
      btn('演出:しおり', 'debug-scenario-anim-heal', () => applyScenario('anim-heal')),
      btn('演出:修理', 'debug-scenario-anim-repair', () => applyScenario('anim-repair')),
      btn('演出:修理不発', 'debug-scenario-anim-repair-fizzle', () => applyScenario('anim-repair-fizzle')),
      btn('演出:人形劇', 'debug-scenario-anim-night', () => applyScenario('anim-night')),
      btn('最終ボス覚醒', 'debug-scenario-boss-awakening', () => applyScenario('boss-awakening')),
      btn('最終ボス敗北', 'debug-scenario-boss-defeat', () => applyScenario('boss-defeat')),
      btn('人形合成', 'debug-scenario-fusion', () => applyScenario('fusion')),
      btn('Beta0.2戦略', 'debug-scenario-beta02', () => applyScenario('beta02')),
      btn('Beta0.2.2立ち絵おもちゃ', 'debug-scenario-beta022', () => applyScenario('beta022')),
      btn('Beta0.2.2立ち絵無属性', 'debug-scenario-beta022b', () => applyScenario('beta022b')),
      btn('敵AI防壁攻撃', 'debug-scenario-guard-ai', () => applyScenario('guard-ai')),
      btn('デバッグ戦闘を終了', 'debug-exit-battle', () => {
        stopEnemyLoop(); battleGeneration++; screen = 'station'; render();
      }));
    panel.append(srow);
  }
  return panel;
}

// ---------- 画面遷移・初期化 ----------
function saveFailureDialogEl() {
  const overlay = el('div', 'save-failure-overlay');
  const panel = el('section', 'panel save-failure-dialog');
  panel.dataset.testid = 'save-failure-dialog';
  panel.append(el('h3', '', 'セーブに失敗しました'));
  panel.append(el('p', '', pendingSaveFailure?.conflict
    ? '別のタブでセーブが更新されています。古いデータでは上書きしません。再読み込みして最新状態から再開してください。'
    : '進行状況は一時保持されています。'));
  const row = el('div', 'leader-row');
  if (!pendingSaveFailure?.conflict)
    row.append(btn('保存を再試行', 'save-failure-retry',
      () => retryPendingSave(), 'primary'));
  row.append(btn('セーブデータを書き出す', 'save-failure-export', () => {
    try {
      downloadText('storybook-save.json', serializeCheckpoint(
        profile, run && !returnedFlag ? run : null, battleCheckpoint(),
        { savedAt: lastSavedAt, playSeconds: currentPlaySeconds() },
        saveValidationOpts));
      notice = 'セーブJSONファイルを書き出しました。';
    } catch (e) {
      // 通常JSONを書き出せない場合は復旧調査用データを退避（正常セーブ扱いしない）
      try {
        downloadText('storybook-recovery.json', JSON.stringify({
          kind: 'storybook-recovery-data', notASave: true,
          error: e.message, exportedAt: new Date().toISOString(),
          profile, run: run && !returnedFlag ? run : null,
        }, null, 2));
        notice = '復旧調査用データを書き出しました（通常のセーブではありません）。';
      } catch (e2) { notice = `書き出し失敗：${e2.message}`; }
    }
    renderMessage();
  }));
  panel.append(row);
  overlay.append(panel);
  return overlay;
}
function renderMessage() {
  const msg = $('#message');
  if (!msg) return;
  msg.textContent = [notice || (screen === 'battle' ? battleMessage() : ''), saveWarning].filter(Boolean).join('　');
}

// 開発者用独立検証画面（debug有効時のみ。通常プレイへは表示しない）
function renderCardGrid(root) {
  const panel = el('section', 'panel card-grid-panel');
  panel.dataset.testid = 'card-grid';
  panel.append(el('h2', '', 'カードUI検証（開発者用・採用7種）'));
  panel.append(el('p', 'meta',
    '数値・効果文は現行カードマスター表示。イラスト7点は切り出し検証素材です。'));
  const grid = el('div', 'card-grid');
  for (const id of ['neu_u01', 'toy_u04', 'toy_u06', 'toy_u07', 'neu_s04', 'toy_s02', 'toy_s03']) {
    const c = cardEl(id, { cls: 'grid-card' });
    c.dataset.testid = 'grid-card';
    grid.append(c);
  }
  panel.append(grid);
  panel.append(el('h3', '', '無属性ユニット6種（2026-12-20 追加）'));
  const neutral6 = el('div', 'card-grid');
  for (const id of ['neu_u02', 'neu_u03', 'neu_u04', 'neu_u05', 'neu_u06', 'neu_u07']) {
    const c = cardEl(id, { cls: 'grid-card' });
    c.dataset.testid = 'neutral6-card';
    neutral6.append(c);
  }
  panel.append(neutral6);
  panel.append(el('h3', '', '無属性スペル5種（2026-12-20 追加）'));
  const spell5 = el('div', 'card-grid');
  for (const id of ['neu_s01', 'neu_s02', 'neu_s03', 'neu_s05', 'neu_s06']) {
    const c = cardEl(id, { cls: 'grid-card' });
    c.dataset.testid = 'spell5-card';
    spell5.append(c);
  }
  panel.append(spell5);
  panel.append(el('h3', '', 'おもちゃの国4種（2026-12-20 追加）'));
  const toy4 = el('div', 'card-grid');
  for (const id of ['toy_u01', 'toy_u02', 'toy_u03', 'toy_s01']) {
    const c = cardEl(id, { cls: 'grid-card' });
    c.dataset.testid = 'toy4-card';
    toy4.append(c);
  }
  panel.append(toy4);
  panel.append(el('h3', '', '玩具職人・ぬいぐるみの守護者（2026-12-20 追加）'));
  const craftsman = el('div', 'card-grid');
  for (const id of ['toy_u05', 'toy_u08']) {
    const c = cardEl(id, { cls: 'grid-card' });
    c.dataset.testid = 'craftsman-card';
    craftsman.append(c);
  }
  panel.append(craftsman);
  panel.append(el('h3', '', '旅の魔法使い・星灯の騎士・忘れられた玩具の王（2026-12-20 追加）'));
  const mageknight = el('div', 'card-grid');
  for (const id of ['neu_u08', 'neu_u09', 'toy_u07']) {
    const c = cardEl(id, { cls: 'grid-card' });
    c.dataset.testid = 'mageknight-card';
    mageknight.append(c);
  }
  panel.append(mageknight);
  panel.append(el('h3', '', '未制作フォールバック／裏面'));
  const extra = el('div', 'card-grid extra');
  const fallback = cardEl('toy_t01', { cls: 'grid-card' }); // 収集26種は絵が揃ったため、トークンは立ち絵フォールバック表示の例にする
  fallback.dataset.testid = 'fallback-card';
  extra.append(fallback);
  for (let i = 0; i < 4; i++) extra.append(cardBackEl('grid-back'));
  panel.append(extra);
  panel.append(btn('境界駅へ戻る', 'card-grid-back', () => { screen = 'station'; render(); }, 'primary'));
  root.append(panel);
  if (debugOn) root.append(debugPanelEl());
}

// ---------- 共通キーボード操作（Phase 03.3G） ----------
// 矢印=選択移動 / Enter・Space=決定 / Esc=キャンセル・前画面 / Q・E=ページ・カテゴリ。
// 選択・移動・決定の基盤は keyboard-nav.js の共通管理に任せ、ここでは
// 画面固有の意味（合法手、初期選択、戻り先）だけを与える。
let keyboardNav = null;
function kbFilter(el) {
  const tid = el.dataset.testid || '';
  if (el.closest('.debug-panel, .debug-drawer') && !debugOn) return false;
  if (screen === 'battle' && battle) {
    // 合法な操作だけを候補にする。敵ターン・演出中は一切操作できない。
    if (battle.phase === 'mulligan')
      return tid === 'hand-card' || tid === 'mulligan-confirm';
    if (battle.phase !== 'battle' || battle.current !== 0 || busy) return false;
    if (tid === 'hand-card') return el.classList.contains('playable');
    if (tid === 'ally-unit')
      return el.classList.contains('attackable') || el.classList.contains('targetable');
    if (tid === 'enemy-unit' || tid === 'graveyard-card')
      return el.classList.contains('targetable');
    if (tid === 'ally-leader' || tid === 'enemy-leader')
      return el.classList.contains('leader-target');
    return ['end-turn', 'selection-cancel', 'leader-skill'].includes(tid);
  }
  if (screen === 'map' && tid === 'map-node')
    return mapViewMode === 'focus' && el.dataset.available === 'true'; // 攻略画面の進行可能マスのみ
  return true;
}
function kbInitialSelector() {
  if (savePanelOpen) return '[data-testid="save-panel-close"]';
  if (screen === 'title') return '[data-testid="title-continue"]:not(:disabled), [data-testid="title-new"]';
  const dialogCancel = document.querySelector(
    '.deck-dialog:not([hidden]) [data-testid="deck-dialog-cancel"]');
  if (dialogCancel) return '[data-testid="deck-dialog-cancel"]';
  if (screen === 'battle' && battle) {
    if (battle.phase === 'mulligan') return '[data-testid="mulligan-confirm"]';
    if (selection) return '.targetable, .leader-target';
    return '[data-testid="hand-card"].playable, [data-testid="ally-unit"].attackable, [data-testid="end-turn"]';
  }
  if (screen === 'map' && mapViewMode === 'overview')
    return '[data-testid="map-back-focus"]';
  if (screen === 'map')
    return `[data-testid="map-node"][data-available="true"][data-node-id="${mapSelectedNodeId}"]`;
  if (screen === 'world') return '[data-testid="depart"]';
  if (screen === 'skip') return skipState?.mode === 'result'
    ? '[data-testid="skip-again"], [data-testid="skip-back"]'
    : '[data-testid="skip-execute"]:not(:disabled), [data-testid="skip-back"]';
  if (screen === 'reward') return '[data-testid="reward-confirm"]';
  if (screen === 'exchange')
    return '[data-testid="exchange-edit-deck"], [data-testid="exchange-skip"]';
  if (screen === 'rundeck')
    return '[data-testid="deck-owned-card"], [data-testid="deck-save"]';
  if (screen === 'bossprep') return '[data-testid="bossprep-start"]';
  if (screen === 'event')
    return '[data-testid="event-confirm"], [data-testid="event-choice"], [data-testid="temp-target"]';
  if (screen === 'rest')
    return '[data-testid="rest-heal"]';
  if (screen === 'result')
    return '[data-testid="return-station"], [data-testid="retry"]';
  if (screen === 'station') {
    if (!facility) return '[data-testid="facility-train"]';
    if (facility === 'library')
      return '[data-testid="library-open-book"], .library-book:not(.locked), [data-testid="library-back-select"]';
    if (facility === 'workshop') return workshopView === 'detail' ? '[data-testid="workshop-upgrade"]:not(:disabled), [data-testid="workshop-back-list"]' : '[data-testid="workshop-card"]';
    if (facility === 'carriage')
      return deckRoomState?.mode === 'edit'
        ? '[data-testid="deck-owned-card"], [data-testid="deck-save"]'
        : '[data-testid="deck-slot"], [data-testid="deck-slot-empty"]';
    if (facility === 'restroom') return '[data-testid^="rest-furniture-"]';
    if (facility === 'tickets') return '[data-testid^="ticket-area-"]';
  }
  return null;
}
function kbClick(testid) {
  const el = document.querySelector(`[data-testid="${testid}"]`);
  if (el && !el.disabled && el.getClientRects().length) { el.click(); return true; }
  return false;
}
function kbEscape() {
  if (novelState) { closeNovel(); return true; }
  if (galleryState) {
    if (galleryState.viewCgId) { galleryState.viewCgId = null; render(); }
    else { galleryState = null; render(); }
    return true;
  }
  if (savePanelOpen) {
    savePanelOpen = false; confirmArm = ''; render(); return true;
  }
  // 確認ダイアログ表示中は背後を操作せず、ダイアログのキャンセルだけを行う
  const dialog = document.querySelector('.deck-dialog:not([hidden])');
  if (dialog) {
    dialog.querySelector('[data-testid="deck-dialog-cancel"]')?.click();
    return true;
  }
  if (kbClick('summon-fx-skip')) return true;
  if (screen === 'battle' && selection) {
    selection = null; clearThread(); render(); return true;
  }
  if (screen === 'map' && mapViewMode === 'overview') {
    mapViewMode = 'focus'; render(); return true; // 全体マップから攻略画面へ
  }
  if (confirmArm) { confirmArm = ''; render(); return true; }
  if (screen === 'station' && facility === 'library') {
    if (libraryState.rewardsOpen) return kbClick('library-rewards-close') || kbClick('library-rewards-toggle');
    if (libraryState.mode === 'reader') return kbClick('library-back-select');
    if (libraryState.mode === 'select') return kbClick('library-close');
  }
  // Phase 06.7.2: カード詳細ポップアップ表示中はEscで詳細だけ閉じる
  if (document.querySelector(
      '[data-testid="deck-detail-overlay"]:not([hidden])'))
    return kbClick('deck-detail-close');
  if ((screen === 'rundeck' ||
      (screen === 'station' && facility === 'carriage')) &&
      deckRoomState?.mode === 'edit' &&
      !document.querySelector('[data-testid="deck-analysis"]:not([hidden])'))
    return kbClick('deck-back-select');
  // 施設内パネルが開いていれば、まずパネルを閉じる
  for (const tid of ['deck-analysis-close', 'deck-detail-close',
    'bond-panel-close', 'rest-conversation', 'rest-panel-close',
    'ticket-panel-close', 'library-card-detail-close', 'deck-edit-cancel',
    'temp-target-cancel', 'temp-buff-back', 'outfit-cancel'])
    if (kbClick(tid)) return true;
  if (screen === 'station' && facility === 'workshop' && workshopView === 'detail')
    return kbClick('workshop-back-list');
  if (screen === 'skip') {
    if (skipState?.mode === 'fx' || skipState?.busy) return true;
    return kbClick('skip-back');
  }
  if (screen === 'bossprep') return kbClick('bossprep-back');
  if (screen === 'station' && facility === 'ticketpost' &&
      questState && questState.view !== 'select')
    return kbClick('quest-prep-back') || kbClick('quest-result-back');
  if (screen === 'world' || (screen === 'station' && facility))
    return kbClick('workshop-back-station') || kbClick('back-station');
  return false;
}
function kbPage(dir) {
  // 図書閲覧中はQ/Eでページ送り、選択中は絵本スライド
  if (screen === 'station' && facility === 'library') {
    if (libraryState.mode === 'reader')
      return kbClick(dir > 0 ? 'library-page-next' : 'library-page-prev');
    if (libraryState.mode === 'select')
      return kbClick(dir > 0 ? 'library-slide-next' : 'library-slide-prev');
    return false;
  }
  // 星座マップはQ/Eで進行可能マスを順に選択（移動はEnter確定まで行わない）
  if (screen === 'map') {
    if (mapViewMode === 'overview') return true;
    const nodes = [...document.querySelectorAll(
      '[data-testid="map-node"][data-available="true"]')];
    if (!nodes.length) return true;
    const idx = nodes.findIndex(n => n.dataset.nodeId === mapSelectedNodeId);
    const next = nodes[((idx + dir) % nodes.length + nodes.length) % nodes.length];
    keyboardNav?.select(next);
    return true;
  }
  // 戦闘はQ/Eでカテゴリ（手札→攻撃可能ユニット→対象→ターン終了）を巡回
  if (screen === 'battle' && battle?.phase === 'battle' && battle.current === 0 && !busy) {
    const groups = [
      '[data-testid="hand-card"].playable',
      '[data-testid="ally-unit"].attackable',
      '.targetable, .leader-target',
      '[data-testid="end-turn"]',
    ].map(sel => document.querySelector(sel)).filter(Boolean);
    if (!groups.length) return true;
    const cur = keyboardNav?.selected;
    let idx = groups.findIndex(g => g === cur ||
      (cur && g.dataset.testid === cur.dataset.testid &&
        g.className === cur.className));
    const next = groups[((idx + dir) % groups.length + groups.length) % groups.length];
    keyboardNav?.select(next);
    return true;
  }
  return false; // タブ・ページ送りは共通管理の汎用処理へ
}
function kbOnSelect(el, source) {
  // 星座マップ: キーボード選択をマップ選択・詳細パネルへ同期する。
  // 冒険状態は変更せず、移動はEnter（決定）時のみ行う。
  if (screen !== 'map' || el.dataset.testid !== 'map-node') return;
  if (source !== 'keyboard') return; // ホバー/ポインタでは選択を奪わない
  if (mapSelectedNodeId === el.dataset.nodeId) return;
  mapSelectedNodeId = el.dataset.nodeId;
  render();
}
function initKeyboardNav() {
  if (keyboardNav) return keyboardNav;
  keyboardNav = createKeyboardNav({
    root: () => $('#game'),
    filter: kbFilter,
    initial: kbInitialSelector,
    onEscape: kbEscape,
    onPage: kbPage,
    onSelect: kbOnSelect,
  });
  return keyboardNav;
}
function render() {
  const root = $('#game');
  if (!root) return;
  // Phase 47: 召喚演出中に切符売り場を離れたら動画・タイマー・SE・
  // Canvasを確実に終了する（pendingは保存済みで結果は失われない）。
  if (ticketState?.gachaSession &&
      !(screen === 'station' && facility === 'tickets')) {
    const session = ticketState.gachaSession;
    ticketState.gachaSession = null;
    if (ticketState.summonPhase === 'fx') ticketState.summonPhase = null;
    session.finish('leave');
  }
  // Phase 36: 画面遷移・再描画のたびに詳細ポップ等の過渡オーバーレイを
  // 閉じる（工房・図鑑・編成など全画面共通。残留防止）。
  closeTransientOverlays();
  if (screen !== 'battle') detailCard = null;
  document.body.classList.toggle('battle-fullscreen',
    screen === 'battle' && !!battle);
  stationFxHandle?.stop(); stationFxHandle = null;
  if (workshopFxTimer) { clearTimeout(workshopFxTimer); workshopFxTimer = null; }
  workshopBusy = false;
  if (!(screen === 'station' && facility === 'library')) {
    clearLibraryTimers();
    resetLibraryState();
  }
  if (!(screen === 'station' && facility === 'restroom'))
    resetRestRoomState();
  root.innerHTML = '';
  if (screen === 'title') renderTitle(root);
  else if (screen === 'cardgrid' && debugOn) renderCardGrid(root);
  else if (screen === 'battle' && battle) renderBattle(root);
  else if (screen === 'map' && run) renderMap(root);
  else if (screen === 'event') renderEvent(root);
  else if (screen === 'rest') renderRest(root);
  else if (screen === 'reward') renderReward(root);
  else if (screen === 'bossprep') renderBossPrep(root);
  else if (screen === 'exchange') renderExchange(root);
  else if (screen === 'tutorial-destination') renderTutorialDestination(root);
  else if (screen === 'tutorial-map') renderTutorialMap(root);
  else if (screen === 'rundeck' &&
    (run || deckRoomState?.runMode === 'tutorial')) renderCarriage(root);
  else if (screen === 'result') renderResult(root);
  else if (screen === 'world') renderWorldSelect(root);
  else if (screen === 'skip') renderSkip(root);
  else if (screen === 'auto') renderAuto(root);
  else { screen = 'station'; renderStation(root); }
  if (novelState) root.append(novelEl());
  else if (galleryState) root.append(galleryEl());
  // 自動保存できない場合でもランを捨てず、戦闘以外のラン画面で手動JSONを控えられる。
  if (saveWarning && screen !== 'station' && screen !== 'battle') {
    const fallback = el('section', 'panel');
    fallback.append(el('h3', '', '自動保存できない場合の手動保存'));
    const ta = document.createElement('textarea');
    ta.rows = 5; ta.readOnly = true;
    ta.dataset.testid = 'emergency-save-json';
    try {
      ta.value = serializeCheckpoint(profile, run && !returnedFlag ? run : null, battleCheckpoint(), { playSeconds: currentPlaySeconds() }, saveValidationOpts);
      fallback.append(ta, btn('JSONを選択（コピー用）', 'emergency-save-select', () => ta.select()));
    } catch (e) {
      fallback.append(el('p', 'meta', `書き出し失敗：${e.message}`));
    }
    root.append(fallback);
  }
  if (tut()?.status === 'undecided' && screen === 'station' && !facility &&
      !savePanelOpen && !debugOn)
    root.append(tutorialModeModalEl());
  else if (tutorialActive()) {
    const step = currentTutorialStep();
    if (step) root.append(tutorialGuideEl(step));
  }
  if (tutorialInfoOpen) root.append(tutorialInfoEl());
  if (pendingSaveFailure) root.append(saveFailureDialogEl());
  if (reportOpen && screen !== 'title') root.append(reportDialogEl());
  if (lawGuideView) root.append(lawGuideDialogEl(lawGuideView, false));
  else if (profile?.lawGuidePending && screen === 'station' && !run)
    root.append(lawGuideDialogEl(profile.lawGuidePending, true));
  document.body.dataset.screen = screen;
  document.body.dataset.facility = facility || '';
  root.classList.remove('screen-fade');
  void root.offsetWidth;
  root.classList.add('screen-fade');
  renderMessage();
  notice = '';
  syncBgm();
  keyboardNav?.queueRefresh();
}
function cloneForHook(v) {
  try { return v == null ? v : JSON.parse(JSON.stringify(v)); } catch { return v; }
}
// Esc含む共通キーボード操作は initKeyboardNav() が一括管理する
document.addEventListener('DOMContentLoaded', () => {
  window.addEventListener?.('error', ev => {
    errorLog.push(String(ev.message || 'unknown error'));
    if (errorLog.length > 20) errorLog.shift();
    trackEvent('game_error', { error_kind: 'window_error', screen });
  });
  window.addEventListener?.('unhandledrejection', () => trackEvent('game_error', { error_kind: 'unhandled_rejection', screen }));
  document.addEventListener?.('visibilitychange', () => {
    clocks().forEach(t => t.setVisible(!document.hidden));
    audioManager.setVisible(!document.hidden);
    activeReport();
  });
  // Phase 05.1 初回操作後に音声再生開始（自動再生制限対応）
  const unlockAudio = () => audioManager.unlock();
  document.addEventListener?.('pointerdown', () => { clocks().forEach(t => t.input()); unlockAudio(); }, true);
  document.addEventListener?.('keydown', () => { clocks().forEach(t => t.input()); unlockAudio(); }, true);
  // Phase 05.1 簡易コピー対策（セーブ出力・報告・テキスト入力は対象外。
  // 開発者ツールやスクリーンショットによる取得は防止できない）
  const isTextEntry = t => t?.closest?.('textarea, input, select, [contenteditable]');
  document.addEventListener?.('contextmenu', ev => {
    if (isTextEntry(ev.target)) return;
    if (ev.target?.closest?.('#game, header')) ev.preventDefault();
  });
  document.addEventListener?.('dragstart', ev => {
    if (ev.target?.tagName === 'IMG') ev.preventDefault();
  });
  // Phase 05.1 UI系SE（確定操作時のみ。ホバーでは鳴らさない）
  document.addEventListener?.('click', ev => {
    const t = ev.target?.closest?.('[data-testid]');
    const tid = t?.dataset?.testid || '';
    if (!tid || t.disabled) return;
    if (/^(audio-|workshop-upgrade|summon-run-|end-turn)/.test(tid)) return;
    if (/^facility-/.test(tid) || tid === 'workshop-to-deck' || tid === 'deck-to-workshop')
      playSe('se_facility_enter');
    else if (tid === 'library-open-book') playSe('se_book_open');
    else if (/^library-(page|slide)-/.test(tid)) playSe('se_page_turn');
    else if (tid === 'summon-ticket-buy' || /ticket.*(buy|purchase)/.test(tid))
      playSe('se_ticket');
    else if (/^skip-(open|execute|again|leader-|count-)/.test(tid))
      playSe(tid === 'skip-execute' ? 'se_ticket' : 'se_select');
    else if (/(cancel|close|back|skip|deny)/.test(tid)) playSe('se_cancel');
    else if (t.tagName === 'BUTTON' || t.getAttribute?.('role') === 'button')
      playSe(t.classList?.contains('primary') ? 'se_confirm' : 'se_select');
  });
  window.addEventListener?.('pagehide', activeReport);
  window.addEventListener?.('storage', ev => {
    if (!ev.key || !ev.key.endsWith(CHECKPOINT_KEY)) return;
    if (autoDriving()) {
      autoSession.paused = true;
      cancelAutoTimer();
      notice = '別のタブでセーブが更新されたため、オート攻略を一時停止しました。';
      render();
    } else if (externalCheckpointChanged()) {
      saveWarning = '別のタブでセーブが更新されました。このタブの変更は保存されません。' +
        '再読み込みして最新状態から再開してください。';
      notice = saveWarning;
      render();
    }
  });
  if (typeof setInterval === 'function') { setInterval(persistClocks, 5000); setInterval(activeReport, 60000); }
  const saved = loadSaved();
  const resume = prepareResume(saved.profile || createProfile(),
    saved.run ?? null, saved.battle ?? null, saveValidationOpts);
  pendingResume = resume;
  profile = resume.profile; run = resume.run;
  trackGameStart();
  ensureProfileDefaults();
  const skipTitle = (params.get('autotest') || params.get('fast') || params.get('debug') === '1') &&
    !params.get('title');
  if (skipTitle) {
    pendingResume = null;
    adoptResume(resume);
    if (resume.returned) saveCheckpoint('帰還確定');
  } else {
    screen = 'title';
  }
  if (saved.warning) notice = saved.warning;
  // ブラウザ自動検証用の読み取りフック
  window.__game = {
    version: GAME_VERSION_LABEL,
    getProfile: () => cloneForHook(profile),
    getRun: () => cloneForHook(run),
    getScreen: () => screen,
    getBattle: () => battle ? {
      phase: battle.phase, current: battle.current, winner: battle.winner,
      hp: [...battle.hp], maxHp: [...battle.maxHp],
      handCount: battle.hand?.map(h => h.length),
      board: cloneForHook(battle.board),
      destroyedCount: [...(battle.destroyedCount ?? [0, 0])],
      pendingChoice: cloneForHook(battle.pendingChoice ?? null),
      bossState: cloneForHook(battle.bossState ?? null),
      announcements: (() => { try { return battle.announcements?.() ?? null; } catch { return null; } })(),
    } : null,
    isDebug: () => debugOn,
    getAnimationLog: () => cloneForHook(animationManager.log),
    getAnimationMode: () => animationManager.mode,
    getAnimationPending: () => animationManager.pending,
    getKeyboardSelection: () => keyboardNav?.selected?.dataset.testid || null,
    getAudioState: () => audioManager.state(),
    getAutoState: () => cloneForHook({
      session: autoSession ? {
        total: autoSession.total, current: autoSession.current,
        paused: autoSession.paused, stopped: autoSession.stopped,
        results: autoSession.results,
      } : null,
      driving: autoDriving(),
      control: run?.control || null,
    }),
  };
  // Phase 09.1: 案内中の操作制限（キャプチャ段階）
  document.addEventListener('click', ev => {
    if (!profile || savePanelOpen || pendingSaveFailure) return;
    if (!tutorialClickAllowed(ev.target) && !ev.target.closest?.('[data-dev-ui]') &&
        !ev.target.closest?.('[data-testid="summon-fx"]')) {
      ev.preventDefault(); ev.stopPropagation();
      notice = '光っている場所を操作してください。';
      renderMessage();
    }
  }, true);
  document.addEventListener('keydown', ev => {
    if (!['Enter', ' '].includes(ev.key) || savePanelOpen) return;
    const el = ev.target?.closest?.('[data-testid]');
    if (el && profile && !tutorialClickAllowed(el)) {
      ev.preventDefault(); ev.stopPropagation();
    }
  }, true);
  window.addEventListener?.('resize', () => {
    const step = tutorialActive() ? currentTutorialStep() : null;
    if (step) positionTutorialGuide(step);
  });
  initKeyboardNav();
  initCardDetailPop();
  render();
});

/*__DEV_ONLY_START__*/
// Phase 11 開発者用検証環境ブリッジ（開発ビルドのみ。公開ビルドでは除去）
if (DEV_MODE) {
  window.__sbDev = {
    phase: BUILD_PHASE_LABEL,
    version: GAME_VERSION_LABEL,
    get profile() { return profile; },
    get run() { return run; },
    get battle() { return battle; },
    get screen() { return screen; },
    setProfile(next) {
      profile = next; run = null; battle = null; battleCtx = null;
      screen = 'station'; facility = null;
      lastCheckpointRaw = null;
      const ok = saveCheckpoint('dev-profile');
      render(); return ok;
    },
    saveNow: () => saveCheckpoint('dev'),
    render: () => render(),
    // Phase 29 検証用: 国別クリア結果画面を直接表示（開発ビルドのみ）
    showClearResult(country = 'magic') {
      resultData = { outcome: 'clear', country,
        enemyName: country === 'magic' ? '天才魔法少女' : '忘れられた人形の少女' };
      screen = 'result'; render();
      return resultData;
    },
    startDevBattle(config, enemy) {
      beginBattle(config, { enemy, style: config.aiStyle || 'balanced',
        debug: true });
      return battle;
    },
    setBattleState(state, enemy, opts = {}) {
      stopEnemyLoop(); battleGeneration++;
      battle = Battle.deserialize(state);
      battleCtx = { finishedHandled: false, enemy,
        style: enemy?.aiStyle || 'balanced', debug: true,
        themeId: opts.themeId || null };
      selection = null; mulliganMarks.clear(); busy = false;
      logSeen = 0; logLines.length = 0; circleGlowSeen = [-1, -1]; screen = 'battle';
      render(); maybeEnemyTurn(battleGeneration);
      return battle;
    },
    // 魔法の国 DEV検証: 新カード付与・状態設定（検証セーブのみ）
    grantMagicCards(count = 3) {
      const ids = (__sb_exports.MAGIC_CARDS || []).map(c => c.cardId)
        .concat((__sb_exports.MAGIC_LIMITED_CARDS || []).map(c => c.cardId));
      const out = [];
      for (let i = 0; i < count; i++) out.push(...grantCards(profile, ids));
      saveCheckpoint('dev-magic-cards'); render();
      return out;
    },
    setMagicState(side, patch) {
      if (!battle) throw new Error('no battle');
      Object.assign(battle.magic[side], patch);
      battle = Battle.deserialize(battle.serialize());
      render();
      return battle.magic[side];
    },
    // Phase 47 検証用: レアリティ指定でガチャ開帳演出だけを再生する。
    // 抽選・チケット・所持・pendingには一切触れない（表示専用）。
    previewGachaBook(kind = 'UR', quality = null) {
      const results = [{ rarity: kind === 'PROMOTION' ? 'UR' : kind }];
      const session = new GachaBookPerformance({
        quality: quality || gachaQuality(),
        kindOverride: kind,
        playSe: id => playSe(id),
        stopSe: () => { try { audioManager.stopSe(); } catch { /* noop */ } },
        onCards: () => render(),
      });
      session.start(document.body, results);
      // チュートリアル案内中の操作制限（data-dev-ui免除）でも開けるようにする
      if (session.root) session.root.dataset.devUi = '1';
      return { kind, quality: session.quality, sessionId: session.id };
    },
    clearDevData() {
      const prefix = 'storybook-dev11:';
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(prefix)) keys.push(k);
      }
      for (const k of keys) localStorage.removeItem(k);
      return keys;
    },
  };
}
/*__DEV_ONLY_END__*/
