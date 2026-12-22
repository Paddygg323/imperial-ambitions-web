import {regimentStats} from './regiment-stats.mjs';
import {regimentRange} from './emplaced.mjs';
// Rebuild tactical AI policy, not a copy of the original AI. All actions go
// through battleCommand; the opponent has no extra movement, fire or health.
import {ARMY} from './rules.mjs';
import {battleCommand,openFieldPaths,canTargetRegiment,canBombardWall,battleSideCanAct} from './battle.mjs';
import {deploymentTiles,tacticalDistance,tacticalNeighbours,retreatDistances} from './battlefield.mjs';
import {usesMelee,terrainDamage,fortifiedDamage} from './tactical.mjs';
import {fortCrossing,intactWall,canCrossWall,wallSegment} from './fort.mjs';
import {troopStrength} from './battle-strength.mjs';

export function chooseBattleAction(b,nation){
 const side=[b.attacker,b.defender].indexOf(nation);
 if(side<0)throw Error('Nation is not part of this battle');
 if(b.phase==='finished')return null;
 if(b.cells.some(c=>c.fort)&&!b.fortification)throw Error('Missing fort section state');
 const own=b.units.filter(u=>u.side===side),placed=own.filter(u=>u.tile!==null);
 if(b.phase==='deployment'){
  if(b.ready[side])return null;
  const reserves=own.filter(u=>u.tile===null).sort((a,c)=>deployValue(c)-deployValue(a)||a.id.localeCompare(c.id));
  const tiles=deploymentTiles(b,side);
  if(placed.filter(u=>!u.emplaced).length>=b.limits[side]||!reserves.length||!tiles.length)return {type:'ready'};
  const u=reserves[0],d=regimentStats(u),front=d.melee>=d.firepower&&u.type!=='general';
  tiles.sort((a,c)=>{
   const rank=t=>Math.abs(Math.floor(t/b.width)-Math.floor(b.height/2))*3+(front?(side===0?-1:1):(side===0?1:-1))*(t%b.width);
   return rank(a)-rank(c)||a-c;
  });
  return {type:'deploy',unit:u.id,tile:tiles[0]};
 }
 if(b.activeSide!==side)return null;
 const enemies=b.units.filter(u=>u.side!==side&&u.tile!==null&&[0,1].includes(u.state));
 const available=placed.filter(u=>u.state===0&&!u.done);
 // Original Retreat selects AI strategy 0 (0x619c74 / 0x612189), not
 // immediate removal. Route living troops out using normal movement/fire.
 if(b.retreating?.[side]){
  const distances=retreatDistances(b,side),exit=side===0?0:b.activeWidth-1;
  for(const u of available.filter(u=>!u.emplaced)){
   if(u.tile%b.width===exit)return {type:'withdraw',unit:u.id};
   let target=u.tile,best=distances.get(u.tile)??Infinity;
   for(const tile of openFieldPaths(b,u.id).keys()){
    const d=distances.get(tile)??Infinity;if(d<best){best=d;target=tile;}
   }
   if(target!==u.tile)return {type:'move',unit:u.id,tile:target};
  }
  // Fleeing is a movement order. Don't send blocked troops charging back into
  // combat. Allies move first; a blocked regiment tries again next turn.
  if(available.length)return {type:'done',unit:available[0].id};
  return {type:'endTurn'};
 }
 const distance=(a,c)=>tacticalDistance(a,c,b.width,b.height);
 // Rally before committing a damaged regiment to another exchange.
 for(const u of available.filter(u=>u.type==='general')){
  const adjacent=tacticalNeighbours(u.tile,b.width,b.height);
  if(placed.some(t=>t.id!==u.id&&[0,1].includes(t.state)&&t.effective<t.hp&&adjacent.includes(t.tile)))return {type:'rally',unit:u.id};
 }
 // Rally first: it restores fleeing strength.
 // Paddy, 16 December 2026: "When an old world power is in a clearly lost fight they
 // should retreat. The Spanish knight moved forwards and so died when he could have run
 // away"; "The AI should retreat if its under half strength or if it cant kill any more
 // enemy units." Rebuild policy, not native AI: see clearlyLost.
 if(clearlyLost(b,side))return {type:'retreat'};
 const stance=side===1?fortStance(b):null;
 if(stance==='flee')return {type:'retreat'};
 // Manual p63: against an unreinforced fort, draw its shot with infantry
 // before moving light artillery into its firing zone. No combat-rule changes.
 // ai-temperaments revision 3: the diversion also applies when some defenders
 // have sallied; the live emplacement still outranges Horse Artillery.
 const emplacements=side===0&&b.fortification?enemies.filter(e=>e.emplaced&&e.state===0):[];
 const diversion=side===0&&b.fortification&&emplacements.length&&placed.some(u=>u.state===0&&ARMY[u.type].category===8);
 const bait=diversion?placed.filter(u=>u.state===0&&ARMY[u.type].category<8&&regimentStats(u).firepower>0&&u.type!=='general').sort((a,c)=>a.hp-c.hp||a.id.localeCompare(c.id))[0]:null;
 const readyEmplacements=diversion?emplacements.filter(u=>u.fireReady):[];
 if(bait&&readyEmplacements.length&&!bait.done&&bait.fireReady&&bait.moveLeft>0){
  let destination=bait.tile,nearest=Math.min(...emplacements.map(e=>distance(bait.tile,e.tile)));
  for(const tile of openFieldPaths(b,bait.id).keys()){const d=Math.min(...emplacements.map(e=>distance(tile,e.tile)));if(d<nearest){nearest=d;destination=tile;}}
  if(destination!==bait.tile)return {type:'move',unit:bait.id,tile:destination};
 }
 let best=null;
 for(const u of available){
  const def=regimentStats(u);if(!u.fireReady||def.category===9&&u.movedThisTurn)continue;
  for(const target of enemies){
   if(!canTargetRegiment(b,u,target))continue;
   const crossing=fortCrossing(b,u.tile,target.tile),wall=crossing&&intactWall(b,crossing);
   const range=distance(u.tile,target.tile),melee=usesMelee(u,target,{adjacent:range===1,wall});
   if(!melee&&!(def.firepower>0&&range<=regimentRange(u)))continue;
   const generals=placedGenerals(b,target.side);
   const terrain={attackerTerrain:b.cells[u.tile].terrain,defenderTerrain:b.cells[target.tile].terrain};
   const loss=wall?fortifiedDamage(u,target,{level:b.fortification.level,attackerSide:side,generals,...terrain}):terrainDamage(u,target,{melee,generals,...terrain});
   let score=Math.min(target.hp,loss.physicalLoss)+Math.min(target.effective,loss.effectiveLoss);
   if(target.state===0&&loss.effectiveLoss>=target.effective)score+=40;
   if(melee&&loss.effectiveLoss<target.effective&&loss.physicalLoss<target.hp){
    const reply=terrainDamage({...target,hp:target.hp-loss.physicalLoss},u,{melee:true,generals:placedGenerals(b,side),attackerTerrain:terrain.defenderTerrain,defenderTerrain:terrain.attackerTerrain});
    score-=reply.physicalLoss*.8+reply.effectiveLoss*.4;
   }
   // Paddy, 21 December 2026: "They should aim for ranged units if they can reach them".
   if(isRanged(target))score+=RANGED_TARGET_BONUS;
   if(u.type==='general')score-=50;
   if(!best||score>best.score)best={score,action:{type:'attack',unit:u.id,target:target.id}};
  }
 }
 if(best&&best.score>0)return best.action;
 const closedFort=side===0&&b.fortification&&b.fortification.segments.every(h=>h>0);
 const activeGuns=placed.some(u=>u.state===0&&[8,9].includes(ARMY[u.type].category));
 // An intact wall with no remaining guns or exposed target cannot be breached.
 // Use the normal retreat movement rather than waiting for the battle timeout.
 if(closedFort&&!activeGuns&&!best&&!b.retreating?.[side])return {type:'retreat'};
 // Concentrate on a damaged section instead of scattering bombardment.
 // Defenders preserve their own walls. This is rebuild policy, not native AI.
 // Native LaFireOn: a broken emplacement collapses the wall in front of it, so
 // a gun that can still reach a firing position on a live emplacement moves
 // there instead of chipping at a full wall section (5-9 damage a shot).
 const approaching=u=>{if(!emplacements.length||!u.moveLeft||![8,9].includes(ARMY[u.type].category))return false;const d=firingRoutes(b,u,emplacements).get(u.tile);return d!==undefined&&d>0;};
 if(side===0&&b.fortification){
  const shots=[];
  for(const u of available)if(!approaching(u))for(let tile=b.width;tile<b.cells.length;tile++)if(canBombardWall(b,u,tile)){
   const health=b.fortification.segments[wallSegment(b,tile)];
   const proximity=Math.min(...enemies.map(e=>distance(tile,e.tile)));
   shots.push({unit:u.id,tile,score:health+proximity*5});
  }
  shots.sort((a,c)=>a.score-c.score||a.tile-c.tile||a.unit.localeCompare(c.unit));
  if(shots.length)return {type:'bombard',unit:shots[0].unit,tile:shots[0].tile};
 }
 // Advance into useful weapon range; generals follow wounded allies.
 for(const u of available){
  if(!u.moveLeft)continue;
  const def=regimentStats(u),isGeneral=u.type==='general';
  
  const siegeGun=closedFort&&[8,9].includes(def.category);
  // Keep infantry out of the killing ground until artillery opens a breach,
  // but meet defenders who sally outside the wall: otherwise they cut down the
  // siege guns while the line stands idle (ai-temperaments revision 3 traces).
  const sallied=closedFort&&!siegeGun&&!isGeneral&&u!==bait?enemies.filter(e=>!e.emplaced&&!fortCrossing(b,u.tile,e.tile)):null;
  if(sallied&&!sallied.length)continue;
  // A holding garrison stays inside its walls: ranged regiments shoot from inside, the
  // rest wait for an enemy who gets in.
  const holding=stance==='hold',inside=t=>t%b.width>b.fortification.column,allowed=t=>!holding||inside(t);
  const closeOnly=!isGeneral&&!(def.firepower>0&&regimentRange(u)>1);
  const goals=isGeneral?placed.filter(t=>t.id!==u.id&&[0,1].includes(t.state)&&t.effective<t.hp):(sallied??enemies).filter(e=>!holding||!closeOnly||inside(e.tile));
  if(!goals.length)continue;
  if(!isGeneral&&!siegeGun&&def.category!==9&&!(diversion&&def.category===8)){
   // Only the squares this regiment can reach this turn are tried.
   const rangedGoals=goals.filter(isRanged),reach=Math.max(1,def.firepower>0?regimentRange(u):1),near=rangedGoals.map(e=>({e,d:hexDistances(b,e.tile,reach)}));
   const strikes=tile=>{const at={...u,tile,fireReady:true,done:false,movedThisTurn:false};return near.some(({e,d})=>d.has(tile)&&canTargetRegiment(b,at,e));};
   if(rangedGoals.length&&!strikes(u.tile)){
    let pick=null;
    for(const [tile,path] of openFieldPaths(b,u.id))if(tile!==u.tile&&allowed(tile)&&(!pick||path.length<pick.steps||path.length===pick.steps&&tile<pick.tile)&&strikes(tile))pick={tile,steps:path.length};
    if(pick)return {type:'move',unit:u.id,tile:pick.tile};
   }
  }
  const desired=isGeneral?1:def.firepower>0?regimentRange(u):1;
  const focus=siegeGun&&!diversion&&!emplacements.length?siegeBreachTile(b):null;
  const routes=!isGeneral?firingRoutes(b,u,siegeGun&&emplacements.length?emplacements:goals,focus):null;
  const rank=tile=>{
   const nearest=Math.min(...goals.map(t=>distance(tile,t.tile)));
   let score=Math.max(0,nearest-desired)*100+nearest;
   if(routes)score=(routes.get(tile)??1000)*1000+nearest;
   if(siegeGun)return (routes.get(tile)??1000)*1000-nearest;
   if(isGeneral)score+=enemies.reduce((v,e)=>v+(distance(tile,e.tile)<=Math.max(1,regimentRange(e))?30:0),0);
   // Prefer ranged distance once a firing position is reached.
   if(!isGeneral&&def.firepower>def.melee&&nearest<=desired)score-=nearest*2;
   return score;
  };
  let destination=u.tile,score=rank(u.tile);
  for(const [tile,path] of openFieldPaths(b,u.id)){
   if(!allowed(tile))continue;
   if(diversion&&bait&&def.category===8&&readyEmplacements.length&&path.some(t=>readyEmplacements.some(e=>distance(t,e.tile)<=regimentRange(e))))continue;
   const value=rank(tile);if(value<score){destination=tile;score=value;}
  }
  if(destination!==u.tile)return {type:'move',unit:u.id,tile:destination};
 }
 // If no better position is reachable, fight rather than deadlock merely
 // because the exchange is unfavourable (including a lone general).
 if(best)return best.action;
 if(available.length)return {type:'done',unit:available[0].id};
 return {type:'endTurn'};
}
// Hex distances from one tile, out to a limit: one search instead of one per pair.
function hexDistances(b,from,limit){
 const d=new Map([[from,0]]),queue=[from];
 for(let i=0;i<queue.length;i++){const n=d.get(queue[i]);if(n>=limit)continue;for(const t of tacticalNeighbours(queue[i],b.width,b.height))if(t>=0&&!d.has(t)){d.set(t,n+1);queue.push(t);}}
 return d;
}
// Reverse breadth-first paths to a legal firing/melee position. Straight-line
// distance alone gets infantry stuck against walls even when a breach exists.
function firingRoutes(b,u,enemies,bombardTile=null){
 const distances=new Map(),queue=[];
 const passable=t=>t>=b.width&&t%b.width<b.activeWidth&&b.cells[t].terrain!==4&&(!b.cells[t].unit||b.cells[t].unit===u.id)&&canCrossWall(b,t,u.side);
 for(let tile=b.width;tile<b.cells.length;tile++){
  if(!passable(tile))continue;
  const positioned={...u,tile,fireReady:true,done:false,movedThisTurn:false};
  if(bombardTile!==null?canBombardWall(b,positioned,bombardTile):enemies.some(e=>canTargetRegiment(b,positioned,e))){distances.set(tile,0);queue.push(tile);}
 }
 for(let i=0;i<queue.length;i++)for(const tile of tacticalNeighbours(queue[i],b.width,b.height)){
  if(tile<0||distances.has(tile)||!passable(tile))continue;
  distances.set(tile,distances.get(queue[i])+1);queue.push(tile);
 }
 return distances;
}
// One shared, unoccupied wall tile; occupied central tiles cannot be bombarded.
export function siegeBreachTile(b){
 if(!b.fortification)return null;
 const candidates=b.cells.map((c,t)=>({c,t})).filter(({c,t})=>t>=b.width&&t%b.width<b.activeWidth&&c.fort&&!c.unit&&intactWall(b,t));
 candidates.sort((a,c)=>b.fortification.segments[wallSegment(b,a.t)]-b.fortification.segments[wallSegment(b,c.t)]||Math.abs(Math.floor(a.t/b.width)-Math.floor(b.height/2))-Math.abs(Math.floor(c.t/b.width)-Math.floor(b.height/2))||a.t-c.t);
 return candidates[0]?.t??null;
}
// A side is clearly beaten, and retreats, when either:
// - it is under half strength: its fighting strength (each regiment's firepower +
//   melee + defence, scaled by the share still fighting) is below half the enemy's.
//   How the fight started does not matter (Paddy: "its just own strength vs enemy
//   strength how the fight started is irrelevant"); or
// - none of its regiments can do any damage to any enemy regiment left.
// Tribal armies fight on, and fort defenders hold their walls. Generals add no
// strength on their own, so a lone general always retreats.
export const HALF_STRENGTH=.5;
const fighters=(b,side)=>b.units.filter(u=>u.side===side&&u.type!=='general'&&!u.emplaced);
const power=u=>{const d=regimentStats(u);return d.firepower+d.melee+d.defence;};
export function fightingPower(b,side){return fighters(b,side).filter(u=>u.state===0).reduce((v,u)=>v+power(u)*troopStrength(u).fighting/100,0);}
export function canHurtEnemy(b,side){
 const enemies=b.units.filter(e=>e.side!==side&&e.tile!==null&&[0,1].includes(e.state)),generals=placedGenerals(b,1-side);
 return fighters(b,side).some(u=>u.tile!==null&&u.state===0&&enemies.some(e=>{
  const terrain={attackerTerrain:b.cells[u.tile].terrain,defenderTerrain:b.cells[e.tile].terrain};
  return [true,...(regimentStats(u).firepower>0?[false]:[])].some(melee=>{const l=terrainDamage(u,e,{melee,generals,...terrain});return l.physicalLoss>0||l.effectiveLoss>0;});
 }));
}
export function clearlyLost(b,side){
 if(b.phase!=='combat'||b.retreating?.[side]||b.fortification)return false;
 const own=b.units.filter(u=>u.side===side&&u.tile!==null&&u.state===0);
 if(!own.length||own.some(u=>u.tribal))return false;
 const mine=fightingPower(b,side),theirs=fightingPower(b,1-side);
 if(mine<theirs*HALF_STRENGTH)return true;
 return theirs>0&&!canHurtEnemy(b,side);
}
// Paddy, 21 December 2026: "They should aim for ranged units if they can reach them."
const RANGED_TARGET_BONUS=50;
function isRanged(u){return regimentStats(u).firepower>0&&regimentRange(u)>1;}
const rangedForce=(b,side)=>b.units.filter(u=>u.side===side&&u.tile!==null&&u.state===0&&isRanged(u)).reduce((v,u)=>v+regimentStats(u).firepower*troopStrength(u).fighting/100,0);
const totalForce=(b,side)=>fightingPower(b,side)+b.units.filter(u=>u.side===side&&u.emplaced&&u.tile!==null&&u.state===0).reduce((v,u)=>v+power(u)*troopStrength(u).fighting/100,0);
// Paddy, 21 December 2026: "Defenders should ride out if they have less than 66% of the
// ranged force than the enemy but have more overall force. If otherwise they should sit
// in and defend. and units should run if the fort is destroyed and they cant win the
// fight." A fort counts as destroyed once a wall section is breached and none of its
// emplaced guns can still fire. Rebuild policy, not the original's battle AI.
export const SALLY_RANGED_SHARE=.66;
export function fortStance(b){
 if(!b.fortification||b.phase!=='combat'||b.retreating?.[1])return null;
 const mine=totalForce(b,1),theirs=totalForce(b,0);
 const destroyed=b.fortification.segments.some(h=>h===0)&&!b.units.some(u=>u.side===1&&u.emplaced&&u.tile!==null&&u.state===0);
 if(destroyed)return mine<theirs&&!b.units.some(u=>u.side===1&&u.tribal)?'flee':'field';
 return rangedForce(b,1)<SALLY_RANGED_SHARE*rangedForce(b,0)&&mine>theirs?'sally':'hold';
}
function placedGenerals(b,side){return b.units.filter(u=>u.side===side&&u.type==='general'&&u.tile!==null&&u.state===0);}
// Firepower counts by range, so guns are not left in reserve behind pikemen (21 Dec 2026).
function deployValue(u){const d=regimentStats(u);return u.type==='general'?1000+u.medals:(d.firepower*Math.max(1,regimentRange(u))+d.melee+d.defence)*u.hp/100;}
// Paddy, 21 December 2026: "At the start of battles we need an auto deploy button
// that doesnt auto do the whole fight." Places the reserves the computer would
// place for this side and stops before Ready, so the player can adjust and fight.
export function autoDeployActions(b,nation){
 const actions=[];let state=b;
 for(let guard=0;guard<200;guard++){
  const action=state.phase==='deployment'?chooseBattleAction(state,nation):null;
  if(action?.type!=='deploy')break;
  actions.push(action);state=battleCommand(state,nation,action);
 }
 return {actions,state};
}
export function stepBattleAI(b,nation){
 const action=chooseBattleAction(b,nation);
 return action?battleCommand(b,nation,action):b;
}
// Auto battle and instant resolution: the AI commands whichever army must act
// next. Deployment is attacker first, then defender; a side with no regiment
// able to act ends its turn. Every action still goes through battleCommand.
export function autoBattleNation(b){
 if(b.phase==='deployment')return b.ready[0]?b.defender:b.attacker;
 return b.activeSide===0?b.attacker:b.defender;
}
export function autoBattleCommand(b){
 if(b.phase==='finished')return null;
 const nation=autoBattleNation(b);
 if(b.phase==='combat'&&!battleSideCanAct(b))return {nation,action:{type:'endTurn'}};
 const action=chooseBattleAction(b,nation);
 return action?{nation,action}:null;
}
