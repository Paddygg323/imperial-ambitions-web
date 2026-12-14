// Original InitialMilitia4fe818..4fea24, Great Power capital grant by the raw
// Military Head Start setting (simulation+0x8c, menu setting 24) and human
// ownership. Executed cases: outputs/Native-starting-armies-audit.json.
const GRANTS={
 human:[['knight','knight','knight'],['knight','knight','pikeman'],['arquebusier','knight','pikeman'],['bowman','knight','levy'],['levy']],
 ai:[['bowman'],['bowman','knight','levy'],['pikeman','knight','arquebusier'],['pikeman','knight','arquebusier'],['pikeman','knight','arquebusier']],
};
export function greatPowerStartingArmy({difficulty=2,human}){
 if(!Number.isInteger(difficulty)||difficulty<0||difficulty>4||typeof human!=='boolean')throw Error('Invalid military head start');
 return [...GRANTS[human?'human':'ai'][difficulty]];
}
