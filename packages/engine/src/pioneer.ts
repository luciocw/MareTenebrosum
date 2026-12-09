/**
 * Pioneiros: colonos com ferramentas que melhoram a terra.
 * - Estrada: andar entre dois tiles com estrada custa um terço do passo.
 * - Arar: +1 de comida e +1 da lavoura (algodão, tabaco, açúcar) no tile.
 * - Derrubar mata: a floresta vira planície e rende madeira para a colônia mais próxima.
 */
import { colonyAt } from "./colony.ts";
import { addAmounts, amountOf, tileYield, type Good } from "./economy.ts";
import { chebyshevDistance, isWaterAt, terrainAt, tileIndex } from "./map.ts";
import { MOVE_STEP, pacedTurns, type Terrain } from "./rules.ts";
import type { GameEvent, GameState, PioneerWork, PlayerId, Position, Unit } from "./types.ts";
import { findUnit, replaceUnit } from "./units.ts";

/** Ferramentas gastas em cada trabalho. */
export const TOOLS_PER_JOB = 20;
/** Quantas ferramentas um pioneiro leva no máximo. */
export const MAX_PIONEER_TOOLS = 100;
/** Custo de movimento numa estrada (o passo normal custa MOVE_STEP). */
export const ROAD_COST = MOVE_STEP / 3;
/** Turnos de trabalho de cada melhoria. */
export const PIONEER_TURNS: Readonly<Record<PioneerWork, number>> = { road: 2, plow: 4, clear: 4 };
/** Madeira que a derrubada de mata manda para a colônia próxima. */
export const CLEARING_LUMBER = 40;
/** Distância máxima até a colônia que recebe a madeira. */
const LUMBER_REACH = 3;

const PLOWABLE: ReadonlySet<Terrain> = new Set(["plains", "grassland", "marsh", "desert", "tundra"]);
const CROPS: ReadonlySet<Good> = new Set(["food", "cotton", "tobacco", "sugar"]);

export type PioneerError =
  | "no-unit"
  | "not-your-unit"
  | "pioneer-not-colonist"
  | "carried"
  | "working"
  | "no-tools"
  | "already-done"
  | "wrong-terrain"
  | "pioneer-not-in-colony"
  | "no-tools-in-colony";

export type PioneerResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: PioneerError };

const fail = (error: PioneerError): PioneerResult => ({ ok: false, error });

/** Tile com estrada? Colônias contam como estrada. */
export const hasRoad = (state: GameState, position: Position): boolean =>
  state.roads.includes(tileIndex(state.map, position)) || colonyAt(state, position) !== null;

export const isPlowed = (state: GameState, position: Position): boolean => state.plowed.includes(tileIndex(state.map, position));

/** Bônus do arado para um bem num tile. */
export const plowBonus = (state: GameState, position: Position, terrain: Terrain, good: Good): number =>
  isPlowed(state, position) && CROPS.has(good) && tileYield(terrain, good) > 0 ? 1 : 0;

export const toolsCarried = (unit: Unit): number => amountOf(unit.goods, "tools");

/** O colono pega ferramentas do armazém da colônia onde está e vira pioneiro. */
export const equipPioneer = (state: GameState, unitId: string): PioneerResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return fail("no-unit");
  if (unit.owner !== state.currentPlayerId) return fail("not-your-unit");
  if (unit.kind !== "colonist") return fail("pioneer-not-colonist");
  if (unit.carriedBy !== null) return fail("carried");
  if (unit.work !== null) return fail("working");
  const colony = colonyAt(state, unit.position);
  if (colony === null || colony.owner !== unit.owner) return fail("pioneer-not-in-colony");
  const amount = Math.min(MAX_PIONEER_TOOLS - toolsCarried(unit), amountOf(colony.storage, "tools"));
  if (amount < TOOLS_PER_JOB) return fail("no-tools-in-colony");
  return {
    ok: true,
    state: {
      ...replaceUnit(state, unitId, (u) => ({ ...u, goods: addAmounts(u.goods, { tools: amount }) })),
      colonies: state.colonies.map((c) => (c.id === colony.id ? { ...c, storage: addAmounts(c.storage, { tools: -amount }) } : c))
    }
  };
};

