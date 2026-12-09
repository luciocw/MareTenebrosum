import { describe, expect, it } from "vitest";
import { findColony, foundColony } from "./colony.ts";
import { GROWTH_FOOD, amountOf } from "./economy.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { colonyProduction, CONTENT_BELLS, runColonies } from "./production.ts";
import { stateFromRows } from "./testing.ts";
import type { Colony, GameState } from "./types.ts";
import { addUnit } from "./units.ts";

const ROWS = ["........", "........", "........", "........"];

const stateOf = (result: { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: string }): GameState => {
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

/** Colônia com `size` colonos (todos lenhadores na casa ao lado) e o armazém dado. */
const colonyOf = (size: number, storage: Colony["storage"]): { state: GameState; colonyId: string } => {
  const settler = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 1, y: 1 } });
  let state = stateOf(foundColony(settler.state, settler.unitId));
  const colony = state.colonies[0];
  if (colony === undefined) throw new Error("sem colônia");
  for (let i = 1; i < size; i++) {
    const added = addUnit(state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: colony.position });
    state = {
      ...added.state,
      units: added.state.units.map((u) =>
        u.id === added.unitId ? { ...u, work: { colonyId: colony.id, job: { kind: "tile", position: { x: 2, y: 1 }, good: "food" } } } : u
      )
    };
  }
  state = { ...state, colonies: state.colonies.map((c) => ({ ...c, storage })) };
  return { state, colonyId: colony.id };
};

const colonyIn = (state: GameState, id: string): Colony => {
  const colony = findColony(state, id);
  if (colony === null) throw new Error("sem colônia");
  return colony;
};

describe("necessidades dos colonos", () => {
  it("colônia pequena não pede nada", () => {
    const { state, colonyId } = colonyOf(4, {});
    expect(colonyProduction(state, colonyIn(state, colonyId)).needs.demand).toBe(0);
  });

  it("colônia grande consome bens manufaturados e toca mais sinos", () => {
    const { state, colonyId } = colonyOf(8, { rum: 5, cloth: 1 });
    const production = colonyProduction(state, colonyIn(state, colonyId));
    expect(production.needs).toMatchObject({ demand: 2, met: true, used: { rum: 2 } });
    const empty = colonyOf(8, {});
    const plain = colonyProduction(empty.state, colonyIn(empty.state, empty.colonyId));
    expect(production.bells - plain.bells).toBe(2 * CONTENT_BELLS);
    const after = runColonies(state, HUMAN_PLAYER_ID).state;
    expect(amountOf(colonyIn(after, colonyId).storage, "rum")).toBe(3);
  });

  it("sem os bens, a colônia não cresce e avisa uma vez", () => {
    const { state, colonyId } = colonyOf(6, { food: GROWTH_FOOD * 3 });
    const first = runColonies(state, HUMAN_PLAYER_ID);
    expect(first.events).toContainEqual({ kind: "colonyWants", colonyId, demand: 1 });
    expect(first.events.some((e) => e.kind === "colonyGrew")).toBe(false);
    expect(colonyIn(first.state, colonyId).wanting).toBe(true);
    const second = runColonies(first.state, HUMAN_PLAYER_ID);
    expect(second.events.some((e) => e.kind === "colonyWants")).toBe(false);

    const supplied = { ...second.state, colonies: second.state.colonies.map((c) => ({ ...c, storage: { ...c.storage, cigars: 10 } })) };
    const third = runColonies(supplied, HUMAN_PLAYER_ID);
    expect(third.events).toContainEqual({ kind: "colonyContent", colonyId });
    expect(third.events.some((e) => e.kind === "colonyGrew")).toBe(true);
  });

  it("a IA não tem necessidades", () => {
    const { state, colonyId } = colonyOf(8, {});
    const ai = { ...state, players: state.players.map((p) => ({ ...p, ai: true })) };
    expect(colonyProduction(ai, colonyIn(ai, colonyId)).needs.demand).toBe(0);
  });
});
