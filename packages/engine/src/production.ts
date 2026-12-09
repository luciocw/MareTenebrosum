import { FAST_GROWTH, FAST_OUTPUT, hasNationBonus, isFastPace, TERRAIN_INFO } from "./rules.ts";
import { BASE_CROSSES, CONVERT_FIELD_GOODS, WORKSHOP_FACTOR } from "./immigration.ts";
import { plowBonus } from "./pioneer.ts";
import { hasEffect } from "./fathers.ts";
import { ARTILLERY_HAMMERS, ARTILLERY_TOOLS, findColony, replaceColony, WAGON_HAMMERS, workersOf } from "./colony.ts";
import {
  addAmounts,
  amountOf,
  BASE_BELLS,
  BUILDING_INFO,
  buildingLevel,
  FOOD_PER_COLONIST,
  GOODS,
  goodAmount,
  GROWTH_FOOD,
  MAX_IDLE_HAMMERS,
  nextLevelCost,
  PRODUCTION_ORDER,
  storageCapacity,
  tileGoods,
  tileYield,
  withLevel,
  type BuildingKind,
  type Good,
  type GoodAmounts
} from "./economy.ts";
import { terrainAt } from "./map.ts";
import { isFrozen } from "./seasons.ts";
import type { Colony, GameEvent, GameState, Job, PlayerId, Unit } from "./types.ts";

type TileJob = Extract<Job, { readonly kind: "tile" }>;
import { addUnit } from "./units.ts";

export interface BuildingProduction {
  readonly building: BuildingKind;
  readonly workers: number;
  readonly consumed: number;
  readonly produced: number;
}

export interface ColonyProduction {
  /** O que o tile da colônia produz sozinho, sem colono. */
  readonly center: GoodAmounts;
  /** Tudo o que os tiles produzem (centro + colonos). */
  readonly harvested: GoodAmounts;
  readonly buildings: readonly BuildingProduction[];
  readonly foodEaten: number;
  readonly hammers: number;
  /** Sinos da liberdade tocados neste turno. */
  readonly bells: number;
  readonly crosses: number;
  /** O que a colônia pede de bens manufaturados neste turno (D3). */
  readonly needs: ColonyNeeds;
  /** Variação final do armazém neste turno (sem contar estrago). */
  readonly net: GoodAmounts;
}

/** Colônias a partir deste tamanho pedem bens manufaturados. */
export const NEEDS_POPULATION = 5;
/** Um bem por este número de colonos, por turno. */
export const COLONISTS_PER_NEED = 4;
/** Bens que satisfazem os colonos, na ordem de preferência em caso de empate. */
export const COMFORT_GOODS: readonly Good[] = ["rum", "cigars", "cloth", "coats"];
/** Sinos a mais por bem entregue: colonos satisfeitos falam de liberdade. */
export const CONTENT_BELLS = 2;

export interface ColonyNeeds {
  /** Quantos bens a colônia pede (0 = colônia pequena ou da IA). */
  readonly demand: number;
  /** Bens tirados do armazém para atender o pedido. */
  readonly used: GoodAmounts;
  /** O pedido foi atendido inteiro. */
  readonly met: boolean;
}

/** Quantos bens manufaturados a colônia pede por turno. Só jogadores humanos. */
export const colonyDemand = (state: GameState, colony: Colony, population: number): number => {
  const owner = state.players.find((p) => p.id === colony.owner);
  if (owner === undefined || owner.ai || owner.crown || population < NEEDS_POPULATION) return 0;
  return Math.floor(population / COLONISTS_PER_NEED);
};

