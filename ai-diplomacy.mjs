import {isHuman} from './human-players.mjs';
import {officeCost,atWar} from './diplomacy.mjs';
import {grantEligibility,pactEligibility} from './diplomatic-aid.mjs';
import {canOfferMinorJoin} from './minor-join-offers.mjs';
import {tradeRelation} from './trade-relations.mjs';
import {transport} from './economy.mjs';
import {INITIAL_PRICES} from './trade.mjs';
import {aiTemperament,conservativeIncome,incomeEstablished} from './ai-temperament.mjs';
import {newWorldTradePartner} from './ai-new-world-trade.mjs';
import {wantsIron} from './ai-iron-economy.mjs';
import {campaignFavouredPartner} from './campaign-external-resources.mjs';

// ai-minor-partnerships revision 3: authored rebuild policy, not recovered AI.
// Revision 3 varies the revision 2 rules by the power's trade drive
// (0 cautious, 1 normal = revision 2, 2 mercantile). See docs/AI-TEMPERAMENTS.md.
export const TRADE_DRIVE=Object.freeze({
 reserveBase:[4000,4000,3000],reserveTurns:[20,20,12],
 allowanceSurplusShare:[1/20,1/20,1/10],allowanceIncomeShare:[.1,.1,.2],allowanceBase:[25,25,50],
 embassyRelation:[150,150,120],embassyBuffer:[2000,2000,1000],
});
// Preserve a research runway plus development/expedition capital. Income is
// the lowest of the recorded recent turns, halved; credit is never income.
export function diplomaticBudget(n,drive=1){
 const T=TRADE_DRIVE;
 const research=Math.max(300,n.projects.reduce((sum,p)=>sum+p.funding,0));
 const income=conservativeIncome(n)*.5;
 const reserve=T.reserveBase[drive]+T.reserveTurns[drive]*Math.max(0,research-income);
 return {research,income,reserve,surplus:Math.max(0,n.cash-reserve)};
}
// Paddy's game, 10 December 2026: every power courted Italy and Switzerland after
// Holland and Portugal had clearly won them. A minor whose favoured partner is a
// rival at least this far ahead in relations is conceded: no subsidy, and its
// office no longer fills a partner slot, so the power courts other minors.
export const CONCEDED_LEAD=5;
export function concededMinor(s,id,target){
 const rival=campaignFavouredPartner(s,target);
 return !!rival&&rival!==id&&!!s.nations[rival]&&tradeRelation(s,rival,target)-tradeRelation(s,id,target)>=CONCEDED_LEAD;
}
export function minorPartnerships(s,id,{limit=2}={}){
 const n=s.nations[id],network=transport(s,id),requires={coal:'66',cotton:'20',sugarCane:'13',tobacco:'15',furs:'17'},goods=['iron','timber','wool','copper','tin','coal','cotton','sugarCane','tobacco','furs','horses'].filter(g=>!requires[g]||n.known.includes(requires[g]));
 const need=Object.fromEntries(goods.map(g=>[g,Math.max(0,(g==='iron'||g==='timber'?4:2)-(network.incoming[g]??0))*(1+Math.max(0,6-(n.stock[g]??0))/6)]));
 const seekIron=wantsIron(s,id,network.incoming);
 // Only evaluate known Old World minors; deposits in uncharted tribes are never read.
 const rows=Object.keys(s.minors??{}).filter(target=>{
  const m=s.minors[target];return m.alive!==false&&!m.joinedBy&&!m.colonyOf&&!atWar(s,id,target)&&n.tradePolicies?.[target]!==300
   &&s.provinces.some(p=>p.owner===target&&p.old)&&!(s.declarations??[]).some(o=>o.nation===id&&o.target===target);
 }).map(target=>{
  const supply=transport(s,target).incoming;
  const conceded=concededMinor(s,id,target);
  const ironPriority=!conceded&&seekIron&&Math.max(supply.iron??0,s.minors[target].exportStock?.iron??0)>0;
  const established=(n.consulates??[]).includes(target)||(n.embassies??[]).includes(target);
  const pending=(s.diplomaticOffices??[]).some(o=>o.nation===id&&o.target===target);
  // Each rival office (or office on its way) there divides the attraction, so powers spread out.
  const crowd=Object.keys(s.nations).filter(r=>r!==id&&s.nations[r].alive&&((s.nations[r].consulates??[]).includes(target)||(s.nations[r].embassies??[]).includes(target)||(s.diplomaticOffices??[]).some(o=>o.nation===r&&o.target===target))).length;
  return {target,supply,established,pending,ironPriority,conceded,crowd,score:goods.reduce((sum,g)=>sum+Math.min(supply[g]??0,4)*need[g],0)/(1+crowd)};
 }).sort((a,b)=>Number(a.conceded)-Number(b.conceded)||Number(b.ironPriority)-Number(a.ironPriority)||Number(b.established||b.pending)-Number(a.established||a.pending)||b.score-a.score||tradeRelation(s,id,b.target)-tradeRelation(s,id,a.target)||a.target.localeCompare(b.target));
 // Existing offices occupy the two slots: no opening a new consulate every time
 // shortages change. Older saves may contain more offices; don't destroy them.
 let slots=Math.max(0,limit-rows.filter(r=>!r.conceded&&(r.established||r.pending)).length);
 const partners=[];
 for(const row of rows){
  if(row.conceded||!row.ironPriority&&row.score<=0)continue;
  if(!row.established&&!row.pending){
   if(!slots)continue;
   slots--;
  }
  partners.push(row);
  if(partners.length===limit)break;
 }
 return {partners,network};
}
export function planMinorDiplomacy(original,id,apply,{temperament=aiTemperament(original,id)}={}){
 const n=original.nations[id];if(!n?.alive||isHuman(original,id))return original;
 const drive=temperament.trade,T=TRADE_DRIVE,steady=incomeEstablished(n);
 // Owner, 10 December 2026: diplomacy-focused (mercantile) powers court a third minor.
 const budget=diplomaticBudget(n,drive),found=minorPartnerships(original,id,{limit:drive===2?3:2}),network=found.network;
 // A cautious power courts one partner until its income is established.
 const partners=drive===0&&!steady?found.partners.slice(0,1):found.partners,selected=new Set(partners.map(p=>p.target));
 let s=original;
 const act=a=>{s=apply(s,id,a);};
 // Policies cost money through actual trades, not a fictional upfront payment.
 // Budget against full available cargo at the highest current commodity price,
 // including discounted exports. Never use the credit minimum as real income.
 const prices={...INITIAL_PRICES,...s.prices},turnTrade=Math.max(0,network.cargoFree)*Math.max(...Object.values(prices));
 const allowance=drive===0&&!steady?0:Math.min(budget.surplus*T.allowanceSurplusShare[drive],budget.income*T.allowanceIncomeShare[drive]+T.allowanceBase[drive]);
 for(const target of Object.keys(n.tradePolicies??{}))if(s.minors?.[target]?.alive!==false&&s.minors?.[target]&&s.provinces.some(p=>p.owner===target)&&!selected.has(target)&&n.tradePolicies[target]<100)act({type:'tradePolicy',target,policy:100});
 for(const {target,established,ironPriority} of partners){
  let policy=100;
  if(established&&turnTrade>0&&budget.surplus>0&&allowance>0){
   const office=r=>s.nations[r].consulates?.includes(target)||s.nations[r].embassies?.includes(target);
   const own=tradeRelation(s,id,target),rivals=Object.keys(s.nations).filter(r=>r!==id&&s.nations[r].alive&&(ironPriority||office(r)));
   const best=Math.max(0,...rivals.map(r=>tradeRelation(s,r,target)*(office(r)?200-(s.nations[r].tradePolicies?.[target]??100):100)));
   // A mercantile power secures a clear lead with the largest affordable step;
   // others choose the smallest step that beats their rivals.
   if(drive===2){for(const candidate of [90,95])if(turnTrade*(100-candidate)/100<=allowance){policy=candidate;break;}}
   else for(const candidate of [95,90])if(turnTrade*(100-candidate)/100<=allowance){policy=candidate;if(own*(200-candidate)>best)break;}
  }
  if((s.nations[id].tradePolicies?.[target]??100)!==policy)act({type:'tradePolicy',target,policy});
 }
 const tribe=drive===2?newWorldTradePartner(s,id):null;
 if(tribe){
  const {target}=tribe,embassy=(n.consulates??[]).includes(target),office=embassy?'embassy':'consulate';
  if(!(n.embassies??[]).includes(target)){
   try{
    const cost=officeCost(s,id,target,office);
    // The New World embassy unlocks land purchase, so it is not held back by
    // the research runway reserve: keep $2,000 working cash plus the buffer.
    if(embassy?s.nations[id].cash>=cost+2000+T.embassyBuffer[2]:budget.surplus>=cost)return apply(s,id,{type:'diplomaticOffice',office,target});
   }catch{/* Undiscovered, pending, or missing Diplomatic Expertise. */}
  }
 }
 for(const {target,established} of partners){
  if((s.diplomaticOffices??[]).some(o=>o.nation===id&&o.target===target))continue;
  if(!established){
   try{const cost=officeCost(s,id,target,'consulate');if(budget.surplus<cost)continue;return apply(s,id,{type:'diplomaticOffice',office:'consulate',target});}catch{continue;}
  }
  if(!(n.embassies??[]).includes(target)){
   // Do not turn every early consulate into an automatic $1,000 upgrade.
   if(tradeRelation(s,id,target)<T.embassyRelation[drive]||budget.income<budget.research)continue;
   try{const cost=officeCost(s,id,target,'embassy');if(budget.surplus<cost+T.embassyBuffer[drive])continue;return apply(s,id,{type:'diplomaticOffice',office:'embassy',target});}catch{continue;}
  }
  if(!pactEligibility(s,id,target))return apply(s,id,{type:'offerPact',target});
  const relation=tradeRelation(s,id,target),rivals=Object.keys(s.nations).filter(r=>r!==id&&s.nations[r].alive);
  if(relation>=250&&!rivals.some(r=>Math.abs(tradeRelation(s,r,target)-relation)<10)&&!(s.wars??[]).some(pair=>pair.includes(target))&&canOfferMinorJoin(s,id,target)&&!(s.minorJoinOffers??[]).some(o=>o.nation===id&&o.target===target))return apply(s,id,{type:'offerMinorJoin',target});
 }
 // A one-off grant can break a close contest once an embassy is in place.
 if(steady&&budget.surplus>=1000+allowance)for(const {target,ironPriority} of partners){
  if(!ironPriority||grantEligibility(s,id,target)||(s.diplomaticGrants??[]).some(g=>g.nation===id&&g.target===target))continue;
  const rival=campaignFavouredPartner(s,target);
  if(!rival||rival===id)continue;
  const weight=power=>200-(s.nations[power].tradePolicies?.[target]??100);
  const rivalScore=tradeRelation(s,target,rival)*weight(rival);
  if(Math.min(255,tradeRelation(s,target,id)+2)*weight(id)>rivalScore)return apply(s,id,{type:'diplomaticGrant',target,amount:1000});
 }
 return s;
}
