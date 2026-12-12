import {aiPolicy} from './ai-policy.mjs';
import {transport} from './economy.mjs';
import {spendableCash} from './finance.mjs';
import {timberPurchaseTarget} from './ai-timber-strategy.mjs';
import {INITIAL_PRICES} from './trade.mjs';
import {RECIPES} from './rules.mjs';

// ai-temperaments revision 3: by turn 200 every power bid for iron at any
// price; iron reached $3,917 (from $100) and cast iron $1,285, and Sweden
// bought into debt every turn. Computer powers stop buying a good priced
// above three times its starting price, and every purchase keeps $2,000.
export const AI_PRICE_CEILING=3;
export function overpriced(s,good){
 const base=INITIAL_PRICES[good];return !!base&&(s.prices?.[good]??base)>AI_PRICE_CEILING*base;
}

// Paddy's game, 11 December 2026: iron at 212 while cast iron sold for 391 (two iron
// make one), so smelting lost money, yet every power still bid for iron. Buying a raw
// material pays only if something the power can make from it sells for more than its
// inputs at current prices.
export function processingPays(s,id,good){
 const prices={...INITIAL_PRICES,...s.prices},known=s.nations[id]?.known??[];
 const uses=Object.values(RECIPES).filter(r=>r.input[good]&&(!r.tech||known.includes(r.tech)));
 return !uses.length||uses.some(r=>prices[r.output]>Object.entries(r.input).reduce((sum,[g,q])=>sum+q*prices[g],0));
}
export function rawOutputs(s,id,good){const known=s.nations[id]?.known??[];return [...new Set(Object.values(RECIPES).filter(r=>r.input[good]&&(!r.tech||known.includes(r.tech))).map(r=>r.output))];}
export function wantsIron(s,id,incoming=transport(s,id).incoming,policy=aiPolicy(s,id)){
 // Enough iron in the warehouse for ten cast iron: let production catch up.
 return s.nations[id].cash>500&&s.nations[id].stock.iron<20&&(incoming.iron<policy.ironTarget||s.turn<=20);
}

function ironQuantity(shipments,id){
 return (shipments??[]).filter(c=>c.buyer===id&&c.good==='iron').reduce((sum,c)=>sum+c.quantity,0);
}

export function aiPurchaseQuantity(s,id,offer){
 if(offer.riches||s.minors?.[id])return offer.maximum;
 const n=s.nations[id];
 const base=INITIAL_PRICES[offer.good];if(base&&offer.price>AI_PRICE_CEILING*base)return 0;
 const affordable=Math.max(0,Math.floor((spendableCash(n)-2000)/offer.price));
 if(offer.good==='iron'&&wantsIron(s,id)&&processingPays(s,id,'iron'))return Math.min(offer.maximum,affordable);
 const desired=timberPurchaseTarget(s,id,offer.good)??(['lumber','castIron','fabric'].includes(offer.good)?10:6);
 const inTransit=(s.market.inTransit??[]).filter(c=>c.buyer===id&&c.good===offer.good).reduce((sum,c)=>sum+c.quantity,0);
 return Math.min(offer.maximum,affordable,Math.max(0,desired-n.stock[offer.good]-inTransit));
}

export function constructionTargets(s,id,incoming=transport(s,id).incoming,policy=aiPolicy(s,id)){
 // The starting roster has one builder and one engineer. The owner's example
 // supports two builders and an engineer on four iron deliveries per turn.
 // At normal planning time imports have arrived, so use the last delivery reports.
 const imports=s.market?ironQuantity(s.market.inTransit,id):ironQuantity(s.reports?.filter(r=>r.kind==='tradeDelivery'),id);
 const total=Math.max(2,Math.ceil(3*(incoming.iron+imports)/4));
 const currentEngineers=s.civilians.filter(c=>c.owner===id&&c.type==='engineer').length;
 const engineers=Math.max(currentEngineers,Math.floor(total/3));
 return {
  builders:typeof policy.builders==='number'&&policy.builders>0?policy.builders:Math.max(policy.minBuilders??0,total-engineers),
  engineers:typeof policy.engineers==='number'&&policy.engineers>0?policy.engineers:engineers,
 };
}