/** Tira do estoque os bens pedidos, sempre do que houver mais. */
const fillNeeds = (stock: GoodAmounts, demand: number): ColonyNeeds => {
  let used: GoodAmounts = {};
  for (let i = 0; i < demand; i++) {
    const pick = COMFORT_GOODS.reduce<Good | null>((best, good) => {
      const left = amountOf(stock, good) - amountOf(used, good);
      if (left <= 0) return best;
      return best === null || left > amountOf(stock, best) - amountOf(used, best) ? good : best;
    }, null);
    if (pick === null) return { demand, used, met: false };
    used = addAmounts(used, goodAmount(pick, 1));
  }
  return { demand, used, met: true };
};

/** O tile da colônia produz comida (+1) e o melhor bem secundário, sem colono. */
export const centerProduction = (state: GameState, colony: Colony): GoodAmounts => {
  const terrain = terrainAt(state.map, colony.position);
  if (terrain === null) return {};
  const food = tileYield(terrain, "food") + plowBonus(state, colony.position, terrain, "food");
  const secondary = tileGoods(terrain)
    .filter((good) => good !== "food")
    .reduce<Good | null>((best, good) => (best === null || tileYield(terrain, good) > tileYield(terrain, best) ? good : best), null);
  const result: Partial<Record<Good, number>> = {};
  if (food > 0) result.food = food + 1;
  if (secondary !== null) result[secondary] = tileYield(terrain, secondary);
  return result;
};

/** Quanto este colono colhe neste tile, com ofício, personagens, nação, arado e inverno. */
export const tileHarvest = (state: GameState, colony: Colony, worker: Unit, job: TileJob): number => {
  const terrain = terrainAt(state.map, job.position);
  if (terrain === null) return 0;
  // Especialista produz o dobro do bem do seu ofício; Hudson no conselho rende mais peles.
  const expertise = worker.skill === job.good ? 2 : 1;
  const ownerPlayer = state.players.find((p) => p.id === colony.owner);
  const hudson = job.good === "furs" && hasEffect(ownerPlayer, "furs") ? 1.5 : 1;
  const trappers = job.good === "furs" && hasNationBonus(ownerPlayer?.nation, "furs") ? 1.5 : 1;
  const fishers = job.good === "food" && TERRAIN_INFO[terrain].isWater && hasNationBonus(ownerPlayer?.nation, "fishing") ? 1 : 0;
  const convert = worker.origin === "convert" && CONVERT_FIELD_GOODS.has(job.good) ? 1 : 0;
  // Inverno rigoroso: a terra rende menos comida (o mar não congela).
  const frost = job.good === "food" && !TERRAIN_INFO[terrain].isWater && isFrozen(state, job.position) ? 1 : 0;
  const base = Math.max(0, tileYield(terrain, job.good) + plowBonus(state, job.position, terrain, job.good) + fishers + convert - frost);
  return Math.floor(base * expertise * hudson * trappers);
};

