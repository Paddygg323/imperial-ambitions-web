import {ARMY,unitAvailable} from './rules.mjs';
// Readiness policy from the manual's fort tactic: three mobile guns and a
// firearm regiment (owner, 10 December: "follow the AI rules and use 3 guns";
// there is no point attacking a fort without mobile cannons).
export const isArtillery=d=>d.category===8||d.category===9;
export const isMobileGun=d=>d.category===8;
// Existing regiments remain eligible to fill line slots, including cavalry and cat 2.
export const isCampaignLine=d=>d.category<=7;
// The grenadier line, or cavalry once it carries guns (owner, 10 December).
export const isSiegeFirearm=d=>d.category===2||(d.category===5||d.category===7)&&d.range>=3;
// Owner, 11 December 2026: "None capital new world provinces are easiliy defeated
// with 3". Three line regiments take an open native province; a native capital,
// with its larger garrison, still gets five.
export const TRIBAL_LINE=3;
export const TRIBAL_CAPITAL_LINE=5;
// Owner, 10 December: Old World minors have additional defenders, so bring
// slightly more (one more line regiment than against a Great Power).
export const OLD_MINOR_LINE=5;
export const SIEGE_GUNS=3;
// A native capital carries the original's town flag as startingCapital; `capital` marks only Great Power capitals.
export const campaignLine=(p,tribal,oldMinor=false)=>tribal&&!p.fort?(p.capital||p.startingCapital?TRIBAL_CAPITAL_LINE:TRIBAL_LINE):oldMinor?OLD_MINOR_LINE:4;
// A mobile gun reaches a wall of level `fort` from range 6 + fort: Horse
// Artillery serves wooden forts, Light and Field Artillery the stronger ones.
const reaches=(d,fort)=>isMobileGun(d)&&d.range>=6+fort;
const gunsFor=fort=>Math.max(SIEGE_GUNS,fort+1);
export function siegeReady(units,fort=0,line=4){
 const ds=units.map(u=>ARMY[u.type]);
 if(ds.filter(isCampaignLine).length<line)return false;
 if(!fort)return true;
 return ds.filter(d=>reaches(d,fort)).length>=gunsFor(fort)&&ds.some(isSiegeFirearm);
}
// Enough living mobile guns that reach this fort for the siege rule above.
export function siegeGunsReady(s,id,p){
 const fort=p?.fort??0;if(!fort)return true;
 return s.armies.filter(u=>u.owner===id&&u.hp>0&&reaches(ARMY[u.type],fort)).length>=gunsFor(fort);
}
export function siegePlan(s,id,p){
 const fort=p?.fort??0,n=s.nations[id];
 // Before any mobile gun is known a fort cannot be taken: recruit none for it.
 const known=fort>0&&Object.entries(ARMY).some(([k,d])=>reaches(d,fort)&&unitAvailable(n,k,'army'));
 return {count:known?gunsFor(fort):0,mobile:fort>0,accepts:u=>reaches(ARMY[u.type],fort)};
}
