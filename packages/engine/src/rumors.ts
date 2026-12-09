/**
 * Rumores e ruínas: casas do mapa que guardam surpresas para quem chega primeiro.
 * Batedores têm mais sorte e correm menos risco.
 */
import { revealForPlayer } from "./fog.ts";
import { chebyshevDistance, isWaterAt, positionOf, samePosition } from "./map.ts";
import { hashToUnit, idNumber } from "./rng.ts";
import { UNIT_INFO } from "./rules.ts";
import type { GameEvent, GameMap, GameState, Position, Settlement } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

/** Fração das casas de terra com rumor. */
export const RUMOR_DENSITY = 0.025;
export type RumorOutcome = "nothing" | "gold" | "ruins" | "colonist" | "map" | "ambush" | "ambushRepelled";

/** Espalha os rumores pelo mapa, longe das aldeias e do ponto de partida. */
export const generateRumors = (map: GameMap, seed: number, settlements: readonly Settlement[], start: Position): Position[] => {
  const rumors: Position[] = [];
  for (let index = 0; index < map.tiles.length; index++) {
    const position = positionOf(map, index);
    if (isWaterAt(map, position) || chebyshevDistance(position, start) < 4) continue;
    if (settlements.some((s) => chebyshevDistance(s.position, position) < 2)) continue;
    if (hashToUnit(seed, index, 4242) < RUMOR_DENSITY) rumors.push(position);
  }
  return rumors;
};

export const rumorAt = (state: GameState, position: Position): boolean => state.rumors.some((p) => samePosition(p, position));

/** Chances de cada desfecho: batedores acham mais e se arriscam menos. */
const table = (scout: boolean): readonly (readonly [RumorOutcome, number])[] =>
  scout
    ? [["ruins", 0.15], ["gold", 0.25], ["map", 0.2], ["colonist", 0.12], ["ambush", 0.06], ["nothing", 0.22]]
    : [["ruins", 0.08], ["gold", 0.22], ["map", 0.15], ["colonist", 0.1], ["ambush", 0.15], ["nothing", 0.3]];

/** A unidade de terra que parou neste tile descobre o que o rumor guardava. */
export const resolveRumor = (state: GameState, unitId: string): { state: GameState; event: GameEvent | null } => {
  const unit = findUnit(state, unitId);
  if (unit === null || unit.carriedBy !== null || UNIT_INFO[unit.kind].domain !== "land" || unit.kind === "wagon") return { state, event: null };
  if (!rumorAt(state, unit.position)) return { state, event: null };
  const cleared: GameState = { ...state, rumors: state.rumors.filter((p) => !samePosition(p, unit.position)) };
  const roll = hashToUnit(state.seed, state.turn, unit.position.x, unit.position.y, idNumber(unit.id));
  const amountRoll = hashToUnit(state.seed, state.turn, unit.position.y, unit.position.x, 77);
  let threshold = 0;
  let outcome: RumorOutcome = "nothing";
  for (const [kind, chance] of table(unit.kind === "scout")) {
    threshold += chance;
    if (roll < threshold) {
      outcome = kind;
      break;
    }
  }
  const event = (kind: RumorOutcome, amount: number): GameEvent => ({ kind: "rumorExplored", owner: unit.owner, outcome: kind, amount });
  const pay = (gold: number): GameState => ({
    ...cleared,
    players: cleared.players.map((p) => (p.id === unit.owner ? { ...p, gold: p.gold + gold } : p))
  });

  switch (outcome) {
    case "gold": {
      const gold = 50 + Math.floor(amountRoll * 200);
      return { state: pay(gold), event: event("gold", gold) };
    }
    case "ruins": {
      const gold = 300 + Math.floor(amountRoll * 600);
      return { state: pay(gold), event: event("ruins", gold) };
    }
    case "colonist":
      return { state: addUnit(cleared, { kind: "colonist", owner: unit.owner, position: unit.position }).state, event: event("colonist", 1) };
    case "map":
      return { state: revealForPlayer(cleared, unit.owner, unit.position, 6), event: event("map", 0) };
    case "ambush":
      // Soldados repelem a emboscada; os outros se perdem.
      if (unit.kind === "soldier") return { state: cleared, event: event("ambushRepelled", 0) };
      return { state: { ...cleared, units: cleared.units.filter((u) => u.id !== unit.id) }, event: event("ambush", 0) };
    default:
      return { state: cleared, event: event("nothing", 0) };
  }
};
