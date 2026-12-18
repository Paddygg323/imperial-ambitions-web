import {isHuman,humanPlayers} from './human-players.mjs';
import {refreshInteriorPlanning} from './campaign-interior-planning.mjs';
import {nativeExportPlan} from './ai-native-exports.mjs';
import {campaignCivilianIdling} from './civilian-idling.mjs';
import {infrastructurePlan} from './ai-infrastructure.mjs';
import {planTransport} from './ai-transport.mjs';
import {workforceDemand,workforceTraining,workforceLuxuryTargets,WORKFORCE_LUXURIES} from './ai-workforce.mjs';
import {nextResearchGoal} from './ai-research-goals.mjs';
import {armyUpgradeReserve} from './ai-army-upgrades.mjs';
import {merchantRecruitment,merchantPurchase} from './ai-investment.mjs';
import {canDevelopLand} from './land-purchase.mjs';
import {explorerOrder} from './ai-explorers.mjs';
import {merchantReserve} from './ai-merchants.mjs';
import {exportReserve,exportProduction,strategicRawExportLimit} from './ai-exports.mjs';
import {townProduction,provinceResources} from './town-production.mjs';
// Opponents use validated commands; original material advances are explicitly
// restricted to AI training and repaid from later production/deliveries.
import {RECIPES,RICHES,DEVELOPMENT_COST,availableTech,maxDevelopment,goalPath,researchSlots} from './rules.mjs';
import {knowsMinor} from './trade-parties.mjs';import {RAW_MARKET_GOODS} from './market-prices.mjs';
import {worldIndex,nearby,prospected} from './world.mjs';
import {transport,population,productionBudget,foodNeeds} from './economy.mjs';
import {researchBudget,aiResearchFunding,AI_RESEARCH_POLICY} from './ai-research.mjs';
import {aiTemperament,conservativeIncome,incomeEstablished} from './ai-temperament.mjs';
import {TRADE_GOODS,INITIAL_PRICES} from './trade.mjs';
import {garrisonReserve} from './ai-military.mjs';
import {fortOrder,fortReserve} from './ai-forts.mjs';
import {aiPolicy} from './ai-policy.mjs';
import {aiFoodRoom,workerFoodRoom} from './ai-food.mjs';
import {constructionTargets,wantsIron,overpriced,processingPays,rawOutputs} from './ai-iron-economy.mjs';
import {timberPurchaseTarget,lumberTraders,ownTimberLeft,TIMBER_POLICY} from './ai-timber-strategy.mjs';

