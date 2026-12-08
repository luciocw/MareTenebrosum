import { newPlayer } from "./europe.ts";
import { emptyExplored, revealAllUnits } from "./fog.ts";
import { generateMap, startingSeaPosition } from "./generate.ts";
import { generateSettlements } from "./natives.ts";
import { START_YEAR, type NationId } from "./rules.ts";
import type { GameState } from "./types.ts";
import { addUnit } from "./units.ts";

export const DEFAULT_MAP_WIDTH = 40;
export const DEFAULT_MAP_HEIGHT = 56;

export const HUMAN_PLAYER_ID = "p1";

export interface NewGameOptions {
  readonly seed: number;
  readonly nation: NationId;
  readonly width?: number;
  readonly height?: number;
}

/**
 * Nova partida: o jogador começa em alto-mar com uma caravela
 * levando um colono e um soldado.
 */
export const createGame = (options: NewGameOptions): GameState => {
  const map = generateMap({
    width: options.width ?? DEFAULT_MAP_WIDTH,
    height: options.height ?? DEFAULT_MAP_HEIGHT,
    seed: options.seed
  });

  const initial: GameState = {
    version: 4,
    seed: options.seed,
    turn: 1,
    year: START_YEAR,
    map,
    players: [newPlayer(HUMAN_PLAYER_ID, { nation: options.nation, explored: emptyExplored(map) })],
    currentPlayerId: HUMAN_PLAYER_ID,
    units: [],
    nextUnitId: 1,
    colonies: [],
    nextColonyId: 1,
    settlements: generateSettlements(map, options.seed, startingSeaPosition(map)),
    reports: []
  };

  const start = startingSeaPosition(map);
  const ship = addUnit(initial, { kind: "caravel", owner: HUMAN_PLAYER_ID, position: start });
  const colonist = addUnit(ship.state, {
    kind: "colonist",
    owner: HUMAN_PLAYER_ID,
    position: start,
    carriedBy: ship.unitId
  });
  const soldier = addUnit(colonist.state, {
    kind: "soldier",
    owner: HUMAN_PLAYER_ID,
    position: start,
    carriedBy: ship.unitId
  });

  return revealAllUnits(soldier.state, HUMAN_PLAYER_ID);
};
