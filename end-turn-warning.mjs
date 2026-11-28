import {transport,population} from './economy.mjs';
import {provinceAdjacency} from './world.mjs';
import {atWar} from './diplomacy.mjs';

const FOOD=['grain','meat','fish'];
// Only imminent, actionable dangers belong here. Routine orders, research,
// budget, labour and diet-quality reminders never interrupt End turn.
export function endTurnWarnings(s,id=s.player){
 if(s.outcome||s.market||s.pendingDiplomacy||s.turnPhase)return [];
 const n=s.nations[id],warnings=[];
 const capital=s.tiles.find(t=>t.id===n.capital)?.province;
 const adjacent=provinceAdjacency(s)[capital];
 const enemies=[...new Set(s.armies.filter(u=>u.hp>0&&adjacent?.has(u.province)&&atWar(s,id,u.owner)).map(u=>u.owner))];
 if(enemies.length)warnings.push({kind:'capital',province:capital,nations:enemies});

 const net=transport(s,id),recruits=s.construction.filter(c=>c.owner===id&&['worker','army','ship'].includes(c.kind)).length;
 const consumers=population(s,id)+recruits;
 const paidFood=(s.tradeDeliveries??[]).filter(c=>c.buyer===id&&FOOD.includes(c.good)).reduce((sum,c)=>sum+c.quantity,0);
 const available=FOOD.reduce((sum,g)=>sum+n.stock[g]+net.incoming[g],paidFood);
 if(consumers>0&&available<=consumers){
  const extraFood=net.rows.filter(r=>r.mode==='sea'&&FOOD.includes(r.good)).reduce((sum,r)=>sum+Math.max(0,Math.min(r.produced,r.capacity)-r.delivered),0);
  // Fully used shipping can still be reassigned from another cargo to food.
  const replaceable=net.rows.filter(r=>r.mode==='sea'&&!FOOD.includes(r.good)).reduce((sum,r)=>sum+r.seaDelivered,0);
  if(extraFood>0&&net.cargoFree+replaceable>0)warnings.push({kind:'food'});
 }
 return warnings;
}
