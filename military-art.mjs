import {ARMY,nameOf} from './rules.mjs';
// Appearance is supplied from the army owner's country, never its location.
export const NATIVE_MILITARY_ATLAS=Object.freeze({width:2172,height:724,frame:724,url:'./assets/native-regiments-v1.png'});
export const NATIVE_MILITARY_PORTRAITS=Object.freeze({levy:{name:'Clubmen',rect:[130,80,444,630]},bowman:{name:'Archers',rect:[796,5,556,705]},pikeman:{name:'Spearmen',rect:[1481,72,639,638]}});
const nativePortraits=NATIVE_MILITARY_PORTRAITS;
export function militaryName(type,native=false){return native&&nativePortraits[type]?nativePortraits[type].name:nameOf(type);}
// Presentation only: one original painted portrait for each regiment type.
// Keep the atlas order explicit; object ordering in the rules is not an art contract.
export const MILITARY_ATLAS = Object.freeze({width:1374,height:1145,frame:229,url:'./assets/royal-regiments.png'});
export const MILITARY_TYPES = Object.freeze([
 'levy','caliverman','skirmisher','sharpshooter','pikeman','halberdier',
 'regular','rifleInfantry','arquebusier','musketeer','grenadier','guard',
 'bowman','general','squire','cossack','hussar','scout',
 'knight','lancer','harquebusier','cuirassier','carbineCavalry','horseArtillery',
 'lightArtillery','fieldArtillery','culverin','royalArtillery','heavyArtillery','siegeGun'
]);
// Measured alpha bounds. Generated subjects are not aligned to a perfect grid;
// explicit rectangles keep neighbouring feet and gun barrels out of portraits.
export const MILITARY_RECTS = Object.freeze([
 [66,22,114,206],[284,42,150,186],[500,44,149,180],[735,32,149,196],[971,33,99,193],[1203,28,119,200],
 [46,269,157,190],[275,260,151,199],[496,270,152,191],[712,264,170,199],[956,256,144,205],[1207,258,132,204],
 [48,489,131,204],[239,495,194,196],[474,499,175,193],[696,505,183,186],[929,486,189,206],[1172,509,171,184],
 [24,726,168,197],[238,730,193,192],[468,738,185,185],[688,727,180,197],[919,730,172,193],[1147,755,205,163],
 [16,974,181,143],[228,975,180,142],[437,973,202,144],[665,974,194,144],[892,974,211,143],[1127,968,227,150]
].map(Object.freeze));
export function militarySprite(type){return Math.max(0,MILITARY_TYPES.indexOf(type));}
export function militaryPortrait(type,native=false){
 const variant=native&&nativePortraits[type],a=variant?NATIVE_MILITARY_ATLAS:MILITARY_ATLAS;
 const [x,y,w,h]=variant?variant.rect:MILITARY_RECTS[militarySprite(type)],pw=w/a.frame*100,ph=h/a.frame*100;
 // A shared foot anchor preserves body scale despite the bow's higher tip.
 const top=variant?(710-h)/a.frame*100:(100-ph)/2;
 return `<span class="military-portrait${variant?' native-regiment':''}" aria-hidden="true"><span class="military-paint" style="width:${pw}%;height:${ph}%;left:${(100-pw)/2}%;top:${top}%;${variant?`background-image:url('${a.url}');`:''}background-size:${a.width/w*100}% ${a.height/h*100}%;background-position:${x/(a.width-w)*100}% ${y/(a.height-h)*100}%"></span></span>`;
}
export function drawMilitarySprite(ctx,image,type,x,y,size){
 if(!image?.complete||!image.naturalWidth)return false;
 const [sx,sy,w,h]=MILITARY_RECTS[militarySprite(type)],dw=w/MILITARY_ATLAS.frame*size,dh=h/MILITARY_ATLAS.frame*size;
 ctx.drawImage(image,sx,sy,w,h,x-dw/2,y-dh/2,dw,dh);
 return true;
}

// Small painted formations share the actual regiment's portrait. Numbers of
// figures are an illustration convention, never a troop-count simulation.
export function battleFormation(type,native=false){
 const category=ARMY[type]?.category??0;
 const positions=category>=8||category===4?[[50,49,95]]:category>=5?[[33,34,73],[66,58,73]]:[[31,29,59],[68,36,59],[48,66,59]];
 // Reuse the same painted source at a fixed scale. Three clipped layers retain
 // the face/body silhouette; only lower-leg rotations change during a stride.
 const portrait=militaryPortrait(type,native),parts=category>=8?portrait:`<span class="pose-part pose-upper">${portrait}</span><span class="pose-part pose-leg-left">${portrait}</span><span class="pose-part pose-leg-right">${portrait}</span>`;
 return `<span class="battle-formation formation-${category}" aria-hidden="true">${positions.map(([x,y,size],i)=>`<span class="formation-figure" style="left:${x}%;top:${y}%;width:${size}%;height:${size}%;--step-delay:${-i*.12}s"><span class="battle-facing"><span class="battle-pose">${parts}</span></span></span>`).join('')}</span>`;
}
