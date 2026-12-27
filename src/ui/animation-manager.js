// AnimationManager: エンジンの公開イベント列を受信し、表示専用の演出
// ステップ列へ変換して順序どおり再生する共通基盤。
// - ゲーム状態・合法手・乱数・報酬には触れない（イベントは読み取りのみ）。
// - 対象不在・不発時は成功演出を計画しない。
// - 世代（generation）が変わったらキューとタイマーを破棄する。
// - ヘッドレス/AIでは生成しないか、disabled マネージャを使うことで
//   描画処理を完全に無効化できる。
import {
  CARD_ANIMATION_DEFS, animationDefFor, rarityAnimation, animationDuration,
  spellVfxDefFor, vfxRecipeFor,
} from '../data/animation-defs.js';

const stepBase = (kind, ev, extra = {}) => ({
  kind, seq: ev.seq ?? null, side: ev.side ?? null,
  cardId: extra.cardId ?? ev.cardId ?? null,
  uid: extra.uid ?? ev.uid ?? null,
  targetUid: extra.targetUid ?? ev.targetUid ?? null,
  targetUids: extra.targetUids ?? null,
  amount: extra.amount ?? ev.amount ?? null,
  amountAtk: extra.amountAtk ?? null,
  amountHp: extra.amountHp ?? null,
  motif: extra.motif ?? null,
  vfx: extra.vfx ?? null,
  sourceCardId: extra.sourceCardId ?? ev.sourceCardId ?? null,
  label: extra.label ?? '',
  rarity: extra.rarity ?? 'N',
  duration: 0,
  ...extra.overrides,
});

