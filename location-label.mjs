import {TERRAIN,GOODS} from './rules.mjs';
import {prospected} from './world.mjs';
const words=s=>s.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());
export function tileLabel(state,id,nation=state.player){
 const tile=state.tiles.find(t=>t.id===id);if(!tile)return 'Unknown location';
 const province=state.provinces.find(p=>p.id===tile.province),town=state.tiles.find(t=>t.id===province?.town);
 if(province?.town===tile.id)return province.name+' town';
 const direction=town?[tile.y<town.y?'northern':tile.y>town.y?'southern':'',tile.x<town.x?'western':tile.x>town.x?'eastern':''].filter(Boolean).join(' '):'';
 const terrain=prospected(state,nation,tile)&&tile.resource?words(tile.resource):TERRAIN[tile.terrain]??'Land';
 return terrain+' · '+(direction?direction+' ':'')+(province?.name??'unnamed province');
}
// Reports store ids ("1 timber: italy to france", "engineer recruited"); show names.
function reportNames(state){
 const names=new Map(GOODS.map(g=>[g,words(g)]));
 for(const group of [state.nations,state.minors])for(const [id,n] of Object.entries(group??{}))names.set(id,n?.name??words(id));
 return names;
}
export function reportText(state,text){
 const names=reportNames(state);
 return text.replace(/\b[a-z][a-zA-Z]*\b/g,w=>names.get(w)??w).replace(/^[a-z]/,c=>c.toUpperCase()).replace(/(?:port:)?\b\d{1,3},\d{1,3}\b/g,id=>state.tiles.some(t=>t.id===id.replace('port:',''))?tileLabel(state,id.replace('port:','')):id);
}
