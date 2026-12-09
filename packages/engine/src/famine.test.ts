import { describe, expect, it } from "vitest";
import { assignWork, foundColony } from "./colony.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { foodForecast, runColonies, starvingColonies } from "./production.ts";
import { stateFromRows } from "./testing.ts";
import type { GameState } from "./types.ts";
import { addUnit } from "./units.ts";

/** Colônia nova com `extra` colonos na carpintaria e no paço (que não fazem comida). */
const crowded = (extra: number, food: number): { state: GameState; colonyId: string } => {
  const founder = addUnit(stateFromRows(["~~~~~~", "~....~", "~....~", "~~~~~~"]), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  const colonyId = founded.state.colonies[0]?.id ?? "";
  let state: GameState = { ...founded.state, colonies: founded.state.colonies.map((c) => ({ ...c, storage: { food, lumber: 50 } })) };
  for (let i = 0; i < extra; i++) {
    const added = addUnit(state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
    const building = i < 3 ? "carpenter" : "townHall";
    const working = assignWork(added.state, added.unitId, colonyId, { kind: "building", building });
    if (!working.ok) throw new Error(working.error);
    state = working.state;
  }
  return { state, colonyId };
};

const forecast = (state: GameState) => {
  const colony = state.colonies[0];
  if (colony === undefined) throw new Error("sem colônia");
  return foodForecast(state, colony);
};

describe("previsão de fome", () => {
  it("sem falta de comida, não há previsão de fome", () => {
    expect(forecast(crowded(0, 0).state).starvesIn).toBeNull();
  });

  it("com o armazém vazio e saldo negativo, alguém morre no fim do turno — e morre mesmo", () => {
    const { state, colonyId } = crowded(6, 0);
    expect(forecast(state).net).toBeLessThan(0);
    expect(forecast(state).starvesIn).toBe(1);
    expect(starvingColonies(state, HUMAN_PLAYER_ID).map((c) => c.id)).toEqual([colonyId]);
    expect(runColonies(state, HUMAN_PLAYER_ID).events).toContainEqual({ kind: "colonistStarved", colonyId });
  });

  it("com comida guardada, avisa em quantos turnos ela acaba", () => {
    const { state } = crowded(6, 30);
    const { net, starvesIn } = forecast(state);
    expect(starvesIn).toBe(Math.floor(30 / -net) + 1);
    expect(starvingColonies(state, HUMAN_PLAYER_ID)).toEqual([]);
  });
});
