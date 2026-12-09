import { describe, expect, it } from "vitest";
import { foundColony } from "../colony.ts";
import { declareWar, initialDiplomacy } from "../diplomacy.ts";
import { newPlayer } from "../europe.ts";
import { tileIndex } from "../map.ts";
import { runColonies } from "../production.ts";
import { stateFromRows } from "../testing.ts";
import type { GameState, Position, Settlement } from "../types.ts";
import { addUnit } from "../units.ts";
import { applyBattleResult, autoResolve } from "./apply.ts";
import { assaultPreview, launchAssault } from "./assault.ts";
import { buildField, cellAt } from "./field.ts";
import { lockDefense, pendingBattlesFor, resolvePendingBattle } from "./pending.ts";
import { autoPlace, setupBattle } from "./setup.ts";
import { abilityStatus, acceptedOrders, simulateBattle } from "./simulate.ts";
import { AMBUSH_DELAY, type BattleOrder, type BattleSetup, MILITIA_TICKS, VOLLEY_COOLDOWN } from "./types.ts";

const COLONY: Position = { x: 4, y: 4 };
const PLAINS = Array.from({ length: 9 }, () => ".........");

interface Built {
  readonly state: GameState;
  readonly colonyId: string;
  readonly attackers: readonly string[];
}

/** Colônia de `owner` em (4,4) com soldados e trabalhadores; o outro lado ataca do norte. */
const build = (options: {
  readonly owner?: "p1" | "ai1";
  readonly defenders?: number;
  readonly workers?: number;
  readonly attackers?: number;
  readonly rows?: readonly string[];
  readonly ally?: boolean;
}): Built => {
  const owner = options.owner ?? "ai1";
  const enemy = owner === "ai1" ? "p1" : "ai1";
  const base = stateFromRows(options.rows ?? PLAINS);
  const explored = base.players[0]?.explored ?? [];
  const two: GameState = {
    ...base,
    players: [...base.players, newPlayer("ai1", { nation: "england", explored }, true)],
    diplomacy: initialDiplomacy(["p1", "ai1"])
  };
  const war = declareWar(two, "p1", "ai1");
  if (!war.ok) throw new Error(war.error);
  const founder = addUnit({ ...war.state, currentPlayerId: owner }, { kind: "colonist", owner, position: COLONY });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  let state = founded.state;
  for (let i = 1; i < (options.workers ?? 1); i++) {
    const worker = addUnit(state, { kind: "colonist", owner, position: COLONY });
    state = {
      ...worker.state,
      units: worker.state.units.map((u) =>
        u.id === worker.unitId ? { ...u, work: { colonyId: state.colonies[0]?.id ?? "", job: { kind: "building", building: "carpenter" } } } : u
      )
    };
  }
  for (let i = 0; i < (options.defenders ?? 1); i++) state = addUnit(state, { kind: "soldier", owner, position: COLONY }).state;
  if (options.ally === true) {
    const village: Settlement = {
      id: "s1",
      tribe: "tupi",
      position: { x: 7, y: 7 },
      attitude: 90,
      taught: false,
      visited: true,
      saturation: 0,
      stock: 0,
      mission: null,
      landGranted: [],
      lastTribute: 0,
      ally: owner,
      allyDue: 99
    };
    state = { ...state, settlements: [village] };
  }
  state = { ...state, currentPlayerId: enemy };
  const attackers: string[] = [];
  for (let i = 0; i < (options.attackers ?? 3); i++) {
    const added = addUnit(state, { kind: "soldier", owner: enemy, position: { x: 3 + (i % 3), y: 3 } });
    state = added.state;
    attackers.push(added.unitId);
  }
  return { state, colonyId: state.colonies[0]?.id ?? "", attackers };
};

const setupOf = (b: Built): BattleSetup => {
  const setup = setupBattle(b.state, b.attackers, b.colonyId);
  if (setup === null) throw new Error("sem batalha");
  return setup;
};

