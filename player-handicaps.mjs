// Per-player starting handicaps for human players in one campaign, from
// Paddy's "Family Hotseat" mod of the original (Family-Hotseat-Two-Player-
// Handicaps.md). They are applied once at creation, on top of the shared
// campaign rules, and never touch computer-controlled nations.
import TECHNOLOGY from './data/technology.mjs';

export const BALANCES=[
 {id:'veryLow',label:'Very low',cash:5000},
 {id:'low',label:'Low',cash:8000},
 {id:'normal',label:'Normal',cash:12000},
 {id:'high',label:'High',cash:25000},
 {id:'veryHigh',label:'Very high',cash:50000},
 {id:'custom',label:'Custom',cash:null},
];
export const MAX_CUSTOM_CASH=1000000;

// The mod fixes the total number of head-start discoveries (a total, not on
// top of the shared grant). Paddy (16 Dec 2026): they "can be anything that's
// discoverable in the early game" and "don't need to be the same every game".
// Early game here means the first two research tiers (divisions 1 and 2), where
// every one of the original's own head-start discoveries sits. Each draw only
// offers a discovery whose prerequisites were already granted, as research
// would. Technologies that need an overseas find (Sugar Cane, Spices, Gold…),
// directly or through another technology, are left out: no nation starts with
// the find.
export const EARLY_GAME_DIVISIONS=2;
const BY_ID=Object.fromEntries(TECHNOLOGY.technologies.map(t=>[t.id,t]));
const needsFind=t=>t.discovery||t.requires.some(r=>needsFind(BY_ID[String(r)]));
export const EARLY_GAME_DISCOVERIES=TECHNOLOGY.technologies.filter(t=>t.division>=1&&t.division<=EARLY_GAME_DIVISIONS&&!needsFind(t)).map(t=>t.id);
const EARLY=TECHNOLOGY.technologies.filter(t=>EARLY_GAME_DISCOVERIES.includes(t.id));
export const TECHS=[
 {id:'reduced',label:'Reduced tech',count:0},
 {id:'shared',label:'Shared rules',count:null},
 {id:'some',label:'Some advantage',count:2},
 {id:'large',label:'Large advantage',count:4},
 {id:'veryLarge',label:'Very large advantage',count:6},
];

export const RESOURCES=[
 {id:'shared',label:'Shared rules',percent:0},
 {id:'slight',label:'Slightly increased',percent:30},
 {id:'great',label:'Greatly increased',percent:60},
];

export const DEFAULT_PLAYER_HANDICAP=Object.freeze({balance:'normal',tech:'shared',resources:'shared'});
export const defaultPlayerHandicap=()=>({...DEFAULT_PLAYER_HANDICAP});

export function validPlayerHandicap(h){
 if(!h||typeof h!=='object'||Array.isArray(h))return false;
 const keys=Object.keys(h).sort().join();
 if(h.balance==='custom'){
  if(keys!=='balance,cash,resources,tech'||!Number.isSafeInteger(h.cash)||h.cash<0||h.cash>MAX_CUSTOM_CASH)return false;
 }else if(keys!=='balance,resources,tech'||!BALANCES.some(b=>b.id===h.balance))return false;
 return TECHS.some(t=>t.id===h.tech)&&RESOURCES.some(r=>r.id===h.resources);
}

export function startingBalance(h){return h.balance==='custom'?h.cash:BALANCES.find(b=>b.id===h.balance).cash;}

// Integer arithmetic: 10 × 1.3 in floating point would round up to 14.
export function increasedStock(quantity,percent){return Math.floor((quantity*(100+percent)+99)/100);}

// A head start of count early-game discoveries, each drawn from those whose
// prerequisites are already in the set. random() returns [0,1).
export function headStartDiscoveries(count,random){
 const known=[];
 for(let i=0;i<count;i++){
  const open=EARLY.filter(t=>!known.includes(t.id)&&t.requires.every(r=>known.includes(String(r))));
  known.push(open[Math.min(open.length-1,Math.floor(random()*open.length))].id);
 }
 return known;
}

// A draw private to one nation in one campaign: the campaign seed and nation
// id pick it, so a different map seed gives different discoveries, while the
// shared campaign random stream is left untouched.
export function playerHandicapRandom(seed,nation){
 let x=seed>>>0;
 for(const c of String(nation))x=Math.imul(x^c.charCodeAt(0),16777619)>>>0;
 return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
}

// Applied to a freshly created human nation, before anything is derived from
// its treasury, warehouse or known discoveries.
export function applyPlayerHandicap(n,h,random){
 if(!validPlayerHandicap(h))throw Error('Invalid player handicap');
 n.cash=startingBalance(h);
 const percent=RESOURCES.find(r=>r.id===h.resources).percent;
 if(percent)for(const good of Object.keys(n.stock))n.stock[good]=increasedStock(n.stock[good],percent);
 const tech=TECHS.find(t=>t.id===h.tech);
 if(tech.count===0)n.known=[];
 else if(tech.count!==null)n.known=headStartDiscoveries(tech.count,random);
 return n;
}

const money=v=>'$'+v.toLocaleString('en-GB');
export function playerHandicapText(h){
 const balance=BALANCES.find(b=>b.id===h.balance);
 return `${money(startingBalance(h))}${h.balance==='custom'?' (custom)':` (${balance.label.toLowerCase()})`} · Tech: ${TECHS.find(t=>t.id===h.tech).label} · Resources: ${RESOURCES.find(r=>r.id===h.resources).label}`;
}