/** Calcula, sem alterar nada, o que a colônia produz e consome neste turno. */
export const colonyProduction = (state: GameState, colony: Colony): ColonyProduction => {
  const workers = workersOf(state, colony.id);
  const center = centerProduction(state, colony);

  let harvested: GoodAmounts = center;
  for (const worker of workers) {
    const job = worker.work?.job;
    if (job === undefined || job.kind !== "tile") continue;
    harvested = addAmounts(harvested, goodAmount(job.good, tileHarvest(state, colony, worker, job)));
  }

  const foodEaten = workers.length * FOOD_PER_COLONIST;
  const owner = state.players.find((p) => p.id === colony.owner);
  // Bartolomeu de Gusmão no conselho: engenho na construção.
  const hammerBonus = hasEffect(owner, "hammers") ? 1.5 : 1;
  let made: GoodAmounts = {};
  let used: GoodAmounts = {};
  let hammers = 0;
  const buildings: BuildingProduction[] = [];

  for (const building of PRODUCTION_ORDER) {
    const info = BUILDING_INFO[building];
    const level = buildingLevel(colony.buildings, building);
    const inside = workers.filter((w) => w.work?.job.kind === "building" && w.work.job.building === building);
    const count = inside.length;
    if (count === 0 || level === 0 || info.input === null || info.output === null) continue;

    if (info.output === "bells" || info.output === "crosses") continue;
    // Servos e condenados rendem menos nas oficinas.
    const industry = hasNationBonus(owner?.nation, "industry") ? 1.25 : 1;
    // Mestre do ofício rende o dobro na sua oficina.
    const capacity = inside.reduce((sum, w) => {
      const expertise = w.skill !== null && w.skill === info.output ? 2 : 1;
      return sum + Math.floor((info.perWorker[level - 1] ?? 0) * WORKSHOP_FACTOR[w.origin] * industry * expertise);
    }, 0);
    const available =
      amountOf(colony.storage, info.input) + amountOf(harvested, info.input) + amountOf(made, info.input) - amountOf(used, info.input);
    const consumed = Math.max(0, Math.min(capacity, available));
    used = addAmounts(used, goodAmount(info.input, consumed));
    if (info.output === "hammers") hammers += consumed;
    else made = addAmounts(made, goodAmount(info.output, consumed));
    buildings.push({ building, workers: count, consumed, produced: consumed });
  }

  const beforeNeeds = addAmounts(addAmounts(addAmounts(harvested, made), used, -1), { food: foodEaten }, -1);
  const needs = fillNeeds(addAmounts(colony.storage, beforeNeeds), colonyDemand(state, colony, workers.length));
  const net = addAmounts(beforeNeeds, needs.used, -1);
  const delivered = Object.values(needs.used).reduce((sum, n) => sum + (n ?? 0), 0);
  // Ritmo rápido: obras, sinos e cruzes andam mais depressa.
  const pace = isFastPace(state) ? FAST_OUTPUT : 1;
  return {
    center,
    harvested,
    buildings,
    foodEaten,
    hammers: Math.floor(hammers * hammerBonus * pace),
    bells: Math.round((colonyBells(state, colony, workers.length) + (needs.met ? delivered * CONTENT_BELLS : 0)) * pace),
    crosses: Math.round(colonyCrosses(state, colony, workers.length) * pace),
    needs,
    net
  };
};

/** Sinos: o paço toca sempre um pouco; estadistas tocam mais; gráfica, Tiradentes e Paine ampliam. */
export const colonyBells = (state: GameState, colony: Colony, population: number): number => {
  if (population === 0) return 0;
  const statesmen = workingIn(state, colony, "townHall").reduce((sum, u) => sum + WORKSHOP_FACTOR[u.origin], 0);
  const owner = state.players.find((p) => p.id === colony.owner);
  const press = buildingLevel(colony.buildings, "printingPress") > 0 ? 1.5 : 1;
  const tiradentes = hasEffect(owner, "bells") ? 1.5 : 1;
  const paine = owner !== undefined && hasEffect(owner, "taxBells") ? 1 + owner.taxRate / 100 : 1;
  const perStatesman = BUILDING_INFO.townHall.perWorker[0] ?? 3;
  return Math.floor((BASE_BELLS + statesmen * perStatesman) * press * tiradentes * paine);
};

const workingIn = (state: GameState, colony: Colony, building: BuildingKind): Unit[] =>
  state.units.filter((u) => u.work?.colonyId === colony.id && u.work.job.kind === "building" && u.work.job.building === building);

/** Comida para nascer um colono (francos precisam de menos). */
export const growthFood = (state: GameState, colony: Colony): number => {
  const nation = hasNationBonus(state.players.find((p) => p.id === colony.owner)?.nation, "growth") ? 0.8 : 1;
  const pace = isFastPace(state) ? FAST_GROWTH : 1;
  return Math.round(GROWTH_FOOD * nation * pace);
};

