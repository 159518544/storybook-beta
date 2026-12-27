import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProfile, createRun, availableNodes, applyEventChoice, restChoice,
  openBossPrep, bossPrepDeckEdit, buildBattleConfig, pendingExchangeOffers,
  applyExchange, openChest, completeBattle, retreat, serializeRun, deserializeRun,
  serializeProfile, deserializeProfile, validateProfileRun, serializeCheckpoint,
  deserializeCheckpoint, readCheckpoint, writeCheckpoint, prepareResume,
  CHECKPOINT_KEY, OLD_PROFILE_KEY, OLD_RUN_KEY, grantCards, validateDeckEdit,
} from '../src/run/run.js';

const state = seed => { const p = createProfile(); return { p, r: createRun(p, { seed }) }; };
const storageMock = (initial = {}) => {
  const data = new Map(Object.entries(initial));
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  };
};

function buffedRun() {
  // 星座マップ適応: seed15で第1層修理屋→第2層休憩→中ボス前へ辿れる。
  // 修理屋で唯一のneu_u05にHP+1を付ける（旧マップseed1相当の再現手順）。
  const { p, r } = state(15);
  const event = availableNodes(r).find(n => n.eventId === 'repair-shop');
  assert.ok(event, 'seed15 repair-shop');
  applyEventChoice(p, r, event.id, 'buff', { buffId: 'toy-repair', targetCardId: 'neu_u05' });
  return { p, r };
}

test('ボス前編集で強化対象の最後の1枚を外しても保存でき、再採用で強化が保持される', () => {
  // Phase 05.4: 休憩編集は廃止されたため、ボス前編集で同条件を検証する
  const { p, r } = buffedRun();
  grantCards(p, ['neu_u08']); // 差し替え先を1枚所持しておく
  const rest = availableNodes(r).find(n => n.type === 'rest');
  restChoice(p, r, rest.id, 'heal');
  const boss0 = availableNodes(r).find(n => n.type === 'midboss');
  openBossPrep(r, boss0.id);
  const removed = r.deck.map(id => id === 'neu_u05' ? 'neu_u08' : id);
  bossPrepDeckEdit(p, r, removed);
  assert.ok(!r.deck.includes('neu_u05'));
  assert.equal(r.tempBuffs['toy-repair'], 'neu_u05');
  const restored = deserializeCheckpoint(serializeCheckpoint(p, r));
  assert.deepEqual(restored.run, r);
  const boss = availableNodes(restored.run).find(n => n.type === 'midboss');
  openBossPrep(restored.run, boss.id);
  const readded = [...restored.run.deck];
  readded[readded.indexOf('neu_u08')] = 'neu_u05';
  bossPrepDeckEdit(restored.profile, restored.run, readded);
  assert.equal(buildBattleConfig(restored.profile, restored.run, boss).runEffects.tempBuffs['toy-repair'], 'neu_u05');
  assert.ok(validateProfileRun(restored.profile, restored.run));
});

