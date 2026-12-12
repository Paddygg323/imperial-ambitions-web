import {worldIndex,nearby,prospected,visible} from './world.mjs';
import {productionBudget,transport} from './economy.mjs';
import {transportLink} from './transport-links.mjs';
import {canBuildPort} from './port-construction.mjs';
import {fishSources} from './fishing.mjs';
import {canBuildForeignInfrastructure} from './land-purchase.mjs';
import {isHuman} from './human-players.mjs';
import {CONSTRUCTION,RICHES,maxDevelopment} from './rules.mjs';

function tribalRoadOrder(s,id,u,ix){
 if(isHuman(s,id)||!s.nations[id].alive)return null;
 const developing=new Set(s.civilians.filter(c=>c.owner===id&&c.order?.job==='develop').map(c=>c.order.tile));
 const tribal=new Set(s.provinces.filter(p=>!p.old).map(p=>p.id));
 const targets=s.tiles.filter(t=>t.purchasedBy===id&&(t.level>0||developing.has(t.id))&&
  tribal.has(t.province)&&s.minors?.[t.owner]&&visible(s,id,t)&&canBuildForeignInfrastructure(s,id,t));
 if(!targets.length)return null;
 const {stock}=productionBudget(s.nations[id]);
 if(Object.entries(CONSTRUCTION[19].goods).some(([good,cost])=>stock[good]<cost))return null;

 let choice;
 for(const tribe of new Set(targets.map(t=>t.owner))){
  const {land,sea,landNodes}=transport(s,tribe);
  const disconnected=new Set(targets.filter(t=>t.owner===tribe&&!(land.get(t.id)>0)&&!(sea.get(t.id)>0)).map(t=>t.id));
  if(!disconnected.size)continue;
  // A tile served by a nearby node cannot extend the catchment until linked.
  const nodes=new Set(landNodes.keys());
  const seaWalk=s.tiles.filter(t=>t.owner===tribe&&t.port&&(land.get(t.id)??0)<4);
  for(let i=0;i<seaWalk.length;i++){
   const t=seaWalk[i];
   if(nodes.has(t.id))continue;
   nodes.add(t.id);
   for(const q of nearby(t,ix))if(q.owner===tribe&&!nodes.has(q.id)&&transportLink(s,t,q))seaWalk.push(q);
  }
  const accessible=t=>t.owner===tribe&&visible(s,id,t)&&canBuildForeignInfrastructure(s,id,t);
  const roots=[...nodes].filter(key=>accessible(ix.get(key)));
  if(roots.includes(u.tile))roots.unshift(u.tile);
  const seen=new Set(roots),queue=[...seen].map(root=>({t:ix.get(root),root,first:null,distance:0}));
  for(let i=0;i<queue.length;i++){
   const {t,root,first,distance}=queue[i],neighbors=nearby(t,ix);
   if(choice&&distance>=choice.distance)break;
   if(first&&neighbors.some(q=>disconnected.has(q.id))){
    choice={root,first,distance};
    break;
   }
   for(const q of neighbors)if(!seen.has(q.id)&&accessible(q)){
    seen.add(q.id);
    queue.push({t:q,root,first:first??q.id,distance:distance+1});
   }
  }
 }
 if(!choice)return null;
 const {root,first}=choice;
 if(s.civilians.some(({order:o})=>o?.job==='road'&&
  (o.from===root&&o.tile===first||o.from===first&&o.tile===root)))return null;
 return {type:'civilian',unit:u.id,job:u.tile===root?'road':'move',tile:u.tile===root?first:root};
}
// Rebuild civilian planning policy. Roads begin at an actual connected node;
// isolated holdings first need a legal port, not an impossible road to Europe.
export function infrastructureOrder(s,id,u,score){
 return infrastructurePlan(s,id,u,score).order;
}
export function infrastructurePlan(s,id,u,score,rank=null,ironCritical=false,fishPort=false){
 if(u.owner!==id||u.type!=='engineer'||u.order||u.sleep)return {order:null};
 const n=s.nations[id],ix=worldIndex(s),net=transport(s,id),owned=s.tiles.filter(t=>t.owner===id&&visible(s,id,t));
 const roots=new Set(),walk=owned.filter(t=>t.id===n.capital||t.port);
 while(walk.length){const t=walk.shift();if(roots.has(t.id))continue;roots.add(t.id);
  for(const q of nearby(t,ix))if(q.owner===id&&visible(s,id,q)&&transportLink(s,t,q)&&!roots.has(q.id))walk.push(q);
 }
 const connected=t=>net.land.has(t.id)||net.sea.has(t.id);
 const targets=owned.filter(t=>prospected(s,id,t)&&!connected(t));
 const values=new Map(targets.map(t=>[t.id,score(t)]));
 // Growth-chain rank from planEconomy; a developed but unconnected tile first.
 const ironPriority=new Map(targets.filter(t=>rank&&rank(t)>0&&
  (t.level>0||maxDevelopment(n,t)>0)).map(t=>[t.id,rank(t)+(t.level>0?.5:0)]));
 const overseas=new Set(isHuman(s,id)?[]:s.provinces.filter(p=>!p.old).map(p=>p.id));
 const riches=new Set(targets.filter(t=>values.get(t.id)>0&&overseas.has(t.province)&&RICHES[t.resource]>0&&t.resource!=='spices').map(t=>t.id));
 const seen=new Set(roots),queue=[...roots].map(key=>({t:ix.get(key),root:key,path:[]})),choices=[];
 while(queue.length){const at=queue.shift(),sites=[at.t,...nearby(at.t,ix)];
  const value=sites.reduce((v,q)=>v+(values.get(q.id)??0),0);
  if(value&&at.path.length)choices.push({score:value/at.path.length,root:at.root,path:at.path,riches:sites.some(t=>riches.has(t.id)),
   iron:Math.max(...sites.map(t=>ironPriority.get(t.id)??0)),cost:at.path.length});
  for(const q of nearby(at.t,ix))if(q.owner===id&&visible(s,id,q)&&!seen.has(q.id)){seen.add(q.id);queue.push({t:q,root:at.root,path:[...at.path,q.id]});}
 }
 const portGoods=CONSTRUCTION[21].goods;
 const affordable=Object.entries(portGoods).every(([good,cost])=>n.stock[good]>=cost);
 if(affordable||riches.size)for(const t of owned){
  if(seen.has(t.id)||t.port||!canBuildPort(s,t,ix))continue;
  // Owner: ports are very expensive; homeland resources are joined to the capital
  // by road. Computer powers build ports only in conquered New World provinces
  // (the late-game homeland fishing port is handled below).
  if(!isHuman(s,id)&&!overseas.has(t.province))continue;
  const component=new Set(),q=[{t,d:0}];let value=0,servesRiches=false,iron=0,distance=Infinity;
  while(q.length){const a=q.shift();if(component.has(a.t.id))continue;component.add(a.t.id);
   value+=(values.get(a.t.id)??0)/(1+a.d);
   if(riches.has(a.t.id))servesRiches=true;
   const priority=ironPriority.get(a.t.id)??0;
   if(priority>iron||priority===iron&&priority>0&&a.d+1<distance){iron=priority;distance=a.d+1;}
   for(const v of nearby(a.t,ix))if(v.owner===id&&visible(s,id,v)&&!component.has(v.id))q.push({t:v,d:a.d+1});
  }
  if(s.civilians.some(c=>c.order?.job==='port'&&component.has(c.order.tile)))continue;
  // A port costs five roads of construction metal.
  if(value>0&&(affordable||servesRiches))choices.push({score:value/5,port:t.id,riches:servesRiches,iron,cost:5+Math.max(0,distance-1)});
 }
 // Owner: the one homeland use of a port is fishing, late in the game, when the
 // nation is short of food and has no livestock or grain left to develop.
 if(fishPort&&affordable&&!isHuman(s,id)&&!s.civilians.some(c=>c.owner===id&&c.order?.job==='port')){
  const fished=new Set();
  for(const t of owned)if(t.port||t.id===n.capital)for(const key of fishSources(t,ix))fished.add(key);
  for(const t of owned){
   if(t.port||overseas.has(t.province)||!roots.has(t.id)||!canBuildPort(s,t,ix))continue;
   const fish=fishSources(t,ix).filter(key=>!fished.has(key)).length;
   if(fish>=2)choices.push({score:fish,port:t.id,riches:false,iron:0,cost:5,fish});
  }
 }
 if(ironCritical)for(let i=choices.length-1;i>=0;i--)if(choices[i].iron<4)choices.splice(i,1);
 choices.sort((a,b)=>Number(b.riches)-Number(a.riches)||b.iron-a.iron||(a.iron&&a.cost-b.cost)||b.score-a.score||String(a.port??a.root).localeCompare(String(b.port??b.root)));
 const c=choices[0];if(!c)return {order:ironCritical?null:tribalRoadOrder(s,id,u,ix)};
 if(c.port){
  const order=u.tile===c.port&&!affordable?null:{type:'civilian',unit:u.id,job:u.tile===c.port?'port':'move',tile:c.port};
  return {order,portReserve:c.riches?portGoods:null};
 }
 return {order:{type:'civilian',unit:u.id,job:u.tile===c.root?'road':'move',tile:u.tile===c.root?c.path[0]:c.root}};
}
