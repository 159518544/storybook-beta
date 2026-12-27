// Phase 17 AI対AI 1000戦（魔法デッキ同士＋既存デッキ対魔法）
// 各行動後の保存・復元は別途テストで検証し、ここでは完走・勝敗・
// 終了状態の保存往復を確認する。
import { createDevProfile, runAiBattles } from '../src/dev/dev-core.js';
import { MAGIC_CARDS, MAGIC_LIMITED_CARDS } from '../src/data/cards.js';
const p = createDevProfile('rich');
const magicDeck = [...MAGIC_CARDS, ...MAGIC_LIMITED_CARDS]
  .slice(0, 25).map(c => c.cardId);
const magicDeck2 = [...MAGIC_CARDS, ...MAGIC_LIMITED_CARDS]
  .slice(13, 38).map(c => c.cardId);
const t0 = Date.now();
const a = runAiBattles(p, 'lost-paper-soldier', 500,
  { seed: 17000, leaderId: 'magic-girl', enemyLeaderId: 'magic-girl',
    deck: magicDeck, enemyDeck: magicDeck2 });
const b = runAiBattles(p, 'forgotten-doll-girl', 500,
  { seed: 18000, leaderId: 'magic-girl', deck: magicDeck });
console.log(JSON.stringify({
  magicVsMagic: { count: a.count, playerWins: a.playerWins,
    enemyWins: a.enemyWins, draws: a.draws, avgTurns: a.avgTurns },
  magicVsToyFinalBoss: { count: b.count, playerWins: b.playerWins,
    enemyWins: b.enemyWins, draws: b.draws, avgTurns: b.avgTurns },
  total: a.count + b.count, ms: Date.now() - t0 }, null, 2));
