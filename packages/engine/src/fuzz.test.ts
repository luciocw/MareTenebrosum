import { describe, expect, it } from "vitest";
import { foundColony } from "./colony.ts";
import { createGame, HUMAN_PLAYER_ID } from "./game.ts";
import { inBounds, neighbors } from "./map.ts";
import { moveUnit } from "./movement.ts";
import { createRng } from "./rng.ts";
import { deserializeGame, serializeGame } from "./save.ts";
import { endTurn } from "./turn.ts";
import type { GameState } from "./types.ts";

/** Um jogador humano desastrado: anda ao acaso e funda colônias quando dá. */
const randomHumanTurn = (state: GameState, random: () => number): GameState => {
  let current = state;
  for (const unit of current.units.filter((u) => u.owner === HUMAN_PLAYER_ID && u.europe === null && u.work === null)) {
    if (unit.kind === "colonist" && unit.carriedBy === null && random() < 0.3) {
      const founded = foundColony(current, unit.id);
      if (founded.ok) {
        current = founded.state;
        continue;
      }
    }
    for (let step = 0; step < 3; step++) {
      const live = current.units.find((u) => u.id === unit.id);
      if (live === undefined) break;
      const options = neighbors(current.map, live.position);
      const target = options[Math.floor(random() * options.length)];
      if (target === undefined) break;
      const moved = moveUnit(current, live.id, target);
      if (moved.ok) current = moved.state;
    }
  }
  return endTurn(current);
};

describe("partidas longas ao acaso", () => {
  it.each([3, 11, 2026])("seed %i: 150 turnos sem quebrar invariantes", (seed) => {
    const random = createRng(seed).next;
    let state = createGame({ seed, nation: "portugal" });
    for (let turn = 0; turn < 150 && state.outcome === null; turn++) {
      state = randomHumanTurn(state, random);
      const ids = new Set(state.units.map((u) => u.id));
      expect(ids.size).toBe(state.units.length);
      for (const unit of state.units) expect(inBounds(state.map, unit.position)).toBe(true);
      for (const unit of state.units) if (unit.carriedBy !== null) expect(ids.has(unit.carriedBy)).toBe(true);
      expect(state.players.every((p) => p.gold >= 0)).toBe(true);
      expect(state.colonies.every((c) => Object.values(c.storage).every((amount) => (amount ?? 0) >= 0))).toBe(true);
      expect(state.currentPlayerId).toBe(HUMAN_PLAYER_ID);
    }
    expect(deserializeGame(serializeGame(state)).ok).toBe(true);
  });
});
