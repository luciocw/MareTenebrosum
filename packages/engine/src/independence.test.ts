import { describe, expect, it } from "vitest";
import { assignWork, foundColony, replaceColony, type ColonyResult } from "./colony.ts";
import { BELLS_PER_REBEL, withLevel } from "./economy.ts";
import { sellGoods, updatePlayer } from "./europe.ts";
import { fatherCost } from "./fathers.ts";
import {
  checkOutcome,
  chooseFather,
  CROWN_ID,
  ROYAL_GRACE_TURNS,
  declareIndependence,
  END_YEAR,
  nationRebelPercent,
  progressFathers,
  rebelPercent,
  runRoyalForces,
  warReadiness,
  AUTONOMY_SCORE,
  AUTONOMY_WAR_TURNS,
  autonomyTerms,
  negotiateAutonomy,
  petitionSelfRule,
  petitionTerms,
  royalForceSize,
  score,
  type IndependenceResult
} from "./independence.ts";
import { colonyBells, colonyProduction } from "./production.ts";
import { deserializeGame, serializeGame } from "./save.ts";
import { stateFromRows } from "./testing.ts";
import { endTurn } from "./turn.ts";
import type { GameState } from "./types.ts";
import { addUnit, maxMoves } from "./units.ts";

const ROWS = ["........", "........", "........", "........", "........"];

const ok = (result: ColonyResult | IndependenceResult): GameState => {
  if (!result.ok) throw new Error(`esperava sucesso: ${result.error}`);
  return result.state;
};

/** Colônia em (2,2) com o fundador trabalhando. */
const withColony = () => {
  const founder = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: "p1", position: { x: 2, y: 2 } });
  const state = ok(foundColony(founder.state, founder.unitId));
  const colony = state.colonies[0];
  if (colony === undefined) throw new Error("sem colônia");
  return { state, colonyId: colony.id, founderId: founder.unitId };
};

const player = (state: GameState) => {
  const p = state.players.find((x) => x.id === "p1");
  if (p === undefined) throw new Error("sem jogador");
  return p;
};

describe("sinos e rebeldia", () => {
  it("o paço toca um sino; estadistas tocam mais; a gráfica amplia", () => {
    const { state, colonyId } = withColony();
    const colony = state.colonies[0];
    if (colony === undefined) throw new Error();
    expect(colonyBells(state, colony, 1)).toBe(1);

    const statesman = addUnit(state, { kind: "colonist", owner: "p1", position: { x: 2, y: 2 } });
    const working = ok(assignWork(statesman.state, statesman.unitId, colonyId, { kind: "building", building: "townHall" }));
    const live = working.colonies[0];
    if (live === undefined) throw new Error();
    expect(colonyProduction(working, live).bells).toBe(1 + 3);

    const pressed = replaceColony(working, colonyId, (c) => ({ ...c, buildings: withLevel(c.buildings, "printingPress", 1) }));
    const withPress = pressed.colonies[0];
    if (withPress === undefined) throw new Error();
    expect(colonyBells(pressed, withPress, 2)).toBe(Math.floor(4 * 1.5));
  });

  it("sinos acumulados viram rebeldes", () => {
    const { state, colonyId } = withColony();
    const half = replaceColony(state, colonyId, (c) => ({ ...c, liberty: BELLS_PER_REBEL / 2 }));
    const colony = half.colonies[0];
    if (colony === undefined) throw new Error();
    expect(rebelPercent(half, colony)).toBe(50);
    expect(nationRebelPercent(half, "p1")).toBe(50);
    const turned = endTurn(state);
    expect(turned.colonies[0]?.liberty).toBe(1);
  });
});

