// Phase 06.2 カード効果説明の分離管理。
// 正式効果説明（マスターの text）と、カード面上に載せる簡易表示を区別する。
// 簡易表示は正式説明から決定的に圧縮生成し、数値・条件を落とさない。
// キーワードは参照表（防壁=盾/疾走=雷/破壊時=髑髏/登場時=矢印/スペル連携=星/
// 墓地回収=循環/ターン終了時=月/成長=上昇矢印）の色・形をSVGで再現する。
// 正式な能力定義・戦闘処理には一切触れない（表示専用）。

export const KEYWORD_DEFS = {
  guard: { label: '防壁', meaning: '優先して攻撃される', color: '#5b93b8',
    path: 'M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z' },
  rush: { label: '疾走', meaning: '召喚ターンから敵ユニット・リーダーを攻撃できる（即時攻撃）',
    color: '#d9a441', path: 'M13 2L4 14h6l-1 8 9-12h-6z' },
  guardPierce: { label: '防壁貫通', meaning: '防壁を無視して他の敵ユニット・リーダーを攻撃できる',
    color: '#c86a5a', path: 'M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6zM4 20L20 4' },
  leaderAura: { label: 'リーダー付与', meaning: 'リーダーに永続効果を付与する（付与元が離場しても戦闘終了まで継続、重複しない）',
    color: '#b08a3e', path: 'M12 3l2.2 5.4L20 9l-4.2 3.8L17 18.5 12 15.8 7 18.5l1.2-5.7L4 9l5.8-.6z' },
  staticGrant: { label: '常時付与', meaning: 'このユニットが場にいる間、ほかの味方に能力を与える',
    color: '#6a9a7a', path: 'M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 2v4M12 18v4M2 12h4M18 12h4' },
  onDeath: { label: '破壊時', meaning: '破壊された時に発動', color: '#9b7ec8',
    path: 'M12 3a7 7 0 0 0-7 7c0 2.4 1.2 4.1 3 5.2V19h8v-3.8c1.8-1.1 3-2.8 3-5.2a7 7 0 0 0-7-7zM9.5 13.5a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zm5 0a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6z' },
  onSummon: { label: '登場時', meaning: '場に出た時に発動', color: '#4a4238',
    path: 'M4 12h11M11 5l7 7-7 7M20 4v16' },
  spellLink: { label: 'スペル連携', meaning: 'スペル使用に関連する効果',
    color: '#b07cc6',
    path: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z' },
  graveyard: { label: '墓地回収', meaning: '墓地からカードを回収',
    color: '#5a5348',
    path: 'M20 12a8 8 0 1 1-2.3-5.6M20 3v5h-5' },
  turnEnd: { label: 'ターン終了時', meaning: 'ターン終了時に発動',
    color: '#5a5348', path: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z' },
  turnStart: { label: 'ターン開始時', meaning: '自分のターン開始時に発動（召喚ターンは除く）',
    color: '#b08a3e', path: 'M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
  growth: { label: '成長', meaning: '条件に応じて能力上昇', color: '#6aa87a',
    path: 'M3 17l6-6 4 4 7-8M15 7h5v5' },
};
export const KEYWORD_ORDER = ['guard', 'rush', 'guardPierce', 'leaderAura',
  'staticGrant', 'onSummon', 'onDeath',
  'spellLink', 'graveyard', 'turnStart', 'turnEnd', 'growth'];

// 効果定義からキーワードを導出する（表示専用。判定は定義データのみ）
export function cardKeywords(def) {
  if (!def) return [];
  const found = new Set();
  const kw = def.keywords || [];
  if (kw.includes('guard')) found.add('guard');
  if (kw.includes('rush')) found.add('rush');
  if (kw.includes('guardPierce')) found.add('guardPierce');
  for (const e of def.effects || []) {
    if (e.trigger === 'onDeath' || e.trigger === 'onAllyDeath')
      found.add('onDeath');
    if (e.trigger === 'onSummon') found.add('onSummon');
    if (e.trigger === 'onSpellPlay') found.add('spellLink');
    if (e.trigger === 'onTurnEnd') found.add('turnEnd');
    if (e.trigger === 'onTurnStart') { found.add('turnStart'); found.add('growth'); }
    if (e.effect === 'grantLeaderAura' ||
        (e.tiers || []).some(t => t.aura)) found.add('leaderAura');
    // 既存演出家（ターン終了時生成）は従来どおりターン終了時チップも出す
    if (e.effect === 'grantLeaderAura' && !e.auraKind) found.add('turnEnd');
    if (e.trigger === 'static' && e.effect === 'grantKeyword')
      found.add('staticGrant');
    if (['resurrect', 'returnGraveyardToHand', 'returnGraveyardToDeck']
        .includes(e.effect)) found.add('graveyard');
    if (['buffByDestroyed', 'summonByDestroyed', 'destroyedTierAwaken',
        'tieredEnemyBlast', 'fillBoardWithTokens'].includes(e.effect) ||
        ((e.condition || e.auraCondition) && /destroyedCount/.test(e.condition || e.auraCondition)))
      found.add('growth');
  }
  const text = def.text || '';
  if (/墓地/.test(text)) found.add('graveyard');
  if (/スペルを使用した時|スペル使用/.test(text)) found.add('spellLink');
  return KEYWORD_ORDER.filter(k => found.has(k));
}

export function keywordIconSvg(key, cls = 'sb-kw-icon') {
  const d = KEYWORD_DEFS[key];
  if (!d) return '';
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" ` +
    `fill="none" stroke="${d.color}" stroke-width="1.9" ` +
    `stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${d.path}"/></svg>`;
}

// 正式説明→簡易表示の圧縮規則。意味・数値・条件は保持し、冗長な言い回しだけ縮める。
const COMPRESSIONS = [
  [/自分のターン終了時、/g, 'ターン終了時：'],
  [/自陣営ターン終了時：/g, 'ターン終了時：'],
  [/自分がスペルを使用した時、/g, 'スペル使用時：'],
  [/味方累計破壊数が(\d+)体以上なら/g, '破壊累計$1体以上で'],
  [/破壊累計(\d+)体以上でリーダーに永続効果を付与/g, '累計$1体以上でリーダーへ永続付与'],
  [/破壊累計(\d+)体以上で小型人形/g, '破壊$1体以上で小型人形'],
  [/重複しない/g, '重複なし'],
  [/味方破壊累計/g, '破壊累計'],
  [/このターンに(\d+)体以上召喚していれば/g, '$1体以上召喚で'],
  [/小型人形カード(\d+)枚を手札へ追加/g, '小型人形$1枚を手札へ'],
  [/ユニット(\d+)枚を選択して手札へ戻す/g, 'ユニット$1枚を手札へ'],
  [/味方または敵ユニット/g, 'ユニット'],
  [/味方ユニット(\d+)体以上なら/g, '味方$1体以上で'],
  [/味方ユニット/g, '味方'],
  [/敵ユニット/g, '敵'],
  [/自分のリーダーHPを/g, 'リーダーHPを'],
  [/リーダーHP\+(\d+)/g, 'リーダーHP+$1'],
  [/を召喚する/g, 'を召喚'],
  [/破壊累計(\d+)体ごとに/g, '破壊$1体ごとに'],
  [/小型人形(\d+)体召喚/g, '小型人形$1体'],
  [/へ変身させる/g, 'へ変身'],
  [/を選択して/g, 'を'],
  [/を選び/g, 'を'],
  [/味方累計破壊数に応じて変化する。/g, ''],
  [/盤面の空きを小型人形で埋め、味方全体を/g, '空きを小型人形で埋め、味方全体を'],
  [/この効果で召喚された小型人形は疾走を持つ/g, '召喚した小型人形は疾走'],
  [/このユニットが場にいる間、ほかの味方は疾走を持つ/g, '在場中、ほかの味方は疾走'],
  [/敵リーダーを攻撃したとき、自身を除く全てのユニットに/g, 'リーダー攻撃時、自身以外の全ユニットに'],
  [/各ターン、最初に味方のデッキ由来ユニットが破壊されたとき、/g, '各ターン最初のデッキ由来破壊で'],
  [/リーダーに永続効果を付与。/g, 'リーダーへ永続付与：'],
  [/味方1体と敵1体を選んで両方を破壊し、カードを/g, '味方1体と敵1体を破壊し、'],
  [/破壊累計(\d+)体以上で、空きを小型人形で埋め、味方全体を\+(\d+)\/\+(\d+)する。召喚した小型人形は疾走/g,
    '破壊累計$1体以上で空きを小型人形で埋め全体+$2/+$3、召喚分は疾走'],
  // Phase 12 無属性限定
  [/もう1体の双星の旅人を召喚（追加の1体は登場時効果を発動せず、破壊時はトークンとして扱う）/g,
    'もう1体を召喚（追加1体は効果なし・トークン扱い）'],
  [/カードを(\d+)枚引き、その後手札(\d+)枚を選んで山札の底へ戻す（破壊扱いにはならない）/g,
    '$1枚引き手札$2枚を山札の底へ（破壊ではない）'],
  [/そのユニットを破壊したらカードを(\d+)枚引く/g, '破壊で$1枚引く'],
  [/ユニット(\d+)体の攻撃力\+(\d+)・HP-(\d+)（能力値の変更。HPが0以下になれば破壊される）/g,
    'ユニット$1体の攻+$2・HP-$3、HP0以下で破壊'],
  [/手札が(\d+)枚になるまでカードを引く/g, '手札$1枚まで引く'],
  [/自分のターン開始時、通常ドローの後に手札が(\d+)枚以下ならカードを(\d+)枚引く（重複なし）/g,
    'ターン開始時手札$1枚以下で$2枚引く（重複なし）'],
  [/全てのユニットを破壊する/g, '全ユニットを破壊'],
  [/他の味方全体のHPを(\d+)回復/g, '他の味方全体HP+$1'],
  [/ランダムな敵1体に(\d+)ダメージ/g, 'ランダムな敵1体に$1ダメージ'],
  [/自分と相手の盤面のユニットを全て入れ替える（召喚・破壊扱いにはならない。能力値・付与効果・攻撃済み状態は維持され、破壊されたときは元の所有者の墓地へ送られる）/g,
    '両盤面を全て入れ替える（墓地は元の所有者）'],
  [/自分のターン開始時、自身を\+(\d+)\/\+(\d+)する（召喚したターンの開始時には発動しない）/g,
    'ターン開始時自身+$1/+$2（召喚ターン除く）'],
  [/(\d+)体以上：敵全体を破壊。(\d+)体以上：攻撃力(\d+)・疾走になり、敵全体を破壊。(\d+)体以上：攻撃力(\d+)・疾走になり、敵全体を破壊/g,
    '$1+:全体破壊/$2+:攻$3・疾走・全体破壊/$4+:攻$5・疾走・全体破壊'],
  [/敵全体に(\d+)ダメージ。(\d+)体以上：代わりに(\d+)ダメージ。(\d+)体以上：(\d+)ダメージに加え、リーダーへ永続付与：敵ターン開始時、敵リーダーに(\d+)ダメージ（重複なし）/g,
    '敵全体$1ダメージ/$2体以上:$3/$4体以上:$5+敵ターン開始時リーダー$6ダメージ'],
];
// キーワード単独カードは意味文を簡易表示にする（チップと重複させない）
const KEYWORD_ONLY = {
  '防壁': '優先して攻撃される',
  '即時攻撃': '召喚ターンから行動可能',
  '防壁・トークン': '優先して攻撃される',
  'トークン': '戦闘中に生成される',
};

export function cardShortText(def) {
  const full = (def?.text || '').trim();
  if (!full) return '効果なし';
  if (KEYWORD_ONLY[full]) return KEYWORD_ONLY[full];
  let s = full;
  for (const [re, rep] of COMPRESSIONS) s = s.replace(re, rep);
  // キーワード語はチップ表示と重複するため落とす（意味はチップ＋詳細で確認）。
  // 登場時／破壊時等の発動タイミングもチップが示すため簡易表示では省略する。
  s = s.replace(/^防壁。/, '').replace(/^即時攻撃。/, '')
    .replace(/^疾走。/, '').replace(/防壁貫通。/, '')
    .replace(/登場時：/g, '').replace(/破壊時：/g, '')
    .replace(/ターン終了時：/g, '').replace(/スペル使用時：/g, '');
  return s;
}
export const cardFullText = (def) => (def?.text || '').trim() || '効果なし';

// ---------- Phase 14 カード名称表示の共通化 ----------
// 手動のカード別調整はせず、正式名称から自動で最大2行に分割し、
// 行数・長さに応じた段階的フォントサイズクラスを付与する。
// 名称プレートは全カード共通の固定領域（ユニット幅62%・スペル幅80%、
// 高さは2行分を常時確保）で、攻撃/HPメダリオンとは水平に分離する。
// フォント縮小は最小限: 1行で収まる場合は1行（短名は1行中央）、
// 1行だと大きく縮む長名は区切り（・等）優先で自然に2行へ分ける。
export const CARD_NAME_FONT_STEPS_CQW = [
  8.6, 8.0, 7.4, 6.8, 6.2, 5.6, 5.0, 4.5, 4.0, 3.6, 3.3,
];
// プレート内側で文字に使える幅（カード幅=100cqw換算、余白・枠線を除く）
const CARD_NAME_USABLE_CQW = { unit: 57, spell: 75 };
// 1行表示を許す最小フォント（これ未満まで縮むなら2行に分けて大きく出す）
const CARD_NAME_ONE_LINE_MIN_CQW = 7.4;

const cardNameCharWidth = ch => {
  if (ch === ' ' || ch === '　') return 0.35;
  // 半角英数字・記号はおよそ半角幅、それ以外（漢字・かな・全角記号）は全角幅
  return /[\x00-\x7e]/.test(ch) ? 0.55 : 1;
};
export const cardNameWidth = text =>
  [...String(text || '')].reduce((sum, ch) => sum + cardNameCharWidth(ch), 0);

const fontIndexForWidth = (width, usable) => {
  const idx = CARD_NAME_FONT_STEPS_CQW.findIndex(
    size => width * size <= usable);
  return idx === -1 ? CARD_NAME_FONT_STEPS_CQW.length - 1 : idx;
};

// 2行分割候補の自然さペナルティ（小さいほど自然）。
// ・等の区切りの直後で切る、助詞で終わる行を優先し、
// 行頭に区切り・小書き・助詞が来る分割を避ける。
function cardNameSplitPenalty(name, chars, i) {
  const prev = chars[i - 1];
  const next = chars[i];
  let penalty = 0;
  if ('・／/：:'.includes(prev)) penalty -= 2;
  else if (name.includes('・')) penalty += 5; // 区切りがあるのに他で切る
  if ('・／/：:ーっゃゅょぁぃぅぇぉ々ゝゞ'.includes(next)) penalty += 6;
  if ('のをへにがはと'.includes(next)) penalty += 4;
  if ('のへをに'.includes(prev)) penalty -= 1;
  if (prev === ' ' || prev === '　') penalty -= 2;
  // ひらがなの語中（ぬいぐる／み等）での分割は避ける
  if (/[ぁ-ん]/.test(prev) && /[ぁ-ん]/.test(next) &&
      !'のをへにがはと'.includes(prev)) penalty += 3;
  return penalty;
}

export function cardNameLayout(name, kind = 'unit') {
  const text = String(name || '');
  const usable = CARD_NAME_USABLE_CQW[kind === 'spell' ? 'spell' : 'unit'];
  const chars = [...text];
  const oneLineIdx = fontIndexForWidth(cardNameWidth(text), usable);
  if (chars.length <= 1 ||
      CARD_NAME_FONT_STEPS_CQW[oneLineIdx] >= CARD_NAME_ONE_LINE_MIN_CQW) {
    return {
      lines: [text], lineCount: 1,
      fontClass: `name-f${oneLineIdx}`,
      fontCqw: CARD_NAME_FONT_STEPS_CQW[oneLineIdx],
    };
  }
  let best = null;
  for (let i = 1; i < chars.length; i++) {
    const line1 = chars.slice(0, i).join('');
    const line2 = chars.slice(i).join('');
    const maxWidth = Math.max(cardNameWidth(line1), cardNameWidth(line2));
    const fontIdx = fontIndexForWidth(maxWidth, usable);
    const balance = Math.abs(cardNameWidth(line1) - cardNameWidth(line2));
    // フォント段階を主、自然さと行バランスを従として選ぶ
    const score = fontIdx * 2 + cardNameSplitPenalty(text, chars, i) +
      balance * 0.35 - i * 0.01;
    if (!best || score < best.score)
      best = { lines: [line1, line2], fontIdx, score };
  }
  return {
    lines: best.lines, lineCount: 2,
    fontClass: `name-f${best.fontIdx}`,
    fontCqw: CARD_NAME_FONT_STEPS_CQW[best.fontIdx],
  };
}
