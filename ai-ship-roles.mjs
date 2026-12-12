import {SHIPS} from './rules.mjs';
// Paddy, 12 December 2026: "The AI should be building galleons once discovered they are
// probably the best most versitile units in the game". A galleon is a heavy warship
// (counted in naval strength) that carries 6 cargo, so it serves as a merchant ship too.
// "Galleons are not great for exploring due to their speed but they are great for using
// as your home fleet that will trade and protect your port": exploration keeps to the
// faster merchant classes (category 2 and above).
export const cargoCapable=type=>SHIPS[type].category>=2||type==='galleon';
// Merchant choice: cargo plus firepower; galleon 13, indiaman 12, fluyte 7, carrack 5.
// Ties go to the cheaper lumber cost.
export function merchantShipValue(type){const d=SHIPS[type];return d.cargo+d.firepower;}
