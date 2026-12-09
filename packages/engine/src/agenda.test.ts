import { describe, expect, it } from "vitest";
import { turnAgenda } from "./agenda.ts";
import { assignWork, foundColony, setConstruction } from "./colony.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { stateFromRows } from "./testing.ts";
import type { GameState } from "./types.ts";
import { addUnit } from "./units.ts";

const founded = (): { state: GameState; colonyId: string } => {
  const founder = addUnit(stateFromRows(["~~~~~~", "~....~", "~....~", "~~~~~~"]), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
  const result = foundColony(founder.state, founder.unitId);
  if (!result.ok) throw new Error(result.error);
  return { state: result.state, colonyId: result.state.colonies[0]?.id ?? "" };
};

const withStorage = (state: GameState, storage: GameState["colonies"][number]["storage"]): GameState => ({
  ...state,
  colonies: state.colonies.map((c) => ({ ...c, storage }))
});

const working = (state: GameState, colonyId: string, building: "carpenter" | "townHall" | "blacksmith"): GameState => {
  const added = addUnit(state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
  const result = assignWork(added.state, added.unitId, colonyId, { kind: "building", building });
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

describe("pendências do turno", () => {
  it("uma colônia tranquila não pede nada", () => {
    expect(turnAgenda(founded().state, HUMAN_PLAYER_ID)).toEqual([]);
  });

  it("avisa a fome próxima antes de tudo", () => {
    const { state, colonyId } = founded();
    let crowded = withStorage(state, { food: 2, lumber: 50 });
    for (let i = 0; i < 6; i++) crowded = working(crowded, colonyId, i < 3 ? "carpenter" : "townHall");
    const agenda = turnAgenda(crowded, HUMAN_PLAYER_ID);
    expect(agenda[0]?.kind).toBe("famine");
  });

  it("oficina sem matéria-prima e martelos sem obra viram pendências, e somem quando resolvidas", () => {
    const { state, colonyId } = founded();
    const idle = working(withStorage(state, {}), colonyId, "blacksmith");
    const kinds = turnAgenda(idle, HUMAN_PLAYER_ID).map((item) => item.kind);
    expect(kinds).toContain("workshopIdle");

    const stocked = withStorage(idle, { ore: 20 });
    expect(turnAgenda(stocked, HUMAN_PLAYER_ID).map((item) => item.kind)).not.toContain("workshopIdle");

    const hammering = working(withStorage(state, { lumber: 30 }), colonyId, "carpenter");
    const unbuilt: GameState = { ...hammering, colonies: hammering.colonies.map((c) => ({ ...c, construction: null })) };
    expect(turnAgenda(unbuilt, HUMAN_PLAYER_ID).map((item) => item.kind)).toContain("noConstruction");
    const ordered = setConstruction(unbuilt, colonyId, "docks");
    if (!ordered.ok) throw new Error(ordered.error);
    expect(turnAgenda(ordered.state, HUMAN_PLAYER_ID).map((item) => item.kind)).not.toContain("noConstruction");
  });

  it("navio atracado na Europa espera ordens", () => {
    const ship = addUnit(stateFromRows(["~~~", "~~~"]), { kind: "caravel", owner: HUMAN_PLAYER_ID, position: { x: 0, y: 0 } });
    const docked: GameState = {
      ...ship.state,
      units: ship.state.units.map((u) => (u.id === ship.unitId ? { ...u, europe: { status: "docked", turnsLeft: 0, returnTo: { x: 0, y: 0 } } } : u))
    };
    expect(turnAgenda(docked, HUMAN_PLAYER_ID)).toEqual([{ kind: "shipInEurope", unitId: ship.unitId }]);
  });
});
