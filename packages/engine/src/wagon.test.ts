import { describe, expect, it } from "vitest";
import { canBuildWagon, foundColony, setConstruction, WAGON_HAMMERS } from "./colony.ts";
import { amountOf } from "./economy.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { moveUnit } from "./movement.ts";
import { buyFromSettlement, sellToSettlement } from "./natives.ts";
import { runColonies } from "./production.ts";
import { stateFromRows } from "./testing.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

// Terra de x = 1 a 5, mar em volta.
const ROWS = ["~~~~~~~", "~.....~", "~.....~", "~.....~", "~~~~~~~"];

const withColony = (): { state: GameState; colonyId: string } => {
  const founder = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 4, y: 2 } });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  return { state: founded.state, colonyId: founded.state.colonies[0]?.id ?? "" };
};

describe("carroça", () => {
  it("a colônia monta uma carroça com martelos, uma por colônia", () => {
    const { state, colonyId } = withColony();
    expect(canBuildWagon(state, HUMAN_PLAYER_ID)).toBe(true);
    const ordered = setConstruction(state, colonyId, "wagon");
    if (!ordered.ok) throw new Error(ordered.error);
    expect(canBuildWagon(ordered.state, HUMAN_PLAYER_ID)).toBe(false);
    const ready: GameState = {
      ...ordered.state,
      colonies: ordered.state.colonies.map((c) => ({ ...c, hammers: WAGON_HAMMERS }))
    };
    const result = runColonies(ready, HUMAN_PLAYER_ID);
    expect(result.state.units.some((u) => u.kind === "wagon")).toBe(true);
    expect(result.events).toContainEqual({ kind: "unitBuilt", colonyId, unit: "wagon" });
    expect(result.state.colonies[0]?.construction).toBe(null);
    expect(canBuildWagon(result.state, HUMAN_PLAYER_ID)).toBe(false);
  });

  it("anda por terra, não entra no mar e não leva passageiros", () => {
    const base = stateFromRows(ROWS);
    const wagon = addUnit(base, { kind: "wagon", owner: HUMAN_PLAYER_ID, position: { x: 5, y: 2 } });
    expect(moveUnit(wagon.state, wagon.unitId, { x: 6, y: 2 })).toEqual({ ok: false, error: "impassable" });
    const colonist = addUnit(wagon.state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 4, y: 2 } });
    const moved = moveUnit(colonist.state, colonist.unitId, { x: 5, y: 2 });
    if (!moved.ok) throw new Error(moved.error);
    expect(findUnit(moved.state, colonist.unitId)?.carriedBy).toBe(null);
  });

  it("negocia com aldeias do interior", () => {
    const base: GameState = {
      ...stateFromRows(ROWS),
      settlements: [
        { id: "n1", tribe: "tupi", position: { x: 1, y: 2 }, attitude: 70, taught: false, visited: false, saturation: 0, stock: 100, mission: null, landGranted: [], lastTribute: -100, ally: null, allyDue: 0 }
      ]
    };
    const wagon = addUnit(base, { kind: "wagon", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 2 } });
    const loaded: GameState = { ...wagon.state, units: wagon.state.units.map((u) => ({ ...u, goods: { tools: 100 } })) };
    const sold = sellToSettlement(loaded, wagon.unitId, "n1", "tools");
    if (!sold.ok) throw new Error(sold.error);
    const bought = buyFromSettlement(sold.state, wagon.unitId, "n1");
    if (!bought.ok) throw new Error(bought.error);
    expect(amountOf(findUnit(bought.state, wagon.unitId)?.goods ?? {}, "sugar")).toBe(100);
  });
});
