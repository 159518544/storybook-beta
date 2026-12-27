// Phase 03.1 時空航路室: 国データ・ランク枠・正式素材・出発不可条件
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { COUNTRIES, WORLD_RANKS, DIFFICULTIES, isPlayableCountryDifficulty }
  from '../src/data/growth.js';
import { WORLD_SELECT_ASSETS, worldSelectFile, assetFile, ASSET_MANIFEST_VERSION }
  from '../src/data/assets.js';
import { WORLD_SELECT_DEFS, worldSlotsForRank, clampWorldRank,
  dialAngleForRank, slotLayoutOverlaps } from '../src/ui/world-select.js';

const sha = f => createHash('sha256').update(readFileSync(f)).digest('hex');

test('世界ランクは各最大5か国でデータ追加により拡張できる', () => {
  assert.deepEqual(WORLD_RANKS.map(r => r.label), ['Rank I', 'Rank II', 'Rank III']);
  assert.ok(WORLD_RANKS.every(r => r.maxWorlds === 5));
  for (const { rank, maxWorlds } of WORLD_RANKS) {
    const slots = worldSlotsForRank(COUNTRIES, rank, maxWorlds);
    assert.equal(slots.length, 5);
    assert.equal(new Set(slots.map(s => s.countryId)).size, 5);
  }
});

test('実データはRank Iのおもちゃの国のみプレイ可能で仮国を作らない', () => {
  const playable = COUNTRIES.filter(c => c.playable);
  assert.deepEqual(playable.map(c => c.countryId), ['toy', 'magic', 'moonshadow']); // Phase48 月影は条件付き解放（暫定）
  const rank2 = worldSlotsForRank(COUNTRIES, 2, 5);
  assert.ok(rank2.every(c => !c.playable && c.placeholder));
  assert.equal(isPlayableCountryDifficulty('toy', 'normal'), true);
  assert.equal(isPlayableCountryDifficulty('toy', 'hard'), true); // Phase40
  assert.equal(isPlayableCountryDifficulty('locked-country-2', 'normal'), false);
  assert.equal(DIFFICULTIES.find(d => d.difficultyId === 'hard').playable, true); // Phase40 おもちゃのみ
});

test('国データにランク・位置・解放状態・難易度・素材・紹介・ボス・報酬・出発先がある', () => {
  const toy = COUNTRIES.find(c => c.countryId === 'toy');
  for (const key of ['rank', 'slot', 'unlockState', 'difficulties', 'assetId',
    'description', 'bosses', 'rewards', 'destination'])
    assert.ok(key in toy, key);
  assert.equal(toy.assetId, 'world.toy');
  assert.ok(toy.bosses.some(b => b.name === '忘れられた人形の少女'));
  assert.ok(toy.rewards.firstClear.length >= 2);
  // Phase26 魔法の国はおもちゃNormalクリアで解放される条件付き国
  const magic = COUNTRIES.find(c => c.countryId === 'magic');
  assert.ok(magic, 'magic');
  assert.equal(magic.playable, true);
  assert.equal(magic.unlockState, 'conditional');
  assert.equal(magic.unlockText, 'おもちゃの国Normalをクリアすると解放されます');
  assert.equal(magic.destination, 'magic');
  assert.deepEqual(magic.difficulties, ['normal', 'hard', 'expert', 'lunatic']); // Phase39
  assert.equal(isPlayableCountryDifficulty('magic', 'normal'), true);
  assert.equal(isPlayableCountryDifficulty('magic', 'hard'), false);
});

test('5枠配置が重ならず窓内に収まる', () => {
  assert.deepEqual(slotLayoutOverlaps(), []);
  for (const s of WORLD_SELECT_DEFS.slots) {
    assert.ok(s.x - s.w / 2 >= 0 && s.x + s.w / 2 <= 100);
    assert.ok(s.y > 0 && s.y < 100);
  }
});

test('ダイヤル針角度とランクのクランプ', () => {
  assert.equal(dialAngleForRank(1), -60);
  assert.equal(dialAngleForRank(2), 0);
  assert.equal(dialAngleForRank(3), 60);
  assert.equal(clampWorldRank(0, WORLD_RANKS), 1);
  assert.equal(clampWorldRank(99, WORLD_RANKS), 3);
});

test('航路室の正式素材6点と背景がマニフェスト登録されSHAが一致する', () => {
  assert.equal(ASSET_MANIFEST_VERSION, 'phase03-assets-3.9-finalboss-awakening'); // Phase 03.3B 書庫素材登録で更新
  assert.deepEqual(Object.keys(WORLD_SELECT_ASSETS).sort(),
    ['icon.train', 'ticket.expert', 'ticket.hard', 'ticket.lunatic',
     'ticket.normal', 'ui.rank_dial',
     'world.locked', 'world.magic', 'world.moonshadow', 'world.toy']); // Phase48 月影追加
  for (const [id, asset] of Object.entries(WORLD_SELECT_ASSETS)) {
    if (id === 'world.moonshadow') { // Phase48 素材未添付・pending
      assert.equal(asset.status, 'pending'); assert.equal(asset.file, null);
      continue;
    }
    assert.equal(asset.status, ['world.magic', 'ticket.expert', 'ticket.lunatic'].includes(id) ? 'provisional' : 'approved', id); // Phase39
    assert.ok(existsSync(asset.file), asset.file);
    assert.equal(sha(asset.file), asset.sha256, id);
    assert.equal(worldSelectFile(id), asset.file);
  }
  assert.equal(assetFile('bg.route-room'), 'assets/backgrounds/route_room_v1.png');
  assert.equal(sha('assets/backgrounds/route_room_v1.png'),
    '2dfb9edbbdadb05d3ebedb80b91b389e642a9ce71552bf75b7b1bc3aae1b7625');
  // 原本シート保持
  assert.ok(existsSync('assets/cards/reference/world_select_sheet_20261221.png'));
  assert.equal(sha('assets/cards/reference/world_select_sheet_20261221.png'),
    '972c0bbc9d933584bb3591b11a18135ae006f7d848a7a37e16e725b23df3ce94');
});

test('航路室UIが出発フロー・省略・二重生成防止を備える', () => {
  const app = readFileSync('src/ui/app.js', 'utf8');
  assert.ok(app.includes("screen === 'world'"));
  assert.ok(app.includes('enterWorldSelect'));
  assert.ok(app.includes('world-tab-info') && app.includes('world-tab-rewards'));
  assert.ok(app.includes("worldFxMs('depart')"));
  assert.ok(app.includes('if (departing) return;'));
  const css = readFileSync('src/ui/style.css', 'utf8');
  assert.ok(css.includes('.world-window') && css.includes('overflow:hidden'));
  assert.ok(css.includes('.fx-still'));
});
