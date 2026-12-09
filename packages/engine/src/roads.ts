/**
 * Malha de estradas entre colônias: quais colônias vizinhas ainda não estão ligadas
 * e quem pode abrir a estrada. Só lê o estado.
 */
import { chebyshevDistance, inBounds, isWaterAt, samePosition } from "./map.ts";
import { hasRoad, TOOLS_PER_JOB, toolsCarried } from "./pioneer.ts";
import type { Colony, GameState, PlayerId, Position, Unit } from "./types.ts";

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
