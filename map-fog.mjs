// Paddy, 12 December 2026: "The unexplored map needs a graphical update - I think a
// gloomy black would look better", then "I dont like the unexplored land being jet
// black instantly it looks too abrupt can we insteak make is gradually fade into
// foggyness?". Unexplored cells are covered by fog that thickens with distance from
// anything explored: a pale mist at the frontier, deepening to near-black about five
// cells out. The fog is painted once per change of knowledge into a small world-sized
// canvas and drawn scaled up, so its edges stay soft and panning costs one drawImage.
const K=5,PAD=2,WIDTH=108,HEIGHT=60;
const SHADES={
 terrain:['#7d8486','#565d60','#33383b','#1a1d1f','#0b0c0e'],
 atlas:['#9a8f78','#6e6553','#463f33','#26221b','#100e0b'],
};
// Paddy, 14 December 2026: "maybe sometimes we should see a detail around the edges but
// covered in mist?". The first two rings are patchy: each cell's mist varies, so some
// frontier land shows its terrain (never resources, towns or owners) through it.
const ALPHA=[.5,.74,.88,.95,.99],PATCHY=[[.5,.3],[.74,.18]];
const patch=(x,y)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)>>>0;h=Math.imul(h^h>>>13,1274126177)>>>0;return ((h^h>>>16)>>>0)/4294967296;};
let cache=null;
const neighbours=(x,y)=>{const odd=y%2;return [[x-1,y],[x+1,y],[x-1+odd,y-1],[x+odd,y-1],[x-1+odd,y+1],[x+odd,y+1]];};
export function fogLayer(s,knownSea,visibleIds,atlas){
 const key=(atlas?'a':'t')+visibleIds.size+'|'+[...knownSea].sort().join(',');
 if(cache?.key===key)return cache;
 const known=new Uint8Array(WIDTH*HEIGHT),dist=new Uint8Array(WIDTH*HEIGHT).fill(255),queue=[];
 const at=(x,y)=>y*WIDTH+x;
 for(const id of visibleIds){const [x,y]=id.split(',').map(Number);if(x<WIDTH&&y<HEIGHT)known[at(x,y)]=1;}
 for(const z of s.seas?.zones??[])if(knownSea.has(z.id))for(const id of z.cells){const [x,y]=id.split(',').map(Number);if(x<WIDTH&&y<HEIGHT)known[at(x,y)]=1;}
 for(let i=0;i<known.length;i++)if(known[i]){dist[i]=0;queue.push(i);}
 for(let q=0;q<queue.length;q++){const i=queue[q],x=i%WIDTH,y=Math.floor(i/WIDTH);if(dist[i]>=5)continue;
  for(const [nx,ny] of neighbours(x,y)){if(nx<0||ny<0||nx>=WIDTH||ny>=HEIGHT)continue;const j=at(nx,ny);if(dist[j]>dist[i]+1){dist[j]=dist[i]+1;queue.push(j);}}}
 const canvas=document.createElement('canvas');canvas.width=(WIDTH+2*PAD)*K;canvas.height=Math.ceil((HEIGHT*.866+2*PAD)*K);
 const g=canvas.getContext('2d'),shade=SHADES[atlas?'atlas':'terrain'],r=K*.62;
 if(!queue.length){g.fillStyle=shade[4];g.fillRect(0,0,canvas.width,canvas.height);}
 for(let y=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++){
  const d=dist[at(x,y)];if(d===0)continue;const level=Math.min(4,(d===255?5:d)-1);
  const cx=(x+(y%2)*.5+PAD)*K,cy=(y*.866+PAD)*K;
  g.globalAlpha=PATCHY[level]?PATCHY[level][0]+PATCHY[level][1]*patch(x,y):ALPHA[level];g.fillStyle=shade[level];g.beginPath();
  for(let i=0;i<6;i++){const a=(i*60-30)*Math.PI/180;i?g.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r):g.moveTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r);}
  g.fill();
 }
 // Soften once more where the browser supports canvas filters; scaling up smooths the rest.
 let soft=canvas;
 if('filter' in g){soft=document.createElement('canvas');soft.width=canvas.width;soft.height=canvas.height;const b=soft.getContext('2d');b.filter=`blur(${K*.9}px)`;b.drawImage(canvas,0,0);}
 const glimpse=new Set();for(const t of s.tiles){const d=t.x<WIDTH&&t.y<HEIGHT?dist[at(t.x,t.y)]:255;if(d>=1&&d<=2)glimpse.add(t.id);}
 cache={key,canvas:soft,glimpse};
 return cache;
}
// Draw the fog for the current camera. `screen` maps a world tile {x,y} to the canvas.
export function drawFog(ctx,fog,screen,scale){
 const origin=screen({x:-PAD,y:0});const top=origin.y-PAD*scale;
 ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 ctx.drawImage(fog.canvas,origin.x,top,fog.canvas.width/K*scale,fog.canvas.height/K*scale);
 ctx.restore();
}
