import { describe, expect, it } from "vitest";
import { foundColony } from "../colony.ts";
import { declareWar, initialDiplomacy } from "../diplomacy.ts";
import { newPlayer } from "../europe.ts";
import { stateFromRows } from "../testing.ts";
import type { GameState, Position } from "../types.ts";
import { addUnit } from "../units.ts";
import { autoResolve } from "./apply.ts";
import { autoPlace, isBigBattle, setupBattle } from "./setup.ts";
import { simulateBattle } from "./simulate.ts";
import type { BattleSetup } from "./types.ts";

const COLONY: Position = { x: 4, y: 4 };

/** Colônia da IA com soldados e colonos trabalhando; p1 ataca do norte. */
const build = (options: { soldiers: number; workers: number; attackers: number; stockade?: boolean; rebels?: boolean }): BattleSetup => {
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
  const colonyId = founded.state.colonies[0]?.id ?? "";
  let state = founded.state;
  for (let i = 1; i < options.workers; i++) {
    const worker = addUnit(state, { kind: "colonist", owner: "ai1", position: COLONY });
    state = {
      ...worker.state,
      units: worker.state.units.map((u) => (u.id === worker.unitId ? { ...u, work: { colonyId, job: { kind: "building", building: "carpenter" } } } : u))
    };
  }
  for (let i = 0; i < options.soldiers; i++) state = addUnit(state, { kind: "soldier", owner: "ai1", position: COLONY }).state;
  state = {
    ...state,
    colonies: state.colonies.map((c) => ({
      ...c,
      buildings: { ...c.buildings, stockade: options.stockade === true ? 1 : 0 },
      liberty: options.rebels === true ? 1_000_000 : 0
    })),
    players: state.players.map((p) => (p.id === "ai1" && options.rebels === true ? { ...p, independence: "declared" } : p)),
    currentPlayerId: "p1"
  };
  const ids: string[] = [];
  for (let i = 0; i < options.attackers; i++) {
    const added = addUnit(state, { kind: "soldier", owner: "p1", position: { x: 3 + (i % 3), y: 3 } });
    state = added.state;
    ids.push(added.unitId);
  }
  const setup = setupBattle(state, ids, colonyId);
  if (setup === null) throw new Error("sem batalha");
  return setup;
};

describe("computador no comando", () => {
  it("a defesa automática usa salva e milícia, e as ordens gravadas reproduzem a mesma batalha", () => {
    const setup = build({ soldiers: 2, workers: 3, attackers: 5, stockade: true });
    const record = autoResolve(setup);
    const kinds = record.orders.map((o) => o.kind);
    expect(kinds).toContain("volley");
    expect(kinds).toContain("militia");
    const replay = simulateBattle(setup, record.placement, record.orders);
    expect(replay.result).toEqual(record.result);
  });

  it("sem lado automático, ninguém dá ordens sozinho", () => {
    const setup = build({ soldiers: 2, workers: 3, attackers: 5 });
    const simulation = simulateBattle(setup, autoPlace(setup, "both"), []);
    expect(simulation.orders).toEqual([]);
  });
});

describe("investida e levante", () => {
  it("a milícia sai do posto ao encontro de atacantes próximos", () => {
    const setup = build({ soldiers: 0, workers: 3, attackers: 3 });
    const placement = autoPlace(setup, "both");
    const { frames } = simulateBattle(setup, placement, [], { record: true });
    const militia = setup.combatants.filter((c) => c.role === "militia").map((c) => c.id);
    const moved = frames.some((frame) => frame.fighters.some((f) => militia.includes(f.id) && f.action === "move"));
    expect(moved).toBe(true);
  });

  it("depois da declaração, com metade ou mais de rebeldes, os colonos lutam desde o início", () => {
    const calm = build({ soldiers: 1, workers: 3, attackers: 3 });
    expect(calm.combatants.filter((c) => c.role === "militia").every((c) => c.reserve)).toBe(true);
    const rising = build({ soldiers: 1, workers: 3, attackers: 3, rebels: true });
    expect(rising.combatants.filter((c) => c.role === "militia").every((c) => !c.reserve)).toBe(true);
  });
});

describe("batalha grande", () => {
  it("conta quem começa em campo, dos dois lados", () => {
    expect(isBigBattle(build({ soldiers: 1, workers: 1, attackers: 3 }))).toBe(false);
    expect(isBigBattle(build({ soldiers: 2, workers: 1, attackers: 4 }))).toBe(true);
  });
});