// イベント列 → 演出ステップ列（純関数。入力イベントは変更しない）。
// cardInfo(cardId) は {rarity, name, keywords} を返す任意関数。
// seenCutins は戦闘内で再生済みカットインの Set（呼び出し側が保持）。
export function planAnimationSteps(events, {
  mode = 'normal', cardInfo = () => null, seenCutins = new Set(),
} = {}) {
  if (mode === 'skip' || !Array.isArray(events) || !events.length) return [];
  const infoOf = cardId => {
    if (!cardId) return null;
    try { return cardInfo(cardId); } catch { return null; }
  };
  const rarityOf = cardId =>
    animationDefFor(cardId)?.rarity || infoOf(cardId)?.rarity || 'N';
  const nameOf = cardId => infoOf(cardId)?.name || cardId || '';
  const steps = [];
  const push = (kind, ev, extra = {}) => {
    const s = stepBase(kind, ev, extra);
    s.duration = animationDuration(s.rarity, mode, extra.baseDuration ?? null);
    steps.push(s);
    return s;
  };
  // 同一バッチ内の後続イベント参照（不発判定・強化値の先読み用）
  const following = (i, pred) => {
    for (let j = i + 1; j < events.length; j++) {
      if (events[j].type === 'card_played') return null;
      if (pred(events[j])) return events[j];
    }
    return null;
  };
  let lastPlayed = null; // {cardId, side}
  let stormHits = 0, pageDraws = 0, toyBoxTokens = 0;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    switch (ev.type) {
      case 'card_played': {
        lastPlayed = { cardId: ev.cardId, side: ev.side };
        const def = animationDefFor(ev.cardId);
        // 再召喚スペルは、実際に再召喚が成立した場合のみ固有演出を出す
        const resurrected = following(i, e =>
          e.type === 'summon' && e.resurrect && e.side === ev.side);
        if (ev.cardId === 'toy_s03' && resurrected) {
          const targets = events.slice(i + 1)
            .filter(e => e.type === 'summon' && e.resurrect && e.side === ev.side)
            .map(e => e.uid);
          push('night-dim', ev, { motif: 'night-theater', rarity: 'SR', vfx: vfxRecipeFor('toy_s03'),
            targetUids: targets, label: def.effectLabel, baseDuration: 620 });
        } else if (ev.cardId === 'toy_s02' && resurrected) {
          push('repair-phantom', ev, { motif: 'repair', rarity: 'R', vfx: vfxRecipeFor('toy_s02'),
            uid: resurrected.uid, overrides: { phantomCardId: resurrected.cardId },
            label: def.effectLabel, baseDuration: 520 });
        }
        push('card-use', ev, { rarity: rarityOf(ev.cardId),
          label: nameOf(ev.cardId), baseDuration: 300 });
        break;
      }
      case 'summon': {
        const def = animationDefFor(ev.cardId);
        const rarity = ev.token ? 'TOKEN' : rarityOf(ev.cardId);
        if (ev.cardId === 'toy_u07' && ev.source === 'hand' &&
            !seenCutins.has('toy_u07')) {
          seenCutins.add('toy_u07');
          const buff = following(i, e =>
            e.type === 'buff' && e.uid === ev.uid && e.source === 'buffByDestroyed');
          const bonus = buff ? (buff.amount ?? buff.amountAtk ?? 0) : 0;
          push('cutin', ev, { motif: 'crown', rarity: 'UR',
            amount: bonus, label: `${nameOf(ev.cardId)}　破壊累計強化 +${bonus}/+${bonus}`,
            baseDuration: 1300 });
        }
        if (ev.resurrect) {
          const spell = lastPlayed?.side === ev.side ? lastPlayed.cardId : null;
          push('resummon', ev, { rarity,
            motif: ev.source === 'boss:repair' ? 'boss-repair'
              : spell === 'toy_s03' ? 'night-theater'
              : spell === 'toy_s02' ? 'repair' : def?.motif || 'paper',
            vfx: vfxRecipeFor(spell || ev.cardId),
            label: `${nameOf(ev.cardId)} 再召喚`, baseDuration: 460 });
        } else if (ev.source === 'doll-fusion') {
          // 合体人形の出現は doll-fusion ステップで再生済み
        } else {
          // おもちゃ箱から実際に生成された小型人形（最大2体）だけに箱演出を付ける。
          // 満杯で不発の場合は token summon 自体が無いため成功演出は出ない。
          const boxDef = ev.token && toyBoxTokens < 2 &&
            lastPlayed?.cardId === 'toy_s01' && lastPlayed.side === ev.side
            ? spellVfxDefFor('toy_s01') : null;
          push(ev.token ? 'token-summon' : 'summon', ev, { rarity,
            cardId: boxDef ? 'toy_s01' : undefined,
            sourceCardId: boxDef ? 'toy_s01' : undefined,
            motif: ev.source === 'boss:awakening' ? 'boss-awakening'
              : boxDef?.motif || def?.motif || 'paper',
            vfx: boxDef ? boxDef.vfx
              : ev.cardId === 'toy_u07' ? vfxRecipeFor(ev.cardId)
              : ['summon_circle', 'paper_fragments'],
            label: boxDef ? boxDef.effectLabel
              : ev.source === 'boss:awakening' ? '忘れられたお友達'
              : def?.summonLabel || `${nameOf(ev.cardId)} 登場`,
            baseDuration: boxDef ? (toyBoxTokens++ ? 240 : boxDef.duration)
              : ev.source === 'boss:awakening' ? 240
              : ev.token ? 300 : null });
          const kw = infoOf(ev.cardId)?.keywords || [];
          if (kw.includes('guard') && ev.source !== 'boss:awakening')
            push('guard', ev, { rarity, motif: def?.motif || 'shield',
              vfx: ['shield_aura'],
              label: def?.guardLabel || '防壁', baseDuration: 320 });
        }
        break;
      }
      case 'buff_others': {
        const targets = Array.isArray(ev.targetUids) ? ev.targetUids : [];
        if (!targets.length) break; // 実際に強化された味方がいなければ出さない
        const def = animationDefFor(ev.sourceCardId);
        push('buff-others', ev, {
          cardId: ev.sourceCardId ?? null, uid: ev.sourceUid ?? null,
          targetUids: [...targets], amount: ev.amount ?? 0,
          amountAtk: ev.amount ?? 0,
          motif: def?.motif || 'buff', rarity: rarityOf(ev.sourceCardId),
          vfx: vfxRecipeFor(ev.sourceCardId),
          label: def?.effectLabel || '全体強化',
          overrides: { perTargetLabel: `攻撃力+${ev.amount ?? 0}` },
        });
        break;
      }
      case 'buff': {
        const def = animationDefFor(ev.cardId);
        const atk = ev.amountAtk ?? ev.amount ?? 0;
        const hp = ev.amountHp ?? ev.amount ?? 0;
        const knight = ev.cardId === 'toy_u06' && ev.source === 'onAllyDeath';
        const king = ev.source === 'buffByDestroyed';
        const spellDef = spellVfxDefFor(ev.sourceCardId);
        push('buff', ev, { amountAtk: atk, amountHp: hp, amount: atk,
          cardId: spellDef ? ev.sourceCardId : ev.cardId,
          motif: knight ? 'gear' : spellDef?.motif || def?.motif || 'buff',
          vfx: knight ? vfxRecipeFor('toy_u06')
            : spellDef ? spellDef.vfx : ['buff_gold'],
          rarity: spellDef ? spellDef.rarity : rarityOf(ev.cardId),
          label: knight ? def.effectLabel
            : spellDef ? spellDef.effectLabel
            : king ? `破壊累計強化 +${atk}/+${hp}` : '強化',
          overrides: { perTargetLabel: `+${atk}/+${hp}`,
            targetCardId: ev.cardId },
          baseDuration: spellDef ? spellDef.duration
            : king && atk === 0 ? 260 : null });
        break;
      }
      case 'boss_buff': { // 旧イベント互換（Phase 03.3G以前の記録再生用）
        const targets = Array.isArray(ev.units) ? ev.units : [];
        if (targets.length)
          push('buff-others', ev, { targetUids: [...targets], amount: 1,
            amountAtk: 1, amountHp: 1, motif: 'buff', rarity: 'SR',
            label: 'ボスの全体強化',
            overrides: { perTargetLabel: '+1/+1' } });
        break;
      }
      case 'doll_fusion': {
        // 人形合成: 小型人形2体の集結 → 光の粒子 → 合体人形の出現。
        // 後続の summon/token_generated（source=doll-fusion）はこの
        // ステップに含めるため個別ステップを作らない。
        push('doll-fusion', ev, { motif: 'doll-fusion', rarity: 'SR',
          cardId: 'toy_t03', uid: ev.uid,
          label: '人形合成！ 合体人形が誕生した',
          overrides: { materialUids: Array.isArray(ev.materialUids)
              ? [...ev.materialUids] : [],
            perTargetLabel: '合体人形 3/3・即時攻撃' },
          baseDuration: 900 });
        break;
      }
      case 'boss_awakening_reserved': {
        // HP50%到達時の覚醒予告（発動は次の自身ターン開始時）
        push('boss-awakening-warning', ev, { motif: 'boss-awakening',
          rarity: 'SR', label: `覚醒予告「${ev.awakeningName || '忘れられたお友達'}」`,
          overrides: { perTargetLabel: '次のターンに覚醒…' },
          baseDuration: 680 });
        break;
      }
      case 'boss_awakening_start': {
        // 背景暗転＋立ち絵拡大＋専用セリフ。後続のクマ召喚・全体強化まで
        // 暗転を維持する（dimDuration は計画後に加算する）。
        push('boss-awakening-start', ev, { motif: 'boss-awakening',
          rarity: 'UR', label: '「もう、ひとりにはなりたくない……！」',
          overrides: { perTargetLabel: `覚醒「${ev.awakeningName || '忘れられたお友達'}」` },
          baseDuration: 860 });
        break;
      }
      case 'enemy_awakening': {
        // Phase 54 ロゼリア覚醒: 暗転＋覚醒立ち絵カットイン（表示専用）。
        // 後続の血晶獲得・強制夜化イベントは通常ステップで続く。
        push('boss-awakening-start', ev, { motif: 'boss-awakening',
          rarity: 'UR',
          label: ev.formName ? `覚醒「紅月の覚醒」` : '覚醒',
          overrides: { perTargetLabel: ev.formName
            ? `「${ev.formName}」HP ${Math.max(ev.hp ?? 0, 0)}/${ev.maxHp ?? ''}・強制的に夜へ`
            : '覚醒した' },
          baseDuration: 900 });
        break;
      }
      case 'leader_passive_trigger': {
        // Phase 54: 疾走付与のみラベル表示（ダメージ・回復は後続
        // イベントの通常ステップで表示し二重演出にしない）
        if (ev.passive === 'moonRule')
          push('skill', ev, { motif: 'skill', uid: ev.uid,
            label: '月下の支配：疾走付与', baseDuration: 360 });
        break;
      }
      case 'boss_awakening': {
        const targets = Array.isArray(ev.units) ? ev.units : [];
        push('boss-awakening-buff', ev, {
          targetUids: [...targets],
          amount: ev.amountAtk ?? 1, amountAtk: ev.amountAtk ?? 1,
          amountHp: ev.amountHp ?? 2, motif: 'boss-awakening', rarity: 'SR',
          label: '味方ユニット全体強化',
          overrides: { perTargetLabel: `+${ev.amountAtk ?? 1}/+${ev.amountHp ?? 2}`,
            summonedUids: Array.isArray(ev.summonedUids) ? [...ev.summonedUids] : [] },
          baseDuration: 680 });
        break;
      }
      case 'game_end': {
        // 最終ボス敗北時: 光の消失＋絵本を閉じる演出（表示専用）
        if (ev.boss === 'final' && ev.winner === 0)
          push('boss-defeat', ev, { side: 1, motif: 'boss-defeat',
            rarity: 'SR', label: '絵本が閉じていく…', baseDuration: 980 });
        break;
      }
      case 'heal_leader': {
        const def = animationDefFor(ev.sourceCardId);
        push('heal', ev, { cardId: ev.sourceCardId ?? null,
          motif: def?.motif || 'heal', rarity: rarityOf(ev.sourceCardId),
          vfx: vfxRecipeFor(ev.sourceCardId).length ? vfxRecipeFor(ev.sourceCardId) : ['heal_green'],
          label: def?.effectLabel || '回復',
          overrides: { perTargetLabel: `HP +${ev.amount ?? 0}` } });
        break;
      }
      case 'attack_unit':
      case 'attack_leader': {
        const def = animationDefFor(ev.cardId);
        push('attack', ev, { rarity: rarityOf(ev.cardId),
          motif: def?.attackMotif || 'impact',
          vfx: ['slash_gold', 'impact_flash'],
          label: def?.attackLabel || '攻撃',
          amount: ev.dealt ?? ev.amount ?? null,
          overrides: { taken: ev.taken ?? null,
            targetCardId: ev.targetCardId ?? null,
            targetKind: ev.type === 'attack_leader' ? 'leader' : 'unit' } });
        const targetKw = infoOf(ev.targetCardId)?.keywords || [];
        if (ev.type === 'attack_unit' && targetKw.includes('guard'))
          push('guard', ev, { uid: ev.targetUid, cardId: ev.targetCardId,
            motif: animationDefFor(ev.targetCardId)?.motif || 'shield',
            vfx: ['shield_aura'],
            rarity: rarityOf(ev.targetCardId), label: '防壁',
            baseDuration: 300 });
        break;
      }
      case 'damage': {
        const spellDef = spellVfxDefFor(ev.sourceCardId);
        const stormFollow = ev.sourceCardId === 'neu_s02' && stormHits++ > 0;
        push('damage', ev, {
          cardId: spellDef ? ev.sourceCardId : ev.cardId,
          motif: spellDef?.motif || 'impact',
          vfx: spellDef ? spellDef.vfx : ['impact_flash'],
          rarity: spellDef ? spellDef.rarity : 'N',
          label: spellDef ? `${spellDef.effectLabel} -${ev.amount ?? ''}`
            : `-${ev.amount ?? ''}`,
          overrides: { targetCardId: ev.cardId },
          baseDuration: spellDef ? (stormFollow ? 180 : spellDef.duration) : 320 });
        break;
      }
      case 'fatigue':
        push('damage', ev, { motif: 'impact', label: `疲労 -${ev.amount ?? ''}`,
          overrides: { targetKind: 'leader' }, baseDuration: 320 });
        break;
      case 'unit_died': {
        const def = animationDefFor(ev.cardId);
        push('death', ev, { rarity: rarityOf(ev.cardId),
          motif: def?.motif || 'paper', vfx: ['paper_fragments'],
          label: def?.deathLabel || `${nameOf(ev.cardId)} 破壊` });
        break;
      }
      case 'draw': {
        if (ev.reason === 'initial') break;
        const pageDef = ev.reason === 'effect' &&
          lastPlayed?.cardId === 'neu_s05' && lastPlayed?.side === ev.side
          ? spellVfxDefFor('neu_s05') : null;
        push('draw', ev, { cardId: pageDef ? 'neu_s05' : null,
          motif: pageDef?.motif || 'card',
          vfx: pageDef ? pageDef.vfx : null,
          label: pageDef ? pageDef.effectLabel : 'ドロー',
          baseDuration: pageDef ? (pageDraws++ ? 220 : pageDef.duration) : 340 });
        break;
      }
      case 'leader_skill':
        push('skill', ev, { motif: 'skill', label: ev.name || 'リーダースキル',
          baseDuration: 420 });
        break;
      case 'bounce':
      case 'bounce_burn':
      case 'token_vanished': {
        if (ev.type === 'token_vanished' && ev.reason !== 'bounce') break;
        const spellDef = spellVfxDefFor(ev.sourceCardId);
        push('bounce', ev, { cardId: spellDef ? ev.sourceCardId : ev.cardId,
          motif: spellDef?.motif || 'paper',
          vfx: spellDef ? spellDef.vfx : ['paper_fragments'],
          rarity: spellDef ? spellDef.rarity : 'N',
          label: spellDef ? `${spellDef.effectLabel}（${nameOf(ev.cardId)}）`
            : `${nameOf(ev.cardId)} 手札へ戻る`,
          overrides: { targetCardId: ev.cardId },
          baseDuration: spellDef ? spellDef.duration : 360 });
        break;
      }
      case 'transform':
        push('transform', ev, { cardId: ev.toCardId, rarity: rarityOf(ev.sourceCardId),
          motif: 'transform', label: `変身：${nameOf(ev.fromCardId)} → ${nameOf(ev.toCardId)}`,
          overrides: { targetCardId: ev.toCardId }, baseDuration: 520 });
        break;
      case 'destroy_unit':
        push('destroy-unit', ev, { rarity: rarityOf(ev.sourceCardId),
          motif: 'destroy', label: `${nameOf(ev.cardId)} 確定破壊`,
          overrides: { targetCardId: ev.cardId }, baseDuration: 420 });
        break;
      case 'sacrifice':
        push('sacrifice', ev, { rarity: rarityOf(ev.sourceCardId),
          motif: 'sacrifice', label: `${nameOf(ev.cardId)} 犠牲`,
          overrides: { targetCardId: ev.cardId }, baseDuration: 380 });
        break;
      case 'generate_card':
        // 敵の生成カード内容は演出でも出さない（裏面表示側で処理）
        push('generate-card', ev, { cardId: ev.side === 0 ? ev.cardId : null,
          rarity: rarityOf(ev.sourceCardId), motif: 'generate',
          label: ev.side === 0 ? `${nameOf(ev.cardId)} 生成` : 'カード生成',
          baseDuration: 420 });
        break;
      case 'return_to_hand':
        push('return-to-hand', ev, { rarity: rarityOf(ev.sourceCardId),
          motif: 'graveyard-return', label: `${nameOf(ev.cardId)} 手札へ`,
          baseDuration: 440 });
        break;
      case 'return_to_deck':
        push('return-to-deck', ev, { cardId: ev.sourceCardId ?? null,
          rarity: rarityOf(ev.sourceCardId), motif: 'deck-repair',
          label: `山札修復 ${ev.count ?? ev.cardIds?.length ?? 0}枚`,
          baseDuration: 500 });
        break;
      case 'heal_unit':
        push('heal-unit', ev, { rarity: rarityOf(ev.sourceCardId),
          motif: 'heal', label: `${nameOf(ev.cardId)} HP +${ev.amount ?? 0}`,
          overrides: { targetCardId: ev.cardId }, baseDuration: 380 });
        break;
      case 'damage_leader':
        push('damage-leader', ev, { rarity: rarityOf(ev.sourceCardId),
          motif: 'leader-damage', label: `リーダー -${ev.amount ?? 0}`,
          baseDuration: 380 });
        break;
      case 'fuse_dolls':
        push('fuse-dolls', ev, { motif: 'doll-fusion', rarity: 'R',
          cardId: 'toy_t03', uid: ev.uid,
          label: '人形合成！ 合体人形が誕生した',
          overrides: { materialUids: Array.isArray(ev.materialUids)
              ? [...ev.materialUids] : [] },
          baseDuration: 760 });
        break;
      case 'effect_fizzle':
        // 成功演出は出さず、不発であることだけを小さく示す
        if (['resurrect', 'summonToken', 'damage', 'buff', 'bounce', 'transform', 'destroy', 'sacrifice', 'generateCard', 'returnToHand', 'returnToDeck', 'healUnit', 'fuseDolls'].includes(ev.effect))
          push('fizzle', ev, { motif: 'fizzle', label: '効果は不発',
            baseDuration: 260 });
        break;
      default:
        break;
    }
  }
  // 夜の照明を弱める時間は、後続の再召喚ステップ分まで含める
  for (let i = 0; i < steps.length; i++) {
    if (steps[i].kind !== 'night-dim') continue;
    let extra = 0;
    for (let j = i + 1; j < steps.length && steps[j].kind !== 'card-use'; j++)
      if (steps[j].kind === 'resummon') extra += steps[j].duration;
    steps[i].dimDuration = steps[i].duration + extra + 200;
  }
  // 覚醒の暗転は、クマ召喚と全体強化のステップ終了まで維持する
  for (let i = 0; i < steps.length; i++) {
    if (steps[i].kind !== 'boss-awakening-start') continue;
    let extra = 0;
    for (let j = i + 1; j < steps.length; j++) {
      if (['token-summon', 'boss-awakening-buff'].includes(steps[j].kind))
        extra += steps[j].duration;
      if (steps[j].kind === 'boss-awakening-buff') break;
    }
    steps[i].dimDuration = steps[i].duration + extra + 160;
  }
  return steps;
}

