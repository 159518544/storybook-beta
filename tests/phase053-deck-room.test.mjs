// Phase 05.3 デッキ編成システム刷新: 9枠・移行・4構築経路・自動構築・
// テーマ・デッキコード・フィルタ/タグ・分析・undo/redo・代表カード
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createProfile, serializeProfile, deserializeProfile, grantCards,
  listSavedDecks, getSavedDeck, getSelectedSavedDeck, createSavedDeck,
  saveSavedDeck, selectSavedDeck, deleteSavedDeck, setSavedDeckCover,
  selectProfileLeader, deckRoomStatus, DECK_SLOTS_PER_LEADER,
  recordLibraryEncounter,
} from '../src/run/run.js';
import { COLLECTIBLE_CARDS, CARD_MAP } from '../src/data/cards.js';
import {
  SYNERGY_TAGS, DECK_THEMES, synergyTagsOfCard, synergyRolesOf,
} from '../src/data/deck-synergy.js';
import {
  buildAutoDeck, buildDeckDraft, autoDeckCandidates,
  AUTO_DECK_WEIGHTS, AUTO_DECK_CURVE,
} from '../src/run/deck-builder.js';
import {
  encodeDeckCode, decodeDeckCode, importDeckCode, validateDeckCodeImport,
} from '../src/run/deck-code.js';
import {
  ownedCardEntries, filterOwnedCards, analyzeDeck, deckCoverCardId,
  autoCoverCardId, deckAverageLevel, createDeckHistory, pushDeckHistory,
  undoDeckHistory, redoDeckHistory,
} from '../src/ui/deck-room.js';
import { resolveCard } from '../src/data/growth.js';

const fullProfile = () => {
  const p = createProfile();
  p.unlockedCards = COLLECTIBLE_CARDS.map(c => c.cardId);
  p.ownedCardCounts = Object.fromEntries(p.unlockedCards.map(id => [id, 3]));
  p.unlockedLeaders = ['traveler', 'doll-girl'];
  p.unlockedLaws = ['endless-play'];
  p.flags = { midbossFirst: true, finalbossFirst: true, upperCountry: true };
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  recordLibraryEncounter(p, 'plush-guardian');
  recordLibraryEncounter(p, 'forgotten-doll-girl');
  selectProfileLeader(p, 'traveler');
  return p;
};
const total = counts => Object.values(counts).reduce((a, n) => a + n, 0);

test('9枠: リーダーごとに9枠まで保存・読込でき10枠目は拒否', () => {
  const p = createProfile();
  const counts = { ...getSelectedSavedDeck(p).cards };
  for (let i = 0; i < 8; i++)
    createSavedDeck(p, 'traveler', { name: `枠${i + 2}`, cards: counts });
  assert.equal(listSavedDecks(p, 'traveler').length, 9);
  assert.equal(deckRoomStatus(p).slotsPerLeader, 9);
  assert.throws(() => createSavedDeck(p, 'traveler', { cards: counts }),
    /slots full/);
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(listSavedDecks(restored, 'traveler').length, 9);
  assert.deepEqual(listSavedDecks(restored, 'traveler').map(d => d.deckId),
    listSavedDecks(p, 'traveler').map(d => d.deckId));
});

test('旧3枠セーブ移行: 上限緩和のみでID・選択・名前・所持・Lvを維持', () => {
  const p = createProfile();
  grantCards(p, ['neu_u08', 'neu_u09']);
  const counts = { ...getSelectedSavedDeck(p).cards };
  const second = createSavedDeck(p, 'traveler',
    { name: '旧2枠目', cards: counts });
  const third = createSavedDeck(p, 'traveler',
    { name: '旧3枠目', cards: counts });
  selectSavedDeck(p, second.deckId);
  p.cardLevels.neu_u01 = 5;
  const ownedBefore = { ...p.ownedCardCounts };
  // 旧版（3枠時代）のセーブJSONを再現する（coverCardIdなし）
  const old = JSON.parse(serializeProfile(p));
  assert.equal(old.deckRoom.decks.length, 3);
  assert.ok(old.deckRoom.decks.every(d => d.coverCardId === undefined));
  const migrated = deserializeProfile(JSON.stringify(old));
  assert.deepEqual(listSavedDecks(migrated, 'traveler').map(d => d.deckId),
    [getSelectedSavedDeck(p).deckId === second.deckId
      ? listSavedDecks(p, 'traveler')[0].deckId : null,
     second.deckId, third.deckId].filter(Boolean).length === 3
      ? listSavedDecks(p, 'traveler').map(d => d.deckId) : []);
  assert.equal(getSelectedSavedDeck(migrated).deckId, second.deckId);
  assert.equal(getSavedDeck(migrated, third.deckId).name, '旧3枠目');
  assert.deepEqual(migrated.ownedCardCounts, ownedBefore);
  assert.equal(migrated.cardLevels.neu_u01, 5);
  // 移行後は6枠追加できる
  for (let i = 0; i < 6; i++)
    createSavedDeck(migrated, 'traveler', { cards: counts });
  assert.equal(listSavedDecks(migrated, 'traveler').length, 9);
  deserializeProfile(serializeProfile(migrated));
});

