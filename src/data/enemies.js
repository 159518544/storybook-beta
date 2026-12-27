// 『境界列車と幻想の絵本』Phase 02 敵マスター（おもちゃの国）
// 指示書6.1/6.2の初期仮値。デッキは各20枚・同一カード3枚以内。
// 迷子の紙兵のデッキはPhase 01.1のENEMY_DECKと同一構成。

const deck = (pairs) => pairs.flatMap(([cardId, n]) => Array(n).fill(cardId));

export const ENEMIES = [
  {
    enemyId: 'lost-paper-soldier',
    name: '迷子の紙兵',
    kind: 'normal',
    maxHp: 14,
    // Phase 01.1 ENEMY_DECK相当
    deck: deck([
      ['neu_u01', 3], ['neu_u02', 3], ['neu_u03', 3], ['neu_u04', 2],
      ['neu_u06', 3], ['neu_u07', 2], ['neu_s01', 2], ['neu_s03', 1], ['neu_s04', 1],
    ]),
    aiStyle: 'basic',
    leaderId: 'lost-paper-soldier',
    boss: null,
    text: '絵本のページから迷い出た紙の兵士。基本的な展開で挑んでくる。敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚する（1ターン最大1回。除外は破壊扱いにしない）。',
  },
  {
    enemyId: 'plush-gatekeeper',
    name: 'ぬいぐるみの門番',
    kind: 'normal',
    maxHp: 12,
    deck: deck([
      ['neu_u01', 2], ['neu_u03', 2], ['toy_u02', 3], ['neu_u06', 2], ['neu_u07', 2],
      ['toy_u01', 2], ['neu_s01', 2], ['neu_s03', 2], ['neu_s04', 2], ['neu_s05', 1],
    ]),
    aiStyle: 'defense',
    leaderId: 'plush-gatekeeper',
    boss: null,
    text: 'おもちゃの国の門を守るぬいぐるみ。防壁と回復で粘り強く守る。敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚する（1ターン最大1回。除外は破壊扱いにしない）。',
  },
  {
    enemyId: 'windup-playmate',
    name: 'ぜんまいの遊び相手',
    kind: 'normal',
    maxHp: 14,
    deck: deck([
      ['toy_u01', 3], ['toy_u03', 3], ['toy_s01', 3], ['toy_u02', 2], ['neu_u03', 2],
      ['toy_u04', 2], ['neu_s01', 2], ['neu_s03', 2], ['neu_s05', 1],
    ]),
    aiStyle: 'swarm',
    leaderId: 'windup-playmate',
    boss: null,
    text: 'ぜんまいを巻いては遊び相手を探す人形。小型人形を次々に展開する。敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚する（1ターン最大1回。除外は破壊扱いにしない）。',
  },
  {
    enemyId: 'toy-train-conductor',
    name: '玩具列車の車掌',
    kind: 'elite',
    maxHp: 20,
    deck: deck([
      ['toy_u01', 3], ['neu_u04', 3], ['neu_u02', 3], ['toy_u03', 2], ['toy_u04', 2],
      ['toy_s01', 2], ['neu_s01', 2], ['neu_s03', 2], ['neu_s05', 1],
    ]),
    aiStyle: 'aggro',
    leaderId: 'toy-train-conductor',
    boss: null,
    text: '玩具列車を率いる車掌。即時攻撃と盤面強化で一気に攻め立てる。敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚する（1ターン最大1回。除外は破壊扱いにしない）。',
  },
  {
    enemyId: 'clockwork-knight-captain',
    name: 'からくり騎士団長',
    kind: 'elite',
    maxHp: 22,
    deck: deck([
      ['toy_u01', 2], ['toy_u02', 2], ['toy_u03', 3], ['toy_s01', 2], ['toy_u05', 2],
      ['toy_s02', 2], ['toy_u06', 2], ['toy_s03', 1], ['neu_s01', 2], ['neu_s03', 1], ['neu_s05', 1],
    ]),
    aiStyle: 'combo',
    leaderId: 'clockwork-knight-captain',
    boss: null,
    text: 'からくり騎士団を率いる団長。破壊と再利用の連携で盤面を制する。敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚する（1ターン最大1回。除外は破壊扱いにしない）。',
  },
  {
    enemyId: 'plush-guardian',
    name: 'ぬいぐるみの守護者',
    kind: 'midboss',
    maxHp: 18,
    deck: deck([
      ['toy_u02', 3], ['neu_u06', 3], ['neu_u07', 2], ['toy_u01', 3], ['toy_u03', 2],
      ['toy_s01', 1], ['neu_s01', 2], ['neu_s04', 2], ['neu_s03', 1], ['neu_s05', 1],
    ]),
    aiStyle: 'defense',
    leaderId: 'plush-guardian',
    boss: 'mid',
    text: '巨大なぬいぐるみの守護者。防壁の突破を試す中ボス。戦闘開始時と自身の4・8・12…ターン開始時に小型ぬいぐるみを呼ぶ。敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚する（1ターン最大1回。除外は破壊扱いにしない）。',
  },
  {
    enemyId: 'forgotten-doll-girl',
    name: '忘れられた人形の少女',
    kind: 'finalboss',
    maxHp: 32, // Phase 03.3H: 24→32（覚醒強化に伴う）
    deck: deck([
      ['toy_u01', 2], ['toy_u02', 2], ['toy_u03', 3], ['toy_s01', 2], ['toy_u04', 2],
      ['toy_s02', 2], ['toy_u05', 2], ['toy_u06', 1], ['toy_s03', 1], ['neu_s01', 2], ['neu_s05', 1],
    ]),
    aiStyle: 'adaptive',
    leaderId: 'forgotten-doll-girl',
    boss: 'final',
    text: '持ち主から忘れられた人形の少女。仲間の玩具を手放せず修理して守り続ける最終ボス。HP16以下で覚醒「忘れられたお友達（仮）」が予約される。敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚する（1ターン最大1回。除外は破壊扱いにしない）。',
  },
];
for (const e of ENEMIES) e.countryId = 'toy';

