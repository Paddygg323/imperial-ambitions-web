// Paddy, 12 December 2026: "When units earn medals lets have them display".
// A regiment earns one medal per 100 campaign experience (35 a won battle, 20 a lost
// one, up to 400): +10% attack each, better rallying, and on a general one more
// regiment deployed. Shown as gold pips; nothing when a regiment has none.
export function medalBadge(medals){
 const n=Math.max(0,Math.min(4,Math.floor(Number(medals)||0)));if(!n)return '';
 return `<span class="medal-badge" role="img" aria-label="${n} medal${n===1?'':'s'}" title="${n} medal${n===1?'':'s'}: +${n*10}% attack">${'<span class="medal-pip"></span>'.repeat(n)}</span>`;
}
// Experience needed for the next medal, or null at four medals.
export function nextMedalAt(experience){const xp=Number(experience)||0;return xp>=400?null:(Math.floor(xp/100)+1)*100;}