export class AnimationManager {
  // playStep(step, generation) は Promise を返す表示側コールバック。
  // onCancel() は残留DOMの掃除用。
  constructor({ playStep, onCancel = null, mode = 'normal' } = {}) {
    this.playStep = playStep || (() => Promise.resolve());
    this.onCancel = onCancel;
    this.mode = mode;
    this.queue = [];
    this.running = false;
    this.generation = 0;
    this.seenCutins = new Set();
    this.log = [];       // 再生開始したステップの記録（検証用）
    this.skipped = 0;    // 省略モードで再生しなかったイベント数
    this._timers = new Set();
  }
  get enabled() { return this.mode !== 'skip'; }
  get pending() { return this.queue.length + (this.running ? 1 : 0); }
  setMode(mode) {
    this.mode = mode;
    if (mode === 'skip') this.cancel();
  }
  reset(generation) {
    this.cancel();
    this.generation = generation ?? this.generation;
    this.seenCutins = new Set();
    this.log = [];
    this.skipped = 0;
  }
  cancel() {
    this.generation++;
    this.queue = [];
    this.running = false;
    for (const t of this._timers) clearTimeout(t);
    this._timers.clear();
    this.onCancel?.();
  }
  // イベント列を受け取り、計画してキューへ積む。積んだステップ数を返す。
  enqueue(events, { generation = null, cardInfo = () => null } = {}) {
    if (generation !== null && generation !== this.generation) {
      // 新しい戦闘世代へ移行（カットイン再生済み状態もリセット）
      this.cancel();
      this.generation = generation;
      this.seenCutins = new Set();
      this.log = [];
    }
    if (!this.enabled) { this.skipped += events?.length || 0; return 0; }
    const steps = planAnimationSteps(events, {
      mode: this.mode, cardInfo, seenCutins: this.seenCutins });
    // 連鎖が長い場合はテンポ優先で各ステップを圧縮する
    if (steps.length > 6)
      for (const s of steps) s.duration = Math.max(110, Math.round(s.duration * 0.6));
    this.queue.push(...steps);
    this._pump();
    return steps.length;
  }
  async _pump() {
    if (this.running) return;
    const gen = this.generation;
    this.running = true;
    while (this.queue.length && gen === this.generation) {
      const step = this.queue.shift();
      this.log.push({ kind: step.kind, cardId: step.cardId, uid: step.uid,
        targetUid: step.targetUid, targetUids: step.targetUids,
        amount: step.amount, amountAtk: step.amountAtk,
        amountHp: step.amountHp, label: step.label, motif: step.motif,
        taken: step.taken ?? null, perTargetLabel: step.perTargetLabel ?? null,
        vfx: step.vfx ?? null, sourceCardId: step.sourceCardId ?? null,
        duration: step.duration, seq: step.seq });
      try {
        await Promise.race([
          Promise.resolve(this.playStep(step, gen)),
          new Promise(resolve => {
            const t = setTimeout(resolve, step.duration + 400);
            this._timers.add(t);
          }),
        ]);
      } catch { /* 表示側の失敗で戦闘を止めない */ }
    }
    if (gen === this.generation) this.running = false;
  }
}

// ヘッドレス/AIシミュレーション用: 描画を完全に無効化する。
export function createDisabledAnimationManager() {
  return new AnimationManager({ mode: 'skip', playStep: () => Promise.resolve() });
}

export { CARD_ANIMATION_DEFS, rarityAnimation };