/** Por que este trabalho não pode ser feito aqui (ou null se pode). */
export const pioneerBlocker = (state: GameState, unit: Unit, work: PioneerWork): PioneerError | null => {
  if (unit.owner !== state.currentPlayerId) return "not-your-unit";
  if (unit.kind !== "colonist") return "pioneer-not-colonist";
  if (unit.carriedBy !== null) return "carried";
  if (unit.work !== null) return "working";
  if (toolsCarried(unit) < TOOLS_PER_JOB) return "no-tools";
  const terrain = terrainAt(state.map, unit.position);
  if (terrain === null || isWaterAt(state.map, unit.position)) return "wrong-terrain";
  if (work === "road") return hasRoad(state, unit.position) ? "already-done" : null;
  if (work === "plow") {
    if (!PLOWABLE.has(terrain)) return "wrong-terrain";
    return isPlowed(state, unit.position) ? "already-done" : null;
  }
  return terrain === "forest" ? null : "wrong-terrain";
};

/** Começa um trabalho de pioneiro no tile onde a unidade está. Gasta as ferramentas na hora. */
export const startPioneerWork = (state: GameState, unitId: string, work: PioneerWork): PioneerResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return fail("no-unit");
  const blocker = pioneerBlocker(state, unit, work);
  if (blocker !== null) return fail(blocker);
  return {
    ok: true,
    state: replaceUnit(state, unitId, (u) => ({
      ...u,
      goods: addAmounts(u.goods, { tools: -TOOLS_PER_JOB }),
      task: { kind: work, turnsLeft: pacedTurns(state, PIONEER_TURNS[work]) },
      fortified: false,
      destination: null,
      movesLeft: 0
    }))
  };
};

/** Conclui uma melhoria no tile. */
const completeWork = (state: GameState, unit: Unit, work: PioneerWork): { state: GameState; lumber: number } => {
  const index = tileIndex(state.map, unit.position);
  if (work === "road") return { state: { ...state, roads: [...state.roads, index] }, lumber: 0 };
  if (work === "plow") return { state: { ...state, plowed: [...state.plowed, index] }, lumber: 0 };

  const tiles = state.map.tiles.map((terrain, i): Terrain => (i === index ? "plains" : terrain));
  const cleared: GameState = { ...state, map: { ...state.map, tiles } };
  const receiver = state.colonies
    .filter((c) => c.owner === unit.owner && chebyshevDistance(c.position, unit.position) <= LUMBER_REACH)
    .sort((a, b) => chebyshevDistance(a.position, unit.position) - chebyshevDistance(b.position, unit.position))[0];
  if (receiver === undefined) return { state: cleared, lumber: 0 };
  return {
    state: {
      ...cleared,
      colonies: cleared.colonies.map((c) => (c.id === receiver.id ? { ...c, storage: addAmounts(c.storage, { lumber: CLEARING_LUMBER }) } : c))
    },
    lumber: CLEARING_LUMBER
  };
};

/** Fim de turno: os pioneiros do jogador avançam um turno de trabalho. */
export const runPioneers = (state: GameState, playerId: PlayerId): { state: GameState; events: GameEvent[] } => {
  let current = state;
  const events: GameEvent[] = [];
  for (const unit of state.units.filter((u) => u.owner === playerId && u.task !== null)) {
    const task = unit.task;
    if (task === null) continue;
    if (task.turnsLeft > 1) {
      current = replaceUnit(current, unit.id, (u) => ({ ...u, task: { ...task, turnsLeft: task.turnsLeft - 1 } }));
      continue;
    }
    const done = completeWork(current, unit, task.kind);
    current = replaceUnit(done.state, unit.id, (u) => ({ ...u, task: null }));
    events.push({ kind: "improvementDone", unitId: unit.id, work: task.kind, lumber: done.lumber });
  }
  return { state: current, events };
};
