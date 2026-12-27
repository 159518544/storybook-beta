// Phase 09.1 基本チュートリアル（はじまりの島）
// 状態・固定報酬・固定手札/敵行動・ステップ定義をデータ駆動で一元管理する。
// 通常攻略・カード性能・敵性能・AI・報酬テーブルは変更しない。
// 保存失敗時の動作種別:
//  - モード選択/設定変更: 変更復元型（restore）
//  - 固定報酬付与: 結果保持型（hold、processIdで二重付与防止）
//  - 島進行/デッキ確定/完了: 進行停止型（stop、保存成功まで次へ進めない）
// 呼び出し側（UI）は commitTransaction / commitSave 経由で保存すること。
import { CARD_MAP, LEADERS } from '../data/cards.js';
import { INITIAL_DECK, INITIAL_UNLOCKED_CARDS } from '../data/run-masters.js';

export const TUTORIAL_VERSION = 1;
export const TUTORIAL_MODES = Object.freeze(['basic', 'features', 'skip']);
export const TUTORIAL_MODE_DEFS = Object.freeze([
  { id: 'basic', label: '基本から学ぶ', badge: '約3〜5分',
    desc: '戦闘操作から施設・育成まで案内' },
  { id: 'features', label: '本作の機能のみ学ぶ', badge: '経験者向け',
    desc: '基本的な戦闘操作を省略し、冒険・修復・世界法則などを案内' },
  { id: 'skip', label: 'チュートリアルを省略', badge: '経験済みの方向け',
    desc: '説明なしで自由にゲームを開始' },
]);
export const TUTORIAL_STAGES = Object.freeze([
  'mode-select', 'station', 'destination', 'map', 'battle', 'reward',
  'deck', 'final-map', 'done',
]);
// 固定報酬: 候補「小さな配達人」(neu_u11) は初期デッキ/初期所持に含まれるため、
// 未所持のNカード「積み木の兵士」(toy_u01) を採用する（報告書明記）。
export const TUTORIAL_REWARD = Object.freeze({
  coins: 10, materials: 5, cardId: 'toy_u01', processId: 'tutorial-reward-v1',
});
export const TUTORIAL_REMOVE_CARD_ID = 'neu_s02'; // ページの嵐（コスト4・推奨で外す）
export const TUTORIAL_ENEMY_ID = 'lost-paper-soldier';
export const TUTORIAL_ENEMY_HP = 6;

// 練習用固定デッキ（25枚）。エンジンは山札末尾から引くため、
// 初期手札は末尾4枚の逆順 [neu_u05, neu_u01, neu_s01, neu_u02] になる。
// マリガン交換（neu_u05）の補充は neu_u06、2Tドロー neu_u10、
// リーダースキルドロー neu_u03、3Tドロー neu_u01(2枚目)。
export const TUTORIAL_DECK_ORDER = Object.freeze((() => {
  // 引く順（先頭が最初に引かれる）: 初期4 + 補充1 + 2T + スキル + 3T + 以降
  const drawOrder = [
    'neu_u05', // 初期: ペン先の騎士 cost4（交換対象）
    'neu_u01', // 初期: 紙片の兵士 cost1
    'neu_s01', // 初期: インクの一閃 cost1
    'neu_u02', // 初期: 裏路地の衛兵 cost2
    'neu_u06', // マリガン補充: 木盾の番人 cost2
    'neu_u01', // 2Tドロー: 紙片の兵士 cost1（追加召喚用・攻撃力2）
    'neu_u03', // 3Tドロー: 小さな案内人 cost2
    'neu_u10', // スキルドロー: インクの精霊 cost1
    'neu_s07', 'neu_u11', 'neu_s08', 'neu_s03', 'neu_u02', 'neu_s04',
    'neu_u04', 'neu_s07', 'neu_u06', 'neu_s01', 'neu_s03', 'neu_u07',
    'neu_s05', 'neu_s02', 'neu_u03', 'neu_u02', 'neu_s04',
  ];
  // エンジンは pop() で引くので、山札配列は引く順の逆順にする。
  return [...drawOrder].reverse();
})());
// 敵固定デッキ（20枚）。初期手札末尾逆順で防壁 neu_u06 を含む。
export const TUTORIAL_ENEMY_DECK = Object.freeze((() => {
  const drawOrder = [
    'neu_u06', // 木盾の番人（防壁）: 1Tに召喚
    'neu_u01', 'neu_u02', 'neu_u03', // 初期手札残り
    'neu_u01', // 2Tドロー/召喚: 紙片の兵士
    'neu_u02', 'neu_u03', 'neu_u04', 'neu_s01', 'neu_u06', 'neu_u07',
    'neu_s03', 'neu_s04', 'neu_u01', 'neu_u02', 'neu_u03', 'neu_u04',
    'neu_s01', 'neu_u06', 'neu_u07',
  ];
  return [...drawOrder].reverse();
})());

