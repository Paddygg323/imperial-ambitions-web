// Handicap / custom difficulty settings for a new campaign (backlog item 67).
//
// Where each fact comes from (original release Imperialism II.exe, read in place):
// - Row labels, choice lists and the setting number of each row: the original's
//   English menu strings 38494..38522 (game/test/fixtures/strings.json). Setting n
//   is stored at simulation+0x5c+2n; this matches every field already traced in
//   outputs/Native-*-audit.json (cash +0x8e = 25, stock +0x90 = 26, ...).
// - Preset bundles: SetCustomPrefsToFitDifficulty 0x5fb4f0 with its preference
//   table at 0x74f90c (20-byte entries). An entry of -5 takes the preset level,
//   -3 takes level/2; food, luxury and city site are set to (level>=2); some
//   variants are reset to their table default; others are left untouched.
// - Rating: CalculateDifficultyRating 0x5fb470 multiplies 100 by factor/1000 for
//   every rated setting (factor table 0x74f840), then rounds. Over the rows below
//   it gives exactly 25/50/100/200/400 for the presets, the numbers printed in the
//   original's preset strings 37710..37714. The original also rates two hidden
//   preset flags (simulation+0xba and +0xbc, set by Introductory and Easy) that are
//   not menu rows; counted, they would make those two presets 10 and 20.
// These readings come from static reading of the original's code and data, not
// from running it. Each row's `source` says how it is wired here.
export const LEVELS=Object.freeze(['intro','easy','normal','hard','impossible']);
const LEVEL_LABELS=['Intro','Easy','Normal','Hard','Impossible'];
export const PRESETS=Object.freeze([
 {id:'introductory',name:'Introductory',level:0,rating:25,summary:'Large advantages for you; for learning the game.'},
 {id:'easy',name:'Easy',level:1,rating:50,summary:'Advantages for you, with more challenge than Introductory.'},
 {id:'normal',name:'Normal',level:2,rating:100,summary:'The baseline rules, with no preset advantage for either side.'},
 {id:'hard',name:'Hard',level:3,rating:200,summary:'Advantages for the computer powers.'},
 {id:'impossible',name:'Nigh-On Impossible',level:4,rating:400,summary:'The largest preset challenge.'},
].map(Object.freeze));
const five=LEVELS.map((id,native)=>({id,label:LEVEL_LABELS[native],native}));
const choices=(...list)=>list.map(([id,label,native],i)=>({id,label,native:native??i}));
// Factor tables from 0x74f840, indexed by the stored (native) value.
const F={food:[922,1000],luxury:[873,1000],powers:[922,978,1000,1066,1097],nations:[922,978,1000,1061,1102],strong:[897,971,1000,1082,1138],tech:[947,985,1000,1040,1067],ai:[897,1000,1138]};
const atLeastNormal=(yes,no)=>level=>level>=2?yes:no;
const byLevel=level=>LEVELS[level];
// who: 'human' = your nation only, 'ai' = computer powers only, 'both' = both
// sides change with the level, 'all' = one rule shared by every Great Power.
export const ROWS=Object.freeze([
 {id:'citySite',setting:15,group:'gameplay',label:'Select Your Own City Site',choices:choices(['select','Select',1],['automatic','Automatic',0]),preset:atLeastNormal('select','automatic'),available:false,
  help:'Choose your capital site yourself or let the game place it. Not in this version: every campaign starts on the historical map with its capitals already placed.'},
 {id:'randomEvents',setting:42,group:'gameplay',label:'Random Events',choices:choices(['off','Off'],['on','On']),preset:null,fallback:'on',available:true,who:'all',
  help:'Random events, good and bad, reported in the news: each turn a royal wedding, a diplomatic insult, rats in the grain store, a transport disaster, an earthquake in the mines, immigration or a plague among new recruits may each strike a random Great Power (2% each). Off stops these seven. Rewards for conquests, shipbuilding, raids, caught spies and minors joining an empire are not random events and stay on, as in the original.'},
 {id:'foodEconomy',setting:16,group:'economy',label:'Food Economy',choices:choices(['simple','Simple'],['complex','Complex']),preset:atLeastNormal('complex','simple'),factors:F.food,available:true,who:'human',
  help:'Simple: your workers accept any grain, fish or meat. Complex: they need grain and also meat or fish. A worker given the wrong kind of food stays alive but cannot work; a worker given no food at all can starve. This does not add food, roads or transport. Applies to your nation only, as in the original.'},
 {id:'luxuryEconomy',setting:17,group:'economy',label:'Luxury Economy',choices:choices(['simple','Simple'],['complex','Complex']),preset:atLeastNormal('complex','simple'),factors:F.luxury,available:true,who:'human',
  help:'Simple: any sugar, cigars or hats satisfy a worker who wants a luxury. Complex: they need the particular luxury they ask for, or they stop working. Applies to your nation only, as in the original.'},
 {id:'diplomacyPowers',setting:18,group:'headStart',label:'Diplomatic Head Start with Great Powers',choices:five,preset:byLevel,factors:F.powers,available:true,who:'both',
  help:'Starting relations between Great Powers. Intro and Easy raise the other powers’ relations with you (+20, +10); Hard and Impossible instead raise relations among the computer powers (+10, +20).'},
 {id:'diplomacyOldWorld',setting:19,group:'headStart',label:'Diplomatic Head Start with Old World Minors',choices:five,preset:byLevel,factors:F.nations,available:true,who:'both',
  help:'Intro gives you a trade consulate in every Old World minor nation at the start. Hard and Impossible raise every computer power’s relations with the Old World minors by 5. Easy and Normal change nothing.'},
 {id:'diplomacyNewWorld',setting:20,group:'headStart',label:'Diplomatic Head Start with New World Nations',choices:five,preset:byLevel,factors:F.nations,available:true,who:'both',
  help:'Starting relations with the New World nations. Intro and Easy raise their relations with you (+20, +10); Hard and Impossible raise their relations with the computer powers (+10, +20).'},
 {id:'researchRate',setting:21,group:'headStart',label:'Research Rate Advantage',choices:five,preset:byLevel,factors:F.strong,available:true,who:'human',
  help:'Speed of your research: ×1.4, ×1.2, ×1, ×0.95, ×0.9 from Intro to Impossible. Computer powers always research at ×1. Separate from technologies known at the start.'},
 {id:'techFood',setting:22,group:'headStart',label:'Tech Head Start, Food Gathering',choices:five,preset:byLevel,factors:F.tech,available:true,who:'both',
  help:'Food-gathering technologies known at the start. Easier levels give you more and the computer powers fewer; harder levels the reverse.'},
 {id:'techMisc',setting:23,group:'headStart',label:'Tech Head Start, Miscellaneous',choices:five,preset:byLevel,factors:F.tech,available:true,who:'both',
  help:'Other technologies known at the start. Easier levels give you more and the computer powers fewer; harder levels the reverse.'},
 {id:'military',setting:24,group:'headStart',label:'Military Head Start',choices:five,preset:byLevel,factors:F.strong,available:true,who:'both',
  help:'The regiments in each Great Power’s capital at the start. Intro: you get three knights and the computer powers one bowman. Impossible: you get one levy. Normal: three regiments each.'},
 {id:'warehouse',setting:26,group:'headStart',label:'Warehouse Head Start',choices:five,preset:byLevel,factors:F.strong,available:true,who:'both',
  help:'Goods in your warehouse at the start. Hard and Impossible also give each computer power 30 grain, 30 meat, 5 cast iron and 5 lumber. Does not change what your land produces.'},
 {id:'treasury',setting:25,group:'headStart',label:'Treasury Head Start',choices:five,preset:byLevel,factors:F.strong,available:true,who:'human',
  help:'Your starting cash: $50,000, $25,000, $12,000, $8,000 or $5,000. Computer powers always start with $12,000. Separate from warehouse stock and borrowing.'},
 {id:'credit',setting:36,group:'headStart',label:'Credit Spending',choices:five,preset:byLevel,factors:F.tech,available:true,who:'all',
  help:'How much lenders allow and the interest charged: starting credit, interest rate and how fast rates rise in debt. It is not extra cash. The original’s label speaks of the human player’s lenders, but its code applies this table to every Great Power, and so does this game.'},
 {id:'expansionPenalty',setting:41,group:'variant',label:'Diplomatic Penalty for Human Expansion',choices:choices(['minimized','Minimized'],['reduced','Reduced'],['normal','Normal'],['increased','Increased'],['maximized','Maximized']),preset:level=>['minimized','reduced','normal','increased','maximized'][level],factors:F.strong,available:false,
  help:'The relations penalty each time a human player takes an Old World province. Not in this version yet; it follows the preset and counts in the rating as in the original.'},
 {id:'personalities',setting:45,group:'variant',label:'Computer Player Personalities',choices:choices(['byCountry','By Country'],['random','Random']),preset:null,fallback:'byCountry',available:false,
  help:'Historical computer strategies for each country, or shuffled. Not in this version: computer powers always use their historical ministers.'},
 {id:'foraging',setting:32,group:'variant',label:'Foraging Rules',choices:choices(['off','Off'],['on','On']),preset:()=>'off',available:false,
  help:'Each province feeds one unit or worker per turn for free, for every Great Power. Not in this version yet.'},
 {id:'attackCost',setting:28,group:'variant',label:'Cost of Attacking',choices:choices(['cheap','Cheap'],['normal','Normal'],['prohibitive','Prohibitive']),preset:()=>'normal',available:false,
  help:'Supply cost of armies on the attack, for every Great Power. Not in this version yet.'},
 {id:'oldWorldStrength',setting:29,group:'variant',label:'Old World Minors’ Military Strength',choices:choices(['weak','Weak'],['normal','Normal'],['strong','Strong']),preset:()=>'normal',available:true,who:'all',
  help:'Size of the starting garrisons in Old World minor nations. The same for every Great Power.'},
 {id:'newWorldStrength',setting:30,group:'variant',label:'New World Military Strength',choices:choices(['weak','Weak'],['normal','Normal'],['strong','Strong']),preset:()=>'normal',available:true,who:'all',
  help:'Size of the starting garrisons in New World provinces. Stronger natives make peaceful trade relatively more attractive than conquest. The same for every Great Power.'},
 {id:'cavalryTiming',setting:44,group:'variant',label:'New World Cavalry Unit Timing',choices:choices(['early','Early',33],['middle','Middle',34],['late','Late',35]),preset:null,fallback:'early',available:false,
  help:'Which light-artillery technology, learned by a Great Power with an embassy in a tribe, lets New World units start upgrading to cavalry. Not in this version yet.'},
 {id:'specialAI',setting:31,group:'variant',label:'Special AI Rules',choices:choices(['development','Development Game'],['none','None'],['aggressive','Aggressive Game']),preset:level=>['development','none','aggressive'][level>>1],factors:F.ai,available:false,
  help:'Pushes the computer powers towards development or towards military aggression. Not in this version yet; it follows the preset and counts in the rating as in the original.'},
 {id:'exploration',setting:43,group:'variant',label:'Computer Player New World Exploration Advantage',choices:choices(['some','Some'],['large','Large'],['maximum','Maximum']),preset:level=>['some','large','maximum'][level>>1],factors:F.ai,available:false,
  help:'How much easier the computer powers find and judge New World provinces. Not in this version yet; it follows the preset and counts in the rating as in the original.'},
].map(Object.freeze));
export const GROUPS=Object.freeze([
 ['gameplay','Game setup'],['economy','Food and luxuries'],['headStart','Head starts · Intro / Easy / Normal / Hard / Impossible'],['variant','Game variants'],
]);
const ROW=Object.fromEntries(ROWS.map(r=>[r.id,r]));
export const row=id=>ROW[id];
export const presetById=id=>PRESETS.find(p=>p.id===id);

