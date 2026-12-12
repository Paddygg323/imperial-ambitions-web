import {TECHS,availableTech,goalPath,researchSlots,nameOf} from './rules.mjs';
import {fundingStep,estimatedResearchTurns} from './research.mjs';
import {researchArt} from './research-art.mjs';
import {royalIcon} from './royal-ui.mjs';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(label,action,args={},disabled=false)=>`<button data-action="${action}" data-args='${esc(JSON.stringify(args))}' ${disabled?'disabled':''}>${label}</button>`;
export const RESEARCH_GROUPS=['Gathering','Army','Finance','Industry','Navy','Show all'];
const subjectIcons={Gathering:'tiles',Army:'army',Finance:'trade',Industry:'industry',Navy:'navy','Show all':'reports'};
// Presentation groups follow the verified technology effect families.
export function researchGroup(t){const k=t.packedId&255;return k===1?'Gathering':[3,8,17,18].includes(k)?'Army':[7,15].includes(k)?'Navy':[5,6,13,14,16].includes(k)?'Finance':'Industry';}
function benefit(t){return (t.effects??[]).map(e=>e.kind==='development'?`Level ${e.level} ${nameOf(e.resource)} gathering`:e.kind==='unit'?`Unlocks ${nameOf(e.unit)}`:e.kind==='fort'?`Level ${e.level} fortifications`:e.kind==='recipe'?`Manufacture ${nameOf(e.recipe)}`:'').filter(Boolean).join(' · ')||t.description.split(/\.\s/)[0];}
const studyEngraving=()=>`<svg class="study-engraving" viewBox="0 0 132 84" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M12 63 68 74 119 55 63 46Z M12 63v5l56 11 51-19v-5 M68 74v5 M30 56 60 62 82 48 52 42Z M35 53l26 5m-19-8 23 4m-16-8 22 5 M87 50v-9q9-5 18 0v9q-9 5-18 0Z M87 41q9 5 18 0 M94 42l11-27 13-8-2 17-20 19m9-28 2 9m-6-1 3 8 M22 54l-6-11q4-6 13-3l7 13 M19 44l11-3"/></g></svg>`;
export function researchScreen(s,ui,{foreignKnowledge,fundingPanel}){
 const n=s.nations[s.player],path=n.goal?goalPath(n.goal):new Set(),slots=researchSlots(n),ready=availableTech(n),readyIds=new Set(ready.map(t=>t.id)),budget=n.projects.reduce((sum,p)=>sum+p.funding,0),vacancies=slots-n.projects.length;
 let html=`<div class="research-folio" data-leaf="${ui.leaf??'catalogue'}"><nav class="folio-tabs" aria-label="Research pages"><button data-action="researchLeaf" data-args='{"leaf":"projects"}' aria-pressed="${ui.leaf==='projects'}">Projects <span>${n.projects.length} / ${slots}</span></button><button data-action="researchLeaf" data-args='{"leaf":"catalogue"}' aria-pressed="${ui.leaf!=='projects'}">Technologies ${royalIcon('research')}</button></nav><div class="research-desk"><aside class="research-workbench"><div class="folio-page-heading"><span>Research journal</span><small>${s.year}</small></div><section class="research-scroll research-goal"><h3>Current research goal</h3>${n.goal?`<div class="research-goal-content"><span class="research-art">${researchArt(TECHS[n.goal])}</span><div><strong>${esc(TECHS[n.goal].name)}</strong><p>${esc(benefit(TECHS[n.goal]))}</p></div></div>`:'<p>No long-term goal selected.</p>'}${button(n.goal?'Change goal':'Choose a goal','researchView',{view:'goals'})}${n.goal?button('Clear goal','goal',{tech:null}):''}</section><section class="research-scroll research-project-sheet"><h3>Current projects <small>${n.projects.length} / ${slots}</small></h3><div class="research-projects">`;
 for(const [i,p] of n.projects.entries()){
  const t=TECHS[p.tech],step=fundingStep(p.tech),turns=estimatedResearchTurns(s,n,p);
  html+=`<article class="research-project"><div class="project-number" aria-hidden="true">${['I','II','III','IV'][i]??i+1}</div><div class="technology-heading"><span class="research-art">${researchArt(t)}</span><div><b>${esc(t.name)}</b><small class="research-eta">${turns===null?'Researchers idle — fund this project':`About ${turns} turns`}</small></div></div><div class="research-funding"><span class="funding-caption">Funding</span>${button('−','fund',{tech:p.tech,amount:Math.max(0,p.funding-step)},p.funding===0)}<strong>$${p.funding.toLocaleString()}<small>per turn</small></strong>${button('+','fund',{tech:p.tech,amount:p.funding+step})}</div><details><summary>Notes & prerequisites</summary><p>${esc(t.description)}</p><p>$${p.investment.toLocaleString()} invested · Funding steps $${step}</p>${button('Cancel project','cancelResearch',{tech:t.id})}</details></article>`;
 }
 if(vacancies)html+=`<div class="research-vacancy" data-vacancies="${vacancies}">${studyEngraving()}<div><b>${vacancies===slots?'Your scholars await a project':vacancies+' research '+(vacancies===1?'place':'places')+' available'}</b><p>${vacancies===slots?'Choose a technology to begin.':`You can fund ${vacancies} more ${vacancies===1?'project':'projects'}.`}</p>${button('Browse technologies','researchView',{view:'available'})}</div></div>`;
 html+=`</div></section><section class="research-scroll research-account"><strong>Research expenditure <span>$${budget.toLocaleString()} / turn</span></strong><details><summary>Treasury & funding</summary>${fundingPanel()}</details></section></aside><section class="research-scroll research-catalogue"><div class="folio-page-heading"><span>Technology register</span>${royalIcon('research')}</div>${catalogue(s,n,ui,{path,readyIds,slots,foreignKnowledge})}</section></div></div>`;
 return html;
}