test('代表カード: 任意項目として保存・検証・自動選択・編成外で解除', () => {
  const p = createProfile();
  const deck = getSelectedSavedDeck(p);
  assert.equal(deck.coverCardId, undefined); // 旧セーブ互換
  assert.ok(deckCoverCardId(p, deck)); // 自動選択
  assert.equal(autoCoverCardId(p, deck.cards), deckCoverCardId(p, deck));
  setSavedDeckCover(p, deck.deckId, 'neu_u05');
  assert.equal(deckCoverCardId(p, getSavedDeck(p, deck.deckId)), 'neu_u05');
  const restored = deserializeProfile(serializeProfile(p));
  assert.equal(getSavedDeck(restored, deck.deckId).coverCardId, 'neu_u05');
  // デッキ外・トークン・未知は拒否（保存時もセーブ検証時も）
  assert.throws(() => setSavedDeckCover(p, deck.deckId, 'toy_u01'),
    /coverCardId/);
  assert.throws(() => setSavedDeckCover(p, deck.deckId, 'toy_t01'),
    /coverCardId/);
  const tampered = JSON.parse(serializeProfile(p));
  tampered.deckRoom.decks[0].coverCardId = 'toy_u01';
  assert.throws(() => deserializeProfile(JSON.stringify(tampered)),
    /invalid profile/);
  const tamperedNull = JSON.parse(serializeProfile(p));
  tamperedNull.deckRoom.decks[0].coverCardId = null;
  assert.throws(() => deserializeProfile(JSON.stringify(tamperedNull)),
    /invalid profile/);
  // 代表カードを編成から外して保存すると自動選択へ戻る
  grantCards(p, ['neu_u08']);
  const counts = { ...deck.cards };
  delete counts.neu_u05; counts.neu_u08 = 1;
  saveSavedDeck(p, deck.deckId, { cards: counts });
  assert.equal(getSavedDeck(p, deck.deckId).coverCardId, undefined);
  assert.ok(deckCoverCardId(p, getSavedDeck(p, deck.deckId)));
  // 平均Lv
  p.cardLevels.neu_u01 = 10;
  assert.ok(deckAverageLevel(p, counts) > 1);
});

test('4構築経路のロジック: 手動0枚・複製・おまかせ・テーマ（保存前は未書込）', () => {
  const p = fullProfile();
  const before = listSavedDecks(p, 'traveler').length;
  const manual = buildDeckDraft(p, { leaderId: 'traveler', method: 'manual' });
  assert.deepEqual(manual.counts, {});
  const source = getSelectedSavedDeck(p);
  const copy = buildDeckDraft(p,
    { leaderId: 'traveler', method: 'copy', sourceDeck: source });
  assert.deepEqual(copy.counts, source.cards);
  assert.notEqual(copy.counts, source.cards); // 複製は独立コピー
  copy.counts.neu_u01 = 1;
  assert.notEqual(source.cards.neu_u01, 1);
  assert.throws(() => buildDeckDraft(p,
    { leaderId: 'doll-girl', method: 'copy', sourceDeck: source }),
    /同じリーダー/);
  const auto = buildDeckDraft(p, { leaderId: 'traveler', method: 'auto' });
  assert.equal(total(auto.counts), 25);
  assert.ok(auto.autoInfo.reasons.length > 0);
  const theme = buildDeckDraft(p,
    { leaderId: 'traveler', method: 'theme', themeId: 'rush' });
  assert.equal(total(theme.counts), 25);
  assert.equal(theme.autoInfo.themeId, 'rush');
  assert.throws(() => buildDeckDraft(p,
    { leaderId: 'traveler', method: 'theme', themeId: 'nope' }), /theme/);
  // ドラフト作成だけでは保存デッキへ書き込まれない（キャンセルで元維持）
  assert.equal(listSavedDecks(p, 'traveler').length, before);
});

