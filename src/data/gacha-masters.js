// 『境界列車と幻想の絵本』Phase 10 召喚（ガチャ）マスター。
// 通常召喚と国別限定召喚を同一のデータ形式で管理する。将来の国別限定
// 召喚は、ここへ1件追加するだけで追加できる（UI・抽選・保存検証は
// この定義を参照する）。
//
// 各ガチャの定義項目:
//   gachaId        安定ID（セーブの banner 状態キー。既存IDは変更しない）
//   name           表示名 / bannerTitle バナー見出し
//   kind           'normal' | 'limited'
//   countryId      対象国（通常召喚は null）
//   ticketId       使用チケットID（'summon' = 既存の召喚切符。新チケットは作らない）
//   active         開催中か（false は未開催表示・抽選不可）
//   rates          レアリティ別排出率（%・合計100）。同レアリティ内は均等抽選
//   poolCardIds    排出カードID一覧（明示リスト。null の場合は poolFaction
//                  の通常抽選プールから生成する）
//   poolFaction    poolCardIds が null のときの所属国フィルタ
//   bannerCardIds  バナーに大きく表示するカード絵のカードID
//   unlockCondition 解放条件（null = 無条件。将来の国解放等に使う）
//   pity           天井回数（null = 天井なし）
//   exchangePointsPerSummon 交換ポイント付与（0 = なし・指定交換不可）
//   text           説明文
//
// Phase 10 限定召喚の仕様:
// - 使用チケットは既存召喚切符と共通。入手方法は変更しない。
// - UR確定天井・確定枠・期間限定なし。既存交換ポイントは付与しない
//   （Phase 15 天井ポイントは全ガチャ共通仕様で別管理）。
// - 排出率 N70%（既存おもちゃN）/ R26%（既存おもちゃR）/
//   SR3%（新規SR3種・各1.00%）/ UR1%（新規UR4種・各0.25%）。
// - 既存SR・URは限定召喚に含めず、従来の入手経路を維持する。

