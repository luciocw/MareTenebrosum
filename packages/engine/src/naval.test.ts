import { describe, expect, it } from "vitest";
import { attack } from "./combat.ts";
import { declareWar } from "./diplomacy.ts";
import { foundColony } from "./colony.ts";
import { stateFromRows, withRival } from "./testing.ts";
import { endTurn } from "./turn.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit, replaceUnit } from "./units.ts";
import { REPAIR_TURNS } from "./naval.ts";

const ROWS = ["~~~~~~~~", "~~~~~~~~", "~~~~~~~~", "~..~~~~~", "~..~~~~~"];

/** Fragata do p1 ao lado de uma caravela carregada do p2; p1 com colônia costeira. */
const setup = (seed: number, war = true): { state: GameState; frigate: string; prey: string } => {
  let state = { ...withRival(stateFromRows(ROWS)), seed };
  const founder = addUnit(state, { kind: "colonist", owner: "p1", position: { x: 1, y: 3 } });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  state = founded.state;
  const frigate = addUnit(state, { kind: "frigate", owner: "p1", position: { x: 4, y: 1 } });
  const prey = addUnit(frigate.state, { kind: "caravel", owner: "ai1", position: { x: 5, y: 1 } });
  state = replaceUnit(prey.state, prey.unitId, (u) => ({ ...u, goods: { sugar: 80 } }));
  if (war) {
    const declared = declareWar(state, "p1", "ai1");
    if (!declared.ok) throw new Error(declared.error);
    state = declared.state;
  }
  return { state, frigate: frigate.unitId, prey: prey.unitId };
};

describe("combate naval", () => {
  it("só ataca em guerra", () => {
    const { state, frigate } = setup(1, false);
    expect(attack(state, frigate, { x: 5, y: 1 })).toEqual({ ok: false, error: "not-at-war" });
  });

  it("caravela mercante não ataca", () => {
    const { state } = setup(1);
    const merchant = addUnit(state, { kind: "caravel", owner: "p1", position: { x: 6, y: 2 } });
    expect(attack(merchant.state, merchant.unitId, { x: 5, y: 1 })).toEqual({ ok: false, error: "cannot-attack" });
  });

  it("o vencedor toma a carga; o perdedor afunda ou vai ao estaleiro", () => {
    let wins = 0;
    let losses = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { state, frigate, prey } = setup(seed);
      const result = attack(state, frigate, { x: 5, y: 1 });
      if (!result.ok) throw new Error(result.error);
      const naval = result.outcome.naval;
      if (naval === undefined) throw new Error("sem resultado naval");
      if (result.outcome.kind === "won") {
        wins++;
        expect(findUnit(result.state, frigate)?.goods.sugar).toBe(80);
        expect(naval.plunder).toBe(80);
        // A caravela da IA não tem colônia: afunda sempre.
        expect(findUnit(result.state, prey)).toBeNull();
      } else {
        losses++;
        const beaten = findUnit(result.state, frigate);
        if (naval.sunk) expect(beaten).toBeNull();
        else {
          expect(beaten?.repair).toBe(REPAIR_TURNS);
          expect(beaten?.position).toEqual({ x: 1, y: 3 });
        }
      }
    }
    expect(wins).toBeGreaterThan(losses);
  });

  it("navio avariado fica parado até terminar o reparo", () => {
    const { state, frigate } = setup(1);
    let current = replaceUnit(state, frigate, (u) => ({ ...u, repair: 2, movesLeft: 0 }));
    current = endTurn(current);
    expect(findUnit(current, frigate)?.movesLeft).toBe(0);
    current = endTurn(current);
    current = endTurn(current);
    expect(findUnit(current, frigate)?.repair).toBe(0);
    expect(findUnit(current, frigate)?.movesLeft).toBeGreaterThan(0);
  });
});
