// Random and reward events, reported in the turn news (backlog item 87).
//
// Paddy, 21 December 2026: "I havent seen any random events in the news. Has anyone
// had one?" The original manual: "Random events, both good and bad, occur and are
// reported on the Turn Summary", switched on or off on the Game Play setup page.
//
// Where each rule comes from: static reading of the original release
// Imperialism II.exe (read in place, never copied), with the debug symbol map for
// names. Nothing here was checked by playing the original. docs/ORIGINAL-RANDOM-EVENTS.md
// has the full table, the addresses and what is guessed.
// - TNewsMgr::InitRandomOrRewardTable 0x5a97b0 builds 18 generators:
//   (type, random?, chance %, threshold, step). The table below copies its numbers.
// - TSimMgr::StartNextPhase phase 8 calls DoRandomEvents 0x5a9ec0 only when setting
//   42 (Random Events, simulation+0xb0) is on. Each random generator rolls
//   LCG%100 < chance, then picks a Great Power in the game at random (LCG%6, retried).
// - Reward generators are not gated by the setting. TNewsMgr::CheckReward 0x5aa090
//   adds an amount to a per-country counter and fires only when
//   CalculateInterval 0x534320 rises: x<threshold -> 0; step 0 -> 1; else
//   (x-threshold)/step+1. A 100% chance always fires; otherwise LCG%10000 < chance*100.
//   Threshold -1 means no counter: a plain chance roll each time.
// - Headline and message are the original's strings 43713+type / 43777+type
//   (str#enu.gob groups 0xe31/0xe32), here with spelling corrected.
// The LCG (x*0x15a4e35+1, bits 12..26) is the original's. Its seed is this campaign's
// own (state.eventSeed), not the original's, so sequences do not match the original.
import {atWar} from './diplomacy.mjs';
import {tradeRelation,countryIndex} from './trade-relations.mjs';
import {campaignHandicap} from './handicap.mjs';
import {ARMY,SHIPS,NATIONS,RICHES,unitAvailable} from './rules.mjs';
import {neighbourIds} from './world.mjs';

