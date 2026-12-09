import { describe, expect, it } from "vitest";
import { foundColony } from "./colony.ts";
import { drawEvent, EVENT_CARDS, EVENT_CHOICES, EVENT_COST, EVENT_GAP, resolveEvent } from "./events.ts";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { stateFromRows, withRival } from "./testing.ts";
import type { EventCardId, GameState, PendingEvent } from "./types.ts";
import { addUnit } from "./units.ts";

const ROWS = ["~~~~~~~~~~", "~...^....~", "~........~", "~~~~~~~~~~"];

const stateOf = (result: { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: string }): GameState => {
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

/** Colônia costeira com 3 colonos, navio carregado no mar e uma rival com colônia. */
const setup = (): GameState => {
  let state = withRival(stateFromRows(ROWS));
  const founder = addUnit(state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 2, y: 1 } });
  state = stateOf(foundColony(founder.state, founder.unitId));
  const rival = addUnit({ ...state, currentPlayerId: "ai1" }, { kind: "colonist", owner: "ai1", position: { x: 7, y: 2 } });
  state = { ...stateOf(foundColony(rival.state, rival.unitId)), currentPlayerId: HUMAN_PLAYER_ID };
  const ship = addUnit(state, { kind: "caravel", owner: HUMAN_PLAYER_ID, position: { x: 4, y: 3 } });
  return {
    ...ship.state,
    turn: 20,
    units: ship.state.units.map((u) => (u.id === ship.unitId ? { ...u, goods: { sugar: 80 } } : u)),
    players: ship.state.players.map((p) => ({ ...p, gold: 5000 }))
  };
};

const withCard = (state: GameState, card: EventCardId): GameState => {
  const pending: PendingEvent = {
    card,
    colonyId: state.colonies.find((c) => c.owner === HUMAN_PLAYER_ID)?.id ?? null,
    unitId: state.units.find((u) => u.kind === "caravel")?.id ?? null,
    otherId: card === "deserter" ? "ai1" : null
  };
  return { ...state, players: state.players.map((p) => (p.id === HUMAN_PLAYER_ID ? { ...p, pendingEvent: pending } : p)) };
};

describe("cartas de evento", () => {
  it("sai uma carta depois de alguns turnos, e só uma por vez", () => {
    let state = setup();
    let drawn: GameState | null = null;
    for (let turn = 20; turn < 120 && drawn === null; turn++) {
      const next = drawEvent({ ...state, turn }, HUMAN_PLAYER_ID);
      if (next.players[0]?.pendingEvent !== null) drawn = next;
      state = { ...state, turn };
    }
    if (drawn === null) throw new Error("nenhuma carta");
    expect(drawEvent({ ...drawn, turn: drawn.turn + EVENT_GAP * 3 }, HUMAN_PLAYER_ID)).toEqual({ ...drawn, turn: drawn.turn + EVENT_GAP * 3 });
  });

  it("toda escolha de toda carta se resolve e limpa a carta; o custo sai do ouro", () => {
    const base = setup();
    for (const card of EVENT_CARDS) {
      for (let choice = 0; choice < EVENT_CHOICES[card]; choice++) {
        const result = resolveEvent(withCard(base, card), HUMAN_PLAYER_ID, choice);
        if (!result.ok) throw new Error(`${card}.${choice}: ${result.error}`);
        expect(result.state.players[0]?.pendingEvent).toBeNull();
        const cost = EVENT_COST[`${card}.${choice}`] ?? 0;
        if (card !== "merchant" && card !== "silver") expect(result.state.players[0]?.gold).toBe(5000 - cost);
      }
      expect(resolveEvent(withCard(base, card), HUMAN_PLAYER_ID, 9)).toEqual({ ok: false, error: "bad-choice" });
    }
  });

  it("sem ouro, a escolha cara não passa", () => {
    const poor: GameState = { ...withCard(setup(), "fever"), players: withCard(setup(), "fever").players.map((p) => ({ ...p, gold: 10 })) };
    expect(resolveEvent(poor, HUMAN_PLAYER_ID, 0)).toEqual({ ok: false, error: "not-enough-gold" });
  });
});
