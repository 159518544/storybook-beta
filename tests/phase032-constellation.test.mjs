// Phase 03.3B 書庫素材登録で更新
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  createProfile, createRun, availableNodes, completeBattle, openChest,
  applyEventChoice, restChoice, retreat, finishReturn,
  generateMap, generateLegacyMap, validateMap, enumerateRoutes, planRoute,
  nodePublicInfo, constellationStatus, recordConstellationStar,
  serializeProfile, deserializeProfile, serializeRun, deserializeRun,
  PROFILE_VERSION, RUN_VERSION, PREV_PROFILE_VERSION, PREV_RUN_VERSION,
} from '../src/run/run.js';
import {
  CONSTELLATION_DEFS, MAP_GENERATION_CONFIG, TOY_CONSTELLATION_POSITIONS,
} from '../src/data/constellation.js';
import { CONSTELLATION_ASSETS, constellationFile, ASSET_MANIFEST_VERSION }
  from '../src/data/assets.js';
import {
  fitCamera, focusCamera, clampCamera, frameCamera, overviewCamera, starAssetForNode,
  facilityOverlaps,
} from '../src/ui/constellation-map.js';
import { EVENTS } from '../src/data/run-masters.js';

const sha = f => createHash('sha256').update(readFileSync(f)).digest('hex');
const settle = (profile, run, node) => {
  if (['battle', 'elite', 'midboss', 'finalboss'].includes(node.type))
    return completeBattle(profile, run, node.id, { winner: 'player', endHp: run.hp });
  if (node.type === 'event') {
    const event = EVENTS.find(e => e.eventId === node.eventId);
    const choice = event.choices.find(c => c.id === 'leave' || c.id === 'watch');
    return applyEventChoice(profile, run, node.id, choice.id);
  }
  if (node.type === 'chest') return openChest(profile, run, node.id);
  return restChoice(profile, run, node.id, 'heal');
};

test('構造: 15地点・段階3/3/1/3/3/1・49ルート・両ボス必須', () => {
  const map = generateMap(42);
  assert.equal(map.kind, 'constellation');
  assert.equal(1 + map.layers.flat().length, 15);
  assert.deepEqual(map.layers.map(l => l.length), [3, 3, 1, 3, 3, 1]);
  assert.equal(map.arrival.type, 'arrival');
  assert.deepEqual(map.arrival.links, ['s1-left', 's1-center', 's1-right']);
  const routes = enumerateRoutes(map);
  assert.equal(routes.length, 49); // 中ボス前7通り × 中ボス後7通り
  for (const route of routes) {
    assert.equal(route.length, 6);
    assert.equal(route[2].id, 'midboss');
    assert.equal(route[5].id, 'finalboss');
  }
  // 接続規則（左→左・中央 / 中央→全て / 右→中央・右）
  const byId = new Map(map.layers.flat().map(n => [n.id, n]));
  assert.deepEqual(byId.get('s1-left').links, ['s2-left', 's2-center']);
  assert.deepEqual(byId.get('s1-center').links, ['s2-left', 's2-center', 's2-right']);
  assert.deepEqual(byId.get('s1-right').links, ['s2-center', 's2-right']);
  assert.deepEqual(byId.get('s4-left').links, ['s5-left', 's5-center']);
  assert.deepEqual(byId.get('s4-right').links, ['s5-center', 's5-right']);
  assert.ok(validateMap(map).ok);
  // 壊れた構造は拒否（接続改変・位置改変・ボス差し替え）
  const brokenLinks = structuredClone(map);
  brokenLinks.layers[0][0].links = ['midboss'];
  assert.equal(validateMap(brokenLinks).ok, false);
  const brokenPos = structuredClone(map);
  brokenPos.layers[0][0].x += 10;
  assert.equal(validateMap(brokenPos).ok, false);
  const brokenBoss = structuredClone(map);
  brokenBoss.layers[2][0].type = 'rest';
  assert.equal(validateMap(brokenBoss).ok, false);
});

