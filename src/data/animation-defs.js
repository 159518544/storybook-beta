// 『境界列車と幻想の絵本』演出定義（表示専用データ）。
// ゲームロジック・カード性能・合法手・乱数には一切関与しない。
// カードIDごとの固有演出はここで独立管理し、残りカードは共通演出へ
// フォールバックする（量産は次段階）。

// レア度別強度。時間は初期目安で、テンポ優先に上限側へ寄せすぎない。
export const RARITY_ANIMATION = {
  N:     { duration: 340,  particles: 10, label: '簡易演出' },
  R:     { duration: 480,  particles: 16, label: '個別エフェクト' },
  SR:    { duration: 720,  particles: 24, label: '専用演出' },
  UR:    { duration: 1400, particles: 36, label: '専用召喚・カットイン' },
  TOKEN: { duration: 300,  particles: 8,  label: '生成演出' },
};

// 共通アニメーション基盤（全カード再利用）の対応表。
export const COMMON_ANIMATIONS = {
  'card-use':  { label: 'カード使用', text: '手札から選択カードが浮き上がり、絵本へ向かう' },
  summon:      { label: '召喚', text: 'カードが絵本へ移動し、光と紙片からユニットが実体化する' },
  idle:        { label: '待機', text: 'わずかな揺れ・呼吸・浮遊（接地影・投影影連動）' },
  attack:      { label: '攻撃', text: '対象へ踏み込み、攻撃後に元の位置へ戻る（影追随）' },
  damage:      { label: '被ダメージ', text: 'のけぞり、短い発光、ダメージ数値' },
  guard:       { label: '防壁', text: '盾・結界の発光' },
  death:       { label: '破壊', text: '紙片や光の粒子になって消失（影も縮む）' },
  resummon:    { label: '再召喚', text: '紙片が集まり、ユニットが再形成される' },
  heal:        { label: '回復', text: '緑と金の光、実際の回復数値' },
  buff:        { label: '強化', text: '上昇する光粒子と能力値変化' },
  draw:        { label: 'ドロー', text: '山札から手札へのカード移動（敵は裏面のみ）' },
  fizzle:      { label: '不発', text: '対象不在・満杯時は成功演出を出さず不発のみ表示' },
};

// 指定7カードの固有演出。glyphs/colors は汎用パーティクル描画用。
export const CARD_ANIMATION_DEFS = {
  neu_u01: {
    rarity: 'N', motif: 'paper', glyphs: ['▱', '✦', '◇'],
    colors: ['#fff6df', '#e8d5ae', '#c9a06c'],
    summonLabel: '紙片が集まって形成', attackMotif: 'paper-slash',
    attackLabel: '紙の剣の斬撃', deathLabel: '折り紙がほどけて紙片に',
  },
  toy_u04: {
    rarity: 'R', motif: 'drum', glyphs: ['♪', '♫', '◎'],
    colors: ['#ffd76a', '#ffb347', '#fff3c4'],
    summonLabel: '太鼓を鳴らして登場', effectLabel: '音符と金色の波紋',
  },
  toy_u06: {
    rarity: 'SR', motif: 'gear', glyphs: ['⚙', '✦', '⬡'],
    colors: ['#cfd8e3', '#ffd76a', '#9fb4c8'],
    summonLabel: '歯車と金属の光', guardLabel: '防壁の盾',
    effectLabel: '歯車と光が騎士へ集まる',
  },
  toy_u07: {
    rarity: 'UR', motif: 'crown', glyphs: ['♛', '✦', '♜'],
    colors: ['#ffd76a', '#fff3c4', '#e0a83e'],
    summonLabel: '王冠と杖から金色の魔法', cutin: true,
    deathLabel: '王冠の光が消える',
  },
  neu_s04: {
    rarity: 'N', motif: 'bookmark', glyphs: ['✦', '❀', '✧'],
    colors: ['#b8e6a0', '#ffd76a', '#eaffdd'],
    effectLabel: '魔法のしおり',
  },
  toy_s02: {
    rarity: 'R', motif: 'repair', glyphs: ['✦', '✧', '◎'],
    colors: ['#ffd76a', '#fff3c4', '#e8c98a'],
    effectLabel: '金色の魔法糸で修復',
  },
  toy_s03: {
    rarity: 'SR', motif: 'night-theater', glyphs: ['✦', '☾', '✧'],
    colors: ['#ffd76a', '#c9b8ff', '#fff3c4'],
    effectLabel: '真夜中の人形劇', dim: true,
  },
};

