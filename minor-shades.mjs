import {tribalCountries} from './regiment-stats.mjs';

// Paddy, 12 December 2026: "We need to use different shades of grey on the main map
// and diplomacy map for minor nations so we can see the difference between them".
// Each Old World minor keeps one neutral grey for the whole campaign. Light and dark
// shades alternate in campaign order so neighbours (Denmark and Germany, Germany and
// Switzerland, Switzerland and Italy) never share a tone. New World tribes are not
// greyed: they keep their sepia land wash.
export const MINOR_GREYS=Object.freeze(['#d2d2cd','#6e706b','#e9e9e4','#4f514d','#8f918b','#b3b4af']);
// One lookup per drawing pass: id -> grey, for Old World minors only.
export function minorShades(s){
 const tribes=new Set(tribalCountries(s)),shades=new Map();
 for(const id of Object.keys(s.minors??{}))if(!tribes.has(id))shades.set(id,MINOR_GREYS[shades.size%MINOR_GREYS.length]);
 return shades;
}
