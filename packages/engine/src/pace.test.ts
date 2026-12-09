import { describe, expect, it } from "vitest";
import { assignWork, foundColony } from "./colony.ts";
import { createGame, FAST_EXTRA_GOLD, HUMAN_PLAYER_ID } from "./game.ts";
import { startPioneerWork } from "./pioneer.ts";
import { colonyProduction, growthFood } from "./production.ts";
import { pacedTurns } from "./rules.ts";
import { stateFromRows } from "./testing.ts";
import type { GamePace, GameState } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

/** Colônia com um carpinteiro e madeira de sobra, no ritmo pedido. */
const colonyAt = (pace: GamePace): { state: GameState; colonyId: string } => {
  const founder = addUnit({ ...stateFromRows(["~~~~~~", "~....~", "~....~", "~~~~~~"]), pace }, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  const colonyId = founded.state.colonies[0]?.id ?? "";
  const worker = addUnit(founded.state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
  const working = assignWork(worker.state, worker.unitId, colonyId, { kind: "building", building: "carpenter" });
  if (!working.ok) throw new Error(working.error);
  return { state: { ...working.state, colonies: working.state.colonies.map((c) => ({ ...c, storage: { lumber: 100 } })) }, colonyId };
};

const production = (pace: GamePace) => {
  const { state } = colonyAt(pace);
  const colony = state.colonies[0];
  if (colony === undefined) throw new Error("sem colônia");
  return { production: colonyProduction(state, colony), growth: growthFood(state, colony) };
};

describe("ritmo rápido", () => {
  it("colono nasce com menos comida, e obras, sinos e cruzes rendem mais", () => {
    const normal = production("normal");
    const fast = production("fast");
    expect(fast.growth).toBeLessThan(normal.growth);
    expect(fast.production.hammers).toBeGreaterThan(normal.production.hammers);
    expect(fast.production.bells).toBeGreaterThan(normal.production.bells);
    expect(fast.production.crosses).toBeGreaterThanOrEqual(normal.production.crosses);
  });

  it("tarefas levam metade dos turnos (no mínimo 1)", () => {
    expect(pacedTurns({ pace: "fast" }, 4)).toBe(2);
    expect(pacedTurns({ pace: "fast" }, 1)).toBe(1);
    expect(pacedTurns({ pace: "normal" }, 4)).toBe(4);
  });

  it("o pioneiro abre estrada mais depressa", () => {
    const pioneerIn = (pace: GamePace): number => {
      const added = addUnit({ ...stateFromRows(["....", "...."]), pace }, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 1, y: 1 } });
      const equipped: GameState = { ...added.state, units: added.state.units.map((u) => ({ ...u, goods: { tools: 20 } })) };
      const started = startPioneerWork(equipped, added.unitId, "plow");
      if (!started.ok) throw new Error(started.error);
      return findUnit(started.state, added.unitId)?.task?.turnsLeft ?? 0;
    };
    expect(pioneerIn("fast")).toBeLessThan(pioneerIn("normal"));
  });
});

describe("partida nova no ritmo rápido", () => {
  it("guarda o ritmo e dá ouro a mais a todos", () => {
    const normal = createGame({ seed: 7, nation: "portugal" });
    const fast = createGame({ seed: 7, nation: "portugal", pace: "fast" });
    expect(normal.pace).toBe("normal");
    expect(fast.pace).toBe("fast");
    fast.players.forEach((p, i) => expect(p.gold).toBe((normal.players[i]?.gold ?? 0) + FAST_EXTRA_GOLD));
  });
});
