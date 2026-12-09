import { describe, expect, it } from "vitest";
import { foundColony } from "./colony.ts";
import { amountOf } from "./economy.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { tileIndex } from "./map.ts";
import { moveUnit } from "./movement.ts";
import { equipPioneer, hasRoad, isPlowed, PIONEER_TURNS, startPioneerWork, TOOLS_PER_JOB } from "./pioneer.ts";
import { colonyProduction } from "./production.ts";
import { MOVE_STEP } from "./rules.ts";
import { stateFromRows } from "./testing.ts";
import { endTurn, isAwaitingOrders } from "./turn.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

// Planícies em (1..3,1), floresta em (4,1) e (1..4,2).
const ROWS = ["~~~~~~", "~...T~", "~TTTT~", "~~~~~~"];

const withPioneer = (x: number, y: number, tools = 100): { state: GameState; unitId: string } => {
  const added = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x, y } });
  const state: GameState = {
    ...added.state,
    units: added.state.units.map((u) => (u.id === added.unitId ? { ...u, goods: { tools } } : u))
  };
  return { state, unitId: added.unitId };
};

const turns = (state: GameState, count: number): GameState => {
  let current = state;
  for (let i = 0; i < count; i++) current = endTurn(current);
  return current;
};

describe("pioneiros", () => {
  it("abre estrada em alguns turnos e andar nela custa um terço", () => {
    const first = withPioneer(1, 1);
    const working = startPioneerWork(first.state, first.unitId, "road");
    if (!working.ok) throw new Error(working.error);
    expect(amountOf(findUnit(working.state, first.unitId)?.goods ?? {}, "tools")).toBe(100 - TOOLS_PER_JOB);
    const worker = findUnit(working.state, first.unitId);
    if (worker === null) throw new Error("sem unidade");
    expect(isAwaitingOrders(worker)).toBe(false);
    const done = turns(working.state, PIONEER_TURNS.road);
    expect(hasRoad(done, { x: 1, y: 1 })).toBe(true);
    expect(findUnit(done, first.unitId)?.task).toBe(null);

    const withSecondRoad: GameState = { ...done, roads: [...done.roads, tileIndex(done.map, { x: 2, y: 1 })] };
    const moved = moveUnit(withSecondRoad, first.unitId, { x: 2, y: 1 });
    if (!moved.ok) throw new Error(moved.error);
    expect(findUnit(moved.state, first.unitId)?.movesLeft).toBe(MOVE_STEP - MOVE_STEP / 3);
  });

  it("arar aumenta a comida do campo", () => {
    const founder = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 1, y: 1 } });
    const founded = foundColony(founder.state, founder.unitId);
    if (!founded.ok) throw new Error(founded.error);
    const colony = founded.state.colonies[0];
    if (colony === undefined) throw new Error("sem colônia");
    const before = colonyProduction(founded.state, colony).net.food ?? 0;
    const plowed: GameState = { ...founded.state, plowed: [tileIndex(founded.state.map, { x: 1, y: 1 })] };
    expect(colonyProduction(plowed, colony).net.food ?? 0).toBe(before + 1);
  });

  it("arar e derrubar exigem o terreno certo; sem ferramentas, nada feito", () => {
    const onPlains = withPioneer(2, 1);
    expect(startPioneerWork(onPlains.state, onPlains.unitId, "clear")).toEqual({ ok: false, error: "wrong-terrain" });
    const onForest = withPioneer(4, 1);
    expect(startPioneerWork(onForest.state, onForest.unitId, "plow")).toEqual({ ok: false, error: "wrong-terrain" });
    const noTools = withPioneer(2, 1, 0);
    expect(startPioneerWork(noTools.state, noTools.unitId, "plow")).toEqual({ ok: false, error: "no-tools" });
    const plowing = startPioneerWork(onPlains.state, onPlains.unitId, "plow");
    if (!plowing.ok) throw new Error(plowing.error);
    expect(isPlowed(turns(plowing.state, PIONEER_TURNS.plow), { x: 2, y: 1 })).toBe(true);
  });

  it("derrubar a mata vira planície e manda madeira para a colônia vizinha", () => {
    const founder = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
    const founded = foundColony(founder.state, founder.unitId);
    if (!founded.ok) throw new Error(founded.error);
    const pioneer = addUnit(founded.state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 4, y: 1 } });
    const armed: GameState = { ...pioneer.state, units: pioneer.state.units.map((u) => (u.id === pioneer.unitId ? { ...u, goods: { tools: 20 } } : u)) };
    const clearing = startPioneerWork(armed, pioneer.unitId, "clear");
    if (!clearing.ok) throw new Error(clearing.error);
    const done = turns(clearing.state, PIONEER_TURNS.clear);
    expect(done.map.tiles[tileIndex(done.map, { x: 4, y: 1 })]).toBe("plains");
    expect(amountOf(done.colonies[0]?.storage ?? {}, "lumber")).toBeGreaterThanOrEqual(40);
  });

  it("o colono pega ferramentas no armazém da colônia", () => {
    const founder = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
    const founded = foundColony(founder.state, founder.unitId);
    if (!founded.ok) throw new Error(founded.error);
    const stocked: GameState = { ...founded.state, colonies: founded.state.colonies.map((c) => ({ ...c, storage: { tools: 70 } })) };
    const visitor = addUnit(stocked, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
    const equipped = equipPioneer(visitor.state, visitor.unitId);
    if (!equipped.ok) throw new Error(equipped.error);
    expect(amountOf(findUnit(equipped.state, visitor.unitId)?.goods ?? {}, "tools")).toBe(70);
    expect(amountOf(equipped.state.colonies[0]?.storage ?? {}, "tools")).toBe(0);
  });
});
