import {goodsPortrait} from './industry-art.mjs';
import {militaryPortrait} from './military-art.mjs';
import {RECIPES,SHIPS} from './rules.mjs';
import {battleWallArt} from './battle-art.mjs';
// Reuse the game's painted assets; illustrations identify a topic, not an unlock.
export function researchArt(t){
 const effect=t.effects?.[0];
 if(effect?.kind==='fort')return battleWallArt({health:100,gate:true,level:effect.level});
 if(effect?.kind==='development')return goodsPortrait(effect.resource);
 if(effect?.kind==='recipe')return goodsPortrait(RECIPES[effect.recipe]?.output??effect.recipe);
 if(effect?.kind==='worker')return goodsPortrait(effect.worker);
 if(effect?.kind==='unit')return SHIPS[effect.unit]?'<span class="ship-portrait" aria-hidden="true"></span>':militaryPortrait(effect.unit);
 if(effect?.kind==='civilian')return `<span class="civilian-portrait" aria-hidden="true" style="--portrait:${effect.unit==='merchant'?3:1}"></span>`;
 const name=t.name.toLowerCase();
 if(/ship|hull|sail|navigation|convoy|sea route|riverboat|paddlewheel|privateer/.test(name))return '<span class="ship-portrait" aria-hidden="true"></span>';
 if(/artillery|siege|fortification/.test(name))return militaryPortrait('horseArtillery');
 if(/cavalry|horsemen|hussar|carbine/.test(name))return goodsPortrait('horses');
 if(/infantry|regiment|rifle|bayonet|weapon|military|needle gun|nationalism/.test(name))return militaryPortrait('musketeer');
 // Paddy, 21 December 2026: Printing Press showed iron ore because "printing" contains "tin".
 const good=/print/.test(name)?'paper':/sugar/.test(name)?'sugar':/tobacco|cigar/.test(name)?'cigars':/fur|trapping|hat production/.test(name)?'hats':/cotton|weaving|spinning/.test(name)?'fabric':/sheep/.test(name)?'wool':/cattle|husbandry/.test(name)?'meat':/crop|seed|plow|enclosure|food/.test(name)?'grain':/coal/.test(name)?'coal':/iron|crucible|machinery/.test(name)?'castIron':/copper|\btin\b|mining|mine|extraction|timbering/.test(name)?'iron':/saw|road/.test(name)?'lumber':/apprentice/.test(name)?'apprentice':/journeym/.test(name)?'journeyman':/artisan/.test(name)?'master':'paper';
 return goodsPortrait(good);
}
