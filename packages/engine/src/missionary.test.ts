import { describe, expect, it } from "vitest";
import { foundColony, ordainMissionary, releaseMissionary } from "./colony.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { stateFromRows } from "./testing.ts";
import type { GameState, UnitOrigin } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

/** Colônia com capela e um colono parado nela, da origem pedida. */
const atChapel = (origin: UnitOrigin): { state: GameState; unitId: string } => {
  const founder = addUnit(stateFromRows(["~~~~~~", "~....~", "~....~", "~~~~~~"]), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  const visitor = addUnit(founded.state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 }, origin });
  return { state: visitor.state, unitId: visitor.unitId };
};

describe("missionário", () => {
  it("colono livre é ordenado na capela e pode voltar a ser colono", () => {
    const { state, unitId } = atChapel("free");
    const ordained = ordainMissionary(state, unitId);
    if (!ordained.ok) throw new Error(ordained.error);
    expect(findUnit(ordained.state, unitId)?.kind).toBe("missionary");
    const released = releaseMissionary(ordained.state, unitId);
    if (!released.ok) throw new Error(released.error);
    expect(findUnit(released.state, unitId)?.kind).toBe("colonist");
  });

  it("servos e condenados não são ordenados", () => {
    const { state, unitId } = atChapel("servant");
    expect(ordainMissionary(state, unitId)).toEqual({ ok: false, error: "cannot-ordain" });
  });
});
