import { describe, expect, it } from "vitest";
import { actProgress, ACT_TARGETS } from "./acts.ts";
import { foundColony, replaceColony } from "./colony.ts";
import { BELLS_PER_REBEL } from "./economy.ts";
import { declareIndependence } from "./independence.ts";
import { stateFromRows } from "./testing.ts";
import type { GameState } from "./types.ts";
import { addUnit } from "./units.ts";

const ROWS = ["............", "............", "............", "............", "............"];

/** Funda uma colônia em cada posição dada. */
const withColonies = (positions: readonly number[]): GameState => {
  let state = stateFromRows(ROWS);
  for (const x of positions) {
    const settler = addUnit(state, { kind: "colonist", owner: "p1", position: { x, y: 2 } });
    const founded = foundColony(settler.state, settler.unitId);
    if (!founded.ok) throw new Error(founded.error);
    state = founded.state;
  }
  return state;
};

describe("atos da campanha", () => {
  it("a partida começa no ato da chegada, com as metas abertas", () => {
    const progress = actProgress(stateFromRows(ROWS), "p1");
    expect(progress.act).toBe("arrival");
    expect(progress.number).toBe(1);
    expect(progress.goals.map((g) => g.id)).toEqual(["colonies", "colonists", "buildings"]);
    expect(progress.goals.every((g) => !g.done)).toBe(true);
  });

  it("marca a meta cumprida e mostra o progresso das outras", () => {
    const progress = actProgress(withColonies([1, 5]), "p1");
    const colonies = progress.goals.find((g) => g.id === "colonies");
    expect(colonies).toEqual({ id: "colonies", current: 2, target: ACT_TARGETS.arrival.colonies, done: true });
    expect(progress.goals.find((g) => g.id === "colonists")?.current).toBe(2);
    expect(progress.act).toBe("arrival");
  });

  it("passa para a prosperidade quando a chegada está completa", () => {
    let state = withColonies([1, 5]);
    for (let i = 0; i < 4; i++) {
      const extra = addUnit(state, { kind: "colonist", owner: "p1", position: { x: 1, y: 2 } });
      state = { ...extra.state, units: extra.state.units.map((u) => (u.id === extra.unitId ? { ...u, work: { colonyId: state.colonies[0]?.id ?? "", job: { kind: "building", building: "townHall" } } } : u)) };
    }
    const first = state.colonies[0];
    if (first === undefined) throw new Error("sem colônia");
    state = replaceColony(state, first.id, (c) => ({ ...c, buildings: { ...c.buildings, docks: 1 } }));
    expect(actProgress(state, "p1").act).toBe("prosperity");
  });

  it("declarar a independência conclui os três atos", () => {
    let state = withColonies([1]);
    const colony = state.colonies[0];
    if (colony === undefined) throw new Error("sem colônia");
    state = replaceColony(state, colony.id, (c) => ({ ...c, liberty: BELLS_PER_REBEL }));
    const declared = declareIndependence(state);
    if (!declared.ok) throw new Error(declared.error);
    const progress = actProgress(declared.state, "p1");
    expect(progress.finished).toBe(true);
    expect(progress.act).toBe("rupture");
  });
});
