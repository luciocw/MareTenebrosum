/**
 * Dados da economia: bens, rendimento dos terrenos e prédios das colônias.
 * Valores iniciais para teste e equilíbrio — ver docs/GDD.md (Mecânicas).
 */
import type { NationId, Terrain } from "./rules.ts";

export const GOODS = [
  "food",
  "sugar",
  "tobacco",
  "cotton",
  "furs",
  "lumber",
  "ore",
  "rum",
  "cigars",
  "cloth",
  "coats",
  "tools",
  "muskets"
] as const;

export type Good = (typeof GOODS)[number];

/** Quantidades de bens; bem ausente = zero. */
export type GoodAmounts = Readonly<Partial<Record<Good, number>>>;

export const amountOf = (amounts: GoodAmounts, good: Good): number => amounts[good] ?? 0;

/** Um único bem com uma quantidade. */
export const goodAmount = (good: Good, value: number): GoodAmounts => {
  const result: Partial<Record<Good, number>> = {};
  result[good] = value;
  return result;
};

export const addAmounts = (a: GoodAmounts, b: GoodAmounts, sign = 1): GoodAmounts => {
  const result: Partial<Record<Good, number>> = { ...a };
  for (const good of GOODS) {
    const value = amountOf(a, good) + sign * amountOf(b, good);
    if (value === 0) delete result[good];
    else result[good] = value;
  }
  return result;
};

/** Comida que cada colono consome por turno. */
export const FOOD_PER_COLONIST = 2;
/** Comida acumulada que gera um novo colono. */
export const GROWTH_FOOD = 200;
/** Capacidade do armazém sem melhorias, por bem (comida não estraga). */
export const BASE_STORAGE = 100;
/** Mosquetes que um soldado carrega (devolvidos ao dar baixa). */
export const MUSKETS_PER_SOLDIER = 50;
/** Teto de martelos guardados sem obra em andamento. */
export const MAX_IDLE_HAMMERS = 200;

/** Quanto um colono comum produz trabalhando um tile. */
export const TERRAIN_YIELDS: Readonly<Record<Terrain, GoodAmounts>> = {
  ocean: { food: 4 },
  shallows: { food: 4 },
  plains: { food: 5, cotton: 2 },
  grassland: { food: 3, tobacco: 3 },
  forest: { food: 2, lumber: 4, furs: 2 },
  hills: { food: 2, ore: 4 },
  mountains: { ore: 4 },
  marsh: { food: 3, sugar: 3 },
  desert: { food: 2, cotton: 1 },
  tundra: { food: 3, ore: 2 }
};

export const tileYield = (terrain: Terrain, good: Good): number => amountOf(TERRAIN_YIELDS[terrain], good);

/** Bem padrão ao pôr alguém num tile: comida, a menos que outro bem renda mais. */
export const defaultTileGood = (terrain: Terrain): Good => {
  const yields = TERRAIN_YIELDS[terrain];
  let best: Good = "food";
  for (const good of GOODS) {
    if (amountOf(yields, good) > amountOf(yields, best)) best = good;
  }
  return best;
};

/** Bens que um tile consegue produzir, na ordem de GOODS. */
export const tileGoods = (terrain: Terrain): Good[] => GOODS.filter((good) => tileYield(terrain, good) > 0);

export const BUILDINGS = [
  "townHall",
  "carpenter",
  "blacksmith",
  "armory",
  "distillery",
  "tobacconist",
  "weaver",
  "furTrader",
  "docks",
  "warehouse",
  "stockade",
  "printingPress",
  "church",
  "schoolhouse"
] as const;

export type BuildingKind = (typeof BUILDINGS)[number];

export type BuildingLevels = Readonly<Partial<Record<BuildingKind, number>>>;

export interface BuildingCost {
  readonly hammers: number;
  readonly tools: number;
}

/** O que sai de um prédio: um bem ou martelos (construção). */
export type BuildingOutput = Good | "hammers" | "bells" | "crosses";

/** Sinos da liberdade que todo paço municipal toca, mesmo vazio. */
export const BASE_BELLS = 1;
/** Sinos por colono, acumulados, para que ele se torne rebelde. */
/** Sinos acumulados por colono para ele virar rebelde (era 200; as simulações do B7 mostraram a independência tarde demais). */
export const BELLS_PER_REBEL = 150;