test('生成1000シード: 最低出現・強敵回避・休憩・分岐・安全/報酬ルート', () => {
  const counts = { battle: 0, elite: 0, event: 0, chest: 0, rest: 0 };
  let fallbacks = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const map = generateMap(seed);
    const v = validateMap(map);
    assert.ok(v.ok, `seed ${seed}: ${v.errors.join('; ')}`);
    assert.equal(v.routeCount, 49);
    assert.equal(v.hasEliteAvoidRoute, true, `seed ${seed}`);
    assert.equal(v.restAccess, true, `seed ${seed}`);
    if (map.generation.usedFallback) fallbacks++;
    const random = map.layers.flat().filter(n => [1, 2, 4, 5].includes(n.layer));
    assert.equal(random.length, 12);
    const per = {};
    for (const n of random) { per[n.type] = (per[n.type] || 0) + 1; counts[n.type]++; }
    for (const [type, min] of Object.entries(MAP_GENERATION_CONFIG.minimums))
      assert.ok(per[type] >= min, `seed ${seed} ${type}=${per[type]}`);
    // 同じ種類だけの分岐がない
    for (const layer of [map.layers[0], map.layers[1], map.layers[3], map.layers[4]])
      assert.ok(new Set(layer.map(n => n.type)).size > 1, `seed ${seed}`);
    // 安全重視（強敵回避）と報酬重視（強敵/宝箱含む）の異なるルート
    const routes = enumerateRoutes(map);
    const safe = routes.filter(r => r.every(n => n.type !== 'elite'));
    const reward = routes.filter(r => r.some(n => n.type === 'elite' || n.type === 'chest'));
    assert.ok(safe.length && reward.length);
    assert.ok(reward.some(r => !safe.includes(r)));
  }
  // 基本比率と実測出現率は別物として集計できる（合計12000マス）
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), 12000);
  assert.ok(fallbacks < 100, `fallbacks=${fallbacks}`);
});

test('生成パラメータは外部データで調整可能・フォールバックが有効', () => {
  assert.deepEqual(MAP_GENERATION_CONFIG.weights,
    { battle: 35, elite: 15, event: 20, chest: 15, rest: 15 });
  assert.deepEqual(MAP_GENERATION_CONFIG.minimums,
    { battle: 2, elite: 1, event: 1, chest: 1, rest: 1 });
  const forced = generateMap(7, 'toy', { ...MAP_GENERATION_CONFIG, maxAttempts: 0 });
  assert.equal(forced.generation.usedFallback, true);
  assert.ok(validateMap(forced).ok);
  assert.deepEqual(generateMap(42), generateMap(42)); // シード決定的
  assert.notDeepEqual(generateMap(42).layers, generateMap(43).layers);
});

test('移動は接続された次の地点のみ・引き返しと遠方移動は拒否', () => {
  const profile = createProfile();
  const run = createRun(profile, { seed: 42 });
  assert.equal(run.position, null); // 到着駅
  assert.deepEqual(availableNodes(run).map(n => n.id),
    ['s1-left', 's1-center', 's1-right']);
  // 遠方（中ボス）へ直接は進めない
  assert.throws(() => completeBattle(profile, run, 'midboss',
    { winner: 'player', endHp: 20 }), /not currently available/);
  const first = availableNodes(run)[0];
  settle(profile, run, first);
  const next = availableNodes(run);
  assert.ok(next.every(n => first.links.includes(n.id)));
  // 攻略済み地点へは戻れない
  assert.throws(() => settle(profile, run, first), /already settled/);
  // 接続されていない同段階の地点へも進めない
  const unlinked = run.map.layers[1].find(n => !first.links.includes(n.id));
  if (unlinked) assert.throws(() => settle(profile, run, unlinked),
    /not currently available/);
});

