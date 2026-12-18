import {militaryController} from './province-control.mjs';
import {provinceAdjacency,visible} from './world.mjs';
// Paddy, 18 December 2026: "Adjacent enemy provinces should have a number of small
// tents that gives a clue to the number of enemy troops there. undefended provinces
// should have 0 tents. 1-4 units is one tent 4-8 2 and 8+ 3 tents." Four regiments
// are one tent and eight are three, so two tents are five to seven.
export const tentsFor=count=>count<=0?0:count<=4?1:count<8?2:3;
// The most regiments a clue can mean; three tents is open-ended, so read it as ten.
export const TENT_ESTIMATE=[0,4,7,10];
// Borders never change during play; the map asks every frame, so keep one per tile list.
const borders=new WeakMap();
export const cachedAdjacency=s=>{let a=borders.get(s.tiles);if(!a){a=provinceAdjacency(s);borders.set(s.tiles,a);}return a;};
// The clue `id` sees for a foreign province bordering one of its own, or null when
// the province is its own or out of sight. Paddy, 18 December 2026: "If a province's
// town is still unexplored we should not see the tent". Players and computer powers alike see only this.
export function garrisonClue(s,id,province,adj=cachedAdjacency(s)){
 const p=typeof province==='string'?s.provinces.find(q=>q.id===province):province;
 if(!p||militaryController(s,p)===id)return null;
 const ours=[...(adj[p.id]??[])].some(q=>{const r=s.provinces.find(x=>x.id===q);return r&&militaryController(s,r)===id;});
 if(!ours)return null;
 const town=s.tiles.find(t=>t.id===p.town);if(!town||!visible(s,id,town))return null;
 return tentsFor(s.armies.filter(u=>u.owner!==id&&u.hp>0&&u.province===p.id).length);
}
export const estimatedGarrison=(s,id,province,adj)=>TENT_ESTIMATE[garrisonClue(s,id,province,adj)??0];
