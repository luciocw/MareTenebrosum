import { describe, expect, it } from "vitest";
import { ARTILLERY_HAMMERS, ARTILLERY_TOOLS, foundColony, setConstruction } from "../colony.ts";
import { declareWar, initialDiplomacy } from "../diplomacy.ts";
import { addAmounts, amountOf, withLevel } from "../economy.ts";
import { FIXED_PRICES, newPlayer, purchaseUnit } from "../europe.ts";
import { runColonies } from "../production.ts";
import { stateFromRows } from "../testing.ts";
import type { GameState, Position } from "../types.ts";
import { addUnit, findUnit } from "../units.ts";
import { applyBattleResult } from "./apply.ts";
import { assaultPreview } from "./assault.ts";
import { setupBattle } from "./setup.ts";
import type { BattleResult } from "./types.ts";

const COLONY: Position = { x: 4, y: 4 };

const ownColony = (): { state: GameState; colonyId: string } => {
  const founder = addUnit(stateFromRows(Array.from({ length: 9 }, () => ".........")), { kind: "colonist", owner: "p1", position: COLONY });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  return { state: founded.state, colonyId: founded.state.colonies[0]?.id ?? "" };
};

/** Colônia da IA com um soldado; p1 ataca com um canhão e dois soldados. */
const siege = (): { state: GameState; cannon: string; soldiers: string[]; colonyId: string } => {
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
  let state: GameState = { ...addUnit(founded.state, { kind: "soldier", owner: "ai1", position: COLONY }).state, currentPlayerId: "p1" };
  const cannon = addUnit(state, { kind: "artillery", owner: "p1", position: { x: 3, y: 3 } });
  state = cannon.state;
  const soldiers: string[] = [];
  for (const x of [4, 5]) {
    const added = addUnit(state, { kind: "soldier", owner: "p1", position: { x, y: 3 } });
    state = added.state;
    soldiers.push(added.unitId);
  }
  return { state, cannon: cannon.unitId, soldiers, colonyId: state.colonies[0]?.id ?? "" };
};

describe("artilharia", () => {
  it("só se constrói com arsenal e gasta martelos e ferramentas", () => {
    const { state, colonyId } = ownColony();
    expect(setConstruction(state, colonyId, "artillery")).toEqual({ ok: false, error: "building-missing" });
    const armed: GameState = {
      ...state,
      colonies: state.colonies.map((c) => ({ ...c, buildings: withLevel(c.buildings, "armory", 1) }))
    };
    const ordered = setConstruction(armed, colonyId, "artillery");
    if (!ordered.ok) throw new Error(ordered.error);
    const ready: GameState = {
      ...ordered.state,
      colonies: ordered.state.colonies.map((c) => ({ ...c, hammers: ARTILLERY_HAMMERS }))
    };
    // Sem ferramentas, espera.
    const waiting = runColonies(ready, "p1");
    expect(waiting.events).toContainEqual({ kind: "constructionNeedsTools", colonyId, building: "artillery", tools: ARTILLERY_TOOLS });
    expect(waiting.state.units.some((u) => u.kind === "artillery")).toBe(false);
    // Com ferramentas, sai o canhão.
    const stocked: GameState = {
      ...ready,
      colonies: ready.colonies.map((c) => ({ ...c, storage: addAmounts(c.storage, { tools: ARTILLERY_TOOLS }) }))
    };
    const built = runColonies(stocked, "p1");
    expect(built.events).toContainEqual({ kind: "unitBuilt", colonyId, unit: "artillery" });
    expect(built.state.units.some((u) => u.kind === "artillery")).toBe(true);
    const colony = built.state.colonies[0];
    if (colony === undefined) throw new Error("sem colônia");
    expect(amountOf(colony.storage, "tools")).toBe(0);
  });

  it("pode ser comprada na Europa", () => {
    const { state } = ownColony();
    const rich: GameState = { ...state, players: state.players.map((p) => ({ ...p, gold: 5000 })) };
    const bought = purchaseUnit(rich, "artillery");
    if (!bought.ok) throw new Error(bought.error);
    expect(bought.state.units.some((u) => u.kind === "artillery")).toBe(true);
    expect(bought.state.players[0]?.gold).toBe(5000 - (FIXED_PRICES.artillery ?? 0));
  });

  it("entra na batalha com o papel de artilharia, com estilhaços", () => {
    const { state, cannon, colonyId } = siege();
    const preview = assaultPreview(state, cannon, COLONY);
    expect(preview?.candidates.map((u) => u.kind)).toContain("artillery");
    const setup = setupBattle(state, [cannon], colonyId);
    const gun = setup?.combatants.find((c) => c.unitId === cannon);
    expect(gun?.role).toBe("artillery");
    expect(gun?.splash).toBe(true);
  });

  it("canhão derrubado se perde; soldado derrubado vira colono", () => {
    const { state, cannon, soldiers, colonyId } = siege();
    const setup = setupBattle(state, [cannon, ...soldiers], colonyId);
    if (setup === null) throw new Error("sem batalha");
    const result: BattleResult = {
      winner: "defense",
      end: "routed",
      ticks: 100,
      militiaCalled: false,
      fighters: setup.combatants.map((c) => ({ id: c.id, hp: 0, down: c.side === "attack", knockouts: 0, fought: true }))
    };
    const after = applyBattleResult(state, setup, result);
    expect(findUnit(after, cannon)).toBeNull();
    expect(findUnit(after, soldiers[0] ?? "")?.kind).toBe("colonist");
  });
});
