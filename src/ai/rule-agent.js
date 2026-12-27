// ルールAI（敵・プレイヤー両用）。入力は observation（自分の手札＋公開情報）と合法手のみ。
// 相手の非公開手札・山札順には触れない。style で重みを変える（既定 balanced）。
//   balanced / defensive（防御重視） / aggro・aggressive（速攻重視） / combo（展開・再利用重視）
import { getCard, CARD_MAP, MOONSHADOW_SYSTEM } from '../data/cards.js';
import { resolveCard } from '../data/growth.js';
import { ENEMY_MAP, ENEMY_TACTICS } from '../data/enemies.js';
// 観測に含まれるカードLvスナップショットで解決する（相手手札は含まない）
const cardFor = (cardId, levels, level = null) => resolveCard(cardId, level ?? levels?.[cardId] ?? 1);

const STYLES = {
  balanced:  { face: 1.0, removal: 1.0, guard: 1.0, summon: 1.0, spell: 1.0, heal: 1.0, draw: 1.0, resurrect: 1.0, token: 1.0, preserve: 1.0 },
  defensive: { face: 0.55, removal: 1.25, guard: 1.8, summon: 1.0, spell: 1.0, heal: 1.6, draw: 0.9, resurrect: 1.1, token: 0.9, preserve: 1.3 },
  aggro:     { face: 1.7, removal: 0.8, guard: 0.5, summon: 1.15, spell: 0.9, heal: 0.4, draw: 0.8, resurrect: 0.9, token: 1.1, preserve: 0.6 },
  aggressive:{ face: 1.7, removal: 0.8, guard: 0.5, summon: 1.15, spell: 0.9, heal: 0.4, draw: 0.8, resurrect: 0.9, token: 1.1, preserve: 0.6 },
  combo:     { face: 0.8, removal: 0.95, guard: 0.9, summon: 1.1, spell: 1.15, heal: 0.8, draw: 1.25, resurrect: 1.7, token: 1.45, preserve: 1.1 },
};
STYLES.basic = STYLES.balanced;
STYLES.defense = STYLES.defensive;
STYLES.swarm = { ...STYLES.combo, token: 1.8, summon: 1.25 };
STYLES.adaptive = { ...STYLES.balanced, removal: 1.15, resurrect: 1.3, guard: 1.15 };
export const AI_STYLES = Object.keys(STYLES);
function weights(style) { return STYLES[style] ?? STYLES.balanced; }

function unitValue(u) {
  return u.atk * 1.6 + u.hp * 1.1 +
    (u.keywords?.includes('guard') ? 1.2 : 0) +
    (u.keywords?.includes('rush') ? 0.8 : 0) +
    (u.keywords?.includes('guardPierce') ? 1.0 : 0) +
    (u.keywords?.includes('lifesteal') ? 0.9 : 0);
}
function cardUnitValue(card) {
  return unitValue({ atk: card.atk ?? 0, hp: card.hp ?? 0, keywords: card.keywords });
}
// 破壊時に生まれるトークンの価値（除去判断で差し引く／自ユニット価値に足す）
function deathSummonValue(card, levels) {
  let v = 0;
  for (const e of card.effects ?? [])
    if (e.trigger === 'onDeath' && e.effect === 'summonToken')
      v += e.value * cardUnitValue(getCard(e.tokenId)) * 0.8;
  return v;
}
function boardValue(board) { return board.reduce((a, u) => a + unitValue(u), 0); }

