import {militaryController} from './province-control.mjs';
import {visible,prospected} from './world.mjs';
import {tribalInvestors} from './diplomacy.mjs';
import {hasPact} from './diplomatic-aid.mjs';
import {RICHES} from './rules.mjs';
function tribalCoasts(s,id,knownCoasts){
 return s.provinces.filter(p=>{
  const controller=militaryController(s,p);
  return !p.old&&controller!==id&&!s.nations[controller]&&knownCoasts.has(p.id)&&!hasPact(s,id,controller)&&tribalInvestors(s,p).every(investor=>investor===id);
 });
}
// Tribal regiment counts are hidden. Use the visible extent of each province.
export function weakestTribalCoast(s,id,knownCoasts){
 const visibleSize=new Map();
 for(const t of s.tiles)if(knownCoasts.has(t.province)&&visible(s,id,t))visibleSize.set(t.province,(visibleSize.get(t.province)??0)+1);
 return tribalCoasts(s,id,knownCoasts).sort((a,b)=>(a.fort??0)-(b.fort??0)||(visibleSize.get(a.id)??0)-(visibleSize.get(b.id)??0)||a.id.localeCompare(b.id))[0]??null;
}
// Rebuild strategy: acquire a compact source of a missing skilled-workforce
// crop, then develop that holding before expanding again. No hidden resources.
export function overseasSupplyObjective(s,id,knownCoasts){
 const n=s.nations[id];
 const crops=[['sugarCane','23'],['tobacco','42'],['furs','62']].filter(([good,tech])=>n.known.includes(tech)&&!s.tiles.some(t=>t.owner===id&&t.resource===good&&prospected(s,id,t)));
 const coasts=tribalCoasts(s,id,knownCoasts);
 for(const [good] of crops){
  const candidates=coasts
   .filter(p=>s.tiles.some(t=>t.province===p.id&&t.resource===good&&visible(s,id,t)&&prospected(s,id,t)));
  candidates.sort((a,b)=>(a.fort??0)-(b.fort??0)||a.id.localeCompare(b.id));
  if(candidates.length)return candidates[0];
 }
 // ai-temperaments revision 1: next, the richest surveyed gold, silver, gem or
 // diamond province, unless an owned deposit still awaits its first mine.
 const precious=t=>RICHES[t.resource]&&t.resource!=='spices';
 if(s.tiles.some(t=>t.owner===id&&precious(t)&&t.level===0&&prospected(s,id,t)))return null;
 const riches=coasts
  .map(p=>({p,value:s.tiles.filter(t=>t.province===p.id&&visible(s,id,t)&&prospected(s,id,t)&&precious(t)).reduce((sum,t)=>sum+RICHES[t.resource],0)}))
  .filter(v=>v.value>0).sort((a,b)=>b.value-a.value||(a.p.fort??0)-(b.p.fort??0)||a.p.id.localeCompare(b.p.id));
 return riches[0]?.p??null;
}