test('恒久収集: 攻略で点灯・敗北では記録されず以前の記録は維持', () => {
  const profile = createProfile();
  const run = createRun(profile, { seed: 42 });
  const route = planRoute(run.map, { prefer: 'avoid' });
  const first = settle(profile, run, route[0]);
  assert.equal(first.constellation.newly, true);
  assert.equal(first.constellation.count, 1);
  assert.equal(constellationStatus(profile).count, 1);
  // 同じ位置を再記録しても増えない（二重取得防止）
  const again = recordConstellationStar(profile, run, route[0]);
  assert.equal(again.newly, false);
  assert.equal(again.count, 1);
  // 次の戦闘で敗北しても以前の記録は維持され、敗北マスは未攻略
  let node = route[1];
  if (!['battle', 'elite', 'midboss', 'finalboss'].includes(node.type)) {
    settle(profile, run, node);
    node = route[2]; // 中ボス
  }
  const before = constellationStatus(profile).count;
  const lost = completeBattle(profile, run, node.id, { winner: 'enemy', endHp: 0 });
  assert.equal(lost.constellation, null);
  assert.equal(constellationStatus(profile).count, before);
  assert.ok(!constellationStatus(profile).collected.includes(node.positionId));
  // 保存・再読込でも維持
  const restored = deserializeProfile(serializeProfile(profile));
  assert.equal(constellationStatus(restored).count, before);
});

test('恒久収集: 50%・100%達成フラグと仮報酬構造、Normal/Hard分離', () => {
  const profile = createProfile();
  const run = createRun(profile, { seed: 42 });
  const ids = CONSTELLATION_DEFS.toy.collectiblePositionIds;
  assert.equal(ids.length, 14);
  let half = null, full = null;
  for (const id of ids) {
    const node = run.map.layers.flat().find(n => n.positionId === id);
    const r = recordConstellationStar(profile, run, node);
    if (r.halfNow) half = r;
    if (r.completedNow) full = r;
  }
  assert.equal(half.count, 7);
  assert.equal(full.count, 14);
  assert.equal(full.rate, 1);
  const status = constellationStatus(profile);
  assert.deepEqual(status.milestones, { half: true, full: true });
  // 報酬は未確定のため仮表示・達成フラグのみ（量を独断で決めない）
  assert.ok(status.rewards.every(r => r.reward === null && r.status === 'undecided'));
  assert.ok(status.rewards.every(r => r.achieved));
  // Hard側は独立（Normal完成でもHardは0）
  assert.equal(constellationStatus(profile, 'toy', 'hard').count, 0);
  const hardRun = { ...run, difficulty: 'hard' };
  const node = run.map.layers[0][0];
  recordConstellationStar(profile, hardRun, node);
  assert.equal(constellationStatus(profile, 'toy', 'hard').count, 1);
  assert.equal(constellationStatus(profile, 'toy', 'normal').count, 14);
});

test('情報公開範囲: 種類とボスは開始時、敵は隣接時、イベント/宝箱は到着・開封時', () => {
  const profile = createProfile();
  const run = createRun(profile, { seed: 42 });
  // 遠方の通常/強敵は名称・能力が未公開
  const farBattle = run.map.layers.flat()
    .find(n => (n.type === 'battle' || n.type === 'elite') && n.layer >= 4);
  const farInfo = nodePublicInfo(run, farBattle.id);
  assert.equal(farInfo.type, farBattle.type);
  assert.equal(farInfo.enemy, null);
  // 隣接（選択可能）な敵は公開
  const nearBattle = availableNodes(run)
    .find(n => n.type === 'battle' || n.type === 'elite');
  if (nearBattle) assert.ok(nodePublicInfo(run, nearBattle.id).enemy?.name);
  // ボス情報は開始時から公開
  assert.equal(nodePublicInfo(run, 'midboss').enemy.name, 'ぬいぐるみの守護者');
  assert.equal(nodePublicInfo(run, 'finalboss').enemy.name, '忘れられた人形の少女');
  assert.ok(nodePublicInfo(run, 'finalboss').enemy.publicCards.length > 0);
  // イベント詳細・宝箱の中身は未到着では未公開
  const eventNode = run.map.layers.flat().find(n => n.type === 'event');
  assert.equal(nodePublicInfo(run, eventNode.id).event, null);
  const chestNode = run.map.layers.flat().find(n => n.type === 'chest');
  assert.equal(nodePublicInfo(run, chestNode.id).chestContents, null);
});

