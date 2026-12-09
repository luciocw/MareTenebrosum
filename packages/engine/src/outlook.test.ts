import { describe, expect, it } from "vitest";
import { assignWork, foundColony, setConstruction } from "./colony.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { storageCapacity, type Good } from "./economy.ts";
import { colonyOutlook } from "./outlook.ts";
import { colonyProduction } from "./production.ts";
import { stateFromRows } from "./testing.ts";
import type { Colony, GameState } from "./types.ts";
import { addUnit } from "./units.ts";

const founded = (): { state: GameState; colonyId: string } => {
  const founder = addUnit(stateFromRows(["~~~~~~", "~....~", "~....~", "~~~~~~"]), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
  const result = foundColony(founder.state, founder.unitId);
  if (!result.ok) throw new Error(result.error);
  return { state: result.state, colonyId: result.state.colonies[0]?.id ?? "" };
};

const colonyOf = (state: GameState): Colony => {
  const colony = state.colonies[0];
  if (colony === undefined) throw new Error("sem colônia");
  return colony;
};

describe("previsões da colônia", () => {
  it("com comida sobrando, diz em quantos turnos nasce um colono", () => {
    const { state } = founded();
    const colony = colonyOf(state);
    const outlook = colonyOutlook(state, colony);
    expect(outlook.growthIn).toBeGreaterThan(0);
    expect(outlook.wanting).toBe(false);
  });

  it("a obra mostra os turnos e as ferramentas que faltam", () => {
    const { state, colonyId } = founded();
    const worker = addUnit(state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
    const carpenter = assignWork(worker.state, worker.unitId, colonyId, { kind: "building", building: "carpenter" });
    if (!carpenter.ok) throw new Error(carpenter.error);
    const stocked: GameState = { ...carpenter.state, colonies: carpenter.state.colonies.map((c) => ({ ...c, storage: { lumber: 100 } })) };
    const ordered = setConstruction(stocked, colonyId, "artillery");
    expect(ordered.ok).toBe(false);
    const docks = setConstruction(stocked, colonyId, "docks");
    if (!docks.ok) throw new Error(docks.error);
    const outlook = colonyOutlook(docks.state, colonyOf(docks.state));
    const hammers = colonyProduction(docks.state, colonyOf(docks.state)).hammers;
    expect(hammers).toBeGreaterThan(0);
    expect(outlook.construction?.turns).toBeGreaterThan(0);
    expect(outlook.construction?.toolsMissing).toBe(0);
  });

  it("avisa quando um bem vai passar da capacidade do armazém", () => {
    const { state } = founded();
    const capacity = storageCapacity(colonyOf(state).buildings);
    const net = colonyProduction(state, colonyOf(state)).net;
    const raw: readonly Good[] = ["lumber", "ore", "furs", "cotton", "sugar", "tobacco"];
    const produced = raw.find((g) => (net[g] ?? 0) > 0);
    if (produced === undefined) throw new Error("a colônia não produz nada além de comida");
    const full: GameState = { ...state, colonies: state.colonies.map((c) => ({ ...c, storage: { [produced]: capacity } })) };
    expect(colonyOutlook(full, colonyOf(full)).overflow).toContainEqual({ good: produced, turns: 1 });
  });
});
