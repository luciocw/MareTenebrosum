import { describe, expect, it } from "vitest";
import { foundColony } from "../colony.ts";
import { attack } from "../combat.ts";
import { declareWar, initialDiplomacy } from "../diplomacy.ts";
import { newPlayer } from "../europe.ts";
import { deserializeGame, serializeGame } from "../save.ts";
import { stateFromRows } from "../testing.ts";
import { endTurn } from "../turn.ts";
import type { GameState, Position } from "../types.ts";
import { addUnit, findUnit } from "../units.ts";
import { autoResolve } from "./apply.ts";
import { pendingBattlesFor, resolvePendingBattle } from "./pending.ts";
import { autoPlace, defenderCells } from "./setup.ts";

const COLONY: Position = { x: 4, y: 4 };

/** Colônia do jogador humano (p1) em (4,4), atacada pela IA (ai1) com três soldados. */
const attacked = (seed = 3): { state: GameState; attackers: string[]; defender: string } => {
  const base = stateFromRows(Array.from({ length: 9 }, () => "........."));
  const explored = base.players[0]?.explored ?? [];
  const two: GameState = {
    ...base,
    seed,
    players: [...base.players, newPlayer("ai1", { nation: "spain", explored }, true)],
    diplomacy: initialDiplomacy(["p1", "ai1"])
  };
  const war = declareWar(two, "ai1", "p1");
  if (!war.ok) throw new Error(war.error);
  const founder = addUnit(war.state, { kind: "colonist", owner: "p1", position: COLONY });
  const founded = foundColony(founder.state, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  const guard = addUnit(founded.state, { kind: "soldier", owner: "p1", position: COLONY });
  let state: GameState = { ...guard.state, currentPlayerId: "ai1" };
  const attackers: string[] = [];
  for (const x of [3, 4, 5]) {
    const added = addUnit(state, { kind: "soldier", owner: "ai1", position: { x, y: 3 } });
    state = added.state;
    attackers.push(added.unitId);
  }
  const fought = attack(state, attackers[0] ?? "", COLONY);
  if (!fought.ok) throw new Error(fought.error);
  expect(fought.outcome.kind).toBe("pending");
  return { state: { ...fought.state, currentPlayerId: "p1" }, attackers, defender: guard.unitId };
};

describe("batalha pendente", () => {
  it("o ataque a uma colônia de jogador humano fica marcado, e os atacantes esperam", () => {
    const { state, attackers } = attacked();
    expect(pendingBattlesFor(state, "p1")).toHaveLength(1);
    expect(state.colonies[0]?.owner).toBe("p1");
    for (const id of attackers) expect(findUnit(state, id)?.movesLeft).toBe(0);
  });

  it("fica salva no jogo e volta igual ao abrir de novo", () => {
    const { state } = attacked();
    const loaded = deserializeGame(serializeGame(state));
    if (!loaded.ok) throw new Error(loaded.error);
    expect(loaded.state.pendingBattles).toEqual(state.pendingBattles);
  });

  it("resolver com a defesa escolhida dá o mesmo resultado da simulação, e só o defensor resolve", () => {
    const { state } = attacked();
    const battle = pendingBattlesFor(state, "p1")[0];
    if (battle === undefined) throw new Error("sem batalha");
    expect(resolvePendingBattle({ ...state, currentPlayerId: "ai1" }, battle.setup.colonyId, null)).toEqual({ ok: false, error: "not-your-battle" });

    const guard = battle.setup.combatants.find((c) => c.side === "defense" && c.role === "musket");
    const cell = defenderCells(battle.setup, "musket")[0];
    if (guard === undefined || cell === undefined) throw new Error("sem defensor");
    const defense = [{ id: guard.id, cell }];
    const result = resolvePendingBattle(state, battle.setup.colonyId, defense);
    if (!result.ok) throw new Error(result.error);
    expect(result.state.pendingBattles).toHaveLength(0);
    const again = autoResolve(battle.setup, { defense: result.record.placement.defense, attack: battle.attack });
    expect(again.result).toEqual(result.record.result);
    expect(result.state.colonies[0]?.owner).toBe(result.record.result.winner === "attack" ? "ai1" : "p1");
  });

  it("recusa casas proibidas (muro, água, fora da área de defesa)", () => {
    const { state } = attacked();
    const battle = pendingBattlesFor(state, "p1")[0];
    const guard = battle?.setup.combatants.find((c) => c.side === "defense");
    if (battle === undefined || guard === undefined) throw new Error("sem batalha");
    const result = resolvePendingBattle(state, battle.setup.colonyId, [{ id: guard.id, cell: { x: 3, y: 0 } }]);
    expect(result).toEqual({ ok: false, error: "invalid-placement" });
  });

  it("resolver automaticamente usa a defesa automática, sempre com o mesmo resultado", () => {
    const { state } = attacked();
    const battle = pendingBattlesFor(state, "p1")[0];
    if (battle === undefined) throw new Error("sem batalha");
    const a = resolvePendingBattle(state, battle.setup.colonyId, null);
    const b = resolvePendingBattle(state, battle.setup.colonyId, null);
    if (!a.ok || !b.ok) throw new Error("falhou");
    expect(a.record).toEqual(b.record);
    expect(a.record.placement.defense).toEqual(autoPlace(battle.setup, "defense").defense);
  });

  it("encerrar o turno sem resolver resolve sozinho", () => {
    const { state } = attacked();
    const next = endTurn(state);
    expect(next.pendingBattles).toHaveLength(0);
    expect(next.reports.some((e) => e.kind === "attacked")).toBe(true);
  });
});
