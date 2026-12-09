import { describe, expect, it } from "vitest";
import { foundColony } from "./colony.ts";
import { answerCrownRequest, CROWN_FAIL_TAX, CROWN_REFUSE_TAX, CROWN_TURNS, runCrownRequests } from "./crown.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { stateFromRows } from "./testing.ts";
import type { CrownRequest, GameState } from "./types.ts";
import { addUnit } from "./units.ts";

const ROWS = ["........", "........", "........", "........"];

const stateOf = (result: { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: string }): GameState => {
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

const withColony = (): GameState => {
  const settler = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 1, y: 1 } });
  return { ...stateOf(foundColony(settler.state, settler.unitId)), turn: 30 };
};

const request = (overrides: Partial<CrownRequest>): CrownRequest => ({
  kind: "found",
  good: null,
  target: 1,
  baseline: 1,
  progress: 0,
  due: 40,
  rewardGold: 300,
  rewardTax: 0,
  accepted: true,
  ...overrides
});

const withRequest = (state: GameState, r: CrownRequest): GameState => ({
  ...state,
  players: state.players.map((p) => (p.id === HUMAN_PLAYER_ID ? { ...p, crownRequest: r, taxRate: 10 } : p))
});

describe("pedidos da Coroa", () => {
  it("surge um pedido de vez em quando, esperando resposta", () => {
    let state = withColony();
    let found = false;
    for (let turn = 30; turn < 200 && !found; turn++) {
      state = runCrownRequests({ ...state, turn }, HUMAN_PLAYER_ID).state;
      found = state.players[0]?.crownRequest !== null;
    }
    expect(found).toBe(true);
    expect(state.players[0]?.crownRequest?.accepted).toBe(false);
  });

  it("cumprido, paga a recompensa; vencido, sobe o imposto", () => {
    const base = withColony();
    const settler = addUnit(withRequest(base, request({})), { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 5, y: 2 } });
    const done = runCrownRequests(stateOf(foundColony(settler.state, settler.unitId)), HUMAN_PLAYER_ID);
    expect(done.events[0]?.kind).toBe("crownRequestDone");
    expect(done.state.players[0]?.gold).toBe((base.players[0]?.gold ?? 0) + 300);
    expect(done.state.players[0]?.crownRequest).toBeNull();

    const late = runCrownRequests({ ...withRequest(base, request({ due: 20 })) }, HUMAN_PLAYER_ID);
    expect(late.events[0]?.kind).toBe("crownRequestFailed");
    expect(late.state.players[0]?.taxRate).toBe(10 + CROWN_FAIL_TAX);
  });

  it("aceitar marca o prazo; recusar custa imposto", () => {
    const base = withRequest(withColony(), request({ accepted: false }));
    const accepted = stateOf(answerCrownRequest(base, HUMAN_PLAYER_ID, true));
    expect(accepted.players[0]?.crownRequest?.due).toBe(base.turn + CROWN_TURNS);
    const refused = stateOf(answerCrownRequest(base, HUMAN_PLAYER_ID, false));
    expect(refused.players[0]?.crownRequest).toBeNull();
    expect(refused.players[0]?.taxRate).toBe(10 + CROWN_REFUSE_TAX);
  });
});
