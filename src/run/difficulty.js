// Phase 39 難易度選択・新難易度出現の状態管理（純粋ロジック）。
// 出現状態（切符が見える）と挑戦可能状態（解放済み）を分離し、国ごとに管理する。
// Hard以降は最終ボス直接対決1戦の形式。未実装の国・難易度
// （isPlayableCountryDifficulty=false）は「準備中」で出発不可
// （Phase 40でおもちゃの国Hardのみ実装済み。数値を独断で決めない）。
// 保存は呼び出し側が共通保存基盤（commitTransaction / saveCheckpoint）で行い、
// 保存成功前に出現演出を実行しない。ここでは状態遷移だけを担う。
import { COUNTRIES, DIFFICULTIES, isPlayableCountryDifficulty } from '../data/growth.js';

export const DIFFICULTY_IDS = DIFFICULTIES.map(d => d.difficultyId);
export const difficultyDef = id =>
  DIFFICULTIES.find(d => d.difficultyId === id) || null;
export const countryDef = id =>
  COUNTRIES.find(c => c.countryId === id) || null;

// Phase 42: 難易度説明を国ごとに生成する。boss形式は COUNTRIES.bossName を
// 展開し、その国で未実装（isPlayableCountryDifficulty=false）なら
// 「現在は準備中です」を必ず含める。Normalは既存文のまま。
// 将来の国追加でも特定国のボス名固定にならない。
export function difficultyDescription(countryId, difficultyId) {
  const def = difficultyDef(difficultyId);
  if (!def) return '';
  if (def.mode !== 'boss') return def.description;
  const bossName = countryDef(countryId)?.bossName || '最終ボス';
  let text = def.description.replaceAll('{bossName}', bossName);
  if (!isPlayableCountryDifficulty(countryId, difficultyId) &&
      !text.includes('現在は準備中です'))
    text += '現在は準備中です。';
  return text;
}

// Phase 42: 時空の記憶書庫「星の足跡」のHard完成度表示。
// Hard実装済みの国は最終ボス直接対決1戦のため点灯できる星は1つだけ
// （validatorも最終ボスの星のみ許可）。未実装の国は準備中表示にする。
// 判定はマスター由来（isPlayableCountryDifficulty）で国名分岐しない。
export function hardStarCompletionText(countryId, hard) {
  const count = hard?.count ?? 0;
  if (isPlayableCountryDifficulty(countryId, 'hard')) {
    const total = difficultyDef('hard')?.mode === 'boss'
      ? 1 : (hard?.total ?? 0);
    return `Hard完成度：${count} / ${total}星（最終ボス直接対決）`;
  }
  return `Hard完成度：${count} / ${hard?.total ?? 0}星（準備中）`;
}

// Phase 42: チュートリアル（はじまりの島）の世界選択切符。
// 島はNormal（練習）のみ。切符は初期出現（appearsAfter=null）の
// Normal・Hardの2枚だけを出し、Expert/Lunaticは出現条件どおり出さない。
// 選択中はNormalのみ、Hardはロック表示で押すと理由を通知する。
export function tutorialTicketDifficulties() {
  return DIFFICULTIES.filter(d => !d.appearsAfter);
}
export function tutorialTicketState(difficultyId) {
  const selected = difficultyId === 'normal';
  return {
    difficultyId,
    selected,
    locked: !selected,
    subText: selected ? '練習・切符消費なし' : 'Normal（練習）のみ',
    notice: selected ? null
      : 'はじまりの島はNormal（練習）のみです。',
  };
}
const prevOf = id => {
  const i = DIFFICULTY_IDS.indexOf(id);
  return i > 0 ? DIFFICULTY_IDS[i - 1] : null;
};
const nextOf = id => {
  const i = DIFFICULTY_IDS.indexOf(id);
  return i >= 0 && i < DIFFICULTY_IDS.length - 1
    ? DIFFICULTY_IDS[i + 1] : null;
};
const clearsOf = (profile, countryId, difficultyId) =>
  profile?.countryProgress?.[countryId]?.[difficultyId]?.clears || 0;

export function emptyDifficultyCountryProgress() {
  return {
    selected: 'normal',
    windowStart: 0,
    // 出現: Normal/Hardは初期表示。ExpertはHard初回クリア後、
    // LunaticはExpert初回クリア後に出現する。
    appeared: { normal: true, hard: true, expert: false, lunatic: false },
    // 挑戦可能（解放）: 前難易度の初回クリアで解放。出現とは別管理。
    unlocked: { normal: true, hard: false, expert: false, lunatic: false },
    // 新難易度出現演出の未実行分。保存成功後にのみ消費（演出）する。
    pendingNew: null, // { difficultyId, processId } | null
    seenNew: [],
  };
}
export function emptyDifficultyProgress() {
  return Object.fromEntries(COUNTRIES.map(c =>
    [c.countryId, emptyDifficultyCountryProgress()]));
}

