/**
 * Rotas automáticas: navios e carroças repetem uma volta de paradas sozinhos.
 * Em cada parada, a unidade descarrega (ou vende, na Europa) tudo o que não está
 * na lista de carga da parada e então carrega (ou compra) os bens da lista.
 */
import { loadGoods, roomFor, unloadGoods } from "./cargo.ts";
import { colonyAt, findColony } from "./colony.ts";
import { amountOf, GOODS, type Good } from "./economy.ts";
import { buyGoods, isDockedInEurope, isHighSeas, sailToEurope, sailToNewWorld, sellGoods } from "./europe.ts";
import { isExplored } from "./fog.ts";
import { EAST_OCEAN_COLUMNS } from "./generate.ts";
import { chebyshevDistance, isWaterAt, positionOf, samePosition } from "./map.ts";
import { moveAlongPath } from "./movement.ts";
import { UNIT_INFO } from "./rules.ts";
import type { GameEvent, GameState, PlayerId, Position, Route, RouteStop, Unit } from "./types.ts";
import { findUnit, replaceUnit } from "./units.ts";

/** Na Europa, quanto comprar de cada bem da lista por viagem. */
export const ROUTE_BUY_AMOUNT = 100;
/** Ouro que a rota nunca gasta (reserva do jogador). */
export const ROUTE_GOLD_RESERVE = 300;

export type RouteError = "no-unit" | "not-your-unit" | "no-cargo" | "too-few-stops" | "bad-stop";
export type RouteResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: RouteError };

const fail = (error: RouteError): RouteResult => ({ ok: false, error });

/** Define (ou troca) a rota de um navio ou carroça. */
export const setRoute = (state: GameState, unitId: string, stops: readonly RouteStop[]): RouteResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return fail("no-unit");
  if (unit.owner !== state.currentPlayerId) return fail("not-your-unit");
  if (UNIT_INFO[unit.kind].cargoSlots === 0) return fail("no-cargo");
  if (stops.length < 2) return fail("too-few-stops");
  const sea = UNIT_INFO[unit.kind].domain === "sea";
  for (const stop of stops) {
    if (stop.target === "europe") {
      if (!sea) return fail("bad-stop");
      continue;
    }
    const colony = findColony(state, stop.target);
    if (colony === null || colony.owner !== unit.owner) return fail("bad-stop");
  }
  const route: Route = { stops, next: 0 };
  return { ok: true, state: replaceUnit(state, unitId, (u) => ({ ...u, route, fortified: false, task: null })) };
};

export const clearRoute = (state: GameState, unitId: string): GameState =>
  replaceUnit(state, unitId, (u) => ({ ...u, route: null, destination: null, sailHome: false, exploring: false, escort: null, roadTo: null }));

export type SailHomeError = "no-unit" | "not-your-unit" | "not-a-ship" | "in-europe" | "no-path" | "independent";
export type SailHomeResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: SailHomeError };

/**
 * Manda o navio de volta ao porto de origem de qualquer lugar do mapa:
 * ele vai até o alto-mar mais próximo e zarpa sozinho ao chegar.
 */
export const sailHome = (state: GameState, shipId: string): SailHomeResult => {
  const ship = findUnit(state, shipId);
  if (ship === null) return { ok: false, error: "no-unit" };
  if (ship.owner !== state.currentPlayerId) return { ok: false, error: "not-your-unit" };
  if (UNIT_INFO[ship.kind].domain !== "sea") return { ok: false, error: "not-a-ship" };
  if (ship.europe !== null) return { ok: false, error: "in-europe" };
  if (state.players.find((p) => p.id === ship.owner)?.independence === "declared") return { ok: false, error: "independent" };
  const cleared = replaceUnit(state, shipId, (u) => ({ ...u, route: null, sailHome: true }));
  const live = findUnit(cleared, shipId);
  if (live === null) return { ok: false, error: "no-unit" };
  return { ok: true, state: continueSailHome(cleared, live) };
};

/** Avança um navio que volta para casa: anda até o alto-mar e zarpa quando chega. */
export const continueSailHome = (state: GameState, ship: Unit): GameState => {
  if (isHighSeas(state, ship)) {
    if (ship.movesLeft <= 0) return state;
    const sailed = sailToEurope(state, ship.id);
    return sailed.ok ? replaceUnit(sailed.state, ship.id, (u) => ({ ...u, sailHome: false })) : state;
  }
  const sea = nearestHighSeas(state, ship);
  if (sea === null) return replaceUnit(state, ship.id, (u) => ({ ...u, sailHome: false }));
  const moved = moveAlongPath(state, ship.id, sea);
  if (!moved.ok) return replaceUnit(state, ship.id, (u) => ({ ...u, sailHome: false }));
  const after = findUnit(moved.state, ship.id);
  if (after !== null && isHighSeas(moved.state, after) && after.movesLeft > 0) {
    const sailed = sailToEurope(moved.state, ship.id);
    if (sailed.ok) return replaceUnit(sailed.state, ship.id, (u) => ({ ...u, sailHome: false }));
  }
  return moved.state;
};

