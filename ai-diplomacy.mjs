import {isHuman} from './human-players.mjs';
import {officeCost,atWar} from './diplomacy.mjs';
import {pactEligibility} from './diplomatic-aid.mjs';
import {canOfferMinorJoin} from './minor-join-offers.mjs';
import {tradeRelation} from './trade-relations.mjs';

// Rebuild policy, not a recovered original AI algorithm. All actions use the
// existing paid/validated commands. Prefer real export opportunities, preserve
// research funding and a treasury buffer, and take at most one overture per turn.
export function planMinorDiplomacy(original,id,apply){
 const n=original.nations[id];if(!n?.alive||isHuman(original,id))return original;
 const reserve=2000+n.projects.reduce((sum,p)=>sum+p.funding,0);
 const candidates=Object.keys(original.minors??{}).filter(target=>{
  const m=original.minors[target];return m.alive!==false&&!m.joinedBy&&!m.colonyOf&&!atWar(original,id,target)
   &&original.provinces.some(p=>p.owner===target&&p.old)
   &&!(original.declarations??[]).some(o=>o.nation===id&&o.target===target);
 }).map(target=>({target,score:original.tiles.filter(t=>t.owner===target&&t.resource&&t.level>0).reduce((score,t)=>score+t.level*(['iron','timber','wool','copper','tin'].includes(t.resource)?3:1),0)+tradeRelation(original,id,target)/20}))
 .sort((a,b)=>b.score-a.score||a.target.localeCompare(b.target));
 for(const {target} of candidates){
  if((original.diplomaticOffices??[]).some(o=>o.nation===id&&o.target===target))continue;
  if(!(n.consulates??[]).includes(target)||!(n.embassies??[]).includes(target)){
   const office=(n.consulates??[]).includes(target)?'embassy':'consulate';
   try{const cost=officeCost(original,id,target,office);if(n.cash-cost<reserve)continue;return apply(original,id,{type:'diplomaticOffice',office,target});}catch{continue;}
  }
  if(!pactEligibility(original,id,target))return apply(original,id,{type:'offerPact',target});
  if(canOfferMinorJoin(original,id,target)&&tradeRelation(original,id,target)>=200&&!(original.minorJoinOffers??[]).some(o=>o.nation===id&&o.target===target))return apply(original,id,{type:'offerMinorJoin',target});
 }
 return original;
}
