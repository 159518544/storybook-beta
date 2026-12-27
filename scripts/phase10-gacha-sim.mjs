// Phase 10 おもちゃの国限定召喚 抽選シミュレーション（100万回）。
// 本番と同一の drawSummonCard / rollSummonRarity を使い、設定確率との
// 一致を検証する。結果は results/phase10-gacha-sim.json へ保存する。
import { writeFileSync, mkdirSync } from 'node:fs';
import { summonBannerDef } from '../src/data/ticket-office.js';
import { drawSummonCard, summonPoolCards } from '../src/run/run.js';
import { PythonRandom } from '../src/engine/rng.js';
import { getCard } from '../src/data/cards.js';

const DRAWS = 1_000_000;
const SEED = 20261224;
const banner = summonBannerDef('limited-toy');
const pool = summonPoolCards(banner);
const rng = new PythonRandom(SEED);
const counts = Object.fromEntries(pool.map(c => [c.cardId, 0]));
const rarityCounts = { N: 0, R: 0, SR: 0, UR: 0 };
const started = Date.now();
for (let i = 0; i < DRAWS; i++) {
  const r = drawSummonCard(rng, banner);
  counts[r.cardId] += 1;
  rarityCounts[r.rarity] += 1;
}
const elapsedMs = Date.now() - started;

// 期待値と標準偏差（多項分布）で z 値を出し、|z|<=4 を一致とみなす
const rows = pool.map(c => {
  const kinds = pool.filter(x => x.rarity === c.rarity).length;
  const expectedRate = banner.rates[c.rarity] / kinds; // %
  const p = expectedRate / 100;
  const expected = DRAWS * p;
  const sd = Math.sqrt(DRAWS * p * (1 - p));
  const observed = counts[c.cardId];
  return {
    cardId: c.cardId, name: getCard(c.cardId).name, rarity: c.rarity,
    expectedRatePercent: Number(expectedRate.toFixed(4)),
    expectedCount: Math.round(expected),
    observedCount: observed,
    observedRatePercent: Number((observed / DRAWS * 100).toFixed(4)),
    z: Number(((observed - expected) / sd).toFixed(2)),
  };
}).sort((a, b) => a.rarity.localeCompare(b.rarity) ||
  a.cardId.localeCompare(b.cardId));
const rarityRows = Object.entries(banner.rates).map(([rarity, rate]) => {
  const p = rate / 100;
  const expected = DRAWS * p;
  const sd = Math.sqrt(DRAWS * p * (1 - p));
  return {
    rarity, expectedRatePercent: rate,
    kinds: pool.filter(c => c.rarity === rarity).length,
    expectedCount: Math.round(expected),
    observedCount: rarityCounts[rarity],
    observedRatePercent: Number((rarityCounts[rarity] / DRAWS * 100).toFixed(4)),
    z: Number(((rarityCounts[rarity] - expected) / sd).toFixed(2)),
  };
});
const maxAbsZ = Math.max(...rows.map(r => Math.abs(r.z)),
  ...rarityRows.map(r => Math.abs(r.z)));
const result = {
  phase: 'Phase 10 おもちゃの国限定召喚',
  method: 'drawSummonCard（本番抽選ロジック）+ PythonRandom',
  seed: SEED, draws: DRAWS, elapsedMs,
  bannerId: banner.bannerId, rates: banner.rates,
  pity: banner.pity, exchangePointsPerSummon: banner.exchangePointsPerSummon,
  rarity: rarityRows, cards: rows,
  maxAbsZ, withinTolerance: maxAbsZ <= 4,
};
mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/phase10-gacha-sim.json', import.meta.url),
  JSON.stringify(result, null, 2) + '\n');
console.log(`draws=${DRAWS} seed=${SEED} elapsed=${elapsedMs}ms max|z|=${maxAbsZ}`);
for (const r of rarityRows)
  console.log(`${r.rarity}: 設定${r.expectedRatePercent}% 実測${r.observedRatePercent}% (${r.observedCount}) z=${r.z}`);
for (const r of rows.filter(r => r.rarity === 'SR' || r.rarity === 'UR'))
  console.log(`${r.cardId} ${r.name}: 設定${r.expectedRatePercent}% 実測${r.observedRatePercent}% (${r.observedCount}) z=${r.z}`);
if (!result.withinTolerance) process.exit(1);