describe("conselho de personagens", () => {
  it("escolhido entre os candidatos, entra quando os sinos bastam e dá o bônus", () => {
    const { state } = withColony();
    const drawn = progressFathers(state, "p1", 0).state;
    const candidates = player(drawn).fatherCandidates;
    expect(candidates).toHaveLength(3);
    const first = candidates[0];
    if (first === undefined) throw new Error();
    const chosen = ok(chooseFather(drawn, first));
    const joined = progressFathers(chosen, "p1", fatherCost(0));
    expect(player(joined.state).fathers).toEqual([first]);
    expect(joined.events).toEqual([{ kind: "fatherJoined", father: first }]);
    expect(player(joined.state).fatherCandidates).not.toContain(first);
  });

  it("Fernão Dias: marchas mais longas em terra", () => {
    const { state } = withColony();
    const walker = addUnit(state, { kind: "scout", owner: "p1", position: { x: 0, y: 0 } });
    const walkerUnit = walker.state.units.find((u) => u.id === walker.unitId);
    if (walkerUnit === undefined) throw new Error();
    const base = maxMoves(walker.state, walkerUnit);
    const withFather = updatePlayer(walker.state, "p1", (p) => ({ ...p, fathers: ["fernaoDias"] }));
    const unit = withFather.units.find((u) => u.id === walker.unitId);
    if (unit === undefined) throw new Error();
    expect(maxMoves(withFather, unit)).toBe(base + 3);
  });
});

describe("independência", () => {
  it("só se declara com 50% de rebeldes", () => {
    const { state } = withColony();
    expect(declareIndependence(state)).toEqual({ ok: false, error: "not-enough-rebels" });
  });

  const declared = () => {
    const { state, colonyId } = withColony();
    const rebels = replaceColony(state, colonyId, (c) => ({ ...c, liberty: BELLS_PER_REBEL }));
    return { state: ok(declareIndependence(rebels)), colonyId };
  };

  it("declarar cria a Coroa em guerra, zera o imposto e fecha a Europa", () => {
    const { state } = declared();
    expect(player(state).independence).toBe("declared");
    expect(player(state).refRemaining).toBeGreaterThan(0);
    expect(state.players.some((p) => p.id === CROWN_ID && p.crown)).toBe(true);
    expect(state.diplomacy).toContainEqual(expect.objectContaining({ b: CROWN_ID, stance: "war" }));
    const ship = addUnit(state, { kind: "caravel", owner: "p1", position: { x: 0, y: 0 } });
    expect(sellGoods(ship.state, ship.unitId, "furs", 1)).toEqual({ ok: false, error: "independent" });
    expect(declareIndependence(state)).toEqual({ ok: false, error: "already-declared" });
  });

  it("o Rei espera alguns turnos, desembarca ao lado da colônia e só marcha no turno seguinte", () => {
    const { state } = declared();
    const early = runRoyalForces(state, "p1");
    expect(early.events).toEqual([]);
    const later = { ...state, turn: state.turn + ROYAL_GRACE_TURNS };
    const result = runRoyalForces(later, "p1");
    expect(result.events).toEqual([{ kind: "royalLanding", count: 3 }]);
    expect(result.state.units.filter((u) => u.owner === CROWN_ID).length).toBe(3);
    expect(result.state.currentPlayerId).toBe("p1");
  });

  it("vitória quando a força real se esgota; derrota sem colônias; fim do tempo", () => {
    const { state, colonyId } = declared();
    const exhausted = updatePlayer(state, "p1", (p) => ({ ...p, refRemaining: 0 }));
    expect(checkOutcome(exhausted, "p1")).toBe("won");
    const captured = replaceColony(state, colonyId, (c) => ({ ...c, owner: CROWN_ID }));
    expect(checkOutcome(captured, "p1")).toBe("lost");
    const { state: calm } = withColony();
    expect(checkOutcome({ ...calm, year: END_YEAR }, "p1")).toBe("timeUp");
  });

  it("guerra de independência roda turno a turno e salva", () => {
    let { state } = declared();
    for (let i = 0; i < 10; i++) state = endTurn(state);
    expect(state.outcome === null || ["won", "lost"].includes(state.outcome)).toBe(true);
    expect(deserializeGame(serializeGame(state)).ok).toBe(true);
  });
});

