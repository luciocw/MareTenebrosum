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

export const UNIT_KINDS = ["colonist", "soldier", "scout", "caravel", "wagon", "frigate", "privateer", "artillery", "missionary"] as const;

export type UnitKind = (typeof UNIT_KINDS)[number];

export type UnitDomain = "land" | "sea";

export interface UnitInfo {
  readonly domain: UnitDomain;
  /** Pontos de movimento por turno. */
  readonly moves: number;
  /** Raio de visão em tiles. */
  readonly sight: number;
  /** Espaços de carga (bens e, se `passengers`, também unidades). */
  readonly cargoSlots: number;
  /** Leva passageiros? A carroça só leva mercadorias. */
  readonly passengers: boolean;
}

export const UNIT_INFO: Readonly<Record<UnitKind, UnitInfo>> = {
  colonist: { domain: "land", moves: MOVE_STEP, sight: 1, cargoSlots: 0, passengers: false },
  soldier: { domain: "land", moves: MOVE_STEP, sight: 1, cargoSlots: 0, passengers: false },
  scout: { domain: "land", moves: MOVE_STEP * 4, sight: 2, cargoSlots: 0, passengers: false },
  caravel: { domain: "sea", moves: MOVE_STEP * 4, sight: 2, cargoSlots: 2, passengers: true },
  // Carroça: leva mercadorias por terra, entre colônias e até as aldeias do interior.
  wagon: { domain: "land", moves: MOVE_STEP * 2, sight: 1, cargoSlots: 2, passengers: false },
  // Fragata: navio de guerra, ataca navios inimigos e escolta o comércio.
  frigate: { domain: "sea", moves: MOVE_STEP * 5, sight: 2, cargoSlots: 2, passengers: true },
  // Corsário: navio sem bandeira que ataca o comércio de qualquer potência, sem guerra declarada.
  privateer: { domain: "sea", moves: MOVE_STEP * 5, sight: 2, cargoSlots: 2, passengers: false },
  // Artilharia: canhão de campanha, lento; feito no arsenal ou comprado na Europa.
  artillery: { domain: "land", moves: MOVE_STEP, sight: 1, cargoSlots: 0, passengers: false },
  // Missionário: o único que funda missões nas aldeias.
  missionary: { domain: "land", moves: MOVE_STEP, sight: 1, cargoSlots: 0, passengers: false }
};

/** Nações jogáveis. Vikings (nórdicos) pensados para a campanha Vinland. */
export const NATIONS = [
  "portugal",
  "spain",
  "england",
  "france",
  "netherlands",
  "venice",
  "norse",
  // Vinland (por volta do ano 1000)
  "normans",
  "franks",
  "bretons",
  "irish",
  "saxons",
  "basques",
  // Oceania (séc. XVIII–XIX)
  "usa",
  "russia",
  "germany"
] as const;

export type NationId = (typeof NATIONS)[number];

/** Vantagem de cada nação. Várias nações podem compartilhar a mesma. */
export type NationBonus =
  | "navigator" // navios +1 de movimento
  | "conquest" // soldados atacam melhor, sobretudo aldeias
  | "immigration" // +50% de cruzes
  | "diplomat" // presentes às aldeias valem o dobro
  | "market" // o mercado europeu cai mais devagar
  | "banker" // mais ouro no início e impostos sobem menos
  | "raider" // soldados atacam melhor
  | "growth" // colônias crescem com menos comida
  | "fishing" // +1 de comida em tiles de água
  | "furs" // +50% de peles
  | "industry"; // oficinas rendem 25% a mais

export const NATION_BONUS: Readonly<Record<NationId, NationBonus>> = {
  portugal: "navigator",
  spain: "conquest",
  england: "immigration",
  france: "diplomat",
  netherlands: "market",
  venice: "banker",
  norse: "raider",
  normans: "conquest",
  franks: "growth",
  bretons: "fishing",
  irish: "diplomat",
  saxons: "market",
  basques: "furs",
  usa: "immigration",
  russia: "furs",
  germany: "industry"
};

export const hasNationBonus = (nation: NationId | undefined, bonus: NationBonus): boolean =>
  nation !== undefined && NATION_BONUS[nation] === bonus;

export const START_YEAR = 1492;

/** Raio de visão de uma colônia. */
export const COLONY_SIGHT = 2;

/** Ritmo rápido: a comida para nascer um colono cai para esta fração. */
export const FAST_GROWTH = 0.6;
/** Ritmo rápido: martelos, sinos e cruzes rendem este tanto a mais. */
export const FAST_OUTPUT = 1.5;

export const isFastPace = (state: { readonly pace: "normal" | "fast" }): boolean => state.pace === "fast";

/** Turnos de uma tarefa no ritmo da partida (no rápido, metade, no mínimo 1). */
export const pacedTurns = (state: { readonly pace: "normal" | "fast" }, turns: number): number =>
  isFastPace(state) ? Math.max(1, Math.ceil(turns / 2)) : turns;
