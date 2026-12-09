import { describe, expect, it } from "vitest";
import {
  armColonist,
  assignWork,
  buildableOptions,
  colonyAt,
  disarmSoldier,
  type ColonyResult,
  findColony,
  foundColony,
  foundColonyBlocker,
  releaseWork,
  replaceColony,
  setConstruction,
  workersOf
} from "./colony.ts";
import { amountOf, FOOD_PER_COLONIST, GROWTH_FOOD, MUSKETS_PER_SOLDIER, withLevel } from "./economy.ts";
import { boardShip, moveUnit, unloadUnit, type MoveResult } from "./movement.ts";
import { colonyProduction } from "./production.ts";
import { deserializeGame, serializeGame } from "./save.ts";
import { stateFromRows } from "./testing.ts";
import { endTurn, nextUnitToMove } from "./turn.ts";
import type { GameState, Job } from "./types.ts";
import { addUnit, findUnit, replaceUnit } from "./units.ts";

// Colônia em (2,1): planícies e florestas em volta, uma baía em (1,2), mar a leste.
const ROWS = [
  "~.TTn-~",
  "~..,n-~",
  "~~.:n-~",
  "~~~~~~~"
];

const ok = (result: ColonyResult | MoveResult): { readonly state: GameState } => {
  if (!result.ok) throw new Error(`esperava sucesso: ${result.error}`);
  return result;
};

const withColony = (kind: "colonist" | "soldier" = "colonist") => {
  const added = addUnit(stateFromRows(ROWS), { kind, owner: "p1", position: { x: 2, y: 1 } });
  const founded = foundColony(added.state, added.unitId);
  if (!founded.ok) throw new Error(founded.error);
  const colony = colonyAt(founded.state, { x: 2, y: 1 });
  if (colony === null) throw new Error("sem colônia");
  return { state: founded.state, colonyId: colony.id, founderId: added.unitId };
};

const addColonist = (state: GameState, colonyId: string) => {
  const colony = findColony(state, colonyId);
  if (colony === null) throw new Error("sem colônia");
  return addUnit(state, { kind: "colonist", owner: "p1", position: colony.position });
};

describe("fundar colônia", () => {
  it("cria a colônia com nome da nação e põe o fundador para trabalhar", () => {
    const { state, colonyId, founderId } = withColony();
    const colony = findColony(state, colonyId);
    expect(colony?.name).toBe("São Vicente");
    expect(findUnit(state, founderId)?.work?.colonyId).toBe(colonyId);
    expect(findUnit(state, founderId)?.work?.job.kind).toBe("tile");
  });

  it("soldado não funda colônia: quem funda é colono livre", () => {
    const soldier = addUnit(stateFromRows(ROWS), { kind: "soldier", owner: "p1", position: { x: 2, y: 1 } });
    expect(foundColonyBlocker(soldier.state, soldier.unitId)).toBe("soldier-cannot-found");
  });

  it("funda mesmo depois de gastar o movimento explorando", () => {
    const tired = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: "p1", position: { x: 2, y: 1 } });
    const spent = replaceUnit(tired.state, tired.unitId, (u) => ({ ...u, movesLeft: 0 }));
    expect(foundColony(spent, tired.unitId).ok).toBe(true);
  });

  it("não deixa fundar colado em outra colônia, na água ou com batedor", () => {
    const { state } = withColony();
    const near = addUnit(state, { kind: "colonist", owner: "p1", position: { x: 3, y: 1 } });
    expect(foundColonyBlocker(near.state, near.unitId)).toBe("too-close");
    const scout = addUnit(stateFromRows(ROWS), { kind: "scout", owner: "p1", position: { x: 2, y: 1 } });
    expect(foundColonyBlocker(scout.state, scout.unitId)).toBe("cannot-found");
  });

  it("a colônia revela o entorno", () => {
    const fresh = stateFromRows(ROWS, false);
    const added = addUnit(fresh, { kind: "colonist", owner: "p1", position: { x: 2, y: 1 } });
    const founded = ok(foundColony(added.state, added.unitId));
    const explored = founded.state.players[0]?.explored ?? [];
    expect(explored[3 * 7 + 4]).toBe(1);
  });
});

