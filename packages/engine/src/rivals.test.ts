import { describe, expect, it } from "vitest";
import { runAiTurn } from "./ai.ts";
import { assignWork, foundColony } from "./colony.ts";
import { attack } from "./combat.ts";
import {
  atWar,
  declareWar,
  initialDiplomacy,
  MIN_WAR_TURNS,
  proposePeace,
  raiseTension,
  relationOf,
  runDiplomacy,
  WAR_TENSION,
  openEmbassy,
  sendGold,
  answerRivalDemand,
  sellToRivalColony,
  EMBASSY_PRICE
} from "./diplomacy.ts";
import { newPlayer } from "./europe.ts";
import { createGame, pickRivals } from "./game.ts";
import { moveUnit } from "./movement.ts";
import { deserializeGame, serializeGame } from "./save.ts";
import { isExplored } from "./fog.ts";
import { stateFromRows } from "./testing.ts";
import { endTurn } from "./turn.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

const ROWS = ["......", "......", "......", "......"];

/** Dois jogadores (humano p1 e IA ai1) num mapa só de planície. */
const twoPlayers = (): GameState => {
  const base = stateFromRows(ROWS);
  const explored = base.players[0]?.explored ?? [];
  return {
    ...base,
    players: [...base.players, newPlayer("ai1", { nation: "spain", explored }, true)],
    diplomacy: initialDiplomacy(["p1", "ai1"])
  };
};

