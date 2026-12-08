import { TERRAIN_INFO, type Terrain } from "./rules.ts";
import type { GameMap, Position } from "./types.ts";

export const tileIndex = (map: GameMap, position: Position): number => position.y * map.width + position.x;

export const positionOf = (map: GameMap, index: number): Position => ({
  x: index % map.width,
  y: Math.floor(index / map.width)
});

export const inBounds = (map: GameMap, position: Position): boolean =>
  position.x >= 0 && position.y >= 0 && position.x < map.width && position.y < map.height;

export const terrainAt = (map: GameMap, position: Position): Terrain | null => {
  if (!inBounds(map, position)) return null;
  return map.tiles[tileIndex(map, position)] ?? null;
};

export const isWaterAt = (map: GameMap, position: Position): boolean => {
  const terrain = terrainAt(map, position);
  if (terrain === null) return false;
  return TERRAIN_INFO[terrain].isWater;
};

export const samePosition = (a: Position, b: Position): boolean => a.x === b.x && a.y === b.y;

/** Distância em passos permitindo diagonais. */
export const chebyshevDistance = (a: Position, b: Position): number =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

export const isAdjacent = (a: Position, b: Position): boolean => chebyshevDistance(a, b) === 1;

const DIRECTIONS: readonly Position[] = [
  { x: -1, y: -1 },
  { x: 0, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: -1, y: 1 },
  { x: 0, y: 1 },
  { x: 1, y: 1 }
];

/** Os até 8 vizinhos dentro do mapa. */
export const neighbors = (map: GameMap, position: Position): Position[] =>
  DIRECTIONS.map((d) => ({ x: position.x + d.x, y: position.y + d.y })).filter((p) => inBounds(map, p));