// Phase 21 魔法の国 敵マスター（通常4・強敵2・中ボス相当1）。
// 正式ルート・報酬・最終ボスは未確定のため通常出発（おもちゃの国ラン）には
// 混入させず、DEV検証と将来の魔法の国ルート接続点として登録する。
// デッキは既存魔法カード（通常28種のみ、限定・生成専用は含めない）から
// 戦術タグに沿って20枚・同一3枚以内で構成。カード性能は変更していない。
// 人形合成（fusionSide）はおもちゃの国敵専用のため魔法敵には付与しない。
export const MAGIC_ENEMIES = [
  {
    enemyId: 'lost-magic-creature', initialCircle: 'flame', name: '迷子の魔法生物', kind: 'normal',
    countryId: 'magic', maxHp: 16, tacticTags: ['swarm'],
    // Phase 24 ユーザー確定デッキ（フォロワー13・スペル7）
    deck: deck([
      ['mgc_n01', 3], ['mgc_n02', 3], ['mgc_n03', 2], ['neu_u01', 3],
      ['neu_u03', 2], ['mgc_n05', 2], ['mgc_n12', 2], ['mgc_n06', 2],
      ['mgc_n10', 1],
    ]),
    aiStyle: 'swarm', leaderId: 'lost-magic-creature', boss: null,
    text: '学院から迷い出た小さな魔法生物。小型フォロワーと魔法生物の召喚で盤面を広げる。',
  },
  {
    enemyId: 'runaway-student', initialCircle: 'flame', name: '暴走した学院生', kind: 'normal',
    countryId: 'magic', maxHp: 18, tacticTags: ['chain'],
    deck: deck([
      ['mgc_n05', 3], ['mgc_n06', 3], ['mgc_n07', 3], ['mgc_n08', 3],
      ['mgc_r02', 2], ['mgc_n02', 2], ['mgc_n03', 2], ['mgc_r08', 2],
    ]),
    aiStyle: 'combo', leaderId: 'runaway-student', boss: null,
    text: '魔力の制御を失った学院生。低コストスペルを連打して魔力連鎖を伸ばす。',
  },
  {
    enemyId: 'academy-guard', initialCircle: 'flame', name: '魔導学院の警備兵', kind: 'normal',
    countryId: 'magic', maxHp: 20, tacticTags: ['guard'],
    deck: deck([
      ['mgc_r03', 3], ['mgc_n09', 3], ['mgc_n10', 2], ['mgc_n02', 2],
      ['mgc_n04', 2], ['mgc_r05', 2], ['mgc_n05', 2], ['mgc_n11', 2],
      ['mgc_n01', 2],
    ]),
    aiStyle: 'defense', leaderId: 'academy-guard', boss: null,
    text: '魔導学院を守る警備兵。防壁と回復で守りを固める。',
  },
  {
    enemyId: 'forgotten-chant-spirit', initialCircle: 'flame', name: '忘れられた詠唱精霊',
    kind: 'normal', countryId: 'magic', maxHp: 20, tacticTags: ['chant'],
    deck: deck([
      ['mgc_n10', 3], ['mgc_n11', 3], ['mgc_n12', 3], ['mgc_r06', 2],
      ['mgc_r10', 2], ['mgc_r11', 2], ['mgc_n04', 2], ['mgc_r01', 2],
      ['mgc_n08', 1],
    ]),
    aiStyle: 'combo', leaderId: 'forgotten-chant-spirit', boss: null,
    text: '詠唱の途中で忘れられた精霊。詠唱スペルを重ねて発動を狙う。',
  },
  {
    enemyId: 'forbidden-giant', initialCircle: 'healing', name: '禁忌の魔導巨兵', kind: 'elite',
    countryId: 'magic', maxHp: 26, tacticTags: ['large', 'guard'],
    deck: deck([
      ['mgc_n04', 3], ['mgc_r05', 3], ['mgc_r03', 3], ['mgc_n09', 2],
      ['mgc_r04', 2], ['mgc_r11', 2], ['mgc_n12', 2], ['mgc_sr01', 2],
      ['mgc_n10', 1],
    ]),
    aiStyle: 'defense', leaderId: 'forbidden-giant', boss: null,
    text: '禁書保管庫を守る魔導巨兵。大型フォロワーと防壁で圧力をかける強敵。',
  },
  {
    enemyId: 'forbidden-witch', initialCircle: 'flame', name: '禁術に溺れた魔女', kind: 'elite',
    countryId: 'magic', maxHp: 24, tacticTags: ['chain', 'direct-damage'],
    deck: deck([
      ['mgc_n05', 3], ['mgc_n07', 3], ['mgc_r08', 3], ['mgc_sr02', 2],
      ['mgc_r02', 2], ['mgc_n06', 2], ['mgc_n03', 2], ['mgc_sr04', 1],
      ['mgc_r07', 2],
    ]),
    aiStyle: 'combo', leaderId: 'forbidden-witch', boss: null,
    text: '禁術に溺れた魔女。魔力連鎖を伸ばし、直接ダメージで押し切る強敵。',
  },
  {
    // Phase 24 正式名「禁書の守護者・グリモア」
    enemyId: 'forbidden-grimoire-guardian', initialCircle: 'healing', name: '禁書の守護者・グリモア',
    kind: 'midboss', countryId: 'magic', maxHp: 30,
    tacticTags: ['chant', 'aoe', 'guard'],
    deck: deck([
      ['mgc_n11', 3], ['mgc_r10', 3], ['mgc_r03', 3], ['mgc_n09', 2],
      ['mgc_r05', 2], ['mgc_sr01', 2], ['mgc_r06', 2], ['mgc_n04', 2],
      ['mgc_n10', 1],
    ]),
    aiStyle: 'adaptive', leaderId: 'forbidden-grimoire-guardian',
    boss: null, // おもちゃ中ボスの生成能力とは別物（boss:'mid' は使わない）
    ability: { abilityId: 'forbidden-release', name: '禁書解放',
      chantTurns: 3, effect: 'damageAllEnemyUnits', value: 3,
      text: '戦闘開始時に3ターンの詠唱「禁書解放」を設置する。発動時、敵フォロワー全体に3ダメージ。詠唱妨害可能。' },
    text: '禁書保管庫の守護者・グリモア（中ボス）。固有能力「禁書解放」：戦闘開始時に3ターンの詠唱を設置し、発動時に敵フォロワー全体に3ダメージを与える。詠唱妨害可能。',
  },
  {
    // Phase 24 最終ボス正式名「天才魔法少女」HP36。
    // 覚醒前・覚醒後とも提供2枚目の衣装を使用（ユーザー指示）。
    // 通常出発は未解放のまま（DEV確認用）。
    enemyId: 'magic-final-boss', initialCircle: 'knowledge', name: '天才魔法少女',
    kind: 'finalboss', countryId: 'magic', maxHp: 36,
    tacticTags: ['chain', 'chant', 'guard'],
    deck: deck([
      ['mgc_n05', 2], ['mgc_n06', 2], ['mgc_n07', 2], ['mgc_r02', 2],
      ['mgc_r03', 2], ['mgc_r05', 2], ['mgc_sr01', 2], ['mgc_sr02', 1],
      ['mgc_sr03', 1], ['mgc_n11', 2], ['mgc_r10', 1], ['mgc_n09', 1],
    ]),
    aiStyle: 'adaptive', leaderId: 'magic-final-boss',
    boss: null, // おもちゃ最終ボスの覚醒/再召喚ロジックとは別物
    awakening: { awakeningId: 'magic-final-boss-awakening',
      name: '世界改変の詠唱', thresholdRatio: 0.5,
      chantCardId: 'mgc_t06', chantTurns: 3,
      protectedFromOwnerShorten: true, protectedFromOwnerInstant: true,
      text: 'HP50%以下で覚醒し「世界改変の詠唱」（詠唱3・仮効果）を設置する。ボス自身による詠唱短縮・即時発動の対象外（対処時間を確保）。' },
    // Phase 25: 全魔法敵が初期魔法陣を持つ。魔力ゲージは敵なし。
    text: '天才魔法少女（最終ボス、HP36）。知識の魔法陣を初期設置し、覚醒時に魔法陣をLv+1して「世界改変の詠唱」を設置する。',
  },
];
for (const e of MAGIC_ENEMIES) {
  // Phase 25: 魔力ゲージは敵なし。全敵が初期魔法陣（initialCircle）を持つ。
  e.usesMagicGauge = false;
  e.usesMagicCircle = true;
  e.usesChain = true; e.usesChant = true; // 魔力連鎖・詠唱は全敵使用可
}

