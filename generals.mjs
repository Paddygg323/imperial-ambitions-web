// Paddy, 21 December 2026: "Give one general every 12 troops recruited". The original
// manual says only "Generals are automatically awarded to you as regiment and army size
// increases"; its thresholds are not recovered, so this is the owner's rule.
export const REGIMENTS_PER_GENERAL=12;
const isRegiment=u=>u.type!=='general';
// Count one recruited regiment. Saves from before this rule start counting from the
// regiments the nation has now, so long-running campaigns are not left without generals.
export function countRecruit(s,id){
 const n=s.nations[id];startCount(s,id);n.recruited+=1;
}
function startCount(s,id){
 const n=s.nations[id];
 if(n.recruited===undefined){n.recruited=s.armies.filter(u=>u.owner===id&&isRegiment(u)).length;n.generalsAwarded=0;}
 n.generalsAwarded??=0;
}
// Award every general now due, at the capital, defending. Returns construction reports.
export function awardGenerals(s,id,{nextId,capitalProvince}){
 const n=s.nations[id];startCount(s,id);const reports=[];
 while(Math.floor(n.recruited/REGIMENTS_PER_GENERAL)>n.generalsAwarded){
  n.generalsAwarded+=1;
  s.armies.push({id:nextId(s,'a'),owner:id,type:'general',province:capitalProvince,hp:100,experience:0,defending:true,order:null});
  reports.push({kind:'construction',general:true,text:`A general has joined the army at the capital (one for every ${REGIMENTS_PER_GENERAL} regiments recruited; ${n.recruited} so far).`});
 }
 return reports;
}
