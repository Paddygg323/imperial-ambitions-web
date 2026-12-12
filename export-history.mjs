// Paddy, 12 December 2026: "On the power ranking world exports should be 50% the last
// 10 turns and 50% all time". Each nation keeps its sales receipts for the last ten
// markets and a running total. The ranking compares each half against the leader in
// that half and weights them equally.
export const EXPORT_RECENT_TURNS=10;
export function recordExportHistory(n){
 const v=Math.max(0,Math.trunc(n.lastIncome?.sales??0));
 n.exportHistory=[...(n.exportHistory??[]),v].slice(-EXPORT_RECENT_TURNS);
 n.exportsAllTime=(n.exportsAllTime??0)+v;
}
export function validExportHistory(n){
 return (n.exportHistory===undefined||Array.isArray(n.exportHistory)&&n.exportHistory.length<=EXPORT_RECENT_TURNS&&n.exportHistory.every(v=>Number.isInteger(v)&&v>=0&&v<=100000000))
  &&(n.exportsAllTime===undefined||Number.isInteger(n.exportsAllTime)&&n.exportsAllTime>=0&&n.exportsAllTime<=1e12);
}
export function exportStanding(n){
 const recent=n.exportHistory??[Math.max(0,Math.trunc(n.lastIncome?.sales??0))];
 return {recent:recent.reduce((a,b)=>a+b,0),allTime:n.exportsAllTime??recent.reduce((a,b)=>a+b,0)};
}
// Paddy's campaign predates the history. Its sales were recorded turn by turn
// (work/paddy-game-2026-12-10, turns 0-62); later turns are added as they are played.
const RECORDED_SALES={1796942188:{
 france:{11:277,12:265,14:884,16:306,17:534,20:316,21:322,23:330,26:448,27:198,28:585,29:911,30:618,31:643,32:662,34:688,35:697,37:363,38:734,39:371,40:1114,41:373,42:746,43:388,44:395,46:375,47:362,54:391,60:240,61:240},
 england:{13:254,14:884,16:240,17:299,18:533,19:232,21:224,22:247,23:457,25:356,27:578,29:417,53:379,54:362,57:368,58:356,61:369,62:376},
 sweden:{11:277,13:581,15:852,20:629,21:724,22:247,23:242,24:707,25:231,26:448,27:398,28:405,29:416,30:421,32:294,33:299,34:375,35:820,36:764,37:363,38:841,39:758,40:761,41:746,42:878,43:748,44:1245,45:753,46:745,47:744,48:751,49:257,50:375,51:375,55:372,56:372,57:368,58:356,59:607,60:609,61:609,62:376},
 holland:{8:361,11:609,14:323,15:632,16:546,17:285,18:301,19:307,20:247,21:224,22:247,23:619,24:464,25:618,26:220,27:178},
 portugal:{3:258,5:257,6:264,7:266,8:276,9:278,10:424,11:716,12:726,13:457,14:279,15:457,16:452,24:468,36:393,50:375,51:375,59:1124,60:1133},
 spain:{12:593,13:581,14:633,15:306,16:692,17:285,18:514,19:460,20:261,22:247,24:225,26:905,27:222,28:222,30:351,31:368,33:368,41:746,42:376,43:736,44:364,45:744,46:370,47:738,48:752,49:754,50:563,51:752,52:754,53:749,54:737,55:372}
}};
export function backfillExportHistory(s){
 const table=RECORDED_SALES[s.preferenceSeed];
 if(!table||Object.values(s.nations).some(n=>n.exportHistory!==undefined))return;
 for(const [id,n] of Object.entries(s.nations)){
  const sales=Object.entries(table[id]??{}).map(([t,v])=>[Number(t),v]).filter(([t])=>t<=s.turn);
  n.exportsAllTime=sales.reduce((a,[,v])=>a+v,0);
  n.exportHistory=Array.from({length:Math.min(EXPORT_RECENT_TURNS,s.turn+1)},(_,i)=>s.turn-Math.min(EXPORT_RECENT_TURNS,s.turn+1)+1+i).map(t=>sales.find(([q])=>q===t)?.[1]??0);
 }
}
