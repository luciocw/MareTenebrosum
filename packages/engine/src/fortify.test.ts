import { describe, expect, it } from "vitest";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { moveUnit } from "./movement.ts";
import { stateFromRows } from "./testing.ts";
import { fortifyUnit, idleUnits, nextUnitToMove, unfortifyUnit } from "./turn.ts";
import { addUnit, findUnit } from "./units.ts";

const base = () => {
  const state = stateFromRows(["~~~~~~", "~....~", "~....~", "~~~~~~"]);
  const soldier = addUnit(state, { kind: "soldier", owner: HUMAN_PLAYER_ID, position: { x: 1, y: 1 } });
  const ship = addUnit(soldier.state, { kind: "caravel", owner: HUMAN_PLAYER_ID, position: { x: 0, y: 0 } });
  return { state: ship.state, soldierId: soldier.unitId, shipId: ship.unitId };
};

describe("fortificação", () => {
  it("a unidade fortificada sai da fila de ordens e volta ao ser desfortificada", () => {
    const { state, soldierId, shipId } = base();
    expect(idleUnits(state).map((u) => u.id)).toEqual([soldierId, shipId]);
    const passenger = addUnit(state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 0, y: 0 }, carriedBy: shipId });
    expect(idleUnits(passenger.state).map((u) => u.id)).toEqual([soldierId, shipId]);
    const fortified = fortifyUnit(state, soldierId);
    if (!fortified.ok) throw new Error(fortified.error);
    expect(findUnit(fortified.state, soldierId)?.fortified).toBe(true);
    expect(nextUnitToMove(fortified.state, null)?.id).toBe(shipId);
    expect(idleUnits(fortified.state).map((u) => u.id)).toEqual([shipId]);

    const released = unfortifyUnit(fortified.state, soldierId);
    if (!released.ok) throw new Error(released.error);
    expect(findUnit(released.state, soldierId)?.fortified).toBe(false);
    expect(findUnit(released.state, soldierId)?.movesLeft).toBeGreaterThan(0);
  });

  it("mover a unidade desfaz a fortificação", () => {
    const { state, soldierId } = base();
    const fortified = fortifyUnit(state, soldierId);
    if (!fortified.ok) throw new Error(fortified.error);
    const released = unfortifyUnit(fortified.state, soldierId);
    if (!released.ok) throw new Error(released.error);
    const refortified = fortifyUnit(released.state, soldierId);
    if (!refortified.ok) throw new Error(refortified.error);
    const withMoves = { ...refortified.state, units: refortified.state.units.map((u) => (u.id === soldierId ? { ...u, movesLeft: 3 } : u)) };
    const moved = moveUnit(withMoves, soldierId, { x: 2, y: 1 });
    if (!moved.ok) throw new Error(moved.error);
    expect(findUnit(moved.state, soldierId)?.fortified).toBe(false);
  });

  it("navios não se fortificam", () => {
    const { state, shipId } = base();
    expect(fortifyUnit(state, shipId)).toEqual({ ok: false, error: "is-ship" });
  });
});
