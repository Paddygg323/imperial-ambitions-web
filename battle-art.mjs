// Painted ornaments describe existing tactical cells; never generate terrain.
export function coverFrame(terrain,tile){
 if(terrain===1)return [0,1,3][Math.abs(tile*13+Math.floor(tile/29)*7)%3];
 if(terrain===2)return [2,0,2][Math.abs(tile*17+Math.floor(tile/29))%3];
 return terrain===3?4:terrain===4?5:null;
}
export function battleTerrainArt(terrain,tile){
 const frame=coverFrame(terrain,tile);if(frame===null)return '';
 const width=86+(tile*11%15),x=(tile*7%9)-4,y=(tile*3%7)-3;
 return `<span class="battle-terrain-art painted-cover cover-${frame}" aria-hidden="true" style="--cover-x:${x}%;--cover-y:${y}%;--cover-size:${width}%;background-position:${frame%3*50}% ${Math.floor(frame/3)*100}%"></span>`;
}
export function battleWallArt({health,gate,level=1,tower=false}){
 const frame=!health?3:gate?1:tower?2:0,damaged=health>0&&health<[0,150,200,300][level];
 return `<span class="battle-wall-art fort-paint fort-level-${level} ${health?'':'ruined'} ${damaged?'damaged':''}" aria-hidden="true" style="background-position:${frame%2*100}% ${Math.floor(frame/2)*100}%"></span>`;
}

// Paddy, 21 December 2026: "The walls arent even facing the right way." The fort line
// zigzags down one hex column; one painted piece per hex read as a row of slats. The wall
// is now laid along the line itself: from each wall hex's centre a section runs to the next
// row's centre, painted with its outer face towards the attackers on the left
// (fort-walls.png: plain wall, gatehouse, breach). Each half belongs to its own row's
// wall section, so a breach shows only where that section has fallen.
const WALL_WIDTH=[0,.46,.5,.55],WALL_FULL=[0,150,200,300];
export function battleFortWalls(b,size){
 const f=b.fortification;if(!f)return '';
 const centre=row=>({x:f.column*size+(row%2)*size/2+size/2,y:row*size*.86+size/2});
 const health=row=>f.segments[Math.floor(row/2)]??0;
 const width=size*WALL_WIDTH[f.level];let pieces='';
 const piece=(o,length,angle,row,half)=>{const h=health(row),frame=h>0?0:2,damaged=h>0&&h<WALL_FULL[f.level];
  pieces+=`<span class="fort-wall-piece fort-level-${f.level} ${h>0?'':'ruined'} ${damaged?'damaged':''}" style="left:${(o.x-width/2).toFixed(1)}px;top:${o.y.toFixed(1)}px;width:${width.toFixed(1)}px;height:${(length+1).toFixed(1)}px;transform:rotate(${angle.toFixed(2)}deg);background-position:${frame*50}% ${half*100}%"></span>`;};
 for(let row=1;row+1<b.height;row++){
  const a=centre(row),z=centre(row+1),dx=z.x-a.x,dy=z.y-a.y,length=Math.hypot(dx,dy),angle=Math.atan2(-dx,dy)*180/Math.PI;
  // Both halves run a little past the bend so neighbouring sections overlap at the corner.
  const e=width*.3,ux=dx/length,uy=dy/length;
  piece({x:a.x-ux*e,y:a.y-uy*e},length/2+e,angle,row,0);piece({x:(a.x+z.x)/2,y:(a.y+z.y)/2},length/2+e,angle,row+1,1);
 }
 // Gatehouses (rows 5, 7 and 9, where defenders may pass) stand over the line upright.
 for(const row of [5,7,9]){if(!(health(row)>0))continue;const c=centre(row),w=size*.6,h=w*1.14;
  pieces+=`<span class="fort-gatehouse fort-level-${f.level}" style="left:${(c.x-w*.55).toFixed(1)}px;top:${(c.y-h*.62).toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px"></span>`;}
 return `<div class="battle-fort-walls" aria-hidden="true">${pieces}</div>`;
}
