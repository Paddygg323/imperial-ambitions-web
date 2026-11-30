// A presentation-only sample of the attacked province. Never changes tactical
// terrain, movement, cover, deployment, RNG or information about mineral deposits.
import {neighbourIds} from './world.mjs';

export function provinceLandscapeKind(tile){
 const t=tile.terrain;
 if(t===8)return 'mountain';
 if(t===6||t===7)return 'hill';
 if(t===9)return 'marsh';
 if(t===10)return 'sand';
 if(t===11||t===17)return 'tundra';
 if(t===12||t===14)return 'wood';
 if([1,4,15,16].includes(t))return 'field';
 return 'grass';
}
export function provinceBattleScenery(state,province){
 const tiles=state.tiles.filter(t=>t.province===province).sort((a,b)=>a.y-b.y||a.x-b.x);
 const name=state.provinces.find(p=>p.id===province)?.name??'';
 if(!tiles.length)return {province,name,tone:'grass',edges:[]};
 const world=new Set(state.tiles.map(t=>t.id));
 const xs=tiles.map(t=>t.x+(t.y%2)*.5),ys=tiles.map(t=>t.y*.866);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const counts={};for(const t of tiles){const kind=provinceLandscapeKind(t);counts[kind]=(counts[kind]??0)+1;}
 const tone=['sand','tundra','marsh'].find(k=>(counts[k]??0)/tiles.length>=.4)??'grass';
 const edges=[];
 for(const side of ['north','east','south','west']){
  const horizontal=side==='north'||side==='south',count=horizontal?9:6;
  for(let i=0;i<count;i++){
   const along=(i+.5)/count;
   const px=horizontal?minX+(maxX-minX)*along:side==='west'?minX:maxX;
   const py=horizontal?(side==='north'?minY:maxY):minY+(maxY-minY)*along;
   let nearest=tiles[0],distance=Infinity;
   for(const t of tiles){const d=(t.x+(t.y%2)*.5-px)**2+(t.y*.866-py)**2;if(d<distance){distance=d;nearest=t;}}
   const kind=provinceLandscapeKind(nearest),coastal=neighbourIds(nearest).some(id=>!world.has(id));
   edges.push({side,along,kind,coastal,source:nearest.id,variant:Math.abs(nearest.x*13+nearest.y*7)%3});
  }
 }
 return {province,name,tone,edges};
}

// The outside surround is separate from the clickable battlefield. Decorations
// never masquerade as tactical obstacles or intercept a retreat/edge-cell tap.
export function battleSceneryMarkup(scenery,size){
 const allowed=new Set(['grass','hill','mountain','marsh','sand','tundra','wood','field']);
 const sprites=(scenery?.edges??[]).filter(e=>allowed.has(e.kind)&&['north','east','south','west'].includes(e.side)&&Number.isFinite(e.along)).map(e=>{
  const horizontal=e.side==='north'||e.side==='south',along=Math.max(0,Math.min(1,e.along))*100;
  const at=horizontal?`left:${along}%;${e.side==='north'?'top':'bottom'}:0`:`top:${along}%;${e.side==='west'?'left':'right'}:0`;
  const frame={hill:0,mountain:2,wood:e.variant===0?4:3,marsh:5}[e.kind];
  const background=frame===undefined?'':`background-position:${frame%3*50}% ${Math.floor(frame/3)*100}%;`;
  return `<span class="battle-edge edge-${e.side} edge-${e.kind}${e.coastal?' coastal':''}" data-edge-kind="${e.kind}" style="${at};--edge-size:${size*(3.1+(e.variant??0)*.17)}px;${background}"></span>`;
 }).join('');
 return `<div class="battle-scenery" aria-hidden="true">${sprites}</div>`;
}