// Phase 48 月影の国 敵マスター（通常4・強敵2・中ボス1・最終ボス1）。
// 敵詳細は別途指示のため仮名・仮性能・仮デッキ。デッキは月影通常30種＋
// 無属性のみ20枚・同一3枚以内（限定6種・生成専用は含めない）。
// Lv配分は魔法の国準拠（通常全Lv1／強敵全Lv5／中ボスLv1×5・Lv5×10・
// Lv10×5／最終ボスLv5×10・Lv10×10）を暫定採用。
export const MOONSHADOW_ENEMIES = [
  { enemyId: 'moonshadow-frightened-maid', name: '怯える使用人（仮）',
    kind: 'normal', countryId: 'moonshadow', maxHp: 16,
    tacticTags: ['heal', 'day'],
    deck: deck([
      ['moon_n01', 3], ['moon_n06', 3], ['moon_n05', 2], ['moon_n08', 2],
      ['moon_n10', 2], ['moon_n02', 2], ['neu_u01', 3], ['neu_u03', 2],
      ['moon_r01', 1],
    ]),
    aiStyle: 'defense', leaderId: 'moonshadow-frightened-maid', boss: null,
    text: '夜の王都に怯える使用人（仮構成）。昼の回復で耐える。' },
  { enemyId: 'moonshadow-silver-squire', name: '白銀の従騎士（仮）',
    kind: 'normal', countryId: 'moonshadow', maxHp: 18,
    tacticTags: ['guard', 'day'],
    deck: deck([
      ['moon_n02', 3], ['moon_r02', 2], ['moon_n01', 2], ['moon_r10', 2],
      ['moon_n10', 2], ['neu_u06', 3], ['neu_u01', 3], ['moon_n06', 2],
      ['moon_n08', 1],
    ]),
    aiStyle: 'defense', leaderId: 'moonshadow-silver-squire', boss: null,
    text: '白銀騎士団の従騎士（仮構成）。昼の防壁で守る。' },
  { enemyId: 'moonshadow-capital-servant', name: '王都の執事長（仮）',
    kind: 'normal', countryId: 'moonshadow', maxHp: 20,
    tacticTags: ['dual-form'],
    deck: deck([
      ['moon_n05', 3], ['moon_r01', 2], ['moon_r05', 2], ['moon_n03', 3],
      ['moon_n09', 2], ['moon_n04', 2], ['neu_u03', 3], ['moon_n07', 2],
      ['moon_r08', 1],
    ]),
    aiStyle: 'adaptive', leaderId: 'moonshadow-capital-servant', boss: null,
    text: '昼と夜で姿を変える王都の執事長（仮構成）。' },
  { enemyId: 'moonshadow-redmoon-hunter', name: '紅月の狩人（仮）',
    kind: 'normal', countryId: 'moonshadow', maxHp: 20,
    tacticTags: ['night', 'lifesteal'],
    deck: deck([
      ['moon_r03', 3], ['moon_n03', 3], ['moon_n09', 3], ['moon_n04', 2],
      ['moon_r08', 2], ['moon_n07', 2], ['neu_u04', 3], ['moon_r06', 2],
    ]),
    aiStyle: 'aggro', leaderId: 'moonshadow-redmoon-hunter', boss: null,
    text: '夜に獲物を追う狩人（仮構成）。夜の疾走と吸血で攻める。' },
  { enemyId: 'moonshadow-silver-paladin', name: '白銀の聖騎士長（仮）',
    kind: 'elite', countryId: 'moonshadow', maxHp: 26,
    tacticTags: ['guard', 'day'],
    deck: deck([
      ['moon_r02', 3], ['moon_n02', 3], ['moon_ur02', 1], ['moon_r10', 2],
      ['moon_n06', 2], ['moon_n10', 2], ['neu_u06', 3], ['moon_r01', 2],
      ['moon_n08', 2],
    ]),
    aiStyle: 'defense', leaderId: 'moonshadow-silver-paladin', boss: null,
    text: '白銀騎士団を率いる聖騎士長（仮構成）。昼に強い防壁型の強敵。' },
  { enemyId: 'moonshadow-masked-hostess', name: '仮面舞踏会の女主人（仮）',
    kind: 'elite', countryId: 'moonshadow', maxHp: 24,
    tacticTags: ['dual-form', 'summon'],
    deck: deck([
      ['moon_sr01', 2], ['moon_n05', 3], ['moon_n03', 3], ['moon_r05', 2],
      ['moon_n09', 2], ['moon_r04', 2], ['moon_sr03', 2], ['moon_n04', 2],
      ['moon_r09', 1], ['moon_n07', 1],
    ]),
    aiStyle: 'combo', leaderId: 'moonshadow-masked-hostess', boss: null,
    text: '仮面舞踏会を取り仕切る女主人（仮構成）。昼夜で従者を呼び分ける強敵。' },
  { enemyId: 'moonshadow-masked-count', name: '仮面の伯爵（仮）',
    kind: 'midboss', countryId: 'moonshadow', maxHp: 30,
    tacticTags: ['dual-form', 'self-harm'],
    deck: deck([
      ['moon_r05', 3], ['moon_sr02', 2], ['moon_r06', 2], ['moon_n04', 3],
      ['moon_r07', 2], ['moon_sr04', 1], ['moon_n09', 2], ['moon_r01', 2],
      ['moon_n07', 2], ['moon_r09', 1],
    ]),
    aiStyle: 'adaptive', leaderId: 'moonshadow-masked-count', boss: null,
    text: '昼は貴族、夜は吸血鬼の仮面の伯爵（仮構成・中ボス）。自傷と血の契約で圧力をかける。' },
  // Phase 54 ロゼリア・ヴァルクレア最終ボス確定仕様（2026-12-26）。
  // 通常形態「白薔薇の令嬢」HP32、HP16以下で覚醒「紅月の吸血姫」HP18。
  // 覚醒条件を超えたダメージは覚醒後HPへ引き継ぐ（追加暫定仕様）。
  // デッキ25枚全Lv10。限定カード2種を含むボス専用デッキで、
  // 通常報酬・ガチャへは混入しない（報酬プールは月影通常30種のみ）。
  { enemyId: 'roselia-final-boss', name: 'ロゼリア・ヴァルクレア',
    formName: '白薔薇の令嬢', awakenedFormName: '紅月の吸血姫',
    kind: 'finalboss', countryId: 'moonshadow', maxHp: 32,
    tacticTags: ['day-night', 'self-harm', 'lifesteal'],
    deckLevel: 10,
    deck: deck([
      ['moon_n04', 3], ['moon_n05', 3], ['moon_sr03', 3], ['moon_r01', 3],
      ['moon_sr04', 2], ['moon_sr01', 3], ['moon_gsr03', 2], ['moon_ur02', 2],
      ['moon_ur01', 2], ['moon_gsr02', 2],
    ]),
    aiStyle: 'adaptive', leaderId: 'roselia-final-boss', boss: null,
    awakening: { awakeningId: 'roselia-awakening',
      name: '紅月の覚醒', thresholdHp: 16, awakenedMaxHp: 18,
      normalName: '白薔薇の令嬢', awakenedName: '紅月の吸血姫',
      forceDayNight: 'night', bloodCrystalOnAwakening: 5,
      overflowDamageCarry: true,
      text: 'HP16以下で1回だけ覚醒し「紅月の吸血姫」（HP18）になる。戦場を強制的に夜へ切り替え、血晶を5まで獲得し、専用パッシブ・アクティブへ変更する。覚醒条件を超えたダメージは覚醒後HPへ引き継ぐ。' },
    bloodCrystal: { initial: 1, max: 5, gainPerTurnCap: 3 },
    leaderPassive: { name: '昼夜の境界', trigger: 'onTurnEnd',
      target: 'none', condition: null, effect: 'roseliaDayNightBoundary',
      value: 1,
      text: '自分のターン終了時、昼なら自分のリーダーのHPを1回復し、夜ならランダムな敵フォロワー1体に1ダメージ（敵フォロワーがいない場合は不発）。' },
    awakenedLeaderPassive: { name: '血の渇望／月下の支配',
      trigger: 'passive', target: 'none', condition: null,
      effect: 'roseliaAwakenedPassives', value: 1,
      text: '「血の渇望」自分のリーダーが自傷するたび、ランダムな敵フォロワー1体に1ダメージ（1ターン1回）。「月下の支配」夜の間、自分が各ターン最初に召喚したフォロワーに疾走を付与する（1ターン1体まで）。' },
    leaderSkill: { name: '月影の支配者', effect: 'toggleDayNightDraw',
      value: 1, cost: 0, bloodCrystalCost: 3, oncePerTurn: true,
      text: '血晶3消費：昼夜を切り替え、カードを1枚引く（1ターン1回）' },
    awakenedLeaderSkill: { name: '終わらない夜', effect: 'endlessNight',
      value: 2, cost: 0, bloodCrystalCost: 4, oncePerTurn: true,
      text: '血晶4消費：戦場を夜に変更し、敵リーダーと敵フォロワーすべてに2ダメージ。自分のリーダーのHPを2回復する（1ターン1回）。' },
    text: '人間と吸血鬼の混血の令嬢。通常形態「白薔薇の令嬢」（HP32）は昼夜の境界で粘り、HP16以下で「紅月の吸血姫」（HP18）へ覚醒して強制的に夜へ切り替える最終ボス。' },
];
export const MOONSHADOW_ENEMY_IDS = MOONSHADOW_ENEMIES.map((e) => e.enemyId);
export const MOONSHADOW_NORMAL_ENEMY_IDS = MOONSHADOW_ENEMIES
  .filter((e) => e.kind === 'normal').map((e) => e.enemyId);
