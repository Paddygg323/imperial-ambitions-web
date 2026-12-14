import {ROWS,GROUPS,PRESETS,choiceOf,difficultyRating,configName,presetById} from './handicap.mjs';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const WHO={human:'Changes your nation only',ai:'Changes the computer powers only',both:'Changes both you and the computer powers',all:'One rule for every Great Power'};
export function whoText(row){return row.available?WHO[row.who]:'Not in this version';}
export function ratingNote(){return 'Rating uses the original game’s formula: Normal is 100, higher is harder. Settings not yet in this version keep the preset’s value and still count, as they would in the original.';}
export function summaryText(config){
 const base=config.preset==='custom'?` (from ${presetById(config.base).name})`:'';
 return `${configName(config)}${base} · rating ${difficultyRating(config)}`;
}
export function rowHelp(row){return `<strong>${esc(row.label)}</strong> · ${row.available?esc(whoText(row))+'. ':''}${esc(row.help)}`;}
// Editable rows for the new-campaign menu, or a read-only list for a running
// campaign. Rows not in this version are never interactive.
export function handicapRows(config,{editable=false}={}){
 return GROUPS.map(([group,title])=>`<section class="hc-group"><h3>${esc(title)}</h3>${ROWS.filter(r=>r.group===group).map(r=>{
  const value=choiceOf(config,r.id);
  if(!editable)return `<details class="hc-row${r.available?'':' hc-unavailable'}"><summary><span>${esc(r.label)}</span><b>${r.available?esc(value.label):r.factors?`Not in this version · preset: ${esc(value.label)}`:'Not in this version'}</b></summary><p>${r.available?esc(whoText(r))+'. ':''}${esc(r.help)}</p></details>`;
  if(!r.available)return `<div class="hc-row hc-unavailable"><button type="button" class="hc-label" data-title="explain" data-row="${r.id}">${esc(r.label)}</button><p class="hc-off">Not in this version${r.factors?` · follows the preset: ${esc(value.label)}`:''}</p></div>`;
  return `<div class="hc-row"><button type="button" class="hc-label" data-title="explain" data-row="${r.id}" id="hc-label-${r.id}">${esc(r.label)}</button><div class="hc-choices hc-choices--${r.choices.length}" role="radiogroup" aria-labelledby="hc-label-${r.id}">${r.choices.map(c=>`<button type="button" role="radio" aria-checked="${c.id===value.id}" data-title="choose" data-row="${r.id}" data-choice="${c.id}">${esc(c.label)}</button>`).join('')}</div></div>`;
 }).join('')}</section>`).join('');
}
export function presetChoices(config){
 return `<div class="hc-presets" role="radiogroup" aria-label="Difficulty">${PRESETS.map(p=>`<button type="button" role="radio" aria-checked="${config.preset===p.id}" data-title="preset" data-preset="${p.id}"><span>${esc(p.name)} <em>${p.rating}</em></span><small>${esc(p.summary)}${config.preset==='custom'?' Replaces your custom settings.':''}</small></button>`).join('')}<button type="button" role="radio" aria-checked="${config.preset==='custom'}" data-title="custom"><span>Custom${config.preset==='custom'?` <em>${difficultyRating(config)}</em>`:''}</span><small>${config.preset==='custom'?`Your own settings, starting from ${esc(presetById(config.base).name)}. Tap to change them.`:`Set each rule yourself, starting from ${esc(presetById(config.base).name)}.`}</small></button></div>`;
}