// スペル使用演出（既存共通演出＋VFX素材への対応付け）。
// 通常モードで0.3〜0.5秒。実効果イベントにのみ紐付き、不発では出ない。
export const SPELL_VFX_DEFS = {
  neu_s01: { rarity: 'N', motif: 'ink-slash', duration: 400,
    glyphs: ['●', '✦', '◇'], colors: ['#1b2340', '#2b3a7a', '#10162e'],
    effectLabel: '黒いインクの斬撃', vfx: ['slash_gold', 'impact_flash'] },
  neu_s02: { rarity: 'N', motif: 'page-storm', duration: 460,
    glyphs: ['▱', '✦', '◇'], colors: ['#fff6df', '#e8d5ae', '#ffd76a'],
    effectLabel: '紙片が舞い上がる渦', vfx: ['paper_fragments', 'resummon_vortex'] },
  neu_s03: { rarity: 'N', motif: 'star-blessing', duration: 460,
    glyphs: ['★', '✦', '✧'], colors: ['#ffd76a', '#fff3c4', '#e0a83e'],
    effectLabel: '神秘的な黄金の星', vfx: ['gold_sparkles', 'buff_gold'] },
  neu_s05: { rarity: 'N', motif: 'next-page', duration: 460,
    glyphs: ['✦', '▱', '✧'], colors: ['#fff3c4', '#ffd76a', '#e8d5ae'],
    effectLabel: '光を帯びてめくれる絵本', vfx: ['gold_sparkles', 'paper_fragments'] },
  neu_s06: { rarity: 'R', motif: 'margin-vanish', duration: 480,
    glyphs: ['▱', '✦', '◇'], colors: ['#fff6df', '#e8d5ae', '#c9b8ff'],
    effectLabel: '絵本の余白へ消えていく', vfx: ['paper_fragments', 'resummon_vortex'] },
  // おもちゃ箱: 箱が開いて小型人形2体が順に現れる（2体目は圧縮再生）
  toy_s01: { rarity: 'N', motif: 'toy-box', duration: 460,
    glyphs: ['✦', '★', '◇'], colors: ['#ffd76a', '#fff3c4', '#ffb7d5'],
    effectLabel: 'おもちゃ箱から小型人形が登場',
    vfx: ['gold_sparkles', 'paper_fragments', 'summon_circle'] },
};
export function spellVfxDefFor(cardId) {
  return SPELL_VFX_DEFS[cardId] || null;
}

// 既存7カード固有演出へのVFX素材対応（manifest sampleRecipes）。
// 演出時間・実効果一致・不発時非表示は従来どおり。
export const VFX_RECIPES = {
  neu_u01: ['summon_circle', 'paper_fragments', 'slash_gold', 'impact_flash'],
  toy_u04: ['musical_notes', 'buff_gold'],
  toy_u06: ['brass_gear', 'shield_aura', 'buff_gold'],
  toy_u07: ['summon_circle', 'gold_sparkles', 'buff_gold', 'paper_fragments'],
  neu_s04: ['heal_green', 'gold_sparkles'],
  toy_s02: ['puppet_threads', 'paper_fragments', 'resummon_vortex'],
  toy_s03: ['puppet_threads', 'resummon_vortex'],
};
export function vfxRecipeFor(cardId) {
  return SPELL_VFX_DEFS[cardId]?.vfx || VFX_RECIPES[cardId] || [];
}

export const ANIMATION_MODES = ['normal', 'short', 'skip'];

export function animationDefFor(cardId) {
  return CARD_ANIMATION_DEFS[cardId] || SPELL_VFX_DEFS[cardId] || null;
}

export function rarityAnimation(rarity) {
  return RARITY_ANIMATION[rarity] || RARITY_ANIMATION.N;
}

// モード別の実時間。短縮は約45%（下限120ms）、省略は0。
export function animationDuration(rarity, mode = 'normal', base = null) {
  if (mode === 'skip') return 0;
  const full = base ?? rarityAnimation(rarity).duration;
  if (mode === 'short') return Math.max(120, Math.round(full * 0.45));
  return full;
}