test('保存: マップ一致・改変マップと改変収集の拒否・再抽選防止', () => {
  const profile = createProfile();
  const run = createRun(profile, { seed: 99 });
  settle(profile, run, availableNodes(run)[0]);
  const restored = deserializeRun(serializeRun(run));
  assert.deepEqual(restored.map, run.map);
  assert.deepEqual(availableNodes(restored).map(n => n.id),
    availableNodes(run).map(n => n.id));
  // マス内容の改変はシード再生成照合で拒否
  const tampered = JSON.parse(serializeRun(run));
  const target = tampered.map.layers[0].find(n => n.type !== 'rest');
  target.type = 'rest'; delete target.enemyId; delete target.eventId;
  assert.throws(() => deserializeRun(JSON.stringify(tampered)), /invalid run/);
  // 収集の先行達成・不明位置・Hard記録の捏造は拒否
  const p1 = JSON.parse(serializeProfile(profile));
  p1.constellation.toy.normal.milestones.full = true;
  assert.throws(() => deserializeProfile(JSON.stringify(p1)), /invalid profile/);
  const p2 = JSON.parse(serializeProfile(profile));
  p2.constellation.toy.normal.stars['arrival'] = true;
  assert.throws(() => deserializeProfile(JSON.stringify(p2)), /invalid profile/);
  const p3 = JSON.parse(serializeProfile(profile));
  p3.constellation.toy.hard.stars['s1-left'] = true;
  assert.throws(() => deserializeProfile(JSON.stringify(p3)), /invalid profile/);
});

test('旧セーブ移行: Phase03プロフィールは収集空で開始、進行中旧ランは従来マップで完了可能', () => {
  const profile = createProfile();
  const prevProfile = JSON.parse(serializeProfile(profile));
  prevProfile.version = PREV_PROFILE_VERSION;
  delete prevProfile.constellation;
  const migratedProfile = deserializeProfile(JSON.stringify(prevProfile));
  assert.equal(migratedProfile.version, PROFILE_VERSION);
  assert.equal(constellationStatus(migratedProfile).count, 0); // 履歴を捏造しない

  // Phase 03の進行中ラン（従来マップ・kindなし）
  const legacyRun = createRun(createProfile(), { seed: 123 });
  legacyRun.map = generateLegacyMap(123);
  delete legacyRun.map.kind;
  const prevRun = JSON.parse(JSON.stringify(legacyRun));
  prevRun.version = PREV_RUN_VERSION;
  const migratedRun = deserializeRun(JSON.stringify(prevRun));
  assert.equal(migratedRun.version, RUN_VERSION);
  assert.equal(migratedRun.map.kind, 'legacy');
  // 従来マップのまま進行でき、星座収集には記録されない
  const p2 = createProfile();
  const node = availableNodes(migratedRun)[0];
  const result = settle(p2, migratedRun, node);
  assert.equal(result.constellation ?? null, null);
  assert.equal(constellationStatus(p2).count, 0);
  // 新規出発は星座マップ
  assert.equal(createRun(p2, { seed: 1 }).map.kind, 'constellation');
});

