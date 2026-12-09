/**
 * Malha de estradas entre colônias: quais colônias vizinhas ainda não estão ligadas
 * e quem pode abrir a estrada. Só lê o estado.
 */
import { findColony } from "./colony.ts";
import { chebyshevDistance, inBounds, isWaterAt, samePosition } from "./map.ts";
import { findPath, moveUnit } from "./movement.ts";
import { hasRoad, startPioneerWork, TOOLS_PER_JOB, toolsCarried } from "./pioneer.ts";
import type { Colony, GameEvent, GameState, PlayerId, Position, Unit } from "./types.ts";
import { findUnit, replaceUnit } from "./units.ts";

/** Colônias até esta distância merecem uma estrada entre elas. */
export const ROAD_LINK_RANGE = 8;
/** Folga em volta das duas colônias onde o caminho é procurado. */
const SEARCH_MARGIN = 3;

const STEPS: readonly Position[] = [
  { x: -1, y: -1 }, { x: 0, y: -1 }, { x: 1, y: -1 },
  { x: -1, y: 0 }, { x: 1, y: 0 },
  { x: -1, y: 1 }, { x: 0, y: 1 }, { x: 1, y: 1 }
];

/** Busca em largura de `from` até `to`, andando só por tiles aceitos e dentro da caixa das duas pontas. */
const reaches = (state: GameState, from: Position, to: Position, passable: (p: Position) => boolean): boolean => {
  const minX = Math.min(from.x, to.x) - SEARCH_MARGIN;
  const maxX = Math.max(from.x, to.x) + SEARCH_MARGIN;
  const minY = Math.min(from.y, to.y) - SEARCH_MARGIN;
  const maxY = Math.max(from.y, to.y) + SEARCH_MARGIN;
  const seen = new Set<string>([`${from.x},${from.y}`]);
  const queue: Position[] = [from];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (current === undefined) break;
    if (samePosition(current, to)) return true;
    for (const step of STEPS) {
      const next = { x: current.x + step.x, y: current.y + step.y };
      const key = `${next.x},${next.y}`;
      if (seen.has(key) || next.x < minX || next.x > maxX || next.y < minY || next.y > maxY) continue;
      if (!inBounds(state.map, next) || !passable(next)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return false;
};

/** As duas colônias já estão ligadas por estrada (colônias contam como estrada)? */
export const roadLinked = (state: GameState, a: Colony, b: Colony): boolean =>
  reaches(state, a.position, b.position, (p) => hasRoad(state, p));

/** O par de colônias próximas, na mesma terra, ainda sem estrada entre elas (o mais perto primeiro). */
export const unlinkedColonies = (state: GameState, owner: PlayerId): { readonly from: Colony; readonly to: Colony } | null => {
  const own = state.colonies.filter((c) => c.owner === owner);
  const pairs: { readonly from: Colony; readonly to: Colony; readonly distance: number }[] = [];
  own.forEach((from, i) => {
    for (const to of own.slice(i + 1)) {
      const distance = chebyshevDistance(from.position, to.position);
      if (distance <= ROAD_LINK_RANGE) pairs.push({ from, to, distance });
    }
  });
  pairs.sort((a, b) => a.distance - b.distance);
  const pair = pairs.find(
    ({ from, to }) => !roadLinked(state, from, to) && reaches(state, from.position, to.position, (p) => !isWaterAt(state.map, p))
  );
  return pair === undefined ? null : { from: pair.from, to: pair.to };
};

/** Um pioneiro do jogador livre para abrir estrada agora, ou null. */
export const idlePioneer = (state: GameState, owner: PlayerId): Unit | null =>
  state.units.find(
    (u) =>
      u.owner === owner &&
      u.kind === "colonist" &&
      u.task === null &&
      u.work === null &&
      u.europe === null &&
      u.carriedBy === null &&
      toolsCarried(u) >= TOOLS_PER_JOB
  ) ?? null;

export type RoadRouteError = "no-unit" | "not-your-unit" | "not-a-pioneer" | "busy" | "no-colony" | "no-path" | "already-linked";
export type RoadRouteResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: RoadRouteError };

/** Passos no máximo num só turno (em estrada a unidade anda várias casas). */
const MAX_STEPS_PER_TURN = 12;

/** Colônias do jogador para onde este pioneiro pode abrir estrada daqui (sem estrada até lá, com caminho por terra). */
export const roadTargets = (state: GameState, unit: Unit): Colony[] => {
  if (unit.kind !== "colonist" || unit.carriedBy !== null || unit.europe !== null || toolsCarried(unit) < TOOLS_PER_JOB) return [];
  return state.colonies
    .filter(
      (c) =>
        c.owner === unit.owner &&
        !samePosition(c.position, unit.position) &&
        chebyshevDistance(c.position, unit.position) <= ROAD_LINK_RANGE * 2 &&
        !reaches(state, unit.position, c.position, (p) => hasRoad(state, p)) &&
        findPath(state, unit.id, c.position) !== null
    )
    .sort((a, b) => chebyshevDistance(a.position, unit.position) - chebyshevDistance(b.position, unit.position));
};

/**
 * Um turno da rota de estrada: anda pela estrada pronta e, na primeira casa sem estrada,
 * começa a abri-la. Chegando ao destino (ou sem ferramentas/caminho), encerra e avisa.
 */
export const roadStep = (state: GameState, unitId: string): { state: GameState; events: GameEvent[] } => {
  let current = state;
  for (let i = 0; i < MAX_STEPS_PER_TURN; i++) {
    const unit = findUnit(current, unitId);
    if (unit === null || unit.roadTo === null || unit.task !== null || unit.carriedBy !== null || unit.europe !== null) {
      return { state: current, events: [] };
    }
    const target = unit.roadTo;
    const stop = (events: GameEvent[]): { state: GameState; events: GameEvent[] } => ({
      state: replaceUnit(current, unitId, (u) => ({ ...u, roadTo: null, destination: null })),
      events
    });

    if (!hasRoad(current, unit.position)) {
      if (toolsCarried(unit) < TOOLS_PER_JOB) return stop([{ kind: "roadRouteStopped", unitId, reason: "no-tools" }]);
      if (unit.movesLeft <= 0) return { state: current, events: [] };
      const work = startPioneerWork(current, unitId, "road");
      if (!work.ok) return stop([{ kind: "roadRouteStopped", unitId, reason: "no-path" }]);
      return { state: work.state, events: [] };
    }
    if (samePosition(unit.position, target)) return stop([{ kind: "roadRouteDone", unitId }]);
    if (unit.movesLeft <= 0) return { state: current, events: [] };

    const next = findPath(current, unitId, target)?.[0];
    if (next === undefined) return stop([{ kind: "roadRouteStopped", unitId, reason: "no-path" }]);
    const moved = moveUnit(current, unitId, next);
    if (!moved.ok) return { state: current, events: [] };
    current = moved.state;
  }
  return { state: current, events: [] };
};

/** Manda o pioneiro abrir estrada até uma colônia: ele segue sozinho, turno após turno. */
export const startRoadRoute = (state: GameState, unitId: string, colonyId: string): RoadRouteResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return { ok: false, error: "no-unit" };
  if (unit.owner !== state.currentPlayerId) return { ok: false, error: "not-your-unit" };
  if (unit.kind !== "colonist" || toolsCarried(unit) < TOOLS_PER_JOB) return { ok: false, error: "not-a-pioneer" };
  if (unit.work !== null || unit.task !== null || unit.carriedBy !== null || unit.europe !== null) return { ok: false, error: "busy" };
  const colony = findColony(state, colonyId);
  if (colony === null || colony.owner !== unit.owner) return { ok: false, error: "no-colony" };
  if (reaches(state, unit.position, colony.position, (p) => hasRoad(state, p))) return { ok: false, error: "already-linked" };
  if (findPath(state, unitId, colony.position) === null) return { ok: false, error: "no-path" };
  const marked = replaceUnit(state, unitId, (u) => ({
    ...u,
    roadTo: colony.position,
    route: null,
    exploring: false,
    sailHome: false,
    fortified: false,
    destination: null
  }));
  return { ok: true, state: roadStep(marked, unitId).state };
};