export function scoreAction(obs, action, style = 'balanced') {
  const w = weights(style);
  const self = obs.self, opp = obs.opponent;
  const selfLevels = obs.cardLevels?.[obs.side ?? 0] ?? {};
  const oppLevels = obs.cardLevels?.[1 - (obs.side ?? 0)] ?? {};
  const space = Math.max(0, 5 - self.board.length);
  const bossBuffReserved = (obs.announcements ?? []).some(a => a.kind === 'boss-buff-reserved');
  if (action.type === 'mulligan') return -(action.indices?.length ?? 0);
  if (action.type === 'chooseHand') {
    if (obs.pendingChoice?.kind === 'reduceHandSpell') {
      // 禁書の欠片: 軽減対象スペル選択。高コスト・使用予定のスペルを優先。
      const cardId = self.hand[action.handIndex];
      if (!cardId) return -99;
      const card = cardFor(cardId, selfLevels,
        self.handLevels?.[action.handIndex] ?? null);
      const cost = self.handCosts?.[action.handIndex] ?? card.cost;
      let v = cost * 1.2;
      if (card.rarity === 'UR') v += 2.5;
      else if (card.rarity === 'SR') v += 1.4;
      if (cost - 1 <= self.mana) v += 1.6; // 軽減で今使えるようになる
      return v;
    }
    // 星屑の羅針盤: 山札の底へ戻す1枚の選択。残す価値が低いカードほど
    // 高スコア（高コストで今使えない・重複・低レアリティを優先して戻す）。
    const cardId = self.hand[action.handIndex];
    if (!cardId) return -99;
    const card = cardFor(cardId, selfLevels,
      self.handLevels?.[action.handIndex] ?? null);
    const cost = self.handCosts?.[action.handIndex] ?? card.cost;
    const duplicates = self.hand.filter(id => id === cardId).length - 1;
    let keep = card.kind === 'unit'
      ? cardUnitValue(card) : 2.2 + cost * 0.5;
    if (card.rarity === 'UR') keep += 2.5;
    else if (card.rarity === 'SR') keep += 1.4;
    if (cost <= self.mana) keep += 1.6; // 今使えるカードは残す
    else keep -= (cost - self.mana) * 0.7;
    keep -= duplicates * 0.9;
    return -keep;
  }
  if (action.type === 'endTurn') return 0;
  if (action.type === 'leaderSkill') {
    if (action.skillId !== undefined) {
      // Phase 55 ロゼリア4種選択式の評価
      const dn = obs.dayNight;
      const held = dn?.bloodCrystal?.[obs.side ?? 0] ?? 0;
      if (action.skillId === 'blood-price') {
        if (self.hp <= 1) return -100;
        if (self.hand.length >= (self.maxHand ?? 8)) return -2;
        return 2.0 * w.draw - 0.55 + (held <= 1 ? 0.35 : 0);
      }
      if (action.skillId === 'day-night-boundary') {
        if (!dn) return -5;
        const next = dn.phase === 'day' ? 'night' : 'day';
        let delta = 0;
        for (const [board, sign] of [[self.board, 1], [opp.board, -1]])
          for (const u of board) {
            const c = cardFor(u.cardId, sign > 0 ? selfLevels : oppLevels,
              u.level ?? 1);
            if (!c.dualForm) continue;
            delta += sign * ((c.dualForm[next].atk - c.dualForm[dn.phase].atk) * 1.6 +
              (c.dualForm[next].hp - c.dualForm[dn.phase].hp) * 1.1);
          }
        // 夜の吸血付与・昼の防壁等、条件キーワードの差も概算
        return delta * 0.55 - 0.25;
      }
      if (action.skillId === 'crimson-blessing') {
        const u = self.board.find(x => x.uid === action.target?.uid);
        if (!u) return -5;
        let v = 1.9 + u.atk * 0.22;
        if (!u.keywords.includes('lifesteal')) v += 1.1 * w.heal;
        if (!u.canAttack && u.atk > 0 && opp.board.length) v += 1.2;
        if (self.hp <= self.maxHp - u.atk) v += 0.5 * w.heal;
        return v;
      }
      if (action.skillId === 'blood-crystal-release') {
        const u = opp.board.find(x => x.uid === action.target?.uid);
        if (!u || held <= 0) return -5;
        return (u.hp <= held ? unitValue(u) * 0.8 : held * 0.55) * w.removal
          - held * 0.3;
      }
      return -5;
    }
    if (action.target?.circleId !== undefined) {
      // 魔法陣展開: 盤面・手札・HPから選択（上書きは控えめに評価）
      const spells = self.hand.filter(id =>
        cardFor(id, selfLevels).kind === 'spell').length;
      const circles = self.magic?.circles ?? [];
      let v = 2.2;
      if (action.target.circleId === 'flame') v += spells * 0.55;
      else if (action.target.circleId === 'knowledge') v += spells * 0.7;
      else if (action.target.circleId === 'amplification') v += spells * 0.45;
      else if (action.target.circleId === 'healing')
        v += self.hp <= self.maxHp - 6 ? 2.4 : self.hp < self.maxHp ? 0.8 : -1.5;
      // Phase 43: 同種再設置はLvリセットのため回避。満杯時の入替は
      // 置き換える魔法陣のLvが高いほど損として評価する。
      const same = circles.find(c => c.circleId === action.target.circleId);
      if (same) v -= 1.5 + same.level * 1.2;
      else if (action.target.replaceIndex !== null &&
               action.target.replaceIndex !== undefined)
        v -= (circles[action.target.replaceIndex]?.level ?? 1) * 1.1;
      return v * w.spell;
    }
    if (action.target?.graveyardUid !== undefined) {
      const inst = (self.graveyardInstances ?? []).find(g => g.uid === action.target.graveyardUid);
      if (!inst) return -5;
      return (2 + cardUnitValue(cardFor(inst.cardId, selfLevels, inst.level ?? 1)) * 0.8) * w.resurrect;
    }
    if (obs.leaderActive?.effect === 'endlessNight') {
      // Phase 54「終わらない夜」: 夜化＋敵全体2ダメージ＋自HP2回復。
      // 盤面除去・リーサル・回復・夜化の変身差分で評価する。
      const amount = obs.leaderActive.value ?? 2;
      let v = 1.2;
      if (opp.hp <= amount) v += 100;
      else v += amount * 0.9 * w.face;
      for (const u of opp.board)
        v += (u.hp <= amount ? unitValue(u) * 0.75 : amount * 0.55) * w.removal;
      v += (self.hp <= self.maxHp - amount ? 1.6
        : self.hp < self.maxHp ? 0.5 : -0.4) * w.heal;
      const dn = obs.dayNight;
      if (dn && dn.phase === 'day') {
        let delta = 0;
        for (const [board, sign] of [[self.board, 1], [opp.board, -1]])
          for (const u of board) {
            const c = cardFor(u.cardId, sign > 0 ? selfLevels : oppLevels,
              u.level ?? 1);
            if (!c.dualForm) continue;
            delta += sign * ((c.dualForm.night.atk - c.dualForm.day.atk) * 1.6 +
              (c.dualForm.night.hp - c.dualForm.day.hp) * 1.1);
          }
        v += delta * 0.55;
      }
      return v - (obs.leaderActive.bloodCrystalCost ?? 0) * 0.35;
    }
    if (obs.leaderActive?.effect === 'toggleDayNightDraw') {
      // Phase 48 血晶消費で昼夜切替+ドロー。変身差分で評価する。
      const dn = obs.dayNight;
      if (!dn) return -5;
      const next = dn.phase === 'day' ? 'night' : 'day';
      let delta = 0;
      for (const [board, sign] of [[self.board, 1], [opp.board, -1]])
        for (const u of board) {
          const c = cardFor(u.cardId, sign > 0 ? selfLevels : oppLevels,
            u.level ?? 1);
          if (!c.dualForm) continue;
          delta += sign * ((c.dualForm[next].atk - c.dualForm[dn.phase].atk) * 1.6 +
            (c.dualForm[next].hp - c.dualForm[dn.phase].hp) * 1.1);
        }
      return 2.2 * w.draw + delta * 0.55 -
        (obs.leaderActive.bloodCrystalCost ?? 0) * 0.45;
    }
    if (self.hand.length >= (self.maxHand ?? 8)) return -5;
    return 2.2 * w.draw;
  }
  if (action.type === 'play') {
    const cardId = self.hand[action.handIndex];
    if (!cardId) return -99;
    const card = cardFor(cardId, selfLevels, self.handLevels?.[action.handIndex] ?? null);
    const cost = self.handCosts?.[action.handIndex] ?? card.cost;
    let s = 1 + cost * 0.4;
    if (card.kind === 'unit') {
      s += (cardUnitValue(card) + deathSummonValue(card, selfLevels)) * 0.55 * w.summon;
      if (card.keywords.includes('guard')) {
        s += (self.hp <= 10 ? 2 * w.guard : (w.guard - 1) * 0.8); // balancedはPhase01.1評価を維持
        if (bossBuffReserved) s += 0.8 * w.guard;
      }
      if (card.keywords.includes('rush')) {
        const guards = opp.board.filter(u => u.keywords.includes('guard'));
        const canFace = !guards.length || card.keywords.includes('guardPierce');
        if (canFace && card.atk >= opp.hp) s += 100;
        else if (canFace) s += card.atk * 0.9 * w.face;
      }
      if (card.keywords.includes('guardPierce')) s += 1.2 * w.face;
      // 登場時全体+1（鼓笛隊／旅の魔法使い）は盤面が広いほど価値が高い
      // 玩具職人は味方2体以上（召喚後3体）でターン終了トークンが確定する
      if (card.cardId === 'toy_u05')
        s += (self.board.length >= 2 ? 2.4 : self.board.length === 1 ? 0.8 : 0.2) * w.token;
      if (card.cardId === 'toy_u06')
        s += Math.min(2, self.board.length) * 0.7 * w.summon; // 破壊反応の伸びしろ
      if (card.cardId === 'toy_u07') {
        const kingFx = card.effects.find(e => e.effect === 'buffByDestroyed');
        const bonus = Math.min(kingFx?.value2 ?? 5, Math.floor((self.destroyedCount ?? 0) / (kingFx?.value ?? 2)));
        s += bonus * 1.4 * w.summon;
      }
    }
    for (const e of card.effects) {
      if (e.trigger === 'onDeath' || e.trigger === 'onAllyDeath' || e.trigger === 'onTurnEnd') continue;
      if (e.effect === 'draw') s += (2.4 * e.value - (self.hand.length >= 7 ? 2 : 0)) * w.draw;
      if (e.effect === 'healLeader')
        s += (self.hp <= self.maxHp - e.value ? 2.6 : self.hp < self.maxHp ? 0.6 : -3) * w.heal;
      if (e.effect === 'summonToken') {
        const made = Math.min(e.value, space - (card.kind === 'unit' ? 1 : 0));
        s += made <= 0 ? -2.5
          : made * cardUnitValue(getCard(e.tokenId)) * 0.75 * w.token;
      }
      if (e.effect === 'resurrect') {
        if (e.choice) {
          if (!action.target?.graveyardUid) s -= 3; // 対象なし不発は温存
          else {
            const inst = (self.graveyardInstances ?? [])
              .find(g => g.uid === action.target.graveyardUid);
            s += inst ? (1.5 + cardUnitValue(cardFor(inst.cardId, selfLevels, inst.level ?? 1)) * 0.8) * w.resurrect : -3;
          }
        } else {
          const eligible = (self.graveyardInstances ?? [])
            .filter(g => { const c = cardFor(g.cardId, selfLevels, g.level ?? 1);
              return c.kind === 'unit' && !c.token && c.cost <= e.maxCost; })
            .slice(0, Math.min(e.value, space));
          s += eligible.length === 0 ? -3
            : eligible.reduce((a, g) => a + 1 + cardUnitValue(cardFor(g.cardId, selfLevels, g.level ?? 1)) * 0.7, 0) * w.resurrect;
        }
      }
      if (e.effect === 'damage' && e.target === 'allEnemyUnits') {
        s += opp.board.reduce((a, u) => a + (u.hp <= e.value
          ? unitValue(u) - deathSummonValue(cardFor(u.cardId, oppLevels, u.level ?? 1), oppLevels) * 0.5 : e.value * 0.8), 0) * w.removal;
      }
      if (e.effect === 'damage' && action.target?.uid !== undefined) {
        const t = opp.board.find(u => u.uid === action.target.uid);
        if (t) s += (t.hp <= e.value
          ? unitValue(t) + 1 - deathSummonValue(cardFor(t.cardId, oppLevels, t.level ?? 1), oppLevels) * 0.5
          : e.value * 0.7) * w.removal;
      }
      if (e.effect === 'buff' && action.target?.uid !== undefined) {
        const t = self.board.find(u => u.uid === action.target.uid);
        if (t) s += (3 + (t.canAttack ? 1.5 : 0)) * w.spell;
      }
      if (e.effect === 'buffAtk') s += self.board.length * 1.3 * w.summon;
      if (e.effect === 'bounce' && action.target?.uid !== undefined) {
        const t = opp.board.find(u => u.uid === action.target.uid);
        // トークンは消滅するので戻し価値が高い
        if (t) s += unitValue(t) * (t.token ? 1.0 : 0.75) * w.removal;
      }
      // Beta 0.2 新規能力の評価
      if (e.effect === 'destroyUnit' && action.target?.uid !== undefined) {
        const t = opp.board.find(u => u.uid === action.target.uid);
        if (t) s += (unitValue(t) + 1.5 -
          deathSummonValue(cardFor(t.cardId, oppLevels, t.level ?? 1), oppLevels) * 0.5) * w.removal;
      }
      if (e.effect === 'destroyBothAndDraw' && action.target?.targets) {
        const ally = self.board.find(u => u.uid === action.target.targets[0]?.uid);
        const foe = opp.board.find(u => u.uid === action.target.targets[1]?.uid);
        if (ally && foe) s += (unitValue(foe) + 1.5 - unitValue(ally) * 0.85 +
          e.value * 2.2) * w.removal;
      }
      if (e.effect === 'fillBoardWithTokens') {
        const destroyed = self.destroyedCount ?? 0;
        if (destroyed >= e.value) {
          const made = Math.max(0, space - 1);
          s += (made * 2.6 + (self.board.length + 1 + made) * 1.1) * w.token;
        } else s -= 2.5; // 条件未達は温存
      }
      if (e.effect === 'destroyedTierAwaken') {
        const destroyed = self.destroyedCount ?? 0;
        const tier = [...(e.tiers ?? [])].filter(t => destroyed >= t.min)
          .sort((a, b) => b.min - a.min)[0];
        if (tier) {
          s += opp.board.reduce((a, u) => a + unitValue(u), 0) * 0.8 * w.removal;
          if (tier.atk) s += tier.atk * 0.55 * w.face;
          if (tier.grantKeyword === 'rush' && (tier.atk ?? card.atk) >= opp.hp)
            s += 100;
        } else s -= 1.5;
      }
      if (e.effect === 'tieredEnemyBlast') {
        const destroyed = self.destroyedCount ?? 0;
        const tier = [...(e.tiers ?? [])].filter(t => destroyed >= t.min)
          .sort((a, b) => b.min - a.min)[0];
        if (tier) {
          s += opp.board.reduce((a, u) => a + (u.hp <= tier.damage
            ? unitValue(u) : tier.damage * 0.8), 0) * w.removal;
          if (tier.aura && !(self.leaderAuras ?? []).some(a => a.id === tier.aura.id))
            s += 3.0 * w.face;
        }
      }
      if (e.trigger === 'static' && e.effect === 'grantKeyword')
        s += self.board.length * 0.9 * w.summon;
      if (e.trigger === 'onAttackLeader')
        s += 1.6 * w.removal;
      if (e.effect === 'destroyBoth' && action.target?.targets) {
        const ally = self.board.find(u => u.uid === action.target.targets[0]?.uid);
        const foe = opp.board.find(u => u.uid === action.target.targets[1]?.uid);
        if (ally && foe) s += (unitValue(foe) + 1.5 - unitValue(ally) * 0.85 +
          deathSummonValue(card, selfLevels)) * w.removal;
      }
      if (e.effect === 'destroyAllyAndDraw' && action.target?.uid !== undefined) {
        const ally = self.board.find(u => u.uid === action.target.uid);
        if (ally) s += (e.value * 2.2 - unitValue(ally) * 0.8) * w.draw;
      }
      if (e.effect === 'transform' && action.target?.uid !== undefined) {
        const foe = opp.board.find(u => u.uid === action.target.uid);
        const ally = self.board.find(u => u.uid === action.target.uid);
        const guardValue = cardUnitValue(getCard('toy_t04'));
        if (foe) s += (unitValue(foe) - guardValue + 1.5) * w.removal;
        else if (ally) s += (guardValue - unitValue(ally)) * 0.8 * w.summon;
      }
      if (e.effect === 'fuseDolls')
        s += (cardUnitValue(getCard('toy_t03')) - 2 * cardUnitValue(getCard('toy_t01')) + 1.8) * w.token;
      if (e.effect === 'generateCard') s += 1.9 * e.value * w.token;
      if (e.effect === 'grantLeaderAura') {
        // Phase 08: 登場時点で5体以上の場合のみ付与。本体不在でも続く。
        // Phase 10 終幕（drawOnFirstDeckDeath）は無条件付与。
        // 既に付与済みなら重複しない分だけ低く評価する。
        const already = (self.leaderAuras ?? []).some(a => a.id === e.auraId);
        const destroyed = self.destroyedCount ?? 0;
        if (e.auraKind === 'drawOnFirstDeckDeath')
          s += (already ? 0.2 : 3.0) * w.draw;
        else if (e.auraKind === 'drawIfHandLowAtTurnStart')
          s += (already ? 0.2 : 2.7) * w.draw;
        else if (e.auraKind === 'generateCardAtTurnStart')
          s += (already ? 0.2 : 3.4) * w.token;
        else if (e.auraKind === 'consumeMagicBlastAtTurnEnd')
          s += (already ? 0.2 : self.magic?.power !== null &&
            self.magic?.power !== undefined ? 3.6 : -1) * w.face;
        else
          s += (already ? 0.2 : destroyed >= 5 ? 3.2 : 0) * w.token; // 5体未満登場では付与されない
      }
      if (e.effect === 'generateRandom') s += 1.7 * e.value * w.draw;
      if (e.effect === 'returnGraveyardToHand') {
        const inst = (self.graveyardInstances ?? []).find(g => g.uid === action.target?.graveyardUid);
        s += inst ? (1 + cardUnitValue(cardFor(inst.cardId, selfLevels, inst.level ?? 1)) * 0.55) * w.resurrect : -2;
      }
      if (e.effect === 'returnGraveyardToDeck') {
        const grave = (self.graveyardInstances ?? []).filter(g => !g.generated).length;
        const deckLow = self.deckCount <= 5 ? 2.2 : self.deckCount <= 10 ? 1.0 : 0.25;
        s += Math.min(e.value, grave) * deckLow * w.draw;
        if (!grave) s -= 3;
      }
      if (e.effect === 'healUnit' && action.target?.uid !== undefined) {
        const t = self.board.find(u => u.uid === action.target.uid);
        if (t) s += Math.min(e.value, t.maxHp - t.hp) * 1.1 * w.heal;
      }
      if (e.effect === 'summonByDestroyed') {
        const made = Math.min(e.value2, Math.floor((self.destroyedCount ?? 0) / e.value), space);
        s += made <= 0 ? -3 : made * 1.9 * w.token;
      }
      // Phase 12 無属性限定12種の評価
      if (e.effect === 'drawThenBottom')
        s += (e.value * 2.3 - 1.1 -
          (self.hand.length >= 7 ? 1.6 : 0)) * w.draw;
      if (e.effect === 'damageDrawIfDestroyed' && action.target?.uid !== undefined) {
        const t = opp.board.find(u => u.uid === action.target.uid);
        if (t) s += ((t.hp <= e.value
          ? unitValue(t) + 1 + e.value2 * 2.2 -
            deathSummonValue(cardFor(t.cardId, oppLevels, t.level ?? 1), oppLevels) * 0.5
          : e.value * 0.7) * w.removal);
      }
      if (e.effect === 'summonCopy')
        s += (space >= 2 ? cardUnitValue(card) * 0.85 : -2.5) * w.summon;
      if (e.effect === 'modifyStats' && action.target?.uid !== undefined) {
        const ally = self.board.find(u => u.uid === action.target.uid);
        const foe = opp.board.find(u => u.uid === action.target.uid);
        if (ally) {
          // 味方: 攻撃力+2と引き換えにHP-2。HPが残る・攻撃できる個体ほど得
          s += ally.hp <= -e.value2
            ? -unitValue(ally) * 0.7
            : (e.value * 1.25 - 1.5 + (ally.canAttack ? 1.1 : 0)) * w.spell;
        } else if (foe) {
          // 敵: HP2以下なら確定破壊として高評価、それ以外は攻撃力を
          // 上げてしまうため低評価（使い分け）
          s += foe.hp <= -e.value2
            ? (unitValue(foe) + 1.5 -
               deathSummonValue(cardFor(foe.cardId, oppLevels, foe.level ?? 1), oppLevels) * 0.5) * w.removal
            : -1.8 * w.removal;
        } else s -= 1.0; // 対象なし不発
      }
      if (e.effect === 'drawUpTo') {
        const draws = Math.max(0, e.value - (self.hand.length - 1));
        s += (draws === 0 ? -3.2 : draws * 2.05) * w.draw;
      }
      if (e.effect === 'destroyAllUnits') {
        const selfVal = self.board.reduce((a, u) => a + unitValue(u), 0);
        const oppVal = opp.board.reduce((a, u) => a + unitValue(u), 0);
        s += (!self.board.length && !opp.board.length)
          ? -4
          : (oppVal * 0.92 - selfVal * 0.86 +
             (opp.board.length - self.board.length) * 0.7) * w.removal;
      }
      if (e.effect === 'swapBoards') {
        const selfVal = self.board.reduce((a, u) => a + unitValue(u), 0);
        const oppVal = opp.board.reduce((a, u) => a + unitValue(u), 0);
        const rushReady = opp.board.filter(u =>
          !u.attacked && u.keywords.includes('rush'))
          .reduce((a, u) => a + u.atk * 0.8, 0);
        s += (!self.board.length && !opp.board.length)
          ? -4
          : ((oppVal - selfVal) * 0.92 + rushReady +
             (opp.board.length - self.board.length) * 0.5) * w.removal;
      }
      if (e.effect === 'draw' && e.condition === 'allyCount>=3' && self.board.length < 3) s -= 4;
    }
    // ターン終了・スペル連携・累計破壊の将来価値
    for (const e of card.effects) {
      if (e.trigger === 'onSpellPlay') s += 1.3 * w.spell;
      if (e.trigger === 'onTurnEnd' && e.condition === 'destroyedCount>=5')
        s += ((self.destroyedCount ?? 0) >= 5 ? 2.2 : (self.destroyedCount ?? 0) >= 3 ? 0.9 : 0.3) * w.token;
      if (e.trigger === 'onTurnEnd' && e.condition === 'handCount<=2') s += 1.1 * w.draw;
      if (e.trigger === 'onDeath' && e.effect === 'draw') s += 1.2 * w.draw;
      if (e.trigger === 'onDeath' && e.effect === 'damageLeader') s += 0.9 * w.face;
      if (e.trigger === 'onTurnEnd' && e.effect === 'healOtherAllies')
        s += Math.min(3, self.board.length) * 0.55 * w.heal;
      if (e.trigger === 'onTurnEnd' && e.effect === 'damageRandomEnemy')
        s += (opp.board.length ? 1.9 : 0.7) * w.removal;
      if (e.trigger === 'onTurnStart' && e.effect === 'buffSelf')
        s += 2.1 * w.summon; // 永劫の幼星の成長
    }
    // 魔法の国: 連鎖・詠唱・魔法陣の評価（既存ルールAIの拡張）
    {
      const chain = self.magic?.chain ?? 0;
      // Phase 22 世界法則「尽きない探求」: 自分のターン最初のスペルで連鎖+1
      const lawChainBonus = card.kind === 'spell' && obs.side === 0 &&
        obs.current === obs.side && obs.law === 'endless-quest' &&
        !self.magic?.firstSpellDone ? 1 : 0;
      const chainAfter = chain + (card.kind === 'spell' ? 1 : 0) +
        lawChainBonus;
      if (card.chantTurns) s += 1.6 * w.spell; // 詠唱は早めに開始
      for (const e of card.effects) {
        if (e.condition?.startsWith('chain>='))
          s += chain >= Number(e.condition.slice(7)) ? 1.8 : -1.2;
        if (e.condition === 'circleActive')
          s += self.magic?.circles?.length ? 1.4 : -0.8;
        if (e.condition === 'chantingActive')
          s += (self.magic?.chanting?.length ?? 0) ? 1.4 : -0.8;
        if (e.effect === 'damageEnemyAny' || e.effect === 'consumeChainDamage') {
          const amount = e.effect === 'consumeChainDamage' ? chainAfter
            : chainAfter >= (e.chainThreshold ?? 0) ? e.value2 : e.value;
          if (action.target?.kind === 'leader')
            s += amount >= opp.hp ? 100 : amount * 0.85 * w.face;
          else {
            const t = opp.board.find(u => u.uid === action.target?.uid);
            if (t) s += (t.hp <= amount ? unitValue(t) + 1
              : amount * 0.7) * w.removal;
          }
          if (e.effect === 'consumeChainDamage' && chainAfter < 2) s -= 2;
        }
        if (e.effect === 'drawChain')
          s += 2.4 * (chainAfter >= (e.chainThreshold ?? 0)
            ? e.value2 : e.value) * w.draw;
        // Phase 34 蓄積魔力消費カードの評価（魔力量・盤面で変動）
        if (e.effect === 'consumeMagicSequentialDamage') {
          const power = self.magic?.power;
          if (power === null || power === undefined || power <= 0 || !opp.board.length)
            s -= 3.5; // 不発・空振りは温存
          else {
            let remaining = power * (e.value ?? 1), gain = 0;
            for (const u of [...opp.board].sort((a, b) =>
              ((a.summonedTurn ?? 0) - (b.summonedTurn ?? 0)) || (a.uid - b.uid))) {
              if (remaining <= 0) break;
              const amount = Math.min(remaining, u.hp);
              remaining -= amount;
              gain += amount >= u.hp ? unitValue(u) + 1 : amount * 0.7;
            }
            s += gain * w.removal - power * 0.35; // 魔力消費の機会費用
          }
        }
        if (e.effect === 'consumeMagicBuffSelfHp') {
          const power = self.magic?.power;
          s += power === null || power === undefined ? -0.5
            : 0.8 + Math.min(power, 5) * 0.35 * w.guard;
        }
        if (e.effect === 'spendMagicBuffSelfRush') {
          const power = self.magic?.power;
          s += power !== null && power !== undefined && power >= (e.value ?? 0)
            ? (e.value2 ?? 0) * 0.9 * w.face + 1.6 * w.face : -0.4;
        }
        if (e.effect === 'gainMagicOrHeal')
          s += self.magic?.power !== null && self.magic?.power !== undefined
            ? 1.6 : (self.hp < self.maxHp ? 1.2 : -1.5);
        if (e.effect === 'buffAndGuard') s += 2.6 * w.guard;
        if (e.effect === 'reduceChant' || e.effect === 'reduceAllChants')
          s += (self.magic?.chanting?.length ?? 0) ? 2.2 : -2;
        if (e.effect === 'delayChantDraw') s += 2.8 * w.draw;
        if (e.effect === 'cancelEnemyChant') s += 3.2 * w.removal;
        if (e.effect === 'enhanceCircle' || e.effect === 'enhanceCircleMax' ||
            e.effect === 'enhanceCircleMaxAndRefill')
          s += self.magic?.circles?.some(c => c.level < 3) ? 2.4 : -1;
        if (e.effect === 'triggerAllChants')
          s += (self.magic?.chanting?.length ?? 0) * 2.6;
        if (e.effect === 'banishAllEnemy')
          s += opp.board.reduce((a, u) => a + unitValue(u), 0) * 0.8 * w.removal;
        if (e.effect === 'copyLastSpell') s += 1.8 * w.draw;
        if (e.effect === 'drawAndReduceHandSpell') s += 4.4 * w.draw;
        if (e.effect === 'swapAtkHp') {
          const t = opp.board.find(u => u.uid === action.target?.uid);
          if (t) s += Math.max(0, t.atk - t.hp) * 0.9 * w.removal;
        }
        if (e.effect === 'generateCard' && e.generateCardId === 'mgc_t01')
          s += e.value * 1.1 * w.spell;
        if (e.trigger === 'static') s += 1.5 * w.spell;
        if (e.trigger === 'onChant' && e.effect === 'damage')
          s += opp.board.length * e.value * 0.55 * w.removal;
        if (e.trigger === 'onChant' && e.effect === 'damageLeader')
          s += e.value * 0.7 * w.face;
        if (e.trigger === 'onChant' && e.effect === 'destroyRandomEnemyUnit')
          s += opp.board.length
            ? opp.board.reduce((a, u) => a + unitValue(u), 0) /
              opp.board.length * 0.9 * w.removal : 0.5;
        if (card.chantRepeat) s += 2.2 * w.spell; // Phase31 繰り返し詠唱
        if (e.trigger === 'onChant' && e.effect === 'healLeader')
          s += self.hp <= self.maxHp - e.value ? 2.2 * w.heal : -1;
      }
    }
    // Phase 48 月影の国: 昼夜・二重形態・自傷・吸血・血晶・夜累計の評価
    {
      const dn = obs.dayNight;
      const sideIdx = obs.side ?? 0;
      const phase = dn?.phase ?? 'day';
      if (card.dualForm) {
        const cur = card.dualForm[phase];
        const other = card.dualForm[phase === 'day' ? 'night' : 'day'];
        s += ((cur.atk - card.atk) * 1.6 + (cur.hp - card.hp) * 1.1) * 0.55;
        // 次の自然切替が近いほど変身後性能も織り込む
        if (dn && dn.roundsUntilSwitch <= 1)
          s += ((other.atk - cur.atk) * 1.6 + (other.hp - cur.hp) * 1.1) * 0.25;
        if (cur.keywords?.includes('lifesteal')) s += 0.9 * w.heal;
        if (cur.keywords?.includes('guard')) s += 0.8 * w.guard;
        if (cur.keywords?.includes('rush')) s += 0.8 * w.face;
      }
      for (const c of card.conditionalKeywords ?? [])
        s += c.phase === phase ? 0.9 : -0.3;
      if (card.playablePhase && card.playablePhase !== phase) s -= 100;
      for (const e of card.effects) {
        if ((e.condition === 'day' || e.condition === 'night') &&
            e.condition !== phase) s -= 1.6;
        if (e.effect === 'damageSelfLeader' || e.effect === 'selfHarmAndDraw') {
          const amount = e.value ?? 0;
          if (amount >= self.hp) s -= 1000; // 自傷敗北リスク
          else s -= amount * (self.hp <= 8 ? 1.5 : self.hp <= 14 ? 0.95 : 0.6);
          // 自傷で伸びる味方・血晶の見返り
          const growers = self.board.filter(u =>
            cardFor(u.cardId, selfLevels, u.level ?? 1).effects
              ?.some(fx => fx.trigger === 'onSelfHarm')).length;
          s += growers * 1.5;
          if (dn?.bloodCrystal?.[sideIdx] !== null &&
              dn?.bloodCrystal?.[sideIdx] !== undefined) s += 0.8;
          if (e.effect === 'selfHarmAndDraw') s += (e.value2 ?? 1) * 2.0 * w.draw;
        }
        if (e.trigger === 'onSelfHarm') s += 1.4;
        if (e.effect === 'setDayNight' || e.effect === 'toggleDayNight' ||
            e.effect === 'chooseDayNight') {
          const next = e.effect === 'setDayNight' ? e.extra
            : e.effect === 'chooseDayNight' ? action.target?.dayNight
            : phase === 'day' ? 'night' : 'day';
          if (next && next !== phase) {
            let delta = 0;
            for (const [board, sign, levels] of
                 [[self.board, 1, selfLevels], [opp.board, -1, oppLevels]])
              for (const u of board) {
                const c = cardFor(u.cardId, levels, u.level ?? 1);
                if (!c.dualForm) continue;
                delta += sign * ((c.dualForm[next].atk - c.dualForm[phase].atk) * 1.6 +
                  (c.dualForm[next].hp - c.dualForm[phase].hp) * 1.1);
              }
            s += delta * 0.55 + 0.6;
          } else s -= 0.8; // 同じ昼夜指定は切替にならない
        }
        if (e.effect === 'gainBloodCrystalOrHeal')
          s += dn?.bloodCrystal?.[sideIdx] !== null &&
            dn?.bloodCrystal?.[sideIdx] !== undefined
            ? 1.7 : (self.hp < self.maxHp ? 1.3 * w.heal : -1.2);
        if (e.effect === 'bloodCrystalBlast') {
          const held = dn?.bloodCrystal?.[sideIdx];
          const hits = held === null || held === undefined || held <= 0 ? 1 : held;
          s += opp.board.length
            ? Math.min(hits, opp.board.length + 2) * 1.7 * w.removal -
              (held > 0 ? held * 0.4 : 0)
            : -3.5;
        }
        if (e.effect === 'nightTurnBlast') {
          const amount = dn?.nightTurns?.[sideIdx] ?? 0;
          s += amount >= opp.hp ? 100
            : amount * (0.85 + opp.board.length * 0.45) * w.removal -
              (amount <= 1 ? 2.5 : 0);
        }
        if (e.effect === 'grantLeaderAura') s += 2.6; // 血の契約の将来価値
        if (e.effect === 'buffAndKeyword') s += 2.4;
        if (e.effect === 'summonCardCopy')
          s += (e.value ?? 1) * 2.2 * w.summon;
        if (e.effect === 'fillBoardKnightsBuffHeal')
          s += Math.max(0, 5 - self.board.length) * 2.6 * w.summon +
            self.board.length * 0.7 + 1.2 * w.heal;
        if (e.effect === 'moonGuardianSummon')
          s += phase === 'day' ? 4.2 * w.summon
            : (action.target?.targets?.length ?? 0) * 3.2 * w.removal;
        if (e.effect === 'destroyAllEnemyUnits')
          s += opp.board.reduce((a, u) => a + unitValue(u), 0) * 0.85 * w.removal;
        if (e.effect === 'healLeaderByPhase')
          s += (phase === 'night' ? e.value2 : e.value) * 0.55 * w.heal;
        if (e.effect === 'damageAllEnemyByPhase')
          s += opp.board.length * (phase === 'day' ? e.value2 : e.value) *
            0.55 * w.removal;
        if (e.effect === 'stopNaturalDayNight') s += 1.0;
      }
      if (card.selfHarmAtkBonus) {
        const count = dn?.selfHarmCount?.[sideIdx] ?? 0;
        s += count * card.selfHarmAtkBonus * 0.8 +
          (count >= (card.selfHarmRushThreshold ?? 99) ? 1.2 * w.face : 0);
      }
    }
    return s;
  }
  if (action.type === 'attack') {
    const atk = self.board.find(u => u.uid === action.uid);
    if (!atk) return -99;
    if (action.target.kind === 'leader') {
      if (atk.atk >= opp.hp) return 1000;
      const myBoard = boardValue(self.board), opBoard = boardValue(opp.board);
      let s = atk.atk * (myBoard >= opBoard ? 1.5 : 0.7) * w.face;
      const atkCard = cardFor(atk.cardId, selfLevels, atk.level ?? 1);
      for (const e of atkCard.effects ?? []) {
        if (e.trigger !== 'onAttackLeader' ||
            e.effect !== 'damageAllExceptSelf') continue;
        const gain = opp.board.reduce((a, u) => a +
          (u.hp <= e.value ? unitValue(u) : e.value * 0.7), 0);
        const loss = self.board.filter(u => u.uid !== atk.uid)
          .reduce((a, u) => a + (u.hp <= e.value ? unitValue(u) : e.value * 0.7), 0);
        s += (gain - loss) * w.removal;
      }
      if (atk.keywords?.includes('lifesteal'))
        s += Math.min(atk.atk, opp.hp, self.maxHp - self.hp) * 0.55 * w.heal;
      return s;
    }
    const def = opp.board.find(u => u.uid === action.target.uid);
    if (!def) return -99;
    const kills = atk.atk >= def.hp, dies = def.atk >= atk.hp;
    let s = kills
      ? (unitValue(def) + 1.5 - deathSummonValue(cardFor(def.cardId, oppLevels, def.level ?? 1), oppLevels) * 0.5) * w.removal
      : atk.atk * 0.8 * w.removal;
    if (dies) s -= (unitValue(atk) - deathSummonValue(cardFor(atk.cardId, selfLevels, atk.level ?? 1), selfLevels) * 0.6) *
      (kills ? 0.55 : 1.0) * w.preserve;
    if (def.keywords.includes('guard')) {
      // Phase 06.7 D案: 防壁突破評価。ダメージ進捗・阻害されている
      // 味方数・盤面満杯・膠着継続・破壊シナジーを反映し、自ユニット
      // 破壊だけで不適切と判定しない。無条件強制はしない。
      const blocked = self.board.filter(u => u.canAttack && !u.attacked).length;
      const stalemate = Math.min(5, obs.guardStalemate?.[obs.side ?? 0] ?? 0);
      const atkCard = cardFor(atk.cardId, selfLevels, atk.level ?? 1);
      let synergy = 0;
      if (dies) {
        if (atkCard.effects?.some(e => e.trigger === 'onDeath')) synergy += 1.2;
        if (self.board.some(u => u.uid !== atk.uid &&
            cardFor(u.cardId, selfLevels, u.level ?? 1).effects
              ?.some(e => e.trigger === 'onAllyDeath'))) synergy += 1.0;
        if (self.leader === 'doll-girl') synergy += 0.8; // 修理ゲージ
      }
      s += (1.2 + atk.atk * 1.35 + Math.max(0, blocked - 1) * 0.55 +
        (self.board.length >= 5 ? 1.6 : 0) + stalemate * 0.85 + synergy +
        (kills ? Math.max(0, blocked - 1) * 0.8 + 1.2 : 0)) * w.guard;
    }
    if (atk.keywords?.includes('lifesteal'))
      s += Math.min(atk.atk, def.hp, self.maxHp - self.hp) * 0.55 * w.heal;
    if (def.atk >= 3 && self.hp <= 12) s += 1.5 * w.guard;
    if (bossBuffReserved && kills) s += 0.8 * w.removal; // 強化前に処理
    return s;
  }
  return -1;
}

