import {militaryController} from './province-control.mjs';
import {cachedAdjacency,garrisonClue,TENT_ESTIMATE} from './garrison-clue.mjs';
// Rebuild policy for an empty enemy province, not a recovered original AI.
// Paddy, 24 December 2026: "I could now deliberatly leave Gallica unguarded for a turn
// to tempt an attack and then move my troops back in to create a battle - It would be
// better if the AI was smarter and took so calculated risks. Me making a play to leave a
// province unguareded and then put troops in is smart and should work sometimes but my
// issue is with the being perfectly effective to the point I could waste $300 of Spains
// every 2 turns moving my troops in and out at no cost to me".
// Redeployment reaches any owned province in one turn, so the enemy regiments a computer
// power can see along its borders could all walk into an empty province. Each turn it
// picks a posture for the open target from a seeded draw: a small raid, a strong attack
// that can beat troops moved in, or waiting a turn. A raid that ran into troops and lost
// makes raids on that enemy rarer for RAID_MEMORY turns.
export const RAID_MEMORY=10;
const BASE={raid:.45,strong:.35,wait:.2};
// A draw fixed by the campaign, turn, power and target, so a replay decides the same.
export function raidRoll(s,id,province){
 let h=((s.seed??0)^(s.preferenceSeed??0)^Math.imul((s.turn??0)+1,0x9e3779b1))>>>0;
 for(const c of `${id}|${province}`)h=Math.imul(h^c.charCodeAt(0),16777619);
 h^=h>>>15;h=Math.imul(h,0x2c1b3c6d);h^=h>>>12;h=Math.imul(h,0x297a2d39);h^=h>>>15;
 return (h>>>0)/2**32;
}
// Regiments the tents show in the target owner's other provinces beside ours.
export function counterThreat(s,id,target){
 const adj=cachedAdjacency(s),owner=militaryController(s,target);
 let total=0;
 for(const p of s.provinces){
  if(p.id===target.id||militaryController(s,p)!==owner)continue;
  const clue=garrisonClue(s,id,p,adj);
  if(clue!=null)total+=TENT_ESTIMATE[clue];
 }
 return total;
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
// 'raid', 'strong' or 'wait' for an open target this turn.
export function raidPosture(s,id,target){
 const enemy=militaryController(s,target),threat=counterThreat(s,id,target),burned=ambushCount(s,id,enemy);
 if(!threat&&!burned)return 'raid';
 const w={raid:BASE.raid*.5**burned,strong:BASE.strong,wait:BASE.wait+.1*burned};
 let r=raidRoll(s,id,target.id)*(w.raid+w.strong+w.wait);
 for(const k of ['raid','strong','wait'])if((r-=w[k])<0)return k;
 return 'wait';
}
// A strong attack keeps a third of the source's guard and brings up to half the
// visible counter-threat (at least the usual line and margin, at most eight).
export const strongKeep=(guard,available)=>Math.max(guard?1:0,Math.min(Math.ceil(guard/3),available-1));
export const strongSize=(threat,usual)=>Math.max(usual,Math.min(8,Math.ceil(threat/2)));
