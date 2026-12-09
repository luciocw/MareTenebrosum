import { breakTreaty, treatyPartnerAt } from "./diplomacy.ts";
import {
  addAmounts,
  amountOf,
  BUILDING_INFO,
  buildingLevel,
  COLONY_NAMES,
  initialBuildings,
  MUSKETS_PER_SOLDIER,
  nextLevelCost,
  tileYield,
  type BuildingKind,
  type Good
} from "./economy.ts";
import { CAMPAIGN_COLONY_NAMES } from "./campaigns.ts";
import { findPlayer, revealForPlayer } from "./fog.ts";
import { chebyshevDistance, inBounds, isWaterAt, neighbors, samePosition, terrainAt } from "./map.ts";
import { COLONY_SIGHT, UNIT_INFO } from "./rules.ts";
import type { Colony, GameState, Job, Position, Unit, ConstructionTarget } from "./types.ts";
import { findUnit, replaceUnit } from "./units.ts";

export type ColonyError =
  | "unit-not-found"
  | "not-your-unit"
  | "colony-not-found"
  | "cannot-found"
  | "soldier-cannot-found"
  | "bound-cannot-found"
  | "no-moves-left"
  | "on-water"
  | "too-close"
  | "not-a-colonist"
  | "not-in-colony"
  | "out-of-range"
  | "tile-taken"
  | "needs-docks"
  | "no-yield"
  | "building-missing"
  | "building-full"
  | "not-a-soldier"
  | "cannot-ordain"
  | "not-a-missionary"
  | "not-enough-muskets"
  | "max-level";

export type ColonyResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly error: ColonyError };

const fail = (error: ColonyError): ColonyResult => ({ ok: false, error });

export const findColony = (state: GameState, colonyId: string): Colony | null =>
  state.colonies.find((colony) => colony.id === colonyId) ?? null;

export const colonyAt = (state: GameState, position: Position): Colony | null =>
  state.colonies.find((colony) => samePosition(colony.position, position)) ?? null;

export const replaceColony = (state: GameState, colonyId: string, update: (colony: Colony) => Colony): GameState => ({
  ...state,
  colonies: state.colonies.map((colony) => (colony.id === colonyId ? update(colony) : colony))
});

/** Colonos trabalhando nesta colônia. */
export const workersOf = (state: GameState, colonyId: string): Unit[] =>
  state.units.filter((unit) => unit.work?.colonyId === colonyId);

/** Unidades paradas no tile da colônia (fora do trabalho e fora de navios). */
export const visitorsOf = (state: GameState, colony: Colony): Unit[] =>
  state.units.filter(
    (unit) =>
      unit.work === null && unit.carriedBy === null && unit.europe === null && samePosition(unit.position, colony.position)
  );

/** A colônia fica no litoral: navios podem atracar. */
export const isCoastal = (state: GameState, colony: Colony): boolean =>
  neighbors(state.map, colony.position).some((p) => isWaterAt(state.map, p));

/** Por que esta unidade não pode fundar uma colônia aqui, ou null se pode. */
export const foundColonyBlocker = (state: GameState, unitId: string): ColonyError | null => {
  const unit = findUnit(state, unitId);
  if (unit === null) return "unit-not-found";
  if (unit.owner !== state.currentPlayerId) return "not-your-unit";
  // Só colonos livres fundam colônias: soldados guardam, servos e condenados servem.
  if (unit.kind === "soldier") return "soldier-cannot-found";
  if (unit.kind !== "colonist") return "cannot-found";
  if (unit.origin !== "free") return "bound-cannot-found";
  if (unit.carriedBy !== null || unit.work !== null || unit.europe !== null) return "cannot-found";
  // Fundar não exige movimento sobrando: dá para explorar e fundar no mesmo turno.
  if (isWaterAt(state.map, unit.position)) return "on-water";
  const tooClose =
    state.colonies.some((colony) => chebyshevDistance(colony.position, unit.position) < 2) ||
    state.settlements.some((settlement) => chebyshevDistance(settlement.position, unit.position) < 2);
  if (tooClose) return "too-close";
  return null;
};

