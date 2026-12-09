import { describe, expect, it } from "vitest";
import { foundColony, replaceColony } from "../colony.ts";
import { attack } from "../combat.ts";
import { declareWar, initialDiplomacy } from "../diplomacy.ts";
import { newPlayer } from "../europe.ts";
import { migrateSave } from "../migrations.ts";
import { SAVE_VERSION } from "../save.ts";
import { stateFromRows } from "../testing.ts";
import type { GameState, Position } from "../types.ts";
import { addUnit, findUnit } from "../units.ts";
import { applyBattleResult, autoResolve } from "./apply.ts";
import { buildField, cellAt, distanceToCenter, cellIndex } from "./field.ts";
import { autoPlace, isValidDefense, setupBattle } from "./setup.ts";
import { simulateBattle } from "./simulate.ts";
import { FIELD_HEIGHT, FIELD_WIDTH, MAX_TICKS, WALL_ROW } from "./types.ts";

const PLAINS = [".........", ".........", ".........", ".........", ".........", ".........", "........."];
const COLONY: Position = { x: 4, y: 4 };

interface Scenario {
  readonly state: GameState;
  readonly colonyId: string;
  readonly attackers: readonly string[];
  readonly defenders: readonly string[];
}

/** Colônia da IA (ai1) em (4,4), em guerra com p1, com defensores e atacantes vizinhos. */
const scenario = (options: {
  readonly attackers: number;
  readonly defenders: number;
  readonly stockade?: boolean;
  readonly fortified?: boolean;
  readonly seed?: number;
  readonly rows?: readonly string[];
  readonly from?: Position;
}): Scenario => {
  const base = stateFromRows(options.rows ?? PLAINS);
  const explored = base.players[0]?.explored ?? [];
  const two: GameState = {
    ...base,
    seed: options.seed ?? 1,
    players: [...base.players, newPlayer("ai1", { nation: "england", explored }, true)],
    diplomacy: initialDiplomacy(["p1", "ai1"])
  };
  const war = declareWar(two, "p1", "ai1");
  if (!war.ok) throw new Error(war.error);
  const founder = addUnit({ ...war.state, currentPlayerId: "ai1" }, { kind: "colonist", owner: "ai1", position: COLONY });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  const colonyId = founded.state.colonies[0]?.id ?? "";
  let state: GameState = { ...founded.state, currentPlayerId: "p1" };
  if (options.stockade === true) state = replaceColony(state, colonyId, (c) => ({ ...c, buildings: { ...c.buildings, stockade: 1 } }));
  const defenders: string[] = [];
  for (let i = 0; i < options.defenders; i++) {
    const added = addUnit(state, { kind: "soldier", owner: "ai1", position: COLONY });
    state = added.state;
    defenders.push(added.unitId);
  }
  if (options.fortified === true) state = { ...state, units: state.units.map((u) => (defenders.includes(u.id) ? { ...u, fortified: true } : u)) };
  const attackers: string[] = [];
  const from = options.from ?? { x: 4, y: 3 };
  const spots: Position[] = [from, { x: 3, y: 3 }, { x: 5, y: 3 }, { x: 3, y: 4 }, { x: 5, y: 4 }, { x: 3, y: 5 }];
  for (let i = 0; i < options.attackers; i++) {
    const added = addUnit(state, { kind: "soldier", owner: "p1", position: spots[i % spots.length] ?? from });
    state = added.state;
    attackers.push(added.unitId);
  }
  return { state, colonyId, attackers, defenders };
};

const setupOf = (s: Scenario) => {
  const setup = setupBattle(s.state, s.attackers, s.colonyId);
  if (setup === null) throw new Error("sem batalha");
  return setup;
};

const attackWins = (options: Parameters<typeof scenario>[0], seeds = 40): number => {
  let wins = 0;
  for (let seed = 0; seed < seeds; seed++) {
    const record = autoResolve(setupOf(scenario({ ...options, seed })));
    if (record.result.winner === "attack") wins++;
  }
  return wins;
};

