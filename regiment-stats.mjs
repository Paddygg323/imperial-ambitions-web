import {ARMY} from './rules.mjs';

// Original owner >=12 selects tribal adjustments, independent of battlefield.
// Campaign IDs are derived from each minor's original capital province.
export function tribalCountries(state){
 return Object.values(state.minors??{}).filter(n=>state.provinces.some(p=>p.town===n.capital&&!p.old)).map(n=>n.id);
}
const tribalStats=Object.fromEntries(Object.entries(ARMY).map(([type,base])=>[type,Object.freeze({...base,
 firepower:Math.max(0,base.firepower-1),melee:Math.max(1,base.melee-1),move:(base.move*10+1)/10
})]));
export function regimentStats(unit){
 const stats=(unit.tribal?tribalStats:ARMY)[unit.type];if(!stats)throw Error('Unknown regiment');
 return stats;
}
// Turn reset 0x61a176..0x61a1c7 and CalculateMoveMap use tenths. The original
// unit-info screen adds one displayed point, but these routines add ONE tenth.
// Only European broken levy doubles movement. Emplacements remain immobile.
export function regimentMoveAllowance(unit){
 if(unit.emplaced)return 0;
 const base=ARMY[unit.type];if(!base)throw Error('Unknown regiment');
 const tenths=Math.round(regimentStats(unit).move*10);
 return tenths*(unit.state===1&&base.nativeId===0&&!unit.tribal?2:1)/10;
}
// Upgrade older in-progress battles once. Preserve movement already spent,
// health, orders, casualties and RNG; never grant a fresh turn on reload.
export function restoreTribalBattleRules(state){
 const b=state.activeLandBattle?.battle;if(!b)return;
 const owners=tribalCountries(state),upgrade=b.tribalRules!==1;
 for(const u of b.units){
  u.tribal=owners.includes(u.owner);
  if(upgrade&&u.tribal&&!u.emplaced&&typeof u.moveLeft==='number'){
   const base=ARMY[u.type],old=base.move*(u.state===1&&base.nativeId===0?2:1);
   const spent=Math.max(0,Math.round((old-u.moveLeft)*10));
   u.moveLeft=Math.max(0,Math.round(regimentMoveAllowance(u)*10)-spent)/10;
  }
 }
 b.tribalRules=1;
}
