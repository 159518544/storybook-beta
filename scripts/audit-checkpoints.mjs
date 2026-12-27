// Phase03.1 回帰検証。固定シードの機械的な選択・ルールAI対戦。
import assert from 'node:assert/strict';
import { createProfile, createRun, availableNodes, buildBattleConfig, completeBattle,
  openBossPrep, closeBossPrep, bossPrepDeckEdit, openChest, restChoice, applyEventChoice,
  pendingExchangeOffers, applyExchange, validateDeckEdit, serializeCheckpoint,
  deserializeCheckpoint, prepareResume } from '../src/run/run.js';
import { EVENT_MAP, TEMP_BUFFS, CARD_META } from '../src/data/run-masters.js';
import { playHeadless } from '../src/session/session.js';

const count = Number(process.argv[2] ?? 100);
const summary = {runs:count, cleared:0, returned:0, battles:0, events:0, chest:0, rest:0,
  bossPrep:0, exchanges:0, roundTrips:0, abnormal:0};
for(let seed=1;seed<=count;seed++){
  let p=createProfile(), r=createRun(p,{seed});
  const roundTrip = () => {
    const old=p, oldRun=r;
    ({profile:p,run:r}=deserializeCheckpoint(serializeCheckpoint(p,r)));
    assert.deepEqual(p,old); assert.deepEqual(r,oldRun);
    summary.roundTrips++;
  };
  const edited = () => {
    const target = Object.values(r.tempBuffs).find(id=>r.deck.includes(id)) ?? r.deck[0];
    const deck = [...r.deck];
    for(let i=0;i<deck.length;i++){
      if(deck[i]!==target) continue;
      const replacement = p.unlockedCards.find(id=>id!==target && deck.filter(c=>c===id).length<3);
      if(replacement) deck[i]=replacement;
    }
    assert.ok(validateDeckEdit(p,deck).ok);
    return deck;
  };
  roundTrip();
  for(let step=0;step<6 && r.status==='active';step++){
    const nodes=availableNodes(r);
    assert.ok(nodes.length);
    const n=nodes[(seed + step*3)%nodes.length];
    try{
      if(['battle','elite','midboss','finalboss'].includes(n.type)){
        if(n.type.endsWith('boss')){
          openBossPrep(r,n.id); summary.bossPrep++; roundTrip();
          if((seed+step)%2===0) bossPrepDeckEdit(p,r,edited());
          roundTrip(); closeBossPrep(r);
        }
        const result=playHeadless(buildBattleConfig(p,r,n.id));
        summary.battles++;
        if(result.abnormal){summary.abnormal++;throw new Error('abnormal battle');}
        completeBattle(p,r,n.id,{winner:result.winner,endHp:result.hp[0]});
      }else if(n.type==='event'){
        summary.events++;
        const choices=EVENT_MAP[n.eventId].choices.filter(c=>c.id!=='heal'||p.coins>=5||n.eventId==='doll-tea-party');
        const choice=choices[(seed+step)%choices.length];
        let opts={};
        if(choice.id==='buff'){
          const buff=TEMP_BUFFS.find(b=>!r.tempBuffs[b.id]);
          if(buff) opts={buffId:buff.id,targetCardId:r.deck.find(id=>buff.targetKind!=='unit'||CARD_META[id].kind==='unit')};
        }
        applyEventChoice(p,r,n.id,choice.id,opts);
      }else if(n.type==='rest'){
        summary.rest++;
        if((seed+step)%2===0) restChoice(p,r,n.id,'edit',edited());
        else restChoice(p,r,n.id,'heal');
      }else if(n.type==='chest'){
        summary.chest++; openChest(p,r,n.id);
      }
      roundTrip();
      for(const offer of pendingExchangeOffers(r)){
        const index=r.deck.findIndex(id=>id!==offer.cardId);
        const next=[...r.deck]; next[index]=offer.cardId;
        applyExchange(p,r,offer.id,index>=0&&validateDeckEdit(p,next).ok?index:null);
        summary.exchanges++; roundTrip();
      }
    }catch(e){throw new Error(`seed ${seed} step ${step} node ${n.id}: ${e.message}`,{cause:e});}
  }
  assert.notEqual(r.status,'active',`seed ${seed}`);
  summary[r.status==='cleared'?'cleared':'returned']++;
  const resumed=prepareResume(p,r);
  assert.equal(resumed.run,null);
  assert.equal(resumed.screen,'station');
  deserializeCheckpoint(serializeCheckpoint(resumed.profile));
  summary.roundTrips++;
}
console.log(JSON.stringify(summary,null,2));
