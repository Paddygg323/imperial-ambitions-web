import {strategicRegimentRating} from './strategic-strength.mjs';

// Paddy, 11 December 2026: "When assessing army strength 1 unit is not equal to
// one unit - more advanced units need to count more ... run sims of various combats".
// Weights, pikeman = 1 (Paddy, 12 December 2026: "Levies are basiaclly not a real unit
// - they are useless for me a 1 is a pikeman"), from simulated battles with no fort, full
// health and no experience; battles here do not vary with the seed. Two measurements:
// 1. Head to head (scripts/simulate-regiment-equivalence.mjs, fit-regiment-weights.mjs):
//    reference regiments (levy, pikeman, musketeer, knight, culverin) needed to beat two
//    of a type, attacking and defending, averaged geometrically.
// 2. In a mixed army (scripts/simulate-regiment-marginal.mjs, fit-regiment-weights-mixed.mjs):
//    six regiments of a period army plus four of the type against ten enemy regiments
//    (ten deploy a side), scored by health kept minus enemy health kept.
// Infantry and artillery use the mean of the two. Cavalry uses measurement 1 plus 25%:
// the automatic battle AI does not use its speed, while a commander draws ranged
// units' automatic fire, chases broken regiments and withdraws ("cavalrys extra move
// speed is something that can be abused in combat ... I think Cavalry will be under
// rated in your tests"). The 25% is the owner's judgement, not a simulation.
// Guard (Paddy, 12 December 2026: "do 2 guards vs 10 pikemen and have the guarts kite
// backwards while shooting"; scratch controller: step to the tile that keeps an enemy in
// range while staying out of a pikeman's reach, then fire). Under the battle AI 2 guards
// lose to 10 pikemen; kiting, they win attacking and defending, and one guard beats 7
// pikemen both ways (60-80% health left) and loses to 8: guard 7.5. Range 6 against a
// pikeman's reach of 4 is what makes this work. Field artillery: see below.
// Late-game units (Paddy, same day: "Now test guards against field artillary and other
// late game units"; scripts/simulate-guard-matchups.mjs): the most of each type that 2
// and then 4 guards beat, attacking and defending, guards steered by kiting or the battle
// AI (better of the two), the other side by the battle AI. Weight is the middle of the
// range both runs agree on, with guard = 7.5: field and heavy artillery 12.5, siege gun
// 15, light artillery 7.5, rifle infantry and sharpshooter 6.75, grenadier 5, regular
// 4.65, horse artillery 4, skirmisher 3.75; late cavalry (hussar 3.55, scout, cuirassier
// and carbine cavalry 4.65) carries the same 25% speed premium as other cavalry.
// The general was not simulated: one levy.
export const REGIMENT_WEIGHTS=Object.freeze({"levy":0.56,"caliverman":1.5,"skirmisher":3.75,"sharpshooter":6.75,"pikeman":1,"halberdier":1.39,"regular":4.65,"rifleInfantry":6.75,"arquebusier":1,"musketeer":1.78,"grenadier":5,"guard":7.5,"bowman":0.89,"general":0.56,"squire":0.97,"cossack":1.25,"hussar":4.44,"scout":5.81,"knight":1.67,"lancer":1.74,"harquebusier":1.46,"cuirassier":5.81,"carbineCavalry":5.81,"horseArtillery":4,"lightArtillery":7.5,"fieldArtillery":12.5,"culverin":1.89,"royalArtillery":2.44,"heavyArtillery":12.5,"siegeGun":15});
// A type added later without a measurement uses the original's strategic rating, rescaled.
export function regimentWeight(type){return REGIMENT_WEIGHTS[type]??strategicRegimentRating(type)/5.4;}
// Army rankings are public in the original, so every regiment counts, scaled by health.
export function armyStrength(s,id){return s.armies.filter(u=>u.owner===id&&u.hp>0).reduce((sum,u)=>sum+regimentWeight(u.type)*u.hp/100,0);}
