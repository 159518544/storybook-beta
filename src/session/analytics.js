// Closed Beta アクセス解析・ゲームプレイ分析（GA4）モジュール。
// ゲームロジックから完全分離: 送信失敗・広告ブロッカー・未同意・測定ID未設定でも
// ゲーム進行・戦闘結果・乱数・セーブには一切影響しない。
// 同意前は解析タグ（gtag.js）を読み込まず、イベントも送信しない。
// 個人識別情報・非公開手札・山札順序・セーブ全体・認証情報は送信しない。
export const ANALYTICS_CONFIG = {
  // GA4測定ID（設定済み）。空に戻すと外部送信なし。
  // 公開・計測開始前に、公開範囲とあわせて設定確認が必要。
  measurementId: 'G-VXX77CT6HD',
  gameVersion: 'closed-beta-0.2-analytics.1', // Beta 0.2（同意キー・イベント定義は維持）
  // 本番は GitHub Pages の HTTPS 公開版のみ。独自ドメインは明示追加する。
  allowedHosts: [],
  consentKey: 'storybook-beta-analytics-consent-v2',
  testerNameKey: 'storybook-beta-tester-name', // ローカル管理のみ・送信しない
  dedupeKey: 'storybook-beta-analytics-dedupe-v2',
  idlePauseMs: 5 * 60 * 1000,
};

// イベント定義: 許可パラメータのホワイトリスト（ここにない項目は送信しない）
export const ANALYTICS_EVENTS = {
  game_start: ['entry', 'leader_id', 'is_new_player'],
  tutorial_start: ['source'],
  tutorial_complete: ['source', 'play_seconds'],
  facility_enter: ['facility_id'],
  run_start: ['country_id', 'difficulty', 'leader_id', 'leader_level', 'control_mode'],
  route_select: ['country_id', 'node_type', 'stage', 'enemy_id', 'control_mode'],
  battle_start: ['country_id', 'enemy_id', 'enemy_kind', 'leader_id', 'stage', 'difficulty', 'start_hp'],
  battle_end: ['country_id', 'enemy_id', 'enemy_kind', 'leader_id', 'result',
    'turns', 'player_hp', 'boss_awakened', 'fusion_count', 'stage', 'difficulty', 'battle_seconds', 'control_mode', 'adventure_class'],
  run_end: ['country_id', 'difficulty', 'leader_id', 'result', 'stage_reached',
    'play_seconds', 'battles_won', 'control_mode'],
  card_play: ['card_id', 'card_level', 'enemy_id', 'rarity', 'cost'],
  card_acquire: ['card_id', 'rarity', 'source', 'owned_after', 'control_mode'],
  card_convert: ['card_id', 'rarity', 'source', 'materials', 'control_mode'],
  card_upgrade: ['card_id', 'rarity', 'from_level', 'to_level', 'materials_spent'],
  leader_level_up: ['leader_id', 'from_level', 'to_level'],
  deck_save: ['leader_id', 'deck_card_count', 'unique_card_count', 'average_level'],
  summon_complete: ['banner_id', 'count', 'ticket_id', 'count_n', 'count_r', 'count_sr', 'count_ur'],
  shop_purchase: ['product_id', 'price_currency', 'price_amount'],
  boss_awaken: ['enemy_id', 'leader_id', 'turns', 'boss_hp'],
  doll_fusion: ['enemy_id', 'leader_id', 'turns', 'board_before'],
  game_error: ['error_kind', 'screen'],
  play_time: ['active_seconds'],
  resource_change: ['source', 'resource_id', 'quantity'],
  skip_complete: ['country_id', 'difficulty', 'leader_id', 'skip_count',
    'tickets_spent', 'coins_gained', 'fragments_gained', 'memory_gained',
    'exp_gained', 'cards_n', 'cards_r'],
  // Phase 06.1: オート/併用冒険の完了（手動・スキップと分離集計）
  auto_complete: ['country_id', 'difficulty', 'leader_id', 'control_mode',
    'result', 'policy', 'speed', 'coins_gained', 'fragments_gained',
    'memory_gained', 'exp_gained', 'cards_n', 'cards_r'],
  // Phase 06.3 好感度（ID・Rank・数量のみ。本文・個人情報は送信しない）
  gift_acquire: ['gift_id', 'source', 'count', 'rarity'],
  gift_send: ['character_id', 'gift_id', 'count', 'points', 'rank_after'],
  affection_rank_up: ['character_id', 'from_rank', 'to_rank', 'source'],
  bond_reward_unlock: ['character_id', 'rank'],
  character_story_complete: ['character_id', 'story_id', 'rank_after'],
  outing_complete: ['character_id', 'outing_id', 'rank_after'],
  // Phase 09 切符ポスト クエスト完了（集計値のみ。手札・セーブ・個人情報なし）
  quest_complete: ['quest_id', 'difficulty', 'leader_id', 'control_mode',
    'result', 'wins', 'tickets_spent', 'gifts_gained'],
};
const FORBIDDEN = /hand|deck_order|save|password|token|email|name|auth/i;

export function sanitizeParams(eventName, params = {}, version) {
  const allowed = Object.hasOwn(ANALYTICS_EVENTS, eventName) ? ANALYTICS_EVENTS[eventName] : null;
  if (!allowed) return null;
  const out = { game_version: version };
  for (const key of allowed) {
    if (FORBIDDEN.test(key)) continue;
    const v = params[key];
    if (v === undefined || v === null) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = v;
    else if (typeof v === 'boolean') out[key] = v ? 'true' : 'false';
    else if (typeof v === 'string' && /^[a-zA-Z0-9_.:-]{1,100}$/.test(v)) out[key] = v;
    // オブジェクト・配列は送信しない。
  }
  return out;
}