// Paddy, 12 December 2026: "I feel like I can only find some tech using the search
// function and new players wont know the names. lets introduce so slight color
// variations. Lets also pack the page closer together so we can see more techs at
// once". The register now opens on every technology, grouped by subject, each
// subject with its own faint tint. Within a subject: projects in progress, then what
// can be researched now, then locked technologies naming the prerequisites they still
// need (each name finds that technology), and a single line of discoveries last.
export const SUBJECT_TINTS=Object.freeze({Gathering:'gathering',Army:'army',Finance:'finance',Industry:'industry',Navy:'navy'});
const VIEWS=[['all','All'],['available','Ready now'],['known','Discovered']];
function catalogue(s,n,ui,{path,readyIds,slots,foreignKnowledge}){
 const view=ui.view==='goals'?'all':ui.view??'all',query=(ui.query??'').toLowerCase();
 const status=t=>n.projects.some(p=>p.tech===t.id)?'active':n.known.includes(t.id)?'known':readyIds.has(t.id)?'ready':'locked';
 const order={active:0,ready:1,locked:2,known:3};
 const matches=t=>!t.discovery&&(ui.group==='Show all'||!ui.group||researchGroup(t)===ui.group)&&(!query||`${t.name} ${t.description} ${benefit(t)}`.toLowerCase().includes(query))
  &&(view==='all'||view==='known'?status(t)==='known'||view==='all':status(t)==='ready'||status(t)==='active');
 const list=Object.values(TECHS).filter(matches).sort((a,b)=>order[status(a)]-order[status(b)]||Number(path.has(b.id))-Number(path.has(a.id))||Number(a.id)-Number(b.id));
 let html=`<div class="research-categories" aria-label="Technology subjects">`;
 for(const group of RESEARCH_GROUPS)html+=`<button class="subject-${SUBJECT_TINTS[group]??'all'}" data-action="researchCategory" data-args='${esc(JSON.stringify({group}))}' aria-pressed="${(ui.group??'Show all')===group}">${royalIcon(subjectIcons[group])}<span>${group}</span></button>`;
 html+='</div><div class="research-tools"><div class="research-view-switch" aria-label="Technology status">'+VIEWS.map(([v,label])=>`<button data-action="researchView" data-args='${JSON.stringify({view:v})}' aria-pressed="${view===v}">${label}</button>`).join('')+'</div>';
 html+=`<label class="research-search">${royalIcon('research')}<span class="research-search-label">Find technology</span><input id="researchSearch" type="search" aria-label="Find technology" value="${esc(ui.query??'')}" placeholder="Search names or unlocks"></label></div>`;
 const ready=list.filter(t=>status(t)==='ready').length;
 html+=`<div class="research-list-count" role="status"><span>${list.length} technologies${ready&&view!=='known'?` · ${ready} ready to research`:''}${n.goal?' · Goal path marked':''}</span><span class="research-key"><i class="key-ready"></i>Ready <i class="key-locked"></i>Locked <i class="key-goal"></i>Goal</span></div><div class="research-register">`;
 const groups=(ui.group&&ui.group!=='Show all')?[ui.group]:RESEARCH_GROUPS.filter(g=>g!=='Show all');
 for(const group of groups){
  const items=list.filter(t=>researchGroup(t)===group);if(!items.length)continue;
  const open=items.filter(t=>status(t)!=='known'),known=items.filter(t=>status(t)==='known');
  html+=`<section class="research-subject subject-${SUBJECT_TINTS[group]}" aria-label="${group}"><h4>${royalIcon(subjectIcons[group])}<span>${group}</span><small>${open.filter(t=>status(t)==='ready').length} ready · ${open.length-open.filter(t=>status(t)==='active').length} to discover</small></h4><div class="research-grid">`;
  for(const t of view==='known'?known:open)html+=entry(t,status(t));
  html+='</div>';
  if(view==='all'&&known.length)html+=`<p class="research-known-line"><b>Discovered:</b> ${known.map(t=>esc(t.name)).join(' · ')}</p>`;
  html+='</section>';
 }
 function entry(t,st){
  const missing=t.requires.filter(id=>!n.known.includes(id));
  const label={active:'In progress',known:'Discovered',ready:'$'+fundingStep(t.id).toLocaleString()+' / turn',locked:'Locked'}[st];
  const needs=st==='locked'?`<small class="research-needs">Needs ${missing.map(id=>`<button class="research-link" data-action="researchFind" data-args='${esc(JSON.stringify({name:TECHS[id].name}))}'>${esc(TECHS[id].name)}</button>`).join(', ')}</small>`:'';
  const actions=(st==='ready'?button('Research','startResearch',{tech:t.id},n.projects.length>=slots):'')+(st!=='known'?button(n.goal===t.id?'Current goal':'Set goal','goal',{tech:t.id},n.goal===t.id).replace('<button ','<button class="research-goal-button" '):'');
  return `<article class="research-entry status-${st} ${path.has(t.id)?'on-goal':''}"><span class="research-art research-sketch">${researchArt(t)}</span><div class="research-entry-body"><div class="research-entry-title"><b>${esc(t.name)}</b><span>${label}</span></div><p>${esc(benefit(t))}</p>${needs}<div class="research-entry-actions">${foreignKnowledge(t.id)}${actions}<details><summary aria-label="Details for ${esc(t.name)}">Details</summary><p>${esc(t.description)}</p><p>Requires: ${t.requires.map(id=>`${n.known.includes(id)?'✓ ':''}${esc(TECHS[id].name)}`).join(', ')||'None'}</p></details></div></div></article>`;
 }
 return html+(list.length?'':'<p class="research-empty">No technologies match. Try another subject or clear your search.</p>')+'</div>';
}
