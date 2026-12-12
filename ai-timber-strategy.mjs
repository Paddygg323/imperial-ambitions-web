import {isHuman} from './human-players.mjs';
import {prospected} from './world.mjs';
import {maxDevelopment} from './rules.mjs';
import {INITIAL_PRICES} from './trade.mjs';

// ai-temperaments revision 3 (owner direction): wood is common, so a power with
// timber of its own develops it instead of buying it. Buying timber to mill and
// sell lumber is one strategy for the powers poorest in homeland timber, not
// something every power does: when all of them bid, the price rises and the
// strategy no longer pays. Rebuild policy, not recovered original AI.
export const TIMBER_POLICY=Object.freeze({traders:2,margin:40,emergency:2,traderStock:10,traderReserve:2,idleExtra:6});

const homeland=s=>new Set(s.provinces.filter(p=>p.old).map(p=>p.id));
const homeTimber=(s,id,old=homeland(s))=>s.tiles.filter(t=>t.owner===id&&t.resource==='timber'&&old.has(t.province));

// The computer powers with the fewest homeland timber tiles trade in lumber.
export function lumberTraders(s){
 const old=homeland(s);
 return new Set(Object.values(s.nations).filter(n=>n.alive&&!isHuman(s,n.id))
  .map(n=>({id:n.id,tiles:homeTimber(s,n.id,old).length}))
  .sort((a,b)=>a.tiles-b.tiles||a.id.localeCompare(b.id))
  .slice(0,TIMBER_POLICY.traders).map(n=>n.id));
}
export function ownTimberLeft(s,id){
 const n=s.nations[id];
 return homeTimber(s,id).some(t=>prospected(s,id,t)&&t.level<maxDevelopment(n,t));
}
export function lumberMargin(s){
 const price=good=>s.prices?.[good]??INITIAL_PRICES[good]??0;
 return Math.min(price('lumber'),price('paper'))-2*price('timber');
}
// How much timber or lumber a computer power will hold through purchases.
export function timberPurchaseTarget(s,id,good){
 const n=s.nations[id];
 if(isHuman(s,id)||!['timber','lumber'].includes(good))return null;
 if(good==='timber'&&lumberTraders(s).has(id)&&lumberMargin(s)>=TIMBER_POLICY.margin)return TIMBER_POLICY.traderStock;
 if(!ownTimberLeft(s,id))return good==='lumber'?10:6;
 // Own timber is still undeveloped: only an emergency top-up for construction.
 return good==='lumber'&&n.stock.timber<2?TIMBER_POLICY.emergency:good==='timber'&&n.stock.lumber<2?TIMBER_POLICY.emergency:0;
}
