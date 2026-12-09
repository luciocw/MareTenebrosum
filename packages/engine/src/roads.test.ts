import { describe, expect, it } from "vitest";
import { turnAgenda } from "./agenda.ts";
import { foundColony } from "./colony.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { tileIndex } from "./map.ts";
import { idlePioneer, roadTargets, startRoadRoute, unlinkedColonies } from "./roads.ts";
import { endTurn, isAwaitingOrders } from "./turn.ts";
import { stateFromRows } from "./testing.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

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

/** Pioneiro com ferramentas de sobra, na primeira colônia. */
const withPioneer = (state: GameState, tools: number): { state: GameState; unitId: string } => {
  const added = addUnit(state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 1, y: 1 } });
  return {
    state: { ...added.state, units: added.state.units.map((u) => (u.id === added.unitId ? { ...u, goods: { tools } } : u)) },
    unitId: added.unitId
  };
};

const unitOf = (state: GameState, unitId: string) => {
  const unit = findUnit(state, unitId);
  if (unit === null) throw new Error("sem unidade");
  return unit;
};

describe("pioneiro com rota de estrada", () => {
  it("abre a estrada sozinho, casa por casa, até a outra colônia — e avisa ao terminar", () => {
    const base = twoColonies(LAND);
    const { state, unitId } = withPioneer(base, 100);
    const target = state.colonies.find((c) => c.position.x === 6);
    if (target === undefined) throw new Error("sem colônia");
    expect(roadTargets(state, unitOf(state, unitId)).map((c) => c.id)).toEqual([target.id]);

    const started = startRoadRoute(state, unitId, target.id);
    if (!started.ok) throw new Error(started.error);
    expect(isAwaitingOrders(unitOf(started.state, unitId))).toBe(false);

    let current = started.state;
    let done = false;
    for (let turn = 0; turn < 30 && !done; turn++) {
      current = endTurn(current);
      done = current.reports.some((e) => e.kind === "roadRouteDone" && e.unitId === unitId);
    }
    expect(done).toBe(true);
    expect(unlinkedColonies(current, HUMAN_PLAYER_ID)).toBeNull();
    expect(findUnit(current, unitId)?.roadTo).toBeNull();
  });

  it("sem ferramentas no meio do caminho, para e avisa", () => {
    const base = twoColonies(LAND);
    const { state, unitId } = withPioneer(base, 40);
    const target = state.colonies.find((c) => c.position.x === 6);
    if (target === undefined) throw new Error("sem colônia");
    const started = startRoadRoute(state, unitId, target.id);
    if (!started.ok) throw new Error(started.error);
    let current = started.state;
    let stopped = false;
    for (let turn = 0; turn < 30 && !stopped; turn++) {
      current = endTurn(current);
      stopped = current.reports.some((e) => e.kind === "roadRouteStopped" && e.reason === "no-tools");
    }
    expect(stopped).toBe(true);
    expect(current.roads.length).toBe(2);
  });

  it("já ligadas por estrada, não aceita a rota", () => {
    const base = twoColonies(LAND);
    const linked: GameState = { ...base, roads: [2, 3, 4, 5].map((x) => tileIndex(base.map, { x, y: 1 })) };
    const { state, unitId } = withPioneer(linked, 100);
    const target = state.colonies.find((c) => c.position.x === 6);
    expect(startRoadRoute(state, unitId, target?.id ?? "").ok).toBe(false);
  });
});