describe("trabalho", () => {
  it("só colono trabalha, e só um por tile", () => {
    const { state, colonyId } = withColony();
    const second = addColonist(state, colonyId);
    const worked = ok(assignWork(second.state, second.unitId, colonyId, { kind: "tile", position: { x: 3, y: 0 }, good: "lumber" }));
    const third = addColonist(worked.state, colonyId);
    expect(assignWork(third.state, third.unitId, colonyId, { kind: "tile", position: { x: 3, y: 0 }, good: "food" })).toEqual({
      ok: false,
      error: "tile-taken"
    });
    const soldier = addUnit(worked.state, { kind: "soldier", owner: "p1", position: { x: 2, y: 1 } });
    expect(assignWork(soldier.state, soldier.unitId, colonyId, { kind: "building", building: "carpenter" }).ok).toBe(false);
  });

  it("tile de água exige docas", () => {
    const { state, colonyId } = withColony();
    const second = addColonist(state, colonyId);
    const sea: Job = { kind: "tile", position: { x: 1, y: 2 }, good: "food" };
    expect(assignWork(second.state, second.unitId, colonyId, sea)).toEqual({ ok: false, error: "needs-docks" });
    const withDocks = replaceColony(second.state, colonyId, (c) => ({ ...c, buildings: withLevel(c.buildings, "docks", 1) }));
    expect(assignWork(withDocks, second.unitId, colonyId, sea).ok).toBe(true);
  });

  it("prédio aceita no máximo três colonos", () => {
    let { state } = withColony();
    const colonyId = state.colonies[0]?.id ?? "";
    for (let i = 0; i < 3; i++) {
      const added = addColonist(state, colonyId);
      state = ok(assignWork(added.state, added.unitId, colonyId, { kind: "building", building: "carpenter" })).state;
    }
    const extra = addColonist(state, colonyId);
    expect(assignWork(extra.state, extra.unitId, colonyId, { kind: "building", building: "carpenter" })).toEqual({
      ok: false,
      error: "building-full"
    });
  });

  it("colono que trabalha não aparece como unidade esperando ordens", () => {
    const { state, founderId } = withColony();
    expect(nextUnitToMove(state, null)).toBeNull();
    const released = ok(releaseWork(state, founderId)).state;
    expect(findUnit(released, founderId)?.work).toBeNull();
  });

  it("soldado dá baixa e colono se arma com os mosquetes do armazém", () => {
    const { state } = withColony();
    const soldier = addUnit(state, { kind: "soldier", owner: "p1", position: { x: 2, y: 1 } });
    const disarmed = ok(disarmSoldier(soldier.state, soldier.unitId)).state;
    const colony = disarmed.colonies[0];
    expect(amountOf(colony?.storage ?? {}, "muskets")).toBe(MUSKETS_PER_SOLDIER);
    const rearmed = ok(armColonist(disarmed, soldier.unitId)).state;
    expect(findUnit(rearmed, soldier.unitId)?.kind).toBe("soldier");
    expect(armColonist(rearmed, soldier.unitId)).toEqual({ ok: false, error: "not-a-colonist" });
  });
});

