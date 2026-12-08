/**
 * Dados de regras: terrenos, unidades e nações.
 * Valores iniciais para teste e equilíbrio — ver docs/GDD.md.
 */

/** Pontos de movimento de um passo em terreno aberto. */
export const MOVE_STEP = 3;

export const TERRAINS = [
  "ocean",
  "shallows",
  "plains",
  "grassland",
  "forest",
  "hills",
  "mountains",
  "marsh",
  "desert",
  "tundra"
] as const;

export type Terrain = (typeof TERRAINS)[number];

export interface TerrainInfo {
  readonly isWater: boolean;
  /** Custo em pontos de movimento para entrar no tile. */
  readonly moveCost: number;
}

export const TERRAIN_INFO: Readonly<Record<Terrain, TerrainInfo>> = {
  ocean: { isWater: true, moveCost: MOVE_STEP },
  shallows: { isWater: true, moveCost: MOVE_STEP },
  plains: { isWater: false, moveCost: MOVE_STEP },
  grassland: { isWater: false, moveCost: MOVE_STEP },
  desert: { isWater: false, moveCost: MOVE_STEP },
  tundra: { isWater: false, moveCost: MOVE_STEP },
  forest: { isWater: false, moveCost: MOVE_STEP * 2 },
  hills: { isWater: false, moveCost: MOVE_STEP * 2 },
  marsh: { isWater: false, moveCost: MOVE_STEP * 2 },
  mountains: { isWater: false, moveCost: MOVE_STEP * 3 }
};

export const UNIT_KINDS = ["colonist", "soldier", "scout", "caravel"] as const;

export type UnitKind = (typeof UNIT_KINDS)[number];

export type UnitDomain = "land" | "sea";

export interface UnitInfo {
  readonly domain: UnitDomain;
  /** Pontos de movimento por turno. */
  readonly moves: number;
  /** Raio de visão em tiles. */
  readonly sight: number;
  /** Quantas unidades consegue transportar. */
  readonly cargoSlots: number;
}

export const UNIT_INFO: Readonly<Record<UnitKind, UnitInfo>> = {
  colonist: { domain: "land", moves: MOVE_STEP, sight: 1, cargoSlots: 0 },
  soldier: { domain: "land", moves: MOVE_STEP, sight: 1, cargoSlots: 0 },
  scout: { domain: "land", moves: MOVE_STEP * 4, sight: 2, cargoSlots: 0 },
  caravel: { domain: "sea", moves: MOVE_STEP * 4, sight: 2, cargoSlots: 2 }
};

/** Nações jogáveis. Vikings (nórdicos) pensados para a campanha Vinland. */
export const NATIONS = ["portugal", "spain", "england", "france", "netherlands", "venice", "norse"] as const;

export type NationId = (typeof NATIONS)[number];

export const START_YEAR = 1492;

/** Raio de visão de uma colônia. */
export const COLONY_SIGHT = 2;