// type: the original generator number; chance in percent.
export const EVENTS=Object.freeze([
 {type:0,key:'wedding',random:true,chance:2,title:'Royal Wedding with {country}',text:'The relationship with {country} has been improved as a result of a wedding joining the royal families.'},
 {type:1,key:'diplomaticInsult',random:true,chance:2,title:'Diplomatic Crisis with {country}',text:'Our relationship with {country} has been damaged by our ambassador’s blundering use of the canapé fork during dessert at a royal fête.'},
 {type:2,key:'famine',random:true,chance:2,title:'Rats Destroy Grain Store',text:'Half of our stored grain has been devoured by rats.'},
 {type:3,key:'transportDisaster',random:true,chance:2,title:'Goods Lost in Transportation Disaster',text:'An unfortunate series of road accidents have reduced by 1 the amount of each resource received by land transport.'},
 {type:4,key:'earthquake',random:true,chance:2,title:'Earthquake Damages Mines',text:'An earthquake has damaged mines in the province of {province}. All the mines at level 2 or higher have been reduced by one level.'},
 {type:5,key:'immigration',random:true,chance:2,title:'Immigration Adds to Labor Force',text:'Immigration has added two peasants to the workforce in our city.'},
 // Plague and NewColony: generators with no trigger in the original. Paddy, 21 December
 // 2026: "Yes add Plague and new colony". Plague becomes a 2% random event like the six
 // above (the original set it up as a 100% reward); NewColony fires when a minor joins.
 {type:7,key:'plague',random:true,chance:2,title:'Plague Spoils Recruiting Efforts',text:'Our recruiting efforts were spoiled by a plague. The fabric expended was lost.'},
 {type:6,key:'newColony',title:'{country} Joins Empire',text:'The country of {country} has contributed two trading ships to our merchant fleet as a gesture showing their gratitude for being allowed to join our empire.'},
 {type:8,key:'armyVictories',chance:100,threshold:10,step:0,title:'Military Victories Strengthen New Units',text:'Military conquest has spread enthusiasm for the army throughout the population, improving the quality of the raw recruits. All new army units start with one medal of experience.'},
 {type:9,key:'navyVictories',chance:100,threshold:10,step:10,title:'New Flagship Joins Fleet',text:'Commercial marine interests protected by our fleet have contributed a new flagship to show their appreciation for the growing power of the navy.'},
 {type:10,key:'greatPowerCapital',chance:100,threshold:1,step:0,title:'Enemy Capital’s Fortifications Brought Home',text:'The fortifications which previously ringed the conquered capital of {country} have been broken down, brought home, and used to increase the fortifications around our home city.'},
 {type:11,key:'minorCapital',chance:100,threshold:1,step:0,title:'Capital of {country} Conquered',text:'After conquering the capital of {country}, a large number of their men volunteered to join our army, and have been formed into a new infantry regiment.'},
 {type:12,key:'newWorldCapital',chance:100,threshold:1,step:0,title:'Conquest Reveals Existence of {country}',text:'During our conquest of a New World capital, information was received which reveals the existence of the previously unknown nation of {country}.'},
 {type:13,key:'privateer',chance:50,threshold:3,step:0,title:'Privateer Ship Joins the Fleet',text:'The goods taken in a series of privateering raids have inspired a wealthy citizen to fund a new privateering ship, which has now joined our navy.'},
 {type:15,key:'spyTurning',chance:25,threshold:-1,title:'Spy from {country} Chooses to Join Our Forces',text:'An enemy spy from {country} was detected and captured. He has chosen to join our forces.'},
].map(Object.freeze));
const EVENT=Object.fromEntries(EVENTS.map(e=>[e.key,e]));
export const REWARD_KEYS=Object.freeze(EVENTS.filter(e=>!e.random&&e.threshold>=0).map(e=>e.key));
// Not implemented, with the reason (docs/ORIGINAL-RANDOM-EVENTS.md):
// 14 DiscoverNWCapitol: empty, its own text says "not used"; type 12 does its job.
// 16 ArmySize: the original's general award, one per 10 regiments; generals.mjs gives it.
// 17 BumperCrop: a silent computer-only food top-up before turn 50, with no news.
// Original earthquake "mine" codes 2-5 and 24-27 are these goods in the original's own
// numbering (resource-categories.mjs NATIVE_GOODS).
const MINE_GOODS=new Set(['tin','copper','iron','coal','silver','gold','gems','diamonds']);
const MEDAL=100;

export function randomEventsOn(s){return campaignHandicap(s).config.values.randomEvents!=='off';}
// The original's generator LCG, on this campaign's own stream so no other system's
// random sequence moves.
function draw(s){
 s.eventSeed??=(s.seed^0x5eed1999)>>>0;
 s.eventSeed=(Math.imul(s.eventSeed,0x15a4e35)+1)>>>0;
 return (s.eventSeed>>>12)&0x7fff;
}
const greatPowers=s=>Object.keys(s.nations).sort((a,b)=>countryIndex(a)-countryIndex(b));
// As diplomacy-map.mjs countryName (not imported: that module carries map art).
const nameOf=(s,id)=>String(s.nations[id]?.name??s.minors?.[id]?.name??id).replace(/^./,c=>c.toUpperCase());
const capitalProvince=(s,id)=>s.tiles.find(t=>t.id===s.nations[id].capital)?.province;
const nextId=(s,p)=>p+s.sequence++;
function report(s,id,key,{country,province,sink=s.reports,...extra}={}){
 const e=EVENT[key],fill=t=>t.replace('{country}',country?nameOf(s,country):'').replace('{province}',province?(s.provinces.find(p=>p.id===province)?.name??province):'');
 sink.push({nation:id,kind:'randomEvent',event:key,title:fill(e.title),text:fill(e.text),...(country?{target:country}:{}),...(province?{province}:{}),...extra});
}

