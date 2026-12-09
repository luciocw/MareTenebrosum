import { hasNationBonus, TERRAIN_INFO } from "./rules.ts";
import { BASE_CROSSES, CONVERT_FIELD_GOODS, WORKSHOP_FACTOR } from "./immigration.ts";
import { plowBonus } from "./pioneer.ts";
import { hasEffect } from "./fathers.ts";
import { findColony, replaceColony, WAGON_HAMMERS, workersOf } from "./colony.ts";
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
import type { Colony, GameEvent, GameState, PlayerId, Unit } from "./types.ts";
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
  /** Variação final do armazém neste turno (sem contar estrago). */
  readonly net: GoodAmounts;
}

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

/** Calcula, sem alterar nada, o que a colônia produz e consome neste turno. */
export const colonyProduction = (state: GameState, colony: Colony): ColonyProduction => {
  const workers = workersOf(state, colony.id);
  const center = centerProduction(state, colony);

  let harvested: GoodAmounts = center;
  for (const worker of workers) {
    const job = worker.work?.job;
    if (job === undefined || job.kind !== "tile") continue;
    const terrain = terrainAt(state.map, job.position);
    if (terrain === null) continue;
    // Especialista produz o dobro do bem do seu ofício; Hudson no conselho rende mais peles.
    const expertise = worker.skill === job.good ? 2 : 1;
    const ownerPlayer = state.players.find((p) => p.id === colony.owner);
    const hudson = job.good === "furs" && hasEffect(ownerPlayer, "furs") ? 1.5 : 1;
    const trappers = job.good === "furs" && hasNationBonus(ownerPlayer?.nation, "furs") ? 1.5 : 1;
    const fishers = job.good === "food" && TERRAIN_INFO[terrain].isWater && hasNationBonus(ownerPlayer?.nation, "fishing") ? 1 : 0;
    const convert = worker.origin === "convert" && CONVERT_FIELD_GOODS.has(job.good) ? 1 : 0;
    const base = tileYield(terrain, job.good) + plowBonus(state, job.position, terrain, job.good) + fishers + convert;
    harvested = addAmounts(harvested, goodAmount(job.good, Math.floor(base * expertise * hudson * trappers)));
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
    const capacity = inside.reduce((sum, w) => sum + Math.floor((info.perWorker[level - 1] ?? 0) * WORKSHOP_FACTOR[w.origin] * industry), 0);
    const available =
      amountOf(colony.storage, info.input) + amountOf(harvested, info.input) + amountOf(made, info.input) - amountOf(used, info.input);
    const consumed = Math.max(0, Math.min(capacity, available));
    used = addAmounts(used, goodAmount(info.input, consumed));
    if (info.output === "hammers") hammers += consumed;
    else made = addAmounts(made, goodAmount(info.output, consumed));
    buildings.push({ building, workers: count, consumed, produced: consumed });
  }

  const net = addAmounts(addAmounts(addAmounts(harvested, made), used, -1), { food: foodEaten }, -1);
  return {
    center,
    harvested,
    buildings,
    foodEaten,
    hammers: Math.floor(hammers * hammerBonus),
    bells: colonyBells(state, colony, workers.length),
    crosses: colonyCrosses(state, colony, workers.length),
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
export const growthFood = (state: GameState, colony: Colony): number =>
  hasNationBonus(state.players.find((p) => p.id === colony.owner)?.nation, "growth") ? Math.round(GROWTH_FOOD * 0.8) : GROWTH_FOOD;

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
  const production = colonyProduction(state, colony);
  const events: GameEvent[] = [];

  const stocked: Colony = { ...colony, storage: addAmounts(colony.storage, production.net), liberty: colony.liberty + production.bells };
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
  } else if (food >= growthFood(state, colony)) {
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

