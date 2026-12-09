import { describe, expect, it } from "vitest";
import { foundColony } from "./colony.ts";
import { amountOf } from "./economy.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { sailHome, setRoute } from "./routes.ts";
import { stateFromRows } from "./testing.ts";
import { endTurn, isAwaitingOrders } from "./turn.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

// Terra a oeste (x 1–3), mar aberto a leste.
const ROWS = ["~~~~~~~~~~~", "~...~~~~~~~", "~...~~~~~~~", "~...~~~~~~~", "~~~~~~~~~~~"];

const twoColonies = (): { state: GameState; a: string; b: string } => {
  let state = stateFromRows(ROWS);
  const ids: string[] = [];
  for (const position of [{ x: 3, y: 1 }, { x: 3, y: 3 }]) {
    const founder = addUnit(state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position });
    const founded = foundColony(founder.state, founder.unitId);
    if (!founded.ok) throw new Error(founded.error);
    state = founded.state;
    ids.push(state.colonies.at(-1)?.id ?? "");
  }
  return { state, a: ids[0] ?? "", b: ids[1] ?? "" };
};

const run = (state: GameState, turns: number): GameState => {
  let current = state;
  for (let i = 0; i < turns; i++) current = endTurn(current);
  return current;
};

describe("rotas automáticas", () => {
  it("carroça leva madeira de uma colônia para a outra sozinha", () => {
    const { state, a, b } = twoColonies();
    const stocked: GameState = { ...state, colonies: state.colonies.map((c) => (c.id === a ? { ...c, storage: { lumber: 100 } } : c)) };
    const wagon = addUnit(stocked, { kind: "wagon", owner: HUMAN_PLAYER_ID, position: { x: 3, y: 1 } });
    const routed = setRoute(wagon.state, wagon.unitId, [
      { target: a, load: ["lumber"] },
      { target: b, load: [] }
    ]);
    if (!routed.ok) throw new Error(routed.error);
    const unit = findUnit(routed.state, wagon.unitId);
    if (unit === null) throw new Error("sem carroça");
    expect(isAwaitingOrders(unit)).toBe(false);
    const later = run(routed.state, 4);
    const delivered = amountOf(later.colonies.find((c) => c.id === b)?.storage ?? {}, "lumber");
    expect(delivered).toBeGreaterThanOrEqual(100);
  });

  it("navio leva peles para vender na Europa e volta", () => {
    const { state, a } = twoColonies();
    const stocked: GameState = {
      ...state,
      colonies: state.colonies.map((c) => (c.id === a ? { ...c, storage: { furs: 100 } } : c))
    };
    const ship = addUnit(stocked, { kind: "caravel", owner: HUMAN_PLAYER_ID, position: { x: 3, y: 1 } });
    const routed = setRoute(ship.state, ship.unitId, [
      { target: a, load: ["furs"] },
      { target: "europe", load: [] }
    ]);
    if (!routed.ok) throw new Error(routed.error);
    const goldBefore = routed.state.players[0]?.gold ?? 0;
    const later = run(routed.state, 8);
    expect(later.players[0]?.gold ?? 0).toBeGreaterThan(goldBefore);
  });

  it("carroça não vai à Europa e rota precisa de duas paradas", () => {
    const { state, a } = twoColonies();
    const wagon = addUnit(state, { kind: "wagon", owner: HUMAN_PLAYER_ID, position: { x: 3, y: 1 } });
    expect(setRoute(wagon.state, wagon.unitId, [{ target: a, load: [] }])).toEqual({ ok: false, error: "too-few-stops" });
    expect(
      setRoute(wagon.state, wagon.unitId, [
        { target: a, load: [] },
        { target: "europe", load: [] }
      ])
    ).toEqual({ ok: false, error: "bad-stop" });
  });
});

describe("voltar ao porto de origem", () => {
  it("o navio vai até o alto-mar e zarpa sozinho, de qualquer lugar", () => {
    const { state } = twoColonies();
    const ship = addUnit(state, { kind: "caravel", owner: HUMAN_PLAYER_ID, position: { x: 4, y: 2 } });
    const sent = sailHome(ship.state, ship.unitId);
    if (!sent.ok) throw new Error(sent.error);
    let current = sent.state;
    for (let i = 0; i < 3 && findUnit(current, ship.unitId)?.europe === null; i++) current = endTurn(current);
    expect(findUnit(current, ship.unitId)?.europe).not.toBe(null);
    expect(findUnit(current, ship.unitId)?.sailHome).toBe(false);
  });

  it("só navios voltam para casa", () => {
    const { state } = twoColonies();
    const wagon = addUnit(state, { kind: "wagon", owner: HUMAN_PLAYER_ID, position: { x: 3, y: 1 } });
    expect(sailHome(wagon.state, wagon.unitId)).toEqual({ ok: false, error: "not-a-ship" });
  });
});