export function createAnalytics(options = {}) {
  const config = { ...ANALYTICS_CONFIG, ...(options.config || {}) };
  let storage = options.storage;
  try { storage ??= globalThis.localStorage; } catch { storage = null; }
  const now = options.now || (() => Date.now());
  let consent = null;
  try { consent = storage?.getItem(config.consentKey) || null; } catch { consent = null; }
  if (!['granted', 'denied'].includes(consent)) consent = null;
  let tagLoaded = false;
  let sentCount = 0;
  const dedupe = new Set();
  try {
    for (const k of JSON.parse(storage?.getItem(config.dedupeKey) || '[]'))
      dedupe.add(k);
  } catch { /* 破損時は空から開始 */ }

  const measurementIdValid = /^G-[A-Z0-9]+$/i.test(config.measurementId || '');
  const w = options.window ?? globalThis.window;
  const loc = w?.location;
  const production = options.environmentAllowed ?? (options.send || (w?.__STORYBOOK_PUBLIC__ === true && loc?.protocol === 'https:' && (loc.hostname.endsWith('.github.io') || config.allowedHosts.includes(loc.hostname)) && !['fast','autotest','debug','scenario'].some(k => new URLSearchParams(loc.search).has(k))));
  const enabled = () => consent === 'granted' && measurementIdValid && !!production;
  function syncDisable() { try { if (w && measurementIdValid) w['ga-disable-' + config.measurementId] = !enabled(); } catch {} }
  syncDisable();

  function loadTag() {
    if (!enabled()) return false;
    if (tagLoaded) return true;
    try {
      if (options.loadTag) { options.loadTag(config.measurementId); tagLoaded = true; return true; }
      w.dataLayer = w.dataLayer || [];
      w.gtag = w.gtag || function gtag() { w.dataLayer.push(arguments); };
      w.gtag('js', new Date());
      let source = '';
      try { const ref = new URL(document.referrer); if (['https:', 'http:'].includes(ref.protocol)) source = ref.origin + '/'; } catch {}
      // 広告系シグナルを無効化。ページURL・参照元からクエリ・フラグメントを除去。
      w.gtag('config', config.measurementId, {
        send_page_view: false, allow_google_signals: false,
        allow_ad_personalization_signals: false,
        page_location: loc.origin + loc.pathname, page_referrer: source,
      });
      w.gtag('event', 'page_view', { page_location: loc.origin + loc.pathname, page_referrer: source, game_version: config.gameVersion });
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${config.measurementId}`;
      script.addEventListener('error', () => { /* ブロッカー等でもゲーム継続 */ });
      document.head.append(script);
      tagLoaded = true;
      return true;
    } catch { return false; }
  }

  function persistDedupe() {
    try {
      storage?.setItem(config.dedupeKey,
        JSON.stringify([...dedupe].slice(-1000)));
    } catch { /* 保存不可でも継続 */ }
  }

  return {
    config,
    get consent() { return consent; },
    get needsConsent() { return consent === null; },
    get enabled() { return enabled(); },
    get environmentAllowed() { return !!production; },
    get measurementIdConfigured() { return measurementIdValid; },
    get sentCount() { return sentCount; },
    setConsent(granted) {
      consent = granted ? 'granted' : 'denied';
      try { storage?.setItem(config.consentKey, consent); } catch { /* 継続 */ }
      syncDisable();
      if (granted) loadTag();
      return consent;
    },
    // テスター名はローカルのみ。送信パラメータには決して含めない。
    getTesterName() {
      try { return storage?.getItem(config.testerNameKey) || ''; }
      catch { return ''; }
    },
    setTesterName(name) {
      try {
        if (name) storage?.setItem(config.testerNameKey, String(name).slice(0, 50));
        else storage?.removeItem?.(config.testerNameKey);
      } catch { /* 継続 */ }
    },
    track(eventName, params = {}, dedupeKey = null) {
      try {
        if (!enabled()) return false;
        const clean = sanitizeParams(eventName, params, config.gameVersion);
        if (!clean) return false;
        const key = dedupeKey ? `${eventName}:${dedupeKey}` : null;
        if (key && dedupe.has(key)) return false;
        if (!loadTag()) return false;
        if (options.send) options.send(eventName, clean);
        else if (w?.gtag) w.gtag('event', eventName, clean);
        else return false;
        if (key) { dedupe.add(key); while (dedupe.size > 1000) dedupe.delete(dedupe.values().next().value); persistDedupe(); }
        sentCount++;
        return true;
      } catch { return false; }
    },
    // プレイ時間: 非表示・長時間無操作では加算しない
    createPlayTimer(initialSeconds = 0) {
      let accumulatedMs = Math.max(0, Number(initialSeconds) || 0) * 1000;
      let lastTick = now(), lastInput = lastTick, visible = !globalThis.document?.hidden;
      function settle() {
        const t = Math.max(lastTick, now());
        if (visible) accumulatedMs += Math.max(0, Math.min(t, lastInput + config.idlePauseMs) - lastTick);
        lastTick = t;
        return Math.floor(accumulatedMs / 1000);
      }
      return {
        input() { settle(); lastInput = lastTick; },
        setVisible(v) { settle(); visible = !!v; },
        tick: settle,
        get seconds() { return settle(); },
      };
    },
  };
}
