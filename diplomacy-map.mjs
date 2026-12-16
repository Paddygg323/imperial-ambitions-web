import {unchartedOrnament} from './atlas-ornament.mjs';
import {tradeRelation} from './trade-relations.mjs';
import {visible} from './world.mjs';
import {atWar,diplomaticCountries} from './diplomacy.mjs';
import {campaignFavouredPartner} from './campaign-external-resources.mjs';
import {nationEmblem} from './heraldry.mjs';
import {minorShades} from './minor-shades.mjs';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function countryName(s,id){return (s.nations[id]?.name??s.minors?.[id]?.name??id).replace(/^./,c=>c.toUpperCase());}
export function independentNewWorld(s,id){return !s.nations[id]&&s.provinces.some(p=>p.owner===id&&!p.old)&&!s.provinces.some(p=>p.owner===id&&p.old);}
// Paddy, 16 December 2026: "On the diplomacy map we should see all of nations we
// have vision on their capital". A country whose capital we can see (and which still
// holds it) is drawn whole; other land appears only where the player has seen it.
export function diplomacyShownTiles(s){
 const ix=new Map(s.tiles.map(t=>[t.id,t])),whole=new Set();
 for(const [id,c] of [...Object.entries(s.nations),...Object.entries(s.minors??{})]){const t=ix.get(c?.capital);if(t&&t.owner===id&&visible(s,s.player,t))whole.add(id);}
 return new Set(s.tiles.filter(t=>visible(s,s.player,t)||whole.has(t.owner)).map(t=>t.id));
}
export function diplomacyMap(s,selected,options={}){
 const groups=new Map(),countries=diplomaticCountries(s),greys=minorShades(s),shown=diplomacyShownTiles(s);
 for(const t of s.tiles){
  if(!shown.has(t.id))continue;const group=groups.get(t.owner)??{paths:[],tiles:[],edges:new Map()},x=(t.x+(t.y%2)*.5)*10,y=t.y*Math.sqrt(3)*5;
  const points=Array.from({length:6},(_,i)=>{const a=(i*60-30)*Math.PI/180;return [(x+Math.cos(a)*10/Math.sqrt(3)).toFixed(3),(y+Math.sin(a)*10/Math.sqrt(3)).toFixed(3)].join(',');});
  group.paths.push('M'+points.join('L')+'Z');
  for(let i=0;i<6;i++){const a=points[i],b=points[(i+1)%6],key=[a,b].sort().join('|');if(group.edges.has(key))group.edges.delete(key);else group.edges.set(key,'M'+a+'L'+b);}
  group.tiles.push({x,y});groups.set(t.owner,group);
 }
 const view='-8 -8 1100 540';
 let html='<section class="diplomacy-atlas menu-paper"><div class="atlas-controls">';
 html+=`${options.tools??''}</div><div class=atlas-mode-label>${({relations:'Relations with '+esc(countryName(s,s.player)),partners:'Favoured trade partners'})[options.view]??'Political control'}<span class="atlas-selection"> · ${esc(countryName(s,selected))} selected</span></div><div class="atlas-pan-hint" id="atlas-pan-hint">Drag to move across the map · tap a nation to select</div><div class="atlas-viewport" role="region" tabindex="0" aria-label="Scrollable world map" aria-describedby="atlas-pan-hint"><svg viewBox="${view}" role="group" aria-label="Political world map" class="political-map"><defs><clipPath id="atlas-region"><rect x="-8" y="-8" width="1100" height="540"/></clipPath><filter id="atlas-pigment" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".32" numOctaves="3" seed="7" result="grain"/><feColorMatrix in="grain" type="saturate" values="0"/><feComponentTransfer result="paper"><feFuncR type="linear" slope=".30" intercept=".80"/><feFuncG type="linear" slope=".30" intercept=".80"/><feFuncB type="linear" slope=".30" intercept=".80"/><feFuncA type="table" tableValues="1 1"/></feComponentTransfer><feBlend in="SourceGraphic" in2="paper" mode="multiply" result="ink"/><feComposite in="ink" in2="SourceGraphic" operator="in"/></filter><pattern id="atlas-grid" width="100" height="86.6" patternUnits="userSpaceOnUse"><path d="M100 0H0V86.6" fill="none" stroke="#805823" stroke-opacity=".18" stroke-width=".6"/></pattern></defs><g clip-path="url(#atlas-region)"><rect x="-8" y="-8" width="1100" height="540" fill="#ebd4a1" fill-opacity=".2"/><rect x="-8" y="-8" width="1100" height="540" fill="url(#atlas-grid)"/>`;
 for(const [id,group] of groups){const name=countryName(s,id),r=tradeRelation(s,s.player,id),partner=s.nations[id]?null:campaignFavouredPartner(s,id),base=s.nations[id]?.color??greys.get(id)??(independentNewWorld(s,id)?'#a98c61':'#c8bf93'),color=options.view==='relations'?(id===s.player?'#bf873b':atWar(s,s.player,id)?'#b84e35':r>=170?'#4b864f':r>=100?'#9ba759':'#c3a35e'):options.view==='partners'&&!s.nations[id]?(s.nations[partner]?.color??'#c8bf93'):base,reason=options.eligibility?.[id],marker=options.markers?.[id];html+=`<g role="button" tabindex="0" aria-label="Select ${esc(name)}" data-action="diplomacyCountry" data-args='${esc(JSON.stringify({id}))}' class="atlas-country ${id===selected?'chosen':''} ${reason?'unavailable':''}"${reason?` aria-description="${esc(reason)}"`:''}><title>${esc(name)}${reason?' — '+esc(reason):''}${options.view==='partners'&&!s.nations[id]?' — Favoured partner: '+esc(partner?countryName(s,partner):'None'):''}</title><path filter="url(#atlas-pigment)" d="${group.paths.join('')}" fill="${esc(color)}" stroke="${esc(color)}" stroke-width=".25"/><path class="country-outline" d="${[...group.edges.values()].join('')}" fill="none" stroke="#263c3b" stroke-width="1" stroke-linejoin="round"/></g>`;}
 for(const [id,group] of groups)html+=countryLabel(s,id,group);
 for(const [id,group] of groups)if(options.markers?.[id])html+=countryMarker(group,options.markers[id],id);
 if(!s.tiles.some(t=>visible(s,s.player,t)&&s.provinces.some(p=>p.id===t.province&&!p.old)))html+=unchartedOrnament();
 html+='</g></svg></div><div class="atlas-directory"><span class="menu-kicker">Nations · select on the map or below</span><div class="atlas-key" aria-label="Countries">';
 for(const id of countries){const name=countryName(s,id),war=atWar(s,s.player,id),allied=(s.alliances??[]).some(p=>p.includes(s.player)&&p.includes(id)),status=id===s.player?'Your empire':war?'At war':allied?'Allied':independentNewWorld(s,id)?'Independent':'At peace';html+=`<button data-action="diplomacyCountry" data-args='${esc(JSON.stringify({id}))}' aria-pressed="${selected===id}" class="country-key">${nationEmblem(id,s.nations[id]?.color??greys.get(id))}<span>${esc(name)}<small>${status}</small></span></button>`;}
 return html+'</div></div>'+(options.view==='relations'?'<div class="relations-legend"><span>Hostile</span><i class="relation-spectrum"></i><span>Warm</span></div>':'')+'</section>';
}
function countryMarker(group,label,id){const x=group.tiles.reduce((a,t)=>a+t.x,0)/group.tiles.length,y=group.tiles.reduce((a,t)=>a+t.y,0)/group.tiles.length,t=[...group.tiles].sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];return `<g class="diplomatic-marker" transform="translate(${t.x} ${t.y+14})" role="button" tabindex="0" data-action="diplomacyInspect" data-args='${esc(JSON.stringify({id}))}' aria-label="Review pending orders for ${esc(id)}"><title>${esc(label)}</title><rect class="diplomatic-marker-hit" x="-22" y="-22" width="44" height="44" fill="transparent" pointer-events="all"/><rect class="diplomatic-marker-icon" x="-8" y="-9" width="16" height="18" rx="2" fill="#ffe4a3" stroke="#80501a"/><path d="M-5 -4h10m-10 4h10m-10 4h7" stroke="#80501a"/></g>`;}