// 旧AI（Phase 04.1以前）: 1手ごとの貪欲スコアのみ。比較検証と
// プレイヤー側プロキシ（ルールAI同士シミュレーション）で使う。
export function chooseActionLegacy(obs, legalActions, style = 'balanced') {
  if (!legalActions.length) return null;
  let best = null, bestScore = -Infinity;
  for (const a of legalActions) {
    const s = scoreAction(obs, a, style);
    const tie = JSON.stringify(a);
    if (s > bestScore + 1e-9 || (Math.abs(s - bestScore) <= 1e-9 && tie < JSON.stringify(best))) {
      best = a; bestScore = s;
    }
  }
  return best;
}
export const RuleAgent = { name: 'rule', chooseAction, scoreAction, chooseActionLegacy };

// =====================================================================
// Phase 04.2 敵戦闘AI改善: 観測・合法手・評価関数・探索を分離する。
// - 入力は observation（自分の手札＋公開盤面・公開履歴）のみ。
//   相手の非公開手札・山札順序は参照しない（ドローは「未知のカード」
//   として手札枚数だけを数え、使用可能カードとしては扱わない）。
// - 自ターンの行動列を限定的に先読みし、行動後の盤面全体を評価する。
//   防壁への集中攻撃、スペル／強化／召喚と攻撃の順序、防壁突破後の
//   残り合法手の再計算、致死攻撃を探索で発見する。
// - 探索は観測から再構成した複製局面でのみ行い、実戦状態・本番乱数を
//   変更しない。時間・候補数・ノード数に上限を持ち、超過時はそれまでの
//   最善の合法手を返す。将来の Phase 06C 共通AI基盤へ接続できるよう、
//   buildSimState / simLegalActions / evaluateSim / searchBestAction を分離する。
// =====================================================================

const simCardCache = new Map();
const simCard = (cardId, level = 1) => {
  const key = `${cardId}:${level ?? 1}`;
  let c = simCardCache.get(key);
  if (!c) { c = resolveCard(cardId, level ?? 1); simCardCache.set(key, c); }
  return c;
};
// 探索用局面の複製（ユニットのみ深く複製し、手札・墓地の要素は不変として共有）
const cloneSim = (st) => ({
  ...st,
  hp: [...st.hp], maxHp: [...st.maxHp], hand: [...st.hand],
  deckCount: [...st.deckCount], fatigue: [...st.fatigue],
  board: st.board.map(b => b.map(u => ({ ...u, keywords: u.keywords }))),
  graveyard: st.graveyard.map(g => [...g]),
  destroyed: [...st.destroyed], destroyedDeck: [...st.destroyedDeck],
  gauge: [...st.gauge],
  leaderAuras: st.leaderAuras.map(a => a.map(x => ({ ...x }))),
  turnStats: st.turnStats.map(t => ({ ...t })),
  effectUses: st.effectUses.map(m => ({ ...m })),
  bossState: st.bossState ? { ...st.bossState } : null,
});

function tacticFor(obs, style, options = {}) {
  const enemyId = options.enemyId || obs.self?.leader;
  const base = ENEMY_TACTICS[enemyId] || null;
  const depthByKind = { normal: 2, elite: 3, midboss: 4, finalboss: 5 };
  const kind = ENEMY_MAP[enemyId]?.kind;
  return {
    enemyId: ENEMY_MAP[enemyId] ? enemyId : null,
    depth: options.depth ?? base?.depth ?? depthByKind[kind] ?? 2,
    nodeLimit: options.nodeLimit ?? base?.nodeLimit ?? 2500,
    timeMs: options.timeMs ?? base?.timeMs ?? 60,
    weights: (() => {
      const w = { ...weights(style), guardBreak: 1.0, fusion: 1.0,
        deathTrigger: 1.0, knight: 1.0, awakening: 1.0 };
      // 敵別戦術はスタイル重みへの倍率として適用する
      for (const [k, v] of Object.entries(base?.weights || {}))
        w[k] = (w[k] ?? 1) * v;
      return { ...w, ...(options.weights || {}) };
    })(),
  };
}