/** Água do alto-mar mais próxima, de onde se parte para a Europa. */
export const nearestHighSeas = (state: GameState, unit: Unit): Position | null => {
  let best: { position: Position; distance: number } | null = null;
  for (let index = 0; index < state.map.tiles.length; index++) {
    const position = positionOf(state.map, index);
    if (position.x < state.map.width - EAST_OCEAN_COLUMNS || !isWaterAt(state.map, position)) continue;
    if (!isExplored(state, unit.owner, position)) continue;
    const distance = chebyshevDistance(position, unit.position);
    if (best === null || distance < best.distance) best = { position, distance };
  }
  return best?.position ?? null;
};

/** A unidade está no lugar da parada? */
const atStop = (state: GameState, unit: Unit, stop: RouteStop): boolean => {
  if (stop.target === "europe") return isDockedInEurope(unit);
  const colony = findColony(state, stop.target);
  return colony !== null && unit.europe === null && samePosition(colony.position, unit.position);
};

/** Faz as trocas da parada: descarrega o que não é da lista e carrega a lista. */
const serveStop = (state: GameState, unit: Unit, stop: RouteStop): GameState => {
  let current = state;
  const keep = new Set<Good>(stop.load);
  const europe = stop.target === "europe";

  for (const good of GOODS) {
    if (keep.has(good)) continue;
    const carried = amountOf(findUnit(current, unit.id)?.goods ?? {}, good);
    if (carried <= 0) continue;
    const result = europe ? sellGoods(current, unit.id, good, carried) : unloadGoods(current, unit.id, good, carried);
    if (result.ok) current = result.state;
  }

  for (const good of stop.load) {
    const live = findUnit(current, unit.id);
    if (live === null) break;
    const room = roomFor(current, live, good);
    if (room <= 0) continue;
    if (europe) {
      const player = current.players.find((p) => p.id === unit.owner);
      if (player === undefined || player.gold <= ROUTE_GOLD_RESERVE) continue;
      const result = buyGoods(current, unit.id, good, Math.min(room, ROUTE_BUY_AMOUNT));
      if (result.ok) current = result.state;
      continue;
    }
    const colony = colonyAt(current, live.position);
    const available = colony === null ? 0 : amountOf(colony.storage, good);
    const amount = Math.min(room, available);
    if (amount <= 0) continue;
    const result = loadGoods(current, unit.id, good, amount);
    if (result.ok) current = result.state;
  }
  return current;
};

/** Segue para a parada: anda até a colônia, ou até o alto-mar e zarpa para a Europa. */
const travel = (state: GameState, unit: Unit, stop: RouteStop): GameState => {
  if (stop.target === "europe") {
    if (isDockedInEurope(unit) || unit.europe !== null) return state;
    if (isHighSeas(state, unit)) {
      const sailed = sailToEurope(state, unit.id);
      return sailed.ok ? sailed.state : state;
    }
    const sea = nearestHighSeas(state, unit);
    if (sea === null) return state;
    const moved = moveAlongPath(state, unit.id, sea);
    if (!moved.ok) return state;
    const after = findUnit(moved.state, unit.id);
    if (after !== null && isHighSeas(moved.state, after) && after.movesLeft > 0) {
      const sailed = sailToEurope(moved.state, unit.id);
      return sailed.ok ? sailed.state : moved.state;
    }
    return moved.state;
  }
  // Saindo da Europa rumo a uma colônia: zarpa de volta primeiro.
  if (isDockedInEurope(unit)) {
    const sailed = sailToNewWorld(state, unit.id);
    return sailed.ok ? sailed.state : state;
  }
  if (unit.europe !== null) return state;
  const colony = findColony(state, stop.target);
  if (colony === null) return state;
  const moved = moveAlongPath(state, unit.id, colony.position);
  return moved.ok ? moved.state : state;
};

/** Fim de turno: cada unidade com rota faz a parada em que está e segue para a próxima. */
export const runRoutes = (state: GameState, playerId: PlayerId): { state: GameState; events: GameEvent[] } => {
  let current = state;
  const events: GameEvent[] = [];
  for (const unit of state.units.filter((u) => u.owner === playerId && u.route !== null)) {
    const live = findUnit(current, unit.id);
    const route = live?.route;
    if (live === null || route === null || route === undefined) continue;
    const stop = route.stops[route.next];
    if (stop === undefined) continue;

    if (atStop(current, live, stop)) {
      current = serveStop(current, live, stop);
      const next = (route.next + 1) % route.stops.length;
      current = replaceUnit(current, unit.id, (u) => ({ ...u, route: { ...route, next } }));
      const nextStop = route.stops[next];
      const refreshed = findUnit(current, unit.id);
      if (nextStop !== undefined && refreshed !== null) current = travel(current, refreshed, nextStop);
      continue;
    }
    current = travel(current, live, stop);
  }
  return { state: current, events };
};
