// Paddy, 14 December 2026, after the alliance web collapsed in one turn: "there were a
// few too many alliances made it shouldn't be that everyone is linked to everyone so
// maybe we need to tone down the rate of alliance propositions slightly and have 2 per
// nation as a hard max." and "France might have though I wouldn't join the war but
// logically given me and holland are strong I most likely would so perhaps France
// should have rejected joining the war. All these decisions should have an element of
// chance as we dont want the war logic to be predictable".
//
// Campaign policy layered over the recovered original diplomacy evaluations:
// - no Great Power holds more than two alliances;
// - a power that wants an ally proposes only 70% of the time;
// - an enemy's allies count at 75% of their strength (the original counts 25%);
// - calls to war and alliance offers are answered by a roll weighted by how far the
//   evaluation clears its threshold: level means even odds, a clear margin 90%.
// Rolls come from the campaign seed, turn and parties, so a save replays identically.
export const MAX_ALLIANCES=2,ALLIANCE_PROPOSAL_CHANCE=.7,ENEMY_ALLY_WEIGHT=.75;
export function allianceCount(s,id){return (s.alliances??[]).filter(p=>p.includes(id)).length;}
export function atAllianceLimit(s,id){return allianceCount(s,id)>=MAX_ALLIANCES;}
export function diplomacyRoll(s,...keys){
 let h=(s.preferenceSeed??0)>>>0^Math.imul((s.turn??0)+1,2654435761)>>>0;
 for(const c of keys.join('|'))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
 h^=h>>>15;h=Math.imul(h,2246822507)>>>0;h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;
 return (h>>>0)/4294967296;
}
// Chance of saying yes when an evaluation scores `score` against `required`.
export function acceptanceChance(score,required){
 if(!(required>0)||!Number.isFinite(score))return score>=required?.9:.1;
 return Math.max(.1,Math.min(.9,.5+(score/required-1)*1.25));
}
