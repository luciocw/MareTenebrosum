import { describe, expect, it } from "vitest";
import { turnAgenda } from "./agenda.ts";
import { foundColony } from "./colony.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { tileIndex } from "./map.ts";
import { idlePioneer, unlinkedColonies } from "./roads.ts";
import { stateFromRows } from "./testing.ts";
import type { GameState } from "./types.ts";
import { addUnit } from "./units.ts";

/** Duas colônias na mesma faixa de terra, a 5 casas uma da outra. */
const twoColonies = (rows: readonly string[]): GameState => {
  let state = stateFromRows(rows);
  for (const x of [1, 6]) {
    const founder = addUnit(state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x, y: 1 } });
    const founded = foundColony(founder.state, founder.unitId);
    if (!founded.ok) throw new Error(founded.error);
    state = founded.state;
  }
  return state;
};

const LAND = ["~~~~~~~~~", "~........", "~........", "~~~~~~~~~"];

describe("estradas entre colônias", () => {
  it("aponta as colônias vizinhas ainda sem estrada", () => {
    const state = twoColonies(LAND);
    const pair = unlinkedColonies(state, HUMAN_PLAYER_ID);
    expect(pair?.from.position.x).toBe(1);
    expect(pair?.to.position.x).toBe(6);
    expect(turnAgenda(state, HUMAN_PLAYER_ID).map((item) => item.kind)).toContain("roadLink");
  });

  it("com a estrada pronta, a pendência some", () => {
    const state = twoColonies(LAND);
    const roads = [2, 3, 4, 5].map((x) => tileIndex(state.map, { x, y: 1 }));
    const linked: GameState = { ...state, roads };
    expect(unlinkedColonies(linked, HUMAN_PLAYER_ID)).toBeNull();
    expect(turnAgenda(linked, HUMAN_PLAYER_ID).map((item) => item.kind)).not.toContain("roadLink");
  });

  it("separadas por água, não pede estrada", () => {
    const state = twoColonies(["~~~~~~~~~", "~...~~...", "~...~~...", "~~~~~~~~~"]);
    expect(unlinkedColonies(state, HUMAN_PLAYER_ID)).toBeNull();
  });

  it("acha o pioneiro livre, com ferramentas", () => {
    const state = twoColonies(LAND);
    expect(idlePioneer(state, HUMAN_PLAYER_ID)).toBeNull();
    const pioneer = addUnit(state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 3, y: 2 } });
    const equipped: GameState = {
      ...pioneer.state,
      units: pioneer.state.units.map((u) => (u.id === pioneer.unitId ? { ...u, goods: { tools: 20 } } : u))
    };
    expect(idlePioneer(equipped, HUMAN_PLAYER_ID)?.id).toBe(pioneer.unitId);
  });
});
