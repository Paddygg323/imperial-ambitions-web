import {ARMY,unitAvailable} from './rules.mjs';
import {aiPolicy} from './ai-policy.mjs';

const cavalry=d=>d?.category>=5&&d.category<=7;
const mobileGun=d=>d?.category===8;
const strength=d=>d.defence+d.firepower+d.melee;

// ignoreHorses: plan a unit (and earmark its horses for import) without current stock.
export function recruitChoices(s,id,purpose,{ignoreHorses=false}={}){
 const nation=s.nations[id];
 const available=Object.entries(ARMY).filter(([key,d])=>(
  d.category===2||cavalry(d)||mobileGun(d)||d.category===9
 )&&unitAvailable(nation,key,'army'));
 // Enlistment deducts horses immediately, including for regiments still queued.
 const affordable=available.filter(([,d])=>ignoreHorses||(d.cost.goods.horses??0)<=(nation.stock.horses??0))
  .sort(([,a],[,b])=>b.era-a.era||strength(b)-strength(a)||Number(b.category===6)-Number(a.category===6));
 const horsemen=affordable.filter(([,d])=>cavalry(d));
 const guns=affordable.filter(([,d])=>mobileGun(d));
 const firearms=affordable.filter(([,d])=>d.category===2);
 const heavy=affordable.filter(([,d])=>d.category===9);
 const forces=[
  ...s.armies.filter(u=>u.owner===id&&u.hp>0),
  ...s.construction.filter(c=>c.owner===id&&c.kind==='army')
 ];
 // rebuild choice, owner to review: alternate using living and queued units.
 const {mix}=aiPolicy(s,id);
 const preferGuns=mix==='guns'||mix!=='cavalry'&&forces.filter(u=>mobileGun(ARMY[u.type])).length<forces.filter(u=>cavalry(ARMY[u.type])).length;
 const mobileForce=preferGuns?[...guns,...horsemen]:[...horsemen,...guns];
 const support=purpose==='attack-fort'&&!available.some(([,d])=>mobileGun(d))?heavy:[];
 const fieldForce=mix==='firearms'?[...firearms,...mobileForce,...support]:[...mobileForce,...support,...firearms];
 return purpose==='defend'?[...heavy,...fieldForce]:fieldForce;
}
