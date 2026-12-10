import { describe, expect, it } from "vitest";
import { assignWork, foundColony, workersOf } from "./colony.ts";
import { amountOf } from "./economy.ts";
import { organizeColony } from "./focus.ts";
import { colonyProduction } from "./production.ts";
import { stateFromRows } from "./testing.ts";
import type { GameState } from "./types.ts";
import { addUnit } from "./units.ts";

// Colônia no centro, com planícies, floresta e colinas em volta.
const ROWS = [".....", ".TTn.", ".....", ".,,..", "....."];

/** Colônia em (2,2) com o fundador e mais `extra` colonos, todos na lavoura. */
const colonyWith = (extra: number): { state: GameState; colonyId: string } => {
  const founder = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: "p1", position: { x: 2, y: 2 } });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error("sem colônia");
  let state = founded.state;
  const colonyId = state.colonies[0]?.id ?? "";
  const around = [
    { x: 1, y: 2 },
    { x: 3, y: 2 },
    { x: 3, y: 3 },
    { x: 1, y: 3 },
    { x: 2, y: 3 },
    { x: 1, y: 1 },
    { x: 2, y: 1 }
  ];
  for (let i = 0; i < extra; i++) {
    const added = addUnit(state, { kind: "colonist", owner: "p1", position: { x: 2, y: 2 } });
    // Primeiro tile livre em volta (o fundador já ocupa um deles).
    const working = around
      .map((position) => assignWork(added.state, added.unitId, colonyId, { kind: "tile", position, good: "food" }))
      .find((result) => result.ok);
    if (working === undefined || !working.ok) throw new Error("sem tile livre");
    state = working.state;
  }
  return { state, colonyId };
};

const produce = (state: GameState, colonyId: string) => {
  const colony = state.colonies.find((c) => c.id === colonyId);
  if (colony === undefined) throw new Error("sem colônia");
  return colonyProduction(state, colony);
};

const organized = (state: GameState, colonyId: string, focus: "food" | "trade" | "liberty"): GameState => {
  const result = organizeColony(state, colonyId, focus);
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

describe("foco da colônia", () => {
  it("mantém todos os colonos trabalhando e ninguém com fome", () => {
    const { state, colonyId } = colonyWith(5);
    for (const focus of ["food", "trade", "liberty"] as const) {
      const after = organized(state, colonyId, focus);
      expect(workersOf(after, colonyId).length).toBe(workersOf(state, colonyId).length);
      expect(amountOf(produce(after, colonyId).net, "food")).toBeGreaterThanOrEqual(0);
    }
  });

  it("foco em comida rende mais comida que os outros", () => {
    const { state, colonyId } = colonyWith(5);
    const food = amountOf(produce(organized(state, colonyId, "food"), colonyId).net, "food");
    expect(food).toBeGreaterThan(amountOf(produce(organized(state, colonyId, "liberty"), colonyId).net, "food"));
    expect(food).toBeGreaterThanOrEqual(amountOf(produce(state, colonyId).net, "food"));
  });

  it("foco em sinos enche o paço enquanto a comida deixa", () => {
    const { state, colonyId } = colonyWith(5);
    const after = organized(state, colonyId, "liberty");
    expect(produce(after, colonyId).bells).toBeGreaterThan(produce(state, colonyId).bells);
    expect(workersOf(after, colonyId).some((u) => u.work?.job.kind === "building" && u.work.job.building === "townHall")).toBe(true);
  });

  it("recusa colônia de outro jogador", () => {
    const { state, colonyId } = colonyWith(1);
    expect(organizeColony({ ...state, currentPlayerId: "p2" }, colonyId, "food")).toEqual({ ok: false, error: "not-your-unit" });
  });
});