describe("produção", () => {
  it("centro produz comida e bem secundário; colonos comem", () => {
    const { state, colonyId } = withColony();
    const colony = findColony(state, colonyId);
    if (colony === null) throw new Error();
    const production = colonyProduction(state, colony);
    // Centro em planície: 5 + 1 de comida e 2 de algodão.
    expect(production.center).toEqual({ food: 6, cotton: 2 });
    expect(production.foodEaten).toBe(FOOD_PER_COLONIST);
  });

  it("prédio só transforma o insumo que existe", () => {
    const { state, colonyId } = withColony();
    const smith = addColonist(state, colonyId);
    let current = ok(assignWork(smith.state, smith.unitId, colonyId, { kind: "building", building: "blacksmith" })).state;
    current = replaceColony(current, colonyId, (c) => ({ ...c, storage: { ...c.storage, ore: 2 } }));
    const colony = findColony(current, colonyId);
    if (colony === null) throw new Error();
    const production = colonyProduction(current, colony);
    expect(production.buildings).toEqual([{ building: "blacksmith", workers: 1, consumed: 2, produced: 2 }]);
    expect(production.net.tools).toBe(2);
    expect(production.net.ore).toBe(-2);
  });

  it("carpinteiro transforma madeira em martelos e a obra fica pronta", () => {
    const { state, colonyId } = withColony();
    const carpenter = addColonist(state, colonyId);
    let current = ok(assignWork(carpenter.state, carpenter.unitId, colonyId, { kind: "building", building: "carpenter" })).state;
    current = ok(setConstruction(current, colonyId, "docks")).state;
    current = replaceColony(current, colonyId, (c) => ({ ...c, storage: { ...c.storage, lumber: 100 }, hammers: 50 }));
    current = endTurn(current);
    const colony = findColony(current, colonyId);
    expect(colony?.buildings.docks).toBe(1);
    expect(colony?.construction).toBeNull();
    expect(current.reports).toContainEqual({ kind: "buildingCompleted", colonyId, building: "docks", level: 1 });
    if (colony === null) throw new Error("sem colônia");
    expect(buildableOptions(colony)).not.toContain("docks");
  });

  it("obra que pede ferramentas espera até ter ferramentas", () => {
    const { state, colonyId } = withColony();
    let current = ok(setConstruction(state, colonyId, "blacksmith")).state;
    current = replaceColony(current, colonyId, (c) => ({ ...c, hammers: 64 }));
    current = endTurn(current);
    expect(findColony(current, colonyId)?.buildings.blacksmith).toBe(1);
    expect(current.reports).toContainEqual({ kind: "constructionNeedsTools", colonyId, building: "blacksmith", tools: 20 });
    current = replaceColony(current, colonyId, (c) => ({ ...c, storage: { ...c.storage, tools: 20 } }));
    current = endTurn(current);
    expect(findColony(current, colonyId)?.buildings.blacksmith).toBe(2);
    expect(amountOf(findColony(current, colonyId)?.storage ?? {}, "tools")).toBe(0);
  });

  it("comida acumulada gera um novo colono", () => {
    const { state, colonyId } = withColony();
    const current = endTurn(replaceColony(state, colonyId, (c) => ({ ...c, storage: { food: GROWTH_FOOD } })));
    const grew = current.reports.find((event) => event.kind === "colonyGrew");
    expect(grew).toBeDefined();
    expect(current.units).toHaveLength(2);
  });

  it("sem comida um colono morre de fome", () => {
    // Colônia em montanha não produz comida no centro.
    const added = addUnit(stateFromRows(["AAA", "AAA", "AAA"]), { kind: "colonist", owner: "p1", position: { x: 1, y: 1 } });
    const founded = ok(foundColony(added.state, added.unitId)).state;
    const colonyId = founded.colonies[0]?.id ?? "";
    const worker = ok(assignWork(founded, added.unitId, colonyId, { kind: "tile", position: { x: 0, y: 0 }, good: "ore" })).state;
    const after = endTurn(worker);
    expect(after.reports).toContainEqual({ kind: "colonistStarved", colonyId });
    expect(workersOf(after, colonyId)).toHaveLength(0);
  });

  it("excedente além do armazém estraga", () => {
    const { state, colonyId } = withColony();
    const current = endTurn(replaceColony(state, colonyId, (c) => ({ ...c, storage: { ...c.storage, cotton: 99 } })));
    expect(amountOf(findColony(current, colonyId)?.storage ?? {}, "cotton")).toBe(100);
    expect(current.reports).toContainEqual({ kind: "goodsSpoiled", colonyId, good: "cotton", amount: 1 });
  });
});

describe("porto", () => {
  it("navio atraca na colônia litorânea, desembarca e embarca gente", () => {
    const { state } = withColony();
    // Colônia nova em (4,1), na costa leste.
    const founder = addUnit(state, { kind: "colonist", owner: "p1", position: { x: 4, y: 1 } });
    const port = ok(foundColony(founder.state, founder.unitId)).state;
    const ship = addUnit(port, { kind: "caravel", owner: "p1", position: { x: 5, y: 1 } });
    const passenger = addUnit(ship.state, { kind: "soldier", owner: "p1", position: { x: 5, y: 1 }, carriedBy: ship.unitId });

    const docked = ok(moveUnit(passenger.state, ship.unitId, { x: 4, y: 1 })).state;
    expect(findUnit(docked, passenger.unitId)?.position).toEqual({ x: 4, y: 1 });

    const landed = ok(unloadUnit(docked, passenger.unitId)).state;
    expect(findUnit(landed, passenger.unitId)?.carriedBy).toBeNull();

    const reboarded = ok(boardShip(landed, passenger.unitId, ship.unitId)).state;
    expect(findUnit(reboarded, passenger.unitId)?.carriedBy).toBe(ship.unitId);
  });

  it("navio não entra em terra sem colônia", () => {
    const ship = addUnit(stateFromRows(ROWS), { kind: "caravel", owner: "p1", position: { x: 5, y: 1 } });
    expect(moveUnit(ship.state, ship.unitId, { x: 4, y: 1 })).toEqual({ ok: false, error: "impassable" });
  });
});

describe("save v2", () => {
  it("guarda colônias e trabalho", () => {
    const { state } = withColony();
    const turned = endTurn(state);
    expect(deserializeGame(serializeGame(turned))).toEqual({ ok: true, state: turned });
  });
});