export const MOONSHADOW_ELITE_ENEMY_IDS = MOONSHADOW_ENEMIES
  .filter((e) => e.kind === 'elite').map((e) => e.enemyId);
export const MOONSHADOW_MIDBOSS_ENEMY_ID = 'moonshadow-masked-count';
export const MOONSHADOW_FINALBOSS_ENEMY_ID = 'roselia-final-boss';

export const ALL_ENEMIES = [...ENEMIES, ...MAGIC_ENEMIES, ...MOONSHADOW_ENEMIES];
export const MAGIC_ENEMY_IDS = MAGIC_ENEMIES.map((e) => e.enemyId);
export const MAGIC_NORMAL_ENEMY_IDS = MAGIC_ENEMIES
  .filter((e) => e.kind === 'normal').map((e) => e.enemyId);
export const MAGIC_ELITE_ENEMY_IDS = MAGIC_ENEMIES
  .filter((e) => e.kind === 'elite').map((e) => e.enemyId);
export const MAGIC_MIDBOSS_ENEMY_ID = 'forbidden-grimoire-guardian';
export const MAGIC_FINALBOSS_ENEMY_ID = 'magic-final-boss';

// Phase 40 おもちゃの国Hard最終ボス（ユーザー設計 2026-12-25）。
// Phase 41決定: 通常形態HP40、覚醒形態HP20（覚醒時に最大HP・現在HPを20へ
// 切り替える。覚醒条件HP16以下は維持）。「終演へのカウントダウン」は
// 基礎コスト6へ正式変更済み（Lv10成長で5）。
export const TOY_HARD_BOSS = {
  enemyId: 'forgotten-doll-girl',
  name: '人形の少女',
  awakenedName: '忘れられたお友達',
  maxHp: 40, // Phase 41決定
  awakenedMaxHp: 20, // Phase 41決定（覚醒時に最大HP・現在HP20）
  awakeningThresholdHp: 16,
  awakeningSummonCount: 3,
  awakeningBuffAtk: 2,
  awakeningBuffHp: 2,
  reviveTurns: [3, 6, 9, 12],
  reviveMaxCost: 4,
  reviveMaxCount: 4,
  appearance: {
    normalAssetId: 'char.doll-girl-maid',
    // 覚醒後専用素材が未提供のため初期スキンを代用。素材ID差し替えで変更可能。
    awakenedAssetId: 'char.toy-doll-girl',
  },
  deckEntries: [
    ['toy_s01', 3, 10], ['toy_u03', 3, 10], ['neu_u04', 3, 10],
    ['toy_u06', 3, 10], ['toy_u08', 3, 10], ['toy_u16', 3, 10],
    ['toy_s11', 1, 10], ['toy_u19', 1, 10], ['toy_u07', 3, 10],
    ['toy_u20', 1, 1], ['toy_u22', 1, 10],
  ],
};
TOY_HARD_BOSS.deck = TOY_HARD_BOSS.deckEntries.flatMap(([id, n]) => Array(n).fill(id));
TOY_HARD_BOSS.deckLevels = TOY_HARD_BOSS.deckEntries.flatMap(([, n, lv]) => Array(n).fill(lv));
export const TOY_HARD_BOSS_PUBLIC_INFO = {
  name: TOY_HARD_BOSS.name,
  tactics: '高Lvの人形展開と墓地再召喚で盤面を維持し、覚醒後は全体強化で押し切る直接対決。',
  abilities: [
    '最大HP40。戦闘開始時に小型人形（1/1）1体を召喚',
    'デッキ25枚。原初の傀儡・ノクス1枚を除きLv10性能',
    '自身の3・6・9・12ターン開始時に墓地のコスト4以下ユニット1体を再召喚（最大4回）',
    '覚醒「忘れられたお友達」：HP16以下になると次の自身ターン開始時にHP20となり、小型ぬいぐるみ（1/3・防壁）を最大3体召喚し、味方ユニット全体+2/+2（1回だけ）',
    '敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚する（1ターン最大1回）',
  ],
  publicCards: ['toy_s01', 'toy_u16', 'toy_u07'],
  hints: ['全体ダメージで小型人形をまとめて処理しよう',
          'HP16以下にした次の敵ターンにHP20へ覚醒し、防壁のクマが増えて全体が+2/+2される',
          '墓地再召喚は3ターンごとに最大4回。コスト4以下のユニットを墓地に残さない除去も有効'],
};

