import {isHuman,humanPlayers} from './human-players.mjs';
import {campaignPeaceDecision} from './campaign-peace-decision.mjs';
import {atWar} from './diplomacy.mjs';
import {clearWarDeclaration} from './war-history.mjs';
import {recordPeaceRelations,recordAllianceBreakRelations} from './trade-relations.mjs';
import {NATIONS} from './rules.mjs';

// Recipient side of50e860 plus independent-country peace transition525d20.
// Proposer-side alliance promises still require their separate lifecycle.
export function resolveComputerPeaceOffer(state,proposer,recipient){
 if(isHuman(state,recipient))throw Error('Human peace response required');
 if(!atWar(state,proposer,recipient))throw Error('Peace offer requires an existing war');
 const decision=campaignPeaceDecision(state,recipient,proposer);
 return applyPeaceResponse(state,proposer,recipient,decision);
}

export function resolveHumanPeaceOffer(state,proposer,recipient,accept){
 if(!isHuman(state,recipient)||!state.nations[recipient]?.alive||!state.nations[proposer]?.alive||typeof accept!=='boolean')throw Error('Explicit human peace response required');
 if(!atWar(state,proposer,recipient))throw Error('Peace offer requires an existing war');
 const allies=(state.alliances??[]).filter(pair=>pair.includes(recipient)).map(pair=>pair.find(id=>id!==recipient));
 const brokenAlliances=accept?NATIONS.map(([id])=>id).filter(id=>state.nations[id]?.alive&&allies.includes(id)&&atWar(state,id,proposer)):[];
 return applyPeaceResponse(state,proposer,recipient,{accepted:accept,brokenAlliances,human:true});
}