const nextColonyName = (state: GameState, owner: string): string => {
  const player = findPlayer(state, owner);
  const names = player === null ? [] : (CAMPAIGN_COLONY_NAMES[state.campaign]?.[player.nation] ?? COLONY_NAMES[player.nation]);
  const founded = state.colonies.filter((colony) => colony.owner === owner).length;
  return names[founded] ?? `${names[0] ?? "Colônia"} ${founded + 1}`;
};

/** Melhor tile livre em volta da colônia para começar a produzir comida. */
const bestFoodTile = (state: GameState, colony: Colony): Position | null => {
  const candidates = neighbors(state.map, colony.position).filter(
    (p) => tileTakenBy(state, colony.id, p) === null && !isWaterAt(state.map, p)
  );
  let best: Position | null = null;
  let bestYield = 0;
  for (const p of candidates) {
    const terrain = terrainAt(state.map, p);
    if (terrain === null) continue;
    const food = tileYield(terrain, "food");
    if (food > bestYield) {
      best = p;
      bestYield = food;
    }
  }
  return best;
};

/**
 * Funda uma colônia onde a unidade está. Um soldado dá baixa: vira colono e
 * os mosquetes ficam no armazém. O fundador começa a trabalhar no melhor tile de comida.
 */
export const foundColony = (state: GameState, unitId: string): ColonyResult => {
  const blocker = foundColonyBlocker(state, unitId);
  if (blocker !== null) return fail(blocker);
  const unit = findUnit(state, unitId);
  if (unit === null) return fail("unit-not-found");

  const colony: Colony = {
    id: `c${state.nextColonyId}`,
    name: nextColonyName(state, unit.owner),
    owner: unit.owner,
    position: unit.position,
    buildings: initialBuildings(),
    storage: {},
    construction: null,
    hammers: 0,
    liberty: 0,
    lessons: 0,
    wanting: false,
    mustered: false
  };

  const founded: GameState = {
    ...state,
    colonies: [...state.colonies, colony],
    nextColonyId: state.nextColonyId + 1
  };
  const asColonist = replaceUnit(founded, unit.id, (u) => ({ ...u, destination: null }));
  const revealed = revealForPlayer(asColonist, unit.owner, colony.position, COLONY_SIGHT);

  // Fundar dentro da zona de um tratado de fronteira quebra o tratado.
  const partner = treatyPartnerAt(state, unit.owner, unit.position);
  const honored = partner === null ? revealed : breakTreaty(revealed, unit.owner, partner);
  const tile = bestFoodTile(honored, colony);
  const job: Job = tile === null ? { kind: "building", building: "carpenter" } : { kind: "tile", position: tile, good: "food" };
  const working = assignWork(honored, unit.id, colony.id, job);
  return working.ok ? working : { ok: true, state: honored };
};

/** Id do colono que trabalha este tile para esta colônia, ou null. */
export const tileTakenBy = (state: GameState, colonyId: string, position: Position): string | null => {
  const worker = state.units.find(
    (unit) => unit.work !== null && unit.work.job.kind === "tile" && samePosition(unit.work.job.position, position)
  );
  if (worker !== undefined) return worker.id;
  // Tile de outra colônia (o centro) também não pode ser trabalhado.
  const other = state.colonies.find((colony) => colony.id !== colonyId && samePosition(colony.position, position));
  return other === undefined ? null : other.id;
};

const unitIsAtColony = (unit: Unit, colony: Colony): boolean =>
  unit.work?.colonyId === colony.id || (unit.carriedBy === null && samePosition(unit.position, colony.position));

