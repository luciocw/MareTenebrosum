import { describe, expect, it } from "vitest";
import { assignWork, foundColony } from "./colony.ts";
import { GROWTH_FOOD } from "./economy.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { colonyProduction, growthFood } from "./production.ts";
import type { NationId } from "./rules.ts";
import { stateFromRows } from "./testing.ts";
import type { GameState } from "./types.ts";
import { addUnit } from "./units.ts";

// Costa: terra em x 1–2, água a partir de x 3.
const ROWS = ["~~~~~~", "~..~~~", "~..~~~", "~~~~~~"];

const colonyOf = (nation: NationId): { state: GameState; colonyId: string } => {
  const base = stateFromRows(ROWS);
  const state: GameState = { ...base, players: base.players.map((p) => ({ ...p, nation })) };
  const founder = addUnit(state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  return { state: founded.state, colonyId: founded.state.colonies[0]?.id ?? "" };
};

const fishing = (nation: NationId): number => {
  const { state, colonyId } = colonyOf(nation);
  const docked: GameState = { ...state, colonies: state.colonies.map((c) => ({ ...c, buildings: { ...c.buildings, docks: 1 } })) };
  const fisher = addUnit(docked, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
  const working = assignWork(fisher.state, fisher.unitId, colonyId, { kind: "tile", position: { x: 3, y: 1 }, good: "food" });
  if (!working.ok) throw new Error(working.error);
  const colony = working.state.colonies[0];
  if (colony === undefined) throw new Error("sem colônia");
  return colonyProduction(working.state, colony).harvested.food ?? 0;
};

describe("bônus das nações", () => {
  it("francos crescem com menos comida", () => {
    const franks = colonyOf("franks");
    const colony = franks.state.colonies[0];
    if (colony === undefined) throw new Error("sem colônia");
    expect(growthFood(franks.state, colony)).toBeLessThan(GROWTH_FOOD);
  });

  it("bretões pescam mais", () => {
    expect(fishing("bretons")).toBe(fishing("norse") + 1);
  });
});