// An unanswered peace offer between a and b, either way round: queued computer offers
// (`peaceOffers`, kept current while offers are issued) or a human's `incomingPeace`.
export function peacePending(s,a,b){
 return [...(s.peaceOffers??[]),...(s.incomingPeace??[])].some(o=>{const x=o.nation??o.proposer,y=o.target;return x===a&&y===b||x===b&&y===a;});
}
// Paddy, 21 December 2026: "if Spain offer me and holland a peace offer the person offered
// second should be told they can accept to keep the alliance going." When one ally makes
// peace while the other still has an unanswered offer from the same enemy, the alliance is
// held (`jointPeace`) until that answer: accepted, it continues; refused, it ends with the
// usual penalty to the ally that made peace first.
function holdAlliance(s,reports,breaker,ally,enemy){
 (s.jointPeace??=[]).push({breaker,ally,enemy,turn:s.turn});
 for(const nation of [breaker,ally])reports.push({nation,kind:'diplomacy',allianceHeld:true,breaker,ally,enemy,text:`${breaker} made peace with ${enemy}. ${ally} has its own peace offer from ${enemy}: accepting it keeps the ${breaker}–${ally} alliance; refusing it ends the alliance.`});
}
function endHeldAlliance(s,reports,{breaker,ally,enemy}){
 s.alliances=(s.alliances??[]).filter(pair=>!(pair.includes(breaker)&&pair.includes(ally)));
 recordAllianceBreakRelations(s,breaker,ally);
 for(const nation of [breaker,ally])reports.push({nation,kind:'diplomacy',allianceBroken:true,breaker,ally,text:`${breaker} broke its alliance with ${ally} by making peace with ${enemy}.`});
}
// Settle held alliances whose second answer will never come (the offer lapsed or was dropped).
export function settleJointPeace(s){
 const reports=[],keep=[];
 for(const held of s.jointPeace??[]){
  if(!(s.alliances??[]).some(pair=>pair.includes(held.breaker)&&pair.includes(held.ally))||!atWar(s,held.ally,held.enemy))continue;
  if(peacePending(s,held.ally,held.enemy)){keep.push(held);continue;}
  endHeldAlliance(s,reports,held);
 }
 if(keep.length)s.jointPeace=keep;else delete s.jointPeace;
 return reports;
}
// Allies of `proposer` still at war with `recipient`: a peace between them ends those alliances.
export function proposerAlliesAtWar(s,proposer,recipient){
 return (s.alliances??[]).filter(pair=>pair.includes(proposer)).map(pair=>pair.find(id=>id!==proposer)).filter(id=>id!==recipient&&s.nations[id]?.alive&&atWar(s,id,recipient));
}
function applyPeaceResponse(state,proposer,recipient,decision){
 const s=structuredClone(state),reports=[];
 if(decision.accepted){
  // Original recipient breaks threatened alliances before the final treaty.
  for(const ally of decision.brokenAlliances){
   if(peacePending(s,ally,proposer)){holdAlliance(s,reports,recipient,ally,proposer);continue;}
   s.alliances=(s.alliances??[]).filter(pair=>!(pair.includes(recipient)&&pair.includes(ally)));
   recordPeaceRelations(s,recipient,ally);
   recordAllianceBreakRelations(s,recipient,ally);
   for(const nation of [recipient,ally])reports.push({nation,kind:'diplomacy',allianceBroken:true,breaker:recipient,ally,text:`${recipient} broke its alliance with ${ally} to accept peace.`});
  }
  // Paddy, 21 December 2026: "If holland made peace with my enemy their alliance with me
  // is over and they should get a small diplomatic penalty." Holland proposed peace to
  // Spain and kept its alliance with Portugal, while Spain, accepting, had to leave France.
  // The proposer now also leaves every ally still at war with the recipient, with the same
  // alliance-break relations penalty. (The original's proposer side is not recovered;
  // this is the owner's rule.)
  for(const ally of proposerAlliesAtWar(s,proposer,recipient)){
   if(peacePending(s,ally,recipient)){holdAlliance(s,reports,proposer,ally,recipient);continue;}
   s.alliances=s.alliances.filter(pair=>!(pair.includes(proposer)&&pair.includes(ally)));
   recordAllianceBreakRelations(s,proposer,ally);
   for(const nation of [proposer,ally])reports.push({nation,kind:'diplomacy',allianceBroken:true,breaker:proposer,ally,text:`${proposer} broke its alliance with ${ally} by making peace with ${recipient}.`});
  }
  s.wars=s.wars.filter(pair=>!(pair.includes(proposer)&&pair.includes(recipient)));
  clearWarDeclaration(s,proposer,recipient);recordPeaceRelations(s,proposer,recipient);
  for(const unit of s.armies){
   const opponent=unit.owner===proposer?recipient:unit.owner===recipient?proposer:null;
   if(opponent&&unit.order?.job==='attack'&&s.provinces.find(p=>p.id===unit.order.province)?.owner===opponent)unit.order=null;
  }
  for(const ship of s.ships){
   const opponent=ship.owner===proposer?recipient:ship.owner===recipient?proposer:null;
   if(!opponent)continue;
   const target=ship.order?.job==='beachhead'?s.provinces.find(p=>p.id===ship.order.province)?.owner:ship.order?.job==='blockade'?s.tiles.find(t=>t.id===ship.order.port)?.owner:null;
   if(target===opponent)ship.order=null;
  }
 }
 for(const nation of [proposer,recipient])reports.push({nation,kind:'diplomacy',peace:decision.accepted,peaceRejected:!decision.accepted,proposer,target:recipient,text:`${recipient} ${decision.accepted?'accepted':'rejected'} peace with ${proposer}.`});
 // This answer settles any alliance held for it.
 const answers=held=>held.ally===recipient&&held.enemy===proposer||held.ally===proposer&&held.enemy===recipient;
 for(const held of (s.jointPeace??[]).filter(answers)){
  if(decision.accepted)for(const nation of [held.breaker,held.ally])reports.push({nation,kind:'diplomacy',allianceKept:true,text:`${held.breaker} and ${held.ally} both made peace with ${held.enemy}; their alliance continues.`});
  else endHeldAlliance(s,reports,held);
 }
 if(s.jointPeace){s.jointPeace=s.jointPeace.filter(held=>!answers(held));if(!s.jointPeace.length)s.jointPeace=undefined;}
 return {state:s,reports,decision};
}
