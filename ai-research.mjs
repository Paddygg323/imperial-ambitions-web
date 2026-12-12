import {fundingStep} from './research.mjs';
// Rebuild AI spending policy; native research costs and progress remain unchanged.
// Allocate whole steps instead of dividing a small budget into unusable shares.
export function researchBudget(projects,budget,goal=new Set()){
 let remaining=Math.max(0,Math.floor(budget));
 if(!Number.isFinite(remaining))throw Error('Invalid research budget');
 const ordered=projects.map((p,index)=>({...p,index})).sort((a,b)=>Number(goal.has(b.tech))-Number(goal.has(a.tech))||a.index-b.index);
 const funding=Object.fromEntries(projects.map(p=>[p.tech,0]));
 for(let level=0;level<3;level++)for(const p of ordered){
  const step=fundingStep(p.tech);
  if(step>0&&remaining>=step){funding[p.tech]+=step;remaining-=step;}
 }
 return funding;
}

// ai-temperaments revision 2: authored rebuild policy. Tight finances favour
// diffusion, and plentiful finances accelerate one goal-path project.
export const AI_RESEARCH_POLICY=Object.freeze({
 workingCash:2000,leadCash:1000,tight:3000,falling:6000,plentiful:10000,factor:[1.25,1,.8],incomeShare:.35,reserve:4000,drawdown:10,maxSteps:6,
});
export function aiResearchPlan(projects,{cash,income=0,established=false,drive=1,goal=new Set(),known=new Set(),falling=false}){
 const P=AI_RESEARCH_POLICY;
 if(![0,1,2].includes(drive)||!Number.isFinite(cash)||!Number.isFinite(income))throw Error('Invalid research policy inputs');
 const f=P.factor[drive],state=cash<P.tight*f||(falling&&cash<P.falling*f)?'tight':established&&cash>=P.plentiful*f?'plentiful':'normal';
 const ordered=projects.map((p,index)=>({...p,index})).sort((a,b)=>Number(goal.has(b.tech))-Number(goal.has(a.tech))||a.index-b.index);
 const funding=Object.fromEntries(projects.map(p=>[p.tech,0]));
 const available=Math.max(0,Math.floor(cash-P.workingCash));
 let spent=0;
 const fund=p=>{const step=fundingStep(p.tech);if(step>0&&spent+step<=limit){funding[p.tech]+=step;spent+=step;}};
 // Tight finances favour diffusion, but the first goal-path project keeps one
 // funding step down to a smaller cash floor: otherwise no power ever funds an
 // undiscovered military goal such as Road Construction or Horse Artillery.
 const lead=ordered.find(p=>goal.has(p.tech));
 let limit=Math.max(0,Math.floor(cash-P.leadCash));
 if(lead)fund(lead);
 limit=Math.max(available,spent);
 // Research was the AI's largest expense: one step on every open project. Fund
 // the goal path and diffused technologies; side projects only when plentiful.
 for(const p of ordered)if(p!==lead&&(state==='plentiful'||known.has(p.tech)||state==='normal'&&goal.has(p.tech)))fund(p);
 if(state==='plentiful'){
  limit=Math.min(available,Math.max(spent,Math.floor(income*P.incomeShare+Math.max(0,cash-P.reserve)/P.drawdown)));
  const key=projects.find(p=>goal.has(p.tech));
  if(key&&funding[key.tech]>0)for(let level=2;level<=P.maxSteps;level++)fund(key);
  // Owner, 10 December: once cash piles up, technology is its real use. Raise
  // every open project, goal path first, a step at a time.
  for(let level=2;level<=P.maxSteps;level++)for(const p of ordered)if(funding[p.tech]>0&&funding[p.tech]<level*fundingStep(p.tech))fund(p);
 }
 return {state,funding};
}
export function aiResearchFunding(projects,opts){return aiResearchPlan(projects,opts).funding;}