// ボス前準備画面の公開情報（代表カードのみ。山札順・手札・全デッキは公開しない）
export const BOSS_PUBLIC_INFO = {
  'plush-guardian': {
    tactics: '防壁と回復で守りを固め、小型ぬいぐるみで盤面を埋める防御型。',
    abilities: [
      '戦闘開始時に小型ぬいぐるみ（1/3・防壁）1体を召喚',
      'デッキ20枚中10枚はLv5性能（防壁と回復を優先）',
      '自身の4・8・12…ターン開始時に小型ぬいぐるみ1体を生成（空き枠のみ）',
      '敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚する（1ターン最大1回。除外は破壊扱いにしない）。',
    ],
    publicCards: ['toy_u02', 'neu_u06', 'neu_u07'],
    hints: ['防壁を除去できるダメージスペルや、攻撃力の高いユニットを用意しよう',
            '生成される小型ぬいぐるみはHP3。全体ダメージが有効'],
  },
  'forgotten-doll-girl': {
    tactics: '小型人形の展開と再召喚で盤面を維持し、全体強化で押し切る連携型。',
    abilities: [
      '最大HP32。戦闘開始時に小型人形（1/1）1体を召喚',
      'デッキ全20枚がLv5性能',
      '自身の4・8・12ターン開始時に墓地のコスト3以下ユニット1体を再召喚（最大3回）',
      '覚醒「忘れられたお友達（仮）」：HP16以下になると次の自身ターン開始時に小型ぬいぐるみ（1/3・防壁）を最大3体召喚し、味方ユニット全体+1/+2（1回だけ）',
      '再召喚と覚醒が重なった場合は、再召喚→覚醒召喚→全体強化の順に処理される',
      '敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚する（1ターン最大1回。除外は破壊扱いにしない）。処理順は再召喚→覚醒→人形合成で、合成素材はターン開始時点の小型人形のみ',
    ],
    publicCards: ['toy_u03', 'toy_s02', 'toy_u06'],
    hints: ['全体ダメージで小型人形をまとめて処理しよう',
            'HP16以下にした次の敵ターンに防壁のクマが増えて全体が強化される。盤面を空にしておくと安全',
            '覚醒直前に敵盤面を埋めさせると召喚数は減るが、既存ユニットへの+1/+2は避けられない'],
  },
  'forbidden-grimoire-guardian': {
    tactics: '禁書解放の詠唱と防壁・回復で守る中ボス。',
    abilities: [
      '最大HP30。戦闘開始時に3ターン詠唱「禁書解放」を設置（敵フォロワー全体に3ダメージ、詠唱妨害可能）',
      '初期魔法陣「癒しの魔法陣」：ターン終了時HP2回復',
    ],
    publicCards: ['mgc_r03', 'mgc_sr01', 'mgc_r10'],
    hints: ['詠唱妨害で禁書解放を止めよう', '回復魔法陣があるため短期決戦が有効'],
  },
  'magic-final-boss': {
    tactics: '知識の魔法陣で手札を増やし、覚醒詠唱で盤面を覆す最終ボス。',
    abilities: [
      '最大HP36。初期魔法陣「知識の魔法陣」：毎ターン最初のスペル使用時1枚ドロー',
      'HP50%以下で覚醒し魔法陣がLv+1（知識ならドロー+1枚）になり「世界改変の詠唱」を設置。ボス自身の短縮・即時発動対象外',
    ],
    publicCards: ['mgc_sr01', 'mgc_sr02', 'mgc_r10'],
    hints: ['覚醒前に盤面と手札を整えよう', '詠唱妨害を覚醒詠唱に温存するのも有効'],
  },
};