test('即時交換とボス前編集でも一時強化を保持し、帰還で消去する', () => {
  let found;
  for (let seed = 1; seed <= 100; seed++) {
    const { p, r } = state(seed);
    const event = availableNodes(r).find(n => ['repair-shop', 'doll-tea-party'].includes(n.eventId));
    if (!event) continue;
    applyEventChoice(p, r, event.id, 'buff', { buffId: 'toy-repair', targetCardId: 'neu_u05' });
    const chest = availableNodes(r).find(n => n.type === 'chest');
    if (!chest) continue;
    openChest(p, r, chest.id);
    const offer = pendingExchangeOffers(r).find(o => o.cardId !== 'neu_u05' &&
      r.deck.filter(id => id === o.cardId).length < 3);
    if (!offer) continue;
    applyExchange(p, r, offer.id, r.deck.indexOf('neu_u05'));
    assert.ok(!r.deck.includes('neu_u05'));
    assert.equal(r.tempBuffs['toy-repair'], 'neu_u05');
    for (const o of pendingExchangeOffers(r)) applyExchange(p, r, o.id, null);
    assert.ok(validateProfileRun(p, deserializeRun(serializeRun(r))));
    const boss = availableNodes(r).find(n => n.type === 'midboss');
    openBossPrep(r, boss.id);
    bossPrepDeckEdit(p, r, [...p.deck]);
    assert.equal(r.tempBuffs['toy-repair'], 'neu_u05');
    retreat(r);
    const resumed = prepareResume(p, r);
    assert.equal(resumed.run, null);
    assert.equal(resumed.screen, 'station');
    assert.equal(resumed.returned, true);
    assert.deepEqual(resumed.profile.deck, r.deck);
    found = seed;
    break;
  }
  assert.ok(found, 'valid chest exchange seed exists');
});
test('一時強化の対象は実在する収集カードかつプロフィール解放済みのみ', () => {
  const { p, r } = state(3);
  r.tempBuffs = { lightening: 'toy_u01' };
  assert.throws(() => validateProfileRun(p, r), /temp buff target is locked/);
  for (const id of ['missing','toy_t01','constructor','__proto__']) {
    r.tempBuffs = { lightening: id };
    assert.throws(() => serializeRun(r), /tempBuffs invalid/);
  }
});
test('未知IDと継承プロパティ名、配列型ID、不正な巨大整数を拒否する', () => {
  for (const bad of ['constructor', 'toString', '__proto__', ['neu_u01']]) {
    const p = createProfile();
    p.unlockedCards.push(bad);
    assert.throws(() => serializeProfile(p), /unknown unlocked card/);
    assert.throws(() => grantCards(createProfile(), [bad]), /unknown cardId/);
    const deck = [...p.deck]; deck[0] = bad;
    assert.equal(validateDeckEdit(p, deck).ok, false);
  }
  const p = createProfile(); p.coins = Number.MAX_SAFE_INTEGER + 1;
  assert.throws(() => deserializeProfile(p), /coins/);
});
test('一体型セーブ: ランの検証失敗・プロフィールとの照合失敗で確定済み保存が不変', () => {
  const { p, r } = state(9);
  const storage = storageMock();
  writeCheckpoint(storage, p, r);
  const before = storage.getItem(CHECKPOINT_KEY);
  p.coins += 100;
  r.hp = 999;
  assert.throws(() => writeCheckpoint(storage, p, r), /invalid run/);
  assert.equal(storage.getItem(CHECKPOINT_KEY), before);
  r.hp = r.maxHp;
  r.deck[0] = 'toy_u01';
  assert.throws(() => writeCheckpoint(storage, p, r), /locked card/);
  assert.equal(storage.getItem(CHECKPOINT_KEY), before);
});
test('保存領域不足時は既存チェックポイントを書き換えない', () => {
  const { p, r } = state(10);
  const storage = storageMock();
  writeCheckpoint(storage, p, r);
  const before = storage.getItem(CHECKPOINT_KEY);
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  p.coins += 1;
  assert.throws(() => writeCheckpoint(storage, p, r), /QuotaExceededError/);
  assert.equal(storage.getItem(CHECKPOINT_KEY), before);
});
test('新チェックポイント優先・旧形式読込・ラン単独拒否・壊れた新形式から暗黙に巻き戻さない', () => {
  const { p, r } = state(11);
  const storage = storageMock({
    [OLD_PROFILE_KEY]: serializeProfile(p), [OLD_RUN_KEY]: serializeRun(r),
  });
  assert.deepEqual(readCheckpoint(storage).profile, p);
  assert.deepEqual(readCheckpoint(storage).run, r);
  const legacy = { ...p, version: 'phase02-profile-1.0' };
  const oldStore = storageMock({ [OLD_PROFILE_KEY]: JSON.stringify(legacy) });
  assert.equal(readCheckpoint(oldStore).profile.legacyUnknown, true);
  p.coins += 5;
  writeCheckpoint(storage, p, r);
  assert.equal(readCheckpoint(storage).profile.coins, p.coins);
  storage.setItem(CHECKPOINT_KEY, '{');
  assert.throws(() => readCheckpoint(storage));
  assert.throws(() => readCheckpoint(storageMock({ [OLD_RUN_KEY]: serializeRun(r) })), /profile is missing/);
  const recovered = readCheckpoint(storageMock({ [OLD_PROFILE_KEY]: serializeProfile(p), [OLD_RUN_KEY]: '{}' }));
  assert.equal(recovered.profile.coins, p.coins);
  assert.equal(recovered.run, null);
  assert.match(recovered.warning, /旧ラン/);
});
test('JSON取込は無効な組み合わせを拒否し、入力オブジェクトに触れない', () => {
  const { p, r } = state(12);
  r.deck[0] = 'toy_u01';
  const before = structuredClone(p);
  assert.throws(() => deserializeCheckpoint({ profile: p, run: r }), /locked card/);
  assert.deepEqual(p, before);
  assert.throws(() => deserializeCheckpoint({ profile: p, run: false }));
  const onlyProfile = deserializeCheckpoint(serializeProfile(p));
  assert.deepEqual(onlyProfile.profile, p);
  assert.equal(onlyProfile.run, null);
  assert.equal(onlyProfile.battle, null);
});
test('自動復元・JSON取込用の共通復帰：交換、ボス前準備、終端の帰還', () => {
  const { p, r } = state(1);
  const elite = availableNodes(r).find(n => n.type === 'elite');
  completeBattle(p, r, elite.id, { winner: 'player', endHp: 25 });
  assert.ok(pendingExchangeOffers(r).length);
  const exchange = prepareResume(p, r);
  assert.equal(exchange.screen, 'exchange');
  assert.deepEqual(exchange.run.pendingExchanges, r.pendingExchanges);
  for (const offer of pendingExchangeOffers(r)) applyExchange(p, r, offer.id, null);
  const rest = availableNodes(r).find(n => n.type === 'rest');
  restChoice(p, r, rest.id, 'heal');
  const boss = availableNodes(r).find(n => n.type === 'midboss');
  openBossPrep(r, boss.id);
  assert.equal(prepareResume(p, r).screen, 'bossprep');
  assert.equal(prepareResume(p, r).run.prepNodeId, boss.id);
  retreat(r);
  const saved = prepareResume(p, r);
  assert.equal(saved.screen, 'station');
  assert.equal(saved.run, null);
  assert.equal(saved.profile.coins, p.coins);
  assert.equal(r.returnFinished, false, '元状態を変更しない');
});

