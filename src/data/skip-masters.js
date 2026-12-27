// Phase 06「回想の旅」設定データ。
// 報酬はユーザー承認済みの推奨案（Normal 1周あたり通常平均の約10%）。
// 数値はここで一元管理し、ロジックへ埋め込まない。Hard/上位は未実装のため
// データのみ用意し、実行可否は isPlayableCountryDifficulty で別途検証する。
export const SKIP_CONFIG = {
  provisional: true, // 仮値。実プレイの育成速度を見て調整可能な構造にする
  ticketName: '回想の切符',
  ticketGrant: { firstClear: 30, repeatClear: 10 },
  difficulties: {
    normal: { ticketCostPerRun: 1, rewardMultiplier: 1 },
    hard: { ticketCostPerRun: 2, rewardMultiplier: 2 },
    upper: { ticketCostPerRun: 3, rewardMultiplier: 3 },
  },
  runCountOptions: [1, 3, 5, 10],
  baseReward: { coins: 6, fragments: 10, memory: 1, exp: 30 },
  cardDraw: {
    rarity: { N: 35, R: 10, none: 55 },
    // 対象国の所属カード70% / 無属性30%（通常戦の所属比に合わせる）
    faction: { country: 70, neutral: 30 },
  },
  // 限定カードはN/Rであっても排出対象外。将来の限定N/Rはここへ追加するか
  // CARD_POOL 側の skipExcluded フラグで除外する。
  excludedCardIds: ['toy_s10', 'toy_u18', 'toy_u19', 'toy_u20', 'toy_u21',
    'toy_u22', 'toy_s11',
    'neu_l01', 'neu_l02', 'neu_l03', 'neu_l04', 'neu_l05', 'neu_l06', 'neu_l07', 'neu_l08', 'neu_l09', 'neu_l10', 'neu_l11', 'neu_l12',
    'mgc_sr01', 'mgc_ur01', 'mgc_sr05', 'mgc_sr06', 'mgc_sr07', 'mgc_sr08',
    'mgc_sr09', 'mgc_sr10', 'mgc_ur02', 'mgc_ur03', 'mgc_ur04', 'mgc_ur05',
    'moon_gsr01', 'moon_gsr02', 'moon_gsr03', 'moon_gur01', 'moon_gur02', 'moon_gur03'], // Phase 10/12 限定召喚19種を明示除外
};

export function skipDifficultyConfig(difficulty) {
  return Object.hasOwn(SKIP_CONFIG.difficulties, difficulty)
    ? SKIP_CONFIG.difficulties[difficulty] : null;
}

// 難易度補正後の1周あたり固定報酬（端数は切り捨て）。
export function skipBaseReward(difficulty) {
  const cfg = skipDifficultyConfig(difficulty);
  if (!cfg) return null;
  const m = cfg.rewardMultiplier;
  return Object.fromEntries(Object.entries(SKIP_CONFIG.baseReward)
    .map(([k, v]) => [k, Math.floor(v * m)]));
}