describe("autonomia negociada", () => {
  const atWar = () => {
    const { state, colonyId } = withColony();
    const rebels = replaceColony(state, colonyId, (c) => ({ ...c, liberty: BELLS_PER_REBEL }));
    return { state: ok(declareIndependence(rebels)), colonyId };
  };

  it("o Rei não negocia antes da guerra nem no começo dela", () => {
    expect(autonomyTerms(withColony().state, "p1").available).toBe(false);
    const { state } = atWar();
    expect(autonomyTerms(state, "p1")).toEqual({ available: false, turnsLeft: AUTONOMY_WAR_TURNS, holding: true });
    expect(negotiateAutonomy(state)).toEqual({ ok: false, error: "king-refuses" });
  });

  it("depois de resistir, o acordo encerra a partida com vitória parcial", () => {
    const { state } = atWar();
    const later = { ...state, turn: state.turn + AUTONOMY_WAR_TURNS };
    expect(autonomyTerms(later, "p1").available).toBe(true);
    const signed = negotiateAutonomy(later);
    if (!signed.ok) throw new Error("esperava o acordo");
    expect(signed.state.outcome).toBe("autonomy");
    expect(score(signed.state, "p1") - score(later, "p1")).toBe(AUTONOMY_SCORE);
    expect(deserializeGame(serializeGame(signed.state)).ok).toBe(true);
  });

  it("o Rei recusa se já retomou tantas colônias quanto as que restam ao jogador", () => {
    const { state } = atWar();
    const second = addUnit(state, { kind: "colonist", owner: "p1", position: { x: 5, y: 2 } });
    const two = ok(foundColony(second.state, second.unitId));
    const taken = two.colonies[1];
    if (taken === undefined) throw new Error("sem segunda colônia");
    const lostOne = replaceColony(two, taken.id, (c) => ({ ...c, owner: CROWN_ID }));
    const later = { ...lostOne, turn: lostOne.turn + AUTONOMY_WAR_TURNS };
    expect(autonomyTerms(later, "p1")).toEqual({ available: false, turnsLeft: 0, holding: false });
  });
});

describe("desfecho por campanha", () => {
  it("em Vinland o rei manda uma força menor", () => {
    const { state } = withColony();
    expect(royalForceSize(state, "p1")).toBe(10);
    expect(royalForceSize({ ...state, campaign: "vinland", year: 1000 }, "p1")).toBe(6);
  });

  it("só a Oceania aceita petição de governo próprio, e só com muita rebeldia", () => {
    const { state, colonyId } = withColony();
    expect(petitionTerms(state, "p1")).toEqual({ threshold: null, available: false });
    const oceania = { ...state, campaign: "oceania" as const, year: 1770 };
    expect(petitionTerms(oceania, "p1")).toEqual({ threshold: 60, available: false });
    expect(petitionTerms({ ...oceania, pace: "fast" }, "p1").threshold).toBe(75);
    expect(petitionSelfRule(oceania)).toEqual({ ok: false, error: "king-refuses" });
    const rebels = replaceColony(oceania, colonyId, (c) => ({ ...c, liberty: BELLS_PER_REBEL }));
    expect(petitionTerms(rebels, "p1").available).toBe(true);
    const granted = petitionSelfRule(rebels);
    if (!granted.ok) throw new Error("esperava a concessão");
    expect(granted.state.outcome).toBe("autonomy");
    expect(granted.state.players.some((p) => p.id === CROWN_ID)).toBe(false);
  });
});

describe("prontidão para a guerra", () => {
  const withSoldiers = (count: number): GameState => {
    let state = withColony().state;
    for (let i = 0; i < count; i++) state = addUnit(state, { kind: "soldier", owner: "p1", position: { x: 2, y: 2 } }).state;
    return state;
  };

  it("compara os soldados com a força que o Rei mandaria", () => {
    // 1 colônia no ano inicial: 8 + 2 = 10 regulares.
    const readiness = warReadiness(withSoldiers(4), "p1");
    expect(readiness.royal).toBe(10);
    expect(readiness.soldiers).toBe(4);
    expect(readiness.percent).toBe(40);
  });

  it("classifica em fraca, arriscada e pronta", () => {
    expect(warReadiness(withSoldiers(2), "p1").level).toBe("weak");
    expect(warReadiness(withSoldiers(3), "p1").level).toBe("risky");
    expect(warReadiness(withSoldiers(5), "p1").level).toBe("ready");
  });

  it("não conta soldados de outras potências", () => {
    const state = addUnit(withSoldiers(1), { kind: "soldier", owner: "p2", position: { x: 5, y: 2 } }).state;
    expect(warReadiness(state, "p1").soldiers).toBe(1);
  });
});
