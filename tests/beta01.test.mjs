import test from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, createRun, availableNodes, serializeCheckpoint,
  deserializeCheckpoint, writeCheckpoint, readCheckpoint, prepareResume,
  CHECKPOINT_KEY, SAVE_SCHEMA_VERSION, GAME_VERSION_LABEL } from '../src/run/run.js';
import { buildBattleConfig } from '../src/run/run.js';
import { createBattle, Battle } from '../src/engine/engine.js';
import { createAnalytics, ANALYTICS_EVENTS, ANALYTICS_CONFIG, sanitizeParams }
  from '../src/session/analytics.js';
import { battleTelemetryDetails } from '../src/engine/engine.js';
import { readFileSync } from 'node:fs';
import { createSaveStore } from '../src/session/save-store.js';

function storageMock(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: k => m.has(k) ? m.get(k) : null,
    setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}
function battleState() {
  const p = createProfile();
  const r = createRun(p, { seed: 42, leaderId: 'traveler', deck: p.deck });
  const node = availableNodes(r).find(n => ['battle','elite'].includes(n.type))
    || r.map.layers.flat().find(n => n.type === 'battle');
  const config = buildBattleConfig(p, r, node);
  const b = createBattle(config);
  b.apply({ type: 'mulligan', indices: [] });
  return { p, r, node, b };
}