test('自動構築制約: 25枚・同一3枚・所持以内・トークン/未解放除外・決定的', () => {
  const p = fullProfile();
  p.ownedCardCounts.neu_u01 = 1; // 所持制限
  delete p.ownedCardCounts.toy_u07;
  p.unlockedCards = p.unlockedCards.filter(id => id !== 'toy_u07');
  const r1 = buildAutoDeck(p, { leaderId: 'doll-girl' });
  const r2 = buildAutoDeck(p, { leaderId: 'doll-girl' });
  assert.equal(r1.ok, true);
  assert.equal(total(r1.counts), 25);
  assert.deepEqual(r1.counts, r2.counts); // 決定的
  for (const [id, n] of Object.entries(r1.counts)) {
    assert.ok(n >= 1 && n <= 3, id);
    assert.ok(n <= p.ownedCardCounts[id], id);
    assert.equal(CARD_MAP[id].token, false, id);
    assert.ok(p.unlockedCards.includes(id), id);
  }
  assert.equal(r1.counts.toy_u07, undefined);
  assert.ok((r1.counts.neu_u01 || 0) <= 1);
  // 候補自体にトークン・未解放が含まれない
  assert.ok(autoDeckCandidates(p).every(c =>
    !CARD_MAP[c.cardId].token && p.unlockedCards.includes(c.cardId)));
  // 重み・カーブ設定の正規化と目標
  assert.deepEqual(AUTO_DECK_WEIGHTS,
    { cost: 30, performance: 25, synergy: 20, level: 15, sustain: 10 });
  assert.deepEqual(AUTO_DECK_CURVE,
    { 1: 4, 2: 7, 3: 6, 4: 4, 5: 2, 6: 1, 7: 1 });
  assert.ok(Math.abs(Object.values(r1.normalizedWeights)
    .reduce((a, b) => a + b, 0) - 1) < 1e-9);
  // toy_u07未解放でもPhase10限定の7コスト（永遠の人形劇等）で7枠が埋まる
  assert.equal(r1.curveActual[7], 1);
  assert.equal(r1.counts.toy_u07, undefined);
  const full = buildAutoDeck(fullProfile(), { leaderId: 'traveler' });
  assert.deepEqual(full.curveActual,
    { 1: 4, 2: 7, 3: 6, 4: 4, 5: 2, 6: 1, 7: 1 });
  // 採用理由にスコア内訳がある
  for (const reason of r1.reasons) {
    assert.ok(reason.score > 0);
    assert.deepEqual(Object.keys(reason.components).sort(),
      ['cost', 'level', 'performance', 'sustain', 'synergy']);
    assert.ok(reason.reason.length > 0);
  }
});

test('自動構築: 実Lv性能で評価しレア度順にしない', () => {
  const p = fullProfile();
  // 低レア度カードをLv10にすると採用されやすくなる（Lv・実性能反映）
  p.cardLevels.neu_u01 = 10;
  const r = buildAutoDeck(p, { leaderId: 'traveler', themeId: 'rush' });
  const u01 = r.reasons.find(x => x.cardId === 'neu_u01');
  if (u01) assert.equal(u01.level, 10);
  // 全候補Lv1でもURが3枚固定で入るようなレア度順ではない
  const q = fullProfile();
  const auto = buildAutoDeck(q, { leaderId: 'traveler' });
  assert.ok((auto.counts.toy_u07 || 0) <= 2);
  const rarities = Object.entries(auto.counts)
    .map(([id, n]) => [CARD_MAP[id].rarity, n]);
  assert.ok(rarities.some(([r]) => r === 'N'));
});