const atWarState = (): GameState => {
  const result = declareWar(twoPlayers(), "p1", "ai1");
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

describe("diplomacia", () => {
  it("começa em paz; declarar guerra e só fazer paz depois de esfriar", () => {
    const state = twoPlayers();
    expect(atWar(state, "p1", "ai1")).toBe(false);
    const war = atWarState();
    expect(atWar(war, "p1", "ai1")).toBe(true);
    expect(proposePeace(war, "p1", "ai1")).toEqual({ ok: false, error: "refused" });
    const cooled = { ...raiseTension(war, "p1", "ai1", -100), turn: war.turn + MIN_WAR_TURNS };
    const peace = proposePeace(cooled, "p1", "ai1");
    expect(peace.ok).toBe(true);
  });

  it("tensão alta vira guerra no turno de diplomacia", () => {
    const tense = raiseTension(twoPlayers(), "p1", "ai1", WAR_TENSION);
    const result = runDiplomacy(tense);
    expect(atWar(result.state, "p1", "ai1")).toBe(true);
    expect(result.events).toContainEqual({ kind: "warDeclared", by: "ai1", against: "p1" });
  });
});

describe("combate", () => {
  it("em paz, unidades estrangeiras bloqueiam e não podem ser atacadas", () => {
    const state = twoPlayers();
    const soldier = addUnit(state, { kind: "soldier", owner: "p1", position: { x: 1, y: 1 } });
    const enemy = addUnit(soldier.state, { kind: "colonist", owner: "ai1", position: { x: 2, y: 1 } });
    expect(moveUnit(enemy.state, soldier.unitId, { x: 2, y: 1 })).toEqual({ ok: false, error: "occupied" });
    expect(attack(enemy.state, soldier.unitId, { x: 2, y: 1 })).toEqual({ ok: false, error: "not-at-war" });
  });

  it("em guerra, o soldado vence ou perde as armas", () => {
    const outcomes = new Set<string>();
    for (let seed = 0; seed < 40; seed++) {
      const soldier = addUnit({ ...atWarState(), seed }, { kind: "soldier", owner: "p1", position: { x: 1, y: 1 } });
      const enemy = addUnit(soldier.state, { kind: "soldier", owner: "ai1", position: { x: 2, y: 1 } });
      const result = attack(enemy.state, soldier.unitId, { x: 2, y: 1 });
      if (!result.ok) throw new Error(result.error);
      outcomes.add(result.outcome.kind);
      const loser = result.outcome.kind === "won" ? enemy.unitId : soldier.unitId;
      expect(findUnit(result.state, loser)?.kind).toBe("colonist");
    }
    expect(outcomes).toEqual(new Set(["won", "lost"]));
  });

  it("soldado fortificado resiste mais aos ataques", () => {
    const defenderWins = (fortified: boolean): number => {
      let wins = 0;
      for (let seed = 0; seed < 200; seed++) {
        const soldier = addUnit({ ...atWarState(), seed }, { kind: "soldier", owner: "p1", position: { x: 1, y: 1 } });
        const enemy = addUnit(soldier.state, { kind: "soldier", owner: "ai1", position: { x: 2, y: 1 } });
        const guarded: GameState = {
          ...enemy.state,
          units: enemy.state.units.map((u) => (u.id === enemy.unitId ? { ...u, fortified } : u))
        };
        const result = attack(guarded, soldier.unitId, { x: 2, y: 1 });
        if (result.ok && findUnit(result.state, enemy.unitId)?.kind === "soldier") wins++;
      }
      return wins;
    };
    expect(defenderWins(true)).toBeGreaterThan(defenderWins(false));
  });

  it("colônia sem soldados cai e muda de dono com quem está nela", () => {
    let captured = false;
    for (let seed = 0; seed < 40 && !captured; seed++) {
      const founder = addUnit({ ...atWarState(), seed }, { kind: "colonist", owner: "ai1", position: { x: 3, y: 1 } });
      const withColony: GameState = { ...founder.state, currentPlayerId: "ai1" };
      const founded = foundColony(withColony, founder.unitId);
      if (!founded.ok) throw new Error(founded.error);
      const back: GameState = { ...founded.state, currentPlayerId: "p1" };
      const soldier = addUnit(back, { kind: "soldier", owner: "p1", position: { x: 2, y: 1 } });
      const result = attack(soldier.state, soldier.unitId, { x: 3, y: 1 });
      if (!result.ok) throw new Error(result.error);
      if (result.outcome.kind === "won" && result.outcome.captured !== null) {
        captured = true;
        expect(result.state.colonies[0]?.owner).toBe("p1");
        expect(findUnit(result.state, founder.unitId)?.owner).toBe("p1");
      }
    }
    expect(captured).toBe(true);
  });
});

describe("rivais com IA", () => {
  it("dois rivais diferentes da nação do jogador, escolhidos pela seed", () => {
    const rivals = pickRivals(3, "spain");
    expect(rivals).toHaveLength(2);
    expect(rivals).not.toContain("spain");
    expect(pickRivals(3, "spain")).toEqual(rivals);
    const game = createGame({ seed: 3, nation: "spain" });
    expect(game.players.filter((p) => p.ai)).toHaveLength(2);
    expect(relationOf(game, "p1", "ai1")?.stance).toBe("peace");
  });

  it("a IA desembarca e funda colônia nos primeiros turnos", () => {
    let game = createGame({ seed: 7, nation: "portugal" });
    for (let i = 0; i < 25; i++) game = endTurn(game);
    expect(game.colonies.filter((c) => c.owner !== "p1").length).toBeGreaterThan(0);
    expect(game.currentPlayerId).toBe("p1");
  });

  it("partida longa roda sem erros e o save continua válido", () => {
    let game = createGame({ seed: 42, nation: "france" });
    for (let i = 0; i < 60; i++) game = endTurn(game);
    expect(game.turn).toBe(61);
    expect(deserializeGame(serializeGame(game)).ok).toBe(true);
  });

  it("soldado da IA em guerra ataca a colônia do jogador próxima", () => {
    const founder = addUnit(atWarState(), { kind: "colonist", owner: "p1", position: { x: 0, y: 1 } });
    const founded = foundColony(founder.state, founder.unitId);
    if (!founded.ok) throw new Error(founded.error);
    const raider = addUnit(founded.state, { kind: "soldier", owner: "ai1", position: { x: 1, y: 2 } });
    const result = runAiTurn({ ...raider.state, currentPlayerId: "ai1" });
    expect(result.events.some((e) => e.kind === "attacked" && e.attacker === "ai1")).toBe(true);
  });
});

describe("IA com navio", () => {
  it("leva colonos parados numa ilha cheia até a terra firme", () => {
    const rows = ["~~~~~~~~~~~~", "~...~~~~....", "~...~~~~....", "~...~~~~....", "~~~~~~~~~~~~"];
    const base = stateFromRows(rows);
    const explored = base.players[0]?.explored ?? [];
    let state: GameState = {
      ...base,
      currentPlayerId: "ai1",
      players: [...base.players, newPlayer("ai1", { nation: "spain", explored }, true)],
      diplomacy: initialDiplomacy(["p1", "ai1"])
    };
    const founder = addUnit(state, { kind: "colonist", owner: "ai1", position: { x: 3, y: 2 } });
    const founded = foundColony(founder.state, founder.unitId);
    if (!founded.ok) throw new Error(founded.error);
    state = founded.state;
    const colonyId = state.colonies[0]?.id ?? "";
    for (let i = 0; i < 3; i++) {
      const worker = addUnit(state, { kind: "colonist", owner: "ai1", position: { x: 3, y: 2 } });
      const assigned = assignWork(worker.state, worker.unitId, colonyId, { kind: "building", building: "townHall" });
      if (!assigned.ok) throw new Error(assigned.error);
      state = assigned.state;
    }
    const waiting = addUnit(state, { kind: "colonist", owner: "ai1", position: { x: 3, y: 2 } });
    const ship = addUnit(waiting.state, { kind: "caravel", owner: "ai1", position: { x: 3, y: 2 } });

    const result = runAiTurn(ship.state);
    expect(findUnit(result.state, waiting.unitId)?.carriedBy).toBe(ship.unitId);
    expect(findUnit(result.state, ship.unitId)?.position.x).toBeGreaterThan(3);
  });
});

describe("diplomacia ampliada", () => {
  it("embaixada custa ouro, revela as colônias do rival e não se repete", () => {
    const founder = addUnit({ ...twoPlayers(), currentPlayerId: "ai1" }, { kind: "colonist", owner: "ai1", position: { x: 3, y: 2 } });
    const founded = foundColony(founder.state, founder.unitId);
    if (!founded.ok) throw new Error(founded.error);
    const hidden: GameState = {
      ...founded.state,
      currentPlayerId: "p1",
      players: founded.state.players.map((p) => (p.id === "p1" ? { ...p, explored: p.explored.map(() => 0) } : p))
    };
    const opened = openEmbassy(hidden, "p1", "ai1");
    if (!opened.ok) throw new Error(opened.error);
    const me = opened.state.players.find((p) => p.id === "p1");
    expect(me?.embassies).toEqual(["ai1"]);
    expect(me?.gold).toBe((hidden.players[0]?.gold ?? 0) - EMBASSY_PRICE);
    expect(isExplored(opened.state, "p1", { x: 3, y: 2 })).toBe(true);
    expect(openEmbassy(opened.state, "p1", "ai1")).toEqual({ ok: false, error: "has-embassy" });
  });

  it("presente em ouro baixa a tensão; pedido do rival: pagar acalma, recusar irrita", () => {
    const tense = raiseTension(twoPlayers(), "p1", "ai1", 60);
    const gifted = sendGold(tense, "p1", "ai1", 200);
    if (!gifted.ok) throw new Error(gifted.error);
    expect(relationOf(gifted.state, "p1", "ai1")?.tension).toBe((relationOf(tense, "p1", "ai1")?.tension ?? 0) - 10);

    const demanded: GameState = {
      ...tense,
      players: tense.players.map((p) => (p.id === "p1" ? { ...p, rivalDemand: { from: "ai1", gold: 150 } } : p))
    };
    const refused = answerRivalDemand(demanded, "p1", false);
    if (!refused.ok) throw new Error(refused.error);
    expect(relationOf(refused.state, "p1", "ai1")?.tension).toBe((relationOf(tense, "p1", "ai1")?.tension ?? 0) + 15);
    const paid = answerRivalDemand(demanded, "p1", true);
    if (!paid.ok) throw new Error(paid.error);
    expect(relationOf(paid.state, "p1", "ai1")?.tension ?? 100).toBeLessThan(relationOf(tense, "p1", "ai1")?.tension ?? 0);
    expect(paid.state.players[0]?.rivalDemand).toBe(null);
  });

  it("em paz, vende bens à colônia rival vizinha", () => {
    const founder = addUnit({ ...twoPlayers(), currentPlayerId: "ai1" }, { kind: "colonist", owner: "ai1", position: { x: 3, y: 2 } });
    const founded = foundColony(founder.state, founder.unitId);
    if (!founded.ok) throw new Error(founded.error);
    const back: GameState = { ...founded.state, currentPlayerId: "p1" };
    const wagon = addUnit(back, { kind: "wagon", owner: "p1", position: { x: 2, y: 2 } });
    const loaded: GameState = { ...wagon.state, units: wagon.state.units.map((u) => (u.id === wagon.unitId ? { ...u, goods: { tools: 100 } } : u)) };
    const colonyId = loaded.colonies[0]?.id ?? "";
    const sold = sellToRivalColony(loaded, wagon.unitId, colonyId, "tools");
    if (!sold.ok) throw new Error(sold.error);
    expect(sold.state.players[0]?.gold ?? 0).toBeGreaterThan(loaded.players[0]?.gold ?? 0);
    const atWar = declareWar(loaded, "p1", "ai1");
    if (!atWar.ok) throw new Error(atWar.error);
    expect(sellToRivalColony(atWar.state, wagon.unitId, colonyId, "tools")).toEqual({ ok: false, error: "not-at-peace" });
  });
});