// observation → 探索用局面（sim座標: 0=自分, 1=相手）
export function buildSimState(obs) {
  const side = obs.side ?? 0;
  const mkBoard = (pub, idx) => (pub.board || []).map(u => ({
    uid: u.uid, cardId: u.cardId, level: u.level ?? 1,
    atk: u.atk, hp: u.hp, maxHp: u.maxHp ?? u.hp,
    // 基礎キーワード＋個体付与のみ保持し、常時付与は探索中に再計算する
    keywords: [...simCard(u.cardId, u.level ?? 1).keywords],
    grantedKeywords: [...(u.grantedKeywords || [])],
    attacked: !!u.attacked,
    summonedTurn: u.summonedTurn ?? null,
    controlChangedTurn: u.controlChangedTurn ?? null,
    canAttack: !!u.canAttack, canAttackLeader: !!u.canAttackLeader,
    token: !!u.token,
    deckOrigin: u.deckOrigin !== undefined ? !!u.deckOrigin : !u.token,
    // Phase 12 元所有者（sim座標）。墓地・手札戻しの帰属に使う
    ownerIdx: u.ownerSide === undefined ? idx : (u.ownerSide === side ? 0 : 1),
  }));
  const mkGrave = (pub) => (pub.graveyardInstances || []).map(g => ({
    uid: g.uid, cardId: g.cardId, level: g.level ?? 1, order: g.order ?? 0,
    generated: !!g.generated,
  }));
  const maxUid = Math.max(0,
    ...[...(obs.self.board || []), ...(obs.opponent.board || [])].map(u => u.uid || 0),
    ...[...(obs.self.graveyardInstances || []),
        ...(obs.opponent.graveyardInstances || [])].map(g => g.uid || 0));
  return {
    side, fusionSide: obs.fusionSide ?? null,
    law: obs.law ?? null, lawCounter: obs.lawCounter ?? 0,
    bossState: obs.bossState ? structuredClone(obs.bossState) : null,
    leaderIds: [obs.self.leader, obs.opponent.leader],
    leaderActive: obs.leaderActive ? { ...obs.leaderActive } : null,
    leaderActives: obs.leaderActives ? structuredClone(obs.leaderActives) : null,
    // Phase 54 リーダーパッシブ（sim座標 0=自分,1=相手。公開情報のみ）
    leaderPassives: [
      obs.leaderPassive ? { ...obs.leaderPassive } : null,
      obs.opponentLeaderPassive ? { ...obs.opponentLeaderPassive } : null],
    bloodThirstUsed: false, moonRuleUsed: false,
    twoBloodlinesUsed: (obs.turnStats?.[side]?.summons ?? 0) > 0,
    hp: [obs.self.hp, obs.opponent.hp],
    maxHp: [obs.self.maxHp, obs.opponent.maxHp],
    mana: obs.self.mana, maxMana: obs.self.maxMana,
    skillUsed: !!obs.self.skillUsed,
    hand: (obs.self.hand || []).map((cardId, i) => ({
      cardId, level: obs.self.handLevels?.[i] ?? 1,
      cost: obs.self.handCosts?.[i] ?? simCard(cardId, obs.self.handLevels?.[i] ?? 1).cost,
      unknown: false, generated: !!obs.self.handGenerated?.[i],
    })),
    turnStats: obs.turnStats
      ? [structuredClone(obs.turnStats[side]), structuredClone(obs.turnStats[1 - side])]
      : [{ summons: 0, spells: 0 }, { summons: 0, spells: 0 }],
    effectUses: [{}, {}],
    oppHandCount: obs.opponent.handCount ?? 0,
    maxHand: [obs.self.maxHand ?? 8, obs.opponent.maxHand ?? 8],
    deckCount: [obs.self.deckCount ?? 0, obs.opponent.deckCount ?? 0],
    fatigue: [obs.self.fatigue ?? 0, obs.opponent.fatigue ?? 0],
    board: [mkBoard(obs.self, 0), mkBoard(obs.opponent, 1)],
    graveyard: [mkGrave(obs.self), mkGrave(obs.opponent)],
    destroyed: [obs.self.destroyedCount ?? 0, obs.opponent.destroyedCount ?? 0],
    destroyedDeck: [obs.self.destroyedDeckCount ?? 0, obs.opponent.destroyedDeckCount ?? 0],
    gauge: [obs.self.gauge ?? 0, obs.opponent.gauge ?? 0],
    leaderAuras: [structuredClone(obs.self.leaderAuras ?? []),
      structuredClone(obs.opponent.leaderAuras ?? [])],
    tempBuffs: structuredClone(obs.runEffects?.tempBuffs || {}),
    stalemate: Math.min(5, obs.guardStalemate?.[side] ?? 0),
    playerTurns: obs.playerTurns ?? 0,
    // Phase 48 昼夜状態（sim座標: 0=自分,1=相手）
    dayNight: obs.dayNight ? {
      phase: obs.dayNight.phase,
      roundsUntilSwitch: obs.dayNight.roundsUntilSwitch,
      selfHarmCount: [obs.dayNight.selfHarmCount[side],
        obs.dayNight.selfHarmCount[1 - side]],
      nightTurns: [obs.dayNight.nightTurns[side],
        obs.dayNight.nightTurns[1 - side]],
      bloodCrystal: [obs.dayNight.bloodCrystal[side],
        obs.dayNight.bloodCrystal[1 - side]],
      bloodCrystalMax: obs.dayNight.bloodCrystalMax
        ? [obs.dayNight.bloodCrystalMax[side],
           obs.dayNight.bloodCrystalMax[1 - side]]
        : [MOONSHADOW_SYSTEM.bloodCrystal.max,
           MOONSHADOW_SYSTEM.bloodCrystal.max],
      bloodCrystalGained: obs.dayNight.bloodCrystalGained
        ? [obs.dayNight.bloodCrystalGained[side],
           obs.dayNight.bloodCrystalGained[1 - side]] : [0, 0],
      // 探索開始時点で夜なら今ターンの夜累計は計上済み
      nightCounted: obs.dayNight.phase === 'night',
    } : null,
    winner: null, ended: false, nextUid: maxUid + 1000, nextOrder: 10000,
  };
}
const actualSide = (st, idx) => idx === 0 ? st.side : 1 - st.side;
const isFusionIdx = (st, idx) =>
  st.fusionSide !== null && st.fusionSide !== undefined &&
  actualSide(st, idx) === st.fusionSide;
function simTempBuff(st, idx, cardId) {
  if (actualSide(st, idx) !== 0) return null; // 一時強化はプレイヤー側のみ
  return st.tempBuffs?.[cardId] ?? null;
}
function simMakeUnit(st, idx, cardId, { level = 1, token = false, uid = null, generated = false } = {}) {
  const card = simCard(cardId, token ? 1 : level);
  const tb = token ? null : simTempBuff(st, idx, cardId);
  let atk = card.atk + (tb ? tb.atk : 0);
  let hp = card.hp + (tb ? tb.hp : 0);
  if (card.dualForm) {
    const form = card.dualForm[st.dayNight?.phase ?? 'day'];
    atk = form.atk + (tb ? tb.atk : 0);
    hp = form.hp + (tb ? tb.hp : 0);
  }
  if (card.selfHarmAtkBonus)
    atk += card.selfHarmAtkBonus * (st.dayNight?.selfHarmCount?.[idx] ?? 0);
  return { uid: uid ?? st.nextUid++, cardId, level: token ? 1 : level,
    atk, hp, maxHp: hp, keywords: [...card.keywords], grantedKeywords: [],
    attacked: false,
    canAttack: ['rush', 'lifesteal'].some(kw => card.keywords.includes(kw) ||
      (card.conditionalKeywords ?? []).some(c => c.keyword === kw &&
        c.phase === (st.dayNight?.phase ?? 'day')) ||
      (card.dualForm?.[st.dayNight?.phase ?? 'day']?.keywords ?? [])
        .includes(kw)),
    canAttackLeader: card.keywords.includes('rush') ||
      (card.conditionalKeywords ?? []).some(c => c.keyword === 'rush' &&
        c.phase === (st.dayNight?.phase ?? 'day')) ||
      (card.dualForm?.[st.dayNight?.phase ?? 'day']?.keywords ?? [])
        .includes('rush'), token,
    deckOrigin: !token && !generated, generated: generated || token,
    summonedThisTurn: true, summonedTurn: null, controlChangedTurn: null,
    ownerIdx: idx };
}
function simEffectiveKeywords(st, idx, u) {
  const out = new Set(u.keywords ?? []);
  for (const k of u.grantedKeywords ?? []) out.add(k);
  const card = simCard(u.cardId, u.level);
  const phase = st.dayNight?.phase ?? 'day';
  for (const k of card.dualForm?.[phase]?.keywords ?? []) out.add(k);
  for (const c of card.conditionalKeywords ?? [])
    if (c.phase === phase) out.add(c.keyword);
  if (card.selfHarmRushThreshold &&
      (st.dayNight?.selfHarmCount?.[idx] ?? 0) >= card.selfHarmRushThreshold)
    out.add('rush');
  for (const ally of st.board[idx]) {
    if (ally.uid === u.uid) continue;
    for (const e of simCard(ally.cardId, ally.level).effects ?? [])
      if (e.trigger === 'static' && e.effect === 'grantKeyword' && e.keyword &&
          (!e.condition || simConditionMet(st, idx, e.condition)))
        out.add(e.keyword);
  }
  return out;
}
function simSetDayNight(st, next) {
  if (!st.dayNight || !['day', 'night'].includes(next) ||
      st.dayNight.phase === next) return;
  const prev = st.dayNight.phase;
  st.dayNight.phase = next;
  st.dayNight.roundsUntilSwitch = MOONSHADOW_SYSTEM.naturalSwitchRounds;
  for (let idx = 0; idx < 2; idx++)
    for (const u of st.board[idx]) {
      const card = simCard(u.cardId, u.level);
      if (!card.dualForm) continue;
      u.atk = Math.max(0, u.atk + card.dualForm[next].atk - card.dualForm[prev].atk);
      const dHp = card.dualForm[next].hp - card.dualForm[prev].hp;
      u.maxHp = Math.max(1, u.maxHp + dHp); u.hp += dHp;
    }
  // 夜累計: 自ターン中に一度でも夜になれば+1（同一ターン最大1回）
  if (next === 'night' && !st.dayNight.nightCounted) {
    st.dayNight.nightCounted = true;
    st.dayNight.nightTurns[0] += 1;
  }
  // 昼夜切替反応（月影を操る魔女のドロー等）。自陣→相手陣、盤面順。
  for (let idx = 0; idx < 2; idx++)
    for (const u of [...st.board[idx]]) {
      if (!st.board[idx].some(x => x.uid === u.uid) || u.hp <= 0) continue;
      for (const e of simCard(u.cardId, u.level).effects ?? [])
        if (e.trigger === 'onDayNightChange')
          simApplyEffect(st, idx, e, null, u);
    }
  simResolveDeaths(st);
}
function simGainBloodCrystal(st, idx, amount) {
  if (!st.dayNight || amount <= 0) return;
  const held = st.dayNight.bloodCrystal[idx];
  if (held === null || held === undefined) return;
  const max = st.dayNight.bloodCrystalMax?.[idx] ??
    MOONSHADOW_SYSTEM.bloodCrystal.max;
  const cap = MOONSHADOW_SYSTEM.bloodCrystal.gainPerTurnCap;
  const gained = Math.min(amount, Math.max(0, Math.min(max - held,
    cap - (st.dayNight.bloodCrystalGained?.[idx] ?? 0))));
  if (gained <= 0) return;
  st.dayNight.bloodCrystal[idx] += gained;
  if (st.dayNight.bloodCrystalGained)
    st.dayNight.bloodCrystalGained[idx] += gained;
}
function simSelfHarm(st, idx, amount) {
  st.hp[idx] -= amount;
  if (!st.dayNight) return;
  st.dayNight.selfHarmCount[idx] += 1;
  simGainBloodCrystal(st, idx, 1);
  for (const u of [...st.board[idx]]) {
    const card = simCard(u.cardId, u.level);
    if (card.selfHarmAtkBonus) u.atk += card.selfHarmAtkBonus;
    for (const e of card.effects ?? [])
      if (e.trigger === 'onSelfHarm') simApplyEffect(st, idx, e, null, u);
  }
  // リーダー付与（血の契約）反応: 原初の血契約／血禍の支配者
  for (const aura of [...(st.leaderAuras[idx] ?? [])]) {
    if (aura.kind === 'primalBloodContract') {
      st.hp[1 - idx] -= 1;
    } else if (aura.kind === 'bloodCalamity') {
      let remaining = amount;
      const targets = [...st.board[1 - idx]].filter(u => u.hp > 0);
      while (remaining > 0 && targets.some(u => u.hp > 0)) {
        const u = targets.find(x => x.hp > 0);
        const dealt = Math.min(remaining, u.hp);
        u.hp -= dealt; remaining -= dealt;
      }
      if (remaining > 0) st.hp[1 - idx] -= remaining;
    }
  }
  // Phase 54「血の渇望」: 1ターン1回、最もHPの低い敵へ1ダメージとして近似
  if (idx === 0 && !st.bloodThirstUsed &&
      st.leaderPassives?.[0]?.effect === 'roseliaAwakenedPassives') {
    const targets = st.board[1].filter(u => u.hp > 0)
      .sort((a, b) => a.hp - b.hp);
    if (targets.length) {
      st.bloodThirstUsed = true;
      targets[0].hp -= 1;
    }
  }
}
const simHasKeyword = (st, idx, u, kw) => simEffectiveKeywords(st, idx, u).has(kw);
const simSummonedThisTurn = (st, u) => !!u.summonedThisTurn ||
  (u.summonedTurn !== null && u.summonedTurn !== undefined &&
   u.summonedTurn >= st.playerTurns);
const simSwappedThisTurn = (st, u) =>
  u.controlChangedTurn !== null && u.controlChangedTurn !== undefined &&
  u.controlChangedTurn === st.playerTurns;
// 擬態等で昼夜切替によりキーワードを得失しても実効値で判定する
const simCanAttackNow = (st, idx, u) =>
  !u.attacked && u.atk > 0 &&
  (simHasKeyword(st, idx, u, 'rush') ||
   simHasKeyword(st, idx, u, 'lifesteal') ||
   (!simSummonedThisTurn(st, u) && !simSwappedThisTurn(st, u)));
const simCanAttackLeaderNow = (st, idx, u) =>
  !u.attacked && u.atk > 0 &&
  (simHasKeyword(st, idx, u, 'rush') ||
   (!simSummonedThisTurn(st, u) && !simSwappedThisTurn(st, u)));
