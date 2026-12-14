// Paddy, 12 December 2026: "I think a gloomy black would look better"; then "gradually
// fade into foggyness"; then, 14 December: "now the whole map feels misty ... Im finding it
// hard to decide where to attack next" and chose a dark chart with a narrow edge, the ring
// just beyond the frontier glimpsed with its towns and resources. Then: "75% of the time no
// glimpsed terrain 15% one tile of mist with a slight glimpse of what is behind ... 10% 1
// tile fully revealed. All instances should have the clear cloured border shown". Each
// frontier cell draws its lot from its position and the campaign, so it never changes
// between turns; beyond the first ring everything is near-black. The
// fog is painted once per change of knowledge into a small world-sized canvas, softened a
// little, and drawn scaled up, so panning costs one drawImage.
const K=5,PAD=2,WIDTH=108,HEIGHT=60;
const SHADES={
 terrain:['#3a4246','#14181a','#0b0d0e','#08090a','#060708'],
 atlas:['#4a4234','#1c1914','#100e0b','#0c0a08','#0c0a08'],
};
const ALPHA=[.9,.95,.98,.99,1],MIST=.66;
export const GLIMPSE_ODDS=Object.freeze({dark:.75,mist:.15,clear:.10});
const patch=(x,y)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)>>>0;h=Math.imul(h^h>>>13,1274126177)>>>0;return ((h^h>>>16)>>>0)/4294967296;};
// A border's lot: 'dark' (75%), 'mist' (15%) or 'clear' (10%), fixed per campaign. Paddy:
// "it should be done by border not by cell as itll look bazarre if we have 1/4 tiles
// showing on a border", so every frontier cell of one unexplored province (or sea zone)
// shares its lot.
export function borderLot(s,key){let h=(s.preferenceSeed??0)>>>0;for(const c of String(key))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;const r=patch(h&0xffff,h>>>16);return r<GLIMPSE_ODDS.dark?'dark':r<GLIMPSE_ODDS.dark+GLIMPSE_ODDS.mist?'mist':'clear';}
export function frontierLot(s,x,y,provinceAt){const id=x+','+y;return borderLot(s,provinceAt?.get(id)??s.seas?.cellZones?.[id]??id);}
let cache=null;
const neighbours=(x,y)=>{const odd=y%2;return [[x-1,y],[x+1,y],[x-1+odd,y-1],[x+odd,y-1],[x-1+odd,y+1],[x+odd,y+1]];};
export function fogLayer(s,knownSea,visibleIds,atlas){
 const key=(atlas?'a':'t')+visibleIds.size+'|'+(s.preferenceSeed??0)+'|'+[...knownSea].sort().join(',');
 const provinceAt=new Map(s.tiles.map(t=>[t.id,t.province])),lot=(x,y)=>frontierLot(s,x,y,provinceAt);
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
  const kind=d===1?lot(x,y):'dark';if(kind==='clear')continue;
  g.globalAlpha=kind==='mist'?MIST:ALPHA[level];g.fillStyle=kind==='mist'?'#3a4246':shade[level];g.beginPath();
  for(let i=0;i<6;i++){const a=(i*60-30)*Math.PI/180;i?g.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r):g.moveTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r);}
  g.fill();
 }
 // Soften once more where the browser supports canvas filters; scaling up smooths the rest.
 let soft=canvas;
 if('filter' in g){soft=document.createElement('canvas');soft.width=canvas.width;soft.height=canvas.height;const b=soft.getContext('2d');b.filter=`blur(${K*.5}px)`;b.drawImage(canvas,0,0);}
 const glimpse=new Set();for(const t of s.tiles){const d=t.x<WIDTH&&t.y<HEIGHT?dist[at(t.x,t.y)]:255;if(d===1&&lot(t.x,t.y)!=='dark')glimpse.add(t.id);}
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
