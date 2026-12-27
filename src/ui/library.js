// 時空の記憶書庫（Phase 03.3B）の表示定義と純粋ヘルパ。
// 収集判定・報酬管理は src/data/library.js と src/run/run.js が正で、
// ここでは配置・ページング・演出時間だけを扱う（ゲーム状態は変更しない）。

export const LIBRARY_DEFS = {
  // 背景1672x941に対する%座標
  title: { top: 2.2 },
  // 初期画面: 中央テーブルの共通見開き絵本のみ
  openBook: { left: 50, top: 60, width: 40 }, // 03.3G: 机上に寝かせて接地（CSS rotateX）
  // 召喚後: 星空の前へ浮かぶ絵本（1画面最大3冊、以降は左右スライド）
  booksPerView: 3,
  bookSlots: [
    { x: 31, y: 42, w: 13.5 },
    { x: 50, y: 38, w: 15 },
    { x: 69, y: 42, w: 13.5 },
  ],
  summary: { bottom: 3.2 },
  // 閲覧画面: 共通見開き絵本を中央に大きく配置し、動的UIを重ねる
  reader: { left: 50, top: 51, width: 68 },
  // ページ内容領域（見開き絵本画像に対する%）
  pageLeft: { left: 6.5, top: 9, width: 40, height: 79 },
  pageRight: { left: 53.5, top: 9, width: 40, height: 79 },
  cardsPerSpread: 8, // 左右各4枚
  stars: { count: 26, shortCount: 12 },
  particles: { count: 14, shortCount: 6 },
  summonFx: { durationMs: 1100, shortDurationMs: 450, skipDurationMs: 0 },
  openFx: { durationMs: 700, shortDurationMs: 300, skipDurationMs: 0 },
  pageFx: { durationMs: 450, shortDurationMs: 200, skipDurationMs: 0 },
  completeFx: { durationMs: 2200, shortDurationMs: 900, skipDurationMs: 0 },
};

// 絵本スライド: 表示範囲をクランプし、見える冊だけを返す
export function visibleBooks(books, offset = 0, perView = LIBRARY_DEFS.booksPerView) {
  const list = books || [];
  const maxOffset = Math.max(0, list.length - perView);
  const clamped = Math.min(Math.max(0, offset), maxOffset);
  return {
    offset: clamped,
    maxOffset,
    visible: list.slice(clamped, clamped + perView),
    canPrev: clamped > 0,
    canNext: clamped < maxOffset,
  };
}

// 見開きページング（左右各4枚・計8枚）。範囲外はクランプする。
export function spreadPage(items, page = 0, perSpread = LIBRARY_DEFS.cardsPerSpread) {
  const list = items || [];
  const pageCount = Math.max(1, Math.ceil(list.length / perSpread));
  const clamped = Math.min(Math.max(0, page), pageCount - 1);
  const slice = list.slice(clamped * perSpread, (clamped + 1) * perSpread);
  const half = Math.ceil(perSpread / 2);
  return {
    page: clamped,
    pageCount,
    left: slice.slice(0, half),
    right: slice.slice(half),
    canPrev: clamped > 0,
    canNext: clamped < pageCount - 1,
  };
}

// 星の足跡の表示座標（%）。魔法の国は見開き全面へ拡大表示するため、
// ルート地点を中心から外側へ広げて星座画像へ重ねる（表示専用）。
export function libraryStarDisplayPos(bookId, pos) {
  const x = pos.x / 16, y = pos.y / 12.5;
  if (bookId !== 'magic') return { x, y };
  return {
    x: Math.min(96, Math.max(4, 50 + (x - 50) * 1.9)),
    y: Math.min(94, Math.max(6, 50 + (y - 50) * 1.12)),
  };
}

// 人物図鑑の公開判定（未解放情報は名前・能力・衣装を出さない）
export function personRevealed(person, { unlockedLeaders, encounteredEnemies } = {}) {
  if (!person) return false;
  if (person.reveal === 'leader-unlocked')
    return (unlockedLeaders || []).includes(person.personId);
  if (person.reveal === 'enemy-encountered')
    return (encounteredEnemies || []).includes(person.personId);
  return false;
}