/** Cruzes: toda colônia reza um pouco; pregadores na capela ou igreja rezam mais. */
export const colonyCrosses = (state: GameState, colony: Colony, population: number): number => {
  if (population === 0) return 0;
  const level = buildingLevel(colony.buildings, "church");
  const perPreacher = level === 0 ? 0 : (BUILDING_INFO.church.perWorker[level - 1] ?? 0);
  const preachers = workingIn(state, colony, "church").reduce((sum, u) => sum + WORKSHOP_FACTOR[u.origin], 0);
  const immigration = hasNationBonus(state.players.find((p) => p.id === colony.owner)?.nation, "immigration") ? 1.5 : 1;
  return Math.floor((BASE_CROSSES + preachers * perPreacher) * immigration);
};

interface ColonyTurn {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
  readonly bells: number;
  readonly crosses: number;
}

const advanceConstruction = (colony: Colony, hammers: number): { colony: Colony; events: GameEvent[] } => {
  const total = colony.hammers + hammers;
  if (colony.construction === null) {
    return { colony: { ...colony, hammers: Math.min(total, MAX_IDLE_HAMMERS) }, events: [] };
  }
  if (colony.construction === "wagon") {
    if (total < WAGON_HAMMERS) return { colony: { ...colony, hammers: total }, events: [] };
    return {
      colony: { ...colony, construction: null, hammers: total - WAGON_HAMMERS },
      events: [{ kind: "unitBuilt", colonyId: colony.id, unit: "wagon" }]
    };
  }
  if (colony.construction === "artillery") {
    if (total < ARTILLERY_HAMMERS) return { colony: { ...colony, hammers: total }, events: [] };
    if (amountOf(colony.storage, "tools") < ARTILLERY_TOOLS) {
      return {
        colony: { ...colony, hammers: total },
        events: [{ kind: "constructionNeedsTools", colonyId: colony.id, building: "artillery", tools: ARTILLERY_TOOLS }]
      };
    }
    return {
      colony: {
        ...colony,
        hammers: total - ARTILLERY_HAMMERS,
        storage: addAmounts(colony.storage, { tools: ARTILLERY_TOOLS }, -1)
      },
      events: [{ kind: "unitBuilt", colonyId: colony.id, unit: "artillery" }]
    };
  }
  const building = colony.construction;
  const cost = nextLevelCost(colony.buildings, building);
  if (cost === null) return { colony: { ...colony, construction: null, hammers: total }, events: [] };
  if (total < cost.hammers) return { colony: { ...colony, hammers: total }, events: [] };

  if (amountOf(colony.storage, "tools") < cost.tools) {
    return {
      colony: { ...colony, hammers: total },
      events: [{ kind: "constructionNeedsTools", colonyId: colony.id, building, tools: cost.tools }]
    };
  }

  const level = buildingLevel(colony.buildings, building) + 1;
  return {
    colony: {
      ...colony,
      buildings: withLevel(colony.buildings, building, level),
      storage: addAmounts(colony.storage, { tools: cost.tools }, -1),
      construction: null,
      hammers: total - cost.hammers
    },
    events: [{ kind: "buildingCompleted", colonyId: colony.id, building, level }]
  };
};

