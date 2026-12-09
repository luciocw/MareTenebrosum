import { resolveRumor } from "./rumors.ts";
import { hasRoad, ROAD_COST } from "./pioneer.ts";
import { playerHasEffect } from "./fathers.ts";
import { colonyAt, isCoastal } from "./colony.ts";
import { isExplored, revealForPlayer } from "./fog.ts";
import { settlementAt } from "./natives.ts";
import { chebyshevDistance, inBounds, isAdjacent, isWaterAt, neighbors, samePosition, terrainAt, tileIndex } from "./map.ts";
import { MOVE_STEP, TERRAIN_INFO, UNIT_INFO } from "./rules.ts";
import type { GameEvent, GameState, Position, Unit } from "./types.ts";
import { cargoOf, findUnit, freeSlots, maxMoves, replaceUnit, transportWithSpaceAt } from "./units.ts";

export type MoveError =
  | "unit-not-found"
  | "not-your-unit"
  | "no-moves-left"
  | "out-of-bounds"
  | "not-adjacent"
  | "impassable"
  | "no-transport"
  | "no-path"
  | "not-in-port"
  | "busy"
  | "occupied";

/** discovery: o que a unidade achou num rumor ao chegar (se achou). */
export type MoveResult =
  | { readonly ok: true; readonly state: GameState; readonly discovery?: GameEvent }
  | { readonly ok: false; readonly error: MoveError };

/** Depois de pisar em terra: resolve o rumor do tile, se houver. */
const withRumor = (state: GameState, unitId: string): MoveResult => {
  const found = resolveRumor(state, unitId);
  return found.event === null ? { ok: true, state } : { ok: true, state: found.state, discovery: found.event };
};

const fail = (error: MoveError): MoveResult => ({ ok: false, error });

/** Tile com colônia ou unidade (fora de navio) de outra nação. */
export const isForeignOccupied = (state: GameState, owner: string, position: Position): boolean => {
  const colony = colonyAt(state, position);
  if (colony !== null && colony.owner !== owner) return true;
  return state.units.some(
    (u) => u.owner !== owner && u.europe === null && u.carriedBy === null && u.work === null && samePosition(u.position, position)
  );
};

/** O tile tem uma colônia litorânea do jogador, onde navios atracam. */
export const isFriendlyPort = (state: GameState, owner: string, position: Position): boolean => {
  const colony = colonyAt(state, position);
  return colony !== null && colony.owner === owner && isCoastal(state, colony);
};

/** Custo para uma unidade entrar num tile vizinho, ou null se não pode. */
const stepCost = (state: GameState, unit: Unit, to: Position, from: Position = unit.position): number | null => {
  const terrain = terrainAt(state.map, to);
  if (terrain === null || settlementAt(state, to) !== null || isForeignOccupied(state, unit.owner, to)) return null;
  const toWater = TERRAIN_INFO[terrain].isWater;
  const domain = UNIT_INFO[unit.kind].domain;

  if (domain === "sea") return toWater || isFriendlyPort(state, unit.owner, to) ? MOVE_STEP : null;
  // Estrada nos dois tiles (colônias contam como estrada): um terço do passo.
  if (!toWater && hasRoad(state, from) && hasRoad(state, to)) return ROAD_COST;
  if (!toWater) return TERRAIN_INFO[terrain].moveCost;
  // Unidade de terra só entra na água embarcando num navio.
  return transportWithSpaceAt(state, unit.owner, to) === null ? null : MOVE_STEP;
};

const revealFor = (state: GameState, unit: Unit, at: Position): GameState => {
  const deSoto = playerHasEffect(state, unit.owner, "sight") ? 1 : 0;
  return revealForPlayer(state, unit.owner, at, UNIT_INFO[unit.kind].sight + deSoto);
};

/**
 * Move uma unidade um passo para um tile vizinho.
 * - Navios só andam na água e levam a carga junto.
 * - Unidades de terra entram na água só embarcando, e desembarcar gasta o turno.
 * - Terreno difícil gasta mais pontos, mas com qualquer ponto sobrando a unidade
 *   ainda consegue dar o passo.
 */
