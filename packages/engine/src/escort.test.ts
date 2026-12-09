import { describe, expect, it } from "vitest";
import { attack } from "./combat.ts";
import { foundColony } from "./colony.ts";
import { declareWar, rivalBid } from "./diplomacy.ts";
import { startEscort } from "./escort.ts";
import { stateFromRows, withRival } from "./testing.ts";
import { endTurn } from "./turn.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

const ROWS = ["~~~~~~~~~~", "~~~~~~~~~~", "~~~~~~~~~~", "~~~~~~~~~~"];

const stateOf = (result: { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: string }): GameState => {
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

describe("escolta", () => {
  it("a fragata acompanha o navio escoltado e não pede ordens", () => {
    const base = withRival(stateFromRows(ROWS));
    const merchant = addUnit(base, { kind: "caravel", owner: "p1", position: { x: 8, y: 2 } });
    const frigate = addUnit(merchant.state, { kind: "frigate", owner: "p1", position: { x: 1, y: 1 } });
    const escorted = stateOf(startEscort(frigate.state, frigate.unitId, merchant.unitId));
    expect(findUnit(escorted, frigate.unitId)?.escort).toBe(merchant.unitId);
    const later = endTurn(endTurn(escorted));
    expect(findUnit(later, frigate.unitId)?.position).toEqual({ x: 8, y: 2 });
    expect(startEscort(later, merchant.unitId, frigate.unitId)).toEqual({ ok: false, error: "not-a-warship" });
  });

  it("parada junto do escoltado, a fragata é quem defende", () => {
    const base = withRival(stateFromRows(ROWS));
    const merchant = addUnit(base, { kind: "caravel", owner: "p1", position: { x: 4, y: 2 } });
    const frigate = addUnit(merchant.state, { kind: "frigate", owner: "p1", position: { x: 4, y: 2 } });
    const enemy = addUnit({ ...frigate.state, currentPlayerId: "ai1" }, { kind: "frigate", owner: "ai1", position: { x: 5, y: 2 } });
    const war = stateOf(declareWar(enemy.state, "ai1", "p1"));
    const fought = attack(war, enemy.unitId, { x: 4, y: 2 });
    if (!fought.ok) throw new Error(fought.error);
    expect(fought.outcome.defender).toBe("frigate");
  });
});

describe("preço por porto", () => {
  it("colônias rivais diferentes pagam preços diferentes pelo mesmo bem", () => {
    const land = ["..........", "..........", "..........", ".........."];
    let state = withRival(stateFromRows(land));
    for (const x of [1, 4, 7]) {
      const settler = addUnit({ ...state, currentPlayerId: "ai1" }, { kind: "colonist", owner: "ai1", position: { x, y: 1 } });
      state = { ...stateOf(foundColony(settler.state, settler.unitId)), currentPlayerId: "p1" };
    }
    const prices = state.colonies.map((c) => rivalBid(state, c, "tobacco", "p1"));
    expect(new Set(prices).size).toBeGreaterThan(1);
  });
});
