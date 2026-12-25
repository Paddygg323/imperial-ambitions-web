import {isHuman,humanPlayers} from './human-players.mjs';
import {militaryController} from './province-control.mjs';
import {provinceAdjacency} from './world.mjs';
import {atWar} from './diplomacy.mjs';
import {aiTemperament} from './ai-temperament.mjs';

import {ARMY,TECHS,availableTech,goalPath,unitAvailable} from './rules.mjs';
// Rebuild strategy: finish a chosen goal, then select another. Never rewrite
// human goals or cancel invested projects. Military powers can pursue army
// upgrades before roads. Research capacity and steel guide later goals.
export function nextResearchGoal(s,id){
 const n=s.nations[id];if(isHuman(s,id))return n.goal;
 const temperament=aiTemperament(s,id);
 // Paddy, 24 December 2026: "research guns first should not be an all the time thing.
 // Military focussed powers should research guns quickly. The diplomacy focussed ones
 // shouldnt". A martial power whose enemies' border provinces are all fortified beyond
 // its guns researches the gun that breaches the weakest of them.
 const adj=provinceAdjacency(s),ownedLand=new Set(s.provinces.filter(p=>militaryController(s,p)===id).map(p=>p.id));
 const enemyBorder=s.provinces.filter(p=>{const c=militaryController(s,p);return c&&c!==id&&!p.anarchy&&atWar(s,id,c)&&[...(adj[p.id]??[])].some(x=>ownedLand.has(x));});
 const fort=temperament.military===1&&enemyBorder.length&&enemyBorder.every(p=>p.fort>0)?enemyBorder.sort((a,b)=>a.fort-b.fort)[0]:null;
 if(fort){
  const usable=d=>[8,9].includes(d.category)&&(d.range>=7+fort.fort||fort.fort===1&&d.category===8&&d.range>=7);
  if(!Object.entries(ARMY).some(([key,d])=>usable(d)&&unitAvailable(n,key,'army'))){
   const upgrades=Object.values(TECHS).filter(t=>!n.known.includes(t.id)&&t.effects.some(e=>{
    const d=e.kind==='unit'&&ARMY[e.unit];return d&&usable(d);
   })).sort((a,b)=>[...goalPath(a.id)].filter(k=>!n.known.includes(k)).length-[...goalPath(b.id)].filter(k=>!n.known.includes(k)).length||Number(a.id)-Number(b.id));
   if(upgrades.length)return upgrades[0].id;
  }
 }
 if(temperament.trade===2)for(const goal of ['22','12'])if(!n.known.includes(goal))return goal;
 if(n.goal&&!n.known.includes(n.goal)&&(temperament.military===1||!TECHS[n.goal]?.effects.some(e=>e.kind==='unit')))return n.goal;
 const needsRoads=!n.known.includes('45');
 if(needsRoads&&temperament.military!==1)return '45';
 // A power without the military flag builds its economy rather than its army: the
 // cheapest economic technology (Paddy, 24 December 2026, above).
 if(temperament.military!==1){
  const economic=Object.values(TECHS).filter(t=>!t.discovery&&!n.known.includes(t.id)&&t.effects.length&&t.effects.every(e=>e.kind!=='unit'&&e.kind!=='fort'&&e.kind!=='regimentLimit'))
   .sort((a,b)=>[...goalPath(a.id)].filter(k=>!n.known.includes(k)).length-[...goalPath(b.id)].filter(k=>!n.known.includes(k)).length||Number(a.id)-Number(b.id));
  if(economic.length)return economic[0].id;
 }
 const owned=s.armies.filter(u=>u.owner===id&&u.hp>0).map(u=>ARMY[u.type]);
 const candidates=Object.values(TECHS).filter(t=>!t.discovery&&!n.known.includes(t.id)&&t.effects.some(e=>{
  const d=e.kind==='unit'&&ARMY[e.unit];return d&&owned.some(a=>a.category===d.category&&a.era<d.era);
 })).map(t=>({t,era:Math.min(...t.effects.filter(e=>ARMY[e.unit]).map(e=>ARMY[e.unit].era)),missing:[...goalPath(t.id)].filter(k=>!n.known.includes(k)).length}))
 .sort((a,b)=>a.era-b.era||a.missing-b.missing||Number(a.t.id)-Number(b.t.id));
 if(temperament.military===1&&!n.known.includes('59')){
  const firstUpgradeKnown=owned.some(a=>a.era>=2)||n.known.some(tech=>TECHS[tech]?.effects.some(e=>{
   const d=e.kind==='unit'&&ARMY[e.unit];return d?.era===2&&owned.some(a=>a.category===d.category);
  }));
  if(!firstUpgradeKnown&&candidates[0]?.era===2)return candidates[0].t.id;
  return '59';
 }
 // Horse Artillery without Road Construction cannot start an Old World war:
 // roads come next, before further unit upgrades.
 if(needsRoads)return '45';
 if(candidates[0]?.era===2)return candidates[0].t.id;
 for(const goal of ['56','66'])if(!n.known.includes(goal))return goal;
 return candidates[0]?.t.id??availableTech(n)[0]?.id??null;
}
