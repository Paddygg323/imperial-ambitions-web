import {foodNeeds} from './economy.mjs';

// Paddy's game, 11 December 2026: France grew to 8 workers and 4 regiments on 6
// grain a turn because its 30 fish in store counted as food for everyone. Grain
// eaters cannot live on fish, so 4 workers fell sick and then starved. Food room
// is counted per food type: what arrives each turn plus a share of what is in
// store (spread over the policy's stock turns), less what that type's eaters need.
export function aiFoodRoom(s,id,network,policy){
 const n=s.nations[id],diet=foodNeeds(s,id),T=policy.foodStockTurns,inc=network.incoming;
 const room=(arriving,stored,need)=>arriving+(T>0?Math.floor(stored/T):0)-need;
 if(n.simpleFood){const total=room(inc.grain+inc.meat+inc.fish,n.stock.grain+n.stock.meat+n.stock.fish,diet.total);return {grain:total,protein:total,total};}
 const grain=room(inc.grain,n.stock.grain,diet.grain),protein=room(inc.meat+inc.fish,n.stock.meat+n.stock.fish,diet.protein);
 return {grain,protein,total:grain+protein};
}
// New workers alternate grain and meat diets, so each type must have room for half.
export function workerFoodRoom(room){return Math.max(0,2*Math.min(room.grain,room.protein));}
// A new regiment eats one type or the other: both need room for one more.
export function recruitFoodRoom(room){return Math.min(room.grain,room.protein)>=1;}