test('全テーマ構築: 25枚・中核評価・処理時間', () => {
  const p = fullProfile();
  assert.equal(DECK_THEMES.length, 7);
  for (const theme of DECK_THEMES) {
    const started = performance.now();
    const r = buildAutoDeck(p, { leaderId: 'doll-girl', themeId: theme.id });
    const ms = performance.now() - started;
    assert.equal(r.ok, true, theme.id);
    assert.equal(total(r.counts), 25, theme.id);
    assert.ok(r.coreCopies >= theme.minCoreCopies,
      `${theme.id} core ${r.coreCopies} < ${theme.minCoreCopies}`);
    // Phase17で候補が収集69→107種に増え単独計測でも最大約1秒。並列実行時の
    // 揺らぎ込みで上限2000ms（桁違いの劣化検出は維持）
    assert.ok(ms < 4000, `${theme.id} ${ms}ms`); // Phase48 候補151種・並列揺らぎ
  }
  // テーマごとに構成が異なる（少なくとも速攻とスペル連携は別構成）
  const rush = buildAutoDeck(p, { leaderId: 'traveler', themeId: 'rush' });
  const spell = buildAutoDeck(p,
    { leaderId: 'traveler', themeId: 'spell-synergy' });
  assert.notDeepEqual(rush.counts, spell.counts);
  // 疾走中核: Phase17で魔法の疾走（mgc_r04/mgc_sr05）が候補に加わり
  // neu_u04固定ではなく疾走キーワード総枚数で確認する（実測4枚）
  const rushCopies = Object.entries(rush.counts)
    .filter(([id]) => CARD_MAP[id].keywords.includes('rush'))
    .reduce((a, [, n]) => a + n, 0);
  assert.ok(rushCopies >= 3, `rush copies ${rushCopies}`);
  // スペル連携は中核枚数を満たす（Phase10限定スペル追加で構成は変化）
  assert.ok(spell.coreCopies >= 1);
});

test('テーマ中核不足: 警告して汎用補完する', () => {
  const p = createProfile(); // 初期所持のみ（変身カードなし）
  const r = buildAutoDeck(p, { leaderId: 'traveler', themeId: 'transform' });
  assert.equal(total(r.counts), 25);
  assert.equal(r.coreCopies, 0);
  assert.ok(r.warnings.some(w => w.includes('中核') && w.includes('補完')));
});

test('所持不足: 不足枚数を明示し勝手に補完しない', () => {
  const p = createProfile();
  // 所持を合計20枚分まで削る
  let removed = 0;
  for (const id of Object.keys(p.ownedCardCounts)) {
    if (removed >= 5) break;
    const cut = Math.min(p.ownedCardCounts[id], 5 - removed);
    p.ownedCardCounts[id] -= cut;
    removed += cut;
    if (!p.ownedCardCounts[id]) {
      delete p.ownedCardCounts[id];
      p.unlockedCards = p.unlockedCards.filter(x => x !== id);
    }
  }
  const r = buildAutoDeck(p, { leaderId: 'traveler' });
  assert.equal(r.ok, false);
  assert.equal(r.shortage, 5);
  assert.equal(total(r.counts), 20);
  assert.ok(r.warnings.some(w => w.includes('5枚不足')));
});

