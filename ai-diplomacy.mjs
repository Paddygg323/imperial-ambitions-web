import {isHuman} from './human-players.mjs';
import {officeCost,atWar} from './diplomacy.mjs';
import {pactEligibility} from './diplomatic-aid.mjs';
import {canOfferMinorJoin} from './minor-join-offers.mjs';
import {tradeRelation} from './trade-relations.mjs';
import {transport} from './economy.mjs';
import {INITIAL_PRICES} from './trade.mjs';

// ai-minor-partnerships revision 2: authored rebuild policy, not recovered AI.
// Preserve a 20-turn research runway plus development/expedition capital.
export function diplomaticBudget(n){
 const research=Math.max(300,n.projects.reduce((sum,p)=>sum+p.funding,0));
 const receipts=x=>Object.values(x??{}).reduce((sum,v)=>sum+(Number.isFinite(v)?Math.max(0,v):0),0);
 const income=Math.min(receipts(n.income),receipts(n.lastIncome))*.5;
 const reserve=4000+20*Math.max(0,research-income);
 return {research,income,reserve,surplus:Math.max(0,n.cash-reserve)};
}
export function minorPartnerships(s,id){
 const n=s.nations[id],network=transport(s,id),requires={coal:'66',cotton:'20',sugarCane:'13',tobacco:'15',furs:'17'},goods=['iron','timber','wool','copper','tin','coal','cotton','sugarCane','tobacco','furs','horses'].filter(g=>!requires[g]||n.known.includes(requires[g]));
 const need=Object.fromEntries(goods.map(g=>[g,Math.max(0,(g==='iron'||g==='timber'?4:2)-(network.incoming[g]??0))*(1+Math.max(0,6-(n.stock[g]??0))/6)]));
 // Only evaluate known Old World minors; deposits in uncharted tribes are never read.
 const rows=Object.keys(s.minors??{}).filter(target=>{
  const m=s.minors[target];return m.alive!==false&&!m.joinedBy&&!m.colonyOf&&!atWar(s,id,target)&&n.tradePolicies?.[target]!==300
   &&s.provinces.some(p=>p.owner===target&&p.old)&&!(s.declarations??[]).some(o=>o.nation===id&&o.target===target);
 }).map(target=>{
  const supply=transport(s,target).incoming;
  return {target,supply,established:(n.consulates??[]).includes(target)||(n.embassies??[]).includes(target),score:goods.reduce((sum,g)=>sum+Math.min(supply[g]??0,4)*need[g],0)};
 }).sort((a,b)=>Number(b.established)-Number(a.established)||b.score-a.score||tradeRelation(s,id,b.target)-tradeRelation(s,id,a.target)||a.target.localeCompare(b.target));
 // Existing offices occupy the two slots: no opening a new consulate every time
 // shortages change. Older saves may contain more offices; don't destroy them.
 const partners=rows.slice(0,2).filter(r=>r.score>0);
 return {partners,network};
}
export function planMinorDiplomacy(original,id,apply){
 const n=original.nations[id];if(!n?.alive||isHuman(original,id))return original;
 const budget=diplomaticBudget(n),{partners,network}=minorPartnerships(original,id),selected=new Set(partners.map(p=>p.target));
 let s=original;
 const act=a=>{s=apply(s,id,a);};
 // Policies cost money through actual trades, not a fictional upfront payment.
 // Budget against full available cargo at the highest current commodity price,
 // including discounted exports. Never use the credit minimum as real income.
 const prices={...INITIAL_PRICES,...s.prices},turnTrade=Math.max(0,network.cargoFree)*Math.max(...Object.values(prices));
 const allowance=Math.min(budget.surplus/20,budget.income*.1+25);
 for(const target of Object.keys(n.tradePolicies??{}))if(s.minors?.[target]?.alive!==false&&s.minors?.[target]&&s.provinces.some(p=>p.owner===target)&&!selected.has(target)&&n.tradePolicies[target]<100)act({type:'tradePolicy',target,policy:100});
 for(const {target,established} of partners){
  let policy=100;
  if(established&&turnTrade>0&&budget.surplus>0){
   const own=tradeRelation(s,id,target),rivals=Object.keys(s.nations).filter(r=>r!==id&&s.nations[r].alive&&(s.nations[r].consulates??[]).includes(target));
   const best=Math.max(0,...rivals.map(r=>tradeRelation(s,r,target)*(200-(s.nations[r].tradePolicies?.[target]??100))));
   for(const candidate of [95,90])if(turnTrade*(100-candidate)/100<=allowance){policy=candidate;if(own*(200-candidate)>best)break;}
  }
  if((s.nations[id].tradePolicies?.[target]??100)!==policy)act({type:'tradePolicy',target,policy});
 }
 for(const {target,established} of partners){
  if((s.diplomaticOffices??[]).some(o=>o.nation===id&&o.target===target))continue;
  if(!established){
   try{const cost=officeCost(s,id,target,'consulate');if(budget.surplus<cost)continue;return apply(s,id,{type:'diplomaticOffice',office:'consulate',target});}catch{continue;}
  }
  if(!(n.embassies??[]).includes(target)){
   // Do not turn every early consulate into an automatic $1,000 upgrade.
   if(tradeRelation(s,id,target)<150||budget.income<budget.research)continue;
   try{const cost=officeCost(s,id,target,'embassy');if(budget.surplus<cost+2000)continue;return apply(s,id,{type:'diplomaticOffice',office:'embassy',target});}catch{continue;}
  }
  if(!pactEligibility(s,id,target))return apply(s,id,{type:'offerPact',target});
  const relation=tradeRelation(s,id,target),rivals=Object.keys(s.nations).filter(r=>r!==id&&s.nations[r].alive);
  if(relation>=250&&!rivals.some(r=>Math.abs(tradeRelation(s,r,target)-relation)<10)&&!(s.wars??[]).some(pair=>pair.includes(target))&&canOfferMinorJoin(s,id,target)&&!(s.minorJoinOffers??[]).some(o=>o.nation===id&&o.target===target))return apply(s,id,{type:'offerMinorJoin',target});
 }
 return s;
}