// DOMを描画しないNode VMで、配布index.htmlに含まれる実際のUI起動・取込ハンドラを検証。
// 実ブラウザの描画・クリック検証とは別物。
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
function bootBundle(storage, search = '?autotest=1') { // タイトル画面を経由しない既存検証用
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const lastReturn = script.lastIndexOf('return {  };');
  assert.ok(lastReturn >= 0);
  const code = script.slice(0,lastReturn) +
    'window.__auditTest = {importSave, gainsSummary};\n' + script.slice(lastReturn);
  const callbacks = new Map(), message = {};
  const ctx = {
    window: { matchMedia: () => ({ matches: false }) },
    document: {
      addEventListener: (event, fn) => callbacks.set(event, fn),
      querySelector: sel => sel === '#message' ? message : null,
      querySelectorAll: () => [],
    },
    localStorage: storage, location: { search }, URLSearchParams,
    structuredClone, setTimeout, clearTimeout, console,
  };
  vm.runInNewContext(code, ctx);
  callbacks.get('DOMContentLoaded')();
  return { api: ctx.window.__game, actions: ctx.window.__auditTest, message };
}
test('ビルド済みUI: JSON取込失敗時に所持資源と画面・保存が不変', () => {
  const storage = storageMock();
  const p = createProfile(); p.coins = 67;
  writeCheckpoint(storage, p);
  const { api, actions, message } = bootBundle(storage);
  const before = storage.getItem(CHECKPOINT_KEY);
  const incoming = createProfile(); incoming.coins = 999;
  actions.importSave(JSON.stringify({ profile: incoming, run: { version: 'invalid' } }));
  assert.match(message.textContent, /読み込み失敗/);
  assert.equal(api.getProfile().coins, 67);
  assert.equal(api.getScreen(), 'station');
  assert.equal(storage.getItem(CHECKPOINT_KEY), before);
});
test('ビルド済みUI: JSON取込・リロードの両方で交換画面を再開、獲得金貨累計が残る', () => {
  const storage = storageMock();
  const { p, r } = state(8);
  completeBattle(p, r, availableNodes(r).find(n => n.type === 'elite').id,
    { winner: 'player', endHp: 27 });
  const { api, actions } = bootBundle(storage);
  actions.importSave(serializeCheckpoint(p, r));
  assert.equal(api.getScreen(), 'exchange');
  assert.ok(actions.gainsSummary().some(s => s.includes(`金貨 獲得+${r.earned.coins}`)));
  const reloaded = bootBundle(storage);
  assert.equal(reloaded.api.getScreen(), 'exchange');
  assert.ok(reloaded.actions.gainsSummary().some(s => s.includes(`金貨 獲得+${r.earned.coins}`)));
});
test('ビルド済みUI: プロフィール欠落の旧ランを単独復元しない', () => {
  const { r } = state(5);
  const storage = storageMock({[OLD_RUN_KEY]: serializeRun(r)});
  const { api } = bootBundle(storage);
  assert.equal(api.getScreen(), 'station');
  assert.equal(api.getRun(), null);
  assert.equal(api.getProfile().coins, createProfile().coins);
});
