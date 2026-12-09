import { describe, expect, it } from "vitest";
import { assignWork, foundColony } from "./colony.ts";
import { createGame, HUMAN_PLAYER_ID } from "./game.ts";
import { moveUnit } from "./movement.ts";
import { resolveRumor } from "./rumors.ts";
import { stateFromRows } from "./testing.ts";
import { runTraining, TEACH_TURNS } from "./training.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

const ROWS = ["......", "......", "......", "......"];

const stateOf = (result: { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: string }): GameState => {
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

describe("rumores", () => {
  it("o mapa novo tem rumores em terra", () => {
    const game = createGame({ seed: 11, nation: "portugal" });
    expect(game.rumors.length).toBeGreaterThan(5);
  });

  it("pisar no rumor resolve e apaga; todo desfecho aparece em alguma seed", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 120; seed++) {
      const base: GameState = { ...stateFromRows(ROWS), seed, rumors: [{ x: 2, y: 1 }] };
      const scout = addUnit(base, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 1, y: 1 } });
      const moved = moveUnit(scout.state, scout.unitId, { x: 2, y: 1 });
      if (!moved.ok) throw new Error(moved.error);
      expect(moved.state.rumors).toHaveLength(0);
      const event = moved.discovery;
      if (event?.kind !== "rumorExplored") throw new Error("sem descoberta");
      seen.add(event.outcome);
      if (event.outcome === "ambush") expect(findUnit(moved.state, scout.unitId)).toBeNull();
      if (event.outcome === "gold" || event.outcome === "ruins") {
        expect(moved.state.players[0]?.gold).toBe((base.players[0]?.gold ?? 0) + event.amount);
      }
    }
    expect([...seen].sort()).toEqual(["ambush", "colonist", "gold", "map", "nothing", "ruins"]);
  });

  it("soldado repele a emboscada e carroça não mexe em rumor", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const base: GameState = { ...stateFromRows(ROWS), seed, rumors: [{ x: 2, y: 1 }] };
      const soldier = addUnit(base, { kind: "soldier", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
      expect(findUnit(resolveRumor(soldier.state, soldier.unitId).state, soldier.unitId)).not.toBeNull();
      const wagon = addUnit(base, { kind: "wagon", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
      expect(resolveRumor(wagon.state, wagon.unitId).event).toBeNull();
    }
  });
});

describe("escola", () => {
  it("o professor forma um condenado em servo, um servo em livre e ensina o ofício a um livre", () => {
    const founder = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
    let state = stateOf(foundColony(founder.state, founder.unitId));
    const colony = state.colonies[0];
    if (colony === undefined) throw new Error("sem colônia");
    state = { ...state, colonies: state.colonies.map((c) => ({ ...c, buildings: { ...c.buildings, schoolhouse: 1 } })) };
    const teacher = addUnit(state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: colony.position });
    state = { ...teacher.state, units: teacher.state.units.map((u) => (u.id === teacher.unitId ? { ...u, skill: "ore" as const } : u)) };
    state = stateOf(assignWork(state, teacher.unitId, colony.id, { kind: "building", building: "schoolhouse" }));
    const convict = addUnit(state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: colony.position, origin: "convict" });
    state = stateOf(assignWork(convict.state, convict.unitId, colony.id, { kind: "building", building: "carpenter" }));

    const lesson = (s: GameState, turns: number): GameState => {
      let current = s;
      for (let i = 0; i < turns; i++) current = runTraining(current, HUMAN_PLAYER_ID).state;
      return current;
    };
    // O condenado é atendido primeiro (antes do serviço normal, que leva 10 turnos).
    const once = lesson(state, TEACH_TURNS);
    expect(findUnit(once, convict.unitId)?.origin).toBe("servant");
    const twice = lesson(once, TEACH_TURNS);
    expect(findUnit(twice, convict.unitId)?.origin).toBe("free");
    // Depois, o ex-condenado (agora livre e sem ofício) aprende minério com o professor.
    const thrice = lesson(twice, TEACH_TURNS);
    expect(findUnit(thrice, convict.unitId)?.skill).toBe("ore");
  });
});
