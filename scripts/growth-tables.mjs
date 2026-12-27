// 成長テーブル生成: docs/growth-tables.json / .csv
import { writeFileSync, mkdirSync } from 'node:fs';
import {
  allCardGrowthTables, leaderGrowthTable, CARD_UPGRADE_COSTS,
  LEADER_EXP_TO_NEXT, LEADER_CUMULATIVE_EXP, BATTLE_RESOURCE_REWARDS,
  CHEST_RESOURCE_REWARD, CLEAR_BONUS, CONDITION_REWARDS,
} from '../src/data/growth.js';

const data = {
  generatedFrom: 'src/data/growth.js',
  note: 'Phase 04.1: Lv1-4=Lv1性能、Lv5-9=Lv5性能、Lv10=Lv10性能。Lv1は従来性能と完全一致。',
  cardUpgradeCosts: CARD_UPGRADE_COSTS,
  cards: allCardGrowthTables(),
  leaders: {
    traveler: leaderGrowthTable('traveler'),
    'doll-girl': leaderGrowthTable('doll-girl'),
  },
  leaderExpToNext: LEADER_EXP_TO_NEXT,
  leaderCumulativeExp: LEADER_CUMULATIVE_EXP,
  rewards: { battle: BATTLE_RESOURCE_REWARDS, chest: CHEST_RESOURCE_REWARD,
             clearBonus: CLEAR_BONUS, conditionRewards: CONDITION_REWARDS },
};
mkdirSync(new URL('../docs', import.meta.url), { recursive: true });
writeFileSync(new URL('../docs/growth-tables.json', import.meta.url),
  JSON.stringify(data, null, 2));

const esc = v => `"${String(v ?? '').replaceAll('"', '""')}"`;
const rows = [['cardId', 'name', 'rarity', 'faction', 'level', 'cost', 'atk', 'hp',
               'text', 'upgradeCostFromPrev', 'cumulativeCost']];
for (const table of data.cards)
  for (const r of table)
    rows.push([r.cardId, r.name, r.rarity, r.faction, r.level, r.cost, r.atk, r.hp,
               r.text, r.level > 1 ? table[r.level - 2].costToNext : '', r.cumulativeCost]);
rows.push([]);
rows.push(['leaderId', 'name', 'level', 'maxHp', 'passive', 'active', 'cumulativeExp']);
for (const [leaderId, table] of Object.entries(data.leaders))
  for (const r of table)
    rows.push([leaderId, r.name, r.level, r.maxHp, r.passiveText, r.activeText, r.cumulativeExp]);
writeFileSync(new URL('../docs/growth-tables.csv', import.meta.url),
  rows.map(r => r.map(esc).join(',')).join('\n') + '\n');
console.log('wrote docs/growth-tables.json and docs/growth-tables.csv');