test('デッキコード: 往復・改変拒否・所持不足拒否・情報最小化', () => {
  const p = fullProfile();
  const deck = getSelectedSavedDeck(p);
  const code = encodeDeckCode({ name: '共有デッキ', cards: deck.cards,
    coverCardId: 'neu_u05' });
  assert.ok(code.startsWith('SBDECK1.'));
  const decoded = decodeDeckCode(code);
  assert.equal(decoded.name, '共有デッキ');
  assert.deepEqual(decoded.cards, deck.cards);
  assert.equal(decoded.coverCardId, 'neu_u05');
  assert.deepEqual(importDeckCode(p, code), decoded);
  // コード内にはセーブ/認証情報が含まれない
  const payload = JSON.parse(Buffer.from(
    code.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'),
    'base64').toString('utf8'));
  assert.deepEqual(Object.keys(payload).sort(),
    ['cards', 'cover', 'law', 'name', 'v']);
  // 改変（1文字変更）はチェックサムで拒否
  const tampered = code.slice(0, -1) + (code.endsWith('0') ? '1' : '0');
  assert.throws(() => decodeDeckCode(tampered), /改変|破損/);
  const bodyTampered = code.replace(/SBDECK1\.(.)/,
    (m, c) => `SBDECK1.${c === 'A' ? 'B' : 'A'}`);
  assert.throws(() => decodeDeckCode(bodyTampered), /改変|破損/);
  assert.throws(() => decodeDeckCode('hello'), /形式/);
  assert.throws(() => decodeDeckCode(''), /入力/);
  // 所持不足は不足内訳付きで拒否し、補完しない
  const poor = createProfile();
  const rich = buildAutoDeck(p, { leaderId: 'traveler' });
  const richCode = encodeDeckCode({ name: '豪華', cards: rich.counts });
  const check = validateDeckCodeImport(poor, decodeDeckCode(richCode));
  assert.equal(check.ok, false);
  assert.ok(check.missingTotal > 0);
  assert.ok(check.shortages.every(s => s.missing === s.need - s.owned));
  assert.throws(() => importDeckCode(poor, richCode), /所持不足/);
  // トークン・枚数不正は発行自体を拒否
  assert.throws(() => encodeDeckCode(
    { name: 'x', cards: { toy_t01: 3 } }), /編成できない|25枚/);
});

test('シナジータグ導出: マスター（種族・効果・キーワード）から14種', () => {
  // Phase 33: 詠唱・魔力連鎖を追加（既存12種は維持）
  assert.equal(SYNERGY_TAGS.length, 18); // Phase48 昼夜・自傷・吸血・血晶
  assert.deepEqual(SYNERGY_TAGS.map(t => t.label),
    ['人形', '召喚', '破壊', '変身', '合成', '墓地', '再召喚', 'ドロー',
      '回復', '防壁', '疾走', '強化', '詠唱', '魔力連鎖',
      '昼夜', '自傷', '吸血', '血晶']);
  assert.ok(synergyTagsOfCard('toy_u03').includes('doll'));
  assert.ok(synergyTagsOfCard('toy_u03').includes('summon'));
  assert.ok(synergyTagsOfCard('toy_u17').includes('transform'));
  assert.ok(synergyTagsOfCard('toy_s07').includes('fusion'));
  assert.ok(synergyTagsOfCard('toy_s02').includes('resurrect'));
  assert.ok(synergyTagsOfCard('toy_s02').includes('graveyard'));
  assert.ok(synergyTagsOfCard('neu_u04').includes('rush'));
  assert.ok(synergyTagsOfCard('neu_u06').includes('guard'));
  assert.ok(synergyTagsOfCard('neu_s05').includes('draw'));
  assert.ok(synergyTagsOfCard('neu_s04').includes('heal'));
  assert.ok(synergyTagsOfCard('neu_s03').includes('buff'));
  assert.ok(synergyTagsOfCard('toy_s05').includes('destroy'));
  // 作る側／利用する側
  assert.equal(synergyRolesOf(resolveCard('toy_s01', 1), 'doll').maker, true);
  assert.equal(synergyRolesOf(resolveCard('toy_s07', 1), 'doll').user, true);
  assert.equal(synergyRolesOf(resolveCard('toy_u06', 1), 'destroy').user, true);
  assert.equal(synergyRolesOf(resolveCard('toy_s05', 1), 'destroy').maker, true);
});

