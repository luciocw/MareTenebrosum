import { describe, expect, it } from "vitest";
import { foundColonyBlocker } from "./colony.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { stateFromRows } from "./testing.ts";
import { LEARN_AFTER, runTraining, SERVICE_TURNS } from "./training.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit, replaceUnit } from "./units.ts";

const ROWS = ["~~~~~~~", "~.....~", "~.....~", "~~~~~~~"];

const working = (origin: "free" | "servant" | "convict"): { state: GameState; unitId: string } => {
  const added = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 }, origin });
  const state = replaceUnit(added.state, added.unitId, (u) => ({
    ...u,
    work: { colonyId: "c1", job: { kind: "tile", position: { x: 3, y: 1 }, good: "lumber" } }
  }));
  return { state, unitId: added.unitId };
};

const turns = (state: GameState, count: number): GameState => {
  let current = state;
  for (let i = 0; i < count; i++) current = runTraining({ ...current, turn: current.turn + 1 }, HUMAN_PLAYER_ID).state;
  return current;
};

describe("funções dos personagens", () => {
  it("só colonos livres fundam colônias", () => {
    const base = stateFromRows(ROWS);
    const soldier = addUnit(base, { kind: "soldier", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
    expect(foundColonyBlocker(soldier.state, soldier.unitId)).toBe("soldier-cannot-found");
    const servant = addUnit(base, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 }, origin: "servant" });
    expect(foundColonyBlocker(servant.state, servant.unitId)).toBe("bound-cannot-found");
    const free = addUnit(base, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
    expect(foundColonyBlocker(free.state, free.unitId)).toBeNull();
  });

  it("quem pratica o mesmo ofício acaba virando especialista", () => {
    const { state, unitId } = working("free");
    expect(findUnit(turns(state, LEARN_AFTER - 1), unitId)?.skill).toBeNull();
    expect(findUnit(turns(state, LEARN_AFTER + 30), unitId)?.skill).toBe("lumber");
  });

  it("condenado vira servo e servo vira livre cumprindo serviço", () => {
    const { state, unitId } = working("convict");
    const convict = SERVICE_TURNS.convict ?? 0;
    const servant = SERVICE_TURNS.servant ?? 0;
    expect(findUnit(turns(state, convict), unitId)?.origin).toBe("servant");
    expect(findUnit(turns(state, convict + servant), unitId)?.origin).toBe("free");
  });
});
