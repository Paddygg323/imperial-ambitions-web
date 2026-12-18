import {NATIONS,nameOf} from './rules.mjs';
import {mountBattle} from './battle-view.mjs';
import {battleMode} from './battle-preference.mjs';
import {goodsPortrait} from './industry-art.mjs';
import {BALANCES,TECHS,RESOURCES,MAX_CUSTOM_CASH,startingBalance,playerHandicapText} from './player-handicaps.mjs';
const SLOT='imperial-ambitions-online-v1',SERVER_SLOT='imperial-ambitions-online-server';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hex=bytes=>[...crypto.getRandomValues(new Uint8Array(bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
const code=()=>[...crypto.getRandomValues(new Uint8Array(10))].map(n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join('');
const captions={lobby:'Gather your players',planning:'Planning orders',diplomacy:'Diplomatic decisions',battles:'Battles',trade:'Trade decisions',finished:'Campaign finished'};
export function createMultiplayer({onView,onLeave,onBusy,onOrder,error:showError}){
 const params=new URLSearchParams(location.search),PUBLIC_ROOT='https://imperial-ambitions-playtest-paddy.paddygarrettb.chatgpt.site';
 const DEFAULT=params.has('native')?PUBLIC_ROOT+'/api/multiplayer/v1':'/api/multiplayer/v1';
 // Paddy, 18 December 2026: rooms can be hosted on the owner's own computer through a
 // Cloudflare tunnel. An invite link carries ?server=<tunnel address>; only tunnel or
 // local addresses are accepted, and ?server=public returns to the public server.
 const hostedServer=value=>{try{const u=new URL(value);return (u.protocol==='https:'&&/^[a-z0-9-]+\.trycloudflare\.com$/.test(u.hostname)||u.protocol==='http:'&&/^(127\.0\.0\.1|localhost)$/.test(u.hostname))&&u.pathname==='/'&&!u.search?u.origin+'/api/multiplayer/v1':null;}catch{return null;}};
 const linked=params.get('server')==='public'?'':hostedServer(params.get('server')??'');
 if(linked==='')localStorage.removeItem(SERVER_SLOT);else if(linked)localStorage.setItem(SERVER_SLOT,linked);
 const chosenServer=()=>hostedServer((localStorage.getItem(SERVER_SLOT)??'').replace(/api\/multiplayer\/v1$/,''))??DEFAULT;
 const serverHost=server=>server===DEFAULT?'':new URL(server).host;
 let saved;try{saved=JSON.parse(localStorage.getItem(SLOT));}catch{}
 // A new tunnel address replaces the old one for a seat already on the host's computer.
 if(linked&&saved?.server&&saved.server!==DEFAULT){saved.server=linked;localStorage.setItem(SLOT,JSON.stringify(saved));}
 const endpoint=()=>credentials?.server??DEFAULT;
 let credentials=saved,view=null,busy=false,online=true,timer=null,battle=null,battleId=null,lobbyOpen=false,visibleKey='',error='';
 const overlay=document.createElement('dialog');overlay.className='multiplayer-screen';overlay.setAttribute('aria-label','Multiplayer campaign');document.body.append(overlay);
 const strip=document.createElement('aside');strip.className='multiplayer-status';strip.hidden=true;document.body.append(strip);
 const save=()=>localStorage.setItem(SLOT,JSON.stringify(credentials));
 const setBusy=value=>{busy=value;onBusy(value);strip.dataset.busy=String(value);overlay.dataset.busy=String(value);};
 async function fetchRoom(method='',suffix='',body=null,after=false){
  const response=await fetch(`${endpoint()}/rooms/${credentials.code}${suffix}${after?'?after='+view.revision:''}`,{method:method||'GET',headers:{Authorization:'Bearer '+credentials.token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',signal:AbortSignal.timeout(25000)});
  if(response.status===204)return null;
  const data=await response.json();if(!response.ok){const e=Error(data.error||'Could not reach the campaign');e.rejected=response.status>=400&&response.status<500;e.status=response.status;throw e;}return data;
 }
 function apply(next){
  if(!next||view&&next.revision<view.revision)return;
  const changed=!view||next.revision!==view.revision,previous=view;
  view=next;online=true;error='';
  if(changed)onView(view,{first:!previous||!previous.game&&!!view.game,turnChanged:previous&&previous.turn!==view.turn});
  paint();
 }
 function fail(e){online=false;error=e.message;showError(error);paint();}
 async function send(action){
  if(busy)throw Error('Wait for your last order to be saved.');
  if(!view)throw Error('Reconnect to the campaign first.');
  if(credentials.pending)throw Error('Reconnect to confirm your last order first.');
  const envelope={sequence:view.sequence+1,requestId:crypto.randomUUID?.()??hex(16),turn:view.turn,action};credentials.pending=envelope;save();setBusy(true);
  try{
   const next=await fetchRoom('POST','',envelope);delete credentials.pending;save();apply(next);return next;
  }catch(e){
   if(e.rejected){delete credentials.pending;save();try{apply(await fetchRoom());}catch{}error=e.message;showError(error);paint();}
   else fail(e);
   throw e;
  }
  finally{setBusy(false);paint();}
 }
 async function reconnect(){
  if(!credentials||busy)return;setBusy(true);
  try{
   let next;
   if(credentials.join){const attempt=credentials.join;next=await fetchRoom(attempt.create?'PUT':'POST',attempt.create?'':'/join',attempt.body);delete credentials.join;save();}
   else next=await fetchRoom();
   apply(next);
   if(credentials.pending){const confirmed=await fetchRoom('POST','',credentials.pending);delete credentials.pending;save();apply(confirmed);}
  }catch(e){if(e.rejected&&credentials.pending){delete credentials.pending;save();}if(!view)lobbyOpen=true;fail(e);}
  finally{setBusy(false);paint();schedule();}
 }
 function schedule(){clearTimeout(timer);if(credentials&&view)timer=setTimeout(poll,1800);}
 async function poll(){
  try{if(!busy&&credentials&&view){if(credentials.pending)await reconnect();else apply(await fetchRoom(view.phase==='battles'?'POST':'',view.phase==='battles'?'/tick':'',view.phase==='battles'?{}:null,true));}}
  catch(e){online=false;error='Connection interrupted. Your saved orders are safe; reconnecting…';paint();}
  finally{schedule();}
 }
 const button=(label,act,attrs='')=>`<button type="button" data-online="${act}" ${attrs}>${label}</button>`;
 // Family Hotseat handicaps: the host sets each player's row in the lobby;
 // everyone sees every row, and the values are fixed once the campaign starts.
 const option=(o,selected)=>`<option value="${o.id}"${o.id===selected?' selected':''}${o.available===false?' disabled':''}>${esc(o.label)}${o.cash?' · $'+o.cash.toLocaleString('en-GB'):''}${o.percent?' · +'+o.percent+'%':''}${o.count>0?' · '+o.count+' early discoveries':''}${o.available===false?' (not yet available)':''}</option>`;
 function handicapForm(p){
  const h=p.handicap,id=esc(p.nation);
  return `<fieldset class="multiplayer-handicap" data-handicap="${id}"><legend>Handicap for ${esc(p.name)}</legend>
   <label>Starting balance<select name="balance">${BALANCES.map(o=>option(o,h.balance)).join('')}</select></label>
   ${h.balance==='custom'?`<label>Exact cash ($0–$${MAX_CUSTOM_CASH.toLocaleString('en-GB')})<input name="cash" type="number" min="0" max="${MAX_CUSTOM_CASH}" step="1" inputmode="numeric" value="${h.cash}"></label>`:''}
   <label>Starting tech<select name="tech">${TECHS.map(o=>option(o,h.tech)).join('')}</select></label>
   <label>Resources<select name="resources">${RESOURCES.map(o=>option(o,h.resources)).join('')}</select></label></fieldset>`;
 }
 function inviteLink(){
  const host=serverHost(endpoint());if(!host)return '';
  const link=`${location.origin}${location.pathname}?server=${encodeURIComponent(new URL(endpoint()).origin+'/')}&room=${view.code}`;
  return `<p class="multiplayer-handicap-note">This room runs on the host’s computer (${esc(host)}). Send players this invite link:</p><input class="multiplayer-invite" readonly value="${esc(link)}" onfocus="this.select()">`;
 }
 function statusList(){
  const editing=view.phase==='lobby'&&view.host===view.nation&&online&&!credentials?.pending;
  return `<ul class="multiplayer-players">${view.players.map(p=>`<li><i style="background:${NATIONS.find(n=>n[0]===p.nation)?.[2]}"></i><strong>${esc(p.name)}</strong><span>${nameOf(p.nation)}</span><small>${!p.alive?'Eliminated':p.resigned?'Computer (resigned)':view.phase==='lobby'?(p.nation===view.host?'Host':'Joined'):view.phase==='planning'?(p.ready?'Orders submitted':'Planning'):(p.nation===view.nation?'You':'Connected to campaign')}</small>${p.handicap&&['lobby','planning'].includes(view.phase)?(editing?handicapForm(p):`<p class="multiplayer-handicap-text">Handicap: ${esc(playerHandicapText(p.handicap))}</p>`):''}</li>`).join('')}</ul>`;
 }
 let handicapFocus=null;
 async function changeHandicap(e){
  const set=e.target.closest('[data-handicap]');if(!set||busy||!view||view.phase!=='lobby')return;
  const p=view.players.find(q=>q.nation===set.dataset.handicap),field=n=>set.querySelector(`[name="${n}"]`)?.value;
  if(!p)return;
  const balance=field('balance'),settings={balance,tech:field('tech'),resources:field('resources')};
  if(balance==='custom'){
   const typed=field('cash'),cash=typed===undefined?startingBalance(p.handicap):Number(typed);
   if(typed===''||!Number.isSafeInteger(cash)||cash<0||cash>MAX_CUSTOM_CASH){error='Exact cash must be a whole amount from $0 to $1,000,000.';showError(error);visibleKey='';paint();return;}
   settings.cash=cash;
  }
  try{await send({type:'handicap',nation:p.nation,settings});}catch{}
 }
 let autoInstantBattle=null;
 function destroyBattle(){battle?.destroy();battle=null;battleId=null;}
 function paint(){
  document.body.classList.toggle('online-game',!!view);
  const me=view?.players.find(p=>p.nation===view.nation),waiting=view&&(view.phase!=='planning'||me.ready||me.resigned||!me.alive||!online||credentials?.pending);
  strip.hidden=!view;strip.innerHTML=view?`<span><b>${esc(me.name)} · ${nameOf(view.nation)}</b> <small>Room ${view.code} · ${captions[view.phase]}${busy?' · Saving…':online?' · Saved online':' · Offline'}</small></span>${button('Room','room')}`:'';
  if(!waiting&&!lobbyOpen){if(overlay.open)overlay.close();destroyBattle();visibleKey='';return;}
  if(!overlay.open)overlay.showModal();
  if(view?.battle&&view.phase==='battles'&&online&&!lobbyOpen){
   const j=view.battle;
   if(battleId!==j.id){
    destroyBattle();overlay.innerHTML='<section class="multiplayer-battle"></section><footer class="multiplayer-battle-footer"></footer>';
    battleId=j.id;battle=mountBattle(overlay.querySelector('section'),{battle:j.state,player:view.nation,provinceName:j.provinceName,startHealth:j.startHealth,scenery:j.scenery,nativeOwners:j.nativeOwners,nationColors:j.nationColors,
     network:{getState:()=>view.battle?.state,command:async order=>{const v=await send({type:'battle',id:j.id,version:view.battle.version,order});return v.battle?.state??view.battle.state;},auto:enabled=>send({type:'battleAuto',id:j.id,enabled}),
     // Offered only when the room server reports instant-result support.
     ...(j.instant?{instant:enabled=>send({type:'battleInstant',id:j.id,enabled})}:{})},onFinish:()=>{}});
   }
   battle.update(j.state,{auto:j.auto,instant:j.instant});
   // Automatic battles setting: ask once per battle, when this seat is idle.
   // The other human must still agree before the server resolves it.
   if(battleMode()==='automatic'&&j.instant&&!busy&&!j.applied&&!j.instant.requested&&!j.instant.resolved&&autoInstantBattle!==view.turn+':'+j.id){
    autoInstantBattle=view.turn+':'+j.id;setTimeout(()=>send({type:'battleInstant',id:j.id,enabled:true}).catch(e=>{if(!e.rejected)autoInstantBattle=null;}),0);
   }
   overlay.querySelector('footer').innerHTML=`<span>Shared battle · ${nameOf(view.nation)} · ${busy?'Saving…':'Saved online'}</span>${j.applied?button('Continue','battleDone'):''}${button('Room','room')}`;return;
  }
  destroyBattle();
  // Avoid destroying focused form inputs while polling an unchanged lobby.
  const key=JSON.stringify([view?.revision,lobbyOpen,online,error,busy,confirmHandOver]);if(key===visibleKey)return;visibleKey=key;
  const header=`<header><p>Imperial Ambitions</p><h1>${view?captions[view.phase]:'Play together'}</h1>${view?`<p class="multiplayer-code">Room <strong>${view.code}</strong></p>`:''}</header>`;
  let body='';
  if(!view){
   body=`<p>2–6 players. Plan together, then resolve diplomacy, battles and trade. Unclaimed nations are controlled by the computer.</p>${serverHost(chosenServer())?`<p class="multiplayer-handicap-note">Rooms here run on the host’s computer (${esc(serverHost(chosenServer()))}), from your invite link.</p>`:''}<p class="multiplayer-privacy">Online rooms store your chosen name, nation and orders on the server. Your solo campaign stays on this device.</p><form id="onlineForm"><label>Your name<input name="name" maxlength="24" required autocomplete="nickname"></label><label>Your nation<select name="nation">${NATIONS.map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></label><label>Room code (to join)<input name="code" maxlength="10" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${esc(/^[A-HJ-NP-Z2-9]{10}$/.test(params.get('room')??'')?params.get('room'):'')}"></label><div class="multiplayer-actions">${button('Create a room','create')}${button('Join room','join')}</div></form><div class="multiplayer-actions">${credentials?button('Rejoin saved room','rejoin'):''}${button('Back','close')}</div>`;
  }else{
   body=statusList();
   if(!online||credentials.pending)body+=`<p role="status">${esc(error||'Confirming your last saved order…')}</p>${button('Reconnect','reconnect')}`;
   else if(view.phase==='lobby')body+=`<p>Share the room code with your players. Everyone chooses their own nation before the host starts.</p>${inviteLink()}<p class="multiplayer-handicap-note">${view.host===view.nation?'Give each player their own starting balance, tech and resources. They apply once at the start, on top of the shared Normal rules; computer nations are unchanged.':'The host sets each player’s starting balance, tech and resources.'}</p>${view.host===view.nation?button('Start campaign','start',view.players.length<2?'disabled':''):'<p class="multiplayer-wait">Waiting for the host to start…</p>'}`;
   else if(me.resigned)body+=`<p>The computer now plays ${esc(nameOf(view.nation))} for the rest of the campaign. The other players carry on; you can leave this screen.</p>`;
   else if(lobbyOpen)body+=button('Return to campaign','close')+handOverControls(me);
   else if(view.phase==='planning')body+=me.alive?`<p class="multiplayer-wait">Your orders are saved. Waiting for the remaining players.</p>${button('Change my orders','unready')}`:'<p>Your nation has been eliminated. The other players can continue.</p>';
   else if(view.phase==='diplomacy'){
    for(const [i,d] of view.decisions.entries())body+=`<section class="multiplayer-decision"><h2>${esc(d.title)}</h2><p>${esc(d.text)}</p><div>${button('Accept','decision',`data-index="${i}" data-accept="true"`)}${button('Decline','decision',`data-index="${i}" data-accept="false"`)}</div></section>`;
    if(!view.decisions.length)body+='<p class="multiplayer-wait">Your diplomatic decisions are complete. Waiting for the remaining decisions…</p>';
   }else if(view.phase==='trade'){
    for(const o of view.offers)body+=`<section class="multiplayer-decision">${goodsPortrait(o.good)}<h2>${esc(nameOf(o.good))} from ${esc(nameOf(o.seller))}</h2><p>$${o.price} each · Up to ${o.maximum} available</p><label>Quantity<input type="number" id="onlineOffer${o.id}" value="${o.maximum}" min="0" max="${o.maximum}" inputmode="numeric"></label><div>${button('Buy','buy',`data-id="${o.id}"`)}${button('Decline','decline',`data-id="${o.id}"`)}</div></section>`;
    if(!view.offers.length)body+='<p class="multiplayer-wait">Waiting for the other trade decisions. Favoured buyers get first refusal on shared stock.</p>';
   }else if(view.phase==='battles')body+='<p class="multiplayer-wait">Your battles are complete. Waiting for the other armies…</p>';
   else body+=`<p>${view.game?.winner?esc(nameOf(view.game.winner))+' wins the campaign.':'The campaign has ended.'}</p>`;
   body+=me?.resigned?`<footer>${button('Leave screen','leave')}</footer>`:`<footer>${button('Leave screen · keep my seat','leave')}<small>Your seat stays yours. Return with this browser to rejoin.</small></footer>`;
  }
  overlay.innerHTML=`<article class="multiplayer-scroll">${header}${body}${error&&!view?`<p role="alert">${esc(error)}</p>`:''}</article>`;
  overlay.querySelectorAll('button,input,select').forEach(el=>{if(busy)el.disabled=true;});
  // Saving a handicap re-renders the lobby; keep keyboard focus on that field.
  if(handicapFocus&&!busy&&(!document.activeElement||document.activeElement===document.body||!overlay.contains(document.activeElement)))overlay.querySelector(`[data-handicap="${handicapFocus[0]}"] [name="${handicapFocus[1]}"]`)?.focus();
 }
 // Paddy, 18 December 2026: a player who has to leave resigns, and the computer plays
 // their nation; the host can do the same for an absent player so the room is not stuck.
 // Shown only when the room server supports it.
 let confirmHandOver=null;
 function handOverControls(me){
  if(!view.canResign||view.phase==='lobby'||view.phase==='finished'||!me.alive)return '';
  if(confirmHandOver){
   const target=view.players.find(p=>p.nation===confirmHandOver),self=confirmHandOver===view.nation;
   return `<section class="multiplayer-decision"><h2>${self?'Resign and hand '+esc(nameOf(view.nation))+' to the computer?':'Hand '+esc(target.name)+'’s '+esc(nameOf(target.nation))+' to the computer?'}</h2><p>${self?'The computer plays your nation for the rest of the campaign. You cannot take it back.':'Use this only when that player has left. The computer plays their nation for the rest of the campaign; they cannot take it back.'}</p><div>${button(self?'Yes, resign':'Yes, hand it over','handOver',`data-nation="${esc(confirmHandOver)}"`)}${button('Cancel','handOverCancel')}</div></section>`;
  }
  const others=view.host===view.nation?view.players.filter(p=>p.nation!==view.nation&&p.alive&&!p.resigned):[];
  return `<section class="multiplayer-decision multiplayer-handover"><h2>Leaving the campaign</h2><div>${button('Resign · the computer plays my nation','handOverAsk',`data-nation="${esc(view.nation)}"`)}${others.map(p=>button('Hand '+esc(p.name)+'’s '+esc(nameOf(p.nation))+' to the computer','handOverAsk',`data-nation="${esc(p.nation)}"`)).join('')}</div></section>`;
 }
 async function join(create){
  const form=overlay.querySelector('form');if(!form.reportValidity())return;
  const values=new FormData(form),old=credentials;
  credentials={code:create?code():String(values.get('code')).trim().toUpperCase(),token:hex(32),server:chosenServer()};
  if(!/^[A-HJ-NP-Z2-9]{10}$/.test(credentials.code)){credentials=old;throw Error('Enter the ten-character room code.');}
  credentials.join={create,body:{name:values.get('name'),nation:values.get('nation')}};save();setBusy(true);
  try{const next=await fetchRoom(create?'PUT':'POST',create?'':'/join',credentials.join.body);delete credentials.join;save();lobbyOpen=false;apply(next);schedule();}
  catch(e){if(e.rejected){credentials=old;save();}throw e;}finally{setBusy(false);paint();}
 }
 async function click(e){
  const b=e.target.closest('[data-online]');if(!b||b.disabled||busy)return;e.preventDefault();
  try{
   const a=b.dataset.online;
   if(a==='create'||a==='join'){await join(a==='create');return;}
   if(a==='room'){lobbyOpen=true;paint();return;}
   if(a==='close'){lobbyOpen=false;paint();return;}
   if(a==='reconnect'||a==='rejoin'){lobbyOpen=false;await reconnect();return;}
   if(a==='leave'){clearTimeout(timer);view=null;lobbyOpen=false;destroyBattle();overlay.close();strip.hidden=true;document.body.classList.remove('online-game');onLeave();return;}
   if(a==='handOverAsk'){confirmHandOver=b.dataset.nation;paint();return;}
   if(a==='handOverCancel'){confirmHandOver=null;paint();return;}
   if(a==='handOver'){const target=b.dataset.nation;confirmHandOver=null;await send(target===view.nation?{type:'resign'}:{type:'handOver',nation:target});lobbyOpen=false;paint();return;}
   if(a==='start')await send({type:'start'});
   if(a==='unready')await send({type:'ready',ready:false});
   if(a==='battleDone')await send({type:'battleDone',id:view.battle.id});
   if(a==='decision'){const d=view.decisions[Number(b.dataset.index)];await send({type:'diplomacy',order:{type:d.type,...(d.proposer?{proposer:d.proposer}:{}),accept:b.dataset.accept==='true'}});}
   if(a==='buy'||a==='decline')await send({type:'trade',id:Number(b.dataset.id),quantity:a==='decline'?0:Number(overlay.querySelector('#onlineOffer'+b.dataset.id).value)});
  }catch(e){error=e.message;showError(error);paint();}
 }
 overlay.addEventListener('click',click);strip.addEventListener('click',click);overlay.addEventListener('change',changeHandicap);
 overlay.addEventListener('focusin',e=>{const set=e.target.closest('[data-handicap]');handicapFocus=set&&e.target.name?[set.dataset.handicap,e.target.name]:null;});
 overlay.addEventListener('cancel',e=>{if(view){e.preventDefault();return;}lobbyOpen=false;});
 return {get active(){return !!view;},get current(){return view;},open(){lobbyOpen=true;visibleKey='';paint();},resume:reconnect,
  async order(action){try{await send({type:'order',order:action});onOrder(action);}catch{}},
  async ready(){try{await send({type:'ready',ready:true});}catch{}},
  dispose(){clearTimeout(timer);destroyBattle();overlay.remove();strip.remove();}};
}
