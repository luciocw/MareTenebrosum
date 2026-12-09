import { describe, expect, it } from "vitest";
import { foundColony } from "../colony.ts";
import { colonyAssault } from "../combat.ts";
import { declareWar, initialDiplomacy } from "../diplomacy.ts";
import { newPlayer } from "../europe.ts";
import { stateFromRows } from "../testing.ts";
import type { GameState, Position } from "../types.ts";
import { addUnit, findUnit } from "../units.ts";
import { assaultPreview, launchAssault } from "./assault.ts";

const COLONY: Position = { x: 4, y: 4 };

/** Colônia da IA com um soldado; p1 tem soldados vizinhos (e um batedor, se pedido). */
const setup = (soldiers: number, scout = false): { state: GameState; ids: string[]; colonyId: string } => {
  const base = stateFromRows(Array.from({ length: 9 }, () => "........."));
  const explored = base.players[0]?.explored ?? [];
  const two: GameState = {
    ...base,
    players: [...base.players, newPlayer("ai1", { nation: "england", explored }, true)],
    diplomacy: initialDiplomacy(["p1", "ai1"])
  };
  const war = declareWar(two, "p1", "ai1");
  if (!war.ok) throw new Error(war.error);
  const founder = addUnit({ ...war.state, currentPlayerId: "ai1" }, { kind: "colonist", owner: "ai1", position: COLONY });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  let state = addUnit(founded.state, { kind: "soldier", owner: "ai1", position: COLONY }).state;
  state = { ...state, currentPlayerId: "p1" };
  const ids: string[] = [];
  for (let i = 0; i < soldiers; i++) {
    const added = addUnit(state, { kind: "soldier", owner: "p1", position: { x: 3 + i, y: 3 } });
    state = added.state;
    ids.push(added.unitId);
  }
  if (scout) state = addUnit(state, { kind: "scout", owner: "p1", position: { x: 2, y: 2 } }).state;
  return { state, ids, colonyId: state.colonies[0]?.id ?? "" };
};

describe("ataque planejado", () => {
  it("só vira batalha com 3 ou mais unidades; mostra quem pode ir junto", () => {
    const small = setup(1);
    expect(assaultPreview(small.state, small.ids[0] ?? "", COLONY)).toBeNull();
    const big = setup(3);
    const preview = assaultPreview(big.state, big.ids[1] ?? "", COLONY);
    expect(preview?.candidates.map((u) => u.id)).toEqual([big.ids[1], big.ids[0], big.ids[2]]);
  });

  it("a defesa da IA só aparece com um batedor por perto", () => {
    const blind = setup(3);
    expect(assaultPreview(blind.state, blind.ids[0] ?? "", COLONY)?.defense).toBeNull();
    const seen = setup(3, true);
    expect(assaultPreview(seen.state, seen.ids[0] ?? "", COLONY)?.defense?.length).toBeGreaterThan(0);
  });

  it("usa as entradas e ondas escolhidas, e só quem foi escolhido gasta o turno", () => {
    const { state, ids, colonyId } = setup(3);
    const [first, second, third] = ids;
    if (first === undefined || second === undefined || third === undefined) throw new Error("faltam soldados");
    const result = launchAssault(state, [first, second], colonyId, [
      { unitId: first, entry: 0, wave: 0 },
      { unitId: second, entry: 2, wave: 1 }
    ]);
    if (!result.ok || result.record === null) throw new Error("sem batalha");
    expect(result.record.placement.attack).toEqual([
      { id: "a1", entry: 0, wave: 0 },
      { id: "a2", entry: 2, wave: 1 }
    ]);
    expect(findUnit(result.state, first)?.movesLeft).toBe(0);
    expect(findUnit(result.state, third)?.movesLeft).toBeGreaterThan(0);
  });

  it("recusa soldado longe da colônia ou sem movimento", () => {
    const { state, ids, colonyId } = setup(3);
    const far = addUnit(state, { kind: "soldier", owner: "p1", position: { x: 0, y: 0 } });
    expect(launchAssault(far.state, [far.unitId], colonyId, null)).toEqual({ ok: false, error: "not-adjacent" });
    const tired = { ...state, units: state.units.map((u) => (u.id === ids[0] ? { ...u, movesLeft: 0 } : u)) };
    expect(launchAssault(tired, [ids[0] ?? ""], colonyId, null)).toEqual({ ok: false, error: "no-moves-left" });
  });

  it("devolve o resultado no formato do ataque comum", () => {
    const { state, ids, colonyId } = setup(3);
    const result = colonyAssault(state, ids, colonyId, null);
    if (!result.ok) throw new Error(result.error);
    expect(result.outcome.battle).toBeDefined();
    expect(result.outcome.kind === "won" ? result.state.colonies[0]?.owner : "ai1").toBe(result.outcome.kind === "won" ? "p1" : "ai1");
  });
});
