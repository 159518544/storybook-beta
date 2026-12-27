// Phase 26 魔法の国解放条件（おもちゃの国Normalクリア後解放）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createProfile, createRun, availableNodes, completeBattle, openChest,
  applyEventChoice, restChoice, generateMap, validateConstellationMap,
  countryUnlockStatus, isCountryUnlocked, summonStatus, performSummon,
  exchangeCeilingPoints, autoUnlockStatus, drawRewards,
  serializeProfile, deserializeProfile, serializeCheckpoint,
  deserializeCheckpoint, ensureProfileFields,
} from '../src/run/run.js';
import { skipStatus } from '../src/run/skip.js';
import { PythonRandom } from '../src/engine/rng.js';
import { CARD_META } from '../src/data/run-masters.js';

function toyClearedProfile() {
  const p = createProfile();
  p.countryProgress.toy.normal.clears = 1;
  p.countryProgress.toy.normal.firstClear = true;
  p.flags.finalbossFirst = true; p.flags.upperCountry = true;
  if (!p.unlockedLeaders.includes('doll-girl')) p.unlockedLeaders.push('doll-girl');
  if (!p.unlockedLaws.includes('endless-play')) p.unlockedLaws.push('endless-play');
  ensureProfileFields(p);
  return p;
}
const LIMITED = new Set(['mgc_sr05','mgc_sr06','mgc_sr07','mgc_sr08','mgc_sr09',
  'mgc_sr10','mgc_ur02','mgc_ur03','mgc_ur04','mgc_ur05']);
const GENERATED = new Set(['mgc_t01','mgc_t02','mgc_t03','mgc_t04','mgc_t05','mgc_t06']); // Phase27: mgc_ur01はUR枠対象

test('phase26: 未クリアはロック・出発拒否・限定ガチャ拒否', () => {
  const p = createProfile();
  const st = countryUnlockStatus(p, 'magic');
  assert.equal(st.unlocked, false);
  assert.equal(st.unlockText, 'おもちゃの国Normalをクリアすると解放されます');
  assert.equal(isCountryUnlocked(p, 'magic'), false);
  assert.equal(isCountryUnlocked(p, 'toy'), true);
  assert.throws(() => createRun(p, { seed: 1, country: 'magic' }),
    /country not unlocked/);
  const sum = summonStatus(p, 'limited-magic');
  assert.equal(sum.unlocked, false);
  assert.match(sum.unlockText, /おもちゃの国Normal/);
  p.ticketOffice.tickets.summon = 10;
  assert.throws(() => performSummon(p, 'limited-magic', 1), /locked/);
  assert.throws(() => exchangeCeilingPoints(p, 'limited-magic', 'mgc_sr05'),
    /locked/);
  assert.equal(autoUnlockStatus(p, 'magic', 'normal').unlocked, false);
  assert.equal(skipStatus(p, 'magic', 'normal').unlocked, false);
});

test('phase26: 既存クリア者は即解放・限定ガチャ可能', () => {
  const p = toyClearedProfile();
  assert.equal(countryUnlockStatus(p, 'magic').unlocked, true);
  assert.ok(p.ticketOffice.routes.unlocked.includes('magic'));
  const sum = summonStatus(p, 'limited-magic');
  assert.equal(sum.unlocked, true);
  p.ticketOffice.tickets.summon = 10;
  const r = performSummon(p, 'limited-magic', 1, new PythonRandom(26));
  assert.equal(r.results.length, 1);
  // オート・回想は魔法手動クリア前は未解放のまま
  assert.equal(autoUnlockStatus(p, 'magic', 'normal').unlocked, false);
  assert.equal(skipStatus(p, 'magic', 'normal').unlocked, false);
  assert.throws(() => createRun(p, { seed: 2, country: 'magic',
    controlMode: 'auto' }), /auto play is locked/);
});

test('phase26: 魔法マップ3-3-1-3-1生成条件（200シード）・背景階層', () => {
  for (let seed = 0; seed < 200; seed++) {
    const map = generateMap(seed, 'magic');
    const check = validateConstellationMap(map);
    assert.ok(check.ok, `${seed}: ${check.errors.join(';')}`);
    assert.deepEqual(map.layers.map(l => l.length), [3, 3, 1, 3, 1]);
    assert.equal(map.layers[2][0].enemyId, 'forbidden-grimoire-guardian');
    assert.equal(map.layers[4][0].enemyId, 'magic-final-boss');
    assert.ok(map.layers[0].every(n => n.themeId === 'magic-academy-city'));
    assert.ok(map.layers[1].every(n => n.themeId === 'magic-forbidden-archive'));
    assert.ok(map.layers[2].every(n => n.themeId === 'magic-forbidden-archive'));
    assert.ok(map.layers[3].every(n => n.themeId === 'magic-sky-palace'));
    assert.ok(map.layers[4].every(n => n.themeId === 'magic-sky-palace'));
    assert.ok(map.layers[0].every(n => n.type !== 'elite'));
  }
  // おもちゃ側は従来どおり6階層
  const toy = generateMap(42, 'toy');
  assert.equal(toy.layers.length, 6);
  assert.ok(validateConstellationMap(toy).ok);
});

