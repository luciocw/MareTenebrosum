import { describe, expect, it } from "vitest";
import { startExploring } from "./explore.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { stateFromRows } from "./testing.ts";
import { endTurn, isAwaitingOrders } from "./turn.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

const ROWS = ["~~~~~~~~~~~~~~", "~............~", "~............~", "~............~", "~~~~~~~~~~~~~~"];

/** Mapa onde só o canto oeste foi visto. */
const halfKnown = (): GameState => {
  const base = stateFromRows(ROWS);
  const width = base.map.width;
  return {
    ...base,
    players: base.players.map((p) => ({ ...p, explored: p.explored.map((_, i) => ((i % width) <= 3 ? 1 : 0)) }))
  };
};

const knownTiles = (state: GameState): number => state.players[0]?.explored.reduce((sum, seen) => sum + seen, 0) ?? 0;

describe("exploração automática", () => {
  it("a unidade sai sozinha revelando o mapa e para quando não há mais nada", () => {
    const scout = addUnit(halfKnown(), { kind: "scout", owner: HUMAN_PLAYER_ID, position: { x: 1, y: 2 } });
    const started = startExploring(scout.state, scout.unitId);
    if (!started.ok) throw new Error(started.error);
    const unit = findUnit(started.state, scout.unitId);
    if (unit === null) throw new Error("sem unidade");
    expect(unit.exploring).toBe(true);
    expect(isAwaitingOrders(unit)).toBe(false);

    const before = knownTiles(scout.state);
    let current = started.state;
    let done = false;
    for (let turn = 0; turn < 20 && !done; turn++) {
      current = endTurn(current);
      done = current.reports.some((e) => e.kind === "explorationDone");
    }
    expect(knownTiles(current)).toBeGreaterThan(before);
    expect(done).toBe(true);
    expect(findUnit(current, scout.unitId)?.exploring).toBe(false);
  });

  it("sem nada a descobrir, avisa na hora", () => {
    const scout = addUnit(stateFromRows(ROWS), { kind: "scout", owner: HUMAN_PLAYER_ID, position: { x: 1, y: 2 } });
    expect(startExploring(scout.state, scout.unitId)).toEqual({ ok: false, error: "nothing-to-explore" });
  });
});
