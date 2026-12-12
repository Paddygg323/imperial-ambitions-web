// Paddy, 12 December 2026: "native capitals are large towns in the rules 100%".
// A New World native capital (startingCapital outside the Old World) starts as a large
// town, so its owner, native or conqueror, gets the large-town province production and
// the large-town picture. Older saves are brought into line when they load.
export function markNativeCapitals(s){
 const tiles=new Map(s.tiles.map(t=>[t.id,t]));
 for(const p of s.provinces)if(!p.old&&p.startingCapital){const t=tiles.get(p.town);if(t&&!t.townLevel)t.townLevel=1;}
 return s;
}
