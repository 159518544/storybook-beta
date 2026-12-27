// Phase 06.1 オート攻略の設定データ。
// 報酬は「最初からオート専用テーブル」で抽選する。SR/URを抽選した後に
// 素材へ変換する方式は採用しない。金貨・素材・EXPの量は通常テーブルと
// 同じ値を使うため、ここではカード抽選率だけを定義する。
export const AUTO_POLICIES = ['safe', 'balanced', 'reward', 'battle'];
export const AUTO_POLICY_LABELS = {
  safe: '安全重視', balanced: 'バランス', reward: '報酬重視', battle: '戦闘重視',
};
export const AUTO_SPEEDS = ['normal', 'x2', 'x4', 'skip'];
export const AUTO_SPEED_LABELS = {
  normal: '通常', x2: '2倍速', x4: '4倍速', skip: '演出完全省略',
};
export const AUTO_RUN_COUNT_OPTIONS = [1, 3, 5, 10];
export const AUTO_STOP_KEYS = ['elite', 'midboss', 'finalboss', 'event', 'newCard'];
export const AUTO_STOP_LABELS = {
  elite: '強敵前', midboss: '中ボス前', finalboss: '最終ボス前',
  event: 'イベント前', newCard: '未入手カード獲得時',
};

export const AUTO_CONFIG = {
  provisional: true,
  // 探索深度2を初期候補とし、実測（報告書）で1手評価と比較して確定した。
  ai: { style: 'balanced', search: true, depth: 2, nodeLimit: 2500, timeMs: 60 },
  maxBattleActions: 2000,
  runCountOptions: AUTO_RUN_COUNT_OPTIONS,
  // 通常テーブルのN/R比率を保ったままSR/UR枠をN/Rへ再配分した専用表。
  // count/coins/faction は通常テーブルと同一（run.js側で合成する）。
  rewardRarity: {
    normal: { N: 70, R: 30 },
    elite: { N: 38, R: 62 },
    midboss: { N: 22, R: 78 },
    finalboss: { N: 0, R: 100 },
    chest: { N: 74, R: 26 },
  },
  // 限定カードはレア度を問わず対象外。CARD_POOL外のtoy_u08も含め明示する。
  excludedCardIds: ['toy_u08', 'toy_s10', 'toy_u18', 'toy_u19', 'toy_u20',
    'toy_u21', 'toy_u22', 'toy_s11',
    'neu_l01', 'neu_l02', 'neu_l03', 'neu_l04', 'neu_l05', 'neu_l06', 'neu_l07', 'neu_l08', 'neu_l09', 'neu_l10', 'neu_l11', 'neu_l12',
    'mgc_sr01', 'mgc_ur01', 'mgc_sr05', 'mgc_sr06', 'mgc_sr07', 'mgc_sr08',
    'mgc_sr09', 'mgc_sr10', 'mgc_ur02', 'mgc_ur03', 'mgc_ur04', 'mgc_ur05',
    'moon_gsr01', 'moon_gsr02', 'moon_gsr03', 'moon_gur01', 'moon_gur02', 'moon_gur03'], // Phase 10/12 限定召喚19種も明示除外
  defaultSettings: {
    policy: 'balanced',
    speed: 'x2',
    runCount: 1,
    stopOnDefeat: true,
    autoStops: {
      elite: false, midboss: false, finalboss: false,
      event: false, newCard: false,
    },
  },
};

// Phase 16: ボスまで完全オート用プリセット。自動停止だけを全OFFにし、
// 方針・速度・周回数・敗北時設定（stopOnDefeat）はそのまま保持する。
// 既存セーブで明示ONだった項目も、ユーザーがプリセットを押した時点で
// 明示操作として解除する（無断では消さない。設定画面で再度ONにできる）。
export function fullAutoSettings(settings = {}) {
  const normalized = normalizeAutoSettings(settings);
  return {
    ...normalized,
    autoStops: Object.fromEntries(AUTO_STOP_KEYS.map(k => [k, false])),
  };
}

// Phase 16: 現在の自動停止状態を一目で分かる文面にする。
export function autoStopSummary(settings = {}) {
  const stops = normalizeAutoSettings(settings).autoStops;
  const activeKeys = AUTO_STOP_KEYS.filter(k => stops[k]);
  const fullAuto = activeKeys.length === 0;
  return {
    fullAuto,
    activeKeys,
    label: fullAuto
      ? '自動停止: なし（ボスまで完全オート）'
      : `自動停止: ${activeKeys.map(k => AUTO_STOP_LABELS[k]).join('・')}で停止`,
  };
}

export function normalizeAutoSettings(settings = {}) {
  const d = AUTO_CONFIG.defaultSettings;
  const stops = settings?.autoStops || {};
  return {
    policy: AUTO_POLICIES.includes(settings?.policy) ? settings.policy : d.policy,
    speed: AUTO_SPEEDS.includes(settings?.speed) ? settings.speed : d.speed,
    runCount: AUTO_RUN_COUNT_OPTIONS.includes(settings?.runCount)
      ? settings.runCount : d.runCount,
    stopOnDefeat: typeof settings?.stopOnDefeat === 'boolean'
      ? settings.stopOnDefeat : d.stopOnDefeat,
    autoStops: Object.fromEntries(AUTO_STOP_KEYS.map(k => [
      k, typeof stops[k] === 'boolean' ? stops[k] : d.autoStops[k],
    ])),
  };
}
