// Sleeping civilians, defending armies and standing fleet missions need no prompt. Home ships are the standing trade fleet.
export function availableUnits(s,id=s.player){
 const queue=[];
 for(const type of ['explorer','engineer','railBuilder','builder'])for(const u of s.civilians.filter(u=>u.owner===id&&u.type===type&&!u.order&&!u.sleep))queue.push({kind:'civilian',id:u.id,tile:u.tile});
 for(const province of new Set(s.armies.filter(u=>u.owner===id&&!u.order&&!u.defending).map(u=>u.province))){const units=s.armies.filter(u=>u.owner===id&&u.province===province&&!u.order&&!u.defending);queue.push({kind:'army',id:units[0].id,units:units.map(u=>u.id),tile:s.provinces.find(p=>p.id===province)?.town});}
 for(const location of new Set(s.ships.filter(u=>u.owner===id&&u.location!=='home'&&!u.order&&!u.sleep&&(u.waitTurn===undefined||u.waitTurn!==s.turn)).map(u=>u.location))){const ships=s.ships.filter(u=>u.owner===id&&u.location===location&&!u.order&&!u.sleep&&(u.waitTurn===undefined||u.waitTurn!==s.turn));queue.push({kind:'fleet',id:ships[0].id,ships:ships.map(u=>u.id),location});}
 return queue;
}

// Selection is explicit: group IDs never carry over from another unit type.
export function selectedUnitGroup(s,{civilian,armySelection=[],fleetSelection=[]}){
 if(civilian){const u=s.civilians.find(u=>u.id===civilian&&u.owner===s.player);return u?{kind:'civilian',units:[u]}:null;}
 const ships=s.ships.filter(u=>u.owner===s.player&&fleetSelection.includes(u.id));if(ships.length)return {kind:'fleet',units:ships};
 const armies=s.armies.filter(u=>u.owner===s.player&&armySelection.includes(u.id));return armies.length?{kind:'army',units:armies}:null;
}
export function nextAvailableUnit(s,selected=null){
 const queue=availableUnits(s);if(!selected)return queue[0];
 const ids=new Set(selected.units.map(u=>u.id)),index=queue.findIndex(g=>g.kind===selected.kind&&(g.units??g.ships??[g.id]).some(id=>ids.has(id)));
 return queue[(index+1)%queue.length];
}
export function unitControlState(s,group){
 const locked=!!(s.turnPhase||s.market||s.pendingDiplomacy||s.outcome),units=group?.units??[];
 const busy=units.some(u=>u.order||(u.waitTurn!==undefined&&u.waitTurn===s.turn));
 return {next:!locked&&availableUnits(s).length>0,wait:!locked&&units.length>0&&!busy,sleep:!locked&&units.length>0&&!busy,cancel:!locked&&busy};
}
export function unitControlCommand(s,group,action){
 if(!unitControlState(s,group)[action])throw Error('Select an available unit or cancel its current orders first');
 if(group.kind==='civilian')return action==='cancel'?{type:'cancelCivilian',unit:group.units[0].id}:{type:'civilian',unit:group.units[0].id,job:action};
 return {type:group.kind, [group.kind==='army'?'units':'ships']:group.units.map(u=>u.id),job:action==='sleep'?'defend':action==='wait'&&group.kind==='army'?'done':action};
}
export function wakeSelectedCommands(s,group){
 if(!group||s.turnPhase||s.market||s.pendingDiplomacy||s.outcome)return [];
 const units=group.units.filter(u=>group.kind==='army'?u.defending&&(!u.order||u.order.job==='defend'):u.sleep&&!u.order);
 if(!units.length)return [];
 return group.kind==='civilian'?[{type:'civilian',unit:units[0].id,job:'wake'}]:[{type:group.kind,[group.kind==='army'?'units':'ships']:units.map(u=>u.id),job:'wake'}];
}
