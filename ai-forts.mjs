import {isHuman} from './human-players.mjs';
import {militaryController} from './province-control.mjs';
import {fortConstruction} from './fort-construction.mjs';
import {productionBudget} from './economy.mjs';
import {cachedAdjacency} from './garrison-clue.mjs';
import {provinceWorth,defenceNeeds} from './ai-front.mjs';
import {oldWorldWar} from './ai-campaign.mjs';
// Paddy, 18 December 2026: "The AI should build forts more often in key provinces with
// lots of resources." Rebuild policy, not a recovered original AI. A province's case
// for a fort: its riches (a diamond mine 4, gold 2, other resources a quarter), the
// capital (3) or bordering it (1), and in an Old World war the visible threat beside
// it. An inland province other than the capital, with no foreign neighbour, counts half. Each further level
// asks for a stronger case.
export const FORT_CASE=[2,3.5,5];
export function fortCase(s,id,p,{adj=cachedAdjacency(s),needs=null,capital}={}){
 const ix=new Map(s.provinces.map(q=>[q.id,q]));
 const foreign=[...(adj[p.id]??[])].some(x=>{const q=ix.get(x);return q&&militaryController(s,q)!==id;});
 const value=Math.min(4,provinceWorth(s,id,p))+(p.id===capital?3:0)+(adj[capital]?.has(p.id)?1:0)+Math.min(3,(needs?.get(p.id)?.threat??0)/4);
 return value*(foreign||p.id===capital?1:.5);
}
// Provinces worth fortifying now, best first, with the build each would start.
export function fortCandidates(s,id){
 const n=s.nations[id];if(isHuman(s,id)||!n?.alive)return [];
 const adj=cachedAdjacency(s),capital=s.tiles.find(t=>t.id===n.capital)?.province,needs=oldWorldWar(s,id)?defenceNeeds(s,id):null;
 const busy=new Set(s.civilians.filter(c=>c.owner===id&&c.type==='engineer'&&c.order).map(c=>c.order.tile));
 return s.provinces.filter(p=>militaryController(s,p)===id&&p.town&&s.tiles.find(t=>t.id===p.town)?.owner===id&&!busy.has(p.town)).flatMap(p=>{
  let build;try{build=fortConstruction(n,p.fort??0);}catch{return [];}
  const score=fortCase(s,id,p,{adj,needs,capital});
  return score>=FORT_CASE[p.fort??0]?[{province:p,build,score}]:[];
 }).sort((a,b)=>b.score-a.score||a.province.id.localeCompare(b.province.id));
}
// Goods to keep in stock for the best fort, so production and bids supply them.
export function fortReserve(s,id){return {...(fortCandidates(s,id)[0]?.build.goods??{})};}
// An engineer's fort order: build where it stands, or move to the best town first.
// Only with the goods in unallocated stock beyond what `reserve` keeps for other uses.
export function fortOrder(s,id,unit,reserve={}){
 if(unit.owner!==id||unit.type!=='engineer'||unit.order||unit.sleep)return null;
 const stock=productionBudget(s.nations[id]).stock;
 for(const {province,build} of fortCandidates(s,id)){
  if(Object.entries(build.goods).some(([g,q])=>(stock[g]??0)-(reserve[g]??0)<q))continue;
  return {type:'civilian',unit:unit.id,job:unit.tile===province.town?'fort':'move',tile:province.town};
 }
 return null;
}
