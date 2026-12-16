// Per-player starting handicaps for human players in one campaign, from
// Paddy's "Family Hotseat" mod of the original (Family-Hotseat-Two-Player-
// Handicaps.md). They are applied once at creation, on top of the shared
// campaign rules, and never touch computer-controlled nations.

export const BALANCES=[
 {id:'veryLow',label:'Very low',cash:5000},
 {id:'low',label:'Low',cash:8000},
 {id:'normal',label:'Normal',cash:12000},
 {id:'high',label:'High',cash:25000},
 {id:'veryHigh',label:'Very high',cash:50000},
 {id:'custom',label:'Custom',cash:null},
];
export const MAX_CUSTOM_CASH=1000000;

// The mod fixes the total number of head-start discoveries, but which
// discoveries make up 2, 4 and 6 lives in the mod's family_tech.py, which is
// not available here. Until that list is supplied those choices stay
// unavailable rather than guessed.
export const HEAD_START_DISCOVERIES=null;
export const TECHS=[
 {id:'reduced',label:'Reduced tech',count:0},
 {id:'shared',label:'Shared rules',count:null},
 {id:'some',label:'Some advantage',count:2},
 {id:'large',label:'Large advantage',count:4},
 {id:'veryLarge',label:'Very large advantage',count:6},
].map(t=>({...t,available:t.count===0||t.count===null||!!HEAD_START_DISCOVERIES}));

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
 return TECHS.some(t=>t.id===h.tech&&t.available)&&RESOURCES.some(r=>r.id===h.resources);
}

export function startingBalance(h){return h.balance==='custom'?h.cash:BALANCES.find(b=>b.id===h.balance).cash;}

// Integer arithmetic: 10 × 1.3 in floating point would round up to 14.
export function increasedStock(quantity,percent){return Math.floor((quantity*(100+percent)+99)/100);}

// Applied to a freshly created human nation, before anything is derived from
// its treasury, warehouse or known discoveries.
export function applyPlayerHandicap(n,h){
 if(!validPlayerHandicap(h))throw Error('Invalid player handicap');
 n.cash=startingBalance(h);
 const percent=RESOURCES.find(r=>r.id===h.resources).percent;
 if(percent)for(const good of Object.keys(n.stock))n.stock[good]=increasedStock(n.stock[good],percent);
 const tech=TECHS.find(t=>t.id===h.tech);
 if(tech.count===0)n.known=[];
 else if(tech.count!==null)n.known=HEAD_START_DISCOVERIES.slice(0,tech.count);
 return n;
}

const money=v=>'$'+v.toLocaleString('en-GB');
export function playerHandicapText(h){
 const balance=BALANCES.find(b=>b.id===h.balance);
 return `${money(startingBalance(h))}${h.balance==='custom'?' (custom)':` (${balance.label.toLowerCase()})`} · Tech: ${TECHS.find(t=>t.id===h.tech).label} · Resources: ${RESOURCES.find(r=>r.id===h.resources).label}`;
}