// クリア記録から出現・解放を導出して同期する（冪等）。
// 既にクリア記録がある旧セーブでは出現済みとして扱い、演出は積まない
// （pendingNew は recordDifficultyFirstClear の遷移時のみ生成する）。
export function syncDifficultyProgress(profile) {
  if (!profile.difficultyProgress ||
      typeof profile.difficultyProgress !== 'object' ||
      Array.isArray(profile.difficultyProgress))
    profile.difficultyProgress = emptyDifficultyProgress();
  for (const country of COUNTRIES) {
    const cid = country.countryId;
    let st = profile.difficultyProgress[cid];
    if (!st || typeof st !== 'object' || Array.isArray(st))
      st = profile.difficultyProgress[cid] =
        emptyDifficultyCountryProgress();
    const empty = emptyDifficultyCountryProgress();
    if (!st.appeared || typeof st.appeared !== 'object')
      st.appeared = { ...empty.appeared };
    if (!st.unlocked || typeof st.unlocked !== 'object')
      st.unlocked = { ...empty.unlocked };
    if (!Array.isArray(st.seenNew)) st.seenNew = [];
    if (st.pendingNew === undefined) st.pendingNew = null;
    for (const id of DIFFICULTY_IDS) {
      const def = difficultyDef(id);
      const prev = prevOf(id);
      // 出現条件: appearsAfter が null なら初期出現、それ以外は
      // appearsAfter 難易度の初回クリア後。
      if (!def.appearsAfter || clearsOf(profile, cid, def.appearsAfter) >= 1)
        st.appeared[id] = true;
      // 解放条件: 前難易度の初回クリア（Normalは常時解放）。
      if (!prev || clearsOf(profile, cid, prev) >= 1)
        st.unlocked[id] = true;
      if (typeof st.appeared[id] !== 'boolean')
        st.appeared[id] = !!st.appeared[id];
      if (typeof st.unlocked[id] !== 'boolean')
        st.unlocked[id] = !!st.unlocked[id];
    }
    if (!DIFFICULTY_IDS.includes(st.selected) || !st.appeared[st.selected])
      st.selected = 'normal';
    if (!Number.isInteger(st.windowStart) || st.windowStart < 0)
      st.windowStart = 0;
    const visible = DIFFICULTY_IDS.filter(id => st.appeared[id]);
    st.windowStart = Math.min(st.windowStart,
      Math.max(0, visible.length - 2));
    // pendingNew は出現済み・未視聴のものだけを保持する
    if (st.pendingNew &&
        (!DIFFICULTY_IDS.includes(st.pendingNew.difficultyId) ||
         !st.appeared[st.pendingNew.difficultyId] ||
         st.seenNew.includes(st.pendingNew.difficultyId)))
      st.pendingNew = null;
  }
  return profile.difficultyProgress;
}
export function ensureDifficultyProgress(profile) {
  return syncDifficultyProgress(profile);
}
export function difficultyCountryState(profile, countryId) {
  ensureDifficultyProgress(profile);
  return profile.difficultyProgress[countryId] ||
    emptyDifficultyCountryProgress();
}
export function visibleDifficultyIds(profile, countryId) {
  const st = difficultyCountryState(profile, countryId);
  return DIFFICULTY_IDS.filter(id => st.appeared[id]);
}

// 難易度1件の表示・挑戦状態。state:
// hidden（未出現）/ locked（出現済み・未解放）/ preparing（解放済み・
// 未実装のため準備中）/ challengeable（挑戦可能）
export function difficultyStatus(profile, countryId, difficultyId) {
  const def = difficultyDef(difficultyId);
  if (!def) return null;
  const st = difficultyCountryState(profile, countryId);
  const clears = clearsOf(profile, countryId, difficultyId);
  const appeared = !!st.appeared[difficultyId];
  const unlocked = !!st.unlocked[difficultyId];
  const implemented = isPlayableCountryDifficulty(countryId, difficultyId);
  const state = !appeared ? 'hidden'
    : !unlocked ? 'locked'
    : !implemented ? 'preparing' : 'challengeable';
  const prev = prevOf(difficultyId);
  return {
    countryId, difficultyId, name: def.name, mode: def.mode,
    appeared, unlocked, implemented, clears,
    firstClear: clears >= 1, state,
    canDepart: state === 'challengeable',
    isNew: st.pendingNew?.difficultyId === difficultyId,
    unlockText: prev
      ? `${difficultyDef(prev).name}を初回クリアすると解放されます`
      : '最初から挑戦できます',
    appearText: def.appearsAfter
      ? `${difficultyDef(def.appearsAfter).name}初回クリア後に出現します`
      : '最初から表示されます',
    description: difficultyDescription(countryId, difficultyId),
  };
}

