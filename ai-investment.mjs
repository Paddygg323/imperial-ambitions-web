import {isHuman} from './human-players.mjs';
import {aiTemperament,incomeEstablished} from './ai-temperament.mjs';
import {RICHES,has} from './rules.mjs';
import {INITIAL_PRICES} from './trade.mjs';
import {landPurchaseError,landPurchaseQuote} from './land-purchase.mjs';
import {transport} from './economy.mjs';
import {prospected} from './world.mjs';

const reserve=2000;
const riches=good=>good==='spices'?0:RICHES[good]??0;

// Authored rebuild AI policy for overseas investment, not recovered original AI.
export function merchantRecruitment(s,id){
 const n=s.nations[id],merchant=u=>u.owner===id&&u.type==='merchant';
 if(isHuman(s,id)||!has(n,'22')||n.cash<reserve+500||n.stock.paper<3||
  s.civilians.some(merchant)||s.construction.some(u=>u.kind==='civilian'&&merchant(u)))return null;
 if(aiTemperament(s,id).trade!==2&&!(incomeEstablished(n)&&s.provinces.some(p=>
  !p.old&&s.minors?.[p.owner]&&s.minors[p.owner].alive!==false&&n.embassies?.includes(p.owner))))return null;
 return {type:'recruitUnit',kind:'civilian',unit:'merchant'};
}

export function merchantPurchase(s,id,unit){
 const n=s.nations[id];
 if(isHuman(s,id)||unit.order||unit.sleep||s.civilians.some(c=>c.owner===id&&c.order?.job==='purchase'))return null;
 const pending=new Set(s.civilians.filter(c=>c.order?.job==='purchase').map(c=>c.order.tile));
 const networks=new Map();
 const rank=t=>{
  if(t.terrain===13)return 0;
  if(!networks.has(t.owner))networks.set(t.owner,transport(s,t.owner));
  const {land,sea}=networks.get(t.owner);
  const connected=(land.get(t.id)??0)>0||(sea.get(t.id)??0)>0;
  return (connected?2:0)+(riches(t.resource)?2:1);
 };
 const price=t=>t.terrain===13?0:riches(t.resource)||(s.prices?.[t.resource]??INITIAL_PRICES[t.resource]??0);
 const tribal=new Set(s.provinces.filter(p=>!p.old).map(p=>p.id));
 const t=s.tiles.filter(t=>tribal.has(t.province)&&!pending.has(t.id)&&(t.terrain===13||prospected(s,id,t))&&
  !landPurchaseError(s,id,unit,t)&&n.cash-landPurchaseQuote(s,id,t)>=reserve)
  .sort((a,b)=>rank(b)-rank(a)||price(b)-price(a)||a.id.localeCompare(b.id))[0];
 return t?{type:'civilian',unit:unit.id,job:'purchase',tile:t.id}:null;
}
