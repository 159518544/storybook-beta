// Phase 28 魔法の国素材差し替え（背景2点・施設アイコン7点・魔導書座・バナー名）
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  ASSET_MANIFEST, CONSTELLATION_ASSETS, MAGIC_BATTLE_BACKGROUNDS,
  magicBattleBackgroundForFloor, assetFile, constellationFile, battleTheme,
} from '../src/data/assets.js';
import {
  constellationDef, MAGIC_NODE_FACILITY, NODE_FACILITY, nodeFacilityFor,
} from '../src/data/constellation.js';
import { MAGIC_ROUTE_LAYERS } from '../src/data/magic-route.js';
import { GACHA_MASTERS } from '../src/data/gacha-masters.js';

const sha = f => createHash('sha256').update(readFileSync(f)).digest('hex');

test('phase28: 階層別背景（第2・3高解像度／第4・5 pending解消）', () => {
  const expect = {
    1: 'assets/backgrounds/magic_academy_city_battle_v1.webp',
    2: 'assets/backgrounds/magic_forbidden_archive_battle_v2.webp',
    3: 'assets/backgrounds/magic_forbidden_archive_battle_v2.webp',
    4: 'assets/backgrounds/magic_celestial_palace_battle_v1.webp',
    5: 'assets/backgrounds/magic_celestial_palace_battle_v1.webp',
  };
  for (const [floor, file] of Object.entries(expect)) {
    const bg = magicBattleBackgroundForFloor(Number(floor));
    assert.equal(bg.status, 'provisional', `floor ${floor}`);
    assert.equal(bg.file, file);
    assert.ok(existsSync(file), file);
    assert.equal(assetFile(bg.assetId), file);
  }
  // 旧・禁書保管庫v1ファイルは保持される
  assert.ok(existsSync(
    'assets/backgrounds/magic_forbidden_archive_battle_v1.webp'));
  assert.equal(battleTheme('magic-sky-palace').backgroundAssetId,
    'bg.magic-celestial-palace');
  assert.equal(battleTheme('magic-sky-palace').label, '天穹の魔導宮');
  assert.equal(ASSET_MANIFEST['bg.magic-celestial-palace'].status,
    'provisional');
  assert.ok(MAGIC_ROUTE_LAYERS.every(l =>
    !l.backgroundName.includes('pending')));
});

test('phase28: マップ施設アイコン7点と施設名（割り当て表どおり）', () => {
  const expect = {
    battle: ['map.facility.magic-town', '学院街'],
    elite: ['map.facility.magic-tower', '禁忌の研究塔'],
    event: ['map.facility.magic-lab', '魔法研究室'],
    chest: ['map.facility.magic-chest', '魔導宝箱'],
    rest: ['map.facility.magic-spring', '魔力の泉'],
    midboss: ['map.facility.magic-archive', '禁書保管庫'],
    finalboss: ['map.facility.magic-palace', '天穹の魔導宮'],
  };
  for (const [type, [assetId, name]] of Object.entries(expect)) {
    const fac = MAGIC_NODE_FACILITY[type];
    assert.equal(fac.assetId, assetId, type);
    assert.equal(fac.name, name, type);
    assert.equal(nodeFacilityFor('magic', type), fac);
    const asset = CONSTELLATION_ASSETS[assetId];
    assert.equal(asset.status, 'provisional', assetId);
    assert.equal(asset.label, name, assetId);
    assert.ok(existsSync(asset.file), asset.file);
    assert.equal(sha(asset.file), asset.sha256, asset.file);
    assert.equal(constellationFile(assetId), asset.file);
  }
  // おもちゃの国施設は不変
  assert.equal(NODE_FACILITY.battle.name, '積み木の街');
  assert.equal(nodeFacilityFor('toy', 'battle').assetId, 'map.facility.town');
});

test('phase28: 魔導書座（星座名・シルエット差し替え）', () => {
  const def = constellationDef('magic');
  assert.equal(def.name, '魔導書座');
  assert.equal(def.silhouetteAssetId, 'constellation.magic-book');
  assert.equal(def.silhouetteHeight, 760);
  const asset = CONSTELLATION_ASSETS['constellation.magic-book'];
  assert.equal(asset.status, 'provisional');
  assert.ok(existsSync(asset.file));
  assert.equal(sha(asset.file), asset.sha256);
  // おもちゃの国星座は不変
  assert.equal(constellationDef('toy').name, 'テディベア座');
  assert.equal(constellationDef('toy').silhouetteAssetId, 'constellation.teddy');
});

test('phase28: 限定ガチャバナー名（画像は未添付・現行維持）', () => {
  const gacha = GACHA_MASTERS.find(g => g.gachaId === 'limited-magic');
  assert.equal(gacha.bannerTitle, '禁書に刻まれた叡智');
  assert.deepEqual(gacha.bannerCardIds,
    ['mgc_ur03', 'mgc_ur05', 'mgc_sr07', 'mgc_ur04']);
  assert.deepEqual(gacha.rates, { N: 70, R: 26, SR: 3, UR: 1 });
});

test('phase28: マニフェストに原本・割り当て・SHAが記録される', () => {
  const man = JSON.parse(readFileSync('assets/asset_manifest.json', 'utf8'))
    .phase28_magic_assets_20261225;
  assert.ok(man);
  assert.equal(man.backgrounds.length, 2);
  assert.equal(man.mapFacilities.length, 7);
  assert.equal(man.constellation.name, '魔導書座');
  assert.equal(man.gachaBanner.name, '禁書に刻まれた叡智');
  assert.equal(man.gachaBanner.image, null);
  assert.equal(man.gachaBanner.status, 'pending');
  for (const r of [...man.backgrounds, ...man.mapFacilities,
                   man.constellation]) {
    assert.equal(r.status, 'provisional');
    assert.ok(existsSync(r.file), r.file);
    assert.ok(existsSync(r.reference), r.reference);
    assert.equal(sha(r.file), r.sha256, r.file);
    assert.equal(sha(r.reference), r.referenceSha256, r.reference);
  }
  assert.deepEqual(man.mapFacilities.map(f => f.name),
    ['学院街', '禁忌の研究塔', '魔法研究室', '魔導宝箱',
     '魔力の泉', '禁書保管庫', '天穹の魔導宮']);
});

test('phase28: UI表示ラベル', () => {
  const app = readFileSync('src/ui/app.js', 'utf8');
  assert.ok(app.includes("BUILD_PHASE_LABEL = 'Phase 59'"));
});