/** Põe um colono para trabalhar num tile em volta ou num prédio. */
export const assignWork = (state: GameState, unitId: string, colonyId: string, job: Job): ColonyResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return fail("unit-not-found");
  const colony = findColony(state, colonyId);
  if (colony === null) return fail("colony-not-found");
  if (unit.owner !== state.currentPlayerId || colony.owner !== unit.owner) return fail("not-your-unit");
  if (unit.kind !== "colonist") return fail("not-a-colonist");
  if (!unitIsAtColony(unit, colony)) return fail("not-in-colony");

  if (job.kind === "tile") {
    if (!inBounds(state.map, job.position) || chebyshevDistance(job.position, colony.position) !== 1) {
      return fail("out-of-range");
    }
    const takenBy = tileTakenBy(state, colony.id, job.position);
    if (takenBy !== null && takenBy !== unit.id) return fail("tile-taken");
    if (isWaterAt(state.map, job.position) && buildingLevel(colony.buildings, "docks") < 1) return fail("needs-docks");
    const terrain = terrainAt(state.map, job.position);
    if (terrain === null || tileYield(terrain, job.good) <= 0) return fail("no-yield");
  } else {
    const info = BUILDING_INFO[job.building];
    if (buildingLevel(colony.buildings, job.building) < 1 || info.workerSlots === 0) return fail("building-missing");
    const inside = workersOf(state, colony.id).filter(
      (w) => w.id !== unit.id && w.work?.job.kind === "building" && w.work.job.building === job.building
    );
    if (inside.length >= info.workerSlots) return fail("building-full");
  }

  return {
    ok: true,
    state: replaceUnit(state, unit.id, (u) => ({
      ...u,
      position: colony.position,
      movesLeft: 0,
      destination: null,
      fortified: false,
      task: null,
      work: { colonyId: colony.id, job }
    }))
  };
};

/** Tira o colono do trabalho: ele fica de pé no tile da colônia. */
export const releaseWork = (state: GameState, unitId: string): ColonyResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return fail("unit-not-found");
  if (unit.owner !== state.currentPlayerId) return fail("not-your-unit");
  if (unit.work === null) return fail("not-in-colony");
  return { ok: true, state: replaceUnit(state, unit.id, (u) => ({ ...u, work: null })) };
};

/** Soldado na colônia dá baixa: vira colono e os mosquetes vão para o armazém. */
export const disarmSoldier = (state: GameState, unitId: string): ColonyResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return fail("unit-not-found");
  if (unit.owner !== state.currentPlayerId) return fail("not-your-unit");
  if (unit.kind !== "soldier") return fail("not-a-soldier");
  const colony = colonyAt(state, unit.position);
  if (colony === null || unit.carriedBy !== null) return fail("not-in-colony");
  const disarmed = replaceUnit(state, unit.id, (u) => ({ ...u, kind: "colonist", movesLeft: Math.min(u.movesLeft, UNIT_INFO.colonist.moves) }));
  return {
    ok: true,
    state: replaceColony(disarmed, colony.id, (c) => ({ ...c, storage: addAmounts(c.storage, { muskets: MUSKETS_PER_SOLDIER }) }))
  };
};

/** Colono parado na colônia pega mosquetes do armazém e vira soldado. */
export const armColonist = (state: GameState, unitId: string): ColonyResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return fail("unit-not-found");
  if (unit.owner !== state.currentPlayerId) return fail("not-your-unit");
  if (unit.kind !== "colonist" || unit.work !== null) return fail("not-a-colonist");
  const colony = colonyAt(state, unit.position);
  if (colony === null || unit.carriedBy !== null) return fail("not-in-colony");
  if (amountOf(colony.storage, "muskets") < MUSKETS_PER_SOLDIER) return fail("not-enough-muskets");
  const armed = replaceUnit(state, unit.id, (u) => ({ ...u, kind: "soldier" }));
  return {
    ok: true,
    state: replaceColony(armed, colony.id, (c) => ({ ...c, storage: addAmounts(c.storage, { muskets: MUSKETS_PER_SOLDIER }, -1) }))
  };
};