export function presetConfig(id='normal'){
 const preset=presetById(id);if(!preset)throw Error('Unknown difficulty preset');
 return {preset:id,base:id,values:Object.fromEntries(ROWS.map(r=>[r.id,r.preset?r.preset(preset.level):r.fallback]))};
}
// Editing one row keeps every other row and marks the bundle Custom. Rows not
// in this version cannot be edited.
export function setChoice(config,id,choice){
 const r=ROW[id];if(!r||!r.available)throw Error('This setting is not available');
 if(!r.choices.some(c=>c.id===choice))throw Error('Unknown choice');
 if(config.values[id]===choice)return config;
 return {preset:'custom',base:config.base,values:{...config.values,[id]:choice}};
}
export function validConfig(c){
 return !!c&&typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).sort().join()==='base,preset,values'&&!!presetById(c.base)&&(c.preset==='custom'||c.preset===c.base)
  &&!!c.values&&typeof c.values==='object'&&!Array.isArray(c.values)&&Object.keys(c.values).length===ROWS.length
  &&ROWS.every(r=>r.choices.some(ch=>ch.id===c.values[r.id])&&(r.available||c.values[r.id]===presetConfig(c.base).values[r.id]))
  &&(c.preset==='custom'||ROWS.every(r=>c.values[r.id]===presetConfig(c.base).values[r.id]));
}
export const choiceOf=(config,id)=>ROW[id].choices.find(c=>c.id===config.values[id]);
export const nativeValue=(config,id)=>choiceOf(config,id).native;
export function difficultyRating(config){
 // x87 sequence: 100, then *factor (int) and *0.001f per rated row; +0.5; truncate.
 let rating=100;const thousandth=Math.fround(.001);
 for(const r of ROWS)if(r.factors){rating*=r.factors[nativeValue(config,r.id)];rating*=thousandth;}
 return Math.trunc(rating+.5);
}
export function configName(config){
 return config.preset==='custom'?'Custom':presetById(config.preset).name;
}
// Engine inputs, as native 0..4 / 0..2 indices.
export function handicapOptions(config){
 if(!validConfig(config))throw Error('Invalid difficulty settings');
 const v=id=>nativeValue(config,id);
 return {cashDifficulty:v('treasury'),resourceDifficulty:v('warehouse'),creditDifficulty:v('credit'),agricultureDifficulty:v('techFood'),technologyDifficulty:v('techMisc'),
  researchDifficulty:v('researchRate'),militaryDifficulty:v('military'),powerDiplomacy:v('diplomacyPowers'),oldWorldDiplomacy:v('diplomacyOldWorld'),newWorldDiplomacy:v('diplomacyNewWorld'),
  humanSimpleFood:config.values.foodEconomy==='simple',humanSimpleLuxuries:config.values.luxuryEconomy==='simple',oldWorldStrength:v('oldWorldStrength'),newWorldStrength:v('newWorldStrength')};
}
// A campaign's settings: those it recorded, or for campaigns from before this
// menu, the Normal bundle with the settings the save itself shows.
export function campaignHandicap(s){
 if(s.handicap)return {config:s.handicap,recorded:true};
 let config=presetConfig('normal');
 const set=(id,value)=>{if(value===undefined)return;const choice=ROW[id].choices.find(c=>c.native===value);if(choice)config={...config,values:{...config.values,[id]:choice.id}};};
 set('treasury',s.cashDifficulty);set('warehouse',s.resourceDifficulty);set('credit',s.creditDifficulty);set('techFood',s.agricultureDifficulty);set('techMisc',s.technologyDifficulty);
 const human=s.nations?.[s.player];if(human?.simpleFood)set('foodEconomy',0);if(human?.simpleLuxuries)set('luxuryEconomy',0);
 if(ROWS.some(r=>config.values[r.id]!==presetConfig('normal').values[r.id]))config={...config,preset:'custom'};
 return {config,recorded:false};
}
export function levelName(level){return LEVEL_LABELS[level];}