describe("campo de batalha", () => {
  it("tem 7×11 casas, a colônia embaixo no meio e entradas com caminho até ela", () => {
    const setup = setupOf(scenario({ attackers: 2, defenders: 1 }));
    const { field } = setup;
    expect(field.cells).toHaveLength(FIELD_WIDTH * FIELD_HEIGHT);
    expect(field.center).toEqual({ x: 3, y: 10 });
    const distance = distanceToCenter(field);
    expect(field.entries.length).toBe(3);
    for (const entry of field.entries) expect(distance[cellIndex(field, entry)]).toBeGreaterThan(0);
  });

  it("com paliçada, um muro com portão separa a vila", () => {
    const setup = setupOf(scenario({ attackers: 2, defenders: 1, stockade: true }));
    expect(cellAt(setup.field, { x: 3, y: WALL_ROW })).toBe("gate");
    expect(cellAt(setup.field, { x: 0, y: WALL_ROW })).toBe("wall");
    expect(setup.field.gateHp).toBeGreaterThan(0);
  });

  it("a água do mapa vira água no campo, girada para o lado de onde vem o ataque", () => {
    // Lago a 2 casas ao norte da colônia: ataque vindo do norte o vê no alto do campo.
    const rows = [".........", ".........", "....~....", ".........", ".........", ".........", "........."];
    const state = stateFromRows(rows);
    const north = buildField(state, COLONY, { x: 4, y: 3 }, false);
    expect(cellAt(north, { x: 3, y: 0 })).toBe("water");
    // Vindo do sul, o lago fica atrás da colônia e não aparece.
    const south = buildField(state, COLONY, { x: 4, y: 5 }, false);
    expect(south.cells.includes("water")).toBe(false);
  });

  it("se a água fechar todas as entradas, ela vira vau", () => {
    const rows = [".........", "~~~~~~~~~", "~~~~~~~~~", ".........", ".........", ".........", "........."];
    const field = buildField(stateFromRows(rows), COLONY, { x: 4, y: 3 }, false);
    expect(field.entries.length).toBeGreaterThan(0);
  });
});

describe("simulação", () => {
  it("é reproduzível: mesmo posicionamento, mesma seed, mesmo resultado", () => {
    const setup = setupOf(scenario({ attackers: 3, defenders: 2, stockade: true }));
    const placement = autoPlace(setup, "both");
    const a = simulateBattle(setup, placement, [], { record: true });
    const b = simulateBattle(setup, placement, [], { record: true });
    expect(a.result).toEqual(b.result);
    expect(a.frames).toEqual(b.frames);
    expect(a.frames.length).toBe(a.result.ticks);
    expect(a.result.ticks).toBeLessThanOrEqual(MAX_TICKS);
  });

  it("a resolução automática é a mesma simulação, sem quadros", () => {
    const setup = setupOf(scenario({ attackers: 3, defenders: 1 }));
    const record = autoResolve(setup);
    const replay = simulateBattle(setup, record.placement, record.orders, { record: true });
    expect(replay.result).toEqual(record.result);
  });

  it("muitos atacantes vencem; poucos contra a paliçada perdem", () => {
    expect(attackWins({ attackers: 6, defenders: 1 })).toBeGreaterThan(30);
    expect(attackWins({ attackers: 2, defenders: 2, stockade: true, fortified: true })).toBeLessThan(10);
  });

  it("paliçada e fortificação ajudam a defesa", () => {
    const open = attackWins({ attackers: 3, defenders: 2 });
    const walled = attackWins({ attackers: 3, defenders: 2, stockade: true });
    const fortified = attackWins({ attackers: 3, defenders: 2, fortified: true });
    expect(walled).toBeLessThan(open);
    expect(fortified).toBeLessThan(open);
  });

  it("ninguém atravessa o muro: o portão cai antes de alguém entrar na vila", () => {
    const setup = setupOf(scenario({ attackers: 5, defenders: 0, stockade: true }));
    const { frames, result } = simulateBattle(setup, autoPlace(setup, "both"), [], { record: true });
    expect(result.winner).toBe("attack");
    const attackers = new Set(setup.combatants.filter((c) => c.side === "attack").map((c) => c.id));
    for (const frame of frames) {
      for (const f of frame.fighters) {
        if (!attackers.has(f.id) || f.y < 0) continue;
        expect(cellAt(setup.field, f)).not.toBe("wall");
        if (f.y > WALL_ROW) expect(frame.gateHp).toBe(0);
      }
    }
  });

  it("recuar termina a batalha: a defesa vence e quem recuou continua armado", () => {
    const setup = setupOf(scenario({ attackers: 3, defenders: 1 }));
    const { result } = simulateBattle(setup, autoPlace(setup, "both"), [{ tick: 5, kind: "retreat" }]);
    expect(result).toMatchObject({ winner: "defense", end: "retreat", ticks: 5 });
    expect(result.fighters.filter((f) => f.id.startsWith("a")).every((f) => !f.down)).toBe(true);
  });

  it("sem soldados, os colonos que trabalham defendem como milícia, só perto do centro", () => {
    const s = scenario({ attackers: 3, defenders: 0 });
    const setup = setupOf(s);
    const militia = setup.combatants.filter((c) => c.role === "militia");
    expect(militia.length).toBe(1);
    expect(militia.every((c) => !c.reserve)).toBe(true);
    const placement = autoPlace(setup, "defense");
    expect(isValidDefense(setup, placement.defense)).toBe(true);
    expect(isValidDefense(setup, [{ id: militia[0]?.id ?? "", cell: { x: 3, y: 1 } }])).toBe(false);
  });
});

