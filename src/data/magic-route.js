// Phase 24 魔法の国ルート（3-3-1-3-1、1周5地点）
// ユーザー仕様: 第1階層 通常×2・イベント×1 / 第2階層 通常・強敵・休憩 /
// 第3階層 中ボス固定 / 第4階層 強敵・休憩・宝箱 / 第5階層 最終ボス固定。
// マス位置と敵はランダム。生成条件:
//  - 第1階層に強敵なし
//  - 強敵を避けてクリアできるルート保証（全接続のため第2・第4階層で回避可能）
//  - 中ボス前（第2階層）・最終ボス前（第4階層）に休憩を選択可能
//  - 同一周回で同じ通常敵が連続出現しない（第1階層の2体と第2階層の通常敵を分離）
//  - 第1階層は迷子の魔法生物・暴走した学院生を優先（この2種のみ）
//  - 第2階層は警備兵・詠唱精霊も出現（第1階層と重ならない2種から抽選）
//  - 最終ボス前に育成・デッキ調整可能（第4階層の休憩・宝箱＋
//    prepBeforeFinalBoss フラグ。正式報酬・解放条件は未確定のため仮接続）
// Phase 26: 解放条件はおもちゃNormalクリア。報酬・物語は仮/未確定。
import { PythonRandom } from '../engine/rng.js';

export const MAGIC_ROUTE_LAYERS = [
  { layer: 1, types: ['battle', 'battle', 'event'], themeId: 'magic-academy-city',
    backgroundName: '浮遊学院都市' },
  { layer: 2, types: ['battle', 'elite', 'rest'], themeId: 'magic-forbidden-archive',
    backgroundName: '禁書保管庫' },
  { layer: 3, types: ['midboss'], themeId: 'magic-forbidden-archive',
    backgroundName: '禁書保管庫' },
  { layer: 4, types: ['elite', 'rest', 'chest'], themeId: 'magic-sky-palace',
    backgroundName: '天穹の魔導宮' },
  { layer: 5, types: ['finalboss'], themeId: 'magic-sky-palace',
    backgroundName: '天穹の魔導宮' },
];
export const MAGIC_ROUTE_FIRST_LAYER_ENEMIES =
  ['lost-magic-creature', 'runaway-student'];
export const MAGIC_ROUTE_SECOND_LAYER_ENEMIES =
  ['academy-guard', 'forgotten-chant-spirit'];
export const MAGIC_ROUTE_ELITE_ENEMIES =
  ['forbidden-giant', 'forbidden-witch'];
export const MAGIC_ROUTE_MIDBOSS_ID = 'forbidden-grimoire-guardian';
export const MAGIC_ROUTE_FINALBOSS_ID = 'magic-final-boss';

export function generateMagicRoute(seed) {
  if (seed == null) throw new Error('generateMagicRoute: seed is required');
  const rng = new PythonRandom(`${seed}:magic-route`);
  const firstEnemies = rng.shuffle([...MAGIC_ROUTE_FIRST_LAYER_ENEMIES]);
  const secondEnemy = rng.choice(MAGIC_ROUTE_SECOND_LAYER_ENEMIES);
  const layers = MAGIC_ROUTE_LAYERS.map((def) => {
    const types = rng.shuffle([...def.types]);
    let battleIndex = 0;
    const nodes = types.map((type, i) => {
      const node = {
        id: `magic-l${def.layer}-${i}`, layer: def.layer, slot: i, type,
        themeId: def.themeId, backgroundName: def.backgroundName, links: [],
      };
      if (type === 'battle' && def.layer === 1)
        node.enemyId = firstEnemies[battleIndex++];
      else if (type === 'battle') node.enemyId = secondEnemy;
      else if (type === 'elite')
        node.enemyId = rng.choice(MAGIC_ROUTE_ELITE_ENEMIES);
      else if (type === 'midboss') node.enemyId = MAGIC_ROUTE_MIDBOSS_ID;
      else if (type === 'finalboss') node.enemyId = MAGIC_ROUTE_FINALBOSS_ID;
      else if (type === 'event') node.eventId = null; // 正式イベント未確定（仮）
      return node;
    });
    return nodes;
  });
  // 隣接階層は全接続（強敵回避・休憩選択を構造的に保証）
  for (let i = 0; i < layers.length - 1; i++)
    for (const node of layers[i])
      node.links = layers[i + 1].map((n) => n.id);
  const route = {
    kind: 'magic-route', country: 'magic', seed, layers,
    stepsPerRun: 5, structure: '3-3-1-3-1',
    prepBeforeFinalBoss: true, // 第4階層で育成・デッキ調整の接続点
    playable: true, // Phase 26: おもちゃNormalクリアで解放（報酬は仮）
  };
  const check = validateMagicRoute(route);
  if (!check.ok)
    throw new Error(`generateMagicRoute: invalid route: ${check.errors.join('; ')}`);
  return route;
}