test('phase26: 報酬プールに魔法通常が出て限定・生成専用が混入しない', () => {
  const seen = new Set();
  for (let seed = 0; seed < 300; seed++) {
    for (const kind of ['normal', 'elite', 'midboss', 'finalboss', 'chest']) {
      const ids = drawRewards(kind, new PythonRandom(seed * 7 + kind.length),
        { country: 'magic' });
      for (const id of ids) {
        seen.add(id);
        assert.ok(!LIMITED.has(id), `limited in reward: ${id}`);
        assert.ok(!GENERATED.has(id), `generated in reward: ${id}`);
        assert.equal(CARD_META[id].faction, 'magic', // Phase27: 魔法のみ
          `${id} faction ${CARD_META[id].faction}`);
      }
    }
  }
  assert.ok([...seen].some(id => CARD_META[id].faction === 'magic'));
});

test('phase26: 出発〜クリア通しでリーダー・法則解放、オート/回想解放', () => {
  const p = toyClearedProfile();
  const run = createRun(p, { seed: 2601, country: 'magic',
    leaderId: 'traveler' });
  assert.equal(run.country, 'magic');
  let guard = 0;
  while (run.status === 'active' && guard++ < 20) {
    const nodes = availableNodes(run);
    assert.ok(nodes.length, 'available nodes');
    // 強敵回避・休憩優先の安全ルート
    const node = nodes.find(n => n.type === 'rest') ||
      nodes.find(n => n.type === 'chest') ||
      nodes.find(n => n.type === 'event') ||
      nodes.find(n => n.type === 'battle') ||
      nodes[0];
    if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type)) {
      const before = [...p.unlockedCards];
      const ret = completeBattle(p, run, node.id,
        { winner: 'player', endHp: run.hp });
      if (node.type === 'midboss')
        assert.ok(!ret.fixedRewards.some(f => f.cardId === 'toy_u08'),
          'magic midboss must not grant toy_u08');
      assert.ok(before.length <= p.unlockedCards.length);
    } else if (node.type === 'chest') openChest(p, run, node.id);
    else if (node.type === 'rest') restChoice(p, run, node.id, 'heal');
    else if (node.type === 'event') {
      // 離脱系の選択肢を優先（なければ先頭）
      const { getEventState } = { getEventState: null };
      try { applyEventChoice(p, run, node.id, 'leave'); }
      catch { applyEventChoice(p, run, node.id, 'watch'); }
    }
  }
  assert.equal(run.status, 'cleared');
  assert.equal(p.countryProgress.magic.normal.clears, 1);
  assert.equal(p.countryProgress.magic.normal.firstClear, true);
  assert.ok(p.unlockedLeaders.includes('magic-girl'));
  assert.ok(p.unlockedLaws.includes('endless-quest'));
  assert.ok(p.unlockedCards.includes('mgc_ur01')); // Phase27固定報酬
  assert.equal(autoUnlockStatus(p, 'magic', 'normal').unlocked, true);
  assert.equal(skipStatus(p, 'magic', 'normal').unlocked, true);
  // セーブ往復
  const restored = deserializeProfile(serializeProfile(p));
  assert.ok(restored.unlockedLeaders.includes('magic-girl'));
  assert.equal(restored.countryProgress.magic.normal.clears, 1);
});

test('phase26: 旧セーブ補完・戦闘途中復元・改変拒否', () => {
  // Phase25形式（魔法項目なし）の既存クリアセーブ
  const old = JSON.parse(serializeProfile(toyClearedProfile()));
  delete old.countryProgress.magic;
  delete old.constellation.magic;
  delete old.leaderProgress['magic-girl'];
  delete old.selectedOutfit['magic-girl'];
  old.unlockedOutfits = old.unlockedOutfits.filter(id => id !== 'magic-girl-default');
  old.ticketOffice.routes.unlocked = ['toy'];
  const restored = deserializeProfile(JSON.stringify(old));
  assert.equal(countryUnlockStatus(restored, 'magic').unlocked, true);
  assert.equal(restored.countryProgress.magic.normal.clears, 0);
  // 魔法ラン途中チェックポイント往復
  const p = toyClearedProfile();
  const run = createRun(p, { seed: 77, country: 'magic' });
  const cp = deserializeCheckpoint(serializeCheckpoint(p, run));
  assert.equal(cp.run.country, 'magic');
  assert.equal(cp.run.map.layers.length, 5);
  // 改変: 未クリアで魔法進捗
  const bad = JSON.parse(serializeProfile(createProfile()));
  bad.countryProgress.magic.normal.clears = 1;
  bad.countryProgress.magic.normal.firstClear = true;
  assert.throws(() => deserializeProfile(JSON.stringify(bad)), /invalid profile/);
  // 改変: 未解放で魔法限定ガチャ履歴
  const bad2 = JSON.parse(serializeProfile(createProfile()));
  bad2.ticketOffice.summon.banners['limited-magic'].totalCount = 1;
  assert.throws(() => deserializeProfile(JSON.stringify(bad2)), /invalid profile/);
});

test('phase26: UI表示ラベル・航路室ロック文言', () => {
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
  assert.ok(app.includes('world-unlock-condition'));
  assert.ok(app.includes('countryUnlockStatus'));
});