// End of turn: the seven random events, in the original's generator order.
export function runRandomEvents(s){
 if(!randomEventsOn(s))return;
 for(const e of EVENTS.filter(e=>e.random)){
  if(draw(s)%100>=e.chance)continue;
  // Original retries up to 1000 times for a Great Power still in the game.
  const powers=greatPowers(s);let id=null;
  for(let tries=0;tries<1000&&powers.length;tries++){const pick=powers[draw(s)%powers.length];if(s.nations[pick].alive){id=pick;break;}}
  if(id)DO[e.key](s,id);
 }
}
// A reward counter moves; the event fires when its interval rises.
export function checkReward(s,key,id,amount=1,param){
 const e=EVENT[key],n=s.nations[id];if(!e||e.random||!n?.alive)return false;
 let happens;
 if(e.threshold<0)happens=draw(s)%100<e.chance;
 else {
  const counts=n.rewardCounts??={},before=counts[key]??0,after=before+amount;counts[key]=after;
  happens=interval(e,before)<interval(e,after)&&(e.chance>=100||draw(s)%10000<e.chance*100);
 }
 return happens?DO[key](s,id,param)!==false:false;
}
// One event's effect now, without its roll (tests and checks). False when nothing happened.
export function doEvent(s,key,id,param){return DO[key](s,id,param)!==false;}
function interval(e,x){return x<e.threshold?0:e.step?Math.trunc((x-e.threshold)/e.step)+1:1;}

