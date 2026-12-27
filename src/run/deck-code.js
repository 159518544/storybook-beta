// Phase 05.3 デッキコード: カードID・枚数・デッキ名・代表カード・装備法則のみを
// 共有する。セーブデータ・認証情報・所持/Lv情報は含めない。
// 形式: SBDECK1.<base64url(JSON)>.<FNV-1aチェックサム8桁>
// チェックサム不一致（改変・破損）は読込を拒否する。
import { CARD_MAP } from '../data/cards.js';
import { PLAYER_DECK_SIZE } from '../data/run-masters.js';

export const DECK_CODE_PREFIX = 'SBDECK1';
const MAX_COPIES = 3;
const NAME_MAX = 24;

function checksum(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_')
    .replace(/=+$/, '');
}
function fromBase64Url(value) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
function normalizeName(name) {
  if (typeof name !== 'string') throw new Error('デッキ名が不正です');
  const trimmed = name.trim();
  if (!trimmed || [...trimmed].length > NAME_MAX ||
      /[\u0000-\u001f\u007f]/.test(trimmed))
    throw new Error('デッキ名が不正です');
  return trimmed;
}
function validateCounts(cards) {
  if (!cards || typeof cards !== 'object' || Array.isArray(cards))
    throw new Error('デッキコードのカード構成が不正です');
  const counts = {};
  let total = 0;
  for (const [cardId, n] of Object.entries(cards)) {
    const card = CARD_MAP[cardId];
    if (!card || card.token || !card.collectible)
      throw new Error(`編成できないカードが含まれています: ${cardId}`);
    if (!Number.isInteger(n) || n < 1 || n > MAX_COPIES)
      throw new Error(`枚数が不正です: ${cardId} x${n}`);
    counts[cardId] = n;
    total += n;
  }
  if (total !== PLAYER_DECK_SIZE)
    throw new Error(`デッキは${PLAYER_DECK_SIZE}枚必要です（コード内${total}枚）`);
  return counts;
}

export function encodeDeckCode({ name, cards, coverCardId = null, lawId = null } = {}) {
  const counts = validateCounts(cards);
  const cover = coverCardId && counts[coverCardId] ? coverCardId : null;
  if (coverCardId && !cover)
    throw new Error('代表カードはデッキ内のカードから選んでください');
  if (lawId !== null && (typeof lawId !== 'string' || !lawId))
    throw new Error('装備法則が不正です');
  const payload = {
    v: 1,
    name: normalizeName(name),
    cover,
    law: lawId,
    cards: Object.fromEntries(Object.entries(counts)
      .sort(([a], [b]) => a.localeCompare(b))),
  };
  const body = toBase64Url(JSON.stringify(payload));
  return `${DECK_CODE_PREFIX}.${body}.${checksum(body)}`;
}

export function decodeDeckCode(code) {
  if (typeof code !== 'string' || !code.trim())
    throw new Error('デッキコードを入力してください');
  const parts = code.trim().split('.');
  if (parts.length !== 3 || parts[0] !== DECK_CODE_PREFIX)
    throw new Error('デッキコードの形式が違います');
  const [, body, sum] = parts;
  if (!/^[A-Za-z0-9_-]+$/.test(body) || checksum(body) !== sum)
    throw new Error('デッキコードが改変または破損しています');
  let payload;
  try { payload = JSON.parse(fromBase64Url(body)); }
  catch { throw new Error('デッキコードを読み取れませんでした'); }
  if (!payload || payload.v !== 1)
    throw new Error('対応していないデッキコードです');
  const counts = validateCounts(payload.cards);
  const cover = payload.cover ?? null;
  if (cover !== null && !counts[cover])
    throw new Error('代表カードがデッキ内にありません');
  const lawId = payload.law ?? null;
  if (lawId !== null && (typeof lawId !== 'string' || !lawId))
    throw new Error('装備法則が不正です');
  return { name: normalizeName(payload.name), cards: counts,
    coverCardId: cover, lawId };
}

// 読込可否の検証。不足分は勝手に補完せず、不足内訳を明示して拒否する。
export function validateDeckCodeImport(profile, decoded) {
  const shortages = [];
  for (const [cardId, need] of Object.entries(decoded.cards)) {
    const ownedRaw = profile?.ownedCardCounts?.[cardId];
    const owned = Number.isInteger(ownedRaw) ? ownedRaw
      : profile?.unlockedCards?.includes(cardId) ? 1 : 0;
    if (owned < need)
      shortages.push({ cardId, name: CARD_MAP[cardId]?.name || cardId,
        need, owned, missing: need - owned });
  }
  shortages.sort((a, b) => a.cardId.localeCompare(b.cardId));
  return {
    ok: shortages.length === 0,
    shortages,
    missingTotal: shortages.reduce((s, x) => s + x.missing, 0),
    errors: shortages.map(x =>
      `${x.name}が${x.missing}枚不足（必要${x.need}枚／所持${x.owned}枚）`),
  };
}
export function importDeckCode(profile, code) {
  const decoded = decodeDeckCode(code);
  const check = validateDeckCodeImport(profile, decoded);
  if (!check.ok) {
    const error = new Error(
      `所持不足のため取り込めません：${check.errors.join('、')}`);
    error.shortages = check.shortages;
    throw error;
  }
  return decoded;
}