export const GACHA_MASTERS = [
  { gachaId: 'normal', name: '通常召喚', bannerTitle: '時空召喚',
    kind: 'normal', countryId: null, ticketId: 'summon', active: true,
    rates: { N: 70, R: 23, SR: 6, UR: 1 },
    poolCardIds: null, poolFaction: 'neutral',
    bannerCardIds: [],
    unlockCondition: null,
    pity: 80, exchangePointsPerSummon: 1,
    text: '恒常召喚。無属性カードが排出されます（排出確率は仮値）。' },
  { gachaId: 'limited-neutral', name: '無属性限定召喚',
    bannerTitle: '星屑の羅針盤',
    kind: 'limited', countryId: null, ticketId: 'summon', active: true,
    rates: { N: 70, R: 26, SR: 3, UR: 1 },
    // 既存無属性N16種・R4種＋新規限定SR6種（各0.5%）・UR6種（各1/6%）。
    // 既存SR・URは含めない。レアリティ抽選（整数重み）→同レアリティ内
    // 均等抽選のため、個別率は丸め誤差なく SR各0.5%・UR各1/6% になる。
    poolCardIds: [
      // N（既存無属性16種）
      'neu_u01', 'neu_u02', 'neu_u03', 'neu_u04', 'neu_u05', 'neu_u06',
      'neu_u07', 'neu_s01', 'neu_s02', 'neu_s03', 'neu_s04', 'neu_s05',
      'neu_u10', 'neu_u11', 'neu_s07', 'neu_s08',
      // R（既存無属性4種）
      'neu_u08', 'neu_s06', 'neu_s09', 'neu_s10',
      // SR（新規限定6種・各0.5%）
      'neu_l01', 'neu_l02', 'neu_l03', 'neu_l04', 'neu_l05', 'neu_l06',
      // UR（新規限定6種・各1/6%）
      'neu_l07', 'neu_l08', 'neu_l09', 'neu_l10', 'neu_l11', 'neu_l12',
    ],
    poolFaction: 'neutral',
    bannerCardIds: ['neu_l01', 'neu_l03', 'neu_l04', 'neu_l06'],
    unlockCondition: null,
    pity: null, exchangePointsPerSummon: 0,
    text: '無属性の限定カード12種類が排出されます。確定枠はありません。天井ポイント交換があります。' },
  { gachaId: 'limited-toy', name: 'おもちゃの国限定召喚',
    bannerTitle: '終わらない人形劇',
    kind: 'limited', countryId: 'toy', ticketId: 'summon', active: true,
    rates: { N: 70, R: 26, SR: 3, UR: 1 },
    // 既存おもちゃN6種・R11種＋新規限定SR3種・UR4種（既存SR/URは含めない）
    poolCardIds: [
      // N（既存おもちゃの国）
      'toy_u01', 'toy_u02', 'toy_u03', 'toy_s01', 'toy_u09', 'toy_u10',
      // R（既存おもちゃの国）
      'toy_u04', 'toy_s02', 'toy_u05', 'toy_u11', 'toy_u12', 'toy_u13',
      'toy_u14', 'toy_s04', 'toy_s05', 'toy_s06', 'toy_s07',
      // SR（新規限定3種・各1.00%）
      'toy_s10', 'toy_u18', 'toy_u21',
      // UR（新規限定4種・各0.25%）
      'toy_u19', 'toy_u20', 'toy_u22', 'toy_s11',
    ],
    poolFaction: 'toy',
    bannerCardIds: ['toy_u20', 'toy_u22', 'toy_u19', 'toy_s11'],
    unlockCondition: null,
    pity: null, exchangePointsPerSummon: 0,
    text: 'おもちゃの国の限定カード7種類が排出されます。確定枠はありません。天井ポイント交換があります。' },
  { gachaId: 'limited-magic', name: '魔法の国限定召喚',
    bannerTitle: '禁書に刻まれた叡智',
    kind: 'limited', countryId: 'magic', ticketId: 'summon', active: true,
    // Phase 26: 魔法の国解放（おもちゃNormalクリア）と同時に開催。
    // 暫定: SR3%・UR1%（既存限定召喚と同率）。N/R枠は魔法通常N12/R14。Phase31で限定UR1種追加。
    // Phase 28 バナー名「禁書に刻まれた叡智」（バナー画像は未添付のため現行表示維持）。排出率は仮値。
    rates: { N: 70, R: 26, SR: 3, UR: 1 },
    poolCardIds: [
      'mgc_n01', 'mgc_n02', 'mgc_n03', 'mgc_n04', 'mgc_n05', 'mgc_n06',
      'mgc_n07', 'mgc_n08', 'mgc_n09', 'mgc_n10', 'mgc_n11', 'mgc_n12',
      'mgc_r01', 'mgc_r02', 'mgc_r03', 'mgc_r04', 'mgc_r05', 'mgc_r06',
      'mgc_r07', 'mgc_r08', 'mgc_r09', 'mgc_r10', 'mgc_r11', 'mgc_r12',
      'mgc_r13', 'mgc_r14',
      'mgc_sr05', 'mgc_sr06', 'mgc_sr07', 'mgc_sr08', 'mgc_sr09', 'mgc_sr10',
      'mgc_ur02', 'mgc_ur03', 'mgc_ur04', 'mgc_ur05', 'mgc_ur07',
    ],
    poolFaction: 'magic',
    bannerCardIds: ['mgc_ur03', 'mgc_ur05', 'mgc_sr07', 'mgc_ur04'],
    unlockCondition: 'magic-country-release',
    pity: null, exchangePointsPerSummon: 0,
    text: '魔法の国の限定カード11種類が排出されます（排出率は仮値）。' },
  { gachaId: 'limited-moonshadow', name: '月影の国限定召喚',
    bannerTitle: '紅月に咲く薔薇（仮）',
    kind: 'limited', countryId: 'moonshadow', ticketId: 'summon',
    // Phase 48: 一般公開への追加は正式承認後のため当面未開催（active:false）。
    // 構造・排出プール・天井ポイントは既存限定召喚と同一基盤で検証可能。
    active: false,
    rates: { N: 70, R: 26, SR: 3, UR: 1 },
    poolCardIds: [
      'moon_n01', 'moon_n02', 'moon_n03', 'moon_n04', 'moon_n05',
      'moon_n06', 'moon_n07', 'moon_n08', 'moon_n09', 'moon_n10',
      'moon_r01', 'moon_r02', 'moon_r03', 'moon_r04', 'moon_r05',
      'moon_r06', 'moon_r07', 'moon_r08', 'moon_r09', 'moon_r10',
      'moon_gsr01', 'moon_gsr02', 'moon_gsr03',
      'moon_gur01', 'moon_gur02', 'moon_gur03',
    ],
    poolFaction: 'moonshadow',
    bannerCardIds: ['moon_gur01', 'moon_gur03', 'moon_gsr03', 'moon_gur02'],
    unlockCondition: 'moonshadow-country-release',
    pity: null, exchangePointsPerSummon: 0,
    text: '月影の国の限定カード6種類が排出されます（未開催・排出率は仮値）。' },
  // 将来枠（未開催）。限定カードの追加開催はここへ定義を追加する。
  { gachaId: 'limited-card', name: '限定召喚（限定カード）',
    bannerTitle: '限定召喚',
    kind: 'limited', countryId: null, ticketId: 'summon', active: false,
    rates: { N: 70, R: 23, SR: 6, UR: 1 },
    poolCardIds: [], poolFaction: null,
    bannerCardIds: [],
    unlockCondition: null,
    pity: null, exchangePointsPerSummon: 0,
    text: '未開催。将来の限定召喚の管理基盤のみ（開催時期未確定）。' },
];

export const GACHA_IDS = GACHA_MASTERS.map(g => g.gachaId);
export const gachaMasterDef = gachaId =>
  GACHA_MASTERS.find(g => g.gachaId === gachaId) || null;

// 排出率の合計が100であること（データ不整合の早期検出用）
export function gachaRatesTotal(gacha) {
  return Object.values(gacha.rates).reduce((a, b) => a + b, 0);
}