BOSS_PUBLIC_INFO['moonshadow-masked-count'] = {
  tactics: '昼夜で姿を変え、自傷と血の契約で圧力をかける中ボス（仮構成）。',
  abilities: [
    '最大HP30（仮）。昼夜に応じて性能が変わるフォロワーを使う',
    '自傷するたびに敵へダメージを与えるフォロワーと血の契約を持つ',
  ],
  publicCards: ['moon_r05', 'moon_sr02', 'moon_sr04'],
  hints: ['夜の強化を昼への切替で抑えよう', '血の契約は同名重複しないが解除手段は限られる'],
};
BOSS_PUBLIC_INFO['roselia-final-boss'] = {
  tactics: '昼夜の境界で粘り、覚醒後は夜と疾走付与で押し切る最終ボス。',
  abilities: [
    '通常形態「白薔薇の令嬢」HP32。デッキ25枚（全てLv10性能）',
    'パッシブ「昼夜の境界」：自分のターン終了時、昼はHP1回復、夜はランダムな敵フォロワー1体に1ダメージ',
    'アクティブ「月影の支配者」：血晶3消費で昼夜切替＋1ドロー（1ターン1回）',
    '覚醒「紅月の覚醒」：HP16以下で「紅月の吸血姫」HP18へ覚醒し、強制的に夜へ切り替え、血晶を5まで獲得する（1回だけ。超過ダメージは覚醒後HPへ引き継ぐ）',
    '覚醒パッシブ「血の渇望」：自傷のたびランダムな敵フォロワー1体に1ダメージ（1ターン1回）。「月下の支配」：夜の間、各ターン最初に召喚したフォロワーに疾走付与',
    '覚醒アクティブ「終わらない夜」：血晶4消費で夜に変更し、敵全体に2ダメージ、自分のHP2回復（1ターン1回）',
  ],
  publicCards: ['moon_n04', 'moon_sr01', 'moon_ur01'],
  hints: ['覚醒で強制的に夜になるため、夜に強い敵フォロワーへの対処を用意しよう',
          '覚醒後は最初に召喚されたフォロワーが疾走を持つ。防壁で受け止めよう',
          '大きな一撃の超過ダメージは覚醒後HPへ引き継がれる'],
};