const DO={
 // TRORWedding/TRORDiplomaticInsult 0x5346c0/0x5348f0: another Great Power in the
 // game at random; relation +10 (cap 255) or -10 (floor 0) through the two-way
 // setter 0x524030 (peacetime floor 50).
 wedding:(s,id)=>relationEvent(s,id,'wedding',10),
 diplomaticInsult:(s,id)=>relationEvent(s,id,'diplomaticInsult',-10),
 // TRORFamine 0x534b20: only after turn 50; the capital's grain (original good 20) halved.
 famine(s,id){
  if(s.turn<=50)return false;
  const n=s.nations[id];n.stock.grain=Math.trunc(n.stock.grain/2);report(s,id,'famine');
 },
 // TRORTransportDisaster 0x534cd0 only queues the news. The loss is applied by the
 // country's delivery (0x508c30, called from DoCityAndTransport in phase 12), which looks
 // for that news in the queue (FindQueuedEvent 0x5a9710: kind 8, nation, detail 3).
 transportDisaster(s,id){report(s,id,'transportDisaster');},
 // TROREarthQuake 0x534e00: provinces with an own mine at level 2 or more; one at
 // random; every such mine there loses a level.
 earthquake(s,id){
  const shaken=t=>t.owner===id&&MINE_GOODS.has(t.resource)&&t.level>=2;
  const provinces=[...new Set(s.tiles.filter(shaken).map(t=>t.province))];if(!provinces.length)return false;
  const province=provinces[draw(s)%provinces.length];
  for(const t of s.tiles)if(t.province===province&&shaken(t))t.level-=1;
  report(s,id,'earthquake',{province});
 },
 // TRORImmigration 0x535110: two untrained workers. The original skips computer powers
 // (country+0x210); Paddy, 21 December 2026, asked for computer powers to have it too.
 immigration(s,id){
  for(let i=0;i<2;i++)s.nations[id].workers.push({id:nextId(s,'w'),type:'peasant',fit:true,diet:s.sequence%2?'grain':'meat'});
  report(s,id,'immigration');
 },
 // TRORPlague 0x535430, read from the code: at the capital, the quantity on production
 // order 10 (worker recruitment) is read and set to 0, and up to twice that in fabric
 // (good 11, city stock +0x112) is taken away. Here fabric is paid when the order is
 // given (2 a recruit), so the recruits are cancelled with no refund. With no recruits
 // the original still posts the news; here nothing happens, as no recruiting was spoiled.
 plague(s,id){
  const recruits=s.construction.filter(c=>c.owner===id&&c.kind==='worker'&&c.type==='peasant');
  if(!recruits.length)return false;
  s.construction=s.construction.filter(c=>!recruits.includes(c));report(s,id,'plague');
 },
 // TRORNewColony 0x535280: two of the newest ships of the line holding ship type 10
 // (carrack, trader, clipper), launched at the power's home port.
 newColony(s,id,{minor,sink}){
  for(let i=0;i<2;i++)launch(s,id,bestShip(s.nations[id],SHIPS.carrack.category));
  report(s,id,'newColony',{country:minor,sink});
 },
 // TRORArmyVictories: the news only; recruitExperience gives the medal.
 armyVictories(s,id){report(s,id,'armyVictories');},
 // TRORNavyVictories 0x5356f0: best heavy warship (ship line 0), else type 10.
 navyVictories(s,id){launch(s,id,bestShip(s.nations[id],0));report(s,id,'navyVictories');},
 // TRORGPCapitol 0x535880: the conqueror's capital fort +1 if below 3; else nothing.
 greatPowerCapital(s,id,defeated){
  const p=s.provinces.find(p=>p.id===capitalProvince(s,id));if(!p||(p.fort??0)>=3)return false;
  p.fort=(p.fort??0)+1;report(s,id,'greatPowerCapital',{country:defeated});
 },
 // TRORNSCapitol 0x535a10: the best heavy-infantry regiment (army line 1) at the capital.
 minorCapital(s,id,defeated){
  const n=s.nations[id],type=Object.keys(ARMY).filter(k=>ARMY[k].category===1&&unitAvailable(n,k,'army')).sort((a,b)=>ARMY[b].era-ARMY[a].era)[0];if(!type)return false;
  s.armies.push({id:nextId(s,'a'),owner:id,type,province:capitalProvince(s,id),hp:100,experience:0,order:null});
  report(s,id,'minorCapital',{country:defeated});
 },
 // TRORNWCapitol 0x535c20: a New World nation (country 12+) still in the game that the
 // conqueror does not know, at random; its capital and the six tiles around it revealed.
 newWorldCapital(s,id){
  const n=s.nations[id],seen=new Set(n.revealed??[]);
  const unknown=Object.values(s.minors??{}).filter(m=>countryIndex(m.id)>=12&&m.alive!==false&&s.provinces.some(p=>p.owner===m.id)&&!seen.has(m.capital)).sort((a,b)=>countryIndex(a.id)-countryIndex(b.id));
  if(!unknown.length)return false;
  const m=unknown[draw(s)%unknown.length],tiles=new Set(s.tiles.map(t=>t.id));
  for(const t of [m.capital,...neighbourIds(s.tiles.find(t=>t.id===m.capital))])if(tiles.has(t))seen.add(t);
  n.revealed=[...seen];report(s,id,'newWorldCapital',{country:m.id});
 },
 // TRORPrivateer 0x535eb0: best light warship (ship line 1), else type 10.
 privateer(s,id){launch(s,id,bestShip(s.nations[id],1));report(s,id,'privateer');},
 // TRORSpyTurning 0x536110: the captor gains a spy where the enemy spy was caught.
 spyTurning(s,id,{owner,tile}){
  s.civilians.push({id:nextId(s,'c'),owner:id,type:'spy',tile,order:null,sleep:false});
  report(s,id,'spyTurning',{country:owner});
 },
};
function relationEvent(s,id,key,delta){
 const others=greatPowers(s).filter(o=>o!==id&&s.nations[o].alive);if(!others.length)return false;
 const other=others[draw(s)%others.length];
 const raised=Math.max(0,Math.min(255,tradeRelation(s,id,other)+delta)),value=Math.max(atWar(s,id,other)?0:50,raised);
 s.relations??={};(s.relations[id]??={})[other]=value;(s.relations[other]??={})[id]=value;
 report(s,id,key,{country:other});
}
// TechLevel(7, slot): the newest ship of a line the nation can build. With none, the
// original falls back to ship type 10 (the carrack).
function bestShip(n,line){
 return Object.keys(SHIPS).filter(k=>SHIPS[k].category===line&&unitAvailable(n,k,'ship')).sort((a,b)=>SHIPS[b].nativeId-SHIPS[a].nativeId)[0]??Object.keys(SHIPS).find(k=>SHIPS[k].nativeId===10);
}
function launch(s,id,type){s.ships.push({id:nextId(s,'s'),owner:id,type,cargo:SHIPS[type].cargo,location:'home',hp:SHIPS[type].hull,order:null});}