test('beta: checkpoint envelope has schema/version/savedAt and battle', () => {
  const { p, r, node, b } = battleState();
  const raw = serializeCheckpoint(p, r, { nodeId: node.id, state: b.serialize() },
    { savedAt: '2026-12-21T00:00:00.000Z', playSeconds: 123 });
  const data = JSON.parse(raw);
  assert.equal(data.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(data.gameVersion, 'closed-beta-0.2');
  assert.equal(GAME_VERSION_LABEL, 'Closed Beta 0.2');
  const restored = deserializeCheckpoint(raw);
  assert.equal(restored.savedAt, '2026-12-21T00:00:00.000Z');
  assert.equal(restored.playSeconds, 123);
  assert.equal(restored.battle.nodeId, node.id);
  assert.equal(prepareResume(restored.profile, restored.run, restored.battle).screen, 'battle');
});

test('beta: battle checkpoint restores exact state incl rng/hand/deck/log', () => {
  const { p, r, node, b } = battleState();
  const legal = b.legalActions(0).find(a => a.type === 'play' && !a.target)
    || b.legalActions(0).find(a => a.type === 'endTurn');
  b.apply(legal);
  const before = JSON.stringify(b.serialize());
  const restored = deserializeCheckpoint(serializeCheckpoint(p, r,
    { nodeId: node.id, state: b.serialize() }));
  const b2 = Battle.deserialize(restored.battle.state);
  assert.equal(JSON.stringify(b2.serialize()), before);
  assert.deepEqual(b2.hand, b.hand);
  assert.deepEqual(b2.deck, b.deck);
  assert.deepEqual(b2.publicEvents, b.publicEvents);
});

test('beta: old checkpoint without battle still loads; future schema rejected, data kept', () => {
  const p = createProfile();
  const old = JSON.stringify({ profile: p, run: null });
  assert.equal(deserializeCheckpoint(old).battle, null);
  const storage = storageMock({ [CHECKPOINT_KEY]:
    JSON.stringify({ schemaVersion: 99, profile: p, run: null }) });
  assert.throws(() => readCheckpoint(storage), /unsupported schemaVersion/);
  assert.ok(storage.getItem(CHECKPOINT_KEY).includes('99'));
});

test('beta: invalid battle checkpoint rejected without touching storage', () => {
  const { p, r } = battleState();
  const storage = storageMock();
  writeCheckpoint(storage, p, r);
  const before = storage.getItem(CHECKPOINT_KEY);
  assert.throws(() => writeCheckpoint(storage, p, r,
    { nodeId: 'nope', state: {} }), /unknown node/);
  assert.equal(storage.getItem(CHECKPOINT_KEY), before);
});

test('beta: save store backup before import', () => {
  const storage = storageMock({ [CHECKPOINT_KEY]: '{"a":1}' });
  const store = createSaveStore(storage);
  assert.equal(store.backupCurrent(), true);
  assert.equal(store.readBackup().checkpoint, '{"a":1}');
});

test('analytics: no send before consent / without measurement ID', () => {
  const sent = [];
  const a = createAnalytics({ storage: storageMock(),
    config: { measurementId: 'G-TEST123' },
    loadTag: () => sent.push('tag'), send: (n, p) => sent.push([n, p]) });
  assert.equal(a.needsConsent, true);
  assert.equal(a.track('game_start', { entry: 'new' }), false);
  assert.deepEqual(sent, []);
  a.setConsent(false);
  assert.equal(a.track('game_start', {}), false);
  const b = createAnalytics({ storage: storageMock(),
    config: { measurementId: '' }, // ID未設定
    loadTag: () => sent.push('tag'), send: (n, p) => sent.push([n, p]) });
  b.setConsent(true);
  assert.equal(b.measurementIdConfigured, false);
  assert.equal(b.enabled, false);
  assert.equal(b.track('game_start', {}), false);
  assert.deepEqual(sent, []);
});

test('analytics: consent enables, dedupe prevents double count, stop works', () => {
  const sent = [];
  const storage = storageMock();
  const a = createAnalytics({ storage, config: { measurementId: 'G-TEST123' },
    loadTag: () => {}, send: (n, p) => sent.push([n, p]) });
  a.setConsent(true);
  assert.equal(a.track('battle_end', { enemy_id: 'x', result: 'win' }, 'k1'), true);
  assert.equal(a.track('battle_end', { enemy_id: 'x', result: 'win' }, 'k1'), false);
  // 再読み込み相当でも二重計上しない
  const a2 = createAnalytics({ storage, config: { measurementId: 'G-TEST123' },
    loadTag: () => {}, send: (n, p) => sent.push([n, p]) });
  assert.equal(a2.track('battle_end', { enemy_id: 'x' }, 'k1'), false);
  a.setConsent(false);
  assert.equal(a.track('game_start', {}), false);
  assert.equal(sent.length, 1);
  assert.equal(sent[0][1].game_version, ANALYTICS_CONFIG.gameVersion);
});

test('analytics: whitelist strips private data; 24 events defined', () => {
  assert.equal(Object.keys(ANALYTICS_EVENTS).length, 31);
  const clean = sanitizeParams('card_play',
    { card_id: 'neu_u01', hand: ['x'], save: {}, tester_name: 'a' },
    ANALYTICS_CONFIG.gameVersion);
  assert.deepEqual(Object.keys(clean).sort(), ['card_id', 'game_version']);
  assert.equal(sanitizeParams('unknown_event', {}, 'v'), null);
});

test('analytics: play timer pauses when hidden / idle', () => {
  let t = 0;
  const a = createAnalytics({ storage: storageMock(), now: () => t,
    config: { idlePauseMs: 1000 } });
  const timer = a.createPlayTimer();
  t = 500; assert.equal(timer.tick(), 0);
  t = 1500; timer.input(); assert.equal(timer.tick(), 1);
  timer.setVisible(false); t = 10000; assert.equal(timer.tick(), 1);
  timer.setVisible(true); timer.input(); t = 11000;
  assert.equal(timer.tick(), 2);
});

// ---- GA4修正版（Analytics 1）追加検証。実GAへは送信しない（モックのみ） ----
test('analytics ga4: 再同意でga-disableフラグが同期し送信再開する', () => {
  const sent = [];
  const w = {};
  const a = createAnalytics({ storage: storageMock(), window: w,
    environmentAllowed: true, config: { measurementId: 'G-TEST123' },
    loadTag: () => {}, send: (n, p) => sent.push([n, p]) });
  a.setConsent(true);
  assert.equal(w['ga-disable-G-TEST123'], false);
  assert.equal(a.track('game_start', { entry: 'title' }), true);
  a.setConsent(false); // 停止
  assert.equal(w['ga-disable-G-TEST123'], true);
  assert.equal(a.track('game_start', { entry: 'title' }), false);
  a.setConsent(true); // 再同意
  assert.equal(w['ga-disable-G-TEST123'], false);
  assert.equal(a.track('facility_enter', { facility_id: 'workshop' }), true);
  assert.equal(sent.length, 2);
});

test('analytics ga4: 環境隔離（公開HTTPS GitHub Pages+デバッグクエリなしのみ有効）', () => {
  const mk = (loc, pub = true, config = {}) => {
    const sent = [], tags = [];
    const w = { __STORYBOOK_PUBLIC__: pub, location: loc,
      gtag: (...args) => sent.push(args) };
    const a = createAnalytics({ storage: storageMock(), window: w,
      config: { measurementId: 'G-TEST123', ...config },
      loadTag: id => tags.push(id) }); // send未指定=環境判定を通す
    a.setConsent(true);
    return { a, sent, tags };
  };
  const base = { protocol: 'https:', hostname: 'example.github.io',
    origin: 'https://example.github.io', pathname: '/repo/', search: '' };
  const ok = mk(base);
  assert.equal(ok.a.environmentAllowed, true);
  assert.equal(ok.a.track('game_start', { entry: 'title' }), true);
  assert.equal(ok.tags.length, 1);
  for (const loc of [
    { ...base, protocol: 'http:' },
    { ...base, hostname: 'localhost', origin: 'https://localhost' },
    { ...base, protocol: 'file:', hostname: '', origin: 'null' },
    { ...base, search: '?debug=1' },
    { ...base, search: '?fast=1' },
    { ...base, search: '?autotest=1' },
    { ...base, search: '?scenario=x' },
  ]) {
    const r = mk(loc);
    assert.equal(r.a.environmentAllowed, false, JSON.stringify(loc));
    assert.equal(r.a.enabled, false);
    assert.equal(r.a.track('game_start', {}), false);
    assert.deepEqual(r.tags, []); // タグ自体を初期化しない
    assert.deepEqual(r.sent, []);
  }
  const noPub = mk(base, false); // 公開版フラグなし（開発画面）
  assert.equal(noPub.a.enabled, false);
  assert.deepEqual(noPub.tags, []);
  const custom = mk({ ...base, hostname: 'game.example.com',
    origin: 'https://game.example.com' }, true,
    { allowedHosts: ['game.example.com'] });
  assert.equal(custom.a.environmentAllowed, true);
});

test('analytics ga4: 測定ID未設定・不正では無効、設定済みでも環境外では送信しない', () => {
  for (const measurementId of ['', 'XX-1', 'G-', null]) {
    const sent = [];
    const a = createAnalytics({ storage: storageMock(),
      environmentAllowed: true, config: { measurementId },
      loadTag: () => sent.push('tag'), send: n => sent.push(n) });
    a.setConsent(true);
    assert.equal(a.measurementIdConfigured, false);
    assert.equal(a.enabled, false);
    assert.equal(a.track('game_start', {}), false);
    assert.deepEqual(sent, []);
  }
  // 既定設定は測定ID設定済み（値は検証しない）。ただしNode環境（windowなし）
  // では環境隔離により送信されない。
  const sent = [];
  const d = createAnalytics({ storage: storageMock(), window: undefined,
    loadTag: () => sent.push('tag') });
  assert.equal(d.measurementIdConfigured, true);
  d.setConsent(true);
  assert.equal(d.environmentAllowed, false);
  assert.equal(d.track('game_start', {}), false);
  assert.deepEqual(sent, []);
});

test('analytics ga4: 報酬キーはラン/マス/順で二重防止し、別キーは計上する', () => {
  const sent = [];
  const storage = storageMock();
  const mk = () => createAnalytics({ storage, environmentAllowed: true,
    config: { measurementId: 'G-TEST123' }, loadTag: () => {},
    send: (n, p) => sent.push([n, p]) });
  const a = mk(); a.setConsent(true);
  const key = 'run:123:node:4:reward:0';
  assert.equal(a.track('card_acquire', { card_id: 'neu_u01' }, key), true);
  assert.equal(a.track('card_acquire', { card_id: 'neu_u01' }, key), false);
  // 復元（再生成）後も同一キーは抑止される（現在時刻キーではない）
  assert.equal(mk().track('card_acquire', { card_id: 'neu_u01' }, key), false);
  assert.equal(a.track('card_acquire', { card_id: 'neu_u02' },
    'run:123:node:4:reward:1'), true);
  assert.equal(a.track('run_end', { result: 'clear' }, 'run:123:end'), true);
  assert.equal(a.track('run_end', { result: 'abandon' }, 'run:123:end'), false);
  assert.equal(sent.length, 3);
});

test('analytics ga4: 31種定義・必須パラメータ・シード/自由記述の除外と定義JSON一致', () => {
  const names = Object.keys(ANALYTICS_EVENTS);
  assert.equal(names.length, 31);
  for (const n of ['play_time', 'resource_change']) assert.ok(names.includes(n));
  assert.ok(ANALYTICS_EVENTS.card_play.includes('cost'));
  assert.ok(ANALYTICS_EVENTS.card_play.includes('rarity'));
  assert.ok(!ANALYTICS_EVENTS.run_start.includes('run_seed'));
  const clean = sanitizeParams('run_start',
    { country_id: 'toy', difficulty: 'normal', leader_id: 'traveler',
      leader_level: 3, run_seed: 12345, url: 'https://x/?a=b' }, 'v');
  assert.deepEqual(Object.keys(clean).sort(),
    ['country_id', 'difficulty', 'game_version', 'leader_id', 'leader_level']);
  const free = sanitizeParams('card_play',
    { card_id: 'neu_u01', cost: 2, rarity: 'N', enemy_id: 'a b c' }, 'v');
  assert.equal(free.cost, 2);
  assert.equal(free.enemy_id, undefined); // 空白入り自由記述は破棄
  const defs = JSON.parse(readFileSync(
    new URL('../docs/GA4_EVENT_DEFINITIONS.json', import.meta.url), 'utf8'));
  assert.equal(defs.eventCount, 31);
  assert.deepEqual(Object.keys(defs.events).sort(), [...names].sort());
  for (const n of names)
    assert.deepEqual(Object.keys(defs.events[n].parameters).sort(),
      [...ANALYTICS_EVENTS[n]].sort(), n);
});

test('analytics ga4: 時間計測は初期値復元・無操作上限・非表示停止を守る', () => {
  let t = 0;
  const a = createAnalytics({ storage: storageMock(), now: () => t,
    config: { idlePauseMs: 5000 } });
  const timer = a.createPlayTimer(60); // ラン/戦闘別時計の復元相当
  assert.equal(timer.seconds, 60);
  t = 3000; assert.equal(timer.tick(), 63);
  t = 60000; assert.equal(timer.tick(), 65); // 無操作5秒で頭打ち
  timer.input(); t = 62000; assert.equal(timer.tick(), 67);
  timer.setVisible(false); t = 120000; assert.equal(timer.tick(), 67);
  timer.setVisible(true); timer.input(); t = 121500;
  assert.equal(timer.tick(), 68);
});

test('analytics ga4: 計測メタデータはセーブ・戦闘serializeから独立する', () => {
  const { p, r, b } = battleState();
  const battleBefore = JSON.stringify(b.serialize());
  const checkpointBefore = JSON.stringify({ p, r });
  assert.deepEqual(battleTelemetryDetails(b, 999999), {});
  const storage = storageMock({ [CHECKPOINT_KEY]: checkpointBefore });
  const sent = [];
  const a = createAnalytics({ storage, environmentAllowed: true,
    config: { measurementId: 'G-TEST123' }, loadTag: () => {},
    send: (n, params) => sent.push([n, params]) });
  a.setConsent(true);
  a.track('battle_end', { enemy_id: 'x', result: 'win' }, 'k');
  a.track('play_time', { active_seconds: 10 });
  a.track('resource_change', { source: 'battle', resource_id: 'coins', quantity: 5 });
  assert.equal(sent.length, 3);
  assert.equal(JSON.stringify(b.serialize()), battleBefore);
  assert.equal(JSON.stringify({ p, r }), checkpointBefore);
  assert.equal(storage.getItem(CHECKPOINT_KEY), checkpointBefore);
  assert.notEqual(ANALYTICS_CONFIG.consentKey, CHECKPOINT_KEY);
  assert.notEqual(ANALYTICS_CONFIG.dedupeKey, CHECKPOINT_KEY);
});