function supplyReserve(s,id){const r=garrisonReserve(s,id);for(const [g,q] of Object.entries(workforceLuxuryTargets(s,id,transport(s,id))))r[g]=Math.max(r[g]??0,2*q);for(const extra of [merchantReserve(s,id),armyUpgradeReserve(s,id),fortReserve(s,id)])for(const [g,q] of Object.entries(extra))r[g]=Math.max(r[g]??0,q);return r;}
export function planEconomy(original,id,apply){
 const p=aiPolicy(original,id);
 const computer=!isHuman(original,id);
 let s=planTransport(original,id,apply);const act=a=>{try{s=apply(s,id,a);return true;}catch{return false;}};
 act({type:'clearProduction'});
 const ix=()=>worldIndex(s),nation=()=>s.nations[id];
 let network=transport(s,id),n=nation();
 if(computer&&!s.construction.some(c=>c.owner===id&&c.kind==='civilian')){
  const merchant=merchantRecruitment(s,id);
  if(!(merchant&&act(merchant))&&n.cash>=2500){
   const targets=constructionTargets(s,id,network.incoming,p);
   for(const type of ['builder','engineer']){
    const have=s.civilians.filter(c=>c.owner===id&&c.type===type).length;
    if(have<targets[type+'s']&&act({type:'recruitUnit',kind:'civilian',unit:type}))break;
   }
  }
  n=nation();
 }
 const food=network.incoming.grain+network.incoming.meat+network.incoming.fish;
 const diet=foodNeeds(s,id);
 const stockFood=n.stock.grain+n.stock.meat+n.stock.fish;
 const grainSurplus=network.incoming.grain-diet.grain,proteinSurplus=network.incoming.meat+network.incoming.fish-diet.protein;
 const balancedSurplus=Math.min(grainSurplus,proteinSurplus);
 const foodRoom=p.foodStockTurns>0?workerFoodRoom(aiFoodRoom(s,id,network,p)):
  n.simpleFood?food-diet.total:2*balancedSurplus;
 n=nation();network=transport(s,id);
 const training=workforceTraining(s,id,network);if(training)act({type:'trainWorker',worker:training,materialAdvance:!isHuman(s,id)});n=nation();
 const luxuries=workforceLuxuryTargets(s,id,network);
 // Reserve labour for current and newly trained workers before other buffers.
 for(const [good,count] of Object.entries(luxuries)){const recipe=RECIPES[good];
  const need=Math.max(0,2*count-n.stock[good]-(network.incoming[good]??0));
  for(let q=0;q<need;q++){const b=productionBudget(nation());if(b.remaining<2||Object.entries(recipe.input).some(([g,v])=>b.stock[g]<v))break;
   if(!act({type:'production',recipe:good,quantity:nation().orders.production[good]+1}))break;
  }
 }
 const fabricReserve=supplyReserve(s,id).fabric??0;
 const fabricRoom=Math.max(7-n.workers.length,Math.floor((n.stock.fabric-fabricReserve)/2));
 // Owner, 11 December 2026: "a reserve thats aimless is pointless - they should instantly
 // be using their 4 to make 2 workers". Only planned needs (fabricReserve) hold fabric back.
 const quantity=Math.floor(Math.min(p.workersPerTurn,foodRoom,fabricRoom,productionBudget(n).stock.fabric/2,100));
 if(quantity>0)act({type:'recruitWorker',quantity});
 const needs={lumber:Math.max(0,8-n.stock.lumber),castIron:Math.max(0,8-n.stock.castIron),woolFabric:Math.max(0,8-n.stock.fabric),paper:Math.max(0,(computer?6:3)-n.stock.paper),bronze:Math.max(0,4-n.stock.bronze),steel:n.known.includes('66')?Math.max(0,4-n.stock.steel):0};
 const manufacturingReserve=supplyReserve(s,id);
 for(const [recipe,r] of Object.entries(RECIPES)){const target=manufacturingReserve[r.output];if(target)needs[recipe]=Math.max(needs[recipe]??0,target-n.stock[r.output]);}
 // With only four or five labour, continually replacing construction materials
 // can consume every production slot. Reserve a fabric slot when food can
 // support recruitment and fabric is the bottleneck, before replenishing buffers.
 if(food>=population(s,id)&&n.stock.fabric<Math.max(4,fabricReserve)){const b=productionBudget(nation());
  if(b.remaining>=2&&Object.entries(RECIPES.woolFabric.input).every(([g,q])=>b.stock[g]>=q))act({type:'production',recipe:'woolFabric',quantity:1});
 }
 // Paddy's game, 10 December 2026: "If fabric is 436 and wool 100 its a no brainer to
 // start producing it" — but "priority is still what they lack, but when the profit
 // is over a certain threshold". A recipe whose output sells for at least 60% over
 // its inputs at current prices (normal is about 30%) goes first and makes at
 // least one unit; the rest keep the order of what the power lacks.
 const marketPrices={...INITIAL_PRICES,...s.prices},inputCost=key=>Object.entries(RECIPES[key].input).reduce((sum,[g,q])=>sum+q*marketPrices[g],0);
 const markup=key=>marketPrices[RECIPES[key].output]/Math.max(1,inputCost(key))-1;
 const lucrative=key=>computer&&markup(key)>=AI_PROFIT_PRIORITY_MARKUP&&(!RECIPES[key].tech||nation().known.includes(RECIPES[key].tech));
 for(const key of Object.keys(RECIPES))if(lucrative(key))needs[key]=Math.max(needs[key]??0,1);
 // Paddy, 11 December 2026: "Why would france want bronze over iron in their current
 // predicament?" France, with one production slot, made bronze (121% markup) while
 // it had no cast iron for any development. Every development and road needs lumber
 // and cast iron: below two of either, making it comes before profit.
 const critical=key=>computer&&(key==='lumber'||key==='castIron')&&nation().stock[key]<2;
 const neededRecipes=Object.entries(needs).sort((a,b)=>Number(critical(b[0]))-Number(critical(a[0]))||Number(lucrative(b[0]))-Number(lucrative(a[0]))||(lucrative(a[0])?markup(b[0])-markup(a[0]):0));
 for(let pass=0;pass<8;pass++)for(const [recipe,need] of neededRecipes)if(nation().orders.production[recipe]<need){const b=productionBudget(nation());if(b.remaining>=2&&Object.entries(RECIPES[recipe].input).every(([g,q])=>b.stock[g]>=q))act({type:'production',recipe,quantity:nation().orders.production[recipe]+1});}
 if(!isHuman(s,id)){
  const exportStock=exportReserve(nation(),supplyReserve(s,id));
  // Lumber traders mill the timber they buy rather than warehousing it.
  if(lumberTraders(s).has(id))exportStock.timber=Math.min(exportStock.timber,TIMBER_POLICY.traderReserve);
  const extra=exportProduction(nation(),{cargo:transport(s,id).cargoFree,prices:{...INITIAL_PRICES,...s.prices},reserve:exportStock});
  for(const [recipe,quantity] of Object.entries(extra))act({type:'production',recipe,quantity:nation().orders.production[recipe]+quantity});
 }
 if(!isHuman(s,id)){const goal=nextResearchGoal(s,id);if(goal!==nation().goal)act({type:'researchGoal',tech:goal});}
 else if(!n.goal)act({type:'researchGoal',tech:'45'});
 const path=goalPath(nation().goal??'45');
 for(const tech of availableTech(nation()).sort((a,b)=>Number(path.has(b.id))-Number(path.has(a.id)))){if(nation().projects.length>=researchSlots(nation()))break;if(!nation().projects.some(p=>p.tech===tech.id))act({type:'researchStart',tech:tech.id});}
 const reserve=network.incoming.iron<1?1250:500,projects=nation().projects;
 let funding;
 if(isHuman(s,id))funding=researchBudget(projects,nation().cash-reserve,path);
 else{
  const n=nation(),known=new Set(Object.values(s.nations).filter(other=>other.id!==id&&other.alive).flatMap(other=>other.known));
  const committed=projects.reduce((sum,p)=>sum+p.funding,0),falling=n.incomeHistory?.length>=2&&n.incomeHistory.slice(-2).every(income=>income<committed);
  funding=aiResearchFunding(projects,{cash:n.cash,income:conservativeIncome(n),established:incomeEstablished(n),drive:aiTemperament(s,id).research,goal:path,known,falling});
 }
 // Release existing commitments first so reallocating cannot fail on old totals.
 for(const p of projects)act({type:'researchFunding',tech:p.tech,amount:0});
 for(const p of projects)if(funding[p.tech])act({type:'researchFunding',tech:p.tech,amount:funding[p.tech]});
 if(!isHuman(s,id)){
  for(const good of TRADE_GOODS){
   if(nation().orders.trade?.bids.includes(good))act({type:'tradeOrder',good,bid:false});
   if(nation().orders.trade?.offers[good])act({type:'tradeOrder',good,quantity:0});
  }
  const b=productionBudget(nation()),cargo=transport(s,id).cargoFree,earmarked=supplyReserve(s,id);
  const incoming=transport(s,id).incoming;
  const buyIron=wantsIron(s,id,incoming,p);
  const reserves=exportReserve(nation(),earmarked);
  for(const good of s.transportModel==='ports'?[]:TRADE_GOODS){
   if(good==='iron'&&buyIron)continue;
   const floor=reserves[good]??6;
   if(b.stock[good]>floor)act({type:'tradeOrder',good,quantity:Math.min(cargo,b.stock[good]-floor,strategicRawExportLimit(nation(),good,transport(s,id).incoming,reserves))});
  }
  if(nation().cash>500){
   // Construction inputs retain first claim on the limited bid slots. Add an
   // industrial input when its partner is already stocked or delivered; avoid
   // buying one half of a recipe with no path to the other half.
   const bids=['castIron','lumber','iron','timber','fabric','wool'];
   // A food type that falls short of its eaters is bought first, where anyone sells it.
   if(computer){const room=aiFoodRoom(s,id,transport(s,id),p);if(room.protein<0)bids.unshift('meat','fish');if(room.grain<0)bids.unshift('grain');}
   if((earmarked.horses??0)>b.stock.horses)bids.push('horses');
   // Once Horse Artillery is known, an army reserve wanting bronze buys both ores ahead of
   // the construction inputs: with three bid slots, last place never fills, and
   // waiting for one ore before bidding for the other deadlocks at zero.
   if(computer&&nation().known.includes('59')&&(earmarked.bronze??0)>b.stock.bronze){for(const ore of ['tin','copper'])if(b.stock[ore]<(earmarked.bronze??0))bids.unshift(ore);}
   else if(b.stock.bronze<Math.max(8,earmarked.bronze??0)){
    if(b.stock.tin>0||incoming.tin>0)bids.push('copper');
    if(b.stock.copper>0||incoming.copper>0)bids.push('tin');
   }
   if(nation().known.includes('66')&&b.stock.steel<Math.max(8,earmarked.steel??0)&&(b.stock.iron>0||incoming.iron>0))bids.push('coal');
   // Owner, 10 December: surplus cash is used for trade before it piles up.
   const stockTarget=computer&&nation().cash>=AI_RESEARCH_POLICY.plentiful?8:4;
   for(const good of bids){
    // Paddy's game, 10 December: no one sells manufactured goods early, so a bid
    // with no seller wastes one of the three slots. Raw materials on sale are
    // scarce; a computer power keeps bidding for them up to three times the target.
    if(computer&&!marketSupplies(s,id,good))continue;
    // A raw material whose products lose money at current prices is bought only for a
    // real need: the power is short of a product and nobody sells that product.
    const pays=!computer||!RAW_MARKET_GOODS.includes(good)||processingPays(s,id,good);
    if(!pays&&!rawOutputs(s,id,good).some(o=>nation().stock[o]<stockTarget&&!marketSupplies(s,id,o)))continue;
    const target=computer&&RAW_MARKET_GOODS.includes(good)&&pays?stockTarget*3:stockTarget;
    // What it makes this turn counts towards the target: no phantom demand for goods it weaves or smelts.
    const making=computer?Object.entries(RECIPES).filter(([,r])=>r.output===good).reduce((sum,[key])=>sum+(nation().orders.production[key]??0),0):0;
    if(making&&nation().stock[good]+making>=target)continue;
    // Timber and lumber follow the power's timber strategy (ai-timber-strategy).
    const wood=timberPurchaseTarget(s,id,good);
    if(computer&&overpriced(s,good))continue;
    if(wood!==null?b.stock[good]<wood:b.stock[good]<target||good==='iron'&&buyIron&&pays)act({type:'tradeOrder',good,bid:true});
   }
  }
 }
 // Original515c1e..515caa completes economic orders before civilian planning.
 // Read the resulting workers and spendable materials, not the pre-order state.
 if(isHuman(s,id)||!campaignCivilianIdling(s,id,{enabled:s.civilianIdling??false})){
  if(!isHuman(s,id)&&s.transportModel==='ports')refreshInteriorPlanning(s,id,{priorities:nation().shippingPriorities});
  n=nation();network=transport(s,id);
  const diet=foodNeeds(s,id);
 // Rebuild industrial buffers: bronze needs both ores; Coal Mining enables
 // a coal supply for trade before domestic Steel Making is available. Food/construction retain
 // their higher urgency through score(). These are AI targets, not yield rules.
 const target={grain:diet.grain+p.foodSurplus,meat:diet.protein+p.foodSurplus,timber:p.timberTarget,iron:p.ironTarget,wool:p.woolTarget,horses:1,copper:2,tin:2,coal:n.known.includes('29')?2:0};
 // Owner: export goods. A timber-rich power develops extra timber for its idle
 // labour to mill into lumber for sale (2 labour and 2 timber per lumber).
 if(computer&&!lumberTraders(s).has(id)&&ownTimberLeft(s,id))target.timber+=Math.min(TIMBER_POLICY.idleExtra,Math.max(0,productionBudget(nation()).remaining));
 const skilled=workforceDemand(s,id);
 for(const [type,[good,raw]] of Object.entries(WORKFORCE_LUXURIES)){const tech={apprentice:'23',journeyman:'42',master:'62'}[type];target[raw]=nation().known.includes(tech)?2*(skilled[good]+1):0;}
 const overseas=new Set(s.provinces.filter(p=>!p.old).map(p=>p.id));
 // ai-temperaments revision 3 (owner direction): iron first — 4 iron a turn for 1 engineer and 2 builders; buy iron early; wool after a couple of iron.
 // Growth chain (owner: "workers come from food and fabric, prioritise wool
 // after iron"): feed the population, then a couple of iron, then wool for one
 // new worker a turn (2 fabric = 4 wool), then iron up to the medium-term goal.
 const ironFirst=computer&&network.incoming.iron<p.ironTarget;
 const incomingFood={grain:network.incoming.grain,meat:network.incoming.meat+network.incoming.fish};
 const foodEmergency=good=>good==='grain'||good==='meat'
  ?n.simpleFood?incomingFood.grain+incomingFood.meat<diet.total:incomingFood[good]<(good==='grain'?diet.grain:diet.protein)
  :false;
 // Owner: develop the homeland's iron first, then conquer the New World for more.
 const homeIronLeft=s.tiles.some(t=>t.owner===id&&t.resource==='iron'&&!overseas.has(t.province)&&prospected(s,id,t)&&t.level<maxDevelopment(n,t));
 const bronzeShort=computer&&(supplyReserve(s,id).bronze??0)>nation().stock.bronze;
 const rank=t=>{
  if(!computer||!t.resource)return 0;const good=t.resource,iron=network.incoming.iron;
  if(good==='iron'&&homeIronLeft&&overseas.has(t.province))return 0;
  if(foodEmergency(good))return 5;
  if(good==='iron'&&iron<2)return 4;
  // Every development costs lumber: a power with no timber arriving develops
  // its own before anything but food and the first iron (Portugal, with all its
  // timber unconnected, spent each purchased lumber on farms and starved).
  if(good==='timber'&&network.incoming.timber<1)return 4;
  if(good==='wool'&&iron>=2&&network.incoming.wool<p.woolTarget)return 3;
  if(good==='iron'&&iron<p.ironTarget)return 2;
  // Horse Artillery needs 4 bronze (copper + tin): mine both when the army
  // reserve wants more bronze than the warehouse holds.
  if((good==='copper'||good==='tin')&&bronzeShort&&network.incoming[good]<2)return 2;
  if(good==='timber'&&network.incoming.timber<target.timber)return 1;
  return 0;
 };
 // Until a couple of iron arrive, keep enough construction metal for the iron
 // route (IRON_ROUTE_RESERVE each of lumber and cast iron); other projects may
 // only spend what is above it.
 const IRON_ROUTE_RESERVE=3;
 const ironCritical=computer&&network.incoming.iron<2&&s.tiles.some(t=>t.owner===id&&t.resource==='iron'&&prospected(s,id,t)&&t.level<maxDevelopment(n,t));
 // Owner: a homeland port only for fish, when food is short and no livestock or
 // grain is left to develop at home.
 const fishPort=computer&&(foodEmergency('grain')||foodEmergency('meat'))&&!s.tiles.some(t=>t.owner===id&&!overseas.has(t.province)&&(t.resource==='grain'||t.resource==='meat')&&prospected(s,id,t)&&t.level<maxDevelopment(n,t));
 const spare=cost=>['lumber','castIron'].every(g=>nation().stock[g]-cost>=IRON_ROUTE_RESERVE);
 const score=t=>{
  if(!t.resource)return 0;const good=t.resource;
  const precious=RICHES[good]&&good!=='spices';
  if(ironFirst&&good==='iron')return t.level>0||maxDevelopment(n,t)>0?(network.incoming.iron<1?100:80):0;
  if(computer&&good==='timber'&&network.incoming.timber<2)return 60;
  // Precious deposits can fund imports even before domestic iron is connected.
  // Food comes before the iron-first rule: France, with no iron yet connected,
  // left its builder idle for 16 turns beside 30 undeveloped grain farms and starved.
  if(computer&&(good==='grain'||good==='meat')&&foodEmergency(good))return 1+Math.max(0,target[good]-incomingFood[good])*5*p.foodWeight;
  // Paddy, 11 December 2026: "once the builder has developed iron he should certainly
  // develop other things". Until iron arrives a computer power still develops other
  // connected resources, but only from construction goods above the reserve kept for
  // the iron route (the ironCritical filter below); iron itself still comes first.
  if(network.incoming.iron<1&&t.owner===id&&!(computer&&precious&&overseas.has(t.province))&&(!computer||good==='iron'))return good==='iron'?100:good==='timber'&&network.incoming.timber<2?20:0;
  if(network.incoming.timber<2&&good==='timber')return 60;
  if(precious)return 30+RICHES[good]/10;
  if(good==='grain'||good==='meat')return Math.max(0,target[good]-incomingFood[good])*5*p.foodWeight+(rank(t)?1:0);
  return Math.max(0,(target[good]??0)-network.incoming[good])*3+(rank(t)?1:0);
 };
 const ready=s.civilians.filter(c=>c.owner===id&&!c.order&&!c.sleep);
 let portReserve;
 // Give a mine's port first claim on construction materials.
 for(const unit of ready.filter(c=>c.type==='engineer')){
  const {order,portReserve:goods}=infrastructurePlan(s,id,unit,score,computer&&rank,ironCritical&&!spare(5),fishPort);
  if(goods&&order?.job!=='port')portReserve=goods;
  // An engineer with no transport work fortifies key, resource-rich provinces (ai-forts.mjs),
  // leaving the goods the army and a mine's port still need.
  const fort=order?null:fortOrder(s,id,unit,{...garrisonReserve(s,id),...(portReserve??{})});
  if(order)act(order);else if(fort)act(fort);
 }
 for(const unit of ready){
  const owned=s.tiles.filter(t=>t.owner===id);
  if(unit.type==='builder'){
   const connected=owned.filter(t=>network.land.has(t.id)||network.sea.has(t.id));
   const distance=t=>Math.min(...connected.map(q=>Math.hypot(q.x-t.x,q.y-t.y)));
   // Let the engineer connect a target before spending construction metal on it.
   // Purchased land uses the seller's transport network for overseas profits.
   const foreign=t=>t.owner!==id&&!isHuman(s,id)&&canDevelopLand(s,id,t);
   const candidates=s.tiles.filter(t=>(t.owner===id||foreign(t))&&prospected(s,id,t)&&t.resource&&t.level<maxDevelopment(nation(),t)&&(foreign(t)||network.land.has(t.id)||network.sea.has(t.id)||!computer&&network.incoming.iron<1&&t.resource==='iron'))
    .map(t=>{
     const value=score(t)/(1+t.level*2)/(1+(foreign(t)?0:distance(t))*2);
     return {t,priority:rank(t),score:value};
    }).filter(v=>v.score>0&&(!(ironCritical||computer&&network.incoming.iron<1)||v.priority>=4||v.t.resource==='iron'||spare(DEVELOPMENT_COST[v.t.level+1])))
    .sort((a,b)=>b.priority-a.priority||b.score-a.score);
   for(const {t} of candidates){
    if(portReserve&&Object.entries(portReserve).some(([good,cost])=>nation().stock[good]<cost+DEVELOPMENT_COST[t.level+1]))continue;
    if(act({type:'civilian',unit:unit.id,job:'develop',tile:t.id}))break;
   }
   if(!portReserve&&!s.civilians.find(c=>c.id===unit.id).order&&nation().known.includes('60')){
    const towns=owned.filter(t=>!t.townLevel&&t.id!==nation().capital&&s.provinces.some(p=>p.town===t.id));
    for(const t of towns){
     const resources=provinceResources(s.tiles,t.province);
     if(Object.values(townProduction(resources,{steel:nation().known.includes('66')})).some(q=>q>0)&&act({type:'civilian',unit:unit.id,job:'upgradeTown',tile:t.id}))break;
    }
   }

  }
  if(unit.type==='merchant'){const order=merchantPurchase(s,id,unit);if(order)act(order);}
  if(unit.type==='explorer'){const order=explorerOrder(s,id,unit);if(order)act(order);}

 }
 }
 // Civilian construction spends warehouse goods after the initial offer plan.
 // Reconcile offers against remaining stock so those same goods are not sold.
 if(!isHuman(s,id)&&s.transportModel==='ports'){
  nation().orders.trade??={bids:[],offers:{}};
  const plan=nativeExportPlan(s,id);nation().tradePriceSeed=plan.seed;
  for(const [good,quantity] of Object.entries(plan.offers))act({type:'tradeOrder',good,quantity});
 }else if(!isHuman(s,id)){
  const budget=productionBudget(nation()),reserve=exportReserve(nation(),supplyReserve(s,id));
  for(const [good,quantity] of Object.entries(nation().orders.trade.offers)){
   const remaining=Math.max(0,Math.min(quantity,budget.stock[good]-(reserve[good]??6),strategicRawExportLimit(nation(),good,transport(s,id).incoming,reserve)));
   if(remaining<quantity)act({type:'tradeOrder',good,quantity:remaining});
  }
 }
 return s;
}

// A good is on sale when a known minor country exported it at the last market,
// or another Great Power has a standing sale order. Before the first market
// there is no record, so every good counts as possibly on sale.
// Owner-approved threshold (10 December 2026): unusually profitable manufacturing.
export const AI_PROFIT_PRIORITY_MARKUP=0.6;
export function marketSupplies(s,id,good){
 const minors=Object.entries(s.minors??{});
 if(!minors.some(([,m])=>m.exportProduction))return true;
 if(minors.some(([minor,m])=>(m.exportProduction?.[good]??0)>0&&knowsMinor(s,id,minor)))return true;
 return Object.values(s.nations).some(n=>n.id!==id&&n.alive&&(n.orders?.trade?.offers?.[good]??0)>0);
}