export function buildTutorialBattleConfig() {
  const traveler = structuredClone(LEADERS[0]);
  const enemy = { leaderId: 'lost-paper-soldier', name: '迷子の紙兵',
    maxHp: TUTORIAL_ENEMY_HP, passive: null, active: null,
    enemyKind: 'normal' };
  return {
    seed: 9101, firstPlayer: 0, shuffle: false, mulliganShuffle: false,
    decks: [[...TUTORIAL_DECK_ORDER], [...TUTORIAL_ENEMY_DECK]],
    deckSizes: [25, 20],
    leaders: [traveler, enemy],
    maxHp: [traveler.maxHp, TUTORIAL_ENEMY_HP],
    startHp: [traveler.maxHp, TUTORIAL_ENEMY_HP],
    boss: null, law: null, fusionSide: null,
    cardLevels: [{}, {}],
  };
}

// 敵固定行動。1T: 防壁召喚（練習調整: マナ+1・防壁HP2）、
// 2T: 紙片の兵士召喚（阻害しない）、3T以降: 攻撃可能なユニットで
// 敵リーダーへ攻撃（放置時の敗北・再挑戦導線のため）。
// 戻り値は battle.apply 可能なアクション、または null（ターン終了）。
export function nextTutorialEnemyAction(battle) {
  if (!battle || battle.phase !== 'battle' || battle.current !== 1 ||
      battle.winner !== null) return null;
  const legal = battle.legalActions(1);
  const ownTurn = battle.ownTurns[1];
  if (ownTurn === 1) {
    const guardIdx = battle.hand[1].indexOf('neu_u06');
    if (guardIdx >= 0 && !battle.board[1].some(u => u.keywords.includes('guard'))) {
      // 練習調整（報告書明記）: 防壁コスト2は敵1Tマナ1では召喚できないため、
      // 練習戦闘限定で敵マナを+1する。カード性能自体は変更しない。
      if (battle.mana[1] < 2) battle.mana[1] = 2;
      const act = battle.legalActions(1)
        .find(a => a.type === 'play' && a.handIndex === guardIdx);
      if (act) return { ...act, tutorialGuard: true };
    }
    return legal.find(a => a.type === 'endTurn') || null;
  }
  if (ownTurn === 2) {
    const idx = battle.hand[1].indexOf('neu_u01');
    if (idx >= 0 && battle.board[1].length < 5 &&
        !battle.board[1].some(u => u.cardId === 'neu_u01')) {
      const act = legal.find(a => a.type === 'play' && a.handIndex === idx);
      if (act) return act;
    }
    return legal.find(a => a.type === 'endTurn') || null;
  }
  const attack = legal.find(a => a.type === 'attack' &&
    a.target?.kind === 'leader') ||
    legal.find(a => a.type === 'attack');
  if (attack) return attack;
  const play = legal.find(a => a.type === 'play' && !a.target);
  if (play) return play;
  return legal.find(a => a.type === 'endTurn') || null;
}
// 防壁召喚直後の練習調整: インクの一閃（2ダメージ）で突破できるよう
// 練習戦闘の防壁ユニットHPのみ2にする（マスター性能は不変）。
export function applyTutorialGuardAdjustment(battle) {
  const guard = battle?.board?.[1]?.find(u =>
    u.cardId === 'neu_u06' && u.keywords.includes('guard'));
  if (guard && guard.maxHp > 2) { guard.maxHp = 2; guard.hp = Math.min(guard.hp, 2); }
  return guard || null;
}