test('星座素材18点が正式素材として登録されSHA一致・原本保持', () => {
  assert.equal(ASSET_MANIFEST_VERSION, 'phase03-assets-3.9-finalboss-awakening');
  // Phase 28: 魔法の国素材8点（魔導書座＋施設7点）をprovisionalで追加
  assert.equal(Object.keys(CONSTELLATION_ASSETS).length, 26);
  for (const [id, asset] of Object.entries(CONSTELLATION_ASSETS)) {
    assert.equal(asset.status,
      (id.startsWith('map.facility.magic-') || id === 'constellation.magic-book')
        ? 'provisional' : 'approved', id);
    assert.ok(existsSync(asset.file), asset.file);
    assert.equal(sha(asset.file), asset.sha256, id);
    assert.equal(constellationFile(id), asset.file);
  }
  for (const sheet of ['star_sheet_20261221.png', 'constellation_fx_sheet_20261221.png',
    'map_facility_sheet_20261221.png', 'teddy_constellation_source_20261221.png'])
    assert.ok(existsSync(`assets/cards/reference/${sheet}`), sheet);
});

test('カメラ計算と星装飾の選択・施設の重なりなし', () => {
  const fit = fitCamera(1600, 900);
  assert.ok(fit.k > 0 && fit.tx >= 0);
  const focus = focusCamera(1600, 900, 800, 1150);
  assert.ok(focus.k > fit.k);
  const clamped = clampCamera({ k: 99, tx: 5000, ty: 5000 }, 1600, 900);
  assert.ok(clamped.k <= fit.k * 3.4 + 1e-9);
  assert.ok(clamped.tx <= 0 && clamped.ty <= 0);
  // Phase 05.6: 手動ズーム廃止、自動フレーミングで現在地周辺を収める
  const framed = frameCamera(1200, 800, TOY_CONSTELLATION_POSITIONS.slice(0, 4));
  for (const pt of TOY_CONSTELLATION_POSITIONS.slice(0, 4)) {
    const sx = pt.x * framed.k + framed.tx, sy = pt.y * framed.k + framed.ty;
    assert.ok(sx >= 0 && sx <= 1200 && sy >= 0 && sy <= 800, pt.positionId);
  }
  const over = overviewCamera(1600, 900, TOY_CONSTELLATION_POSITIONS);
  for (const pt of TOY_CONSTELLATION_POSITIONS) {
    const sx = pt.x * over.k + over.tx, sy = pt.y * over.k + over.ty;
    assert.ok(sx >= 0 && sx <= 1600 && sy >= 0 && sy <= 900, pt.positionId);
  }
  assert.equal(starAssetForNode({ type: 'battle' }, {}), 'map.star.silver');
  assert.equal(starAssetForNode({ type: 'battle' }, { available: true }), 'map.star.white');
  assert.equal(starAssetForNode({ type: 'battle' }, { cleared: true }), 'map.star.gold');
  assert.equal(starAssetForNode({ type: 'elite' }, { available: true }), 'map.star.red');
  assert.equal(starAssetForNode({ type: 'midboss' }, {}), 'map.star.laurel');
  assert.equal(starAssetForNode({ type: 'finalboss' }, {}), 'map.star.crown');
  assert.deepEqual(facilityOverlaps(TOY_CONSTELLATION_POSITIONS), []);
});

test('マップUIが自動カメラ・列車移動・完成演出・省略対応を備える', () => {
  const app = readFileSync('src/ui/app.js', 'utf8');
  for (const marker of ['constellation-stage', 'map-overview', 'map-back-focus',
    'map-train', 'constellation-complete', 'frameCamera', 'overviewCamera',
    'moveTrainToNode', 'nodePublicInfo', 'constellation-collection', 'map-go'])
    assert.ok(app.includes(marker), marker);
  // Phase 05.6: 手動カメラ操作（ホイール／ドラッグ／ズームボタン）は廃止
  assert.ok(!app.includes('attachMapCameraControls'));
  assert.ok(!app.includes('map-zoom-in') && !app.includes('map-fit'));
  const css = readFileSync('src/ui/style.css', 'utf8');
  assert.ok(css.includes('prefers-reduced-motion'));
  assert.ok(css.includes('.constellation-silhouette'));
});
