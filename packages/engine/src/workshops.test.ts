import { describe, expect, it } from "vitest";
import { assignWork, foundColony } from "./colony.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { RECRUIT_INFO } from "./immigration.ts";
import { colonyProduction } from "./production.ts";
import { stateFromRows } from "./testing.ts";
import { LEARN_AFTER, runTraining } from "./training.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit, replaceUnit } from "./units.ts";

/** Colônia com minério estocado e um colono na ferraria (com o ofício pedido). */
const smithy = (skill: "tools" | "rum" | null): { state: GameState; workerId: string } => {
  const founder = addUnit(stateFromRows(["~~~~~~", "~....~", "~....~", "~~~~~~"]), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  const colonyId = founded.state.colonies[0]?.id ?? "";
  const stocked: GameState = { ...founded.state, colonies: founded.state.colonies.map((c) => ({ ...c, storage: { ore: 100, food: 100 } })) };
  const worker = addUnit(stocked, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
  const skilled = replaceUnit(worker.state, worker.unitId, (u) => ({ ...u, skill }));
  const working = assignWork(skilled, worker.unitId, colonyId, { kind: "building", building: "blacksmith" });
  if (!working.ok) throw new Error(working.error);
  return { state: working.state, workerId: worker.unitId };
};

const toolsMade = (state: GameState): number => {
  const colony = state.colonies[0];
  if (colony === undefined) throw new Error("sem colônia");
  return colonyProduction(state, colony).buildings.find((b) => b.building === "blacksmith")?.produced ?? 0;
};

describe("mestres de oficina", () => {
  it("o mestre ferreiro faz o dobro de ferramentas; outro ofício não ajuda", () => {
    const plain = toolsMade(smithy(null).state);
    expect(plain).toBeGreaterThan(0);
    expect(toolsMade(smithy("tools").state)).toBe(plain * 2);
    expect(toolsMade(smithy("rum").state)).toBe(plain);
  });

  it("os mestres de oficina podem ser contratados na Europa", () => {
    expect(RECRUIT_INFO.blacksmith.skill).toBe("tools");
    expect(RECRUIT_INFO.distiller.skill).toBe("rum");
  });

  it("quem trabalha muito tempo na oficina pode aprender o ofício", () => {
    const start = smithy(null);
    const workerId = start.workerId;
    let state = start.state;
    for (let turn = 0; turn < LEARN_AFTER + 40; turn++) {
      state = runTraining({ ...state, turn: state.turn + 1 }, HUMAN_PLAYER_ID).state;
      if (findUnit(state, workerId)?.skill !== null) break;
    }
    expect(findUnit(state, workerId)?.skill).toBe("tools");
  });
});
