import {TECHS} from './rules.mjs';
import {clearReachedGoal} from './research-goal.mjs';
// Paddy, 12 December 2026: "When we take a new world capital do we get some money?";
// "When we take a province from a rival major power is there a chance to steal a
// technology from them?"; "Yes, add both"; "prizes ive seen are 1k-3.5k so 25% of
// them looks on the large side"; "go 17.5%". The original manual is not available here,
// so both follow the owner's account of the original.
export const NATIVE_PRIZE_SHARE=.175,NATIVE_PRIZE_MAX=3500,TECH_CAPTURE_CHANCE=.25;
// Spoils dice: derived from the campaign seed, turn, province and purpose, without
// advancing the campaign's own sequence (battles and other dice stay as they were).
function roll(s,salt){
 let h=(Math.imul(s.seed>>>0,2654435761)^Math.imul((s.turn??0)+1,40503))>>>0;
 for(const c of String(salt))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
 h=Math.imul(h^(h>>>15),2246822507)>>>0;h=Math.imul(h^(h>>>13),3266489909)>>>0;
 return ((h^(h>>>16))>>>0)/4294967296;
}
// A Great Power taking a New World native capital seizes part of the tribe's treasury:
// 17.5% of it (to the nearest $50), at most $3,500. Paddy: "Make the rewards scale down
// as the conqored nations stores run low", so there is no minimum: a poorer tribe pays less.
export function nativeCapitalPrize(s,attacker,defender,province){
 const tribe=s.minors?.[defender],n=s.nations[attacker];
 if(!tribe||!n||province.old)return null;
 const held=Math.max(0,Math.floor(tribe.cash??0));
 const prize=Math.min(NATIVE_PRIZE_MAX,Math.round(held*NATIVE_PRIZE_SHARE/50)*50);
 if(prize<=0)return null;
 tribe.cash-=prize;n.cash+=prize;province.prizePaid=attacker;
 s.reports.push({nation:attacker,kind:'spoils',province:province.id,defender,cash:prize,
  text:'Capturing '+province.name+' won $'+prize.toLocaleString('en-GB')+' from the '+defender+' treasury.'});
 return prize;
}
// Paddy: "And then give me my rewards for the two capitals I've taken". Native capitals
// captured before prizes existed are paid once when a save loads, to whichever Great
// Power holds the capital of an eliminated tribe, from that tribe's remaining treasury.
export function payOverdueNativePrizes(s){
 for(const p of s.provinces){
  if(p.old||!p.startingCapital||p.prizePaid||!s.nations[p.owner]?.alive)continue;
  const tribe=Object.entries(s.minors??{}).find(([,m])=>m.capital===p.town&&m.alive===false);
  if(tribe)nativeCapitalPrize(s,p.owner,tribe[0],p);
 }
 return s;
}
// Paddy, same day: "lets have 15% of tech for new world province 25% on old world. When
// taking a province you have 25% of taking some money when its an old world province -
// around 1k for a normal province and 3-4k for a capital. 25% of taking resources local
// to that province including grain meat etc".
// A Great Power taking a province from another Great Power has a chance (25% in the Old
// World, 15% in the New) to capture one technology the loser knows and the winner lacks,
// among those whose prerequisites the winner already has. An active project for it ends.
export const NEW_WORLD_TECH_CAPTURE_CHANCE=.15,MONEY_CHANCE=.25,GOODS_CHANCE=.25;
export function captureTechnology(s,attacker,defender,province){
 const winner=s.nations[attacker],loser=s.nations[defender];if(!winner||!loser)return null;
 const options=loser.known.filter(id=>!winner.known.includes(id)&&TECHS[id]&&(TECHS[id].requires??[]).every(r=>winner.known.includes(String(r)))).sort((a,b)=>Number(a)-Number(b));
 if(!options.length||roll(s,province.id+'tech')>=(province.old?TECH_CAPTURE_CHANCE:NEW_WORLD_TECH_CAPTURE_CHANCE))return null;
 const tech=options[Math.floor(roll(s,province.id+'pick')*options.length)];
 winner.known.push(tech);winner.projects=(winner.projects??[]).filter(p=>p.tech!==tech);clearReachedGoal(winner);
 s.reports.push({nation:attacker,kind:'research',tech,completed:true,captured:true,province:province.id,text:TECHS[tech].name+' captured with '+province.name+'.'});
 s.reports.push({nation:defender,kind:'research',tech,lost:true,province:province.id,text:attacker+' learned '+TECHS[tech].name+' on taking '+province.name+'.'});
 return tech;
}
// Old World province from a Great Power: 25% chance of money from the loser's treasury,
// $800-1,200 for a province or $3,000-4,000 for its capital, scaled down in proportion
// when the loser holds less than $20,000 (to the nearest $50).
export const FULL_TREASURY=20000;
export function seizeTreasury(s,attacker,defender,province,capital){
 const winner=s.nations[attacker],loser=s.nations[defender];
 if(!winner||!loser||!province.old||roll(s,province.id+'cash')>=MONEY_CHANCE)return null;
 const [low,high]=capital?[3000,4000]:[800,1200];
 const scale=Math.min(1,Math.max(0,loser.cash)/FULL_TREASURY);
 const cash=Math.round((low+roll(s,province.id+'amount')*(high-low))*scale/50)*50;
 if(cash<=0)return null;
 loser.cash-=cash;winner.cash+=cash;
 s.reports.push({nation:attacker,kind:'spoils',province:province.id,defender,cash,text:'Taking '+province.name+' seized $'+cash.toLocaleString('en-GB')+' from '+defender+'.'});
 s.reports.push({nation:defender,kind:'spoils',province:province.id,lost:true,cash,text:attacker+' seized $'+cash.toLocaleString('en-GB')+' with '+province.name+'.'});
 return cash;
}
// Paddy: "You get about 2k for old world minor captures and 4k ish for their capital".
// An Old World minor's province always pays $1,800-2,200, or $3,600-4,400 for its capital,
// from the minor's treasury, scaled down in proportion below $10,000 (nearest $50).
export const MINOR_FULL_TREASURY=10000;
export function seizeMinorTreasury(s,attacker,defender,province,capital){
 const winner=s.nations[attacker],minor=s.minors?.[defender];
 if(!winner||!minor||!province.old)return null;
 const [low,high]=capital?[3600,4400]:[1800,2200];
 const scale=Math.min(1,Math.max(0,minor.cash??0)/MINOR_FULL_TREASURY);
 const cash=Math.round((low+roll(s,province.id+'amount')*(high-low))*scale/50)*50;
 if(cash<=0)return null;
 minor.cash-=cash;winner.cash+=cash;
 s.reports.push({nation:attacker,kind:'spoils',province:province.id,defender,cash,text:'Taking '+province.name+' seized $'+cash.toLocaleString('en-GB')+' from '+defender+'.'});
 return cash;
}
// Any province from a Great Power: 25% chance of the goods that province produces in a
// turn (each resource at its development level, such as grain or meat), taken from the
// loser's warehouse, and never more than a quarter of its stock of that good.
export function seizeGoods(s,attacker,defender,province){
 const winner=s.nations[attacker],loser=s.nations[defender];
 if(!winner||!loser||roll(s,province.id+'goods')>=GOODS_CHANCE)return null;
 const goods={};
 for(const t of s.tiles)if(t.province===province.id&&t.resource&&t.level>0&&t.resource in loser.stock)goods[t.resource]=(goods[t.resource]??0)+t.level;
 for(const [g,q] of Object.entries(goods)){const taken=Math.min(q,Math.max(0,Math.floor(loser.stock[g]/4)));if(taken>0){loser.stock[g]-=taken;winner.stock[g]=(winner.stock[g]??0)+taken;goods[g]=taken;}else delete goods[g];}
 if(!Object.keys(goods).length)return null;
 const list=Object.entries(goods).map(([g,q])=>q+' '+g).join(', ');
 s.reports.push({nation:attacker,kind:'spoils',province:province.id,defender,goods,text:'Taking '+province.name+' seized '+list+'.'});
 s.reports.push({nation:defender,kind:'spoils',province:province.id,lost:true,goods,text:attacker+' seized '+list+' with '+province.name+'.'});
 return goods;
}
