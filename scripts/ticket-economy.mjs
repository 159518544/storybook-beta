// Phase 03.3E 経済バランス検証（仮価格・仮確率の試算）
// 既存の金貨獲得量（REWARD_TABLE）に対して、召喚費用・天井・交換
// ポイント到達に必要な周回数を試算し、排出確率の大標本実測を行う。
// 数値はすべて仮値であり正式バランスではない。
import { writeFileSync, mkdirSync } from 'node:fs';
import { REWARD_TABLE, DUPLICATE_MATERIALS } from '../src/data/run-masters.js';
import {
  TICKET_OFFICE_CONFIG, SUMMON_BANNERS,
} from '../src/data/ticket-office.js';
import { drawSummonCard } from '../src/run/run.js';
import { PythonRandom } from '../src/engine/rng.js';

const root = new URL('..', import.meta.url).pathname;
// 星座マップ6マス（中ボス第3・最終ボス第6固定）の代表ルート金貨
const routes = {
  avoid: ['normal', 'normal', 'midboss', 'normal', 'normal', 'finalboss'],
  elite: ['elite', 'normal', 'midboss', 'elite', 'normal', 'finalboss'],
};
const coinsPerRun = Object.fromEntries(Object.entries(routes).map(
  ([name, kinds]) => [name,
    kinds.reduce((s, k) => s + REWARD_TABLE[k].coins, 0)]));
const avgCoins = (coinsPerRun.avoid + coinsPerRun.elite) / 2;
const ticketPrice = TICKET_OFFICE_CONFIG.summonTicketPriceGold;
const runsFor = gold => Math.round(gold / avgCoins * 10) / 10;

// 排出確率の大標本実測（通常召喚・無属性プール）
const banner = SUMMON_BANNERS[0];
const rng = new PythonRandom('ticket-economy-rate-20261221');
const n = 200000;
const counts = { N: 0, R: 0, SR: 0, UR: 0 };
const rolled = { N: 0, R: 0, SR: 0, UR: 0 };
for (let i = 0; i < n; i++) {
  const d = drawSummonCard(rng, banner);
  counts[d.rarity]++;
  rolled[d.rolledRarity]++;
}
const pct = obj => Object.fromEntries(Object.entries(obj)
  .map(([k, v]) => [k, Math.round(v / n * 10000) / 100]));
// 全カード入手済み時の重複変換の期待値（実効確率ベース）
const effective = pct(counts);
const expectedDupMaterials = Object.entries(effective)
  .reduce((s, [rarity, rate]) => s + rate / 100 * DUPLICATE_MATERIALS[rarity], 0);

const result = {
  provisional: true,
  note: '価格・確率・天井は仮値。正式値はバランス検証後に決定する。',
  coinsPerRun,
  avgCoinsPerRun: avgCoins,
  summonTicketPriceGold: ticketPrice,
  runsPerSummonTicket: runsFor(ticketPrice),
  runsPer10Summon: runsFor(ticketPrice * 10),
  pityThreshold: TICKET_OFFICE_CONFIG.pityThreshold,
  runsToPityWorstCase: runsFor(ticketPrice * TICKET_OFFICE_CONFIG.pityThreshold),
  pointExchangeCost: TICKET_OFFICE_CONFIG.pointExchangeCost,
  runsToPointExchange: runsFor(
    ticketPrice * TICKET_OFFICE_CONFIG.pointExchangeCost),
  configuredRates: banner.rates,
  simulatedDraws: n,
  rolledRates: pct(rolled),
  effectiveRates: effective,
  effectiveNote: '無属性URカード未制作のためUR抽選分はSRへ繰り下がる',
  expectedDuplicateMaterialsPerSummon:
    Math.round(expectedDupMaterials * 10) / 10,
  shopFragmentPricePer20: 10,
};
mkdirSync(root + 'results', { recursive: true });
writeFileSync(root + 'results/ticket-economy.json',
  JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
