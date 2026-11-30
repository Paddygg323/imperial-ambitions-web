// Older single-player saves deliberately keep their original player semantics.
export const humanPlayers = s => s.humanPlayers ?? [s.player];
export const isHuman = (s, id) => humanPlayers(s).includes(id);
