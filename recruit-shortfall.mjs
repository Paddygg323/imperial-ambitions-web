// Paddy, 12 December 2026: "If we can['t] afford the unit what we are lacking should
// be displayed in a pop up message". Lists every requirement a recruitment misses,
// using the same tests as the engine's recruitUnit (rules first, then cash, then
// goods not reserved by workshop orders, then workers and their labour).
import {ARMY,SHIPS,CIVILIANS,WORKERS,TRAINING,nameOf,unitAvailable,has} from './rules.mjs';
export const WORKER_RANKS=['peasant','apprentice','journeyman','master'];
import {productionBudget} from './economy.mjs';
import {spendableCash} from './finance.mjs';

export function recruitShortfall(n,kind,key){
 if(kind==='worker'){const rank=WORKER_RANKS.indexOf(key);if(rank<0)return ['Unknown worker'];if(rank&&!has(n,WORKERS[key].tech))return ['Research the training technology first'];return lacks(n,TRAINING[rank]);}
 const def=kind==='civilian'?CIVILIANS[key]:(kind==='army'?ARMY:SHIPS)[key];if(!def)return ['Unknown unit'];
 if(kind==='civilian'&&(key==='merchant'&&!has(n,'22')||key==='railBuilder'&&!has(n,'65')))return [`Research ${key==='merchant'?'Merchant Companies':'Early Steam Engine'} first`];
 if(kind!=='civilian'&&!unitAvailable(n,key,kind))return ['Not available: research it first, or it has been replaced by a better unit'];
 return lacks(n,kind==='civilian'?{cash:def.cash??0,goods:def.goods??{},workers:{}}:def.cost);
}
function lacks(n,cost){
 const lacking=[],budget=productionBudget(n);
 const cash=cost.cash??0,spendable=Math.max(0,Math.floor(spendableCash(n)));
 if(cash>spendable)lacking.push('Cash: need $'+cash+', can spend $'+spendable);
 for(const [g,q] of Object.entries(cost.goods??{})){
  const free=Math.max(0,budget.stock[g]??0),reserved=(n.stock[g]??0)-(budget.stock[g]??0);
  if(free<q)lacking.push(nameOf(g)+': need '+q+', have '+free+' free'+(reserved>0?' ('+n.stock[g]+' in store, '+reserved+' reserved by workshop orders)':''));
 }
 let labourNeeded=0;
 for(const [type,count] of Object.entries(cost.workers??{})){
  const eligible=n.workers.filter(w=>w.type===type);
  if(eligible.length<count)lacking.push(nameOf(type)+': need '+count+', have '+eligible.length);
  else labourNeeded+=eligible.slice(0,count).reduce((sum,w)=>sum+(w.fit?WORKERS[w.type].labour:0),0);
 }
 // Playtest 18 Dec 2026: with labour already over-committed (an unfit or lost worker) this
 // read "need 0, have 0"; say how far the workshop orders are over instead.
 if(labourNeeded>budget.remaining)lacking.push(budget.remaining<0&&!labourNeeded?'Free labour: workshop orders already use '+(-budget.remaining)+' more labour than you have; reduce a workshop order first':'Free labour: need '+labourNeeded+', have '+Math.max(0,budget.remaining)+'; reduce a workshop order first');
 return lacking;
}
