let sequence=0;

// A transient UI choice only: callers validate an order before opening and
// commit it after confirmation. Nothing about an unconfirmed attack is saved.
export function createAttackConfirmation(){
 const dialog=document.createElement('dialog'),id=`attack-confirmation-${++sequence}`;
 dialog.className='attack-confirmation';dialog.setAttribute('aria-labelledby',id);
 dialog.innerHTML=`<h2 id="${id}"><span>Do you wish to attack</span> <strong></strong></h2>
  <p class="attack-cost" hidden></p>
  <div class="attack-confirmation-actions">
   <button type="button" data-attack-confirm="no" aria-label="Cancel attack" autofocus><svg viewBox="0 0 32 32" aria-hidden="true"><path d="m9 9 14 14M23 9 9 23"/></svg><span>Cancel</span></button>
   <button type="button" data-attack-confirm="yes" aria-label="Confirm attack"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="m6 16 7 7L26 9"/></svg><span>Attack</span></button>
  </div>`;
 let pending=null,previousFocus=null,disposed=false;
 function finish(accepted){
  if(!pending)return;
  const choice=pending,focus=previousFocus;pending=null;previousFocus=null;
  dialog.close();dialog.remove();
  if(focus?.isConnected)focus.focus({preventScroll:true});
  if(accepted)choice.onConfirm();else choice.onCancel?.();
 }
 dialog.addEventListener('click',event=>{
  const button=event.target.closest('button[data-attack-confirm]');
  if(button&&dialog.contains(button))finish(button.dataset.attackConfirm==='yes');
 });
 dialog.addEventListener('keydown',event=>{
  if(event.key!=='Tab')return;
  const buttons=[...dialog.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);
  event.preventDefault();buttons[(index+(event.shiftKey?-1:1)+buttons.length)%buttons.length].focus();
 });
 // Cancel is permitted (including the Android host's cancel event). Finishing
 // here restores focus and cancels the pending order before native close runs.
 dialog.addEventListener('cancel',()=>finish(false));
 dialog.addEventListener('close',()=>{if(!dialog.open)finish(false);});
 return {
  isOpen:()=>pending!==null,
  request({target,cost=null,onConfirm,onCancel}){
   if(disposed||pending)return false;
   dialog.querySelector('strong').textContent=target+'?';
   const costLine=dialog.querySelector('.attack-cost');costLine.hidden=!cost;costLine.textContent=cost??'';
   previousFocus=document.activeElement;pending={onConfirm,onCancel};
   document.body.append(dialog);dialog.showModal();
   dialog.querySelector('[data-attack-confirm=no]').focus({preventScroll:true});
   return true;
  },
  destroy(){disposed=true;pending=null;previousFocus=null;dialog.close();dialog.remove();}
 };
}
