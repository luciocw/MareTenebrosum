import { describe, expect, it } from "vitest";
import { foundColony } from "./colony.ts";
import {
  CONFEDERATION_ATTITUDE,
  MAX_VILLAGES_PER_PEOPLE,
  nativeBid,
  PACT_ATTITUDE,
  peopleStanding,
  peoplesOf,
  runNatives,
  TRIBES,
  VILLAGE_GROWTH_TURNS
} from "./natives.ts";
import { deserializeGame, serializeGame } from "./save.ts";
import { stateFromRows } from "./testing.ts";
import type { GameEvent, GameState, Settlement } from "./types.ts";
import { addUnit } from "./units.ts";

// Terra larga, para caber mais de uma aldeia e uma colônia.
const ROWS = Array.from({ length: 12 }, () => "....................");

const village = (id: string, x: number, y: number, attitude: number, tribe: Settlement["tribe"] = "tupi"): Settlement => ({
  id,
  tribe,
  position: { x, y },
  attitude,
  taught: false,
  visited: false,
  saturation: 0,
  stock: 100,
  mission: null,
  landGranted: [],
  lastTribute: -100,
  ally: null,
  allyDue: 0
});

const world = (settlements: readonly Settlement[], turn = 1): GameState => ({ ...stateFromRows(ROWS), settlements, turn });

/** Turno em que o povo funda aldeia (cada povo tem o seu). */
const growthTurn = (tribe: Settlement["tribe"]): number => {
  const order = TRIBES.indexOf(tribe);
  for (let turn = 1; turn <= VILLAGE_GROWTH_TURNS; turn++) if ((turn + order * 7) % VILLAGE_GROWTH_TURNS === 0) return turn;
  return VILLAGE_GROWTH_TURNS;
};

describe("postura dos povos", () => {
  it("atitude média baixa em duas aldeias vira confederação; alta vira pacto", () => {
    const hostile = world([village("n1", 2, 2, 10), village("n2", 8, 2, 40)]);
    expect(peopleStanding(hostile, "tupi")).toEqual({ tribe: "tupi", villages: 2, average: 25, stance: "confederation" });
    expect(peopleStanding(world([village("n1", 2, 2, 10)]), "tupi").stance).toBe("watchful");
    expect(peopleStanding(world([village("n1", 2, 2, PACT_ATTITUDE)]), "tupi").stance).toBe("pact");
    expect(peopleStanding(world([village("n1", 2, 2, CONFEDERATION_ATTITUDE + 5), village("n2", 8, 2, 50)]), "tupi").stance).toBe("watchful");
    expect(peoplesOf(hostile).map((p) => p.tribe)).toEqual(["tupi"]);
  });

  it("povo em pacto paga melhor", () => {
    const calm = world([village("n1", 2, 2, 60)]);
    const pact = world([village("n1", 2, 2, 80)]);
    const a = calm.settlements[0];
    const b = pact.settlements[0];
    if (a === undefined || b === undefined) throw new Error("sem aldeia");
    expect(nativeBid(pact, b, "cloth")).toBeGreaterThan(nativeBid(calm, a, "cloth"));
  });

  it("povo em pacto tolera a colônia vizinha: a atitude não cai", () => {
    const founder = addUnit(world([village("n1", 2, 2, 80)]), { kind: "colonist", owner: "p1", position: { x: 4, y: 2 } });
    const founded = foundColony(founder.state, founder.unitId);
    if (!founded.ok) throw new Error(founded.error);
    // -1 de volta ao temperamento (70), -1 pela colônia (em vez de -2).
    expect(runNatives(founded.state, ["p1"]).state.settlements[0]?.attitude).toBe(78);
  });

  it("em confederação, até a aldeia que não é hostil ataca", () => {
    let raids = 0;
    for (let turn = 1; turn <= 40; turn++) {
      if (turn === growthTurn("tupi")) continue;
      // n1 está com 28 (não hostil sozinha), mas a média com n2 é de confederação.
      const base = world([village("n1", 2, 2, 28), village("n2", 14, 8, 5)], turn);
      const founder = addUnit(base, { kind: "colonist", owner: "p1", position: { x: 6, y: 2 } });
      const founded = foundColony(founder.state, founder.unitId);
      if (!founded.ok) throw new Error(founded.error);
      const events = runNatives(founded.state, ["p1"]).events;
      raids += events.filter((e: GameEvent) => (e.kind === "colonyRaided" || e.kind === "raidRepelled") && e.settlementId === "n1").length;
    }
    expect(raids).toBeGreaterThan(5);
  });

  it("avisa quando o povo muda de postura", () => {
    // A colônia fica encostada nas duas aldeias: cada uma perde 1 ponto no turno (30 → 29).
    const base = world([village("n1", 2, 2, 30), village("n2", 6, 2, 30)]);
    const founder = addUnit(base, { kind: "colonist", owner: "p1", position: { x: 4, y: 2 } });
    const founded = foundColony(founder.state, founder.unitId);
    if (!founded.ok) throw new Error(founded.error);
    const pressed = founded.state;
    expect(peopleStanding(pressed, "tupi").stance).toBe("watchful");
    const result = runNatives(pressed, ["p1"]);
    expect(peopleStanding(result.state, "tupi").stance).toBe("confederation");
    expect(result.events).toContainEqual({ kind: "peopleStance", tribe: "tupi", stance: "confederation" });
  });
});

describe("aldeias novas", () => {
  it("um povo em paz funda uma aldeia em terra livre, no seu turno", () => {
    const turn = growthTurn("tupi");
    const before = world([village("n1", 4, 4, 60)], turn);
    const result = runNatives(before, ["p1"]);
    expect(result.state.settlements.length).toBe(2);
    const born = result.state.settlements[1];
    if (born === undefined) throw new Error("sem aldeia nova");
    expect(born.tribe).toBe("tupi");
    expect(result.events).toContainEqual({ kind: "villageFounded", tribe: "tupi", settlementId: born.id });
    expect(deserializeGame(serializeGame({ ...result.state, players: result.state.players.map((p) => ({ ...p, inbox: result.events })) })).ok).toBe(true);
    // Fora do turno do povo, nada nasce.
    expect(runNatives({ ...before, turn: turn + 1 }, ["p1"]).state.settlements.length).toBe(1);
  });

  it("não cresce em confederação nem além do limite", () => {
    const turn = growthTurn("tupi");
    const atWar = world([village("n1", 4, 4, 5), village("n2", 12, 4, 5)], turn);
    expect(runNatives(atWar, ["p1"]).state.settlements.length).toBe(2);
    const many = Array.from({ length: MAX_VILLAGES_PER_PEOPLE }, (_, i) => village(`n${i + 1}`, 1 + i * 3, 1 + (i % 2) * 6, 60));
    expect(runNatives(world(many, turn), ["p1"]).state.settlements.length).toBe(MAX_VILLAGES_PER_PEOPLE);
  });
});
