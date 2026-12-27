// Phase 11 開発者用検証環境
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createDevProfile, applyDevGrants, setCardLevel,
  setAllCardLevels, setLeaderLevel, setBondRank, setUnlocks,
  simulateGacha, checkOverflowConversion, checkSummonRollback,
  buildCustomBattleState, buildDevBattleConfig, runAiBattles,
  createPrefixedStorage, clearDevStorage, devCheckpointRoundTrip,
  exportBattleJson, importBattleJson, DEV_STORAGE_PREFIX }
  from '../src/dev/dev-core.js';
import { createBattle } from '../src/engine/engine.js';
import { leaderLevelOf, cardLevelOf } from '../src/run/run.js';

const fakeStorage = () => {
  const m = new Map();
  return { get length() { return m.size; },
    key: i => [...m.keys()][i] ?? null,
    getItem: k => m.has(k) ? m.get(k) : null,
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k), _map: m };
};

test('キー分離: devストレージは通常キーを触らない', () => {
  const raw = fakeStorage();
  raw.setItem('storybook-phase03-checkpoint', 'NORMAL');
  const dev = createPrefixedStorage(raw);
  dev.setItem('storybook-phase03-checkpoint', 'DEV');
  assert.equal(raw.getItem('storybook-phase03-checkpoint'), 'NORMAL');
  assert.equal(raw.getItem(DEV_STORAGE_PREFIX +
    'storybook-phase03-checkpoint'), 'DEV');
  const removed = clearDevStorage(raw);
  assert.equal(removed.length, 1);
  assert.equal(raw.getItem('storybook-phase03-checkpoint'), 'NORMAL');
});

test('新規/リッチ生成と現行セーブ往復', () => {
  const fresh = createDevProfile('new');
  assert.equal(fresh.coins, 20);
  devCheckpointRoundTrip(fresh);
  const rich = createDevProfile('rich');
  assert.equal(rich.ticketOffice.tickets.summon, 10000);
  assert.equal(rich.coins, 99999);
  assert.equal(rich.materials, 99999);
  assert.equal(rich.memoryFragments, 99999);
  assert.equal(Object.values(rich.ownedCardCounts)
    .filter(n => n === 3).length, 151); // Phase17魔法38追加で収集107種
  devCheckpointRoundTrip(rich);
});

test('レベル・絆・解放の自由変更', () => {
  const p = createDevProfile('rich');
  setCardLevel(p, 'toy_u20', 7);
  assert.equal(cardLevelOf(p, 'toy_u20'), 7);
  setAllCardLevels(p, 10);
  assert.equal(cardLevelOf(p, 'toy_u20'), 10);
  setLeaderLevel(p, 'traveler', 30);
  assert.equal(leaderLevelOf(p, 'traveler'), 30);
  setLeaderLevel(p, 'doll-girl', 1);
  assert.equal(leaderLevelOf(p, 'doll-girl'), 1);
  assert.equal(setBondRank(p, 'doll-girl', 100), 100);
  assert.equal(setBondRank(p, 'doll-girl', 1), 1);
  setBondRank(p, 'doll-girl', 50);
  setUnlocks(p, { laws: 'all', outfits: 'all', stories: 'all' });
  assert.ok(p.unlockedLaws.includes('endless-play'));
  assert.ok(p.unlockedOutfits.includes('doll-girl-bond100'));
  assert.ok(p.unlockedOutfits.includes('doll-girl-hard')); // Phase 44 前提クリア記録込みで全解放
  assert.ok(!p.unlockedOutfits.includes('doll-girl-expert')); // Expert未実装は全解放対象外
  assert.ok(!p.unlockedOutfits.includes('doll-girl-bunny')); // 入手方法未決定は全解放対象外
  devCheckpointRoundTrip(p);
});

test('ガチャ抽選試験: 確率・限定誤排出なし・所持不変', () => {
  const p = createDevProfile('rich');
  const before = JSON.stringify(p);
  for (const n of [1000, 10000, 100000]) {
    const r = simulateGacha('limited-toy', n, 7);
    assert.equal(Object.values(r.byRarity)
      .reduce((a, b) => a + b.count, 0), n);
    assert.ok(r.limitedCount > 0);
  }
  const big = simulateGacha('limited-toy', 1000000, 7);
  for (const [rarity, v] of Object.entries(big.byRarity))
    assert.ok(Math.abs(v.rate - v.expected) < 0.3,
      `${rarity} ${v.rate} vs ${v.expected}`);
  // 通常召喚に限定カードは出ない
  assert.equal(simulateGacha('normal', 100000, 7).limitedCount, 0);
  assert.equal(JSON.stringify(p), before);
});

test('上限変換と保存失敗ロールバック', () => {
  const p = createDevProfile('rich');
  const conv = checkOverflowConversion(p, 'toy_u20');
  assert.equal(conv.converted, true);
  assert.equal(conv.ownedAfter, 3);
  assert.ok(conv.materialsDelta > 0);
  const rb = checkSummonRollback(p, 'limited-toy', 10);
  assert.equal(rb.ticketsAfterDraw, rb.ticketsBefore - 10);
  assert.equal(rb.ticketsAfterRollback, rb.ticketsBefore);
  assert.equal(rb.profileUnchanged, true);
});

test('自由配置・JSON往復・AI連続戦闘', () => {
  const p = createDevProfile('rich');
  const state = buildCustomBattleState(p, 'lost-paper-soldier', {
    seed: 3,
    player: { hand: ['toy_u20'], deck: p.deck.slice(0, 20),
      board: ['toy_t01', 'toy_u01'], graveyard: ['neu_u01'],
      destroyed: 10 },
    enemy: { hand: ['neu_u01'], deck: p.deck.slice(0, 15),
      board: [], graveyard: [], destroyed: 2 },
  });
  assert.deepEqual(state.hand[0], ['toy_u20']);
  assert.equal(state.board[0].length, 2);
  assert.equal(state.destroyedCount[0], 10);
  const battle = importBattleJson(JSON.stringify(state));
  assert.equal(exportBattleJson(battle).includes('toy_u20'), true);
  const cfg = buildDevBattleConfig(p, 'plush-gatekeeper', { seed: 5 });
  assert.equal(createBattle(cfg).phase, 'mulligan');
  const ai = runAiBattles(p, 'lost-paper-soldier', 5, { seed: 11 });
  assert.equal(ai.playerWins + ai.enemyWins + ai.draws, 5);
});

test('通常ビルドに開発機能が含まれず検証版リンクのみ（Phase 13）', () => {
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const marker of ['dev11', '__sbDev', 'storybook-dev11',
    '__STORYBOOK_DEV__', '__DEV_ONLY__', 'dev-panel', 'dev-core'])
    assert.ok(!index.includes(marker), `index.html contains ${marker}`);
  assert.ok(index.includes('dev.html'), 'index.html links to dev.html');
  assert.ok(index.includes('title-dev-mode'));
  assert.ok(existsSync(new URL('../dev.html', import.meta.url)));
  const dev = readFileSync(new URL('../dev.html', import.meta.url), 'utf8');
  assert.ok(dev.includes('dev11-panel'));
  assert.ok(dev.includes('__STORYBOOK_DEV__'));
});