export function emptyTutorial(status = 'undecided') {
  return {
    version: TUTORIAL_VERSION, mode: null, status,
    stage: status === 'undecided' ? 'mode-select' : 'done',
    stepId: null, ackSteps: [], completedSteps: [],
    rewardGranted: false, rewardSource: null, deckConfirmed: false,
    mapPosition: 'arrival', battleState: null, battleSkipped: false,
    attempts: 0, startedAt: null, completedAt: null,
  };
}
// 進行済み判定（既存セーブを強制開始しないための保守的判定）。
// Phase 09.2: 金貨（初期20と異なる）・育成・所持・統計・施設利用など
// 進行マーカーを網羅する。公開版確認で金貨30・絵本の欠片5の既存
// セーブに選択ダイアログが表示されたため、判定漏れを塞ぐ。
export const TUTORIAL_INITIAL_COINS = 20;
const anyPositive = obj => !!obj && typeof obj === 'object' &&
  Object.values(obj).some(v =>
    (typeof v === 'number' && v > 0) ||
    (v && typeof v === 'object' && anyPositive(v)));
export function isProgressedProfile(profile) {
  if (!profile || typeof profile !== 'object') return false;
  // 資産（初期値と異なる・所持あり）
  if (typeof profile.coins === 'number' &&
      profile.coins !== TUTORIAL_INITIAL_COINS) return true;
  if ((profile.materials || 0) > 0 || (profile.memoryFragments || 0) > 0)
    return true;
  // 攻略記録（全難易度）・フラグ・条件報酬
  if (anyPositive(profile.countryProgress)) return true;
  if (profile.flags && Object.values(profile.flags).some(Boolean))
    return true;
  if ((profile.claimedRewards?.length || 0) > 0) return true;
  if (profile.legacyUnknown) return true;
  // 解放・育成
  if ((profile.unlockedCards?.length || 0) > INITIAL_UNLOCKED_CARDS.length)
    return true;
  if ((profile.unlockedLeaders?.length || 0) > 1) return true;
  if ((profile.unlockedLaws?.length || 0) > 0) return true;
  if (profile.lawId) return true;
  if (Object.values(profile.leaderProgress || {})
      .some(v => (v?.exp || 0) > 0)) return true;
  if (Object.values(profile.cardLevels || {}).some(v => v > 1)) return true;
  // 所持枚数が初期所持を超える／初期外カードを所持
  const initialOwned = {};
  for (const id of INITIAL_DECK)
    initialOwned[id] = Math.max(initialOwned[id] || 0,
      INITIAL_DECK.filter(x => x === id).length);
  for (const [id, n] of Object.entries(profile.ownedCardCounts || {}))
    if (n > (initialOwned[id] || 0)) return true;
  // 星座・書庫・回想・オート・切符ポストの記録
  if (anyPositive(profile.constellation)) return true;
  if ((profile.library?.encounteredEnemies?.length || 0) > 0) return true;
  if ((profile.skip?.tickets || 0) > 0 ||
      (profile.skip?.totalRuns || 0) > 0 ||
      anyPositive(profile.skip?.history) ||
      anyPositive(profile.skip?.rewardStats)) return true;
  if (anyPositive(profile.auto?.stats) ||
      anyPositive(profile.auto?.history)) return true;
  if (anyPositive(profile.ticketPost?.stats)) return true;
  // 切符売り場の購入・召喚・交換（ピンク切符は初期配布3枚まで許容）
  const office = profile.ticketOffice;
  if (office) {
    if ((office.routes?.purchased?.length || 0) > 0) return true;
    if ((office.tickets?.summon || 0) > 0) return true;
    if ((office.tickets?.special?.pink || 0) > 3) return true;
    if (Object.entries(office.tickets?.special || {})
        .some(([id, n]) => id !== 'pink' && n > 0)) return true;
    if (anyPositive(office.summon?.stats) ||
        (office.summon?.totalCount || 0) > 0) return true;
    if ((office.shop?.refreshCount || 0) > 0 ||
        anyPositive(office.shop?.purchased)) return true;
  }
  // 好感度・贈り物・衣装
  if (anyPositive(profile.affection)) return true;
  if (anyPositive(profile.giftInventory)) return true;
  if ((profile.unlockedOutfits?.length || 0) > 5) return true; // Phase48 初期衣装5種（ロゼリア通常衣装含む）
  // デッキが初期編成と異なる／保存デッキが複数
  if ((profile.deckRoom?.decks?.length || 0) > 1) return true;
  const deck = profile.deck || [];
  if (deck.length === INITIAL_DECK.length) {
    const counts = {};
    for (const id of deck) counts[id] = (counts[id] || 0) + 1;
    for (const id of INITIAL_DECK) {
      counts[id] -= 1;
      if (counts[id] < 0) return true;
    }
  } else if (deck.length) return true;
  return false;
}
export function ensureTutorial(profile) {
  if (!profile || typeof profile !== 'object') return null;
  if (!profile.tutorial || typeof profile.tutorial !== 'object' ||
      Array.isArray(profile.tutorial)) {
    // Phase 09.2: tutorial項目がないセーブはPhase 09.1以前に作成された
    // 既存セーブ。進行状態によらず強制開始せず legacy とする。
    // 真の新規ゲームは createProfile が undecided を明示的に持つ。
    profile.tutorial = { ...emptyTutorial('legacy'), mode: 'skip' };
    return profile.tutorial;
  }
  const t = profile.tutorial;
  const base = emptyTutorial(t.status || 'undecided');
  for (const [k, v] of Object.entries(base))
    if (t[k] === undefined) t[k] = v;
  // 旅立ち支援を受け取り済みなら選択ダイアログを再表示しない
  // （grantTutorialReward の二重付与防止と合わせて保証する）。
  if (t.status === 'undecided' && t.rewardGranted) {
    t.status = 'skipped'; t.mode = t.mode || 'skip'; t.stage = 'done';
  }
  // 未選択のまま進行しているプロフィール（旧セーブ移行等）は強制しない
  else if (t.status === 'undecided' && isProgressedProfile(profile)) {
    t.status = 'legacy'; t.mode = 'skip'; t.stage = 'done';
  }
  if (!Array.isArray(t.ackSteps)) t.ackSteps = [];
  if (!Array.isArray(t.completedSteps)) t.completedSteps = [];
  return t;
}
export function validateTutorialData(profile, fail) {
  const t = profile.tutorial;
  if (t === undefined) return; // 旧セーブは ensure で補完
  if (!t || typeof t !== 'object' || Array.isArray(t))
    fail('tutorial must be an object');
  if (t.version !== TUTORIAL_VERSION) fail('tutorial.version invalid');
  if (t.mode !== null && !TUTORIAL_MODES.includes(t.mode))
    fail('tutorial.mode invalid');
  if (!['undecided', 'active', 'completed', 'skipped', 'legacy']
      .includes(t.status)) fail('tutorial.status invalid');
  if (!TUTORIAL_STAGES.includes(t.stage)) fail('tutorial.stage invalid');
  for (const k of ['rewardGranted', 'deckConfirmed', 'battleSkipped'])
    if (typeof t[k] !== 'boolean') fail(`tutorial.${k} must be boolean`);
  if (!Number.isInteger(t.attempts) || t.attempts < 0)
    fail('tutorial.attempts invalid');
  if (!Array.isArray(t.ackSteps) || !Array.isArray(t.completedSteps))
    fail('tutorial step lists invalid');
  if (t.rewardGranted && !profile.unlockedCards.includes(TUTORIAL_REWARD.cardId))
    fail('tutorial reward granted but card not unlocked');
  if (t.status === 'completed' && t.stage !== 'done')
    fail('tutorial completed stage mismatch');
}
// 固定報酬を一度だけ付与する（呼び出し側で hold 型保存に包むこと）。
export function grantTutorialReward(profile, source = 'tutorial') {
  const t = ensureTutorial(profile);
  if (t.rewardGranted)
    return { granted: false, duplicate: true, ...TUTORIAL_REWARD };
  profile.coins = (profile.coins || 0) + TUTORIAL_REWARD.coins;
  profile.materials = (profile.materials || 0) + TUTORIAL_REWARD.materials;
  const cardId = TUTORIAL_REWARD.cardId;
  if (!profile.unlockedCards.includes(cardId))
    profile.unlockedCards.push(cardId);
  profile.ownedCardCounts = profile.ownedCardCounts || {};
  profile.ownedCardCounts[cardId] =
    Math.min(3, (profile.ownedCardCounts[cardId] || 0) + 1);
  t.rewardGranted = true;
  t.rewardSource = source;
  return { granted: true, duplicate: false, ...TUTORIAL_REWARD,
    cardName: CARD_MAP[cardId]?.name || cardId };
}
// デッキ入れ替え検証（25枚・所持・同一上限・解放済み）。
export function validateTutorialDeck(profile, deck) {
  const errors = [];
  if (!Array.isArray(deck) || deck.length !== 25)
    errors.push(`deck must have 25 cards (got ${deck?.length})`);
  const counts = {};
  for (const id of deck || []) {
    if (!CARD_MAP[id] || CARD_MAP[id].token) {
      errors.push(`invalid card: ${id}`); continue;
    }
    if (!profile.unlockedCards?.includes(id))
      errors.push(`card not unlocked: ${id}`);
    counts[id] = (counts[id] || 0) + 1;
    if (counts[id] > 3) errors.push(`more than 3 copies of ${id}`);
    if (counts[id] > (profile.ownedCardCounts?.[id] || 0))
      errors.push(`deck copies exceed owned count for ${id}`);
  }
  return { ok: errors.length === 0, errors };
}

