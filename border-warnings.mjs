import {isHuman} from './human-players.mjs';
import {militaryController} from './province-control.mjs';
import {garrisonClue,cachedAdjacency} from './garrison-clue.mjs';
import {atWar} from './diplomacy.mjs';
import {nameOf} from './rules.mjs';
// Paddy, 21 December 2026: "We should get an enemy build up along border warning in the
// turn news with the name of the province they are built up in. We also need a warning
// saying enemy is invading with the name of the province if they establish a beachead
// with a boat on one of our provinces."
// Players learn only what the border tents show (garrison-clue.mjs), so a build-up is a
// rise in the tents a player can see, never a look at the enemy roster.
const TENT_MEANING=['no regiments','up to 4 regiments','5 to 7 regiments','8 or more regiments'];
const owner=(s,id)=>s.nations[id]?nameOf(id):s.minors?.[id]?.name??nameOf(id);
export function borderWarnings(s){
 const reports=[],adj=cachedAdjacency(s);
 for(const [id,n] of Object.entries(s.nations)){
  if(!n.alive||!isHuman(s,id))continue;
  const seen={},previous=n.borderTents;
  for(const p of s.provinces){
   const tents=garrisonClue(s,id,p,adj);if(tents==null)continue;seen[p.id]=tents;
   const before=previous?.[p.id];if(before==null||tents<=before)continue;
   // A first guard on a quiet border is routine in peacetime; at war any rise matters.
   const foe=militaryController(s,p);if(tents<2&&!atWar(s,id,foe))continue;
   const ours=[...(adj[p.id]??[])].map(q=>s.provinces.find(x=>x.id===q)).filter(q=>q&&militaryController(s,q)===id).map(q=>q.name);
   reports.push({nation:id,kind:'borderBuildUp',province:p.id,owner:foe,tents,
    text:`Troops massing on our border: ${owner(s,foe)} now shows ${tents} ${tents===1?'tent':'tents'} in ${p.name} (${TENT_MEANING[tents]}), next to ${ours.join(' and ')}.`});
  }
  n.borderTents=seen;
  const landings=new Map();
  for(const ship of s.ships){
   if(ship.owner===id||ship.hp<=0||ship.order?.job!=='beachhead'||ship.order.readyTurn>s.turn)continue;
   const p=s.provinces.find(q=>q.id===ship.order.province);if(!p||militaryController(s,p)!==id)continue;
   const key=ship.owner+':'+p.id,entry=landings.get(key)??{owner:ship.owner,province:p,ships:0,fresh:false};
   entry.ships++;entry.fresh||=ship.order.readyTurn===s.turn;landings.set(key,entry);
  }
  for(const {owner:foe,province:p,ships,fresh} of landings.values())reports.push({nation:id,kind:'invasionWarning',province:p.id,owner:foe,ships,
   text:`Invasion warning: ${owner(s,foe)} ${fresh?'has established':'still holds'} a beachhead on ${p.name} with ${ships} ${ships===1?'ship':'ships'}. Its regiments can land there at the end of this turn.`});
 }
 return reports;
}
