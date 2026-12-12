// Paddy, 12 December 2026: "Does new world expansion come with diplomatic penalties in
// the old world" (it did not); "New world expansion should have small diplomacy
// penalities maybe 2 per land taken. for any power you have more land than".
// When a Great Power takes a New World province, every other living Great Power that
// now holds fewer provinces than it loses 2 points of relations with it (both
// directions). The penalty never pushes a relation below the peacetime floor of 50,
// and never raises one already below it. Paddy, 12 December 2026: it does not apply
// when the land is taken from another Great Power; only tribal land counts.
export const NEW_WORLD_ENVY=2,RELATION_FLOOR=50;
export function recordNewWorldEnvy(s,taker,province,from){
 if(province.old||!s.nations[taker]||s.nations[from])return [];
 const land=id=>s.provinces.filter(p=>p.owner===id).length,own=land(taker),affected=[];
 for(const [id,n] of Object.entries(s.nations)){
  if(id===taker||n.alive===false||land(id)>=own)continue;
  s.relations??={};
  const current=s.relations[id]?.[taker]??s.relations[taker]?.[id]??90;
  const next=current<RELATION_FLOOR?current:Math.max(RELATION_FLOOR,current-NEW_WORLD_ENVY);
  (s.relations[id]??={})[taker]=next;(s.relations[taker]??={})[id]=next;
  affected.push(id);
 }
 return affected;
}