export const ENEMY_MAP = Object.fromEntries(
  ALL_ENEMIES.map((e) => [e.enemyId, e]));

export function getEnemy(enemyId) {
  const enemy = ENEMY_MAP[enemyId];
  if (!enemy) throw new Error(`unknown enemyId: ${enemyId}`);
  return enemy;
}

export const NORMAL_ENEMY_IDS = ENEMIES.filter((e) => e.kind === 'normal').map((e) => e.enemyId);
export const ELITE_ENEMY_IDS = ENEMIES.filter((e) => e.kind === 'elite').map((e) => e.enemyId);
export const MIDBOSS_ENEMY_ID = 'plush-guardian';
export const FINALBOSS_ENEMY_ID = 'forgotten-doll-girl';

// Phase 04.1 敵デッキのカードレベル（デッキと平行配列、決定的）。
// 通常敵: 全20枚Lv1 / 強敵: Lv5 6枚+Lv1 14枚 / 中ボス: Lv5 10枚+Lv1 10枚 /
// 最終ボス: 全20枚Lv5。Lv5化は敵の特徴に合うカードを優先する。
export const ENEMY_LEVEL5_PRIORITY = {
  'toy-train-conductor': {
    reason: '速攻型: 即時攻撃の銀翼の駆け手、全体攻撃強化の鼓笛隊、除去のインクの一閃を優先',
    picks: [['neu_u04', 3], ['toy_u04', 2], ['neu_s01', 1]],
  },
  'clockwork-knight-captain': {
    reason: '連携型: からくり騎士・おもちゃの修理・玩具職人の再利用連携を優先',
    picks: [['toy_u06', 2], ['toy_s02', 2], ['toy_u05', 2]],
  },
  'plush-guardian': {
    reason: '防御型: 防壁3種（ぬいぐるみの番人・木盾の番人・書庫の守護者）と回復を優先',
    picks: [['toy_u02', 3], ['neu_u06', 3], ['neu_u07', 2], ['neu_s04', 2]],
  },
  'forgotten-doll-girl': {
    reason: '最終ボス: 全20枚Lv5',
    picks: null, // 全カード
  },
  // Phase 24 魔法の国Lv配分（ユーザー仕様）:
  // 通常敵 全Lv1 / 強敵 全Lv5 / 中ボス Lv1×5・Lv5×10・Lv10×5 /
  // 最終ボス Lv5×10・Lv10×10。フォロワー中心に高Lv化する。
  'forbidden-giant': { reason: '強敵: 全20枚Lv5', picks: null },
  'forbidden-witch': { reason: '強敵: 全20枚Lv5', picks: null },
  'forbidden-grimoire-guardian': {
    reason: '中ボス: Lv10は星降る魔法・主席研究官、Lv5は防壁・詠唱系を優先',
    picks: [['mgc_r10', 3], ['mgc_sr01', 2]],
    level10Picks: [['mgc_r10', 3], ['mgc_sr01', 2]],
    level5Picks: [['mgc_r03', 3], ['mgc_n09', 2], ['mgc_r05', 2],
      ['mgc_r06', 2], ['mgc_n11', 1]],
  },
  'magic-final-boss': {
    reason: '最終ボス: Lv10は連鎖・魔法陣系フォロワーと星降る魔法を優先、残りLv5',
    picks: null,
    level10Picks: [['mgc_sr02', 1], ['mgc_sr03', 1], ['mgc_sr01', 2],
      ['mgc_r02', 2], ['mgc_r03', 2], ['mgc_r10', 1], ['mgc_r05', 1]],
  },
  // Phase 48 月影の国Lv配分（魔法準拠の暫定）
  'moonshadow-silver-paladin': { reason: '強敵: 全20枚Lv5', picks: null },
  'moonshadow-masked-hostess': { reason: '強敵: 全20枚Lv5', picks: null },
  'moonshadow-masked-count': {
    reason: '中ボス: Lv10は仮面の伯爵・血狂いの処刑人、Lv5は二重形態・自傷系を優先',
    picks: [['moon_r05', 3], ['moon_sr02', 2]],
    level10Picks: [['moon_r05', 3], ['moon_sr02', 2]],
    level5Picks: [['moon_r06', 2], ['moon_n04', 3], ['moon_r01', 2],
      ['moon_n09', 2], ['moon_r07', 1]],
  },
  'roselia-final-boss': {
    reason: 'Phase 54確定仕様: ボスデッキ25枚全Lv10',
    picks: null, allLevel: 10,
  },
};
export function enemyDeckLevels(enemy) {
  // Phase 54: 敵マスターの deckLevel 明示指定を優先する汎用処理
  // （ロゼリア最終ボスは25枚全Lv10）。
  if (Number.isInteger(enemy.deckLevel))
    return enemy.deck.map(() => enemy.deckLevel);
  const pri = ENEMY_LEVEL5_PRIORITY[enemy.enemyId];
  if (pri?.allLevel) return enemy.deck.map(() => pri.allLevel);
  if (!pri) return enemy.deck.map(() => 1);
  if (pri.level10Picks || pri.level5Picks) {
    const q10 = new Map(pri.level10Picks || []);
    const q5 = new Map(pri.level5Picks || []);
    const base = pri.picks === null ? 5 : 1;
    return enemy.deck.map(cardId => {
      if ((q10.get(cardId) ?? 0) > 0) { q10.set(cardId, q10.get(cardId) - 1); return 10; }
      if ((q5.get(cardId) ?? 0) > 0) { q5.set(cardId, q5.get(cardId) - 1); return 5; }
      return base;
    });
  }
  if (pri.picks === null) return enemy.deck.map(() => 5);
  const quota = new Map(pri.picks);
  return enemy.deck.map(cardId => {
    const n = quota.get(cardId) ?? 0;
    if (n > 0) { quota.set(cardId, n - 1); return 5; }
    return 1;
  });
}
for (const e of ALL_ENEMIES) e.deckLevels = enemyDeckLevels(e);