export function enumerateMagicRoutes(route) {
  const routes = [];
  const walk = (node, path) => {
    if (!node.links.length) { routes.push([...path]); return; }
    const nextLayer = route.layers[node.layer]; // layer は1始まり
    for (const id of node.links) {
      const next = nextLayer.find((n) => n.id === id);
      if (next) walk(next, [...path, next]);
    }
  };
  for (const first of route.layers[0]) walk(first, [first]);
  return routes;
}

export function validateMagicRoute(route) {
  const errors = [];
  const fail = (m) => errors.push(m);
  if (!route || route.kind !== 'magic-route')
    return { ok: false, errors: ['kind must be magic-route'] };
  const expected = MAGIC_ROUTE_LAYERS.map((d) => [...d.types].sort().join(','));
  if (!Array.isArray(route.layers) || route.layers.length !== 5)
    fail('layers must be 5');
  else route.layers.forEach((layer, i) => {
    if (layer.map((n) => n.type).sort().join(',') !== expected[i])
      fail(`layer ${i + 1} types mismatch`);
    for (const node of layer) {
      if (node.layer !== i + 1) fail(`${node.id}: layer mismatch`);
      if (i < 4 && node.links.length !== route.layers[i + 1].length)
        fail(`${node.id}: must link to all next-layer nodes`);
      if (i === 4 && node.links.length) fail(`${node.id}: final must not link`);
    }
  });
  if (errors.length) return { ok: false, errors };
  const routes = enumerateMagicRoutes(route);
  if (!routes.every((r) => r.length === 5)) fail('every route must have 5 steps');
  if (!routes.some((r) => r.every((n) => n.type !== 'elite')))
    fail('no elite-avoiding route');
  if (!routes.some((r) => r[1].type === 'rest'))
    fail('no rest choice before midboss');
  if (!routes.some((r) => r[3].type === 'rest'))
    fail('no rest choice before final boss');
  for (const r of routes) {
    const normals = r.filter((n) => n.type === 'battle').map((n) => n.enemyId);
    for (let i = 1; i < normals.length; i++)
      if (normals[i] === normals[i - 1])
        fail('same normal enemy appears consecutively');
    if (r[2].enemyId !== MAGIC_ROUTE_MIDBOSS_ID) fail('midboss must be fixed');
    if (r[4].enemyId !== MAGIC_ROUTE_FINALBOSS_ID) fail('final boss must be fixed');
  }
  const l1 = route.layers[0].filter((n) => n.type === 'battle');
  if (l1.some((n) => !MAGIC_ROUTE_FIRST_LAYER_ENEMIES.includes(n.enemyId)))
    fail('layer1 enemies must be the priority pair');
  if (new Set(l1.map((n) => n.enemyId)).size !== 2)
    fail('layer1 normal enemies must be distinct');
  const l2 = route.layers[1].find((n) => n.type === 'battle');
  if (!MAGIC_ROUTE_SECOND_LAYER_ENEMIES.includes(l2.enemyId))
    fail('layer2 normal enemy must be guard/spirit');
  return { ok: errors.length === 0, errors, routeCount: routes.length };
}

// 攻略方針ごとの戦闘数（ユーザー仕様の目安をルート選択で再現する）
export function planMagicRoute(route, policy = 'safe') {
  const score = {
    safe: { elite: -100, battle: -10, rest: 10, event: 3, chest: 2, midboss: 0, finalboss: 0 },
    balance: { elite: -20, battle: 5, rest: 6, event: 4, chest: 6, midboss: 0, finalboss: 0 },
    battle: { elite: 20, battle: 10, rest: -5, event: 0, chest: 8, midboss: 0, finalboss: 0 },
  }[policy];
  if (!score) throw new Error(`unknown policy: ${policy}`);
  let best = null, bestScore = -Infinity;
  for (const r of enumerateMagicRoutes(route)) {
    const total = r.reduce((s, n) => s + (score[n.type] ?? 0), 0);
    if (total > bestScore) { bestScore = total; best = r; }
  }
  return best;
}
export const magicRouteBattleCount = (nodes) =>
  nodes.filter((n) => ['battle', 'elite', 'midboss', 'finalboss']
    .includes(n.type)).length;
