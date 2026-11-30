import {visible,prospected} from './world.mjs';

// A survey result, not a prediction about concealed deposits. Surface resources
// don't need prospecting; only empty, searched mineral terrain gets a cross.
export function emptySurveyTiles(state,selectedCivilian){
 const explorer=state.civilians.find(u=>u.id===selectedCivilian&&u.owner===state.player&&u.type==='explorer');
 if(!explorer)return [];
 return state.tiles.filter(t=>[7,8,9,10,11].includes(t.terrain)&&!t.resource&&visible(state,state.player,t)&&prospected(state,state.player,t));
}