// Phase 04.2 敵別戦術パラメータ（AIの探索深度・上限・評価重みをデータとして分離）。
// depth: 自ターン内の先読み行動数 / nodeLimit・timeMs: 探索上限（超過時は最善合法手）。
// weights は評価関数の倍率（face=リーダー攻撃、guard=防壁価値、guardBreak=防壁突破、
// token=トークン展開、fusion=人形合成の素材管理、deathTrigger=破壊時効果、
// knight=からくり騎士の成長、resurrect=再召喚、awakening=覚醒後の制圧、preserve=温存）。
export const ENEMY_TACTICS = {
  'lost-paper-soldier':      { depth: 2, nodeLimit: 1500, timeMs: 40,  weights: {} },
  'plush-gatekeeper':        { depth: 2, nodeLimit: 1500, timeMs: 40,  weights: { guard: 1.5, face: 0.7, preserve: 1.2 } },
  'windup-playmate':         { depth: 2, nodeLimit: 2000, timeMs: 50,  weights: { token: 1.5, fusion: 1.6, face: 0.9 } },
  'toy-train-conductor':     { depth: 3, nodeLimit: 3500, timeMs: 80,  weights: { face: 1.5, guardBreak: 1.3, preserve: 0.7 } },
  'clockwork-knight-captain':{ depth: 3, nodeLimit: 4000, timeMs: 90,  weights: { knight: 1.6, deathTrigger: 1.4, resurrect: 1.4, fusion: 1.3 } },
  'plush-guardian':          { depth: 4, nodeLimit: 6000, timeMs: 110, weights: { guard: 1.5, preserve: 1.2, fusion: 1.1 } },
  'forgotten-doll-girl':     { depth: 5, nodeLimit: 9000, timeMs: 140, weights: { token: 1.4, fusion: 1.5, deathTrigger: 1.4, knight: 1.5, resurrect: 1.5, awakening: 1.5 } },
  // Phase 21 魔法の国（戦術タグ対応。探索深度は既存の種別帯に準拠）
  'lost-magic-creature':     { depth: 2, nodeLimit: 2000, timeMs: 50,  weights: { token: 1.5, summon: 1.2 } },
  'runaway-student':         { depth: 2, nodeLimit: 2000, timeMs: 50,  weights: { spell: 1.4, removal: 1.1 } },
  'academy-guard':           { depth: 2, nodeLimit: 1500, timeMs: 40,  weights: { guard: 1.5, face: 0.7, preserve: 1.2 } },
  'forgotten-chant-spirit':  { depth: 2, nodeLimit: 2000, timeMs: 50,  weights: { spell: 1.3, preserve: 1.1 } },
  'forbidden-giant':         { depth: 3, nodeLimit: 3500, timeMs: 80,  weights: { guard: 1.4, summon: 1.2, preserve: 1.1 } },
  'forbidden-witch':         { depth: 3, nodeLimit: 4000, timeMs: 90,  weights: { spell: 1.4, removal: 1.2, face: 1.1 } },
  'forbidden-grimoire-guardian': { depth: 4, nodeLimit: 6000, timeMs: 110, weights: { guard: 1.3, spell: 1.3, removal: 1.2, preserve: 1.1 } },
  'magic-final-boss': { depth: 5, nodeLimit: 9000, timeMs: 140, weights: { spell: 1.3, removal: 1.2, guard: 1.2, preserve: 1.1 } },
  // Phase 48 月影の国（仮構成・既存種別帯に準拠）
  'moonshadow-frightened-maid': { depth: 2, nodeLimit: 1500, timeMs: 40, weights: { guard: 1.3, face: 0.7, preserve: 1.2 } },
  'moonshadow-silver-squire': { depth: 2, nodeLimit: 1500, timeMs: 40, weights: { guard: 1.5, face: 0.7, preserve: 1.2 } },
  'moonshadow-capital-servant': { depth: 2, nodeLimit: 2000, timeMs: 50, weights: { summon: 1.2 } },
  'moonshadow-redmoon-hunter': { depth: 2, nodeLimit: 2000, timeMs: 50, weights: { face: 1.4, removal: 1.1 } },
  'moonshadow-silver-paladin': { depth: 3, nodeLimit: 3500, timeMs: 80, weights: { guard: 1.5, preserve: 1.2 } },
  'moonshadow-masked-hostess': { depth: 3, nodeLimit: 4000, timeMs: 90, weights: { summon: 1.3, spell: 1.2 } },
  'moonshadow-masked-count': { depth: 4, nodeLimit: 6000, timeMs: 110, weights: { removal: 1.2, spell: 1.2, preserve: 1.1 } },
  'roselia-final-boss': { depth: 5, nodeLimit: 9000, timeMs: 140, weights: { spell: 1.3, removal: 1.2, guard: 1.2, preserve: 1.1 } },
};
export const FUSION_ABILITY_TEXT = '敵専用能力「人形合成」：自身のターン開始時点で小型人形が2体以上いると、2体を除外して合体人形（3/3・即時攻撃）を1体召喚する（1ターン最大1回。除外は破壊扱いにしない）。';
