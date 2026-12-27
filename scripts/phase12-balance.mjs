// Phase 12 AI/バランス簡易実測（判断材料用。数値変更はしない）
// - 新規12種入りデッキ vs 既存無属性デッキを先後入れ替えで対戦
// - 既存デッキ同士（対照）も同シードで測定
// 使い方: node scripts/phase12-balance.mjs [gamesPerSide]
import { createBattle } from '../src/engine/engine.js';
import { chooseAction } from '../src/ai/rule-agent.js';
import { NEUTRAL_LIMITED_CARD_IDS } from '../src/data/cards.js';

const gamesPerSide = Number(process.argv[2] ?? 60);
const newDeck = [...NEUTRAL_LIMITED_CARD_IDS,
  'neu_u01', 'neu_u01', 'neu_u02', 'neu_u02', 'neu_u03', 'neu_u03',
  'neu_u05', 'neu_u05', 'neu_u07', 'neu_u07', 'neu_s01', 'neu_s01',
  'neu_s02'];
const baseDeck = [];
for (const id of ['neu_u01', 'neu_u02', 'neu_u03', 'neu_u04', 'neu_u05',
  'neu_u06', 'neu_u07', 'neu_s01', 'neu_s02', 'neu_s03'])
  baseDeck.push(id, id);
baseDeck.push('neu_u10', 'neu_u11', 'neu_s04', 'neu_s05', 'neu_s07');
const enemyDeck = baseDeck.slice(0, 20);

function playGame(seed, deck0, deck1) {
  const b = createBattle({ seed, decks: [deck0, deck1] });
  let steps = 0;
  const played = new Set();
  while (b.phase !== 'finished' && steps < 800) {
    const side = b.current;
    const action = chooseAction(b.observation(side), b.legalActions(side));
    if (action.type === 'play')
      played.add(b.hand[side][action.handIndex]);
    b.apply(action);
    steps += 1;
  }
  return { winner: b.winner, steps, played };
}

function series(name, deckA, deckB) {
  let aWins = 0, bWins = 0, draws = 0, totalSteps = 0;
  const playedNew = {};
  for (let i = 0; i < gamesPerSide; i++) {
    for (const swap of [false, true]) {
      const r = playGame(12000 + i, swap ? deckB : deckA,
        swap ? deckA.slice(0, 20) : deckB.slice(0, 20));
      totalSteps += r.steps;
      const aWon = swap ? r.winner === 1 : r.winner === 0;
      const bWon = swap ? r.winner === 0 : r.winner === 1;
      if (aWon) aWins++;
      else if (bWon) bWins++;
      else draws++;
      for (const id of r.played)
        if (NEUTRAL_LIMITED_CARD_IDS.includes(id))
          playedNew[id] = (playedNew[id] ?? 0) + 1;
    }
  }
  const n = gamesPerSide * 2;
  console.log(`${name}: A ${aWins}勝 / B ${bWins}勝 / 引分 ${draws}` +
    `（${n}戦、A勝率 ${(aWins / n * 100).toFixed(1)}%、` +
    `平均手数 ${(totalSteps / n).toFixed(1)}）`);
  return playedNew;
}

const t0 = Date.now();
const played = series('新規12種入り vs 既存無属性', newDeck, baseDeck);
series('既存無属性 vs 既存無属性（対照）', baseDeck, baseDeck);
console.log('新規カード使用回数（両陣営合計・使用した戦闘数）:',
  JSON.stringify(played));
console.log(`所要時間 ${((Date.now() - t0) / 1000).toFixed(1)}秒`);
