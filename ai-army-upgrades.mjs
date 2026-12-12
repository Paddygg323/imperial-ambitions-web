import {isHuman,humanPlayers} from './human-players.mjs';
import {militaryController} from './province-control.mjs';
import {armyUpgrade} from './army-upgrade.mjs';
import {ARMY,unitAvailable} from './rules.mjs';
import {campaignObjective} from './ai-campaign.mjs';
import {siegePlan} from './ai-siege.mjs';
// Rebuild AI policy; upgrade arithmetic and command are source-audited.
export function upgradeCandidates(s,id){
 if(isHuman(s,id)||!s.nations[id]?.alive)return [];
 const n=s.nations[id];return s.armies.filter(u=>u.owner===id&&u.hp>=75&&!u.order&&s.provinces.some(p=>p.id===u.province&&militaryController(s,p)===id))
  .map(unit=>({unit,quote:armyUpgrade(n,unit)})).filter(c=>c.quote)
  .sort((a,b)=>(ARMY[b.quote.type].era-ARMY[b.unit.type].era)-(ARMY[a.quote.type].era-ARMY[a.unit.type].era)||(b.unit.experience??0)-(a.unit.experience??0)||a.unit.id.localeCompare(b.unit.id));
}
// A planned upgrade holds exactly its cost; no aimless extra (owner, 11 December 2026).
function reserve(quote){return {...quote.goods};}
export function armyUpgradeReserve(s,id){const c=upgradeCandidates(s,id)[0];return c?reserve(c.quote):{};}
// ai-temperaments revision 3: every Old World province has a fort, so a
// European campaign waits on its siege guns. While the objective still lacks
// a gun, upgrades leave one gun's goods (Horse Artillery: 4 bronze, 3 horses)
// in the warehouse instead of spending the bronze on musketeers.
export function siegeGunHold(s,id){
 const p=campaignObjective(s,id);if(!p?.fort)return {};
 const plan=siegePlan(s,id,p),n=s.nations[id];
 const have=s.armies.filter(u=>u.owner===id&&u.hp>0&&plan.accepts(u)).length+s.construction.filter(c=>c.owner===id&&c.kind==='army'&&plan.accepts(c)).length;
 if(have>=plan.count)return {};
 const gun=Object.entries(ARMY).filter(([type])=>plan.accepts({type})&&unitAvailable(n,type,'army')).map(([,d])=>d.cost.goods)
  .sort((a,b)=>Object.values(a).reduce((x,y)=>x+y,0)-Object.values(b).reduce((x,y)=>x+y,0))[0];
 return gun?{...gun}:{};
}
export function planArmyUpgrades(original,id,apply){
 let s=original,count=0;
 const hold=siegeGunHold(s,id);
 for(const {unit,quote} of upgradeCandidates(s,id)){
  if(count>=2)break;
  if(Object.entries(reserve(quote)).some(([g,q])=>s.nations[id].stock[g]-(hold[g]??0)<q))continue;
  // Economy planning follows military planning and will recreate production
  // orders from remaining stock. Release previous-turn commitments first.
  s=apply(s,id,{type:'clearProduction'});
  s=apply(s,id,{type:'upgradeArmy',unit:unit.id});count++;
 }
 return s;
}
