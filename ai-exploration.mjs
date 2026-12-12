import {isHuman} from './human-players.mjs';
import {invasionObjective} from './ai-invasion.mjs';
import {oldWorldWar} from './ai-campaign.mjs';
// Travel to the charted edge, then let end-of-turn observation reveal neighbours.
// Scouts can head toward the rough area of a trade or conquest target.
import {SHIPS} from './rules.mjs';
import {transport} from './economy.mjs';
import {shipSea,fleetRoute} from './navy.mjs';
import {portSeas,seaPath} from './overseas.mjs';
import {seaKnowledge} from './sea-knowledge.mjs';
import {newWorldHint,newWorldHintDiscovered} from './ai-new-world-trade.mjs';
export function explorationOrder(s,id,hint=newWorldHint(s,id)){
 const n=s.nations[id];if(isHuman(s,id)||!n?.alive||!s.seas)return null;
 const landing=invasionObjective(s,id);
 const scouting=hint&&!newWorldHintDiscovered(s,id,hint);
 // Invasion planning runs first and can order every ship toward an incidental
 // tribal coast. Keep one scout on the conquest route while it is uncharted.
 const redirect=scouting&&hint.purpose==='conquest'&&landing&&!landing.old&&landing.id!==hint.province&&!oldWorldWar(s,id);
 const staging=u=>landing&&s.seas.zones.find(z=>z.id===u.location)?.coast.some(tid=>s.tiles.some(t=>t.id===tid&&t.province===landing.id));
 const idle=s.ships.filter(u=>u.owner===id&&SHIPS[u.type].category>=2&&u.hp>=SHIPS[u.type].hull*.75&&
  (!u.order&&!staging(u)||redirect&&u.order?.job==='sail'&&!u.location?.startsWith('port:')&&u.location!=='home'));
 let ship=idle.filter(u=>u.location!=='home'&&!u.location?.startsWith('port:')).sort((a,b)=>a.id.localeCompare(b.id))[0];
 if(!ship){const free=transport(s,id).cargoFree;
  ship=idle.filter(u=>u.location==='home'&&SHIPS[u.type].category>=2&&free-u.cargo>=3).sort((a,b)=>SHIPS[b.type].move-SHIPS[a.type].move||a.cargo-b.cargo||a.id.localeCompare(b.id))[0];
 }
 if(!ship)return null;
 const start=shipSea(s,ship),zones=new Map(s.seas.zones.map(z=>[z.id,z]));if(!zones.has(start))return null;
 const known=seaKnowledge(s,id).known;known.add(start);
 if(scouting){
  const path=seaPath(s.seas,start,hint.zone);
  if(path){
   const steps=SHIPS[ship.type].move-Number(ship.location==='home');
   // Use the full graph for direction, but sail only the charted part of the route.
   let i=0;while(i<steps&&known.has(path[i+1]))i++;
   if(i||ship.location==='home'){
    if(ship.order?.destination===path[i])return null;
    return {type:'fleet',ships:[ship.id],job:'sail',zone:path[i]};
   }
   return null;
  }
 }
 if(ship.order)return null;
 const queue=[[start]],visited=new Set([start]),frontiers=[];
 while(queue.length){const path=queue.shift(),zone=zones.get(path.at(-1));
  if(zone.adjacent.some(next=>!known.has(next)))frontiers.push(path);
  for(const next of zone.adjacent)if(known.has(next)&&!visited.has(next)){visited.add(next);queue.push([...path,next]);}
 }
 frontiers.sort((a,b)=>a.length-b.length||a.at(-1).localeCompare(b.at(-1)));
 if(frontiers.length){
  const path=frontiers[0],steps=SHIPS[ship.type].move-Number(ship.location==='home');
  const zone=path[Math.min(path.length-1,steps)];
  if(zone!==start||ship.location==='home')return {type:'fleet',ships:[ship.id],job:'sail',zone};
  return null; // Hold this charted sea until its neighbours are revealed.
 }
 if(ship.location!=='home'){
  const home=portSeas(s,n.capital)[0];
  // Find a homeward route confined to charted zones.
  const routes=[[start]],seen=new Set([start]);let path=null;
  while(routes.length){const p=routes.shift();if(p.at(-1)===home){path=p;break;}
   for(const next of zones.get(p.at(-1))?.adjacent??[])if(known.has(next)&&!seen.has(next)){seen.add(next);routes.push([...p,next]);}
  }
  if(path){const direct=fleetRoute(s,id,ship.location,'home');if(direct&&direct.path.every(z=>known.has(z))&&direct.distance<=SHIPS[ship.type].move)return {type:'fleet',ships:[ship.id],job:'sail',zone:'home'};
   const zone=path[Math.min(path.length-1,SHIPS[ship.type].move)];if(zone!==start)return {type:'fleet',ships:[ship.id],job:'sail',zone};
  }
 }
 return null;
}
export function planExploration(s,id,apply){
 const order=explorationOrder(s,id);if(!order)return s;
 try{
  const ship=s.ships.find(u=>u.id===order.ships[0]);
  const ready=ship.order?apply(s,id,{type:'fleet',ships:order.ships,job:'cancel'}):s;
  return apply(ready,id,order);
 }catch{return s;}
}
