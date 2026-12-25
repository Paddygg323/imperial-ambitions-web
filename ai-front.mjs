import {militaryController} from './province-control.mjs';
import {prospected} from './world.mjs';
import {atWar} from './diplomacy.mjs';
import {RICHES} from './rules.mjs';
import {cachedAdjacency,garrisonClue,TENT_ESTIMATE} from './garrison-clue.mjs';
import {campaignLine} from './ai-siege.mjs';
import {shipSea} from './navy.mjs';
// Rebuild front policy (Paddy, 18 December 2026), not a recovered original AI. A
// computer power judges enemy strength only by the tent clues a player sees
// (garrison-clue.mjs): "When assessing weakenesses the AI should consider forts";
// defend provinces "that gives it access to multiple new provnces as its harder to
// defend multiple borders at once", "slightly consider the value of the province and
// for example defend a province with a diamond in more", and "Provinces that border
// the capital are also important to defend". "The AI should be actively looking to
// capture key provinces from the enemy and be proactive in waging war".
const capitalOf=(s,id)=>s.tiles.find(t=>t.id===s.nations[id]?.capital)?.province;
// What a province's known land is worth: riches by value (a diamond mine counts 4,
// gold 2) and a quarter for any other resource.
const tilesBy=new WeakMap();
const provinceTiles=s=>{let m=tilesBy.get(s.tiles);if(!m){m=new Map();for(const t of s.tiles){const l=m.get(t.province)??[];l.push(t);m.set(t.province,l);}tilesBy.set(s.tiles,m);}return m;};
export function provinceWorth(s,id,p){
 let v=0;for(const t of provinceTiles(s).get(p.id)??[])if(t.resource&&prospected(s,id,t))v+=RICHES[t.resource]?RICHES[t.resource]/100:.25;
 return v;
}
const index=s=>new Map(s.provinces.map(p=>[p.id,p]));
// Provinces we may take: an enemy at war, or a province in anarchy.
const hostileTo=(s,id)=>q=>{const c=militaryController(s,q);return !!c&&c!==id&&(q.anarchy||atWar(s,id,c));};
// Provinces that may attack us: only a power at war with us (tribes and anarchy do not march).
const threatTo=(s,id)=>q=>{const c=militaryController(s,q);return !!c&&c!==id&&!q.anarchy&&atWar(s,id,c);};
// Regiments each owned province should hold against what the tents beside it show.
// The guard grows with the visible threat and with the province's importance, and a
// fort stands in for one regiment per level. With no enemy tents beside it a province
// needs no guard, except the capital, which keeps two in an Old World war while an
// enemy can reach it (capitalReachable).
// `ignore`: a province we are attacking this turn, whose own tents need no guard.
export function defenceNeeds(s,id,{war=true,ignore=null}={}){
 const adj=cachedAdjacency(s),ix=index(s),hostile=threatTo(s,id),capital=capitalOf(s,id);
 const owned=s.provinces.filter(p=>militaryController(s,p)===id);
 const enemies=pid=>[...(adj[pid]??[])].map(x=>ix.get(x)).filter(q=>q&&hostile(q));
 const front=new Set(owned.filter(p=>enemies(p.id).length).map(p=>p.id));
 const out=new Map();
 for(const p of owned){
  // An enemy town still unexplored shows no tents: allow for one.
  const threat=enemies(p.id).filter(q=>q.id!==ignore).reduce((n,q)=>n+TENT_ESTIMATE[garrisonClue(s,id,q,adj)??1],0);
  // Our provinces behind this one that no enemy touches yet: losing it opens new borders.
  const gateway=[...(adj[p.id]??[])].filter(x=>{const q=ix.get(x);return q&&militaryController(s,q)===id&&!front.has(x);}).length;
  const importance=1+(p.id===capital?2:0)+(adj[capital]?.has(p.id)?.5:0)+.25*Math.min(4,gateway)+.25*Math.min(4,provinceWorth(s,id,p));
  const share=Math.min(1,.3+.2*importance);
  let guard=threat?Math.max(1,Math.min(threat,Math.ceil(threat*share))-(p.fort??0)):0;
  if(war&&p.id===capital&&capitalReachable(s,id))guard=Math.max(guard,2);
  out.set(p.id,{threat,gateway,importance,guard,priority:importance*(threat+1)});
 }
 return out;
}
// Paddy, 24 December 2026: "Capital guard should only stay if the enemy can reach it".
// An enemy reaches the capital by land from a province beside it, or by sea with a
// loaded fleet in a sea zone on its coast (a landing needs a full turn's beachhead
// there first, so a fleet further off gives a turn's warning).
export function capitalReachable(s,id){
 const capital=capitalOf(s,id);if(!capital)return false;
 const adj=cachedAdjacency(s),ix=index(s),hostile=threatTo(s,id);
 if([...(adj[capital]??[])].some(x=>{const q=ix.get(x);return q&&hostile(q);}))return true;
 const coast=new Set(s.tiles.filter(t=>t.province===capital).map(t=>t.id));
 const seas=new Set((s.seas?.zones??[]).filter(z=>z.coast.some(t=>coast.has(t))).map(z=>z.id));
 return s.ships.some(ship=>ship.hp>0&&ship.cargo>0&&ship.owner!==id&&atWar(s,id,ship.owner)&&(ship.order?.job==='beachhead'&&ship.order.province===capital||seas.size&&seas.has(shipSea(s,ship))));
}
// How attractive an enemy province is for what it costs: its visible garrison and
// fort against its worth, the enemy provinces it opens to us and its capital.
export function attackScore(s,id,p){
 const adj=cachedAdjacency(s),ix=index(s),hostile=hostileTo(s,id),owner=militaryController(s,p);
 const tents=garrisonClue(s,id,p,adj);
 const cost=(tents==null?TENT_ESTIMATE[1]:TENT_ESTIMATE[tents])+2*(p.fort??0);
 const ours=new Set([...s.provinces].filter(q=>militaryController(s,q)===id).flatMap(q=>[...(adj[q.id]??[])]));
 const opens=[...(adj[p.id]??[])].filter(x=>{const q=ix.get(x);return q&&hostile(q)&&!ours.has(x);}).length;
 const enemyCapital=capitalOf(s,owner);
 const value=1+(p.capital?2:0)+.5*Math.min(4,opens)+.25*Math.min(4,provinceWorth(s,id,p))+(enemyCapital&&adj[enemyCapital]?.has(p.id)?.5:0);
 return value/(1+cost);
}
// Line regiments an attack brings: what the tents show (four, seven or ten), never
// fewer than the standing rule against that owner; two take an empty province.
// Tribal targets and provinces out of sight keep the standing rule.
// An attack commits up to twice the line the tents call for, and its guns (four take an
// empty province); further regiments stay home rather than all march on one province.
// An Old World province showing no tents is an open target: one regiment may take it when
// no more can be spared (Paddy, 21 December 2026: "Gallicia can be taken with 1 unit.").
// A fort is a defence of its own (Paddy, 19 December 2026: "A fort level is worth more
// than 1 unit"), so an empty fortified province is a siege, not an open target.
export function openTarget(s,id,p,tribal){return !tribal&&p.old&&!(p.fort>0)&&garrisonClue(s,id,p)===0;}
export const attackMargin=line=>Math.max(2,line);
export function attackLine(s,id,p,tribal){
 const oldMinor=p.old&&!s.nations[militaryController(s,p)],base=campaignLine(p,tribal,oldMinor);
 if(tribal)return base;
 const tents=garrisonClue(s,id,p);
 if(tents==null)return base;
 return tents===0?2:Math.max(base,TENT_ESTIMATE[tents]);
}
