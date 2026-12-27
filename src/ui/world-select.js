// 時空航路室（Phase 03.1 世界選択画面）の表示定義と純粋ヘルパ。
// 国データ本体は src/data/growth.js の COUNTRIES / WORLD_RANKS が持ち、
// ここは窓内の配置・演出パラメータだけを持つ（表示専用、ゲームロジック無関係）。
// 新しい国は COUNTRIES へ rank / slot 付きで1件追加すれば表示される。

export const WORLD_SELECT_DEFS = {
  // 窓（背景1672x941に対する%）: 左の大きな窓の内側にクリップする
  window: { left: 4.6, top: 15.5, width: 58.5, height: 57.5 },
  // 情報掲示板（右側の深緑ボード内側）
  board: { left: 69.4, top: 20.5, width: 25.6, height: 53.5 }, // Phase 06.3: 装飾枠内の安全領域（下部テーブルと分離）
  // 最大5枠の島配置（窓内部に対する中心%と幅%）。重ならないよう千鳥配置。
  slots: [
    { x: 14, y: 32, w: 18 },
    { x: 33, y: 68, w: 18 },
    { x: 52, y: 30, w: 18 },
    { x: 71, y: 66, w: 18 },
    { x: 89, y: 32, w: 17 },
  ],
  // 光の航路（窓内部%の折れ線。島の中心を結ぶ）
  routePoints: [[4, 82], [14, 38], [33, 72], [52, 36], [71, 70], [89, 38], [99, 20]],
  islandFloat: { durationMs: 5200, amplitudeCqh: 1.1 },
  stars: { count: 26, shortCount: 12, durationMs: 3200 },
  routeLight: { durationMs: 4200 },
  lantern: { durationMs: 3400, opacity: 0.5 },
  rankSlide: { durationMs: 520, shortDurationMs: 260 },
  depart: { durationMs: 1000, shortDurationMs: 450 },
  // ダイヤル針: Rank I=-60度 / II=0度 / III=+60度（以降は60度刻みで拡張）
  dial: { baseAngleDeg: -60, stepDeg: 60, centerXPct: 50.1, centerYPct: 53.6 },
};

// ランク内の表示枠（最大5）。実データのない枠は未解放・未公開の仮枠として返す。
// 仮枠はプレイ可能コンテンツではなく、出発不可（playable:false）。
export function worldSlotsForRank(countries, rank, maxWorlds = 5) {
  const inRank = (countries || [])
    .filter(c => (c.rank ?? 1) === rank)
    .sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0))
    .slice(0, maxWorlds);
  const slots = inRank.map(c => ({ ...c, placeholder: false }));
  for (let i = slots.length; i < maxWorlds; i++) {
    slots.push({
      countryId: `locked-rank${rank}-slot${i}`,
      name: '未公開の国',
      playable: false,
      placeholder: true,
      rank,
      slot: i,
      assetId: 'world.locked',
      unlockState: 'locked',
      difficulties: [],
      description: '未公開',
      feature: '未公開',
      bossName: '？？？',
    });
  }
  return slots;
}

export function clampWorldRank(rank, ranks) {
  const list = (ranks || []).map(r => r.rank).sort((a, b) => a - b);
  if (!list.length) return 1;
  return Math.min(list[list.length - 1], Math.max(list[0], rank));
}

export function dialAngleForRank(rank) {
  const d = WORLD_SELECT_DEFS.dial;
  return d.baseAngleDeg + (rank - 1) * d.stepDeg;
}

// 島同士が重ならないことの幾何チェック（中心距離と幅から概算）。
export function slotLayoutOverlaps(slots = WORLD_SELECT_DEFS.slots) {
  const overlaps = [];
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i], b = slots[j];
      // 島の高さは幅の約0.95倍、窓のアスペクト比でyを補正する概算
      const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y) * 0.62;
      const need = (a.w + b.w) / 2 * 0.82;
      if (Math.hypot(dx, dy) < need) overlaps.push([i, j]);
    }
  }
  return overlaps;
}
