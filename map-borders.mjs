import {neighbourIds} from './world.mjs';

// Only shared, surveyed land edges are political boundaries. Do not trace each
// resource tile, duplicate the coastline, or expose an unexplored province.
// drawnIds adds land glimpsed beyond the frontier: an edge is drawn where both sides are
// on the map and at least one is explored (Paddy, 14 December 2026: "I cant see where it
// ends and tribe lands begin").
export function provinceBorderEdges(tiles,index,visibleIds,drawnIds=visibleIds){
 const edges=[];
 for(const tile of tiles){
  if(!drawnIds.has(tile.id))continue;
  for(const id of neighbourIds(tile)){
   const other=index.get(id);
   if(!other||id<tile.id||!drawnIds.has(id)||!(visibleIds.has(id)||visibleIds.has(tile.id))||other.province===tile.province)continue;
   edges.push({tile,other,national:tile.owner!==other.owner});
  }
 }
 return edges;
}

export function drawProvinceBorders(ctx,edges,screen,scale,ownershipColor){
 const groups=new Map(),national=[];
 for(const edge of edges){
  const a=screen(edge.tile),b=screen(edge.other),dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
  const nx=dx/len,ny=dy/len,mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
  const segment={...edge,nx,ny,x1:mx-ny*scale*.2887,y1:my+nx*scale*.2887,x2:mx+ny*scale*.2887,y2:my-nx*scale*.2887};
  if(edge.national)national.push(segment);
  else{
   if(!groups.has(edge.tile.owner))groups.set(edge.tile.owner,[]);
   groups.get(edge.tile.owner).push(segment);
  }
 }
 const line=(e,offset=0)=>{ctx.moveTo(e.x1+e.nx*offset,e.y1+e.ny*offset);ctx.lineTo(e.x2+e.nx*offset,e.y2+e.ny*offset);};
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 // Owner-approved option 5: a translucent band around a crisp national-colour
 // line. Stroke each owner's whole path together so junctions do not darken.
 const width=scale<20?.65:1;
 for(const [owner,segments] of groups){
  const color=ownershipColor(owner);ctx.beginPath();for(const edge of segments)line(edge);
  ctx.strokeStyle=color;ctx.lineWidth=14*width;ctx.globalAlpha=.30;ctx.stroke();
  ctx.globalAlpha=1;ctx.strokeStyle='#242b20';ctx.lineWidth=4.8*width;ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=2.8*width;ctx.stroke();
 }
 // Country colours take priority at junctions, on their respective sides.
 const band=Math.max(.85,Math.min(3.5,scale*.065));
 for(const edge of national){
  ctx.beginPath();line(edge);ctx.strokeStyle='#263b32';ctx.lineWidth=band*2+.8;ctx.stroke();
  ctx.beginPath();line(edge,-band/2);ctx.strokeStyle=ownershipColor(edge.tile.owner);ctx.lineWidth=band;ctx.stroke();
  ctx.beginPath();line(edge,band/2);ctx.strokeStyle=ownershipColor(edge.other.owner);ctx.lineWidth=band;ctx.stroke();
 }
 ctx.restore();
}

// New World ownership wash (see map.mjs). Colonies keep their artwork with a faint
// tint of the owner's colour; land tribes still hold is shaded sepia and hatched, so it
// reads as "not yet taken" whatever the player's colour. Unseen tiles are never marked.
export function drawNewWorldOwnership(ctx,s,visibleIds,screen,scale,hex,w,h){
 const oldWorld=new Map(s.provinces.map(p=>[p.id,!!p.old]));
 const tribal=new Path2D(),colonies=new Map();
 const r=scale*.5774,hexPath=(path,x,y)=>{for(let i=0;i<6;i++){const a=(i*60-30)*Math.PI/180,px=x+Math.cos(a)*r,py=y+Math.sin(a)*r;i?path.lineTo(px,py):path.moveTo(px,py);}path.closePath();};
 for(const t of s.tiles){
  if(!visibleIds.has(t.id)||oldWorld.get(t.province)!==false||!t.owner)continue;
  const p=screen(t);if(p.x<-scale||p.y<-scale||p.x>w+scale||p.y>h+scale)continue;
  const power=s.nations[t.owner];
  if(power&&power.alive!==false){if(!colonies.has(power.color))colonies.set(power.color,new Path2D());hexPath(colonies.get(power.color),p.x,p.y);}
  else hexPath(tribal,p.x,p.y);
 }
 ctx.save();
 for(const [color,path] of colonies){ctx.globalAlpha=.16;ctx.fillStyle=color;ctx.fill(path);}
 ctx.globalAlpha=.22;ctx.fillStyle='#4a2f17';ctx.fill(tribal);
 ctx.clip(tribal);ctx.globalAlpha=.30;ctx.strokeStyle='#3b2812';ctx.lineWidth=Math.max(.8,scale*.022);
 const step=Math.max(6,scale*.16);ctx.beginPath();
 for(let x=-h;x<w+h;x+=step){ctx.moveTo(x,0);ctx.lineTo(x+h,h);}
 ctx.stroke();
 ctx.restore();
}
