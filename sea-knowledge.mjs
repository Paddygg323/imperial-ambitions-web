// A frontier is planning metadata, never a selectable or visible destination.
// Only the end-of-turn fleet position charts its immediately adjacent seas.
export function seaKnowledge(s,id=s.player){
 const known=new Set(s.nations[id].seenSea??[]);
 for(const z of s.seas?.zones??[])if((z.cells??[]).some(c=>Number(c.split(',')[0])>=60))known.add(z.id);
 // Recover the occupied sea in an older save, but never its neighbours or an
 // order's preview destination. This does not mutate persisted exploration.
 const zones=new Set(s.seas?.zones.map(z=>z.id)??[]);
 for(const ship of s.ships??[])if(ship.owner===id&&zones.has(ship.location))known.add(ship.location);
 const frontier=new Set();for(const z of s.seas?.zones??[])if(known.has(z.id))for(const next of z.adjacent)if(!known.has(next))frontier.add(next);
 return {known,frontier};
}