export const moveUnit = (state: GameState, unitId: string, to: Position): MoveResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return fail("unit-not-found");
  if (unit.owner !== state.currentPlayerId) return fail("not-your-unit");
  if (unit.work !== null || unit.europe !== null) return fail("busy");
  const carrier = unit.carriedBy === null ? null : findUnit(state, unit.carriedBy);
  if (carrier !== null && carrier.europe !== null) return fail("busy");
  if (unit.movesLeft <= 0) return fail("no-moves-left");
  if (!inBounds(state.map, to)) return fail("out-of-bounds");
  if (!isAdjacent(unit.position, to)) return fail("not-adjacent");

  const domain = UNIT_INFO[unit.kind].domain;
  const toWater = isWaterAt(state.map, to);
  if (settlementAt(state, to) !== null) return fail("impassable");
  if (isForeignOccupied(state, unit.owner, to)) return fail("occupied");

  if (domain === "sea") {
    if (!toWater && !isFriendlyPort(state, unit.owner, to)) return fail("impassable");
    const moved = replaceUnit(state, unit.id, (u) => ({ ...u, position: to, fortified: false, task: null, movesLeft: Math.max(0, u.movesLeft - MOVE_STEP) }));
    const withCargo = cargoOf(moved, unit.id).reduce(
      (acc, cargo) => replaceUnit(acc, cargo.id, (c) => ({ ...c, position: to })),
      moved
    );
    return { ok: true, state: revealFor(withCargo, unit, to) };
  }

  if (toWater) {
    // A carroça não embarca: é de terra e só leva mercadorias.
    if (unit.kind === "wagon") return fail("impassable");
    const transport = transportWithSpaceAt(state, unit.owner, to);
    if (transport === null) return fail("no-transport");
    const boarded = replaceUnit(state, unit.id, (u) => ({ ...u, position: to, fortified: false, task: null, movesLeft: 0, carriedBy: transport.id }));
    return { ok: true, state: boarded };
  }

  if (unit.carriedBy !== null) {
    const landed = replaceUnit(state, unit.id, (u) => ({ ...u, position: to, movesLeft: 0, carriedBy: null }));
    return withRumor(revealFor(landed, unit, to), unit.id);
  }

  const cost = stepCost(state, unit, to) ?? MOVE_STEP;
  const walked = replaceUnit(state, unit.id, (u) => ({ ...u, position: to, fortified: false, task: null, movesLeft: Math.max(0, u.movesLeft - cost) }));
  return withRumor(revealFor(walked, unit, to), unit.id);
};

interface HeapItem {
  readonly index: number;
  readonly priority: number;
}

/** Fila de prioridade mínima simples para o A*. */
const createHeap = () => {
  const items: HeapItem[] = [];

  const swap = (a: number, b: number): void => {
    const itemA = items[a];
    const itemB = items[b];
    if (itemA === undefined || itemB === undefined) return;
    items[a] = itemB;
    items[b] = itemA;
  };

  const priorityAt = (i: number): number => items[i]?.priority ?? Number.POSITIVE_INFINITY;

  const push = (item: HeapItem): void => {
    items.push(item);
    let i = items.length - 1;
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (priorityAt(parent) <= priorityAt(i)) break;
      swap(parent, i);
      i = parent;
    }
  };

  const pop = (): HeapItem | null => {
    const first = items[0];
    const last = items.pop();
    if (first === undefined || last === undefined) return null;
    if (items.length === 0) return first;
    items[0] = last;
    let i = 0;
    for (;;) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (priorityAt(left) < priorityAt(smallest)) smallest = left;
      if (priorityAt(right) < priorityAt(smallest)) smallest = right;
      if (smallest === i) break;
      swap(i, smallest);
      i = smallest;
    }
    return first;
  };

  return { push, pop };
};

/**
 * Caminho mais barato (A*) por tiles já explorados, sem incluir a posição atual.
 * Retorna null se não há caminho.
 */
export const findPath = (state: GameState, unitId: string, to: Position): Position[] | null => {
  const unit = findUnit(state, unitId);
  if (unit === null || !inBounds(state.map, to)) return null;
  if (samePosition(unit.position, to)) return [];
  if (!isExplored(state, unit.owner, to)) return null;

  const map = state.map;
  const startIndex = tileIndex(map, unit.position);
  const goalIndex = tileIndex(map, to);
  const isLandUnit = UNIT_INFO[unit.kind].domain === "land";

  const cost = new Map<number, number>([[startIndex, 0]]);
  const cameFrom = new Map<number, number>();
  const heap = createHeap();
  heap.push({ index: startIndex, priority: 0 });

  for (let current = heap.pop(); current !== null; current = heap.pop()) {
    if (current.index === goalIndex) break;
    const position = { x: current.index % map.width, y: Math.floor(current.index / map.width) };
    const costSoFar = cost.get(current.index) ?? 0;

    for (const next of neighbors(map, position)) {
      if (!isExplored(state, unit.owner, next)) continue;
      const nextIndex = tileIndex(map, next);
      // Unidade de terra só pisa na água como passo final (embarcar).
      if (isLandUnit && isWaterAt(map, next) && nextIndex !== goalIndex) continue;
      const step = stepCost(state, unit, next, position);
      if (step === null) continue;
      const newCost = costSoFar + step;
      if (newCost >= (cost.get(nextIndex) ?? Number.POSITIVE_INFINITY)) continue;
      cost.set(nextIndex, newCost);
      cameFrom.set(nextIndex, current.index);
      heap.push({ index: nextIndex, priority: newCost + chebyshevDistance(next, to) * MOVE_STEP });
    }
  }

  if (!cameFrom.has(goalIndex)) return null;

  const path: Position[] = [];
  for (let index: number | undefined = goalIndex; index !== undefined && index !== startIndex; index = cameFrom.get(index)) {
    path.push({ x: index % map.width, y: Math.floor(index / map.width) });
  }
  return path.reverse();
};

