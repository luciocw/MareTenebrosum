import { hasEffect } from "./fathers.ts";
import { chebyshevDistance, inBounds, positionOf, tileIndex } from "./map.ts";
import { COLONY_SIGHT, UNIT_INFO } from "./rules.ts";
import type { GameMap, GameState, Player, PlayerId, Position } from "./types.ts";

export const emptyExplored = (map: GameMap): number[] => Array.from({ length: map.tiles.length }, () => 0);

/** Marca como explorados os tiles a até `radius` passos do centro. */
export const revealAround = (
  map: GameMap,
  explored: readonly number[],
  center: Position,
  radius: number
): number[] => {
  const next = [...explored];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const position = { x: center.x + dx, y: center.y + dy };
      if (!inBounds(map, position)) continue;
      next[tileIndex(map, position)] = 1;
    }
  }
  return next;
};

export const findPlayer = (state: GameState, playerId: PlayerId): Player | null =>
  state.players.find((player) => player.id === playerId) ?? null;

const updatePlayer = (state: GameState, playerId: PlayerId, update: (player: Player) => Player): GameState => ({
  ...state,
  players: state.players.map((player) => (player.id === playerId ? update(player) : player))
});

/** Revela o entorno de uma posição para um jogador. */
export const revealForPlayer = (
  state: GameState,
  playerId: PlayerId,
  center: Position,
  radius: number
): GameState =>
  updatePlayer(state, playerId, (player) => ({
    ...player,
    explored: revealAround(state.map, player.explored, center, radius)
  }));

/** Revela o entorno de todas as unidades de um jogador. */
/** De Soto no conselho: todas as unidades enxergam mais longe. */
const sightBonus = (state: GameState, playerId: PlayerId): number =>
  hasEffect(findPlayer(state, playerId), "sight") ? 1 : 0;

export const revealAllUnits = (state: GameState, playerId: PlayerId): GameState => {
  const byUnits = state.units
    .filter((unit) => unit.owner === playerId && unit.carriedBy === null && unit.work === null && unit.europe === null)
    .reduce((acc, unit) => revealForPlayer(acc, playerId, unit.position, UNIT_INFO[unit.kind].sight + sightBonus(state, playerId)), state);
  return state.colonies
    .filter((colony) => colony.owner === playerId)
    .reduce((acc, colony) => revealForPlayer(acc, playerId, colony.position, COLONY_SIGHT), byUnits);
};

export const isExplored = (state: GameState, playerId: PlayerId, position: Position): boolean => {
  const player = findPlayer(state, playerId);
  if (player === null || !inBounds(state.map, position)) return false;
  return player.explored[tileIndex(state.map, position)] === 1;
};

/**
 * Tiles que as unidades do jogador enxergam agora. O resto do que já foi
 * explorado aparece "esmaecido" no mapa.
 */
export const visibleTiles = (state: GameState, playerId: PlayerId): Set<number> => {
  const eyes = [
    ...state.units
      .filter((unit) => unit.owner === playerId && unit.carriedBy === null && unit.work === null && unit.europe === null)
      .map((unit) => ({ position: unit.position, sight: UNIT_INFO[unit.kind].sight + sightBonus(state, playerId) })),
    ...state.colonies
      .filter((colony) => colony.owner === playerId)
      .map((colony) => ({ position: colony.position, sight: COLONY_SIGHT }))
  ];
  const visible = new Set<number>();
  state.map.tiles.forEach((_, index) => {
    const position = positionOf(state.map, index);
    const seen = eyes.some((eye) => chebyshevDistance(eye.position, position) <= eye.sight);
    if (seen) visible.add(index);
  });
  return visible;
};
