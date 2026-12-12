// Paddy, 12 December 2026: "It should cost $100 per unit that attacks"; "Add the 100 per
// unit attack and backdate it". Each regiment ordered to attack costs $100, paid when the
// order is given and refunded if the player cancels it before the turn ends. An order the
// nation cannot afford is refused.
export const ATTACK_COST=100;
export function payForAttack(s,id,units){
 const n=s.nations[id],cost=ATTACK_COST*units.length;
 if(!(n.cash>=cost))throw Error(`Attacking with ${units.length} regiment${units.length===1?'':'s'} costs $${cost.toLocaleString('en-GB')}`);
 n.cash-=cost;
 return ATTACK_COST;
}
export function refundAttack(s,id,units){
 const paid=units.reduce((a,u)=>a+(u.order?.job==='attack'?(u.order.paid??0):0),0);
 if(paid)s.nations[id].cash+=paid;
 return paid;
}
// Backdating: saves keep no history of past attacks, so the charge for Paddy's campaign
// (preference seed 1796942188) was counted from its recorded turns 0-60
// (work/paddy-game-2026-12-10/turns, each battle's attacking side and each unopposed
// occupation's arriving regiments). It is charged once, when the save next loads.
const BACKDATED={1796942188:{portugal:55,england:13,spain:10,france:10,holland:12,sweden:3}};
export function backdateAttackCosts(s){
 const regiments=BACKDATED[s.preferenceSeed];
 if(s.attackCostBackdated||!regiments||s.turn<60)return s;
 s.attackCostBackdated=true;
 for(const [id,count] of Object.entries(regiments)){
  const n=s.nations[id];if(!n)continue;const cost=ATTACK_COST*count;n.cash-=cost;
  s.reports.push({nation:id,kind:'finance',text:`Back charge for ${count} regiments sent to attack earlier in the campaign: $${cost.toLocaleString('en-GB')} at $${ATTACK_COST} each.`});
 }
 return s;
}
