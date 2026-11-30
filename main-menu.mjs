import {NATIONS} from './rules.mjs';
import {nationEmblem} from './heraldry.mjs';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// The title screen never loads, creates, advances or saves a campaign on its
// own. Those transitions belong to the caller and require a player choice.
export function createMainMenu({context,onContinue,onNew,onImport,onMultiplayer}){
 const dialog=document.createElement('dialog');dialog.id='mainMenu';dialog.setAttribute('aria-labelledby','mainMenuTitle');
 document.body.append(dialog);
 let page='home',country='england',busy=false,message='';
 const button=(action,label,detail='',disabled=false)=>`<button type="button" data-title="${action}" ${disabled?'disabled':''}><span>${label}</span>${detail?`<small>${detail}</small>`:''}</button>`;
 function paint(){
  const info=context();
  const saved=info.saved?`${esc(info.nation)} · ${info.year}`:'No saved solo campaign';
  let body;
  if(page==='new')body=`<h2>Choose your nation</h2><p>Historical Europe · 1500 · Normal rules</p><div class="title-nations">${NATIONS.map(([id,name,color])=>`<button type="button" data-title="nation" data-nation="${id}" aria-pressed="${country===id}">${nationEmblem(id,color)}<span>${name}</span></button>`).join('')}</div>${info.saved?'<p class="title-save-note">Your current campaign will be kept as a backup on this device.</p>':''}${button('start','Begin campaign')}${button('back','Back')}`;
  else if(page==='load')body=`<h2>Load a campaign</h2><p>Choose an Imperial Ambitions save exported from the game.</p><label class="title-import">Choose save file<input type="file" accept="application/json,.json" id="titleImport"></label>${info.saved?'<p class="title-save-note">Your current campaign will be backed up before loading.</p>':''}${button('back','Back')}`;
  else body=`<h2>Main menu</h2>${button('continue','Continue campaign',saved,!info.saved)}${button('new','New campaign','Choose a Great Power')}${button('load','Load save','Open an exported campaign')}${button('multiplayer','Multiplayer',info.room?'Create, join or rejoin your saved room':'Play together · 2–6 players')}<p class="title-save-note">Solo campaigns save automatically on this device.</p>`;
  dialog.innerHTML=`<div class="title-shell"><header class="title-brand"><div class="title-ornament" aria-hidden="true">❧</div><p class="title-edition">A game of industry &amp; empire</p><h1 id="mainMenuTitle">Imperial<br>Ambitions</h1><div class="title-rule" aria-hidden="true"></div><p class="title-intro">Build your nation. Chart new seas.<br>Shape the balance of power.</p><div class="title-standards" aria-hidden="true">${NATIONS.map(([id,,color])=>nationEmblem(id,color)).join('')}</div></header><section class="title-paper" aria-label="Campaign choices">${body}<p class="title-error" role="alert">${esc(message)}</p></section><footer class="title-footer">Development playtest</footer></div>`;
  dialog.setAttribute('aria-busy',String(busy));dialog.querySelectorAll('button,input').forEach(el=>{if(busy)el.disabled=true;});
 }
 function focus(){dialog.querySelector('button:not([disabled]),input:not([disabled])')?.focus({preventScroll:true});}
 function show(next='home'){page=next;message='';paint();if(!dialog.open)dialog.showModal();focus();}
 async function run(action){busy=true;message='';paint();try{await action();}catch(e){message=e.message;}finally{busy=false;if(dialog.open){paint();focus();}}}
 dialog.addEventListener('click',e=>{
  const b=e.target.closest('[data-title]');if(!b||b.disabled||busy)return;
  const action=b.dataset.title;
  if(action==='new')show('new');
  else if(action==='load')show('load');
  else if(action==='back')show();
  else if(action==='nation'){country=b.dataset.nation;paint();dialog.querySelector(`[data-nation="${country}"]`).focus();}
  else if(action==='start')run(()=>onNew(country));
  else if(action==='continue')run(onContinue);
  else if(action==='multiplayer')onMultiplayer();
 });
 dialog.addEventListener('change',e=>{if(e.target.id==='titleImport'&&e.target.files[0]){const file=e.target.files[0];run(()=>onImport(file));}});
 dialog.addEventListener('cancel',e=>{e.preventDefault();if(page!=='home'&&!busy)show();});
 return {open:show,close(){dialog.close();},get isOpen(){return dialog.open;},back(){if(dialog.open&&page!=='home'&&!busy){show();return true;}return false;}};
}