export interface BuildingInfo {
  /** Nível com que toda colônia já começa (0 = precisa construir). */
  readonly startLevel: number;
  readonly maxLevel: number;
  /** costs[n] = custo para ir do nível n ao n + 1. */
  readonly costs: readonly BuildingCost[];
  /** Quantos colonos podem trabalhar dentro. */
  readonly workerSlots: number;
  readonly input: Good | null;
  readonly output: BuildingOutput | null;
  /** Produção por colono em cada nível (índice = nível − 1). */
  readonly perWorker: readonly number[];
}

const FREE: BuildingCost = { hammers: 0, tools: 0 };

const workshop = (input: Good, output: BuildingOutput): BuildingInfo => ({
  startLevel: 1,
  maxLevel: 2,
  costs: [FREE, { hammers: 64, tools: 20 }],
  workerSlots: 3,
  input,
  output,
  perWorker: [3, 6]
});

export const BUILDING_INFO: Readonly<Record<BuildingKind, BuildingInfo>> = {
  townHall: { startLevel: 1, maxLevel: 1, costs: [FREE], workerSlots: 3, input: null, output: "bells", perWorker: [3] },
  printingPress: {
    startLevel: 0,
    maxLevel: 1,
    costs: [{ hammers: 52, tools: 20 }],
    workerSlots: 0,
    input: null,
    output: null,
    perWorker: []
  },
  carpenter: { ...workshop("lumber", "hammers"), costs: [FREE, { hammers: 52, tools: 0 }] },
  blacksmith: workshop("ore", "tools"),
  armory: {
    startLevel: 0,
    maxLevel: 2,
    costs: [
      { hammers: 52, tools: 0 },
      { hammers: 120, tools: 50 }
    ],
    workerSlots: 3,
    input: "tools",
    output: "muskets",
    perWorker: [3, 6]
  },
  distillery: workshop("sugar", "rum"),
  tobacconist: workshop("tobacco", "cigars"),
  weaver: workshop("cotton", "cloth"),
  furTrader: workshop("furs", "coats"),
  docks: { startLevel: 0, maxLevel: 1, costs: [{ hammers: 52, tools: 0 }], workerSlots: 0, input: null, output: null, perWorker: [] },
  warehouse: {
    startLevel: 0,
    maxLevel: 2,
    costs: [
      { hammers: 80, tools: 0 },
      { hammers: 80, tools: 20 }
    ],
    workerSlots: 0,
    input: null,
    output: null,
    perWorker: []
  },
  stockade: { startLevel: 0, maxLevel: 1, costs: [{ hammers: 64, tools: 0 }], workerSlots: 0, input: null, output: null, perWorker: [] },
  // Capela (de graça) e igreja: pregadores trazem cruzes, que atraem imigrantes.
  church: {
    startLevel: 1,
    maxLevel: 2,
    costs: [FREE, { hammers: 64, tools: 0 }],
    workerSlots: 3,
    input: null,
    output: "crosses",
    perWorker: [2, 4]
  },
  // Escola: um especialista dá aulas e, de tempos em tempos, forma um colono da colônia.
  schoolhouse: {
    startLevel: 0,
    maxLevel: 1,
    costs: [{ hammers: 64, tools: 30 }],
    workerSlots: 1,
    input: null,
    output: null,
    perWorker: []
  }
};

/** Ordem de processamento: quem produz insumo vem antes de quem consome. */
export const PRODUCTION_ORDER: readonly BuildingKind[] = [
  "carpenter",
  "blacksmith",
  "armory",
  "distillery",
  "tobacconist",
  "weaver",
  "furTrader"
];

export const initialBuildings = (): BuildingLevels => {
  const levels: Partial<Record<BuildingKind, number>> = {};
  for (const kind of BUILDINGS) {
    if (BUILDING_INFO[kind].startLevel > 0) levels[kind] = BUILDING_INFO[kind].startLevel;
  }
  return levels;
};

export const buildingLevel = (levels: BuildingLevels, kind: BuildingKind): number => levels[kind] ?? 0;

/** Custo da próxima melhoria, ou null se já está no máximo. */
export const nextLevelCost = (levels: BuildingLevels, kind: BuildingKind): BuildingCost | null => {
  const level = buildingLevel(levels, kind);
  const info = BUILDING_INFO[kind];
  if (level >= info.maxLevel) return null;
  return info.costs[level] ?? null;
};

export const withLevel = (levels: BuildingLevels, kind: BuildingKind, level: number): BuildingLevels => {
  const result: Partial<Record<BuildingKind, number>> = { ...levels };
  result[kind] = level;
  return result;
};

