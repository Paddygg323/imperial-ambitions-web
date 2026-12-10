// Device preference: fight your land battles on the tactical screen (manual)
// or let the computer settle them at once (automatic, the instant result).
// It changes only who commands the armies, never the battle rules.
export const BATTLE_MODE_KEY='imperial-ambitions-battle-mode-v1';
export const BATTLE_MODES=['manual','automatic'];
export function battleMode(storage=globalThis.localStorage){
 try{return storage?.getItem(BATTLE_MODE_KEY)==='automatic'?'automatic':'manual';}catch{return 'manual';}
}
export function setBattleMode(mode,storage=globalThis.localStorage){
 if(!BATTLE_MODES.includes(mode))throw Error('Choose manual or automatic battles');
 try{storage.setItem(BATTLE_MODE_KEY,mode);return true;}catch{return false;}
}
