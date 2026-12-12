// Tunable computer strategy parameters. DEFAULT_AI_POLICY reproduces the shipped
// policy. The override setter is for offline experiments. Overrides stay in memory
// and are absent from saves and multiplayer views.
export const DEFAULT_AI_POLICY=Object.freeze({temperament:null,armyPerTenTurns:0,armyShare:0.5,armyCap:99,recruitsPerTurn:2,workerFloor:6,mix:'default',war:'default',workersPerTurn:2,foodStockTurns:10,foodWeight:1,foodSurplus:3,builders:null,engineers:null,woolTarget:4,timberTarget:4,ironTarget:4});
let overrides=new Map();
export function setAiPolicyOverrides(map){overrides=new Map(Object.entries(map??{}));}
export function aiPolicy(s,id){return {...DEFAULT_AI_POLICY,...overrides.get(id)};}
