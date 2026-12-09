import { describe, expect, it } from "vitest";
import { foundColony } from "./colony.ts";
import { buyColony, purchaseAsk, saleOffer, sellColony, swapColonies } from "./deals.ts";
import { declareWar } from "./diplomacy.ts";
import { stateFromRows, withRival } from "./testing.ts";
import type { GameState, PlayerId } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

const ROWS = ["....................", "....................", "....................", "...................."];

const stateOf = (result: { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: string }): GameState => {
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

const found = (state: GameState, owner: PlayerId, x: number): GameState => {
  const settler = addUnit({ ...state, currentPlayerId: owner }, { kind: "colonist", owner, position: { x, y: 1 } });
  return { ...stateOf(foundColony(settler.state, settler.unitId)), currentPlayerId: "p1" };
};

/** p1 com colônias em x=2 e x=12; IA com colônias em x=15 e x=18; os dois ricos. */
const setup = (): GameState => {
  let state = withRival(stateFromRows(ROWS));
  state = found(found(found(found(state, "p1", 2), "p1", 12), "ai1", 15), "ai1", 18);
  return { ...state, players: state.players.map((p) => ({ ...p, gold: 20000 })) };
};

const colonyAtX = (state: GameState, x: number): string => state.colonies.find((c) => c.position.x === x)?.id ?? "";

describe("troca e venda de colônias", () => {
  it("a rival paga mais por colônia perto das dela", () => {
    const state = setup();
    const near = saleOffer(state, colonyAtX(state, 12), "ai1");
    const far = saleOffer(state, colonyAtX(state, 2), "ai1");
    if (!("price" in near) || !("price" in far)) throw new Error("sem oferta");
    expect(near.price).toBeGreaterThan(far.price);
  });

  it("vender passa a colônia e quem trabalha nela, e o ouro muda de mãos", () => {
    const state = setup();
    const id = colonyAtX(state, 12);
    const worker = state.units.find((u) => u.work?.colonyId === id);
    const offer = saleOffer(state, id, "ai1");
    if (!("price" in offer)) throw new Error(offer.error);
    const sold = stateOf(sellColony(state, id, "ai1"));
    expect(sold.colonies.find((c) => c.id === id)?.owner).toBe("ai1");
    expect(findUnit(sold, worker?.id ?? "")?.owner).toBe("ai1");
    expect(sold.players.find((p) => p.id === "p1")?.gold).toBe(20000 + offer.price);
  });

  it("não vende a última colônia nem negocia em guerra", () => {
    const state = setup();
    const lonely = stateOf(sellColony(state, colonyAtX(state, 12), "ai1"));
    expect(sellColony(lonely, colonyAtX(lonely, 2), "ai1")).toEqual({ ok: false, error: "last-colony" });
    const war = stateOf(declareWar(state, "p1", "ai1"));
    expect(buyColony(war, colonyAtX(war, 15))).toEqual({ ok: false, error: "not-at-peace" });
  });

  it("comprar custa mais caro; a troca só sai se a rival ganhar", () => {
    const state = setup();
    const ask = purchaseAsk(state, colonyAtX(state, 15));
    if (!("price" in ask)) throw new Error(ask.error);
    const bought = stateOf(buyColony(state, colonyAtX(state, 15)));
    expect(bought.colonies.find((c) => c.position.x === 15)?.owner).toBe("p1");
    expect(bought.players.find((p) => p.id === "p1")?.gold).toBe(20000 - ask.price);
    // Colônias equivalentes: sem margem para a rival, ela recusa.
    expect(swapColonies(state, colonyAtX(state, 2), colonyAtX(state, 15))).toEqual({ ok: false, error: "not-interested" });
  });
});