function simGrantKeyword(u, keyword) {
  if (!u.grantedKeywords) u.grantedKeywords = [];
  if (!u.keywords.includes(keyword) && !u.grantedKeywords.includes(keyword))
    u.grantedKeywords.push(keyword);
  if (keyword === 'rush') { u.canAttack = true; u.canAttackLeader = true; }
  if (keyword === 'lifesteal') u.canAttack = true;
}
// Phase 54「月下の支配」: 夜の自分のターン最初の召喚に疾走付与（探索近似）
function simRegisterSummon(st, idx, unit) {
  if (idx !== 0 || !unit || !st.dayNight) return;
  // Phase 55「二つの血統」: 最初の召喚を昼+0/+1／夜+1/+0（探索近似。
  // 探索開始時点で今ターン召喚済みかは turnStats から判定する）
  if (st.leaderPassives?.[0]?.effect === 'roseliaTwoBloodlines' &&
      !st.twoBloodlinesUsed) {
    st.twoBloodlinesUsed = true;
    if (st.dayNight.phase === 'night') unit.atk += 1;
    else { unit.hp += 1; unit.maxHp += 1; }
  }
  if (st.dayNight.phase !== 'night') return;
  if (st.leaderPassives?.[0]?.effect !== 'roseliaAwakenedPassives') return;
  if (st.moonRuleUsed) return;
  st.moonRuleUsed = true;
  simGrantKeyword(unit, 'rush');
}
function simSummonToken(st, idx, tokenId) {
  if (st.board[idx].length >= 5) return null;
  const u = simMakeUnit(st, idx, tokenId, { token: true });
  st.board[idx].push(u);
  simRegisterSummon(st, idx, u);
  if (idx === 0) st.turnStats[0].summons += 1;
  return u;
}
function simDraw(st, idx) {
  if (st.winner) return;
  if (st.deckCount[idx] <= 0) {
    st.fatigue[idx] += 1;
    st.hp[idx] -= st.fatigue[idx];
    simCheckEnd(st);
    return;
  }
  st.deckCount[idx] -= 1;
  if (idx === 0) {
    if (st.hand.length < st.maxHand[0])
      st.hand.push({ cardId: null, level: 1, cost: 99, unknown: true });
  } else if (st.oppHandCount < st.maxHand[1]) st.oppHandCount += 1;
}
function simCheckEnd(st) {
  if (st.winner) return;
  const d0 = st.hp[0] <= 0, d1 = st.hp[1] <= 0;
  if (d0 && d1) st.winner = 'draw';
  else if (d0) st.winner = 'opp';
  else if (d1) st.winner = 'self';
}
function simEligibleGrave(st, idx, maxCost) {
  return st.graveyard[idx]
    .filter(g => { const c = CARD_MAP[g.cardId];
      if (!c || c.kind !== 'unit' || c.token || g.generated) return false;
      const tb = simTempBuff(st, idx, g.cardId);
      return Math.max(1, simCard(g.cardId, g.level).cost + (tb ? tb.cost : 0)) <= maxCost; })
    .sort((a, b) => a.order - b.order);
}
function simResurrect(st, idx, graveUid) {
  const i = st.graveyard[idx].findIndex(g => g.uid === graveUid);
  if (i < 0 || st.board[idx].length >= 5) return null;
  const inst = st.graveyard[idx][i];
  st.graveyard[idx].splice(i, 1);
  const u = simMakeUnit(st, idx, inst.cardId, { level: inst.level, uid: inst.uid });
  st.board[idx].push(u);
  simRegisterSummon(st, idx, u);
  if (idx === 0) st.turnStats[0].summons += 1;
  simOnSummon(st, idx, u, null);
  return u;
}
function simResolveDeaths(st) {
  let guard = 0;
  while ((st.board[0].some(u => u.hp <= 0) || st.board[1].some(u => u.hp <= 0)) &&
         guard++ < 60) {
    const dead = [];
    for (const idx of [0, 1])
      for (const u of st.board[idx]) if (u.hp <= 0) dead.push({ idx, unit: u });
    for (let idx = 0; idx < 2; idx++)
      st.board[idx] = st.board[idx].filter(u => u.hp > 0);
    for (const { idx, unit } of dead) {
      st.destroyed[idx] += 1;
      if (unit.deckOrigin) {
        st.destroyedDeck[idx] += 1;
        const owner = unit.ownerIdx ?? idx;
        st.graveyard[owner].push({ uid: unit.uid, cardId: unit.cardId,
          level: unit.level, order: st.nextOrder++ });
      }
    }
    for (const { idx, unit } of dead) {
      const card = simCard(unit.cardId, unit.level);
      for (const e of card.effects) {
        if (e.trigger !== 'onDeath') continue;
        if (e.effect === 'summonToken')
          for (let i = 0; i < e.value; i++) simSummonToken(st, idx, e.tokenId);
        else if (e.effect === 'draw')
          for (let i = 0; i < e.value; i++) simDraw(st, idx);
        else if (e.effect === 'damageLeader') st.hp[1 - idx] -= e.value;
      }
      const tb = simTempBuff(st, idx, unit.cardId);
      if (tb?.deathSummon && unit.deckOrigin) simSummonToken(st, idx, 'toy_t01');
    }
    for (const idx of [0, 1]) {
      const allyDead = dead.filter(d => d.idx === idx).length;
      if (!allyDead) continue;
      for (const u of [...st.board[idx]]) {
        const card = simCard(u.cardId, u.level);
        for (const e of card.effects) {
          if (e.trigger !== 'onAllyDeath') continue;
          const relevant = dead.filter(d => d.idx === idx && d.unit.uid !== u.uid &&
            (!e.tag || (CARD_MAP[d.unit.cardId]?.tags ?? []).includes(e.tag)));
          for (let i = 0; i < relevant.length; i++) {
            if (e.effect === 'buff') {
              u.atk += e.value; u.hp += e.value2; u.maxHp += e.value2;
            } else if (e.effect === 'draw' && simUseEffect(st, idx, u, e)) {
              for (let k = 0; k < e.value; k++) simDraw(st, idx);
            }
          }
        }
      }
      // 修理ゲージ（人形の少女のみ。デッキ由来破壊のみ、最大5）
      if (st.leaderIds[idx] === 'doll-girl') {
        const n = dead.filter(d => d.idx === idx && d.unit.deckOrigin).length;
        st.gauge[idx] = Math.min(5, st.gauge[idx] + n);
      }
    }
    // Phase 10 リーダー付与ドロー（各ターン最初のデッキ由来破壊）
    for (let idx = 0; idx < 2; idx++) {
      for (const aura of st.leaderAuras[idx]) {
        if (aura.kind !== 'drawOnFirstDeckDeath') continue;
        if (aura.lastTriggeredTurn === st.playerTurns) continue;
        if (!dead.some(d => d.idx === idx && d.unit.deckOrigin)) continue;
        aura.lastTriggeredTurn = st.playerTurns;
        for (let i = 0; i < (aura.value ?? 1); i++) simDraw(st, idx);
      }
    }
    // 世界法則「終わらない遊び」はプレイヤー側（実side0）のみ
    if (st.law === 'endless-play') {
      const pIdx = st.side === 0 ? 0 : 1;
      const n = dead.filter(d => d.idx === pIdx && d.unit.deckOrigin).length;
      for (let i = 0; i < n; i++) {
        st.lawCounter += 1;
        if (st.lawCounter >= 3) {
          st.lawCounter -= 3;
          simSummonToken(st, pIdx, 'toy_t01');
        }
      }
    }
  }
  simCheckEnd(st);
}
function simConditionMet(st, idx, condition) {
  if (!condition) return true;
  if (condition === 'day' || condition === 'night')
    return (st.dayNight?.phase ?? 'day') === condition;
  const m = /^(allyCount|handCount|summonsThisTurn|spellsThisTurn|destroyedCount|boardCount)(>=|<=)(\d+)$/.exec(condition);
  if (!m) return true;
  const values = { allyCount: st.board[idx].length, boardCount: st.board[idx].length,
    handCount: idx === 0 ? st.hand.length : st.oppHandCount,
    summonsThisTurn: st.turnStats[idx].summons, spellsThisTurn: st.turnStats[idx].spells,
    destroyedCount: st.destroyed[idx] };
  return m[2] === '>=' ? values[m[1]] >= Number(m[3]) : values[m[1]] <= Number(m[3]);
}
function simUseEffect(st, idx, unit, e) {
  if (!e.perTurnLimit) return true;
  const key = `${unit.uid}:${unit.cardId}:${e.trigger}:${e.effect}`;
  const used = st.effectUses[idx][key] ?? 0;
  if (used >= e.perTurnLimit) return false;
  st.effectUses[idx][key] = used + 1;
  return true;
}
function simGenerateCard(st, idx, cardId) {
  if (idx !== 0) { if (st.oppHandCount < st.maxHand[1]) st.oppHandCount += 1; return; }
  if (st.hand.length >= st.maxHand[0]) return;
  const card = simCard(cardId, 1);
  st.hand.push({ cardId, level: 1, cost: Math.max(1, card.cost), unknown: false, generated: true });
}
function simGraveChoices(st, idx, e) {
  return st.graveyard[idx].filter(g => {
    if (g.generated) return false;
    const c = CARD_MAP[g.cardId];
    if (!c || c.token) return false;
    if (e.target === 'graveyardUnit')
      return c.kind === 'unit' &&
        Math.max(1, simCard(g.cardId, g.level).cost) <= (e.maxCost ?? 99);
    return true;
  }).sort((a, b) => a.order - b.order);
}
function simApplyEffect(st, idx, e, target, sourceUnit = null) {
  const enemy = 1 - idx;
  if (e.condition && !simConditionMet(st, idx, e.condition)) return;
  switch (e.effect) {
    case 'draw': for (let i = 0; i < e.value; i++) simDraw(st, idx); break;
    case 'healLeader':
      st.hp[idx] = Math.min(st.maxHp[idx], st.hp[idx] + e.value); break;
    case 'summonToken':
      for (let i = 0; i < e.value; i++) simSummonToken(st, idx, e.tokenId); break;
    case 'resurrect': {
      if (e.choice) {
        if (target?.graveyardUid !== undefined &&
            simEligibleGrave(st, idx, e.maxCost).some(g => g.uid === target.graveyardUid))
          simResurrect(st, idx, target.graveyardUid);
      } else {
        for (let i = 0; i < e.value; i++) {
          const el = simEligibleGrave(st, idx, e.maxCost);
          if (!el.length || st.board[idx].length >= 5) break;
          simResurrect(st, idx, el[0].uid);
        }
      }
      break;
    }
    case 'buffByDestroyed': {
      if (sourceUnit && st.board[idx].some(u => u.uid === sourceUnit.uid)) {
        const bonus = Math.min(e.value2, Math.floor(st.destroyed[idx] / e.value));
        sourceUnit.atk += bonus; sourceUnit.hp += bonus; sourceUnit.maxHp += bonus;
      }
      break;
    }
    case 'damage': {
      if (e.target === 'allEnemyUnits') {
        for (const u of [...st.board[enemy]]) u.hp -= e.value;
      } else if (target?.uid !== undefined) {
        const u = [...st.board[0], ...st.board[1]].find(x => x.uid === target.uid);
        if (u) u.hp -= e.value;
      }
      break;
    }
    case 'buff': {
      const u = [...st.board[0], ...st.board[1]].find(x => x.uid === target?.uid);
      if (u) { u.atk += e.value; u.hp += e.value2; u.maxHp += e.value2; }
      break;
    }
    case 'buffAtk': {
      for (const u of st.board[idx]) {
        if (sourceUnit && u.uid === sourceUnit.uid) continue;
        u.atk += e.value;
        if (e.value2) { u.hp += e.value2; u.maxHp += e.value2; }
      }
      break;
    }
    case 'bounce': {
      for (let s = 0; s < 2; s++) {
        const u = st.board[s].find(x => x.uid === target?.uid);
        if (!u) continue;
        st.board[s] = st.board[s].filter(x => x.uid !== u.uid);
        if (u.deckOrigin) {
          const owner = u.ownerIdx ?? s;
          if (owner === 0) {
            if (st.hand.length < st.maxHand[0]) {
              const tb = simTempBuff(st, 0, u.cardId);
              st.hand.push({ cardId: u.cardId, level: u.level, unknown: false,
                cost: Math.max(1, simCard(u.cardId, u.level).cost + (tb ? tb.cost : 0)) });
            }
          } else if (st.oppHandCount < st.maxHand[1]) st.oppHandCount += 1;
        }
      }
      break;
    }
    case 'buffSelf':
      if (sourceUnit && st.board[idx].some(u => u.uid === sourceUnit.uid)) {
        sourceUnit.atk += e.value;
        if (e.value2) { sourceUnit.hp += e.value2; sourceUnit.maxHp += e.value2; }
      }
      break;
    case 'buffAllies':
      for (const u of st.board[idx]) { u.atk += e.value; u.hp += e.value2; u.maxHp += e.value2; }
      break;
    case 'damageLeader': st.hp[enemy] -= e.value; break;
    case 'healUnit': {
      const u = st.board[idx].find(x => x.uid === target?.uid);
      if (u && (!sourceUnit || u.uid !== sourceUnit.uid))
        u.hp = Math.min(u.maxHp, u.hp + e.value);
      break;
    }
    case 'grantLeaderAura': {
      // 既存挙動維持: 条件判定はターン終了時・評価側で行う（Phase 08互換）
      if (!st.leaderAuras[idx].some(a => a.id === e.auraId))
        st.leaderAuras[idx].push({ id: e.auraId,
          kind: e.auraKind ?? 'generateCard',
          sourceCardId: sourceUnit?.cardId ?? null,
          generateCardId: e.generateCardId ?? null, value: e.value ?? 1,
          condition: e.auraCondition ?? null,
          threshold: e.auraKind === 'drawIfHandLowAtTurnStart'
            ? (e.value2 ?? 2) : null,
          lastTriggeredTurn: null });
      break;
    }
    case 'generateCard':
      for (let i = 0; i < e.value; i++) simGenerateCard(st, idx, e.generateCardId);
      break;
    case 'generateRandom': {
      // 非公開情報を使わず期待値として平均的な低コストカードを生成扱いにする
      const pool = Object.values(CARD_MAP).filter(c => c.collectible && c.drawPool &&
        c.faction === e.faction && c.cost <= e.maxCost);
      for (let i = 0; i < e.value && pool.length; i++)
        simGenerateCard(st, idx, pool[Math.floor(pool.length / 2)].cardId);
      break;
    }
    case 'returnGraveyardToHand': {
      const inst = simGraveChoices(st, idx, e).find(g => g.uid === target?.graveyardUid);
      if (inst && idx === 0 && st.hand.length < st.maxHand[0]) {
        st.graveyard[idx] = st.graveyard[idx].filter(g => g.uid !== inst.uid);
        st.hand.push({ cardId: inst.cardId, level: inst.level,
          cost: Math.max(1, simCard(inst.cardId, inst.level).cost),
          unknown: false, generated: false });
      }
      break;
    }
    case 'returnGraveyardToDeck': {
      let pool = st.graveyard[idx].filter(g => !g.generated &&
        !CARD_MAP[g.cardId]?.token && g.uid !== st.resolvingSpellUid);
      let picked = e.choice
        ? pool.filter(g => g.uid === target?.graveyardUid)
        : pool.slice(0, e.value);
      const uids = new Set(picked.map(g => g.uid));
      st.graveyard[idx] = st.graveyard[idx].filter(g => !uids.has(g.uid));
      st.deckCount[idx] += picked.length;
      break;
    }
    case 'destroyUnit': {
      const u = st.board[enemy].find(x => x.uid === target?.uid);
      if (u) u.hp = 0;
      break;
    }
    case 'destroyAllyAndDraw': {
      const u = st.board[idx].find(x => x.uid === target?.uid);
      if (u) { u.hp = 0; simResolveDeaths(st);
        for (let i = 0; i < e.value; i++) simDraw(st, idx); }
      break;
    }
    case 'destroyBoth': {
      const list = target?.targets ?? [];
      const ally = st.board[idx].find(x => x.uid === list[0]?.uid);
      const foe = st.board[enemy].find(x => x.uid === list[1]?.uid);
      if (ally && foe) { ally.hp = 0; foe.hp = 0; }
      break;
    }
    case 'transform': {
      for (let s2 = 0; s2 < 2; s2++) {
        const u = st.board[s2].find(x => x.uid === target?.uid);
        if (!u || (sourceUnit && u.uid === sourceUnit.uid)) continue;
        const def = getCard(e.tokenId);
        u.cardId = e.tokenId; u.level = 1; u.atk = def.atk;
        u.hp = def.hp; u.maxHp = def.hp; u.keywords = [...def.keywords];
        u.grantedKeywords = [];
        u.token = true; u.deckOrigin = false; u.generated = true;
        u.canAttack = u.canAttack && (def.keywords.includes('rush') ||
          def.keywords.includes('lifesteal'));
        u.canAttackLeader = u.canAttackLeader && def.keywords.includes('rush');
      }
      break;
    }
    case 'fuseDolls': {
      const list = target?.targets ?? [];
      const found = list.map(t => st.board[idx].find(x => x.uid === t.uid));
      if (found.length === 2 && found.every(u => u && u.cardId === 'toy_t01')) {
        const set = new Set(found.map(u => u.uid));
        st.board[idx] = st.board[idx].filter(u => !set.has(u.uid));
        const u = simMakeUnit(st, idx, e.tokenId ?? 'toy_t03', { token: true });
        st.board[idx].push(u);
        simRegisterSummon(st, idx, u);
      }
      break;
    }
    case 'summonByDestroyed': {
      const count = Math.min(e.value2, Math.floor(st.destroyed[idx] / e.value));
      for (let i = 0; i < count; i++) simSummonToken(st, idx, e.tokenId);
      break;
    }
    case 'destroyBothAndDraw': {
      const list = target?.targets ?? [];
      const ally = st.board[idx].find(x => x.uid === list[0]?.uid);
      const foe = st.board[enemy].find(x => x.uid === list[1]?.uid);
      if (ally && foe) {
        ally.hp = 0; foe.hp = 0; simResolveDeaths(st);
        for (let i = 0; i < e.value; i++) simDraw(st, idx);
      }
      break;
    }
    case 'fillBoardWithTokens': {
      if (st.destroyed[idx] < e.value) break;
      while (st.board[idx].length < 5) {
        const u = simSummonToken(st, idx, e.tokenId);
        if (!u) break;
        if (e.grantKeyword) simGrantKeyword(u, e.grantKeyword);
      }
      const ba = e.buffAtk ?? e.value2 ?? 0, bh = e.buffHp ?? e.value2 ?? 0;
      for (const u of st.board[idx]) { u.atk += ba; u.hp += bh; u.maxHp += bh; }
      break;
    }
    case 'destroyedTierAwaken': {
      const tier = [...(e.tiers ?? [])]
        .filter(t => st.destroyed[idx] >= t.min)
        .sort((a, b) => b.min - a.min)[0];
      if (!tier || !sourceUnit) break;
      if (tier.atk !== undefined) sourceUnit.atk = tier.atk;
      if (tier.grantKeyword) simGrantKeyword(sourceUnit, tier.grantKeyword);
      if (tier.destroyAllEnemies)
        for (const u of st.board[enemy]) u.hp = 0;
      break;
    }
    case 'tieredEnemyBlast': {
      const tier = [...(e.tiers ?? [])]
        .filter(t => st.destroyed[idx] >= t.min)
        .sort((a, b) => b.min - a.min)[0];
      if (!tier) break;
      for (const u of st.board[enemy]) u.hp -= tier.damage;
      if (tier.aura && !st.leaderAuras[idx].some(a => a.id === tier.aura.id))
        st.leaderAuras[idx].push({ id: tier.aura.id, kind: tier.aura.kind,
          sourceCardId: null, generateCardId: null,
          value: tier.aura.value ?? 1, condition: null,
          lastTriggeredTurn: null });
      break;
    }
    case 'damageAllExceptSelf': {
      for (let s2 = 0; s2 < 2; s2++)
        for (const u of st.board[s2])
          if (!sourceUnit || u.uid !== sourceUnit.uid) u.hp -= e.value;
      break;
    }
    case 'drawThenBottom': {
      // 星屑の羅針盤: 引いた後、手札のうち残す価値が最も低い1枚を底へ
      // 戻す扱い（探索では手札枚数と既知カードの取捨のみ近似する）
      for (let i = 0; i < e.value; i++) simDraw(st, idx);
      if (idx === 0 && st.hand.length) {
        let worst = 0, worstVal = Infinity;
        st.hand.forEach((entry, i) => {
          const v = entry.unknown ? 1.7
            : simHandCardValue(entry, { draw: 1, heal: 1, summon: 1,
                removal: 1, spell: 1, token: 1, fusion: 1, resurrect: 1,
                guard: 1, face: 1, deathTrigger: 1, knight: 1 });
          if (v < worstVal) { worstVal = v; worst = i; }
        });
        st.hand.splice(worst, 1);
        st.deckCount[idx] += 1;
      } else if (idx === 1 && st.oppHandCount > 0) {
        st.oppHandCount -= 1;
        st.deckCount[idx] += 1;
      }
      break;
    }
    case 'damageDrawIfDestroyed': {
      const u = st.board[enemy].find(x => x.uid === target?.uid);
      if (u) {
        u.hp -= e.value;
        const destroyed = u.hp <= 0;
        simResolveDeaths(st);
        if (destroyed)
          for (let i = 0; i < (e.value2 ?? 1); i++) simDraw(st, idx);
      }
      break;
    }
    case 'summonCopy': {
      if (sourceUnit && st.board[idx].length < 5) {
        const copy = simMakeUnit(st, idx, sourceUnit.cardId,
          { level: sourceUnit.level, generated: true });
        copy.deckOrigin = false;
        st.board[idx].push(copy);
        simRegisterSummon(st, idx, copy);
        if (idx === 0) st.turnStats[0].summons += 1;
      }
      break;
    }
    case 'modifyStats': {
      const u = [...st.board[0], ...st.board[1]]
        .find(x => x.uid === target?.uid);
      if (u) {
        u.atk = Math.max(0, u.atk + e.value);
        u.hp += e.value2;
        u.maxHp = Math.max(1, u.maxHp + e.value2);
      }
      break;
    }
    case 'drawUpTo': {
      let guard = 0;
      while (guard++ < 8 && st.deckCount[idx] > 0 &&
             (idx === 0 ? st.hand.length : st.oppHandCount) < e.value)
        simDraw(st, idx);
      break;
    }
    case 'destroyAllUnits': {
      for (let s2 = 0; s2 < 2; s2++)
        for (const u of st.board[s2]) u.hp = 0;
      break;
    }
    case 'healOtherAllies': {
      for (const u of st.board[idx])
        if (!sourceUnit || u.uid !== sourceUnit.uid)
          u.hp = Math.min(u.maxHp, u.hp + e.value);
      break;
    }
    case 'damageRandomEnemy': {
      // 探索では決定的に最も価値の高い敵へ当たる想定で評価する
      const pool = [...st.board[enemy]];
      if (pool.length) {
        pool.sort((a, b) => (b.atk * 1.6 + b.hp) - (a.atk * 1.6 + a.hp));
        pool[0].hp -= e.value;
      }
      break;
    }
    case 'swapBoards': {
      const tmp = st.board[0];
      st.board[0] = st.board[1];
      st.board[1] = tmp;
      // 入れ替え直後は未攻撃の疾走のみ攻撃可能（常時付与は再計算）
      for (let s2 = 0; s2 < 2; s2++)
        for (const u of st.board[s2])
          u.canAttack = !u.attacked && (simHasKeyword(st, s2, u, 'rush') ||
            simHasKeyword(st, s2, u, 'lifesteal'));
          u.canAttackLeader = !u.attacked && simHasKeyword(st, s2, u, 'rush');
      break;
    }
    // Phase 48 月影の国（探索用近似。正式解決はエンジン側）
    case 'damageSelfLeader': simSelfHarm(st, idx, e.value); break;
    case 'selfHarmAndDraw':
      simSelfHarm(st, idx, e.value);
      for (let i = 0; i < (e.value2 ?? 1); i++) simDraw(st, idx);
      break;
    case 'setDayNight': simSetDayNight(st, e.phase); break;
    case 'toggleDayNight':
      simSetDayNight(st, st.dayNight?.phase === 'day' ? 'night' : 'day');
      break;
    case 'chooseDayNight':
      if (target?.dayNight) simSetDayNight(st, target.dayNight);
      break;
    case 'healLeaderByPhase':
      st.hp[idx] = Math.min(st.maxHp[idx], st.hp[idx] +
        (st.dayNight?.phase === 'night' ? e.value2 : e.value));
      break;
    case 'gainBloodCrystalOrHeal':
      if (st.dayNight && st.dayNight.bloodCrystal[idx] !== null &&
          st.dayNight.bloodCrystal[idx] !== undefined)
        simGainBloodCrystal(st, idx, e.value ?? 1);
      else st.hp[idx] = Math.min(st.maxHp[idx], st.hp[idx] + (e.value2 ?? 2));
      break;
    case 'buffAndGuard': {
      const u = [...st.board[0], ...st.board[1]]
        .find(x => x.uid === target?.uid);
      if (u) { u.atk += e.value; u.hp += e.value2 ?? 0;
        u.maxHp += e.value2 ?? 0; simGrantKeyword(u, 'guard'); }
      break;
    }
    case 'buffAndKeyword': {
      const u = st.board[idx].find(x => x.uid === target?.uid);
      if (u) { u.atk += e.value; u.hp += e.value2 ?? 0;
        u.maxHp += e.value2 ?? 0;
        if (e.keyword) simGrantKeyword(u, e.keyword); }
      break;
    }
    case 'damageAllEnemyByPhase': {
      const amount = st.dayNight?.phase === 'day' ? e.value : e.value2;
      for (const u of [...st.board[enemy]]) u.hp -= amount;
      break;
    }
    case 'summonCardCopy':
      for (let i = 0; i < (e.value ?? 1); i++) {
        if (st.board[idx].length >= 5) break;
        const copyUnit = simMakeUnit(st, idx, e.summonCardId,
          { generated: true });
        st.board[idx].push(copyUnit);
        simRegisterSummon(st, idx, copyUnit);
      }
      break;
    case 'damageRandomEnemyOrLeader': {
      const alive = st.board[enemy].filter(u => u.hp > 0);
      if (alive.length) alive[0].hp -= e.value;
      else st.hp[enemy] -= e.value2 ?? 1;
      break;
    }
    case 'bloodCrystalBlast': {
      const held = st.dayNight?.bloodCrystal?.[idx];
      const hits = held === null || held === undefined || held <= 0 ? 1 : held;
      if (st.dayNight && held > 0) st.dayNight.bloodCrystal[idx] = 0;
      for (let i = 0; i < hits; i++) {
        const alive = st.board[enemy].filter(u => u.hp > 0)
          .sort((a, b) => a.hp - b.hp);
        if (!alive.length) break;
        alive[0].hp -= e.value ?? 2;
        simResolveDeaths(st);
      }
      break;
    }
    case 'nightTurnBlast': {
      const amount = st.dayNight?.nightTurns?.[idx] ?? 0;
      for (const u of [...st.board[enemy]]) u.hp -= amount;
      st.hp[enemy] -= amount;
      break;
    }
    case 'fillBoardKnightsBuffHeal': {
      while (st.board[idx].length < 5) {
        const knight = simMakeUnit(st, idx, e.summonCardId,
          { generated: true });
        st.board[idx].push(knight);
        simRegisterSummon(st, idx, knight);
      }
      for (const u of st.board[idx]) {
        u.hp += e.value2 ?? 2; u.maxHp += e.value2 ?? 2;
      }
      st.hp[idx] = Math.min(st.maxHp[idx], st.hp[idx] + (e.value ?? 3));
      break;
    }
    case 'healEnemyLeader':
      st.hp[enemy] = Math.min(st.maxHp[enemy], st.hp[enemy] + e.value);
      break;
    case 'buffOtherAlliesGuard':
      for (const u of st.board[idx]) {
        if (sourceUnit && u.uid === sourceUnit.uid) continue;
        u.hp += e.value2 ?? 0; u.maxHp += e.value2 ?? 0;
        simGrantKeyword(u, 'guard');
      }
      break;
    case 'moonGuardianSummon': {
      const eligible = st.graveyard[idx].filter(g =>
        !g.generated && simCard(g.cardId, g.level).kind === 'unit' &&
        simCard(g.cardId, g.level).cost <= 3);
      for (let i = 0; i < 2 && eligible.length &&
           st.board[idx].length < 5; i++) {
        const u = simMakeUnit(st, idx, eligible[0].cardId,
          { level: eligible[0].level, generated: true });
        u.hp += 2; u.maxHp += 2; simGrantKeyword(u, 'guard');
        st.board[idx].push(u);
        simRegisterSummon(st, idx, u);
      }
      break;
    }
    case 'destroyUpToTwoEnemyUnits':
      for (const t of (target?.targets ?? []).slice(0, 2)) {
        const u = st.board[enemy].find(x => x.uid === t.uid);
        if (u) u.hp = 0;
      }
      break;
    case 'destroyAllEnemyUnits':
      for (const u of st.board[enemy]) u.hp = 0;
      break;
    case 'stopNaturalDayNight': break;
    default: break;
  }
  simResolveDeaths(st);
}
function simOnSummon(st, idx, unit, target) {
  const card = simCard(unit.cardId, unit.level);
  for (const e of card.effects)
    if (e.trigger === 'onSummon') simApplyEffect(st, idx, e, target, unit);
}
function simTurnEnd(st) {
  for (const u of [...st.board[0]]) {
    if (!st.board[0].some(x => x.uid === u.uid)) continue;
    const card = simCard(u.cardId, u.level);
    for (const e of card.effects)
      if (e.trigger === 'onTurnEnd') simApplyEffect(st, 0, e, null, u);
  }
  // Phase 08: リーダー付与永続効果（本体不在でも発動）
  for (const aura of st.leaderAuras[0]) {
    if ((aura.kind ?? 'generateCard') !== 'generateCard') continue;
    if (aura.condition && !simConditionMet(st, 0, aura.condition)) continue;
    for (let i = 0; i < (aura.value ?? 1); i++)
      simGenerateCard(st, 0, aura.generateCardId);
  }
  // Phase 54「昼夜の境界」: 昼はHP1回復、夜は敵1体へ1ダメージ（近似）
  if (st.leaderPassives?.[0]?.effect === 'roseliaDayNightBoundary' &&
      st.dayNight) {
    if (st.dayNight.phase === 'day')
      st.hp[0] = Math.min(st.maxHp[0], st.hp[0] + 1);
    else {
      const targets = st.board[1].filter(u => u.hp > 0)
        .sort((a, b) => a.hp - b.hp);
      if (targets.length) targets[0].hp -= 1;
    }
  }
  simResolveDeaths(st);
  st.ended = true;
}
export function simLegalActions(st) {
  if (st.winner || st.ended) return [];
  const actions = [];
  st.hand.forEach((entry, handIndex) => {
    if (entry.unknown || !entry.cardId) return;
    const card = simCard(entry.cardId, entry.level);
    if (entry.cost > st.mana) return;
    if (card.kind === 'unit' && st.board[0].length >= 5) return;
    if (card.playablePhase &&
        (st.dayNight?.phase ?? 'day') !== card.playablePhase) return;
    if (card.effects.some(e => e.effect === 'chooseDayNight')) {
      for (const ph of ['day', 'night'])
        actions.push({ type: 'play', handIndex, target: { dayNight: ph } });
      return;
    }
    if (card.effects.some(e => e.effect === 'moonGuardianSummon')) {
      if ((st.dayNight?.phase ?? 'day') === 'day')
        actions.push({ type: 'play', handIndex, target: null });
      else {
        const enemies = st.board[1].map(u =>
          ({ side: 1 - st.side, uid: u.uid }));
        actions.push({ type: 'play', handIndex, target: { targets: [] } });
        for (const a of enemies)
          actions.push({ type: 'play', handIndex, target: { targets: [a] } });
        for (let i = 0; i < enemies.length; i++)
          for (let j = i + 1; j < enemies.length; j++)
            actions.push({ type: 'play', handIndex,
              target: { targets: [enemies[i], enemies[j]] } });
      }
      return;
    }
    const rc = card.effects.find(e => e.effect === 'resurrect' && e.choice);
    if (rc) {
      const eligible = st.board[0].length < 5 ? simEligibleGrave(st, 0, rc.maxCost) : [];
      if (!eligible.length) actions.push({ type: 'play', handIndex, target: null });
      else for (const g of eligible)
        actions.push({ type: 'play', handIndex, target: { graveyardUid: g.uid } });
      return;
    }
    const te = card.effects.find(e => ['enemyUnit', 'allyUnit', 'anyUnit',
      'allyAndEnemy', 'twoAllyDolls', 'graveyardCard', 'graveyardUnit'].includes(e.target));
    const actual = idx => idx === 0 ? st.side : 1 - st.side;
    if (te && te.target === 'allyAndEnemy') {
      if (!st.board[0].length || !st.board[1].length) return;
      for (const a of st.board[0]) for (const en of st.board[1])
        actions.push({ type: 'play', handIndex, target: { targets: [
          { side: actual(0), uid: a.uid }, { side: actual(1), uid: en.uid }] } });
    } else if (te && te.target === 'twoAllyDolls') {
      const dolls = st.board[0].filter(u => u.cardId === 'toy_t01');
      if (dolls.length < 2) return;
      for (let i = 0; i < dolls.length; i++)
        for (let j = i + 1; j < dolls.length; j++)
          actions.push({ type: 'play', handIndex, target: { targets: [
            { side: actual(0), uid: dolls[i].uid },
            { side: actual(0), uid: dolls[j].uid }] } });
    } else if (te && (te.target === 'graveyardCard' || te.target === 'graveyardUnit')) {
      const eligible = simGraveChoices(st, 0, te);
      if (!eligible.length) {
        if (card.kind === 'spell') return;
        actions.push({ type: 'play', handIndex, target: null });
      } else for (const g of eligible)
        actions.push({ type: 'play', handIndex, target: { graveyardUid: g.uid } });
    } else if (te) {
      const pools = te.target === 'enemyUnit' ? [1]
        : te.target === 'allyUnit' ? [0] : [0, 1];
      const targets = pools.flatMap(idx =>
        st.board[idx].map(u => ({ side: actual(idx), uid: u.uid })));
      if (card.kind === 'spell' && !targets.length) return;
      if (!targets.length) actions.push({ type: 'play', handIndex, target: null });
      else for (const t of targets) actions.push({ type: 'play', handIndex, target: t });
    } else {
      if (card.kind === 'spell' &&
          card.effects.some(e => e.target === 'allEnemyUnits') && !st.board[1].length &&
          !card.effects.some(e => (e.tiers ?? []).some(t => t.aura &&
            st.destroyed[0] >= t.min))) return;
      actions.push({ type: 'play', handIndex, target: null });
    }
  });
  const guards = st.board[1].filter(u => simHasKeyword(st, 1, u, 'guard'));
  for (const u of st.board[0]) {
    if (!simCanAttackNow(st, 0, u)) continue;
    if (guards.length && !simHasKeyword(st, 0, u, 'guardPierce'))
      for (const g of guards)
        actions.push({ type: 'attack', uid: u.uid,
          target: { kind: 'unit', side: 1 - st.side, uid: g.uid } });
    else {
      for (const e of st.board[1])
        actions.push({ type: 'attack', uid: u.uid,
          target: { kind: 'unit', side: 1 - st.side, uid: e.uid } });
      if (simCanAttackLeaderNow(st, 0, u))
        actions.push({ type: 'attack', uid: u.uid,
          target: { kind: 'leader', side: 1 - st.side } });
    }
  }
  const active = st.leaderActive;
  if (Array.isArray(st.leaderActives) && st.leaderActives.length &&
      !st.skillUsed) {
    const held = st.dayNight?.bloodCrystal?.[0];
    if (held !== null && held !== undefined) {
      for (const sk of st.leaderActives) {
        const need = sk.bloodCrystalCost === 'all' ? 1
          : (sk.bloodCrystalCost ?? 0);
        if (held < need) continue;
        if (sk.target === 'allyUnit') {
          for (const u of st.board[0]) if (u.hp > 0)
            actions.push({ type: 'leaderSkill', skillId: sk.skillId,
              target: { kind: 'unit', side: st.side, uid: u.uid } });
        } else if (sk.target === 'enemyUnit') {
          for (const u of st.board[1]) if (u.hp > 0)
            actions.push({ type: 'leaderSkill', skillId: sk.skillId,
              target: { kind: 'unit', side: 1 - st.side, uid: u.uid } });
        } else actions.push({ type: 'leaderSkill', skillId: sk.skillId });
      }
    }
  } else if (active && !st.skillUsed && st.mana >= (active.cost ?? 0)) {
    if (['resurrect', 'resummon'].includes(active.effect)) {
      if (st.gauge[0] >= (active.gaugeCost ?? 0) && st.board[0].length < 5)
        for (const g of simEligibleGrave(st, 0, active.maxCost ?? 3))
          actions.push({ type: 'leaderSkill', target: { graveyardUid: g.uid } });
    } else if (['toggleDayNightDraw', 'endlessNight'].includes(active.effect)) {
      if (st.dayNight && st.dayNight.bloodCrystal[0] !== null &&
          st.dayNight.bloodCrystal[0] >= (active.bloodCrystalCost ?? 0))
        actions.push({ type: 'leaderSkill' });
    } else actions.push({ type: 'leaderSkill' });
  }
  actions.push({ type: 'endTurn' });
  return actions;
}
export function simApply(st, action) {
  if (action.type === 'endTurn') { simTurnEnd(st); return st; }
  if (action.type === 'attack') {
    const atk = st.board[0].find(u => u.uid === action.uid);
    if (!atk) return st;
    atk.attacked = true; atk.canAttack = false;
    if (action.target.kind === 'leader') {
      const dealt = Math.min(atk.atk, Math.max(0, st.hp[1]));
      st.hp[1] -= atk.atk;
      if (simHasKeyword(st, 0, atk, 'lifesteal') && dealt > 0) {
        st.hp[0] = Math.min(st.maxHp[0], st.hp[0] + dealt);
        simGainBloodCrystal(st, 0, 1);
      }
      for (const e of simCard(atk.cardId, atk.level).effects ?? [])
        if (e.trigger === 'onAttackLeader') simApplyEffect(st, 0, e, null, atk);
    }
    else {
      const def = st.board[1].find(u => u.uid === action.target.uid);
      if (def) {
        const dealt = Math.min(atk.atk, Math.max(0, def.hp));
        def.hp -= atk.atk; atk.hp -= def.atk;
        if (simHasKeyword(st, 0, atk, 'lifesteal') && dealt > 0) {
          st.hp[0] = Math.min(st.maxHp[0], st.hp[0] + dealt);
          simGainBloodCrystal(st, 0, 1);
        }
      }
    }
    simResolveDeaths(st);
    return st;
  }
  if (action.type === 'leaderSkill') {
    if (action.skillId !== undefined) {
      const sk = (st.leaderActives ?? []).find(x => x.skillId === action.skillId);
      if (!sk || !st.dayNight) return st;
      st.skillUsed = true;
      const held = st.dayNight.bloodCrystal[0] ?? 0;
      const spend = sk.bloodCrystalCost === 'all' ? held
        : (sk.bloodCrystalCost ?? 0);
      st.dayNight.bloodCrystal[0] = Math.max(0, held - spend);
      if (sk.effect === 'roseliaBloodPrice') {
        simSelfHarm(st, 0, 1);
        if (st.hp[0] > 0) simDraw(st, 0);
      } else if (sk.effect === 'roseliaToggleDayNight') {
        simSetDayNight(st, st.dayNight.phase === 'day' ? 'night' : 'day');
      } else if (sk.effect === 'roseliaCrimsonBlessing') {
        const u = st.board[0].find(x => x.uid === action.target?.uid);
        if (u) { u.atk += 1; u.hp += 1; u.maxHp += 1;
          simGrantKeyword(u, 'lifesteal'); }
      } else if (sk.effect === 'roseliaBloodCrystalRelease') {
        const u = st.board[1].find(x => x.uid === action.target?.uid);
        if (u) u.hp -= spend;
      }
      simResolveDeaths(st);
      return st;
    }
    const active = st.leaderActive;
    if (!active) return st;
    st.mana -= active.cost ?? 0;
    st.skillUsed = true;
    if (active.effect === 'draw')
      for (let i = 0; i < (active.value ?? 1); i++) simDraw(st, 0);
    else if (active.effect === 'toggleDayNightDraw') {
      if (st.dayNight && st.dayNight.bloodCrystal[0] !== null)
        st.dayNight.bloodCrystal[0] -= active.bloodCrystalCost ?? 0;
      simSetDayNight(st, st.dayNight?.phase === 'day' ? 'night' : 'day');
      simDraw(st, 0);
    }
    else if (active.effect === 'endlessNight') {
      if (st.dayNight && st.dayNight.bloodCrystal[0] !== null)
        st.dayNight.bloodCrystal[0] -= active.bloodCrystalCost ?? 0;
      simSetDayNight(st, 'night');
      const amount = active.value ?? 2;
      st.hp[1] -= amount;
      for (const u of st.board[1]) if (u.hp > 0) u.hp -= amount;
      st.hp[0] = Math.min(st.maxHp[0], st.hp[0] + amount);
    }
    else if (['resurrect', 'resummon'].includes(active.effect)) {
      st.gauge[0] -= active.gaugeCost ?? 0;
      if (action.target?.graveyardUid !== undefined)
        simResurrect(st, 0, action.target.graveyardUid);
    }
    simResolveDeaths(st);
    return st;
  }
  if (action.type === 'play') {
    const entry = st.hand[action.handIndex];
    if (!entry || entry.unknown) return st;
    const card = simCard(entry.cardId, entry.level);
    st.hand.splice(action.handIndex, 1);
    st.mana -= entry.cost;
    if (card.kind === 'unit') {
      const u = simMakeUnit(st, 0, entry.cardId,
        { level: entry.level, token: !!card.token, generated: !!entry.generated });
      st.board[0].push(u);
      simRegisterSummon(st, 0, u);
      st.turnStats[0].summons += 1;
      simOnSummon(st, 0, u, action.target ?? null);
    } else {
      st.turnStats[0].spells += 1;
      const spellUid = st.nextUid++;
      st.graveyard[0].push({ uid: spellUid, cardId: entry.cardId,
        level: entry.level, order: st.nextOrder++, generated: !!entry.generated });
      st.resolvingSpellUid = spellUid;
      for (const e of card.effects) simApplyEffect(st, 0, e, action.target ?? null, null);
      st.resolvingSpellUid = null;
      // スペル連携（インクの精霊・星詠みの魔女）
      for (const u of [...st.board[0]]) {
        if (!st.board[0].some(x => x.uid === u.uid)) continue;
        const uc = simCard(u.cardId, u.level);
        for (const e of uc.effects)
          if (e.trigger === 'onSpellPlay' && simUseEffect(st, 0, u, e))
            simApplyEffect(st, 0, e, null, u);
      }
    }
    simResolveDeaths(st);
    return st;
  }
  return st;
}

