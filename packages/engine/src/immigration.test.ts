import { describe, expect, it } from "vitest";
import { assignWork, foundColony } from "./colony.ts";
import { progressImmigration, purchaseRecruit } from "./europe.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { immigrationCost, RECRUIT_POOL_SIZE, recruitCost, STARTING_POOL } from "./immigration.ts";
import { colonyProduction } from "./production.ts";
import { stateFromRows } from "./testing.ts";
import type { GameState } from "./types.ts";
import { addUnit } from "./units.ts";

const rich = (): GameState => {
  const state = stateFromRows(["~~~~~~", "~....~", "~....~", "~~~~~~"]);
  return { ...state, players: state.players.map((p) => ({ ...p, gold: 10000 })) };
};

const player = (state: GameState) => {
  const found = state.players.find((p) => p.id === HUMAN_PLAYER_ID);
  if (found === undefined) throw new Error("sem jogador");
  return found;
};

describe("imigração", () => {
  it("as docas começam com seis candidatos variados e preços diferentes", () => {
    const state = rich();
    expect(player(state).recruitPool).toHaveLength(RECRUIT_POOL_SIZE);
    expect(player(state).recruitPool).toEqual(STARTING_POOL);
    expect(recruitCost(600, "convict")).toBeLessThan(recruitCost(600, "servant"));
    expect(recruitCost(600, "servant")).toBeLessThan(recruitCost(600, "colonist"));
    expect(recruitCost(600, "farmer")).toBeGreaterThan(recruitCost(600, "colonist"));
  });

  it("contratar cobra o preço do perfil, entrega o colono no cais e repõe a vaga", () => {
    const state = rich();
    const before = player(state);
    const farmerSlot = before.recruitPool.indexOf("farmer");
    const hired = purchaseRecruit(state, farmerSlot);
    if (!hired.ok) throw new Error(hired.error);
    const after = player(hired.state);
    expect(after.gold).toBe(before.gold - recruitCost(before.recruitPrice, "farmer"));
    expect(after.recruitPool).toHaveLength(RECRUIT_POOL_SIZE);
    const recruit = hired.state.units.at(-1);
    expect(recruit?.skill).toBe("food");
    expect(recruit?.europe?.status).toBe("docked");

    const pioneerSlot = after.recruitPool.indexOf("pioneer");
    const pioneer = purchaseRecruit(hired.state, pioneerSlot);
    if (!pioneer.ok) throw new Error(pioneer.error);
    expect(pioneer.state.units.at(-1)?.goods).toEqual({ tools: 60 });

    const convictSlot = player(pioneer.state).recruitPool.indexOf("convict");
    if (convictSlot >= 0) {
      const convict = purchaseRecruit(pioneer.state, convictSlot);
      if (!convict.ok) throw new Error(convict.error);
      expect(convict.state.units.at(-1)?.origin).toBe("convict");
    }
  });

  it("as cruzes trazem o primeiro da fila de graça", () => {
    const state = rich();
    const almost = progressImmigration(state, HUMAN_PLAYER_ID, immigrationCost(0) - 1);
    expect(almost.events).toEqual([]);
    expect(player(almost.state).crosses).toBe(immigrationCost(0) - 1);
    const arrived = progressImmigration(almost.state, HUMAN_PLAYER_ID, 1);
    expect(arrived.events).toEqual([{ kind: "immigrantArrived", playerId: HUMAN_PLAYER_ID, profile: STARTING_POOL[0] }]);
    expect(player(arrived.state).immigrantsArrived).toBe(1);
    expect(player(arrived.state).crosses).toBe(0);
    expect(arrived.state.units.some((u) => u.europe?.status === "docked")).toBe(true);
  });

  it("condenados rendem menos na oficina e pregadores trazem cruzes", () => {
    const founder = addUnit(rich(), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
    const founded = foundColony(founder.state, founder.unitId);
    if (!founded.ok) throw new Error(founded.error);
    const colonyId = founded.state.colonies[0]?.id ?? "";
    const stocked: GameState = { ...founded.state, colonies: founded.state.colonies.map((c) => ({ ...c, storage: { lumber: 100 } })) };

    const hammersWith = (origin: "free" | "convict"): number => {
      const worker = addUnit(stocked, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 }, origin });
      const working = assignWork(worker.state, worker.unitId, colonyId, { kind: "building", building: "carpenter" });
      if (!working.ok) throw new Error(working.error);
      const colony = working.state.colonies[0];
      if (colony === undefined) throw new Error("sem colônia");
      return colonyProduction(working.state, colony).hammers;
    };
    expect(hammersWith("convict")).toBeLessThan(hammersWith("free"));

    const preacher = addUnit(stocked, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
    const preaching = assignWork(preacher.state, preacher.unitId, colonyId, { kind: "building", building: "church" });
    if (!preaching.ok) throw new Error(preaching.error);
    const colony = preaching.state.colonies[0];
    if (colony === undefined) throw new Error("sem colônia");
    expect(colonyProduction(preaching.state, colony).crosses).toBeGreaterThan(1);
  });
});