/**
 * Dá uma ordem de ir até um destino: anda o quanto der neste turno e,
 * se não chegar, guarda o destino para continuar nos próximos turnos.
 */
/** Quantos turnos a unidade leva até o destino, contando o movimento que ainda tem hoje. */
export const pathTurns = (state: GameState, unitId: string, to: Position): number | null => {
  const unit = findUnit(state, unitId);
  if (unit === null) return null;
  const path = findPath(state, unitId, to);
  if (path === null) return null;
  let from = unit.position;
  let cost = 0;
  for (const step of path) {
    cost += stepCost(state, unit, step, from) ?? MOVE_STEP;
    from = step;
  }
  const perTurn = Math.max(1, maxMoves(state, unit));
  const beyondToday = Math.max(0, cost - unit.movesLeft);
  return 1 + Math.ceil(beyondToday / perTurn);
};

export const moveAlongPath = (state: GameState, unitId: string, to: Position): MoveResult => {
  // Aldeia nativa: a unidade vai até um tile vizinho e para ali.
  const settlement = settlementAt(state, to);
  if (settlement !== null) {
    const unit = findUnit(state, unitId);
    if (unit === null) return fail("unit-not-found");
    if (isAdjacent(unit.position, to)) return { ok: true, state: replaceUnit(state, unitId, (u) => ({ ...u, destination: null })) };
    const approach = neighbors(state.map, to)
      .map((tile) => ({ tile, path: findPath(state, unitId, tile) }))
      .filter((option): option is { tile: Position; path: Position[] } => option.path !== null)
      .sort((a, b) => a.path.length - b.path.length)[0];
    if (approach === undefined) return fail("no-path");
    return moveAlongPath(state, unitId, approach.tile);
  }

  const path = findPath(state, unitId, to);
  if (path === null) return fail("no-path");

  let current = state;
  let discovery: GameEvent | undefined;
  for (const step of path) {
    const result = moveUnit(current, unitId, step);
    if (!result.ok) break;
    current = result.state;
    if (result.discovery !== undefined) {
      // Achou algo no caminho: para ali, para o jogador ver.
      discovery = result.discovery;
      break;
    }
  }

  const unit = findUnit(current, unitId);
  // Unidade perdida numa emboscada: o movimento aconteceu, e o diário conta o que houve.
  if (unit === null) return discovery === undefined ? fail("unit-not-found") : { ok: true, state: current, discovery };
  const arrived = samePosition(unit.position, to);
  return {
    ok: true,
    ...(discovery === undefined ? {} : { discovery }),
    state: replaceUnit(current, unitId, (u) => ({ ...u, destination: arrived ? null : to }))
  };
};

/** Unidade de terra no porto sobe num navio atracado no mesmo tile. */
export const boardShip = (state: GameState, unitId: string, shipId: string): MoveResult => {
  const unit = findUnit(state, unitId);
  const ship = findUnit(state, shipId);
  if (unit === null || ship === null) return fail("unit-not-found");
  if (unit.owner !== state.currentPlayerId || ship.owner !== unit.owner) return fail("not-your-unit");
  if (unit.work !== null) return fail("busy");
  if (UNIT_INFO[unit.kind].domain !== "land" || unit.carriedBy !== null) return fail("impassable");
  if (!samePosition(unit.position, ship.position)) return fail("not-adjacent");
  if (ship.europe !== null || freeSlots(state, ship) <= 0) return fail("no-transport");
  return {
    ok: true,
    state: replaceUnit(state, unit.id, (u) => ({ ...u, carriedBy: ship.id, movesLeft: 0, destination: null }))
  };
};

/** Desce do navio quando ele está atracado numa colônia. */
export const unloadUnit = (state: GameState, unitId: string): MoveResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return fail("unit-not-found");
  if (unit.owner !== state.currentPlayerId) return fail("not-your-unit");
  if (unit.carriedBy === null || isWaterAt(state.map, unit.position)) return fail("not-in-port");
  return { ok: true, state: replaceUnit(state, unit.id, (u) => ({ ...u, carriedBy: null, movesLeft: 0 })) };
};

/** Cancela qualquer ordem de movimento da unidade. */
export const clearDestination = (state: GameState, unitId: string): GameState =>
  replaceUnit(state, unitId, (unit) => ({ ...unit, destination: null }));
