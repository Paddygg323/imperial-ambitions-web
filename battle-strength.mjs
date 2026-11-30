// One regiment, three portions of its original strength. Morale loss is not
// physical loss: a general can recover yellow strength, never red casualties.
export function troopStrength(unit){
 const hp=Math.max(0,Math.min(100,Number(unit.hp)||0));
 const fighting=unit.state===1?0:Math.max(0,Math.min(hp,Number(unit.effective??hp)||0));
 return {fighting,fleeing:hp-fighting,casualties:100-hp};
}
export function strengthDescription(unit){
 const s=troopStrength(unit);
 return `${s.fighting}% fighting, ${s.fleeing}% fleeing, ${s.casualties}% casualties`;
}
export function strengthBar(unit,{labelled=false}={}){
 const s=troopStrength(unit);
 return `<i class="battle-strength" ${labelled?`role="img" aria-label="${strengthDescription(unit)}"`:'aria-hidden="true"'}>${Object.entries(s).map(([part,value])=>`<span data-strength="${part}" style="width:${value}%"></span>`).join('')}</i>`;
}
export function updateStrengthBar(bar,unit){
 if(!bar)return;
 const s=troopStrength(unit);
 for(const [part,value] of Object.entries(s))bar.querySelector(`[data-strength="${part}"]`).style.width=value+'%';
 if(bar.hasAttribute('aria-label'))bar.setAttribute('aria-label',strengthDescription(unit));
}