// 攻略状況ごとの初期表示（2枚窓の開始位置と選択）。
// 初回/Normalクリア: Normal・Hard / Hardクリア: Hard・Expert /
// Expertクリア: Expert・Lunatic / Lunaticクリア: 前回選択を維持。
export function initialTicketWindow(profile, countryId) {
  const st = difficultyCountryState(profile, countryId);
  const visible = visibleDifficultyIds(profile, countryId);
  let startId = 'normal';
  if (clearsOf(profile, countryId, 'lunatic') >= 1)
    startId = visible.includes(st.selected) ? st.selected : 'expert';
  else if (clearsOf(profile, countryId, 'expert') >= 1)
    startId = 'expert';
  else if (clearsOf(profile, countryId, 'hard') >= 1)
    startId = 'hard';
  const idx = Math.max(0, visible.indexOf(startId));
  const windowStart = Math.min(idx, Math.max(0, visible.length - 2));
  return {
    visible,
    windowStart,
    window: visible.slice(windowStart, windowStart + 2),
    selected: clearsOf(profile, countryId, 'lunatic') >= 1 &&
        visible.includes(st.selected)
      ? st.selected : visible[windowStart] || 'normal',
  };
}

// 切符選択（国ごとに前回選択を保持）。未出現は選択不可。
export function selectDifficulty(profile, countryId, difficultyId) {
  const st = difficultyCountryState(profile, countryId);
  if (!st.appeared[difficultyId]) return false;
  st.selected = difficultyId;
  const visible = visibleDifficultyIds(profile, countryId);
  const idx = visible.indexOf(difficultyId);
  if (idx < st.windowStart) st.windowStart = idx;
  if (idx > st.windowStart + 1)
    st.windowStart = Math.min(idx - 1, Math.max(0, visible.length - 2));
  return true;
}
// 窓を左右へ1枚分移動する。選択も窓内の端へ追随する。
export function moveTicketWindow(profile, countryId, dir) {
  const st = difficultyCountryState(profile, countryId);
  const visible = visibleDifficultyIds(profile, countryId);
  const maxStart = Math.max(0, visible.length - 2);
  const next = Math.min(maxStart, Math.max(0, st.windowStart + dir));
  if (next === st.windowStart) return false;
  st.windowStart = next;
  const windowIds = visible.slice(next, next + 2);
  if (!windowIds.includes(st.selected))
    st.selected = dir > 0 ? windowIds[windowIds.length - 1] : windowIds[0];
  return true;
}

// 初回クリア遷移の記録。クリア数加算の前後で呼ぶ想定で、
// 「今回が初回」かつ次難易度が新たに出現する場合に pendingNew を積む。
// 同一 processId・視聴済み・既にpending の場合は二重に積まない（冪等）。
// 戻り値: 新規出現イベント {countryId, difficultyId, processId} | null
export function recordDifficultyFirstClear(profile, countryId,
    difficultyId, processId = null) {
  const st = difficultyCountryState(profile, countryId);
  const nextId = nextOf(difficultyId);
  // 解放・出現の同期（クリア記録は呼び出し側で加算済みであること）
  syncDifficultyProgress(profile);
  if (!nextId) return null;
  const nextDef = difficultyDef(nextId);
  // 次難易度の出現条件が今回の難易度でない場合は出現イベントなし
  // （例: Normal初回クリアではHardは初期出現済みのため演出なし）
  if (nextDef.appearsAfter !== difficultyId) return null;
  if (st.seenNew.includes(nextId)) return null;
  if (st.pendingNew?.difficultyId === nextId) return null;
  const event = { countryId, difficultyId: nextId,
    processId: processId || `difficulty-new:${countryId}:${nextId}` };
  st.pendingNew = { difficultyId: nextId, processId: event.processId };
  return event;
}

// 出現演出の消費。保存成功後に1回だけ呼ぶ。二重実行は false。
export function consumePendingDifficultyFx(profile, countryId, processId) {
  const st = difficultyCountryState(profile, countryId);
  if (!st.pendingNew) return false;
  if (processId && st.pendingNew.processId !== processId) return false;
  if (!st.seenNew.includes(st.pendingNew.difficultyId))
    st.seenNew.push(st.pendingNew.difficultyId);
  st.pendingNew = null;
  return true;
}
export function pendingDifficultyFx(profile, countryId) {
  const st = difficultyCountryState(profile, countryId);
  return st.pendingNew ? { countryId, ...st.pendingNew } : null;
}
