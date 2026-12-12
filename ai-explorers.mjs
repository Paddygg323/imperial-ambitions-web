import {canDeployCivilian} from './civilian-access.mjs';
import {newWorldTradePartner} from './ai-new-world-trade.mjs';
import {TERRAIN_RESOURCE} from './rules.mjs';
import {worldIndex,neighbourIds,prospected,visible} from './world.mjs';
// Survey owned mineral terrain before scouting for trading partners.
// Terrain resources are already known to the engine; visit them to reveal neighbouring tiles.
export function explorerOrder(s,id,unit){
 if(unit.type!=='explorer'||unit.owner!==id||unit.order||unit.sleep)return null;
 const n=s.nations[id],ix=worldIndex(s),origin=ix.get(unit.tile),home=ix.get(n.capital);
 const minerals=[7,8,9,10,11];
 const old=new Set(s.provinces.filter(p=>p.old).map(p=>p.id));
 const domestic=s.tiles.filter(t=>t.owner===id&&minerals.includes(t.terrain)&&!prospected(s,id,t))
  .sort((a,b)=>Number(old.has(a.province))-Number(old.has(b.province))||
   Math.hypot(a.x-home.x,a.y-home.y)-Math.hypot(b.x-home.x,b.y-home.y)||a.id.localeCompare(b.id));
 if(domestic.length)return {type:'civilian',unit:unit.id,job:'prospect',tile:domestic[0].id};
 const partner=newWorldTradePartner(s,id)?.target;
 if(partner&&(n.embassies?.includes(partner)||n.consulates?.includes(partner))){
  const provinces=new Set(s.provinces.filter(p=>!p.old&&p.owner===partner).map(p=>p.id));
  const priority=t=>minerals.includes(t.terrain)&&!prospected(s,id,t)?2:TERRAIN_RESOURCE[t.terrain]&&!n.prospected?.includes(t.id)?1:0;
  const t=s.tiles.filter(t=>provinces.has(t.province)&&visible(s,id,t)&&priority(t)&&canDeployCivilian(s,id,unit,t))
   .sort((a,b)=>priority(b)-priority(a)||Math.hypot(a.x-origin.x,a.y-origin.y)-Math.hypot(b.x-origin.x,b.y-origin.y)||a.id.localeCompare(b.id))[0];
  if(t)return {type:'civilian',unit:unit.id,job:priority(t)===2?'prospect':'move',tile:t.id};
 }
 const revealed=new Set(n.revealed??[]),visited=new Set(n.prospected??[]);
 // ai-temperaments revision 1: survey revealed New World mineral terrain, where
 // gold, silver, gems and diamonds are found, before scouting further. Only the
 // visible terrain is used; the deposit's identity stays hidden until surveyed.
 const deposits=s.tiles.filter(t=>revealed.has(t.id)&&!old.has(t.province)&&minerals.includes(t.terrain)&&!prospected(s,id,t)&&canDeployCivilian(s,id,unit,t))
  .sort((a,b)=>Math.hypot(a.x-origin.x,a.y-origin.y)-Math.hypot(b.x-origin.x,b.y-origin.y)||a.id.localeCompare(b.id));
 if(deposits.length)return {type:'civilian',unit:unit.id,job:'prospect',tile:deposits[0].id};
 const frontiers=s.tiles.filter(t=>revealed.has(t.id)&&!old.has(t.province)&&!visited.has(t.id)&&canDeployCivilian(s,id,unit,t));
 const newNeighbours=t=>neighbourIds(t).filter(key=>!revealed.has(key)).length;
 frontiers.sort((a,b)=>newNeighbours(b)-newNeighbours(a)||Math.hypot(a.x-origin.x,a.y-origin.y)-Math.hypot(b.x-origin.x,b.y-origin.y)||a.id.localeCompare(b.id));
 const t=frontiers[0];if(!t)return null;
 return {type:'civilian',unit:unit.id,job:minerals.includes(t.terrain)&&!prospected(s,id,t)?'prospect':'move',tile:t.id};
}
