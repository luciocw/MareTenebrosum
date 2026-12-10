import { describe, expect, it } from "vitest";
import { AI_GROWN_COLONY_SIZE, AI_MAX_COLONIES, openJob, runAiTurn } from "./ai.ts";
import { assignWork, foundColony, workersOf } from "./colony.ts";
import { updatePlayer } from "./europe.ts";
import { stateFromRows, withRival } from "./testing.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

const ROW = ".".repeat(21);
const ROWS = Array.from({ length: 9 }, () => ROW);
const SITES = [2, 6, 10, 14, 18].flatMap((x) => [2, 6].map((y) => ({ x, y })));

/** Põe mais um colono para trabalhar na colônia, no trabalho que a IA escolheria. */
const addWorker = (state: GameState, colonyId: string): GameState => {
  const colony = state.colonies.find((c) => c.id === colonyId);
  if (colony === undefined) throw new Error("colony-not-found");
  const job = openJob(state, colony);
  if (job === null) throw new Error("no-open-job");
  const worker = addUnit(state, { kind: "colonist", owner: colony.owner, position: colony.position });
  const assigned = assignWork(worker.state, worker.unitId, colonyId, job);
  if (!assigned.ok) throw new Error(assigned.error);
  return assigned.state;
};

/** Rival no teto de colônias, cada uma com `size` colonos trabalhando. */
const rivalAtCeiling = (size: number): GameState => {
  let state: GameState = { ...withRival(stateFromRows(ROWS)), currentPlayerId: "ai1" };
  for (const position of SITES) {
    const founder = addUnit(state, { kind: "colonist", owner: "ai1", position });
    const founded = foundColony(founder.state, founder.unitId);
    if (!founded.ok) throw new Error(founded.error);
    state = founded.state;
  }
  for (const colony of state.colonies) {
    while (workersOf(state, colony.id).length < size) state = addWorker(state, colony.id);
  }
  return state;
};

const idleColonists = (state: GameState): number =>
  state.units.filter((u) => u.owner === "ai1" && u.kind === "colonist" && u.work === null).length;

describe("IA: colonos sem trabalho", () => {
  it("o cenário de teste chega ao teto de colônias", () => {
    expect(rivalAtCeiling(1).colonies).toHaveLength(AI_MAX_COLONIES);
  });

  it("com a terra em volta tomada, a colônia oferece trabalho nas oficinas", () => {
    const state = rivalAtCeiling(AI_GROWN_COLONY_SIZE - 1);
    const colony = state.colonies[0];
    if (colony === undefined) throw new Error("no-colony");
    let current = state;
    while (openJob(current, colony)?.kind === "tile") current = addWorker(current, colony.id);
    expect(openJob(current, colony)?.kind).toBe("building");
  });

  it("no teto de colônias, o colono parado vai trabalhar na colônia que tem vaga", () => {
    const full = rivalAtCeiling(AI_GROWN_COLONY_SIZE);
    const target = full.colonies[3];
    if (target === undefined) throw new Error("no-colony");
    const leaving = workersOf(full, target.id)[0];
    const state = { ...full, units: full.units.filter((u) => u.id !== leaving?.id) };
    const idle = addUnit(state, { kind: "colonist", owner: "ai1", position: target.position });

    const result = runAiTurn(idle.state);
    expect(findUnit(result.state, idle.unitId)?.work?.colonyId).toBe(target.id);
    expect(workersOf(result.state, target.id)).toHaveLength(AI_GROWN_COLONY_SIZE);
  });

  it("com todas as colônias cheias, o colono parado vai embora em vez de se acumular", () => {
    const full = rivalAtCeiling(AI_GROWN_COLONY_SIZE);
    const home = full.colonies[0];
    if (home === undefined) throw new Error("no-colony");
    let state = full;
    for (let i = 0; i < 5; i++) state = addUnit(state, { kind: "colonist", owner: "ai1", position: home.position }).state;
    expect(idleColonists(state)).toBe(5);

    const result = runAiTurn(state);
    expect(idleColonists(result.state)).toBe(0);
    expect(result.state.units.filter((u) => u.owner === "ai1")).toHaveLength(AI_MAX_COLONIES * AI_GROWN_COLONY_SIZE);
  });

  it("com todas as colônias cheias, a IA guarda o ouro em vez de recrutar", () => {
    const rich = updatePlayer(rivalAtCeiling(AI_GROWN_COLONY_SIZE), "ai1", (p) => ({ ...p, gold: 5000 }));
    const result = runAiTurn(rich);
    expect(result.state.players.find((p) => p.id === "ai1")?.gold).toBeGreaterThanOrEqual(5000);
    expect(idleColonists(result.state)).toBe(0);
  });
});
