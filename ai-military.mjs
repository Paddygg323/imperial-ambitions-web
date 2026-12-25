import {aiFoodRoom,recruitFoodRoom,workerFoodRoom} from './ai-food.mjs';
import {isHuman} from './human-players.mjs';
import {militaryController} from './province-control.mjs';
import {campaignLine,isArtillery as artillery,isCampaignLine,isSiegeFirearm,siegePlan,siegeReady} from './ai-siege.mjs';
import {recruitChoices} from './ai-army-composition.mjs';
import {invasionCapacity} from './beachhead.mjs';
import {campaignAlternatives,campaignObjective,campaignStrength,capitalThreatened,oldWorldWar} from './ai-campaign.mjs';
import {planArmyUpgrades} from './ai-army-upgrades.mjs';
import {aiPolicy} from './ai-policy.mjs';
import {aiTemperament} from './ai-temperament.mjs';
import {defenceNeeds,attackLine,attackMargin,attackScore,capitalReachable,openTarget} from './ai-front.mjs';
import {siegeGunsReady} from './ai-siege.mjs';
import {learnFromRaids,raidKeep,raidSize,recordRaid,switchObjective} from './ai-raid.mjs';
import {regimentMedals} from './army-experience.mjs';
// Rebuild strategic policy, not a recovered copy of the original AI. It uses
// only its own forces, public borders and the same validated player commands.
import {ARMY,WORKERS,unitAvailable} from './rules.mjs';
import {provinceAdjacency} from './world.mjs';
import {atWar} from './diplomacy.mjs';
import {labour,transport,population,productionBudget} from './economy.mjs';
const objectiveFor=campaignObjective;
const STARTING_REGIMENTS=3;
const mobileArtillery=d=>d?.category===8&&d.era>=2;
const goodsCost=d=>Object.values(d.cost.goods).reduce((sum,q)=>sum+q,0);
function campaignGun(s,id){
 const n=s.nations[id];
 const {war}=aiPolicy(s,id);
 if(war==='never'||!n?.alive||isHuman(s,id)||oldWorldWar(s,id)||!n.known.includes('45')||n.workers.length<6)return;
 const regiments=s.armies.filter(u=>u.owner===id&&u.hp>0);
 if(n.workers.length+regiments.length<campaignStrength(s,id,war))return;
 if(regiments.some(u=>mobileArtillery(ARMY[u.type]))||
    s.construction.some(c=>c.owner===id&&c.kind==='army'&&mobileArtillery(ARMY[c.type])))return;
 return Object.entries(ARMY).filter(([key,d])=>mobileArtillery(d)&&unitAvailable(n,key,'army'))
  .sort(([,a],[,b])=>b.era-a.era||b.range-a.range||b.firepower-a.firepower||goodsCost(a)-goodsCost(b))[0];
}
function siegeRecruitChoices(s,id,plan,opts){
 return recruitChoices(s,id,'attack-fort',opts).filter(([type,d])=>plan.accepts({type})||isSiegeFirearm(d));
}
// Standing army below its workforce share (owner: computer powers recruit
// slightly faster than a good player). armyShare is the tunable ratio.
// Paddy, 24 December 2026: "The diplomacy focussed ones ... should not put lots of
// resource into military units they cant use they should focus their resources on
// snowballing their economy - a few defensive tropps are needed to not look an easy
// target but a large amount of cossacks just holds back their workforce". A power
// without the military flag keeps at most DIPLOMATIC_ARMY_SHARE of its workforce.
export const DIPLOMATIC_ARMY_SHARE=.2;
export function standingArmyDeficit(s,id,p=aiPolicy(s,id)){
 if(!(p.armyPerTenTurns>0||p.armyShare>0))return 0;
 const share=aiTemperament(s,id).military===1?p.armyShare:Math.min(p.armyShare,DIPLOMATIC_ARMY_SHARE);
 const target=Math.min(p.armyCap,STARTING_REGIMENTS+Math.max(Math.floor(p.armyPerTenTurns*(s.turn??0)/10),Math.floor(share*s.nations[id].workers.length)));
 return Math.max(0,target-s.armies.filter(u=>u.owner===id&&u.hp>0&&u.type!=='general').length-s.construction.filter(c=>c.owner===id&&c.kind==='army').length);
}
export function garrisonReserve(s,id){
 if(isHuman(s,id))return {};
 const capital=s.tiles.find(t=>t.id===s.nations[id]?.capital)?.province;
 const count=s.armies.filter(u=>u.owner===id&&u.hp>0&&u.order?.job!=='attack'&&(u.order?.job==='deploy'?u.order.province:u.province)===capital).length+s.construction.filter(c=>c.owner===id&&c.kind==='army').length;
 const reserve=count<2&&((oldWorldWar(s,id)&&capitalReachable(s,id))||capitalThreatened(s,id,capital,provinceAdjacency(s)))?{fabric:6,castIron:6,lumber:6}:{};
 const plan=siegePlan(s,id,objectiveFor(s,id)),needed=plan.count,guns=s.armies.filter(u=>u.owner===id&&u.hp>0&&plan.accepts(u)).length+s.construction.filter(c=>c.owner===id&&c.kind==='army'&&plan.accepts(c)).length;
 // A regiment needs fabric, cast iron or bronze and often horses: stock the next
 // standing-army regiment's goods so production and bids supply them.
 const growth=standingArmyDeficit(s,id)>0&&aiPolicy(s,id).war!=='never'?recruitChoices(s,id,'field',{ignoreHorses:true})[0]:undefined;
 for(const choice of [guns<needed?siegeRecruitChoices(s,id,plan,{ignoreHorses:true})[0]:undefined,campaignGun(s,id),growth]){
  // Owner: workers come from food and fabric and come first; peacetime army
  // growth must not hold back the fabric that recruits them.
  // Hold exactly the planned regiment's goods, with no extra buffer (owner, 11 December 2026).
  if(choice)for(const [g,q] of Object.entries(choice[1].cost.goods))if(choice!==growth||g!=='fabric')reserve[g]=Math.max(reserve[g]??0,q);
 }
 return reserve;
}
export function planMilitary(original,id,apply){
 if(isHuman(original,id)||!original.nations[id]?.alive)return original;
 const p=aiPolicy(original,id);
 let s=learnFromRaids(planArmyUpgrades(original,id,apply),id);
 const act=action=>{try{s=apply(s,id,action);return true;}catch{return false;}};
 const owned=s.provinces.filter(p=>militaryController(s,p)===id),adj=provinceAdjacency(s);
 const capital=s.tiles.find(t=>t.id===s.nations[id].capital)?.province;
 const defending=oldWorldWar(s,id),guardHome=(defending&&capitalReachable(s,id))||capitalThreatened(s,id,capital,adj);
 // ai-temperaments revision 2 rebuild policy: a peaceful expedition may use
 // the whole starting army. Keep the wartime reserves and guard a threatened capital.
 // Paddy, 18 December 2026: "all troops should be used wisely to attack and defend".
 // In an Old World war each province holds what the enemy tents beside it, its
 // gateways, worth and nearness to the capital call for (ai-front.mjs); provinces
 // with no visible threat hold none, so the rest can march.
 const needs=defending?defenceNeeds(s,id):null;
 const stationGuard=province=>needs?needs.get(province)?.guard??0:province===capital&&guardHome?2:0;
 // Concentrate on one public border target; do not inspect enemy rosters.
  // A sudden switch to another province on the front now and then (ai-raid.mjs).
 const planned=objectiveFor(s,id),objective=switchObjective(s,id,planned,campaignAlternatives(s,id,planned)),siege=siegePlan(s,id,objective),requiredGuns=siege.count;
 const tribal=objective&&!objective.old&&!s.nations[militaryController(s,objective)],line=objective?attackLine(s,id,objective,tribal):4;
 const adjacent=objective?owned.filter(p=>adj[p.id]?.has(objective.id)):[];
 const remote=!!objective&&!adjacent.length;
 const staging=objective?(remote?owned.filter(p=>s.tiles.some(t=>t.province===p.id&&(t.port||t.id===s.nations[id].capital))):adjacent).sort((a,b)=>Number(b.id===capital)-Number(a.id===capital)||a.id.localeCompare(b.id))[0]?.id:null;
 // A siege gun held in a two-unit garrison needs a replacement before moving.
 // Reserve a third place there; use a staging infantry slot the gun will fill.
 const relief=new Set();
 const present=province=>s.armies.filter(u=>u.owner===id&&u.hp>0&&u.type!=='general'&&u.province===province&&(!u.order||['done','defend'].includes(u.order.job)));
 if(staging&&requiredGuns){
  let missing=Math.max(0,requiredGuns-s.armies.filter(u=>u.owner===id&&u.hp>0&&siege.accepts(u)&&(u.order?.job==='deploy'?u.order.province:u.province)===staging).length);
  for(const p of owned)if(missing&&p.id!==staging&&present(p.id).length<=stationGuard(p.id)&&present(p.id).some(u=>u.hp>=75&&!u.order&&siege.accepts(u))){relief.add(p.id);missing--;}
 }
 // The most threatened, most important provinces are filled first.
 const priority=p=>needs?.get(p.id)?.priority??0;
 const targets=owned.filter(p=>p.id===capital||p.id===staging||stationGuard(p.id)>0||relief.has(p.id)).sort((a,b)=>Number(b.id===capital)-Number(a.id===capital)||priority(b)-priority(a)||a.id.localeCompare(b.id));
 const stagingSize=line+requiredGuns+stationGuard(staging);
 const desired=p=>p.id===staging?stagingSize-relief.size:stationGuard(p.id)+Number(relief.has(p.id));
 const stationed=province=>s.armies.filter(u=>u.owner===id&&u.hp>0&&u.type!=='general'&&u.order?.job!=='attack'&&(u.order?.job==='deploy'?u.order.province:u.province)===province);
 const lineWanted=line+stationGuard(staging);
 // Bring guns to the staging province even when infantry already fills it.
 if(staging&&requiredGuns)for(const unit of s.armies.filter(u=>u.owner===id&&u.hp>=75&&!u.order&&siege.accepts(u)&&u.province!==staging)){
  if(stationed(staging).filter(u=>siege.accepts(u)).length>=requiredGuns)break;
  if(s.provinces.some(p=>p.id===unit.province&&militaryController(s,p)===id)&&present(unit.province).length>stationGuard(unit.province)&&stationed(unit.province).length>stationGuard(unit.province))act({type:'army',units:[unit.id],job:'deploy',province:staging});
 }
 // Redistribute surplus without stripping the capital or another hostile border.
 for(const target of targets){
  while(stationed(target.id).length<desired(target)){
   const unit=s.armies.find(u=>u.owner===id&&u.hp>=75&&!u.order&&u.type!=='general'&&u.province!==target.id&&(!relief.has(target.id)||!artillery(ARMY[u.type]))&&s.provinces.some(p=>p.id===u.province&&militaryController(s,p)===id)&&stationed(u.province).length>(u.province===staging?stagingSize-Number(relief.has(target.id)):stationGuard(u.province)+Number(relief.has(u.province))));
   if(!unit||!act({type:'army',units:[unit.id],job:'deploy',province:target.id}))break;
  }
 }
 // Count the siege line apart from the guns: surplus guns at the staging
 // province must not stand in for the line or the declaration's two-regiment
 // reserve (Spain held 5 guns and 3 line there for 70 turns without attacking),
 // whether or not the objective still has a fort.
 if(staging&&objective&&!tribal){
  const want=lineWanted,lineAt=()=>stationed(staging).filter(u=>isCampaignLine(ARMY[u.type])).length;
  for(const unit of s.armies.filter(u=>u.owner===id&&u.hp>=75&&!u.order&&u.province!==staging&&isCampaignLine(ARMY[u.type])&&s.provinces.some(p=>p.id===u.province&&p.old&&militaryController(s,p)===id))){
   if(lineAt()>=want)break;
   if(stationed(unit.province).length>stationGuard(unit.province)&&present(unit.province).length>stationGuard(unit.province))act({type:'army',units:[unit.id],job:'deploy',province:staging});
  }
 }
 // Paddy, 21 December 2026: "Why does the computer keep generals in the capital? They are
 // useful in war. Especially once they level up. They keep your troops fighting longer,
 // have the rally power and let you attack with more units at once." The most decorated
 // idle general joins the staging army and marches with its attack.
 const idleGenerals=()=>s.armies.filter(u=>u.owner===id&&u.type==='general'&&u.hp>0&&!u.order).sort((a,b)=>regimentMedals(b)-regimentMedals(a)||a.id.localeCompare(b.id));
 if(staging&&objective&&!s.armies.some(u=>u.owner===id&&u.type==='general'&&u.hp>0&&(u.order?.job==='deploy'?u.order.province:u.province)===staging&&u.order?.job!=='attack')){
  const g=idleGenerals().find(u=>u.province!==staging);if(g)act({type:'army',units:[g.id],job:'deploy',province:staging});
 }
 if(objective&&(objective.anarchy||tribal||atWar(s,id,militaryController(s,objective)))){
  let attackers=[];
  const open=!remote&&openTarget(s,id,objective,tribal),needed=open?1:line;
  // An empty province may be bait: send 1, 2 or 5 regiments, or wait (ai-raid.mjs).
  const size=open?raidSize(s,id,objective):null;
  const attackNeeds=needs&&defenceNeeds(s,id,{ignore:objective.id}),attackGuard=province=>attackNeeds?attackNeeds.get(province)?.guard??0:stationGuard(province);
  for(const source of owned.filter(p=>remote?p.id===staging:adj[p.id]?.has(objective.id))){
   const available=s.armies.filter(u=>u.owner===id&&u.province===source.id&&u.hp>=75&&!u.order&&u.type!=='general');
   available.sort((a,b)=>Number(artillery(ARMY[a.type]))-Number(artillery(ARMY[b.type])));
   // Guns beyond the siege's need stand guard first, so the line marches.
   const spare=available.filter(u=>siege.accepts(u)).slice(requiredGuns);
   // The target's own tents need no guard behind the attack on it: commit those troops.
   // Paddy, 21 December 2026: "Gallicia can be taken with 1 unit. Spain can send a unit
   // from Castile no problem. If I was to attack castile they can fire a few shots and then
   // retreat potentially losing one province should [not] paralyse them from attacking if
   // targets are weak." An empty province is worth the line it needs even when this
   // province is short of its guard; at least one regiment stays behind.
   const guard=attackGuard(source.id),keep=open?raidKeep(guard,available.length):guard;
   attackers.push(...[...spare,...available.filter(u=>!spare.includes(u))].slice(keep));
  }
  if(!remote&&!tribal){
   const guns=attackers.filter(u=>siege.accepts(u)).slice(0,requiredGuns),rest=attackers.filter(u=>!guns.includes(u)).sort((a,b)=>Number(isCampaignLine(ARMY[b.type]))-Number(isCampaignLine(ARMY[a.type])));
   attackers=[...guns,...rest].slice(0,(open?size:line+attackMargin(line))+requiredGuns);
  }
  if(remote)attackers=attackers.sort((a,b)=>(tribal&&!requiredGuns?1:-1)*(Number(artillery(ARMY[a.type]))-Number(artillery(ARMY[b.type])))).slice(0,invasionCapacity(s,id,objective.id));
  if(size!==0&&attackers.length>=needed+requiredGuns&&siegeReady(attackers,objective.fort??0,needed)){
   const sources=new Set(attackers.map(u=>u.province)),general=idleGenerals().find(u=>sources.has(u.province));
   // Paddy: attacks cost $100 a regiment, so a general rides only with the five-strong raid.
   if(general&&(!open||size>=5)&&(!remote||attackers.length<invasionCapacity(s,id,objective.id)))attackers.push(general);
   if(act({type:'army',units:attackers.map(u=>u.id),job:'attack',province:objective.id})&&open)s=recordRaid(s,id,objective.id,militaryController(s,objective));
  }
 }
 // Paddy, 24 December 2026: "The AI should be trying to take a province wherever it
 // identifies a weakness." Beyond the objective, every other enemy province beside ours
 // that it can take now (unfortified, or within its guns' reach) is struck in turn, best
 // first, with fit regiments the sources can spare above their guard.
 if(objective)for(const target of s.provinces.filter(q=>q.id!==objective.id&&!q.anarchy&&militaryController(s,q)&&militaryController(s,q)!==id&&atWar(s,id,militaryController(s,q))&&owned.some(o=>adj[o.id]?.has(q.id))&&(!(q.fort>0)||siegeGunsReady(s,id,q))).sort((a,b)=>attackScore(s,id,b)-attackScore(s,id,a)||a.id.localeCompare(b.id))){
  const tribalTarget=!target.old&&!s.nations[militaryController(s,target)],open=openTarget(s,id,target,tribalTarget);
  const size=open?raidSize(s,id,target):null;if(size===0)continue;
  const targetLine=open?1:attackLine(s,id,target,tribalTarget),plan=siegePlan(s,id,target),guns=plan.count;
  const guardFor=needs?defenceNeeds(s,id,{ignore:target.id}):null;
  let force=[];
  for(const source of owned.filter(o=>adj[o.id]?.has(target.id))){
   const available=s.armies.filter(u=>u.owner===id&&u.province===source.id&&u.hp>=75&&!u.order&&u.type!=='general').sort((a,b)=>Number(plan.accepts(b))-Number(plan.accepts(a)));
   const guard=guardFor?guardFor.get(source.id)?.guard??0:stationGuard(source.id);
   force.push(...available.slice(0,Math.max(0,available.length-(open?raidKeep(guard,available.length):guard))));
  }
  const gunsIn=force.filter(u=>plan.accepts(u)).slice(0,guns),rest=force.filter(u=>!gunsIn.includes(u)).sort((a,b)=>Number(isCampaignLine(ARMY[b.type]))-Number(isCampaignLine(ARMY[a.type])));
  force=[...gunsIn,...rest].slice(0,(open?size:targetLine+attackMargin(targetLine))+guns);
  if(force.length<targetLine+guns||!siegeReady(force,target.fort??0,targetLine))continue;
  const general=(!open||size>=5)&&idleGenerals().find(u=>force.some(f=>f.province===u.province));
  if(general)force.push(general);
  if(act({type:'army',units:force.map(u=>u.id),job:'attack',province:target.id})&&open)s=recordRaid(s,id,target.id,militaryController(s,target));
 }
 const gunDeficit=Math.max(0,requiredGuns-s.armies.filter(u=>u.owner===id&&u.hp>0&&siege.accepts(u)).length-s.construction.filter(c=>c.owner===id&&c.kind==='army'&&siege.accepts(c)).length);
 // An outgoing attack is still the existing army until combat settles. Do not
 // recruit a replacement for every survivor that will return after a defeat.
 const committed=province=>s.armies.filter(u=>u.owner===id&&u.hp>0&&u.province===province&&u.order?.job==='attack').length;
 const queuedCount=s.construction.filter(c=>c.owner===id&&c.kind==='army').length;
 const existingDeficit=gunDeficit+targets.reduce((sum,p)=>{
  const stationedHere=stationed(p.id),outgoing=committed(p.id);
  // Surplus guns at the staging province do not stand in for the line (Sweden
  // held 4 guns and 4 line beside an empty English province for 95 turns).
  const missingLine=p.id===staging?lineWanted-stationedHere.filter(u=>isCampaignLine(ARMY[u.type])).length-outgoing:0;
  return sum+Math.max(0,desired(p)-stationedHere.length-outgoing,missingLine);
 },0)-queuedCount;
 // Standing army grows with the workforce (owner: computer powers recruit slightly
 // faster than a good player, so wars find them ready). armyShare is the tunable ratio.
 const growthDeficit=standingArmyDeficit(s,id,p);
 const deficit=growthDeficit>0?Math.max(0,existingDeficit)+growthDeficit:existingDeficit;
 const readinessGun=campaignGun(s,id);
 if((deficit<=0&&!readinessGun)||p.recruitsPerTurn<=0)return s;
 const n=s.nations[id],network=transport(s,id),food=network.incoming.grain+network.incoming.meat+network.incoming.fish;
 const pop=population(s,id),stockFood=n.stock.grain+n.stock.meat+n.stock.fish;
 if(p.foodStockTurns>0?!recruitFoodRoom(aiFoodRoom(s,id,network,p)):food<pop||stockFood<pop*2)return s;
 // Keep the industry workforce and construction seed supplies. A worker-to-army
 // conversion consumes real workers; it does not create a free regiment.
 act({type:'clearProduction'});
 // Workers come first (owner, 10 and 11 December 2026): peacetime army growth leaves
 // the fabric for the workers food allows this turn (two fabric each).
 const workerFabric=growthDeficit>0&&existingDeficit<=0?2*Math.max(0,Math.min(p.workersPerTurn,p.foodStockTurns>0?workerFoodRoom(aiFoodRoom(s,id,network,p)):food-pop)):0;
 for(let count=0;count<Math.min(p.recruitsPerTurn,Math.max(deficit,1));count++){
  const nation=s.nations[id];
  const queued=s.construction.filter(c=>c.owner===id&&c.kind==='army');
  const living=s.armies.filter(u=>u.owner===id&&u.hp>0);
  const needGun=requiredGuns>living.filter(u=>siege.accepts(u)).length+queued.filter(c=>siege.accepts(c)).length;
  const needFirearm=siege.mobile&&![...living,...queued].some(u=>isSiegeFirearm(ARMY[u.type]));
  const guardDeficit=targets.reduce((sum,p)=>sum+Math.max(0,stationGuard(p.id)+Number(relief.has(p.id))-stationed(p.id).length-committed(p.id)),0);
  const purpose=existingDeficit>0&&guardDeficit>queued.length?'defend':objective?(objective.fort>0?'attack-fort':'attack-open'):'field';
  let candidates=[];
  if(growthDeficit>0&&existingDeficit<=0){
   candidates=recruitChoices(s,id,purpose);
  }else if(deficit>0){
   // A missing gun recruits a gun; a firearm only when the siege still lacks one
   // (otherwise cheaper arquebusiers spend the gun's bronze and a worker each turn).
   candidates=needGun?siegeRecruitChoices(s,id,siege).filter(([type,d])=>siege.accepts({type})||needFirearm&&isSiegeFirearm(d)):recruitChoices(s,id,needFirearm?'attack-fort':purpose);
   if(!needGun&&needFirearm)candidates.sort(([,a],[,b])=>Number(isSiegeFirearm(b))-Number(isSiegeFirearm(a)));
   const lineShort=staging&&objective&&stationed(staging).filter(u=>isCampaignLine(ARMY[u.type])).length+queued.filter(c=>isCampaignLine(ARMY[c.type])).length<lineWanted;
   if(!needGun&&lineShort)candidates=candidates.filter(([,d])=>isCampaignLine(d));
  }
  if(count===0&&readinessGun)candidates.unshift(readinessGun);
  let recruited=false;
  for(const [unit,d] of candidates){
   const workerCount=Object.values(d.cost.workers).reduce((a,b)=>a+b,0);
   const removedLabour=Object.entries(d.cost.workers).reduce((a,[type,q])=>a+q*WORKERS[type].labour,0);
   if(nation.workers.length-workerCount<p.workerFloor||labour(nation)-removedLabour<p.workerFloor)continue;
   // Enlistment validates the actual treasury cost.
   // Owner, 11 December 2026: no aimless reserve; a regiment needs only its own cost.
   const unallocated=productionBudget(nation).stock;
   if(Object.entries(d.cost.goods).some(([good,q])=>unallocated[good]-q<(good==='fabric'?workerFabric:0)))continue;
   if(act({type:'recruitUnit',kind:'army',unit})){recruited=true;break;}
  }
  if(!recruited)break;
 }
 return s;
}
