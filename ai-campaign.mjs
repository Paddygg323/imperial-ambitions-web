import {isHuman} from './human-players.mjs';
import {militaryController} from './province-control.mjs';
import {overseasSupplyObjective,weakestTribalCoast} from './ai-overseas-supply.mjs';
import {aiTemperament} from './ai-temperament.mjs';
import {aiPolicy} from './ai-policy.mjs';
import {newWorldHint} from './ai-new-world-trade.mjs';
// Rebuild campaign policy, not a recovered original AI algorithm. Targets use
// public borders/territory, own readiness and the tent clues a player sees beside
// its borders (garrison-clue.mjs); no hidden enemy rosters.
import {campaignLine,siegePlan,siegeReady,siegeGunsReady} from './ai-siege.mjs';
import {provinceAdjacency} from './world.mjs';
import {atWar} from './diplomacy.mjs';
import {ARMY,SHIPS} from './rules.mjs';
import {transport} from './economy.mjs';
import {fleetRoute} from './navy.mjs';
import {seaKnowledge} from './sea-knowledge.mjs';
import {armyStrength} from './ai-army-strength.mjs';
import {attackLine,attackScore,openTarget} from './ai-front.mjs';
export function oldWorldWar(s,id){
 return (s.wars??[]).some(pair=>pair.includes(id)&&pair.some(enemy=>enemy!==id&&(s.nations[enemy]?.alive||s.provinces.some(p=>p.old&&p.owner===enemy))));
}
export function capitalThreatened(s,id,capital,adj){
 return s.armies.some(u=>u.owner!==id&&u.hp>0&&adj[capital]?.has(u.province)&&s.provinces.some(p=>p.id===u.province&&p.old&&militaryController(s,p)===u.owner));
}
export function campaignObjective(s,id){
 const n=s.nations[id];if(isHuman(s,id)||!n?.alive)return null;
 const {war}=aiPolicy(s,id);
 const oldWorld=p=>p.old||!!s.nations[militaryController(s,p)];
 const eligible=p=>war!=='never'||!oldWorld(p);
 const adj=provinceAdjacency(s),owned=s.provinces.filter(p=>militaryController(s,p)===id);
 const tileIndex=new Map(s.tiles.map(t=>[t.id,t])),revealed=new Set(n.revealed??[]),knownCoasts=new Set((s.seas?.zones??[]).flatMap(z=>z.coast.filter(tid=>revealed.has(tid)).map(tid=>tileIndex.get(tid)?.province)));
 const border=s.provinces.filter(p=>militaryController(s,p)!==id&&owned.some(q=>adj[q.id]?.has(p.id)));
 const tribalCoastSet=()=>new Set((s.seas?.zones??[]).filter(z=>z.coast.some(tid=>revealed.has(tid))&&fleetRoute(s,id,'home',z.id)).flatMap(z=>z.coast.filter(tid=>revealed.has(tid)).map(tid=>tileIndex.get(tid)?.province)));
 const ranked=ps=>ps.sort((a,b)=>(a.fort??0)-(b.fort??0)||Number(b.capital)-Number(a.capital)||a.id.localeCompare(b.id));
 // In a war, a European land front comes first: Spain declared on Portugal for
 // Lisbon, then turned to an unfortified Portuguese colony beside its own and
 // never attacked. Land fronts still come before sea invasions.
 const atWarWith=p=>eligible(p)&&militaryController(s,p)!==id&&atWar(s,id,militaryController(s,p));
 // Paddy, 12 December 2026: "They will make no progress on amsterdam as they dont have
 // horse artillary". Without any guns a fortified European target cannot fall, so an
 // enemy colony beside one of ours comes first.
 // Paddy, 16 December 2026: "why isnt spain attacking in the new world? The reason for
 // the war was that they shared a new world border with holland. Taking a capital is
 // ideal but without horse artillary its not an option". One gun is not a siege: a
 // fortified target counts only once the power holds the guns its siege rule needs.
 // Paddy, 18 December 2026: look "for weaknesses in the enemies defence" and capture
 // key provinces. Among enemy border provinces the one whose tents and fort cost least
 // for its worth, the enemy land it opens and its capital comes first (ai-front.mjs).
 const scored=ps=>{const score=new Map(ps.map(p=>[p,attackScore(s,id,p)]));return ranked(ps).sort((a,b)=>score.get(b)-score.get(a));};
 // Paddy, 24 December 2026: "this aiming at one province thing needs to go. The AI
 // should be trying to take a province wherever it identifies a weakness. If France cant
 // take Zeeland it should just attack somewhere else. there should be no getting stuck one
 // one province unless that province is the only way in and then an ai might build up
 // units to try to force a way in. The AI should also resort to sending boats if it cant
 // get through on the ground border. And should consider sending a boat to the new
 // world." So the objective (where reinforcements gather; planMilitary also strikes every
 // other weak spot it can afford) is a province it can take now: unfortified or within
 // its guns' reach, and no more line than its fit regiments. Land first, then enemy coasts
 // by sea (Paddy: "Fall back to boats, including New World provinces captured by your
 // enemy already"), then a breachable border province to gather against. Failing those, a martial power that can field the guns builds up against the
 // best fortified border province; any other power (and a martial one with no guns to
 // bring) takes its army to the New World tribes for some benefit from it, and only then
 // gathers at a fort.
 const fitRegiments=s.armies.filter(u=>u.owner===id&&u.hp>=75&&u.type!=='general').length;
 const breachable=p=>!(p.fort>0)||siegeGunsReady(s,id,p);
 const takeable=p=>{
  if(!breachable(p))return false;
  const tribal=!p.old&&!s.nations[militaryController(s,p)];
  return fitRegiments>=(openTarget(s,id,p,tribal)?1:attackLine(s,id,p,tribal))+siegePlan(s,id,p).count;
 };
 const enemyBorder=border.filter(p=>eligible(p)&&atWar(s,id,militaryController(s,p)));
 const land=scored(enemyBorder.filter(p=>p.old&&takeable(p)))[0]??scored(enemyBorder.filter(takeable))[0];if(land)return land;
 const enemyCoasts=s.provinces.filter(p=>eligible(p)&&!border.includes(p)&&militaryController(s,p)!==id&&atWar(s,id,militaryController(s,p))&&knownCoasts.has(p.id));
 const sea=scored(enemyCoasts.filter(p=>p.old&&takeable(p)))[0]??scored(enemyCoasts.filter(takeable))[0];if(sea)return sea;
 // A border province it could breach but lacks the regiments for: gather there.
 const gather=scored(enemyBorder.filter(p=>p.old&&breachable(p)))[0]??scored(enemyBorder.filter(breachable))[0];if(gather)return gather;
 const fortified=scored(enemyBorder.filter(p=>p.old))[0]??scored(enemyBorder)[0];
 if(fortified&&aiTemperament(s,id).military===1&&(!(fortified.fort>0)||siegePlan(s,id,fortified).count>0))return fortified;
 if(fortified||enemyCoasts.length){
  const tribes=weakestTribalCoast(s,id,tribalCoastSet());if(tribes)return tribes;
 }
 if(fortified)return fortified;
 const coastal=scored(enemyCoasts.filter(p=>p.old))[0]??scored(enemyCoasts)[0];if(coastal)return coastal;
 // Do not start another war while an existing enemy still holds territory,
 // including an overseas front requiring a naval campaign.
 if((s.wars??[]).some(pair=>pair.includes(id)&&s.provinces.some(p=>militaryController(s,p)===pair.find(x=>x!==id))))return null;
 // ai-temperaments revision 2 rebuild policy: revealed tribal coasts are
 // expedition opportunities from the start, independent of industrial growth.
 // ai-temperaments revision 3: once ready for an Old World war (Road
 // Construction, a Horse Artillery regiment and enough strength), a power turns
 // to Europe after securing any missing skilled-workforce crop; until then, and
 // when Europe offers no target, it takes tribal coasts.
 const europe=()=>{
 if(war==='never')return null;
  const regiments=s.armies.filter(u=>u.owner===id&&u.hp>0);
  const strength=n.workers.length+regiments.length;
  // Military-minded powers can consider the same minor-first options sooner.
  if(!n.known.includes('45')||strength<campaignStrength(s,id,war)||n.workers.length<6)return null;
  if(!regiments.some(u=>ARMY[u.type]?.category===8&&ARMY[u.type].era>=2))return null;
  const allied=owner=>(s.alliances??[]).some(pair=>pair.includes(id)&&pair.includes(owner));
  const oldWorldTarget=p=>{
   const controller=militaryController(s,p);
   return oldWorld(p)&&s.nations[controller]?.alive!==false&&s.nations[p.owner]?.alive!==false&&!allied(controller);
  };
  // Europe itself first (victory is decided there); a rival's colony only when
  // no European border or reachable European coast offers a target.
  // Reachable targets: European border, known European coast, bordering colony, known colonial coast.
  const tier=p=>p.old?(border.includes(p)?0:1):border.includes(p)?2:3;
  const options=s.provinces.filter(p=>oldWorldTarget(p)&&militaryController(s,p)!==id&&(border.includes(p)||knownCoasts.has(p.id)));
  if(!options.length)return null;
  // Paddy, 11 December 2026: "Adjacency in the new world should be a war influencer -
  // so should weak army". An owner is more attractive the weaker its army against
  // ours (regiments weighted by type) and when it borders us in Europe or the New World.
  const ownStrength=Math.max(1,armyStrength(s,id)),controllers=[...new Set(options.map(p=>militaryController(s,p)))];
  const neighbour=(owner,old)=>owned.some(q=>!!q.old===old&&[...(adj[q.id]??[])].some(x=>{const p=s.provinces.find(r=>r.id===x);return p&&militaryController(s,p)===owner;}));
  // Paddy, 12 December 2026: "Forts should count for something". Simulated against
  // four musketeers: unfortified needs 5 attackers, a level 1 fort guns and about 7, level
  // 2 about 9, level 3 nearly ten guns. An owner is judged by its weakest reachable fort.
  const fortFactor=owner=>1+.45*Math.min(...options.filter(p=>militaryController(s,p)===owner).map(p=>p.fort??0));
  const appeal=Object.fromEntries(controllers.map(owner=>[owner,armyStrength(s,owner)/ownStrength*fortFactor(owner)*(neighbour(owner,true)?.6:1)*(neighbour(owner,false)?.75:1)]));
  // Prefer a compact neighbouring minor before opening a Great Power war.
  const counts=Object.fromEntries(controllers.map(owner=>[owner,s.provinces.filter(p=>militaryController(s,p)===owner).length]));
  const ownerOrder=war==='great-power'?-1:1,owner=p=>militaryController(s,p);
  return options.sort((a,b)=>ownerOrder*(Number(!!s.nations[owner(a)])-Number(!!s.nations[owner(b)]))||appeal[owner(a)]-appeal[owner(b)]||counts[owner(a)]-counts[owner(b)]||tier(a)-tier(b)||(a.fort??0)-(b.fort??0)||a.id.localeCompare(b.id))[0];
 };
 const regimentsNow=s.armies.filter(u=>u.owner===id&&u.hp>0);
 const ready=war!=='never'&&n.known.includes('45')&&n.workers.length>=6&&n.workers.length+regimentsNow.length>=campaignStrength(s,id,war)&&regimentsNow.some(u=>ARMY[u.type]?.category===8&&ARMY[u.type].era>=2);
 if(!oldWorldWar(s,id)&&knownCoasts.size){
  const tribalCoasts=tribalCoastSet();
  const supply=overseasSupplyObjective(s,id,tribalCoasts);if(supply)return supply;
  // A missing skilled-workforce crop comes first; then a ready power turns to Europe.
  if(ready){const target=europe();if(target)return target;}
  // A strong army on a weak economy only loses ground by waiting: fight in the New
  // World now, against a rival's colony beside our own, and until there is one take the
  // tribal land that reaches a rival colony.
  if(war!=='never'&&desperateForWar(s,id)){
   const allied=owner=>(s.alliances??[]).some(pair=>pair.includes(id)&&pair.includes(owner));
   const rivalColony=p=>!p.old&&militaryController(s,p)!==id&&s.nations[militaryController(s,p)]?.alive&&!allied(militaryController(s,p));
   const colony=border.filter(rivalColony).sort((a,b)=>armyStrength(s,militaryController(s,a))-armyStrength(s,militaryController(s,b))||(a.fort??0)-(b.fort??0)||a.id.localeCompare(b.id))[0];
   if(colony)return colony;
   const reaching=new Set([...tribalCoasts].filter(pid=>[...(adj[pid]??[])].some(x=>{const q=s.provinces.find(r=>r.id===x);return q&&rivalColony(q);})));
   const step=weakestTribalCoast(s,id,reaching);if(step)return step;
  }
  const hint=newWorldHint(s,id);
  const hinted=hint?.purpose==='conquest'&&s.provinces.find(p=>p.id===hint.province);
  if(hinted&&militaryController(s,hinted)!==id){
   const hintedCoasts=new Set(s.provinces.filter(p=>militaryController(s,p)===hint.target&&tribalCoasts.has(p.id)).map(p=>p.id));
   if(hintedCoasts.has(hinted.id)&&weakestTribalCoast(s,id,new Set([hinted.id])))return hinted;
   const target=weakestTribalCoast(s,id,hintedCoasts);if(target)return target;
  }
  const weakest=weakestTribalCoast(s,id,tribalCoasts);if(weakest)return weakest;
 }
 return europe();
}
// Paddy, 12 December 2026: "Spains positition of having a strong military and weak
// production should make them favour a war. They should be attaching new world
// provinces until they border another nation and then they should attack there. AI
// nations should mostly be peacful before they discover horse artillary but in this
// spot Spain's only way to stay competitive is to start a war." Then: "These early
// wars should be rare and just in this exact position where they have the strongest
// army but less than half the work force of another nation". So: the strongest army
// (regiments weighted by type) of all living Great Powers, and fewer than half the
// workers of at least one of them.
export function desperateForWar(s,id){
 const powers=Object.keys(s.nations).filter(o=>s.nations[o].alive&&o!==id);if(!powers.length)return false;
 const own=armyStrength(s,id),workers=s.nations[id].workers.length;
 return own>0&&powers.every(o=>armyStrength(s,o)<own)&&powers.some(o=>workers*2<s.nations[o].workers.length);
}
export function campaignStrength(s,id,war){
 return war==='early'?10:aiTemperament(s,id).military===1?12:14;
}
export function planCampaignDeclaration(s,id,apply){
 const {war}=aiPolicy(s,id);if(war==='never')return s;
 const p=campaignObjective(s,id);if(!p||atWar(s,id,militaryController(s,p))||(s.declarations??[]).some(d=>d.nation===id||d.target===id))return s;
 if(p.anarchy||(!p.old&&!s.nations[militaryController(s,p)]))return s; // Tribes need no declaration.
 const n=s.nations[id];if(n.cash<(war==='early'?800:aiTemperament(s,id).military===1?1200:1500))return s;
 const adj=provinceAdjacency(s),capital=s.tiles.find(t=>t.id===n.capital)?.province;
 const available=province=>s.armies.filter(u=>u.owner===id&&u.province===province&&u.hp>=75&&!u.order);
 if(capitalThreatened(s,id,capital,adj)&&available(capital).length<2)return s;
 const remote=!s.provinces.some(q=>militaryController(s,q)===id&&adj[q.id]?.has(p.id));
 // A declaration must leave the attacking provinces' wartime reserve intact.
 const force=s.provinces.filter(q=>militaryController(s,q)===id&&(remote?s.tiles.some(t=>t.province===q.id&&(t.port||t.id===n.capital)):adj[q.id]?.has(p.id))).flatMap(q=>available(q.id).sort((a,b)=>Number(ARMY[a.type].category>=8)-Number(ARMY[b.type].category>=8)).slice(2));
 const guns=siegePlan(s,id,p).count,line=campaignLine(p,false,p.old&&!s.nations[militaryController(s,p)]);
 if(force.length<line+guns||!siegeReady(force,p.fort??0,line))return s;
 if(remote){
  const holds=s.ships.filter(u=>u.owner===id&&u.hp>=SHIPS[u.type].hull*.75).reduce((q,u)=>q+u.cargo,0)-transport(s,id).cargoUsed-3;
  // Old World seas are charted from the start (seaKnowledge); seenSea records only discoveries.
  const charted=seaKnowledge(s,id).known,route=s.seas.zones.filter(z=>z.coast.some(tid=>n.revealed.includes(tid)&&s.tiles.some(t=>t.id===tid&&t.province===p.id))).some(z=>fleetRoute(s,id,'home',z.id)?.path.every(k=>charted.has(k)));
  if(holds<line+guns||!route)return s;
 }
 return apply(s,id,{type:'declareWar',target:militaryController(s,p)});
}
// Other enemy provinces on the same front it could attack this turn: beside one of its
// own, at war, and either unfortified or within reach of the guns it holds. Paddy, 24
// December 2026: "Maybe we also need a chance of a sudden switch of target province to
// make it even more unpredictable" (ai-raid.mjs switchObjective).
export function campaignAlternatives(s,id,objective){
 if(!objective)return [];
 const adj=provinceAdjacency(s),owned=s.provinces.filter(p=>militaryController(s,p)===id);
 const {war}=aiPolicy(s,id);
 return s.provinces.filter(p=>{
  const owner=militaryController(s,p);
  if(p.id===objective.id||!owner||owner===id||!!p.old!==!!objective.old||!atWar(s,id,owner))return false;
  if(war==='never'&&(p.old||s.nations[owner]))return false;
  return owned.some(q=>adj[q.id]?.has(p.id))&&(!(p.fort>0)||siegeGunsReady(s,id,p));
 }).sort((a,b)=>a.id.localeCompare(b.id));
}