// データ駆動ステップ定義。将来拡張（工房・世界法則・リーダー解放・
// オート/回想・絆/贈り物・切符ポスト・再閲覧・再練習）はここへ
// ステップを追加し、target セレクタと advance 条件を定義して接続する。
// target は data-testid 等のセレクタ（固定ピクセル座標は使わない）。
export const TUTORIAL_STEPS = Object.freeze([
  { id: 'station-train', mode: 'basic', screen: 'station',
    target: '[data-testid="facility-train"]',
    text: 'まずは境界列車に乗ってみましょう。' },
  { id: 'destination-depart', mode: 'basic', screen: 'tutorial-destination',
    target: '[data-testid="tutorial-depart"]',
    text: 'この島で冒険の基本を学びましょう。' },
  { id: 'map-to-battle', mode: 'basic', screen: 'tutorial-map',
    target: '[data-testid="tutorial-node-battle"]',
    text: '金色に光っているマスが、次に進める場所です。本編では複数のルートから進み方を選べます。' },
  { id: 'mulligan-select', mode: 'basic', screen: 'battle',
    target: '[data-testid="hand-card"][data-card-id="neu_u05"]',
    text: '最初の手札は一度だけ交換できます。序盤に使いにくいカードを交換しましょう。' },
  { id: 'mulligan-confirm', mode: 'basic', screen: 'battle',
    target: '[data-testid="mulligan-confirm"]',
    text: '交換するカードを選んだら、確定しましょう。' },
  { id: 't1-mana', mode: 'basic', screen: 'battle', ack: true,
    target: '[data-testid="mana-crystals"]',
    text: 'カードを使うにはマナが必要です。マナはターンごとに増えます。' },
  { id: 't1-summon', mode: 'basic', screen: 'battle',
    target: '[data-testid="hand-card"][data-card-id="neu_u01"]',
    text: 'このカードは1マナで使用できます。ユニットを召喚してみましょう。' },
  { id: 't1-sick', mode: 'basic', screen: 'battle', ack: true,
    target: '[data-testid="ally-unit"]',
    text: '通常、召喚したターンは攻撃できません。' },
  { id: 't1-end', mode: 'basic', screen: 'battle',
    target: '[data-testid="end-turn"]',
    text: '行動が終わったらターンを終了しましょう。' },
  { id: 't2-guard', mode: 'basic', screen: 'battle', ack: true,
    target: '[data-testid="enemy-unit"]',
    text: '防壁を持つ敵がいる間は攻撃先が制限されます。まずは防壁を突破しましょう。' },
  { id: 't2-spell', mode: 'basic', screen: 'battle',
    target: '[data-testid="hand-card"][data-card-id="neu_s01"]',
    text: 'インクの一閃で防壁に2ダメージを与えましょう。' },
  { id: 't2-spell-target', mode: 'basic', screen: 'battle',
    target: '[data-testid="enemy-unit"]',
    text: '対象の防壁ユニットを選んでください。' },
  { id: 't2-attack-select', mode: 'basic', screen: 'battle',
    target: '[data-testid="ally-unit"]',
    text: '攻撃できる味方ユニットを選んでください。' },
  { id: 't2-attack-target', mode: 'basic', screen: 'battle',
    target: '[data-testid="enemy-leader"]',
    text: '敵リーダーを選んで攻撃しましょう。' },
  { id: 't2-summon', mode: 'basic', screen: 'battle',
    target: '[data-testid="hand-card"][data-card-id="neu_u01"]',
    text: '余ったマナで、もう1体召喚してみましょう。' },
  { id: 't2-end', mode: 'basic', screen: 'battle',
    target: '[data-testid="end-turn"]',
    text: '行動が終わったらターンを終了しましょう。' },
  { id: 't3-skill', mode: 'basic', screen: 'battle',
    target: '[data-testid="leader-skill"]',
    text: 'リーダーには固有の能力があります。2マナを使ってカードを1枚引いてみましょう。' },
  { id: 't3-free', mode: 'basic', screen: 'battle',
    target: '[data-testid="enemy-leader"]',
    text: '基本の操作はこれで完了です。敵リーダーのHPを0にしましょう。' },
  { id: 'reward-deck', mode: 'basic', screen: 'reward',
    target: '[data-testid="tutorial-deck-edit"]',
    text: '新しいカードを獲得しました。デッキに加えてみましょう。' },
  { id: 'deck-remove', mode: 'basic', screen: 'rundeck',
    target: `[data-testid="deck-remove-btn"][data-card-id="${TUTORIAL_REMOVE_CARD_ID}"]`,
    text: '新しいカードを入れるため、デッキから1枚外しましょう。' },
  { id: 'deck-add', mode: 'basic', screen: 'rundeck',
    target: `[data-testid="deck-add-btn"][data-card-id="${TUTORIAL_REWARD.cardId}"]`,
    text: '獲得したカードをデッキに加えましょう。' },
  { id: 'deck-save', mode: 'basic', screen: 'rundeck',
    target: '[data-testid="deck-save"]',
    text: '編成を確定しましょう。これで新しいデッキを使えます。' },
  { id: 'final-node', mode: 'basic', screen: 'tutorial-map',
    target: '[data-testid="tutorial-node-final"]',
    text: '冒険の準備ができました。新しい世界へ出発しましょう。' },
  // 本作の機能のみ学ぶモード（短縮版・独自機能中心）
  { id: 'feat-station', mode: 'features', screen: 'station',
    target: '[data-testid="facility-train"]',
    text: '境界駅の施設で編成・修復・交流ができます。まずは発着場へ進みましょう。' },
  { id: 'feat-destination', mode: 'features', screen: 'tutorial-destination',
    target: '[data-testid="tutorial-depart"]',
    text: '行き先を選んで出発します。世界法則はデッキごとに装備でき、出発時に引き継がれます。' },
  { id: 'feat-map', mode: 'features', screen: 'tutorial-map',
    target: '[data-testid="tutorial-node-battle"]',
    text: '冒険マップでは進むマスを選んで進みます。本編では複数ルート・イベント・休憩があります。' },
  { id: 'feat-battle', mode: 'features', screen: 'battle', ack: true,
    target: '[data-testid="turn-indicator"]',
    text: '練習戦闘です。基本操作の説明は省略します。勝利して報酬と編成の流れを確認しましょう。' },
  { id: 'feat-reward', mode: 'features', screen: 'reward',
    target: '[data-testid="tutorial-deck-edit"]',
    text: '報酬カードは冒険中デッキ編集でその場で編成へ加えられます。' },
  { id: 'feat-deck', mode: 'features', screen: 'rundeck',
    target: '[data-testid="deck-save"]',
    text: '編成を確定すると保存デッキにも反映されます。カード強化は修復工房で行います。' },
  { id: 'feat-final', mode: 'features', screen: 'tutorial-map',
    target: '[data-testid="tutorial-node-final"]',
    text: '終着駅から境界駅へ帰還します。クリア後はオート攻略・回想の旅・切符ポスト等が順に解放されます。' },
]);
export const tutorialStepById = id =>
  TUTORIAL_STEPS.find(s => s.id === id) || null;
