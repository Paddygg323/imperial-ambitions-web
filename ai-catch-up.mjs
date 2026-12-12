import {humanPlayers} from './human-players.mjs';
// Paddy, 12 December 2026: "Give all the AI powers 5000 to help them. That will be
// the last help they get but I want you to some up with some semi competitive
// strategy. give each AI nation 5 of one good of their choosing that will help them
// get back into the game".
//
// Why they stalled (turn 60): every computer power had one Builder beside dozens of
// undeveloped farms. A Builder is only recruited with $2,500 in hand, and France ($315),
// England (-$226) and Spain ($820) could not reach it; grain then capped their
// workforce (France: 15 Old World provinces, 7 grain a turn, 5 workers). Sweden held
// $6,500 but its Builder count is tied to iron deliveries, so it never spent it.
//
// Each power's good was chosen by simulating 30 turns from Paddy's turn 60 save with
// each candidate (lumber, cast iron, paper, fabric, grain) and keeping the one that
// left that power strongest. France and Holland also keep a strategy (overrides of the
// computer policy levers) for the rest of the campaign; a second simulation, two seeds
// over 30 turns from turn 62, showed overrides for England, Sweden and Spain did worse
// than their own play, so those three take the gift alone. This is one-off help, applied
// once on load, for Paddy's campaign only.
export const CATCH_UP_CASH=5000,CATCH_UP_GOODS=5;
export const CATCH_UP_PLAN=Object.freeze({
 france:{good:'grain',strategy:'Feed the nation',why:'Grain caps France: 15 provinces feed 5 workers. At least three Builders put its undeveloped farms to work and food comes first.',policy:{minBuilders:3,foodWeight:2,foodSurplus:4,workersPerTurn:3}},
 england:{good:'fabric',strategy:'Its own course',why:'England has labour but no money; fabric makes workers at once. Its own play beat every override tried.',policy:{}},
 sweden:{good:'fabric',strategy:'Its own course',why:'Sweden hoards cash with 6 workers; fabric lets it recruit. Forcing Builders and Engineers halved its workforce, so it keeps its own play.',policy:{}},
 holland:{good:'fabric',strategy:'Merchant fleet',why:'Holland has the largest workforce and food to spare. Fabric and at least three Builders keep it growing.',policy:{minBuilders:3,workersPerTurn:3}},
 spain:{good:'lumber',strategy:'Its own course',why:'Spain needs lumber for development. A larger army cost it workers and cash, so it keeps its own play.',policy:{}},
});
const CAMPAIGNS=new Set([1796942188]);
export function catchUpPolicy(s,id){
 return s?.aiCatchUp&&CAMPAIGNS.has(s.preferenceSeed)?CATCH_UP_PLAN[id]?.policy:undefined;
}
export function grantAiCatchUp(s){
 if(!CAMPAIGNS.has(s.preferenceSeed)||s.aiCatchUp)return false;
 const humans=new Set(humanPlayers(s));
 s.aiCatchUp={turn:s.turn};
 for(const [id,plan] of Object.entries(CATCH_UP_PLAN)){
  const n=s.nations[id];if(!n||n.alive===false||humans.has(id))continue;
  n.cash+=CATCH_UP_CASH;n.stock[plan.good]=(n.stock[plan.good]??0)+CATCH_UP_GOODS;
  (s.reports??=[]).push({nation:id,kind:'finance',text:`Royal subsidy: $${CATCH_UP_CASH.toLocaleString('en-GB')} and ${CATCH_UP_GOODS} ${plan.good}. ${plan.strategy==='Its own course'?'':'Strategy: '+plan.strategy+'.'}`.trim()});
 }
 return true;
}
