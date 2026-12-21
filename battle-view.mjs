import {regimentStats,regimentMoveAllowance} from './regiment-stats.mjs';
import {battleVisualEvent,playBattleEffect} from './battle-effects.mjs';
import {troopStrength,strengthDescription,strengthBar} from './battle-strength.mjs';
import {militaryPortrait,battleFormation,militaryName} from './military-art.mjs';
import {medalBadge} from './medal-badge.mjs';
import {battleSceneryMarkup} from './battle-scenery.mjs';
import {battleTerrainArt,battleWallArt,battleFortWalls} from './battle-art.mjs';
import {ARMY,NATIONS,nameOf} from './rules.mjs';
import {battleCommand,dangerTiles,openFieldPaths,canTargetRegiment,canBombardWall,battleSideCanAct,regimentCanAct} from './battle.mjs';
import {chooseBattleAction,autoBattleNation,autoDeployActions} from './battle-ai.mjs';
import {deploymentTiles,tacticalStepCost} from './battlefield.mjs';
import {wallSegment} from './fort.mjs';
import {regimentRange} from './emplaced.mjs';
import {battleResult} from './battle-result.mjs';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Dispositions describe the existing result; fleeing does not kill a regiment.
function outcomeText(army){
 const counts=[['remaining on field',army.survivors.filter(u=>u.disposition==='field').length],['in reserve',army.survivors.filter(u=>u.disposition==='reserve').length],['withdrew',army.survivors.filter(u=>u.disposition==='escaped').length],['killed',army.losses.filter(u=>u.disposition==='destroyed').length],['captured',army.losses.filter(u=>u.disposition==='surrendered').length]];
 return counts.filter(([,n])=>n).map(([label,n])=>n+' '+label).join(' · ')||'No mobile regiments';
}

