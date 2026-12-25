import {militaryController} from './province-control.mjs';
// Rebuild policy for an empty enemy province, not a recovered original AI.
// Paddy, 24 December 2026: "I could now deliberatly leave Gallica unguarded for a turn
// to tempt an attack and then move my troops back in to create a battle - It would be
// better if the AI was smarter and took so calculated risks. Me making a play to leave a
// province unguareded and then put troops in is smart and should work sometimes but my
// issue is with the being perfectly effective to the point I could waste $300 of Spains
// every 2 turns moving my troops in and out at no cost to me".
// Then: "Troops can travel form anywhere so looking at bordered tents is not a good idea -
// remove any element of that"; "The randomness strategy with a shift for if its been
// baited recently is very good"; "Maybe we also need a chance of a sudden switch of
// target province"; "They should mostly send 1 70% of the time. 20% 2 10% 5".
// So an empty target gets 1, 2 or 5 regiments by a seeded draw, whatever troops are in
// sight elsewhere. A raid that ran into troops and lost halves the weight of sending one
// and adds a 10% chance of waiting, per such ambush by that enemy in RAID_MEMORY turns.
export const RAID_MEMORY=10;
export const RAID_SIZES=[[1,.7],[2,.2],[5,.1]];
export const SWITCH_CHANCE=.15;
// Tests of other planning rules turn the switch off to keep their objective fixed.
let switchChance=SWITCH_CHANCE;
export function setSwitchChance(chance=SWITCH_CHANCE){switchChance=chance;}
// A draw fixed by the campaign, turn, power and target, so a replay decides the same.
export function raidRoll(s,id,key){
 let h=((s.seed??0)^(s.preferenceSeed??0)^Math.imul((s.turn??0)+1,0x9e3779b1))>>>0;
 for(const c of `${id}|${key}`)h=Math.imul(h^c.charCodeAt(0),16777619);
 h^=h>>>15;h=Math.imul(h,0x2c1b3c6d);h^=h>>>12;h=Math.imul(h,0x297a2d39);h^=h>>>15;
 return (h>>>0)/2**32;
}
const memory=(s,id)=>s.nations[id]?.aiRaids??{pending:{},ambushes:[]};
// Recent raids that met troops and lost, against this enemy.
export function ambushCount(s,id,enemy){
 return memory(s,id).ambushes.filter(a=>a.enemy===enemy&&(s.turn??0)-a.turn<=RAID_MEMORY).length;
}
// Read last turn's battle reports for the raids launched then.
export function learnFromRaids(s,id){
 const m=memory(s,id),turn=s.turn??0;
 const ambushes=m.ambushes.filter(a=>turn-a.turn<=RAID_MEMORY);
 for(const [province,raid] of Object.entries(m.pending)){
  if(raid.turn!==turn-1)continue;
  const battle=(s.reports??[]).find(r=>r.kind==='battle'&&r.nation===id&&r.result?.province===province);
  if(battle&&battle.result.winner!==id)ambushes.push({province,enemy:raid.enemy,turn});
 }
 if(!Object.keys(m.pending).length&&ambushes.length===m.ambushes.length)return s;
 return {...s,nations:{...s.nations,[id]:{...s.nations[id],aiRaids:{pending:{},ambushes}}}};
}
export function recordRaid(s,id,province,enemy){
 const m=memory(s,id);
 return {...s,nations:{...s.nations,[id]:{...s.nations[id],aiRaids:{...m,pending:{...m.pending,[province]:{turn:s.turn??0,enemy}}}}}};
}
// Regiments to send at an open target this turn; 0 waits.
export function raidSize(s,id,target){
 const burned=ambushCount(s,id,militaryController(s,target));
 const weights=[[0,.1*burned],...RAID_SIZES.map(([n,w])=>[n,n===1?w*.5**burned:w])];
 let r=raidRoll(s,id,target.id)*weights.reduce((a,[,w])=>a+w,0);
 for(const [n,w] of weights)if((r-=w)<0)return n;
 return RAID_SIZES.at(-1)[0];
}
// Now and then the power turns on another province it could attack instead.
export function switchObjective(s,id,objective,alternatives){
 const others=alternatives.filter(p=>p.id!==objective?.id);
 if(!objective||!others.length||raidRoll(s,id,'switch')>=switchChance)return objective;
 return others[Math.floor(raidRoll(s,id,'switch-to')*others.length)];
}
// An attack on an open target keeps a third of the source's guard.
export const raidKeep=(guard,available)=>Math.max(guard?1:0,Math.min(Math.ceil(guard/3),available-1));