/** Colono livre e parado numa colônia (com capela ou igreja) é ordenado missionário. */
export const ordainMissionary = (state: GameState, unitId: string): ColonyResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return fail("unit-not-found");
  if (unit.owner !== state.currentPlayerId) return fail("not-your-unit");
  if (unit.kind !== "colonist" || unit.work !== null) return fail("not-a-colonist");
  if (unit.origin !== "free") return fail("cannot-ordain");
  const colony = colonyAt(state, unit.position);
  if (colony === null || unit.carriedBy !== null) return fail("not-in-colony");
  if (buildingLevel(colony.buildings, "church") < 1) return fail("building-missing");
  return { ok: true, state: replaceUnit(state, unit.id, (u) => ({ ...u, kind: "missionary", skill: null, practice: null })) };
};

/** Missionário numa colônia deixa a missão e volta a ser colono. */
export const releaseMissionary = (state: GameState, unitId: string): ColonyResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return fail("unit-not-found");
  if (unit.owner !== state.currentPlayerId) return fail("not-your-unit");
  if (unit.kind !== "missionary") return fail("not-a-missionary");
  if (colonyAt(state, unit.position) === null || unit.carriedBy !== null) return fail("not-in-colony");
  return { ok: true, state: replaceUnit(state, unit.id, (u) => ({ ...u, kind: "colonist" })) };
};

/** Escolhe a obra da colônia (ou null para nenhuma). */
export const setConstruction = (state: GameState, colonyId: string, building: ConstructionTarget | null): ColonyResult => {
  const colony = findColony(state, colonyId);
  if (colony === null) return fail("colony-not-found");
  if (colony.owner !== state.currentPlayerId) return fail("not-your-unit");
  if (building === "wagon") {
    if (!canBuildWagon(state, colony.owner)) return fail("max-level");
  } else if (building === "artillery") {
    if (!canBuildArtillery(colony)) return fail("building-missing");
  } else if (building !== null && nextLevelCost(colony.buildings, building) === null) return fail("max-level");
  return { ok: true, state: replaceColony(state, colonyId, (c) => ({ ...c, construction: building })) };
};

/** Martelos para montar uma carroça (sem ferramentas). */
export const WAGON_HAMMERS = 40;

/** Uma carroça por colônia, no máximo (contando as que estão sendo montadas). */
export const canBuildWagon = (state: GameState, owner: string): boolean => {
  const wagons = state.units.filter((u) => u.owner === owner && u.kind === "wagon").length;
  const colonies = state.colonies.filter((c) => c.owner === owner);
  const building = colonies.filter((c) => c.construction === "wagon").length;
  return wagons + building < colonies.length;
};

/** Martelos e ferramentas para fundir uma peça de artilharia. */
export const ARTILLERY_HAMMERS = 192;
export const ARTILLERY_TOOLS = 40;

/** Artilharia só sai de colônia com arsenal. */
export const canBuildArtillery = (colony: Colony): boolean => buildingLevel(colony.buildings, "armory") >= 1;

/** Prédios que ainda podem ser construídos ou melhorados nesta colônia. */
export const buildableOptions = (colony: Colony): BuildingKind[] =>
  BUILDABLE_ORDER.filter((kind) => nextLevelCost(colony.buildings, kind) !== null);

const BUILDABLE_ORDER: readonly BuildingKind[] = [
  "docks",
  "printingPress",
  "stockade",
  "warehouse",
  "armory",
  "carpenter",
  "blacksmith",
  "distillery",
  "tobacconist",
  "weaver",
  "furTrader"
];

/** Bem do tile para o qual o colono passa ao tocar de novo no mesmo tile. */
export const nextTileGood = (goods: readonly Good[], current: Good): Good =>
  goods[(goods.indexOf(current) + 1) % goods.length] ?? current;
