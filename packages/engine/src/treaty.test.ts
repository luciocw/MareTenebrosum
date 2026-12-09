import { describe, expect, it } from "vitest";
import { foundColony } from "./colony.ts";
import { proposeTreaty, relationOf, renounceTreaty, TREATY_BREACH, treatyPartnerAt } from "./diplomacy.ts";
import { stateFromRows, withRival } from "./testing.ts";
import type { GameState } from "./types.ts";
import { addUnit } from "./units.ts";

const ROWS = ["..........", "..........", "..........", ".........."];

/** Rival com colônia no canto oeste; p1 em paz. */
const setup = (): GameState => {
  const base = withRival(stateFromRows(ROWS));
  const founder = addUnit({ ...base, currentPlayerId: "ai1" }, { kind: "colonist", owner: "ai1", position: { x: 1, y: 1 } });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  return { ...founded.state, currentPlayerId: "p1" };
};

const stateOf = (result: { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: string }): GameState => {
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

describe("tratados de fronteira", () => {
  it("assinar reduz a tensão e cria a zona proibida", () => {
    const state = setup();
    const signed = stateOf(proposeTreaty(state, "p1", "ai1"));
    expect(relationOf(signed, "p1", "ai1")?.treaty).toBe(state.turn);
    expect((relationOf(signed, "p1", "ai1")?.tension ?? 0)).toBeLessThan(relationOf(state, "p1", "ai1")?.tension ?? 0);
    expect(treatyPartnerAt(signed, "p1", { x: 3, y: 2 })).toBe("ai1");
    expect(treatyPartnerAt(signed, "p1", { x: 8, y: 2 })).toBeNull();
    expect(proposeTreaty(signed, "p1", "ai1")).toEqual({ ok: false, error: "has-treaty" });
  });

  it("fundar dentro da zona quebra o tratado e a tensão dispara", () => {
    const signed = stateOf(proposeTreaty(setup(), "p1", "ai1"));
    const before = relationOf(signed, "p1", "ai1")?.tension ?? 0;
    const settler = addUnit(signed, { kind: "colonist", owner: "p1", position: { x: 4, y: 2 } });
    const founded = stateOf(foundColony(settler.state, settler.unitId));
    expect(relationOf(founded, "p1", "ai1")?.treaty).toBeNull();
    expect(relationOf(founded, "p1", "ai1")?.tension).toBe(Math.min(100, before + TREATY_BREACH));
  });

  it("rompe-se formalmente com menos estrago; com tensão alta a rival recusa", () => {
    const signed = stateOf(proposeTreaty(setup(), "p1", "ai1"));
    const renounced = stateOf(renounceTreaty(signed, "p1", "ai1"));
    expect(relationOf(renounced, "p1", "ai1")?.treaty).toBeNull();
    const tense: GameState = { ...renounced, diplomacy: renounced.diplomacy.map((r) => ({ ...r, tension: 60 })) };
    expect(proposeTreaty(tense, "p1", "ai1")).toEqual({ ok: false, error: "refused" });
  });
});