export const storageCapacity = (levels: BuildingLevels): number =>
  BASE_STORAGE * (1 + buildingLevel(levels, "warehouse"));

/** Nomes de colônias por nação, em ordem de fundação. */
export const COLONY_NAMES: Readonly<Record<NationId, readonly string[]>> = {
  portugal: ["São Vicente", "Salvador", "Olinda", "São Sebastião", "Piratininga", "Ilhéus", "Porto Seguro", "Santos", "Belém", "Vitória"],
  spain: ["Isabela", "Santo Domingo", "San Juan", "La Habana", "Veracruz", "Cartagena", "Panamá", "San Agustín", "Santa Marta", "Trujillo"],
  england: ["Roanoke", "Jamestown", "Plymouth", "Salem", "Boston", "Providence", "Hartford", "Charles Town", "Annapolis", "Bermuda"],
  france: ["Port-Royal", "Québec", "Trois-Rivières", "Ville-Marie", "Plaisance", "Biloxi", "Mobile", "Cayenne", "Saint-Pierre", "Louisbourg"],
  netherlands: ["Fort Oranje", "Nieuw Amsterdam", "Beverwijck", "Fort Nassau", "Mauritsstad", "Wiltwijck", "Zeelandia", "Willemstad", "Haarlem Nieuw", "Breuckelen"],
  venice: ["Nuova Venezia", "San Marco d'Oltremare", "Rialto Nuovo", "Porto Serenissima", "Nuova Murano", "Castello Nuovo", "Santa Lucia", "Nuova Chioggia", "San Giorgio", "Torcello Nuovo"],
  norse: ["Leifsbúðir", "Straumfjörður", "Hóp", "Kjalarnes", "Krossanes", "Vínland", "Bjarnarey", "Furðustrandir", "Markland", "Helluland"],
  // Vinland: nomes inventados na língua de cada povo da época.
  normans: ["Nouvelle-Rouen", "Port-Rollon", "Val-Guillaume", "Mont-Neuf", "Saint-Ouen-d'Outremer", "Bec-Nouveau", "Hauteville", "Fécamp-Neuf", "Port-Richard", "Côte-Tancrède"],
  franks: ["Nouvelle-Laon", "Saint-Denis-d'Outremer", "Port-Hugues", "Francie-Neuve", "Val-Robert", "Mont-Capet", "Saint-Martin-Neuf", "Port-Aliénor", "Bourg-Royal", "Gué-Louis"],
  bretons: ["Kerbrendan", "Porzh-Nevez", "Lann-Gwenn", "Kastell-Mor", "Plouz-Nevez", "Kerys", "Penn-ar-Bed-Nevez", "Lok-Malo", "Aber-Glas", "Enez-Hir"],
  irish: ["Tír na nÓg", "Cill Bhréanainn", "Dún Nua", "Ros Glas", "Inis Bhréanainn", "Port Láirge Nua", "Cluain Nua", "Áth Fada", "Baile na Mara", "Dún Pádraig Nua"],
  saxons: ["Niwe Wintanceaster", "Eadweardesburh", "Sǣtūn", "Ælfredesham", "Niwe Lundenwic", "Westwudu", "Brycgtun", "Hēahtūn", "Sǣwīc", "Æðelingaīeg"],
  basques: ["Itsasoaurre", "Baleaportu", "Berriaundi", "Ibarbide", "Mendibe", "Urdaibai Berria", "Txurruka", "Hondarribi Berria", "Gaztelu", "Ondarra"],
  // Oceania (séc. XIX)
  usa: ["New Bedford Station", "Lahaina", "Port Jackson Wharf", "Pago Pago", "Honolulu Station", "Midway", "Wake", "Nantucket Bay", "Fort Kamehameha", "Pearl Harbor"],
  russia: ["Fort Elizaveta", "Novo-Arkhangelsk", "Port Rumyantsev", "Bukhta Kruzenshterna", "Novaya Kamchatka", "Port Lisyanskogo", "Ostrov Bellinsgauzena", "Mys Lazareva", "Port Golovnina", "Port Kotzebue"],
  germany: ["Finschhafen", "Friedrich-Wilhelmshafen", "Herbertshöhe", "Apia", "Jaluit", "Simpsonhafen", "Käwieng", "Stephansort", "Rabaul", "Bismarckhafen"]
};