/** Um turno de uma colônia: produz, constrói, cresce ou passa fome, estraga o excedente. */
const runColony = (state: GameState, colonyId: string): ColonyTurn => {
  const colony = findColony(state, colonyId);
  if (colony === null) return { state, events: [], bells: 0, crosses: 0 };
  // Milícia chamada numa batalha: neste turno ninguém trabalhou.
  if (colony.mustered) return { state: replaceColony(state, colony.id, (c) => ({ ...c, mustered: false })), events: [], bells: 0, crosses: 0 };
  const production = colonyProduction(state, colony);
  const events: GameEvent[] = [];

  const wanting = production.needs.demand > 0 && !production.needs.met;
  if (wanting && !colony.wanting) events.push({ kind: "colonyWants", colonyId: colony.id, demand: production.needs.demand });
  if (!wanting && colony.wanting) events.push({ kind: "colonyContent", colonyId: colony.id });
  const stocked: Colony = {
    ...colony,
    storage: addAmounts(colony.storage, production.net),
    liberty: colony.liberty + production.bells,
    wanting
  };
  const built = advanceConstruction(stocked, production.hammers);
  events.push(...built.events);
  let current = replaceColony(state, colony.id, () => built.colony);
  for (const event of built.events) {
    if (event.kind !== "unitBuilt") continue;
    current = addUnit(current, { kind: event.unit, owner: colony.owner, position: colony.position }).state;
  }

  const food = amountOf(built.colony.storage, "food");
  if (food < 0) {
    // Fome: um colono morre e o estoque de comida zera.
    const victim = workersOf(current, colony.id).at(-1);
    current = replaceColony(current, colony.id, (c) => ({ ...c, storage: addAmounts(c.storage, { food: -food }) }));
    if (victim !== undefined) {
      current = { ...current, units: current.units.filter((u) => u.id !== victim.id) };
      events.push({ kind: "colonistStarved", colonyId: colony.id });
    }
  } else if (food >= growthFood(state, colony) && !wanting) {
    // Colônia insatisfeita não cresce: a comida fica guardada até chegarem os bens.
    const needed = growthFood(state, colony);
    current = replaceColony(current, colony.id, (c) => ({ ...c, storage: addAmounts(c.storage, { food: -needed }) }));
    const born = addUnit(current, { kind: "colonist", owner: colony.owner, position: colony.position });
    current = born.state;
    events.push({ kind: "colonyGrew", colonyId: colony.id, unitId: born.unitId });
  }

  // O que passa da capacidade do armazém se perde (comida não conta).
  const capacity = storageCapacity(built.colony.buildings);
  const afterGrowth = findColony(current, colony.id);
  if (afterGrowth !== null) {
    let storage = afterGrowth.storage;
    for (const good of GOODS) {
      if (good === "food") continue;
      const excess = amountOf(storage, good) - capacity;
      if (excess <= 0) continue;
      storage = addAmounts(storage, goodAmount(good, -excess));
      events.push({ kind: "goodsSpoiled", colonyId: colony.id, good, amount: excess });
    }
    current = replaceColony(current, colony.id, (c) => ({ ...c, storage }));
  }

  return { state: current, events, bells: production.bells, crosses: production.crosses };
};

/** Roda todas as colônias de um jogador. */
export const runColonies = (state: GameState, playerId: PlayerId): ColonyTurn =>
  state.colonies
    .filter((colony) => colony.owner === playerId)
    .reduce<ColonyTurn>(
      (acc, colony) => {
        const result = runColony(acc.state, colony.id);
        return {
          state: result.state,
          events: [...acc.events, ...result.events],
          bells: acc.bells + result.bells,
          crosses: acc.crosses + result.crosses
        };
      },
      { state, events: [], bells: 0, crosses: 0 }
    );


export interface FoodForecast {
  /** Comida no armazém agora. */
  readonly stored: number;
  /** Saldo de comida por turno. */
  readonly net: number;
  /** Turnos até alguém morrer de fome (1 = no fim deste turno), ou null se a comida não falta. */
  readonly starvesIn: number | null;
}

/** Previsão de fome: com saldo negativo, quando o armazém zera, um colono morre por turno. */
export const foodForecast = (state: GameState, colony: Colony): FoodForecast => {
  const stored = amountOf(colony.storage, "food");
  const net = amountOf(colonyProduction(state, colony).net, "food");
  if (net >= 0) return { stored, net, starvesIn: null };
  return { stored, net, starvesIn: Math.floor(stored / -net) + 1 };
};

/** Colônias do jogador onde alguém morre de fome no fim deste turno. */
export const starvingColonies = (state: GameState, owner: PlayerId): Colony[] =>
  state.colonies.filter((c) => c.owner === owner && foodForecast(state, c).starvesIn === 1);
