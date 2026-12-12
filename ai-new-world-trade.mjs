import {isHuman} from './human-players.mjs';
import {aiTemperament} from './ai-temperament.mjs';
import {atWar} from './diplomacy.mjs';
import {portSeas,seaDistance} from './overseas.mjs';
import {RICHES} from './rules.mjs';
import {militaryController} from './province-control.mjs';

function hintPurpose(s,id){
 if(!s.nations[id]?.alive||isHuman(s,id))return null;
 const temperament=aiTemperament(s,id);
 return temperament.trade===2?'trade':temperament.military===1?'conquest':null;
}

// ai-temperaments revision 3 rebuild policy (owner direction): military-minded powers receive a riches-province hint.
export function newWorldHint(s,id){
 if(!s.seas||!hintPurpose(s,id))return null;
 const tiles=new Map(s.tiles.map(t=>[t.id,t])),provinces=new Map(s.provinces.filter(p=>!p.old).map(p=>[p.id,p]));
 const zonesByProvince=new Map();
 for(const z of s.seas.zones)for(const tid of z.coast){
  const province=tiles.get(tid)?.province;
  if(!zonesByProvince.has(province))zonesByProvince.set(province,new Set());
  zonesByProvince.get(province).add(z.id);
 }
 const livingTribe=m=>m&&m.alive!==false&&!m.joinedBy&&!m.colonyOf;
 const trade=Object.entries(s.minors??{}).flatMap(([target,m])=>{
  const capitalTile=m.capital,province=tiles.get(capitalTile)?.province;
  if(!livingTribe(m)||provinces.get(province)?.owner!==target)return [];
  return [{target,capitalTile,zones:zonesByProvince.get(province)??[]}];
 });
 const deposits=new Set(s.tiles.filter(t=>RICHES[t.resource]>0&&t.resource!=='spices').map(t=>t.province));
 const conquest=[...provinces.values()].filter(p=>deposits.has(p.id)&&livingTribe(s.minors?.[p.owner])&&zonesByProvince.has(p.id))
  .map(p=>({target:p.owner,province:p.id,zones:zonesByProvince.get(p.id)}));
 const chosen=new Set(),reserved=new Set();
 // One riches province per power: no hint once it controls one. Stateless, so
 // nothing is saved and multiplayer views cannot reveal the hinted province.
 const holdsRiches=power=>[...provinces.values()].some(p=>deposits.has(p.id)&&militaryController(s,p)===power);
 const powers=Object.keys(s.nations).sort().map(power=>({power,purpose:hintPurpose(s,power)})).filter(p=>p.purpose!=='conquest'||!holdsRiches(p.power));
 for(const {power,purpose} of [...powers.filter(p=>p.purpose==='trade'),...powers.filter(p=>p.purpose==='conquest')]){
  const eligible=target=>!chosen.has(target)&&!atWar(s,power,target)&&!(s.declarations??[]).some(o=>o.nation===power&&o.target===target||o.nation===target&&o.target===power);
  const home=portSeas(s,s.nations[power].capital)[0];
  const candidates=(purpose==='trade'?trade:conquest).flatMap(({zones,...hint})=>{
   if(!eligible(hint.target)||reserved.has(hint.province))return [];
   return [...zones].map(zone=>({hint:{...hint,zone,purpose},distance:seaDistance(s.seas,home,zone)}));
  }).filter(p=>Number.isFinite(p.distance))
   .sort((a,b)=>a.distance-b.distance||a.hint.target.localeCompare(b.hint.target)
    ||(a.hint.province??'').localeCompare(b.hint.province??'')||a.hint.zone.localeCompare(b.hint.zone));
  const best=candidates[0]?.hint;
  if(power===id)return best??null;
  if(best)(purpose==='trade'?chosen:reserved).add(best.province??best.target);
 }
 return null;
}

export function newWorldTradePartner(s,id){
 return hintPurpose(s,id)==='trade'?newWorldHint(s,id):null;
}

export function newWorldPartnerDiscovered(s,id,target){
 const provinces=new Set(s.provinces.filter(p=>p.owner===target).map(p=>p.id));
 const revealed=new Set(s.nations[id].revealed??[]);
 return s.tiles.some(t=>provinces.has(t.province)&&revealed.has(t.id));
}

export function newWorldHintDiscovered(s,id,hint){
 if(hint.purpose==='trade')return newWorldPartnerDiscovered(s,id,hint.target);
 const revealed=new Set(s.nations[id].revealed??[]);
 return s.tiles.some(t=>t.province===hint.province&&revealed.has(t.id));
}
