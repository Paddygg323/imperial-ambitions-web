// Paddy, 12 December 2026: "MY goal is still showing as galleons after I have unlocked
// it - goal should empty once its achieved". Called wherever a technology is learned,
// and when a save loads.
export function clearReachedGoal(n){if(n?.goal&&n.known.includes(String(n.goal)))n.goal=null;return n;}
