import {isHuman,humanPlayers} from './human-players.mjs';
import {invasionObjective} from './ai-invasion.mjs';
// Travel to the charted edge, then let end-of-turn observation reveal neighbours.
// Target selection never inspects hidden coast/resource/owner data.
import {SHIPS} from './rules.mjs';
import {transport} from './economy.mjs';
import {shipSea,fleetRoute} from './navy.mjs';
import {portSeas} from './overseas.mjs';
import {seaKnowledge} from './sea-knowledge.mjs';
export function explorationOrder(s,id){
 const n=s.nations[id];if(isHuman(s,id)||!n?.alive||!s.seas)return null;
 const landing=invasionObjective(s,id);
 const staging=u=>landing&&s.seas.zones.find(z=>z.id===u.location)?.coast.some(tid=>s.tiles.some(t=>t.id===tid&&t.province===landing.id));
 const idle=s.ships.filter(u=>u.owner===id&&!staging(u)&&SHIPS[u.type].category>=2&&!u.order&&u.hp>=SHIPS[u.type].hull*.75);
 let ship=idle.filter(u=>u.location!=='home'&&!u.location?.startsWith('port:')).sort((a,b)=>a.id.localeCompare(b.id))[0];
 if(!ship){const free=transport(s,id).cargoFree;
  ship=idle.filter(u=>u.location==='home'&&SHIPS[u.type].category>=2&&free-u.cargo>=3).sort((a,b)=>SHIPS[b.type].move-SHIPS[a.type].move||a.cargo-b.cargo||a.id.localeCompare(b.id))[0];
 }
 if(!ship)return null;
 const start=shipSea(s,ship),zones=new Map(s.seas.zones.map(z=>[z.id,z]));if(!zones.has(start))return null;
 const known=seaKnowledge(s,id).known;known.add(start);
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
export function planExploration(s,id,apply){const order=explorationOrder(s,id);if(!order)return s;try{return apply(s,id,order);}catch{return s;}}
