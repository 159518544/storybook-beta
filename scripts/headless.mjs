import { runHeadlessSeeds } from '../src/session/session.js';
import { writeFileSync } from 'node:fs';
const n = Number(process.argv[2] || 30);
const r = runHeadlessSeeds(Array.from({ length: n }, (_, i) => i + 1));
console.log(JSON.stringify({ ...r, rows: undefined }, null, 1));
writeFileSync(new URL('../results/headless.json', import.meta.url), JSON.stringify(r, null, 1));