// ---------- 評価関数 ----------
function simUnitValue(st, idx, u, w) {
  const card = simCard(u.cardId, u.level);
  let v = u.atk * 1.05 + u.hp * 0.85;
  const effKw = simEffectiveKeywords(st, idx, u);
  if (effKw.has('guard')) v += (2.2 + u.hp * 0.3) * w.guard;
  if (effKw.has('rush')) v += 0.7;
  if (effKw.has('guardPierce')) v += 1.1 * w.face;
  if (effKw.has('lifesteal')) v += 0.9 * w.heal;
  if (u.token) v *= u.cardId === 'toy_t03' ? 0.95 : 0.82;
  if (u.canAttack && !u.attacked && idx === 0) v += u.atk * 0.18;
  for (const e of card.effects) {
    if (e.trigger === 'onDeath' && e.effect === 'summonToken') {
      const t = getCard(e.tokenId);
      v += e.value * (t.atk * 1.05 + t.hp * 0.85 +
        (t.keywords.includes('guard') ? 1.6 : 0)) * 0.62 * w.deathTrigger * w.token;
    }
    if (e.trigger === 'onTurnEnd' && e.effect === 'summonToken') {
      const need = Number(/^allyCount>=(\d+)$/.exec(e.condition || '')?.[1] ?? 3);
      v += (st.board[idx].length >= need ? 2.3 : 0.6) * w.token;
    }
    if (e.trigger === 'onAllyDeath')
      v += Math.min(3, st.board[idx].length - 1) * 0.5 * w.knight;
    if (e.trigger === 'onSpellPlay') v += 1.1 * w.spell;
    if (e.trigger === 'onDeath' && e.effect === 'draw') v += 1.3 * w.draw;
    if (e.trigger === 'onDeath' && e.effect === 'damageLeader') v += 0.9 * w.face;
    if (e.trigger === 'onTurnEnd' && e.condition === 'destroyedCount>=5')
      v += (st.destroyed[idx] >= 5 ? 2.4 : st.destroyed[idx] >= 3 ? 1.0 : 0.35) * w.token;
    if (e.trigger === 'onTurnEnd' && e.condition === 'handCount<=2') v += 1.0 * w.draw;
    if (e.trigger === 'onTurnEnd' && e.effect === 'buffSelf') v += 0.8;
    if (e.trigger === 'static' && e.effect === 'grantKeyword')
      v += Math.max(0, st.board[idx].length - 1) * 0.55 * w.summon;
    if (e.trigger === 'onAttackLeader') v += 1.2 * w.removal;
    if (e.effect === 'grantLeaderAura' &&
        e.auraKind === 'drawOnFirstDeckDeath' &&
        !st.leaderAuras[idx].some(a => a.id === e.auraId)) v += 1.4 * w.draw;
    if (e.effect === 'grantLeaderAura' &&
        e.auraKind === 'drawIfHandLowAtTurnStart' &&
        !st.leaderAuras[idx].some(a => a.id === e.auraId)) v += 1.3 * w.draw;
    if (e.trigger === 'onTurnEnd' && e.effect === 'healOtherAllies')
      v += Math.min(3, st.board[idx].length - 1) * 0.5 * w.heal;
    if (e.trigger === 'onTurnEnd' && e.effect === 'damageRandomEnemy')
      v += 1.7 * w.removal;
    if (e.trigger === 'onTurnStart' && e.effect === 'buffSelf')
      v += 1.9 * w.summon;
    if (e.effect === 'summonCopy') v += 1.2 * w.summon;
    if (e.effect === 'modifyStats') v += 0.8 * w.spell;
  }
  return v;
}
function simHandCardValue(entry, w) {
  if (entry.unknown || !entry.cardId) return 1.7;
  const card = simCard(entry.cardId, entry.level);
  if (card.kind === 'unit') {
    let v = card.atk * 1.05 + card.hp * 0.85 +
      (card.keywords.includes('guard') ? 1.6 * w.guard : 0) +
      (card.keywords.includes('rush') ? 0.7 : 0) +
      (card.keywords.includes('guardPierce') ? 1.1 : 0);
    for (const e of card.effects) {
      if (e.effect === 'draw') v += 1.6 * w.draw;
      if (e.effect === 'healLeader') v += 1.0 * w.heal;
      if (e.effect === 'buffAtk') v += 1.2 * w.summon;
      if (e.effect === 'damage' && e.trigger === 'onSummon') v += 0.8 * w.removal;
      if (e.trigger === 'onDeath') v += 1.2 * w.deathTrigger;
      if (e.trigger === 'onTurnEnd') v += 1.4 * w.token;
      if (e.effect === 'grantLeaderAura') v += 1.6 * w.token;
      if (e.trigger === 'onAllyDeath') v += 0.9 * w.knight;
      if (e.effect === 'summonCopy') v += 2.2 * w.summon;
      if (e.effect === 'modifyStats') v += 1.1 * w.spell;
      if (e.trigger === 'onTurnStart') v += 1.8 * w.summon;
    }
    return v;
  }
  let v = 1.2;
  for (const e of card.effects) {
    if (e.effect === 'damage') v += (e.target === 'allEnemyUnits' ? 2.6 : e.value * 0.95) * w.removal;
    if (e.effect === 'buff') v += 2.4 * w.spell;
    if (e.effect === 'draw') v += e.value * 1.5 * w.draw;
    if (e.effect === 'healLeader') v += 1.6 * w.heal;
    if (e.effect === 'bounce') v += 2.2 * w.removal;
    if (e.effect === 'summonToken') v += e.value * 1.5 * w.token * w.fusion;
    if (e.effect === 'resurrect') v += 2.6 * w.resurrect;
    if (e.effect === 'destroyUnit') v += 4.2 * w.removal;
    if (e.effect === 'destroyBoth') v += 3.4 * w.removal;
    if (e.effect === 'destroyAllyAndDraw') v += 2.8 * w.draw;
    if (e.effect === 'fuseDolls') v += 2.4 * w.token * w.fusion;
    if (e.effect === 'generateRandom') v += e.value * 1.5 * w.draw;
    if (e.effect === 'returnGraveyardToDeck') v += 1.6 * w.draw;
    if (e.effect === 'summonByDestroyed') v += 2.8 * w.token;
    if (e.effect === 'destroyBothAndDraw') v += 4.6 * w.removal;
    if (e.effect === 'tieredEnemyBlast') v += 4.4 * w.removal;
    if (e.effect === 'drawThenBottom') v += 3.4 * w.draw;
    if (e.effect === 'damageDrawIfDestroyed') v += e.value * 0.95 * w.removal + 0.8 * w.draw;
    if (e.effect === 'drawUpTo') v += 3.2 * w.draw;
    if (e.effect === 'destroyAllUnits') v += 3.6 * w.removal;
    if (e.effect === 'swapBoards') v += 3.4 * w.removal;
    if (e.effect === 'destroyRandomEnemyUnit') v += 4.0 * w.removal;
    if (e.effect === 'grantLeaderAura') v += 2.8 * w.token;
  }
  return v;
}
export function evaluateSim(st, w) {
  if (st.winner === 'self') return 10000 + st.hp[0];
  if (st.winner === 'opp') return -10000 - st.hp[1];
  if (st.winner === 'draw') return -500;
  let s = 0;
  // リーダーHP（低HPほど重い）
  const hpTerm = (hp, maxHp) => hp * 0.55 + (hp <= 8 ? hp * 0.35 : 0) +
    (hp <= 4 ? hp * 0.5 : 0);
  s += (hpTerm(st.hp[0], st.maxHp[0]) - hpTerm(st.hp[1], st.maxHp[1])) *
    (0.45 + 0.55 * w.face);
  // 盤面
  for (let idx = 0; idx < 2; idx++) {
    const sign = idx === 0 ? 1 : -1;
    let board = 0;
    for (const u of st.board[idx]) board += simUnitValue(st, idx, u, w);
    // 人形合成の素材管理: 小型人形の組は次ターン開始時に合体人形になる
    if (isFusionIdx(st, idx)) {
      const dolls = st.board[idx].filter(u => u.cardId === 'toy_t01').length;
      board += Math.floor(dolls / 2) * 2.7 * w.fusion +
        (dolls % 2) * 0.45 * w.fusion;
    }
    s += sign * board;
    // 墓地再召喚の潜在価値
    const grave = simEligibleGrave(st, idx, 3)
      .slice(0, 3)
      .reduce((a, g) => { const c = simCard(g.cardId, g.level);
        return a + (c.atk + c.hp) * 0.07; }, 0);
    s += sign * grave * w.resurrect;
    s += sign * Math.min(6, st.destroyed[idx]) * 0.07; // 破壊累計の伸びしろ
    if (st.destroyed[idx] >= 5) s += sign * 0.55; // 累計破壊条件の達成
    else if (st.destroyed[idx] >= 3) s += sign * 0.22;
    if (st.leaderIds[idx] === 'doll-girl') s += sign * st.gauge[idx] * 0.4;
    // Phase 08: 付与済み永続効果の将来価値（本体不在でも残る）
    for (const aura of st.leaderAuras[idx]) {
      if (aura.kind === 'drawOnFirstDeckDeath')
        s += sign * 2.4 * w.draw;
      else if (aura.kind === 'drawIfHandLowAtTurnStart')
        s += sign * 2.2 * w.draw;
      else if (aura.kind === 'dotEnemyLeader')
        s += sign * (aura.value ?? 2) * 1.5 * w.face;
      else if (aura.kind === 'healAtTurnEnd')
        s += sign * 1.6 * w.heal;
      else if (aura.kind === 'redMoonContract')
        s += sign * (st.dayNight?.phase === 'night' ? 3.2 : 1.8);
      else if (aura.kind === 'primalBloodContract')
        s += sign * 2.2;
      else if (aura.kind === 'bloodCalamity')
        s += sign * 2.4 * w.removal;
      else
        s += sign * (st.destroyed[idx] >= 5 ? 2.6 :
          st.destroyed[idx] >= 3 ? 1.4 : 0.8) * w.token;
    }
  }
  // 防壁と突破・致死圏
  const selfAtk = st.board[0].reduce((a, u) => a + u.atk, 0);
  const oppAtk = st.board[1].reduce((a, u) => a + u.atk, 0);
  const selfReadyAtk = st.board[0]
    .filter(u => u.canAttack && !u.attacked).reduce((a, u) => a + u.atk, 0);
  const oppGuards = st.board[1].filter(u => u.keywords.includes('guard'));
  const selfGuards = st.board[0].filter(u => u.keywords.includes('guard'));
  if (!oppGuards.length && selfAtk > 0)
    s += Math.min(2.2, selfAtk * 0.16) * w.guardBreak * w.face;
  // Phase 06.7 D案: 防壁ロック評価（探索の複数手突破判断に効く）
  // - 防壁へ与えたダメージ進捗を価値化（集中攻撃・スペル併用を評価）
  // - 攻撃可能ユニットが防壁に阻害されている状態へペナルティ
  // - 自盤面満杯時は突破価値引上げ、膠着継続で補正（上限付き）
  // - 突破後にリーダー攻撃が可能になる見込みを加算
  const guardLockTerm = (idx) => {
    const foe = 1 - idx;
    const guards = st.board[foe].filter(u => u.keywords.includes('guard'));
    if (!guards.length) return 0;
    const ready = st.board[idx].filter(u => u.canAttack && !u.attacked);
    const readyAtk = ready.reduce((a, u) => a + u.atk, 0);
    const guardHp = guards.reduce((a, u) => a + u.hp, 0);
    const damaged = guards.reduce((a, u) => a + Math.max(0, u.maxHp - u.hp), 0);
    const stale = idx === 0 ? Math.min(5, st.stalemate ?? 0) : 0;
    // 残りHPへのペナルティ形式（ダメージ進捗と突破の両方で単調に改善し、
    // 「傷ついた防壁を残す方が得」という逆転を防ぐ）
    let v = -guardHp * (1.0 + stale * 0.3) * w.guardBreak + damaged * 0.15 * w.guardBreak;
    v -= Math.min(6, readyAtk * 0.42 + Math.max(0, ready.length - 1) * 0.5) *
      w.guardBreak;
    if (st.board[idx].length >= 5) v -= 1.8 * w.guardBreak;
    if (readyAtk >= guardHp && ready.length > 1)
      v += (readyAtk - guardHp) * 0.55 * w.guardBreak * w.face; // 突破後リーサル圏
    v += stale * 0.0; // 膠着自体は減点せず、進捗の価値を上げる形で反映
    return v;
  };
  s += guardLockTerm(0) - guardLockTerm(1) * 0.7;
  if (!selfGuards.length && oppAtk > 0)
    s -= Math.min(2.2, oppAtk * 0.16) * w.guard;
  if (!oppGuards.length && selfReadyAtk >= st.hp[1]) s += 60; // 致死圏
  else if (!oppGuards.length && selfAtk >= st.hp[1]) s += 7 * w.face;
  if (!selfGuards.length && oppAtk >= st.hp[0]) s -= 7;
  // 手札・マナ・山札
  s += st.hand.reduce((a, e) => a + simHandCardValue(e, w), 0) * 0.34;
  s -= st.oppHandCount * 1.75;
  s += st.mana * 0.12;
  if (st.deckCount[0] <= 2) s -= (3 - st.deckCount[0]) * 0.5;
  if (st.deckCount[1] <= 2) s += (3 - st.deckCount[1]) * 0.5;
  // 覚醒予約（次ターン開始時の盤面制圧を先取り評価）
  const bs = st.bossState;
  if (bs?.kind === 'final' && bs.awakeningReserved && !bs.awakeningUsed) {
    const ownerIdx = actualSide(st, 0) === bs.side ? 0 : 1;
    const space = Math.max(0, 5 - st.board[ownerIdx].length);
    const gain = Math.min(3, space) * 3.4 +
      st.board[ownerIdx].length * 1.1;
    s += (ownerIdx === 0 ? 1 : -1) * gain * 0.8 * w.awakening;
  }
  // Phase 54: 血晶・夜累計・自傷累計の評価（従来 simResolveDeaths 内へ
  // 誤配置され未定義変数で例外になっていた断片を評価関数へ移設）
  if (st.dayNight) {
    for (let idx = 0; idx < 2; idx++) {
      const sign = idx === 0 ? 1 : -1;
      const bc = st.dayNight.bloodCrystal[idx];
      if (bc !== null && bc !== undefined) s += sign * bc * 0.45;
      s += sign * Math.min(6, st.dayNight.nightTurns[idx]) * 0.18;
      s += sign * Math.min(5, st.dayNight.selfHarmCount[idx]) * 0.12;
    }
  }
  if (st.law === 'endless-play') {
    const pIdx = st.side === 0 ? 0 : 1;
    s += (pIdx === 0 ? 1 : -1) * st.lawCounter * 0.35;
  }
  return s;
}