describe("resultado no mapa", () => {
  it("quem cai perde as armas; vencendo, a colônia muda de dono", () => {
    for (let seed = 0; seed < 20; seed++) {
      const s = scenario({ attackers: 4, defenders: 1, seed });
      const setup = setupOf(s);
      const record = autoResolve(setup);
      const after = applyBattleResult(s.state, setup, record.result);
      for (const c of setup.combatants) {
        const fighter = record.result.fighters.find((f) => f.id === c.id);
        const unit = findUnit(after, c.unitId ?? "");
        if (fighter?.down === true && c.role === "musket") expect(unit?.kind).toBe("colonist");
        if (c.side === "attack") expect(unit?.movesLeft).toBe(0);
      }
      const owner = after.colonies[0]?.owner;
      expect(owner).toBe(record.result.winner === "attack" ? "p1" : "ai1");
    }
  });

  it("quem derruba dois inimigos sem cair vira veterano e acerta mais", () => {
    let promoted = false;
    for (let seed = 0; seed < 30 && !promoted; seed++) {
      const s = scenario({ attackers: 3, defenders: 1, seed, stockade: true, fortified: true });
      const setup = setupOf(s);
      const record = autoResolve(setup);
      const hero = record.result.fighters.find((f) => !f.down && f.knockouts >= 2);
      if (hero === undefined) continue;
      const unitId = setup.combatants.find((c) => c.id === hero.id)?.unitId ?? "";
      const after = applyBattleResult(s.state, setup, record.result);
      expect(findUnit(after, unitId)?.veteran).toBe(true);
      promoted = true;
      const again = setupBattle(after, s.attackers, s.colonyId);
      const veteran = again?.combatants.find((c) => c.unitId === unitId);
      const rookie = setup.combatants.find((c) => c.unitId === unitId);
      if (veteran !== undefined && rookie !== undefined) expect(veteran.accuracy).toBeGreaterThan(rookie.accuracy);
    }
    expect(promoted).toBe(true);
  });

  it("o ataque de 3 ou mais unidades vira batalha; o pequeno continua instantâneo", () => {
    const big = scenario({ attackers: 2, defenders: 1 });
    const fought = attack(big.state, big.attackers[0] ?? "", COLONY);
    if (!fought.ok) throw new Error(fought.error);
    expect(fought.outcome.battle).toBeDefined();
    // Todos os atacantes vizinhos entraram e gastaram o turno.
    for (const id of big.attackers) expect(findUnit(fought.state, id)?.movesLeft).toBe(0);

    const small = scenario({ attackers: 1, defenders: 1 });
    const quick = attack(small.state, small.attackers[0] ?? "", COLONY);
    if (!quick.ok) throw new Error(quick.error);
    expect(quick.outcome.battle).toBeUndefined();
  });

  it("saves antigos ganham o campo de veterano", () => {
    const migrated = migrateSave({ version: 27, units: [{ id: "u1" }] }, SAVE_VERSION);
    expect(migrated.ok && migrated.save["units"]).toEqual([{ id: "u1", veteran: false, roadTo: null }]);
  });
});