// This turn's transport disaster for a nation, as the original's queued-news record
// (country-delivery.mjs countryDelivery currentEvents).
const hadTransportDisaster=(s,id)=>s.reports.some(r=>r.nation===id&&r.kind==='randomEvent'&&r.event==='transportDisaster');
export function currentDeliveryEvents(s,id){
 return hadTransportDisaster(s,id)?[{kind:8,nation:NATIONS.findIndex(([key])=>key===id),detail:3}]:[];
}
// Goods received this turn after a transport disaster: every ordinary good that came
// in by land arrives one short; goods that came only by sea, and riches, are untouched
// (0x508c30 deducts 1 when the home land network supplied the good).
export function transportDisasterGoods(s,id,network){
 const goods={...network.incoming};if(!hadTransportDisaster(s,id))return goods;
 for(const g of Object.keys(goods))if(goods[g]>0&&!RICHES[g]&&network.rows.some(r=>r.good===g&&(r.landDelivered??(r.mode==='land'?r.delivered:0))>0))goods[g]-=1;
 return goods;
}

// Hooks for the places where the original calls CheckReward/HasReward.
// TGreatPower add-province 0x50f180 counts every province gained (type 8);
// TArmyMgr::DoOwnershipChanges 0x4bd3f4 rewards taking a capital by its old owner's
// country number: below 6 a Great Power, below 12 an Old World minor, else New World.
// The original passes that number as the amount, so capturing country 0's capital
// never counted; here every capital counts once.
export function rewardConquest(s,attacker,defender,capitalLost){
 if(!s.nations[attacker])return;
 checkReward(s,'armyVictories',attacker,1);
 if(!capitalLost)return;
 const index=countryIndex(defender);if(index<0)return;
 checkReward(s,index<6?'greatPowerCapital':index<12?'minorCapital':'newWorldCapital',attacker,1,defender);
}
// A minor joined an empire (minor-join-offers.mjs). In the original nothing calls
// NewColony, and its threshold 0/step 0 would never fire through CheckReward; here every
// minor that joins brings its two ships. Returns the news for the caller's report list.
export function rewardMinorJoin(s,nation,minor){
 const sink=[];if(s.nations[nation]?.alive)DO.newColony(s,nation,{minor,sink});return sink;
}
// TCity::Produce 0x4d9886: one count for each ship order completed in a turn.
export function rewardShipOrders(s,id,types){for(const _ of new Set(types))checkReward(s,'navyVictories',id,1);}
// TCity::Produce 0x4d9935: HasReward(8) gives each new regiment 100 experience.
export function recruitExperience(s,id){return interval(EVENT.armyVictories,s.nations[id]?.rewardCounts?.armyVictories??0)>0?MEDAL:0;}
// NavyMgr::ResolveStrategicBattle 0x5a4674 counts a raid that took goods. The
// original also requires a technology value (TTechNation+0x6c4, 50 at the start)
// to be above 50; which technology raises it was not found, so that gate is left out.
export function rewardRaid(s,raider){checkReward(s,'privateer',raider,1);}
// TCivMgr::DoSpying 0x4f3475: a Great Power's spy caught by a Great Power that has a
// spy in the spy owner's country (TGreatPower::SpyInOtherCountry 0x50faf0).
export function rewardCaughtSpy(s,host,owner,tile){
 if(!s.nations[host]||countryIndex(owner)<0||countryIndex(owner)>=6)return false;
 if(!s.civilians.some(u=>u.owner===host&&u.type==='spy'&&s.tiles.some(t=>t.id===u.spyAssignment&&t.owner===owner)))return false;
 return checkReward(s,'spyTurning',host,1,{owner,tile});
}
export function validRandomEventState(s){
 if(s.eventSeed!==undefined&&!(Number.isInteger(s.eventSeed)&&s.eventSeed>=0&&s.eventSeed<=0xffffffff))return false;
 return Object.values(s.nations??{}).every(n=>n.rewardCounts===undefined||!!n.rewardCounts&&typeof n.rewardCounts==='object'&&!Array.isArray(n.rewardCounts)&&Object.entries(n.rewardCounts).every(([k,v])=>REWARD_KEYS.includes(k)&&Number.isInteger(v)&&v>=0&&v<=1000000));
}