// ---------- 探索 ----------
export function searchBestAction(obs, legalActions, style = 'balanced', options = {}) {
  const tactic = tacticFor(obs, style, options);
  const w = tactic.weights;
  const root = buildSimState(obs);
  const started = performance.now();
  const stats = { nodes: 0, depth: tactic.depth, nodeLimit: tactic.nodeLimit,
    timeMs: tactic.timeMs, elapsedMs: 0, candidates: 0, score: null,
    endTurnScore: null, truncated: false, enemyId: tactic.enemyId };
  let lastTimeCheckNodes = 0;
  const overLimit = () => {
    if (stats.nodes >= tactic.nodeLimit) return true;
    if (stats.nodes - lastTimeCheckNodes >= 128) {
      lastTimeCheckNodes = stats.nodes;
      if (performance.now() - started > tactic.timeMs) return true;
    }
    return false;
  };
  // 候補を1手評価で並べ、上位＋ターン終了＋致死攻撃だけを深く読む
  const ordered = (st, topK) => {
    const acts = simLegalActions(st);
    const scored = acts.map(a => {
      const next = cloneSim(st);
      simApply(next, a);
      stats.nodes += 1;
      return { a, next, v: evaluateSim(next, w) };
    }).sort((x, y) => y.v - x.v ||
      (JSON.stringify(x.a) < JSON.stringify(y.a) ? -1 : 1));
    const keep = scored.slice(0, topK);
    for (const item of scored)
      if (item.a.type === 'endTurn' && !keep.includes(item)) keep.push(item);
    return keep;
  };
  const dfs = (st, depth) => {
    if (st.winner || st.ended || depth <= 0) return evaluateSim(st, w);
    if (overLimit()) { stats.truncated = true; return evaluateSim(st, w); }
    let best = -Infinity;
    for (const { a, next } of ordered(st, 9)) {
      const v = a.type === 'endTurn' ? evaluateSim(next, w) : dfs(next, depth - 1);
      if (v > best) best = v;
      if (stats.truncated) break;
    }
    return best === -Infinity ? evaluateSim(st, w) : best;
  };
  const rootCandidates = ordered(root, 14);
  stats.candidates = rootCandidates.length;
  let best = null, bestValue = -Infinity;
  // ターン終了を先に評価し、時間切れでも「待機」との比較基準を確保する
  rootCandidates.sort((x, y) =>
    (y.a.type === 'endTurn') - (x.a.type === 'endTurn'));
  for (const { a, next, v } of rootCandidates) {
    const value = a.type === 'endTurn' ? v : dfs(next, tactic.depth - 1);
    if (a.type === 'endTurn') stats.endTurnScore = value;
    if (value > bestValue + 1e-9) { bestValue = value; best = a; }
    if (stats.truncated && best) break;
  }
  stats.score = bestValue === -Infinity ? null : bestValue;
  stats.elapsedMs = +(performance.now() - started).toFixed(2);
  // 合法手リストに実在する行動だけを返す（手札index等の整合を保証）
  const legalKeys = new Map(legalActions.map(a => [JSON.stringify(a), a]));
  const chosen = best ? legalKeys.get(JSON.stringify(best)) : null;
  return { action: chosen ?? null, stats };
}

let lastSearchStats = null;
export function getLastSearchStats() { return lastSearchStats; }

// 改善AIの入口。敵リーダー側では探索AI、それ以外（プレイヤー側
// プロキシ）は従来のルールAIを使う。options.search で明示切替できる。
export function chooseAction(obs, legalActions, style = 'balanced', options = {}) {
  if (!legalActions.length) return null;
  if (legalActions[0].type === 'mulligan')
    return chooseActionLegacy(obs, legalActions, style);
  const isEnemySide = !!ENEMY_MAP[obs.self?.leader];
  const useSearch = options.search !== undefined ? options.search : isEnemySide;
  if (!useSearch) return chooseActionLegacy(obs, legalActions, style);
  try {
    const { action, stats } = searchBestAction(obs, legalActions, style, options);
    lastSearchStats = stats;
    if (action) return action;
  } catch { /* 探索失敗時は従来AIへフォールバック（合法手のみ返す） */ }
  return chooseActionLegacy(obs, legalActions, style);
}
export function chooseActionWithStats(obs, legalActions, style = 'balanced', options = {}) {
  const action = chooseAction(obs, legalActions, style, options);
  return { action, stats: lastSearchStats };
}