describe("terreno", () => {
  it("mata, colina e estrada do mapa aparecem no campo", () => {
    const rows = [".........", ".........", "....T....", "...n.....", ".........", ".........", ".........", ".........", "........."];
    const base = stateFromRows(rows);
    const withRoad = { ...base, roads: [tileIndex(base.map, { x: 5, y: 3 })] };
    const field = buildField(withRoad, COLONY, { x: 4, y: 3 }, false);
    expect(cellAt(field, { x: 3, y: 1 })).toBe("forest");
    expect(cellAt(field, { x: 0, y: 5 })).toBe("hill");
    expect(cellAt(field, { x: 6, y: 5 })).toBe("road");
  });

  it("a mata atrasa quem anda: o ataque leva mais tempo para chegar", () => {
    const forest = Array.from({ length: 9 }, (_, y) => (y <= 3 ? "TTTTTTTTT" : "........."));
    const first = (b: Built): number => {
      const setup = setupOf(b);
      const { frames } = simulateBattle(setup, autoPlace(setup, "both"), [], { record: true });
      const shot = frames.find((f) => f.shots.length > 0);
      return shot?.tick ?? Number.MAX_SAFE_INTEGER;
    };
    expect(first(build({ rows: forest }))).toBeGreaterThan(first(build({})));
  });
});

describe("habilidades", () => {
  it("salva: todos os mosquetes da defesa atiram juntos, e só de novo depois da recarga", () => {
    const setup = setupOf(build({ defenders: 3, attackers: 4 }));
    const placement = autoPlace(setup, "both");
    const quiet = simulateBattle(setup, placement, [], { record: true });
    // Escolhe um passo em que a defesa já tem alvos.
    const busy = quiet.frames.find((f) => f.tick > 120 && f.shots.length > 0)?.tick ?? 150;
    const { frames } = simulateBattle(setup, placement, [{ tick: busy, kind: "volley" }], { record: true });
    const volley = frames[busy];
    const defenders = new Set(setup.combatants.filter((c) => c.side === "defense").map((c) => c.id));
    expect(volley?.orders).toEqual(["volley"]);
    expect(volley?.shots.filter((s) => defenders.has(s.from)).length).toBeGreaterThanOrEqual(2);
    expect(acceptedOrders(setup, [{ tick: busy, kind: "volley" }, { tick: busy + 10, kind: "volley" }])).toHaveLength(1);
    expect(abilityStatus(setup, [{ tick: busy, kind: "volley" }], "volley", busy + 10).wait).toBe(VOLLEY_COOLDOWN - 10);
  });

  it("milícia: os colonos de reserva lutam 20 segundos e a colônia perde a produção do turno", () => {
    const built = build({ defenders: 1, workers: 3 });
    const setup = setupOf(built);
    expect(setup.combatants.filter((c) => c.reserve)).toHaveLength(3);
    expect(abilityStatus(setup, [], "militia", 0).available).toBe(true);
    const placement = autoPlace(setup, "both");
    const { frames, result } = simulateBattle(setup, placement, [{ tick: 30, kind: "militia" }], { record: true });
    const militia = (tick: number) => frames[tick]?.fighters.filter((f) => f.id.startsWith("m") && f.x >= 0).length ?? 0;
    expect(militia(29)).toBe(0);
    expect(militia(31)).toBeGreaterThan(0);
    if (result.ticks > 30 + MILITIA_TICKS + 1) expect(militia(30 + MILITIA_TICKS + 1)).toBe(0);
    expect(result.militiaCalled).toBe(true);

    const after = applyBattleResult(built.state, setup, result);
    if (result.winner === "defense") {
      expect(after.colonies[0]?.mustered).toBe(true);
      const turn = runColonies(after, "ai1");
      expect(turn.state.colonies[0]?.mustered).toBe(false);
      expect(turn.state.colonies[0]?.storage).toEqual(after.colonies[0]?.storage);
    }
  });

  it("carga: o ataque chega antes ao alcance da defesa", () => {
    const setup = setupOf(build({ defenders: 1, attackers: 3 }));
    const placement = autoPlace(setup, "both");
    const firstShot = (orders: Parameters<typeof simulateBattle>[2]): number =>
      simulateBattle(setup, placement, orders, { record: true }).frames.find((f) => f.shots.length > 0)?.tick ?? 0;
    expect(firstShot([{ tick: 0, kind: "charge" }])).toBeLessThan(firstShot([]));
  });

  it("emboscada: com aldeia aliada perto, guerreiros entram no meio da batalha", () => {
    const setup = setupOf(build({ defenders: 1, attackers: 5, ally: true }));
    const warriors = setup.combatants.filter((c) => c.role === "warrior");
    expect(warriors).toHaveLength(2);
    const { frames } = simulateBattle(setup, autoPlace(setup, "both"), [], { record: true });
    const onField = (tick: number) => frames[tick]?.fighters.filter((f) => f.id.startsWith("w") && f.x >= 0).length ?? 0;
    expect(onField(AMBUSH_DELAY - 1)).toBe(0);
    if (frames.length > AMBUSH_DELAY + 1) expect(onField(AMBUSH_DELAY + 1)).toBeGreaterThan(0);
  });
});

