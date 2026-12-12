import {aiPolicy} from './ai-policy.mjs';
// ai-temperaments revision 2: authored rebuild policy, not recovered original AI.
// Personalities are deliberately mild: a power's financial and strategic
// situation comes first, and the profile only nudges thresholds. Each computer
// Great Power has a research drive and trade drive (0 low, 1 normal, 2 high)
// and a military flag. Two mercantile powers per campaign seek a merchant and
// New World trade early; the other four favour military technology and are
// slightly readier for wars that make sense. Profiles derive from the campaign
// seed, so they need no save data, stay stable across reloads and differ
// between games. Human nations are never planned with these values.
export const TEMPERAMENT_PROFILES=Object.freeze([
 {name:'martial',research:1,trade:0,military:1},
 {name:'mercantile',research:1,trade:2,military:0},
 {name:'steady',research:1,trade:1,military:1},
 {name:'mercantile',research:0,trade:2,military:0},
 {name:'inventive',research:2,trade:0,military:1},
 {name:'steady',research:1,trade:1,military:1},
].map(Object.freeze));

export function aiTemperament(s,id){
 const {temperament}=aiPolicy(s,id);
 const profile=temperament&&TEMPERAMENT_PROFILES.find(p=>p.name===temperament);
 if(profile)return profile;
 const ids=Object.keys(s.nations??{}).sort(),index=ids.indexOf(id);
 if(index<0)return TEMPERAMENT_PROFILES[2];
 let seed=(Number.isInteger(s.preferenceSeed)?s.preferenceSeed:0)>>>0;
 const order=TEMPERAMENT_PROFILES.map((_,i)=>i);
 for(let i=order.length-1;i>0;i--){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const j=seed%(i+1);[order[i],order[j]]=[order[j],order[i]];
 }
 return TEMPERAMENT_PROFILES[order[index%order.length]];
}

// Receipts actually earned in a turn: sales, riches and overseas profits.
// Credit is never income.
export function incomeReceipts(ledger){
 return Object.values(ledger??{}).reduce((sum,v)=>sum+(Number.isFinite(v)?Math.max(0,v):0),0);
}
export const INCOME_HISTORY_TURNS=4;
export function recordIncomeHistory(n){
 n.incomeHistory=[...(n.incomeHistory??[]),Math.trunc(incomeReceipts(n.lastIncome))].slice(-INCOME_HISTORY_TURNS);
}
export function validIncomeHistory(h){
 return h===undefined||Array.isArray(h)&&h.length<=INCOME_HISTORY_TURNS&&h.every(v=>Number.isInteger(v)&&v>=0&&v<=100000000);
}
// Lowest receipts over the recorded turns: one good sale is not a reliable
// income. Saves from before the history existed fall back to the last turn.
export function conservativeIncome(n){
 const h=n.incomeHistory?.length?n.incomeHistory:n.lastIncome?[incomeReceipts(n.lastIncome)]:[];
 return h.length?Math.min(...h):0;
}
// Income is established once at least three consecutive recorded turns each
// earned this much. Owner estimate: this takes roughly twenty turns.
export const ESTABLISHED_INCOME=300;
export function incomeEstablished(n){
 const h=n.incomeHistory;
 return (h?.length??0)>=3&&Math.min(...h)>=ESTABLISHED_INCOME;
}