// Campaign-independent component. Caller owns persistence and outcome handling.
export function mountBattle(root,{battle,player,onChange=()=>{},onFinish=()=>{},automated=false,nationColors={},nativeOwners=[],scenery=null,network=null,instant=null,instantOnOpen=false,provinceName='',startHealth=null}){
 let sending=false,resolving=false,instantStatus={requested:false,askedBy:[],waitingFor:[],resolved:false};
 let state=structuredClone(battle),selected=null,size=80,timer=null,disposed=false,finished=false,error='',terrainVisible=false,playing=false,effects=null,autoBattle=false,dangerVisible=true,dangerCache=null;
 const side=[state.attacker,state.defender].indexOf(player);
 if(side<0)throw Error('Player is not part of the battle');
 const enemy=side===0?state.defender:state.attacker;
 const unitName=unit=>militaryName(unit.type,nativeOwners.includes(unit.owner));
 selected=state.units.find(u=>u.side===side&&!u.emplaced&&u.tile!==null&&u.hp>0)?.id??null;
 root.classList.add('battle-view');
 // Keep these DOM nodes stable while quick AI steps repaint the battlefield.
 // Otherwise a pointer press could lose its button before the click is released.
 const autoControls=document.createElement('div');autoControls.className='battle-automation';
 autoControls.innerHTML='<button data-do="auto" aria-pressed="false" title="Let the AI command both armies quickly. Stop to resume your orders.">Auto battle</button><button data-do="retreat" title="All mobile regiments use their remaining movement to escape. Enemy fire still applies.">Flee all</button>'+(instant||network?.instant?'<button data-do="instant" title="The computer fights the rest of the battle for both armies with the normal rules and shows the result at once.">Instant result</button>':'');
 if(network)autoControls.querySelector('[data-do=auto]').title='Let the AI command your army. The other human keeps control of theirs.';
 const fast=()=>autoBattle||state.retreating?.[side];
 const editable=()=>!sending&&!resolving&&!instantStatus.resolved&&!autoBattle&&!playing&&!automated&&(state.phase==='deployment'?!state.ready[side]:state.phase==='combat'&&state.activeSide===side&&!state.retreating?.[side]);
 async function dispatch(action,nation=player){
  if(disposed||playing||sending)return;
  const previous=state;let visual=null;
  try{if(network){sending=true;render();state=structuredClone(await network.command(action));sending=false;}else state=battleCommand(state,nation,action);visual=fast()?null:battleVisualEvent(previous,state,action);error='';if(!network)onChange(structuredClone(state));
   if(state.phase==='combat'&&state.activeSide===side&&!regimentCanAct(state,state.units.find(u=>u.id===selected)))selected=state.units.find(u=>u.side===side&&regimentCanAct(state,u))?.id??selected;
  }
  catch(e){sending=false;if(network?.getState?.())state=structuredClone(network.getState());error=e.message;autoBattle=false;render();return;}
  animateChange(previous,visual);
 }
 function animateChange(previous,visual){
  effects?.abort();playing=false;
  if(visual?.length&&!document.hidden){
   playing=true;const controller=new AbortController();effects=controller;render(previous);
   playBattleEffect(root,visual,{signal:controller.signal,nativeOwners}).catch(e=>{error='Animation skipped; battle progress is saved.';console.error(e);}).finally(()=>{
    if(effects!==controller)return;playing=false;effects=null;if(disposed)return;render();schedule();
   });
  }else{render();schedule();}
 }
 function focus(tile){
  if(tile===null||tile===undefined)return;
  const viewport=root.querySelector('.battle-viewport'),x=(tile%state.width)*size+(Math.floor(tile/state.width)%2)*size/2,y=Math.floor(tile/state.width)*size*.86;
  const board=root.querySelector('.battle-board'),rect=board.getBoundingClientRect(),port=viewport.getBoundingClientRect();
  viewport.scrollTo({left:rect.left-port.left+viewport.scrollLeft+x-viewport.clientWidth/2+size/2,top:rect.top-port.top+viewport.scrollTop+y-viewport.clientHeight/2+size/2});
 }
 function schedule(){
  clearTimeout(timer);if(network)return;if(disposed||playing||resolving||state.phase==='finished')return;
  if(state.phase==='combat'&&!battleSideCanAct(state)){
   const active=state.activeSide===0?state.attacker:state.defender;
   timer=setTimeout(()=>dispatch({type:'endTurn'},active),80);return;
  }
  if(!automated&&!autoBattle&&(state.phase==='deployment'&&!state.ready[side]||state.phase==='combat'&&state.activeSide===side&&!state.retreating?.[side]))return;
  const nation=automated||autoBattle?autoBattleNation(state):state.phase==='combat'&&state.activeSide===side?player:enemy;
  const action=chooseBattleAction(state,nation);if(action)timer=setTimeout(()=>dispatch(action,nation),fast()?35:80);
 }
 // Solo instant result: the caller runs the battle AI headlessly for both
 // armies and returns the finished battle, shown without playback.
 function resolveInstantly(){
  if(resolving||disposed||state.phase==='finished')return;
  autoBattle=false;clearTimeout(timer);resolving=true;error='';
  if(effects){const running=effects;effects=null;playing=false;running.abort();}
  render();
  Promise.resolve().then(()=>instant(structuredClone(state))).then(next=>{if(!disposed)state=structuredClone(next);},e=>{error=e.message;}).finally(()=>{
   resolving=false;if(disposed)return;render();schedule();
  });
 }
 async function autoDeploy(){
  if(!editable()||state.phase!=='deployment')return;
  const {actions,state:next}=autoDeployActions(state,player);if(!actions.length)return;
  try{
   if(network){sending=true;render();for(const action of actions)state=structuredClone(await network.command(action));}
   else{state=next;onChange(structuredClone(state));}
   error='';
  }catch(e){if(network?.getState?.())state=structuredClone(network.getState());error=e.message;}
  sending=false;selected=state.units.find(u=>u.side===side&&u.tile!==null&&!u.emplaced)?.id??selected;render();
 }
 function provinceOutcome(b){
  const name=escape(provinceName||'the province');
  return b.winner===b.attacker?`${escape(nameOf(b.attacker))} captures ${name}.`:`${name} is held against ${escape(nameOf(b.attacker))}.`;
 }
 function strengthLost(nation,army){
  const before=startHealth?.[nation];if(!Number.isFinite(before))return '';
  const after=army.survivors.reduce((total,u)=>total+u.hp,0);
  return ` · Strength lost ${Math.max(0,before-after)} of ${before}`;
 }
 function render(display=state){
  const state=display;root.setAttribute('aria-busy',String(playing));
  const previous=root.querySelector('.battle-viewport'),scroll=previous?{left:previous.scrollLeft,top:previous.scrollTop}:null;
  const result=state.phase==='finished'?battleResult(state):null;
  const own=state.units.filter(u=>u.side===side),unit=state.units.find(u=>u.id===selected),mine=unit?.side===side;
  const reachable=unit&&mine&&editable()&&state.phase==='combat'?openFieldPaths(state,unit.id):new Map();
  const danger=dangerVisible&&!automated&&state.phase!=='finished'?(dangerCache?.state===state?dangerCache.tiles:(dangerCache={state,tiles:dangerTiles(state,side)}).tiles):new Set();
  const deploy=state.phase==='deployment'&&mine&&editable()&&!unit.emplaced?new Set(deploymentTiles(state,side)):new Set();
  const title=state.phase==='finished'?`${state.winner?nameOf(state.winner)+' wins':'Battle ended'}`:state.phase==='deployment'?'Deploy your army':`${nameOf(state.activeSide===0?state.attacker:state.defender)} · Round ${state.round}`;
  const canAct=editable()&&mine&&unit.tile!==null&&unit.state===0&&!unit.done&&state.phase==='combat';
  let tiles='';
  for(let tile=0;tile<state.cells.length;tile++){
   const x=tile%state.width,y=Math.floor(tile/state.width);if(x>=state.activeWidth||y===0)continue;
   const occupant=state.units.find(u=>u.tile===tile),isOwn=occupant?.side===side;
   const nationColor=nationColors[occupant?.owner]??NATIONS.find(n=>n[0]===occupant?.owner)?.[2]??'#b8a878';
   const safeColor=/^#[0-9a-f]{3,8}$/i.test(nationColor)?nationColor:'#b8a878';
   const canAttack=canAct&&unit.fireReady&&!(ARMY[unit.type].category===9&&unit.movedThisTurn)&&occupant&&!isOwn&&canTargetRegiment(state,unit,occupant);
   const segment=wallSegment(state,tile),wall=segment!==null,health=wall?state.fortification.segments[segment]:0;
   const gate=wall&&[5,7,9].includes(y),bombard=canAct&&canBombardWall(state,unit,tile);
   const fortLabel=wall?`${health?gate?'Defender gate':'Fort wall':'Breached wall'}, section health ${health}`:'';
   const terrain=state.cells[tile].terrain,cost=tacticalStepCost(unit??{type:'pikeman'},terrain);
   const terrainLabel=`${terrain===4?'Impassable':`Move ${cost/10}`}${[1,2].includes(terrain)?', cover for light infantry':''}`;
   const label=occupant?`${nameOf(occupant.owner)} ${unitName(occupant)}, ${strengthDescription(occupant)}`:`${fortLabel||'Ground'}${bombard?', bombard here':''}${deploy.has(tile)?', deploy here':reachable.has(tile)?', reachable':''}${danger.has(tile)?', in enemy reach':''}`;
   tiles+=`<button class="battle-tile terrain-${terrain} ${occupant?(isOwn?'friendly':'hostile'):''} ${occupant?.done?'spent':''} ${occupant?.hp<=33?'critical':occupant?.hp<=66?'wounded':''} ${occupant?.effective<=33&&occupant?.state===0?'wavering':''} ${occupant?.state===1?'broken':''} ${selected===occupant?.id?'selected':''} ${deploy.has(tile)||reachable.has(tile)?'reachable':''} ${canAttack||bombard?'target':''} ${wall?(health?'wall':'breach'):''} ${gate?'gate':''} ${danger.has(tile)?'danger':''}" data-tile="${tile}" aria-label="${escape(label+', '+terrainLabel)}" style="left:${x*size+(y%2)*size/2}px;top:${y*size*.86}px;width:${size}px;height:${size}px;--ground-tone:${(tile*17%7)/100};--nation-color:${safeColor};--facing:${occupant?.side===1?-1:1}"><svg class="battle-cell" viewBox="0 0 100 116" preserveAspectRatio="none" aria-hidden="true"><path d="M50 1 99 29 99 87 50 115 1 87 1 29Z"/></svg>${wall?(health&&[1,13].includes(y)?battleWallArt({health,gate:false,level:state.fortification.level,tower:true}):''):battleTerrainArt(terrain,tile)}${occupant?`${battleFormation(occupant.type,nativeOwners.includes(occupant.owner))}<span class="battle-pennant" aria-hidden="true"></span><span class="unit-caption">${escape(unitName(occupant).split(' ').map(s=>s.slice(0,2)).join('').slice(0,4))}</span>${strengthBar(occupant)}`:wall?`<span class="wall-label">${health?gate?'Gate':'Wall':'Breach'}</span><small>${health}</small>`:terrain===4?'×':terrain?`<small>${cost/10}${[1,2].includes(terrain)?' C':''}</small>`:''}</button>`;
  }
  const markup=`<header><strong>${escape(title)}</strong><span>${escape(nameOf(player))} · ${own.filter(u=>u.tile!==null&&!u.emplaced).length} deployed / ${state.limits[side]}</span></header>
   ${result?`<section class="battle-result" aria-label="Battle result">${state.outcomeReason==='timeLimit'?'<p>Time has run out. The defender holds the province.</p>':`<p class="battle-province">${provinceOutcome(state)}</p>`}${Object.entries(result.armies).map(([nation,army])=>`<p>${escape(nameOf(nation))}: ${outcomeText(army)}${strengthLost(nation,army)}</p>`).join('')}${result.fortBefore?`<p>Fort: level ${result.fortBefore} to ${result.fortAfter}${result.fortReduced?' (reduced)':' (unchanged)'}</p>`:''}</section>`:''}
   <div class="battle-tools"><button data-do="overview">Overview</button><button data-do="focus">Selected</button><button data-do="zoom">${size<48?'Local view':'Zoom out'}</button><button data-do="terrain" aria-pressed="${terrainVisible}">Terrain</button><button data-do="danger" aria-pressed="${dangerVisible}" title="Red squares are where an enemy regiment could attack next turn.">Danger</button>${playing?'<button data-do="skip">Skip animation</button>':''}</div><span class="battle-announcement" role="status" aria-live="polite"></span>
   <div class="battle-viewport" aria-label="Battlefield; drag to pan"><div class="battle-stage landscape-${['sand','tundra','marsh'].includes(scenery?.tone)?scenery.tone:'grass'} ${size<48?'overview-stage':'local-stage'}" style="--surround:${size*.9}px;width:${(state.activeWidth+2.3)*size}px">${battleSceneryMarkup(scenery,size)}<div class="battle-board ${size<48?'overview':'local'} ${terrainVisible?'show-terrain':''}" style="width:${(state.activeWidth+.5)*size}px;height:${state.height*size*.86+size}px">${battleFortWalls(state,size)}${tiles}</div></div></div>
   <div class="battle-command"><div class="battle-detail" aria-live="polite">${unit?`<strong>${escape(unitName(unit))} · ${escape(nameOf(unit.owner))}</strong><div class="battle-condition"><span class="strength-title">Troop strength</span>${strengthBar(unit,{labelled:true})}<div class="strength-legend">${Object.entries(troopStrength(unit)).map(([part,value])=>`<span data-strength-label="${part}">${part==='fighting'?'Fighting':part==='fleeing'?'Fleeing':'Casualties'} <b>${value}%</b></span>`).join('')}</div></div><p>${unit.state===1?'Broken':unit.escaped?'Escaped':unit.surrendered?'Surrendered':unit.state===3?'Destroyed':unit.tile===null?'Reserve':state.phase==='finished'?'On field':unit.done?'Done':`Move ${Number((unit.moveLeft??regimentMoveAllowance(unit)).toFixed(1))} · ${unit.fireReady?'Shot ready':'Fired'}`}</p><p class="battle-stats">Ranged ${regimentStats(unit).firepower} · Melee ${regimentStats(unit).melee} · Defence ${regimentStats(unit).defence} · Range ${regimentRange(unit)} · Move ${Number(regimentMoveAllowance(unit).toFixed(1))}${unit.experience?' · Experience '+unit.experience:''}${unit.emplaced?' · Emplaced (immobile)':''}</p>${!mine&&state.phase==='combat'&&own.some(u=>u.tile!==null&&u.state===0)?'<p class="battle-enemy-note">Enemy regiment. Tap one of your regiments to give orders again.</p>':''}`:'Select a regiment below, then tap a highlighted tile.'}</div>
   <div class="battle-roster" aria-label="Your regiments">${own.map(u=>`<button data-unit="${escape(u.id)}" aria-pressed="${u.id===selected}">${militaryPortrait(u.type,nativeOwners.includes(u.owner))}${escape(unitName(u))}${medalBadge(u.medals)}<small>${u.surrendered?'Surrendered':u.escaped?'Escaped':u.state===3?'Lost':u.tile===null?'Reserve':u.state===1?'Broken':u.done?'Done':u.hp+' health'}</small></button>`).join('')}</div>
   <div class="battle-actions"><div class="battle-manual-actions">${state.phase==='deployment'?`<button data-do="autoDeploy" ${!editable()||!own.some(u=>u.tile===null)||own.filter(u=>u.tile!==null&&!u.emplaced).length>=state.limits[side]?'disabled':''} title="Place your remaining regiments where the computer would. You can still move them, then press Ready and fight the battle yourself.">Auto deploy</button><button data-do="undeploy" ${!editable()||!mine||unit?.emplaced||unit?.tile===null?'disabled':''}>Undeploy</button><button data-do="ready" ${!editable()||!own.some(u=>u.tile!==null)?'disabled':''}>Ready</button>`:state.phase==='combat'?`<button data-do="done" ${!canAct?'disabled':''}>End unit turn</button><button data-do="rally" ${!canAct||unit.type!=='general'?'disabled':''}>Rally</button><button data-do="endTurn" ${!editable()?'disabled':''}>End army turn</button>`:''}</div></div>
   <p class="battle-hint">${state.phase==='finished'?'Battle complete.':resolving||instantStatus.resolved?'Resolving the battle instantly…':instantStatus.requested&&instantStatus.waitingFor.length?`Instant result requested. Waiting for ${escape(instantStatus.waitingFor.map(nameOf).join(', '))} to agree.`:instantStatus.askedBy.length?`${escape(instantStatus.askedBy.map(nameOf).join(', '))} asks to settle this battle with an instant result.`:autoBattle?(network?'Auto battle — AI commands your army. Stop to resume control.':'Auto battle — AI commands both armies at fast speed. Stop to resume control.'):playing?'Playing battle action…':terrainVisible?'Terrain: numbers are movement costs; C marks cover for light infantry. Green: fighting. Yellow: fleeing and rallyable. Red: casualties.':size<48?'Overview: tap a tile to zoom in.':editable()?'Drag to pan. Tap highlighted ground to move, outlined enemies to attack, or outlined walls to bombard. Terrain shows movement costs and cover.':state.retreating?.[side]?'Withdrawing to the exit. Enemy fire can still hit retreating troops.':'Opponent is taking its turn.'}</p><p class="battle-error" role="alert">${escape(error)}</p></div>`;
  // Preserve the automation row and all its ancestors during AI repaint. A
  // held mouse/touch click must still release on the original connected button.
  const command=root.querySelector('.battle-command');
  if(!command)root.innerHTML=markup;
  else{
   const template=document.createElement('template');template.innerHTML=markup;
   const next=template.content.querySelector('.battle-command');
   for(const selector of ['.battle-detail','.battle-roster','.battle-manual-actions','.battle-hint','.battle-error'])command.querySelector(selector).replaceWith(next.querySelector(selector));
   next.remove();for(const child of [...root.children])if(child!==command)child.remove();root.insertBefore(template.content,command);
  }
  // Instant result is offered from deployment onwards; Auto battle and Flee
  // all keep their combat-only behaviour.
  const instantButton=autoControls.querySelector('[data-do=instant]');
  autoControls.hidden=automated||state.phase!=='combat'&&!(instantButton&&state.phase==='deployment');
  if(!autoControls.hidden){
   const toggle=autoControls.querySelector('[data-do=auto]'),flee=autoControls.querySelector('[data-do=retreat]');
   toggle.hidden=flee.hidden=state.phase!=='combat';
   if(state.phase==='combat'){
    toggle.textContent=autoBattle?'Stop auto battle':'Auto battle';toggle.setAttribute('aria-pressed',String(autoBattle));toggle.disabled=!!state.retreating?.[side];
    flee.textContent=state.retreating?.[side]?'Fleeing…':'Flee all';flee.disabled=playing||state.activeSide!==side||!!state.retreating?.[side];
   }
   if(instantButton){
    instantButton.textContent=resolving||instantStatus.resolved?'Resolving…':network?(instantStatus.requested?'Cancel instant request':instantStatus.askedBy.length?'Agree to instant result':'Instant result'):'Instant result';
    instantButton.disabled=resolving||instantStatus.resolved;
    if(network)instantButton.setAttribute('aria-pressed',String(instantStatus.requested));
   }
   if(!autoControls.isConnected)root.querySelector('.battle-actions').append(autoControls);
  }
  if(scroll)Object.assign(root.querySelector('.battle-viewport'),{scrollLeft:scroll.left,scrollTop:scroll.top});
  if(!playing&&state.phase==='finished'&&!finished){finished=true;onFinish(structuredClone(state));}
 }
 function click(event){
  const button=event.target.closest('button');if(!button||!root.contains(button)||button.disabled)return;
  if(button.dataset.do==='auto'){
   if(network){network.auto(!autoBattle).catch(e=>{error=e.message;render();});return;}
   autoBattle=!autoBattle;clearTimeout(timer);
   if(playing){effects?.abort();button.textContent=autoBattle?'Stop auto battle':'Auto battle';button.setAttribute('aria-pressed',String(autoBattle));}
   else{render();schedule();}return;
  }
  if(button.dataset.do==='instant'){
   if(network){network.instant(!instantStatus.requested).catch(e=>{error=e.message;render();});return;}
   resolveInstantly();return;
  }
  if(button.dataset.do==='retreat'){autoBattle=false;dispatch({type:'retreat'});return;}
  if(playing){if(button.dataset.do==='skip')effects?.abort();return;}
  if(button.dataset.unit){selected=button.dataset.unit;render();focus(state.units.find(u=>u.id===selected).tile);return;}
  if(button.dataset.tile){
   const tile=Number(button.dataset.tile),target=state.units.find(u=>u.tile===tile),unit=state.units.find(u=>u.id===selected);
   if(size<48){size=80;render();focus(tile);return;}
   if(target?.side===side){selected=target.id;render();return;}
   if(unit?.side===side&&editable()){
    // Paddy, 21 December 2026: "In battle we should be able to see the stats of units by
    // clicking on them." An enemy this regiment can strike is attacked as before; any
    // other enemy is selected so its stats show in the panel.
    const strikes=target&&state.phase==='combat'&&unit.tile!==null&&unit.state===0&&!unit.done&&unit.fireReady&&!(ARMY[unit.type].category===9&&unit.movedThisTurn)&&canTargetRegiment(state,unit,target);
    if(target&&!strikes){selected=target.id;render();}
    else if(state.phase==='deployment')dispatch({type:'deploy',unit:unit.id,tile});
    else if(target){
     const action={type:'attack',unit:unit.id,target:target.id};
     dispatch(action);
    }
    else if(canBombardWall(state,unit,tile))dispatch({type:'bombard',unit:unit.id,tile});
    else dispatch({type:'move',unit:unit.id,tile});
   }else if(target){selected=target.id;render();}
   return;
  }
  const action=button.dataset.do;
  if(action==='autoDeploy'){autoDeploy();return;}
  if(action==='danger'){dangerVisible=!dangerVisible;render();return;}
  if(action==='terrain'){terrainVisible=!terrainVisible;render();return;}
  if(action==='zoom'||action==='overview'){
   const viewport=root.querySelector('.battle-viewport');
   const fitted=Math.max(8,Math.min(47,Math.floor((viewport.clientWidth-12)/(state.activeWidth+2.3)),Math.floor((viewport.clientHeight-12)/(state.height*.86+2.8))));
   size=action==='overview'?fitted:size<48?80:fitted;render();focus(state.units.find(u=>u.id===selected)?.tile??state.width*8+Math.floor(state.activeWidth/2));return;
  }
  if(action==='focus'){size=80;render();focus(state.units.find(u=>u.id===selected)?.tile);return;}
  if(['ready','endTurn','retreat'].includes(action))dispatch({type:action});
  else if(['done','rally','undeploy'].includes(action))dispatch({type:action,unit:selected});
 }
 root.addEventListener('click',click);render();focus(state.units.find(u=>u.id===selected)?.tile??(state.width*8+(side===0?4:state.activeWidth-4)));schedule();
 // Automatic battles setting: settle the battle as soon as it opens.
 if(instantOnOpen&&instant&&!automated&&state.phase!=='finished')resolveInstantly();
 return {getState:()=>structuredClone(state),update(next,{auto=false,instant:status=null}={}){
  if(!network||disposed||sending)return;
  const nextStatus={requested:false,askedBy:[],waitingFor:[],resolved:false,...status};
  if(JSON.stringify(next)===JSON.stringify(state)&&auto===autoBattle&&JSON.stringify(nextStatus)===JSON.stringify(instantStatus))return;
  const previous=state;state=structuredClone(next);autoBattle=auto;instantStatus=nextStatus;
  animateChange(previous,fast()||instantStatus.resolved?null:battleVisualEvent(previous,state,{type:'network'}));
 },destroy(){disposed=true;effects?.abort();clearTimeout(timer);root.removeEventListener('click',click);root.replaceChildren();root.classList.remove('battle-view');root.removeAttribute('aria-busy');}};
}