describe("batalhas jogadas ao vivo", () => {
  it("o ataque ao vivo contra a IA fica marcado, com a defesa da IA travada, e as ordens entram no resultado", () => {
    const built = build({ defenders: 2, attackers: 3 });
    const preview = assaultPreview(built.state, built.attackers[0] ?? "", COLONY);
    const launched = launchAssault(built.state, built.attackers, built.colonyId, null, true);
    if (!launched.ok) throw new Error(launched.error);
    expect(launched.pending).toBe(true);
    const battle = pendingBattlesFor(launched.state, "p1")[0];
    if (battle === undefined || battle.defense === null) throw new Error("sem batalha travada");
    expect(battle.setup).toEqual(preview?.setup);

    const orders: BattleOrder[] = [
      { tick: 10, kind: "charge" },
      { tick: 400, kind: "retreat" }
    ];
    const result = resolvePendingBattle(launched.state, built.colonyId, null, orders);
    if (!result.ok) throw new Error(result.error);
    const expected = autoResolve(battle.setup, { defense: battle.defense, attack: battle.attack }, orders);
    expect(result.record.result).toEqual(expected.result);
  });

  it("quem defende não pode mandar o ataque recuar; a defesa travada não muda mais", () => {
    const built = build({ owner: "p1", defenders: 2, attackers: 3 });
    const launched = launchAssault({ ...built.state, currentPlayerId: "ai1" }, built.attackers, built.colonyId, null);
    if (!launched.ok) throw new Error(launched.error);
    const state = { ...launched.state, currentPlayerId: "p1" };
    const battle = pendingBattlesFor(state, "p1")[0];
    if (battle === undefined) throw new Error("sem batalha");
    const locked = lockDefense(state, built.colonyId, autoPlace(battle.setup, "defense").defense.slice(0, 1));
    if (!locked.ok) throw new Error(locked.error);
    expect(lockDefense(locked.state, built.colonyId, [])).toEqual({ ok: false, error: "defense-locked" });

    const sneaky = resolvePendingBattle(locked.state, built.colonyId, null, [{ tick: 5, kind: "retreat" }]);
    if (!sneaky.ok) throw new Error(sneaky.error);
    expect(sneaky.record.result.end).not.toBe("retreat");
    expect(sneaky.record.placement.defense).toEqual(pendingBattlesFor(locked.state, "p1")[0]?.defense);
  });
});

describe("colônia com estrada", () => {
  it("a estrada acelera o ataque", () => {
    const plain = build({});
    const roads = Array.from({ length: 9 }, (_, y) => tileIndex(plain.state.map, { x: 4, y }));
    const withRoad = { ...plain, state: { ...plain.state, roads } };
    const first = (b: Built): number => {
      const setup = setupOf(b);
      return simulateBattle(setup, autoPlace(setup, "both"), [], { record: true }).frames.find((f) => f.shots.length > 0)?.tick ?? 0;
    };
    expect(first(withRoad)).toBeLessThan(first(plain));
  });
});