// Keep the touch area at least44 CSS pixels despite SVG viewport scaling.
// The scroll artwork stays small; only its transparent input area grows.
export function fitDiplomacyTargets(root){for(const marker of root.querySelectorAll('.diplomatic-marker')){const matrix=marker.getScreenCTM();if(!matrix)continue;const size=44/Math.hypot(matrix.a,matrix.b),hit=marker.querySelector('.diplomatic-marker-hit');hit.setAttribute('x',-size/2);hit.setAttribute('y',-size/2);hit.setAttribute('width',size);hit.setAttribute('height',size);}}

export function envoyPortrait(id){const i=['france','england','sweden','holland','portugal','spain'].indexOf(id);return i<0?'':`<span class="envoy-portrait" aria-hidden="true" style="--envoy-col:${i%3};--envoy-row:${Math.floor(i/3)}"></span>`;}

// Paddy, 12 December 2026: "On the diplomacy screen the minor nations need names".
// Great Powers keep the large label; Old World minors and New World tribes get a
// smaller one so the six powers still read first.
function countryLabel(s,id,group){const power=!!s.nations[id];if(!power&&!s.minors?.[id]||group.tiles.length<(power?5:2))return '';const size=power?12:9;const x=group.tiles.reduce((a,t)=>a+t.x,0)/group.tiles.length,y=group.tiles.reduce((a,t)=>a+t.y,0)/group.tiles.length,t=[...group.tiles].sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];return `<text x="${t.x}" y="${t.y}" fill="#fff1c8" stroke="#3b281b" stroke-width="${power?2.2:1.7}" paint-order="stroke" text-anchor="middle" font-family="Georgia" font-weight="bold" font-size="${size}"${power?'':' font-style="italic"'} pointer-events="none">${esc(countryName(s,id))}</text>`;}