test('検索フィルタ: コスト・タグ・所持状態・編成状態・Lv・能力文', () => {
  const p = fullProfile();
  p.cardLevels.neu_u01 = 10;
  p.cardLevels.neu_u02 = 5;
  p.ownedCardCounts.neu_u03 = 1;
  const counts = { neu_u01: 2, toy_u03: 3 };
  const entries = ownedCardEntries(p, counts);
  const ids = list => list.map(e => e.cardId);
  assert.ok(ids(filterOwnedCards(entries, { cost: '1' }))
    .every(id => resolveCard(id, 1).cost === 1 ||
      entries.find(e => e.cardId === id).def.cost === 1));
  assert.ok(ids(filterOwnedCards(entries, { cost: '7+' })).includes('toy_u07'));
  assert.ok(ids(filterOwnedCards(entries, { tag: 'transform' }))
    .includes('toy_u17'));
  assert.ok(filterOwnedCards(entries, { tag: 'doll' })
    .every(e => e.tags.includes('doll')));
  assert.ok(ids(filterOwnedCards(entries, { ownedState: 'partial' }))
    .includes('neu_u03'));
  assert.ok(!ids(filterOwnedCards(entries, { ownedState: 'full' }))
    .includes('neu_u03'));
  assert.deepEqual(ids(filterOwnedCards(entries, { inDeckState: 'in' })).sort(),
    ['neu_u01', 'toy_u03']);
  assert.ok(!ids(filterOwnedCards(entries, { inDeckState: 'addable' }))
    .includes('toy_u03')); // 同一3枚で追加不可
  assert.deepEqual(ids(filterOwnedCards(entries, { level: '10' })), ['neu_u01']);
  assert.deepEqual(ids(filterOwnedCards(entries, { level: '5-9' })), ['neu_u02']);
  assert.ok(ids(filterOwnedCards(entries, { query: '再召喚' })).length > 0);
  assert.ok(ids(filterOwnedCards(entries, { query: '防壁' })).length > 0);
});

test('分析リアルタイム: 平均Lv・タグ・役割・シナジー作る/利用', () => {
  const p = fullProfile();
  p.cardLevels.toy_u03 = 10;
  const counts = { toy_u03: 3, toy_s01: 2, toy_s07: 2, neu_s05: 2,
    neu_u06: 2, neu_s04: 2, toy_s02: 2, neu_u01: 3, neu_u02: 3,
    neu_s01: 2, neu_u04: 2 };
  assert.equal(total(counts), 25);
  const a = analyzeDeck(p, counts);
  assert.equal(a.total, 25);
  assert.ok(a.averageLevel > 1);
  assert.ok(a.byTag.doll >= 5);
  assert.equal(a.roles.draw, 2);
  assert.equal(a.roles.guard, 2);
  assert.equal(a.roles.rush, 2);
  const doll = a.synergyPairs.doll;
  assert.ok(doll.maker >= 5 && doll.user >= 2);
  assert.ok(a.mainSynergies.length > 0);
  assert.equal(a.manaCurve.reduce((s, b) => s + b.count, 0), 25);
});

test('undo/redoロジック: 履歴の往復と分岐で未来が消える', () => {
  let h = createDeckHistory({});
  h = pushDeckHistory(h, { neu_u01: 1 });
  h = pushDeckHistory(h, { neu_u01: 2 });
  h = pushDeckHistory(h, { neu_u01: 2 }); // 同一は積まない
  assert.equal(h.past.length, 2);
  h = undoDeckHistory(h);
  assert.deepEqual(h.present, { neu_u01: 1 });
  h = undoDeckHistory(h);
  assert.deepEqual(h.present, {});
  h = undoDeckHistory(h); // これ以上戻れない
  assert.deepEqual(h.present, {});
  h = redoDeckHistory(h);
  assert.deepEqual(h.present, { neu_u01: 1 });
  h = pushDeckHistory(h, { neu_u02: 1 }); // 分岐でredo消去
  assert.equal(h.future.length, 0);
  assert.deepEqual(redoDeckHistory(h).present, { neu_u02: 1 });
});

test('UI文字列: 選択画面・4方法・メニュー・分析・コードが存在する', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  for (const text of ['deck-slot-grid', 'deck-saved-count', 'deck-slot-cover',
    'deck-create-manual', 'deck-create-copy', 'deck-create-auto',
    'deck-create-theme', 'deck-copy-source', 'deck-theme-option',
    'deck-menu-edit', 'deck-menu-use', 'deck-menu-detail',
    'deck-menu-rename', 'deck-menu-cover', 'deck-menu-code',
    'deck-menu-delete', 'deck-code-export', 'deck-code-import',
    'deck-filter-cost', 'deck-filter-tag', 'deck-filter-owned',
    'deck-filter-indeck', 'deck-filter-level', 'deck-auto-info',
    '使用中', '空きデッキ枠']) {
    assert.ok(app.includes(text), text);
  }
  const css = readFileSync(
    new URL('../src/ui/style.css', import.meta.url), 'utf8');
  for (const text of ['.deck53-slot-grid', '.deck53-owned-grid',
    '.deck53-strip', '.deck53-dialog']) {
    assert.ok(css.includes(text), text);
  }
});
