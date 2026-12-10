import { initialDiplomacy } from "./diplomacy.ts";
import { newPlayer } from "./europe.ts";
import { emptyExplored } from "./fog.ts";
import type { Terrain } from "./rules.ts";
import type { GameMap, GameState } from "./types.ts";

const LEGEND: Readonly<Record<string, Terrain>> = {
  "~": "ocean",
  "-": "shallows",
  ".": "plains",
  ",": "grassland",
  T: "forest",
  n: "hills",
  A: "mountains",
  "%": "marsh",
  ":": "desert",
  "*": "tundra"
};

/** Monta um mapa a partir de linhas de texto — usado só em testes. */
export const mapFromRows = (rows: readonly string[]): GameMap => {
  const width = rows[0]?.length ?? 0;
  const tiles = rows.flatMap((row) => [...row].map((char) => LEGEND[char] ?? "ocean"));
  return { width, height: rows.length, tiles };
};

/** Estado mínimo com um jogador e o mapa já todo explorado. */
export const stateFromRows = (rows: readonly string[], fullyExplored = true): GameState => {
  const map = mapFromRows(rows);
  const explored = fullyExplored ? map.tiles.map(() => 1) : emptyExplored(map);
  return {
    version: 33,
    campaign: "americas",
    roads: [],
    plowed: [],
    seed: 0,
    turn: 1,
    year: 1492,
    map,
    players: [newPlayer("p1", { nation: "portugal", explored })],
    currentPlayerId: "p1",
    units: [],
    nextUnitId: 1,
    colonies: [],
    nextColonyId: 1,
    settlements: [],
    razed: [],
    diplomacy: [],
    outcome: null,
    reports: [],
    rumors: [],
    mode: { kind: "campaign" },
    pace: "normal",
    pendingBattles: []
  };
};

/** Acrescenta uma potência rival da IA (Espanha), em paz, que já viu o mesmo mapa. */
export const withRival = (base: GameState, id = "ai1"): GameState => ({
  ...base,
  players: [...base.players, newPlayer(id, { nation: "spain", explored: base.players[0]?.explored ?? [] }, true)],
  diplomacy: initialDiplomacy([...base.players.map((p) => p.id), id])
});
