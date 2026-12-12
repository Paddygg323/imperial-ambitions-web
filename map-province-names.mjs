import names from './data/overseas-names.mjs';
// Original66c900 +54c6d2: one counter per owner, ascending province records.
// Historical Europe already uses scenario names; only overseas names returned.
// Owner, 10 December 2026: "the first names on the list are the capitals". Once
// a native capital is established, its province takes the first name (Cherokee,
// Tenochitlan, Cuzco…); the other provinces take the rest in record order.
export function originalOverseasNames(raw){
 const counts=Array(22).fill(0),result=new Map(),capitals=new Map();
 const p=new DataView(raw.provinces.buffer,raw.provinces.byteOffset,raw.provinces.byteLength);
 const overseas=id=>p.getInt16(id*212+124,true)!==-1&&raw.provinces[id*212]>=12&&raw.provinces[id*212]<22;
 if(raw.tiles)for(let id=0;id<152;id++){
  if(!overseas(id))continue;const owner=raw.provinces[id*212],town=p.getInt16(id*212+68,true);
  if(town>=0&&raw.tiles[town*40+28]&1&&!capitals.has(owner))capitals.set(owner,id);
 }
 for(let id=0;id<152;id++){
  if(!overseas(id))continue;const owner=raw.provinces[id*212];
  if(capitals.get(owner)===id){result.set(id,names[owner][0]);continue;}
  const index=counts[owner]++ +(capitals.has(owner)?1:0),name=names[owner]?.[index];
  if(!name)throw Error(`Missing original name for country ${owner}, index ${index+1}`);
  result.set(id,name);
 }
 return result;
}
