/**
 * Paleta da "carta náutica viva": tintas e pigmentos de manuscrito,
 * sem cores saturadas de app moderno.
 */
export const PALETTE = {
  parchment: "#e9dcbe",
  parchmentShade: "#dccb9f",
  parchmentSpeck: "#cdb98a",
  ink: "#2b2118",
  inkSoft: "#5c4a37",

  ocean: "#5f7f86",
  oceanWave: "#4d6c74",
  shallows: "#7d9e9a",
  shallowsWave: "#9bb8ae",

  plains: "#c8b57a",
  plainsDetail: "#b49f63",
  grassland: "#a6b26a",
  grasslandDetail: "#8d9a55",
  forest: "#7c9150",
  forestTree: "#4f6a35",
  forestTrunk: "#5c4a37",
  hills: "#b99d66",
  hillsLine: "#8a7048",
  mountains: "#a08c74",
  mountainsShadow: "#6e5d4b",
  mountainsSnow: "#efe8d8",
  marsh: "#8f9d6c",
  marshWater: "#6f8f8a",
  desert: "#dcc48a",
  desertDot: "#c2a768",
  tundra: "#d9d6c6",
  tundraDot: "#b9b5a3",

  skin: "#d9a47a",
  wood: "#7a5634",
  woodDark: "#553a22",
  sail: "#f1ead6",
  metal: "#8d8a82"
} as const;

/** Converte "#rrggbb" para o número que o PixiJS usa. */
export const toPixiColor = (hex: string): number => Number.parseInt(hex.slice(1), 16);
