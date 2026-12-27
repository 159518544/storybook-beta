// Phase 48 月影の国ルート（Normal 3-3-1-3-1、1周5地点）
// 敵詳細・施設名・背景は別途指示のため仮構成。構造は魔法の国と同型:
// 第1階層 通常×2・イベント / 第2階層 通常・強敵・休憩 / 第3階層 中ボス /
// 第4階層 強敵・休憩・宝箱 / 第5階層 最終ボス。隣接階層は全接続し、
// 強敵回避と中ボス・最終ボス前の休憩選択を構造的に保証する。
import { PythonRandom } from '../engine/rng.js';

export const MOONSHADOW_ROUTE_LAYERS = [
  { layer: 1, types: ['battle', 'battle', 'event'],
    themeId: 'moonshadow-capital-day', backgroundName: '王都の昼（仮）' },
  { layer: 2, types: ['battle', 'elite', 'rest'],
    themeId: 'moonshadow-capital-night', backgroundName: '王都の夜（仮）' },
  { layer: 3, types: ['midboss'],
    themeId: 'moonshadow-masked-count-mansion', backgroundName: '仮面の伯爵邸（仮）' },
  { layer: 4, types: ['elite', 'rest', 'chest'],
    themeId: 'moonshadow-rose-garden', backgroundName: '薔薇園（仮）' },
  { layer: 5, types: ['finalboss'],
    themeId: 'moonshadow-valcrea-palace', backgroundName: 'ヴァルクレア宮（仮）' },
];
export const MOONSHADOW_ROUTE_FIRST_LAYER_ENEMIES =
  ['moonshadow-frightened-maid', 'moonshadow-silver-squire'];
export const MOONSHADOW_ROUTE_SECOND_LAYER_ENEMIES =
  ['moonshadow-capital-servant', 'moonshadow-redmoon-hunter'];
export const MOONSHADOW_ROUTE_ELITE_ENEMIES =
  ['moonshadow-silver-paladin', 'moonshadow-masked-hostess'];
export const MOONSHADOW_ROUTE_MIDBOSS_ID = 'moonshadow-masked-count';
export const MOONSHADOW_ROUTE_FINALBOSS_ID = 'roselia-final-boss';

export function generateMoonshadowRoute(seed) {
  if (seed == null) throw new Error('generateMoonshadowRoute: seed is required');
  const rng = new PythonRandom(`${seed}:moonshadow-route`);
  const firstEnemies = rng.shuffle([...MOONSHADOW_ROUTE_FIRST_LAYER_ENEMIES]);
  const secondEnemy = rng.choice(MOONSHADOW_ROUTE_SECOND_LAYER_ENEMIES);
  const layers = MOONSHADOW_ROUTE_LAYERS.map((def) => {
    const types = rng.shuffle([...def.types]);
    let battleIndex = 0;
    const nodes = types.map((type, i) => {
      const node = {
        id: `moonshadow-l${def.layer}-${i}`, layer: def.layer, slot: i, type,
        themeId: def.themeId, backgroundName: def.backgroundName, links: [],
      };
      if (type === 'battle' && def.layer === 1)
        node.enemyId = firstEnemies[battleIndex++];
      else if (type === 'battle') node.enemyId = secondEnemy;
      else if (type === 'elite')
        node.enemyId = rng.choice(MOONSHADOW_ROUTE_ELITE_ENEMIES);
      else if (type === 'midboss') node.enemyId = MOONSHADOW_ROUTE_MIDBOSS_ID;
      else if (type === 'finalboss') node.enemyId = MOONSHADOW_ROUTE_FINALBOSS_ID;
      else if (type === 'event') node.eventId = null; // 正式イベント未確定（仮）
      return node;
    });
    return nodes;
  });
  for (let i = 0; i < layers.length - 1; i++)
    for (const node of layers[i])
      node.links = layers[i + 1].map((n) => n.id);
  const route = {
    kind: 'moonshadow-route', country: 'moonshadow', seed, layers,
    stepsPerRun: 5, structure: '3-3-1-3-1',
    prepBeforeFinalBoss: true,
    playable: true, // 解放条件は暫定（魔法の国Normalクリア）
  };
  const check = validateMoonshadowRoute(route);
  if (!check.ok)
    throw new Error(`generateMoonshadowRoute: invalid route: ${check.errors.join('; ')}`);
  return route;
}

export function enumerateMoonshadowRoutes(route) {
  const routes = [];
  const walk = (node, path) => {
    const next = [...path, node];
    if (!node.links.length) { routes.push(next); return; }
    for (const id of node.links) {
      const target = route.layers.flat().find((n) => n.id === id);
      if (target) walk(target, next);
    }
  };
  for (const node of route.layers[0]) walk(node, []);
  return routes;
}

export function validateMoonshadowRoute(route) {
  const errors = [];
  if (!route || route.country !== 'moonshadow') errors.push('country mismatch');
  const sizes = (route?.layers ?? []).map((l) => l.length);
  if (JSON.stringify(sizes) !== JSON.stringify([3, 3, 1, 3, 1]))
    errors.push(`structure must be 3-3-1-3-1 (got ${sizes})`);
  const routes = route?.layers ? enumerateMoonshadowRoutes(route) : [];
  if (routes.length !== 27) errors.push(`route count must be 27 (got ${routes.length})`);
  if (routes.some((r) => r.length !== 5)) errors.push('every route must have 5 nodes');
  if (routes.some((r) => r[2].enemyId !== MOONSHADOW_ROUTE_MIDBOSS_ID))
    errors.push('midboss must be fixed');
  if (routes.some((r) => r[4].enemyId !== MOONSHADOW_ROUTE_FINALBOSS_ID))
    errors.push('final boss must be fixed');
  if (!routes.some((r) => r.every((n) => n.type !== 'elite')))
    errors.push('no route avoids elite battles');
  if (!routes.some((r) => r[1].type === 'rest'))
    errors.push('no rest choice before midboss');
  if (!routes.some((r) => r[3].type === 'rest'))
    errors.push('no rest choice before final boss');
  return { ok: errors.length === 0, errors };
}
