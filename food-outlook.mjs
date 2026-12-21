import {transport,mealOrder} from './economy.mjs';

// Owner, 11 December 2026: "We need a clear view of our food rations not just our
// supply ... If we run out we need to be notified ... so we can act before we lose
// any workers". This replays feed() (economy.mjs) on a copy, turn by turn, with
// the current domestic deliveries, so the forecast follows the real meal rules.
export const FOOD=['grain','meat','fish'];

// Everyone who eats at the end of this turn, in feed() order: regiments, ships,
// then workers. This turn's recruits join before the meal (finishTurnEconomy).
export function foodConsumers(s,id){
 let sequence=s.sequence??0;
 const armies=s.armies.filter(u=>u.owner===id).map(u=>({diet:u.diet,worker:false}));
 const ships=s.ships.filter(u=>u.owner===id).map(u=>({diet:u.diet,worker:false}));
 const workers=s.nations[id].workers.map(w=>({diet:w.diet,type:w.type,worker:true}));
 // Every completed build takes the next id; a new worker's diet follows that id.
 const builders=Object.keys(s.nations);
 for(const nation of builders.slice(0,builders.indexOf(id)))sequence+=s.construction.filter(c=>c.owner===nation).length;
 for(const c of s.construction.filter(c=>c.owner===id)){
  sequence++;
  if(c.kind==='worker')workers.push({diet:sequence%2?'grain':'meat',type:c.type,worker:true});
  else if(c.kind==='army')armies.push({worker:false});
  else if(c.kind==='ship')ships.push({worker:false});
 }
 return [...armies,...ships,...mealOrder(workers)].map((u,i)=>({worker:u.worker,grain:u.diet==='grain'||(!u.diet&&i%2===0)}));
}

// One meal, exactly as feed(): the right food first, then any food. A worker who
// eats the wrong food is unfit (no labour); anyone with no food at all starves.
export function meal(consumers,stock,simpleFood=false){
 const eat=g=>{if(stock[g]>0){stock[g]--;return true;}return false;};
 let sick=0,starved=0;const short={grain:0,protein:0};
 for(const c of consumers){
  const correct=(c.grain?['grain']:['meat','fish']).some(eat);
  if(!correct&&!FOOD.some(eat)){starved++;continue;}
  if(c.worker&&!correct&&!simpleFood){sick++;short[c.grain?'grain':'protein']++;}
 }
 return {sick,starved,short};
}

export function foodOutlook(s,id,{turns=10}={}){
 const n=s.nations[id],consumers=foodConsumers(s,id),incoming=transport(s,id).incoming;
 const domestic=Object.fromEntries(FOOD.map(g=>[g,incoming[g]??0]));
 // Food bought abroad arrives once, before the meal (deliverTrade).
 const bought=Object.fromEntries(FOOD.map(g=>[g,0]));
 for(const c of [...(s.tradeDeliveries??[]),...(s.market?.inTransit??[])])if(c.buyer===id&&FOOD.includes(c.good))bought[c.good]+=c.quantity;
 const stock=Object.fromEntries(FOOD.map(g=>[g,n.stock[g]??0]));
 const pantry={...stock};let firstSick=null,firstStarve=null,thisTurn=null,spare=null;
 for(let turn=0;turn<turns&&!(firstSick&&firstStarve);turn++){
  for(const g of FOOD)pantry[g]+=domestic[g]+(turn===0?bought[g]:0);
  const result=meal(consumers,pantry,n.simpleFood);
  if(turn===0){thisTurn=result;spare={...pantry};}
  if(result.sick&&!firstSick)firstSick={turn,count:result.sick,short:result.short};
  if(result.starved&&!firstStarve)firstStarve={turn,count:result.starved};
 }
 const grain=consumers.filter(c=>c.grain).length;
 return {eaters:{grain,protein:consumers.length-grain,total:consumers.length},domestic,bought,stock,spare,thisTurn,firstSick,firstStarve,simpleFood:!!n.simpleFood};
}

const when=turn=>turn===0?'at the end of this turn':turn===1?'at the end of next turn':`in ${turn+1} turns`;
const people=(count,word)=>`${count} ${count===1?word:word+'s'}`;
// A news warning when workers will fall sick or starve within `horizon` turns.
export function foodWarningText(outlook,horizon=2){
 const parts=[];
 if(outlook.firstStarve&&outlook.firstStarve.turn<horizon)parts.push(`food runs out ${when(outlook.firstStarve.turn)}: ${(outlook.firstStarve.count===1?'1 person':outlook.firstStarve.count+' people')} will starve`);
 if(outlook.firstSick&&outlook.firstSick.turn<horizon&&!(outlook.firstStarve&&outlook.firstStarve.turn<=outlook.firstSick.turn)){
  const short=[outlook.firstSick.short.protein&&'meat and fish',outlook.firstSick.short.grain&&'grain'].filter(Boolean).join(' and ');
  parts.push(`${short} ${short.includes(' and ')?'run':'runs'} short ${when(outlook.firstSick.turn)}: ${people(outlook.firstSick.count,'worker')} will eat the wrong food and be unfit to work`);
 }
 return parts.length?'Food warning — '+parts.join('; ')+'.':null;
}
