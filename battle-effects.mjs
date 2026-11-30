import {ARMY} from './rules.mjs';
import {battleFormation,militaryName} from './military-art.mjs';

export function healthBand(hp){return hp>66?'healthy':hp>33?'wounded':'critical';}
export function battleMotion(type){
 const category=ARMY[type]?.category??0;
 return {travel:category>=8?'haul':category>=4?'trot':'march',shot:category>=8?'cannon':type==='bowman'?'arrow':'volley'};
}
// Playback follows committed log entries, including counterattack/opportunity fire.
// It never calculates damage, runs RNG or infers melee from weapon appearance.
export function battleVisualEvent(before,after,action){
 const units=new Map(before.units.map(u=>[u.id,u])),events=[],fallen=new Set();
 const positions=new Map(before.units.map(u=>[u.id,u.tile])),health=new Map(before.units.map(u=>[u.id,u.hp]));
 for(const log of after.log.slice(before.log.length)){
  const unit=units.get(log.unit);if(!unit)continue;
  if(log.kind==='move'){
   const last=events.at(-1),path=log.path??[log.from,log.to];
   if(last?.kind==='move'&&last.unit.id===unit.id&&last.to===log.from){last.path.push(...path.slice(1));last.to=log.to;}
   else events.push({kind:'move',unit,from:log.from,to:log.to,path:[...path]});
   positions.set(unit.id,log.to);
  }else if(log.kind==='attack'){
   const target=units.get(log.target);
   const to=log.to??positions.get(target?.id);
   events.push({kind:log.melee?'melee':battleMotion(unit.type).shot,unit,target,from:log.from??positions.get(unit.id),to,loss:log.physicalLoss??0,moraleLoss:log.effectiveLoss??0,counter:!!log.counter});
   if(target){health.set(target.id,Math.max(0,health.get(target.id)-(log.physicalLoss??0)));
    if(health.get(target.id)===0&&!fallen.has(target.id)){events.push({kind:'fallen',unit:target,from:to,to});fallen.add(target.id);}
   }
  }else if(log.kind==='opportunity'){
   const shot=events.findLast(e=>e.unit.id===log.unit&&e.target?.id===log.target);if(shot)shot.opportunity=true;
  }else if(log.kind==='wallDamage'&&action.type==='bombard')events.push({kind:'cannon',unit,from:unit.tile,to:log.tile});
  else if(log.kind==='surrendered')events.push({kind:'surrender',unit,from:log.at??log.from,to:log.at??log.from});
  else if(log.kind==='escaped'){const at=log.at??positions.get(unit.id)??log.from;events.push({kind:'escape',unit,from:at,to:at});}
 }
 for(const next of after.units){const old=units.get(next.id);
  if(old?.tile!=null&&next.state===3&&old.state!==3&&!next.surrendered&&!fallen.has(next.id))events.push({kind:'fallen',unit:old,from:positions.get(next.id),to:positions.get(next.id)});
 }
 return events;
}
// Presentation owns its clock; persistence has already committed. Abort, hidden
// tabs and a watchdog always release the caller's input/AI playback gate.
export async function playBattleEffect(root,events,{signal,nativeOwners=[]}={}){
 if(!events?.length||document.hidden||signal?.aborted)return;
 const board=root.querySelector('.battle-board');if(!board)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const animations=new Set(),nodes=new Set(),hidden=new Map(),actors=new Map(),tasks=new Set();let stopped=false;
 const stop=()=>{stopped=true;for(const a of animations)a.cancel();for(const finish of tasks)finish();};
 const visibility=()=>{if(document.hidden)stop();};
 signal?.addEventListener('abort',stop,{once:true});document.addEventListener('visibilitychange',visibility);
 const watchdog=setTimeout(stop,Math.min(60000,2000+events.length*2000));
 const cell=tile=>board.querySelector(`[data-tile="${tile}"]`);
 function point(tile){const el=cell(tile);return el?{x:el.offsetLeft,y:el.offsetTop,size:el.offsetWidth}:null;}
 function node(className,parent=board){const el=document.createElement('span');el.className=className;el.setAttribute('aria-hidden','true');parent.append(el);nodes.add(el);return el;}
 function wait(ms){return new Promise(resolve=>{let timer;const finish=()=>{clearTimeout(timer);tasks.delete(finish);resolve();};tasks.add(finish);timer=setTimeout(finish,ms);if(stopped)finish();});}
 async function animate(el,frames,options){
  if(!el||stopped)return;const a=el.animate(frames,{fill:'both',...options});animations.add(a);
  await Promise.race([a.finished.catch(()=>{}),wait((options.duration??0)+(options.delay??0)+100)]);
  animations.delete(a);a.cancel();
 }
 function actor(unit,tile){
  if(actors.has(unit.id))return actors.get(unit.id);
  const p=point(tile);if(!p)return null;
  const el=node('battle-tile battle-actor');el.dataset.actor=unit.id;el.dataset.motion=battleMotion(unit.type).travel;
  el.classList.toggle('wounded',unit.hp<=66&&unit.hp>33);el.classList.toggle('critical',unit.hp<=33);el.classList.toggle('broken',unit.state===1);el.classList.toggle('wavering',unit.effective<=33&&unit.state===0);
  Object.assign(el.style,{left:p.x+'px',top:p.y+'px',width:p.size+'px',height:p.size+'px'});
  el.innerHTML=battleFormation(unit.type,nativeOwners.includes(unit.owner))+`<span class="battle-pennant"></span><i class="battle-health ${healthBand(unit.hp)}" style="--health:${unit.hp}%"></i><i class="battle-morale" style="--morale:${unit.effective}%"></i>`;
  el.style.setProperty('--nation-color',cell(unit.tile)?.style.getPropertyValue('--nation-color')||'#c9b785');
  el.style.setProperty('--facing',unit.side===1?-1:1);el.hp=unit.hp;el.morale=unit.effective;
  for(const child of cell(unit.tile)?.querySelectorAll('.battle-formation,.battle-pennant,.unit-caption,.battle-health,.battle-morale')??[]){hidden.set(child,child.style.visibility);child.style.visibility='hidden';}
  actors.set(unit.id,el);return el;
 }
 function centre(tile){const p=point(tile);return p&&{x:p.x+p.size*.5,y:p.y+p.size*.42,size:p.size};}
 function flashAt(p,kind){const el=node('battle-'+kind);Object.assign(el.style,{left:p.x+'px',top:p.y+'px'});return el;}
 async function impact(event){
  const p=centre(event.to);if(!p)return;
  const el=flashAt(p,'impact '+(event.kind==='melee'?'steel-impact':'dust-impact'));
  const hit=animate(el,[{opacity:0,transform:'translate(-50%,-50%) scale(.35)'},{opacity:.9,offset:.18},{opacity:0,transform:'translate(-50%,-50%) scale(1.3)'}],{duration:380});
  if(event.loss>0){const label=flashAt(p,'loss');label.textContent='−'+event.loss;
   void animate(label,[{opacity:1,transform:'translate(-50%,0)'},{opacity:0,transform:'translate(-50%,-28px)'}],{duration:650}).then(()=>label.remove());
  }
  const target=event.target&&actor(event.target,event.to);
  if(target){target.hp=Math.max(0,target.hp-(event.loss??0));const bar=target.querySelector('.battle-health');bar.style.setProperty('--health',target.hp+'%');bar.className='battle-health '+healthBand(target.hp);target.classList.toggle('wounded',target.hp<=66&&target.hp>33);target.classList.toggle('critical',target.hp<=33);
   target.morale=Math.max(0,target.morale-(event.moraleLoss??0));target.querySelector('.battle-morale')?.style.setProperty('--morale',target.morale+'%');target.classList.toggle('wavering',target.morale<=33);
   target.classList.add('is-hit');void wait(300).then(()=>target.classList.remove('is-hit'));
  }
  await hit;el.remove();
 }
 async function move(event){
  const el=actor(event.unit,event.from),origin=point(event.from);if(!el||!origin)return;
  const path=event.path.map(point).filter(Boolean),duration=Math.min(1500,Math.max(320,(path.length-1)*(el.dataset.motion==='trot'?185:250)));
  el.style.setProperty('--facing',path.at(-1).x<origin.x?-1:1);el.classList.add('is-travelling');
  await animate(el,path.map(p=>({transform:`translate(${p.x-origin.x}px,${p.y-origin.y}px)`})),{duration,easing:'linear'});
  const destination=path.at(-1);Object.assign(el.style,{left:destination.x+'px',top:destination.y+'px'});el.classList.remove('is-travelling');
 }
 function reactionNotice(event){
  const a=centre(event.from);if(!a||!event.opportunity&&!event.counter)return null;
  const label=flashAt({x:a.x,y:a.y-a.size*.55},'reaction-label');label.textContent=event.opportunity?'Opportunity fire':'Counterattack';
  const announcement=root.querySelector('.battle-announcement');if(announcement)announcement.textContent=label.textContent+' by '+militaryName(event.unit.type,nativeOwners.includes(event.unit.owner));return label;
 }
 async function strike(event){
  const el=actor(event.unit,event.from),a=centre(event.from),b=centre(event.to);if(!el||!a||!b)return;
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)||1,angle=Math.atan2(dy,dx)*180/Math.PI;
  el.style.setProperty('--facing',dx<0?-1:1);if(event.target)actor(event.target,event.to);
  const formation=el.querySelector('.battle-formation');
  const notice=reactionNotice(event);if(notice)void animate(notice,[{opacity:1},{opacity:1,offset:.8},{opacity:0}],{duration:1100}).then(()=>notice.remove());
  if(event.kind==='melee'){
   const reach=Math.min(a.size*.47,length*.5),x=dx/length*reach,y=dy/length*reach;el.classList.add('is-striking');
   const lunge=animate(formation,[{transform:'translate(0,0)'},{transform:`translate(${-x*.18}px,${-y*.18}px)`,offset:.2},{transform:`translate(${x}px,${y}px)`,offset:.48},{transform:`translate(${x*.8}px,${y*.8}px)`,offset:.68},{transform:'translate(0,0)'}],{duration:660,easing:'ease-in-out'});
   await wait(300);const slash=flashAt({x:b.x-dx/length*a.size*.25,y:b.y-dy/length*a.size*.25},'melee-sweep');
   await Promise.all([lunge,animate(slash,[{opacity:0,transform:`translate(-50%,-50%) rotate(${angle-50}deg)`},{opacity:.95,offset:.4},{opacity:0,transform:`translate(-50%,-50%) rotate(${angle+35}deg)`}],{duration:300}),impact(event)]);slash.remove();el.classList.remove('is-striking');return;
  }
  const cannon=event.kind==='cannon',arrow=event.kind==='arrow';el.classList.add(arrow?'is-drawing':'is-aiming');
  await wait(150);if(stopped)return;el.classList.remove('is-aiming');if(!arrow)el.classList.add('is-firing');
  const recoil=animate(formation,[{transform:'translate(0,0)'},{transform:`translate(${-dx/length*(cannon?7:3)}px,${-dy/length*(cannon?7:3)}px)`,offset:.22},{transform:'translate(0,0)'}],{duration:cannon?720:480});
  const projectiles=[];
  for(let i=0;i<(cannon?1:3);i++){
   const offset=(i-1)*4,start={x:a.x-dy/length*offset,y:a.y+dx/length*offset};
   if(!arrow){const muzzle={x:start.x+dx/length*14,y:start.y+dy/length*14},smoke=flashAt(muzzle,cannon?'cannon-smoke':'musket-smoke');
    void animate(smoke,[{opacity:0,transform:'translate(-50%,-50%) scale(.2)'},{opacity:.8,offset:.16},{opacity:0,transform:'translate(-25%,-100%) scale(1.8)'}],{duration:cannon?800:520,delay:i*55}).then(()=>smoke.remove());
    const flare=flashAt(muzzle,'muzzle-flash');void animate(flare,[{opacity:1},{opacity:0}],{duration:160,delay:i*55}).then(()=>flare.remove());
   }
   const projectile=flashAt(start,'projectile '+event.kind),arc=arrow?Math.min(35,length*.13):cannon?12:0;
   projectiles.push(animate(projectile,[{transform:`translate(0,0) rotate(${angle}deg)`,opacity:1},{transform:`translate(${dx*.5}px,${dy*.5-arc}px) rotate(${angle}deg)`,offset:.5,opacity:1},{transform:`translate(${dx}px,${dy}px) rotate(${angle}deg)`,opacity:.2}],{duration:arrow?410:cannon?350:180,delay:120+i*55}).then(()=>projectile.remove()));
  }
  await Promise.all(projectiles);el.classList.remove('is-drawing','is-firing');el.classList.add('is-reloading');
  await Promise.all([impact(event),recoil,wait(300)]);el.classList.remove('is-reloading');
 }
 try{
  for(const event of events){
   if(stopped)break;
   const viewport=root.querySelector('.battle-viewport'),p=centre(event.to);
   const rect=board.getBoundingClientRect(),port=viewport?.getBoundingClientRect(),ox=port?rect.left-port.left+viewport.scrollLeft:0,oy=port?rect.top-port.top+viewport.scrollTop:0;
   if(viewport&&p&&(p.x+ox<viewport.scrollLeft+40||p.x+ox>viewport.scrollLeft+viewport.clientWidth-40||p.y+oy<viewport.scrollTop+40||p.y+oy>viewport.scrollTop+viewport.clientHeight-40)){
    viewport.scrollTo({left:p.x+ox-viewport.clientWidth/2,top:p.y+oy-viewport.clientHeight/2});
   }
   if(event.kind==='surrender'){
    const el=actor(event.unit,event.from);if(!el)continue;el.classList.add('is-surrendering');el.querySelector('.battle-health')?.remove();el.querySelector('.battle-morale')?.remove();
    const p=centre(event.from),flag=flashAt(p,'surrender-flag');
    const announcement=root.querySelector('.battle-announcement');if(announcement)announcement.textContent=militaryName(event.unit.type,nativeOwners.includes(event.unit.owner))+' surrendered';
    if(reduced)await wait(850);else await animate(el,[{opacity:1},{opacity:.35,offset:.25},{opacity:1,offset:.5},{opacity:.45,offset:.75},{opacity:0}],{duration:1100});
    el.remove();flag.remove();
   }else if(reduced){const notice=reactionNotice(event);if(notice){await wait(700);notice.remove();}continue;}
   else if(event.kind==='move')await move(event);
   else if(['fallen','escape'].includes(event.kind)){const el=actor(event.unit,event.from);if(el){await animate(el,[{opacity:1},{opacity:0}],{duration:330});el.remove();}}
   else await strike(event);
  }
 }finally{
  stop();clearTimeout(watchdog);for(const el of nodes)el.remove();for(const [el,value] of hidden)el.style.visibility=value;
  signal?.removeEventListener('abort',stop);document.removeEventListener('visibilitychange',visibility);
 }
}
