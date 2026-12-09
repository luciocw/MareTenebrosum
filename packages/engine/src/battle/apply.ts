/**
 * Leva o resultado da batalha de volta ao mapa: quem caiu perde as armas (ou os cavalos),
 * quem se destacou vira veterano e, se o ataque venceu, a colônia muda de dono.
 */
import { replaceColony } from "../colony.ts";
import { samePosition } from "../map.ts";
import type { Colony, GameState, PlayerId, Unit } from "../types.ts";
import { simulateBattle } from "./simulate.ts";
import { autoPlace, setupBattle } from "./setup.ts";
import type { BattleOrder, BattlePlacement, BattleRecord, BattleResult, BattleSetup, BattleSide } from "./types.ts";

/** Derrubadas necessárias, sem cair, para virar veterano. */
export const VETERAN_KNOCKOUTS = 2;

/** A colônia muda de dono junto com todos que estão nela. */
export const captureColony = (state: GameState, colony: Colony, newOwner: PlayerId): GameState => {
  const captured = replaceColony(state, colony.id, (c) => ({ ...c, owner: newOwner, construction: null }));
  return {
    ...captured,
    units: captured.units.map((u) =>
      u.work?.colonyId === colony.id || (u.europe === null && samePosition(u.position, colony.position))
        ? { ...u, owner: newOwner, destination: null, fortified: false }
        : u
    )
  };
};

/** Aplica o resultado no mapa. Os atacantes gastam o turno. */
export const applyBattleResult = (state: GameState, setup: BattleSetup, result: BattleResult): GameState => {
  const outcome = new Map(result.fighters.map((f) => [f.id, f]));
  // Canhão derrubado se perde: não há colono para voltar.
  const destroyed = new Set(
    setup.combatants
      .filter((c) => c.role === "artillery" && c.unitId !== null && result.fighters.some((f) => f.id === c.id && f.down))
      .map((c) => c.unitId)
  );
  const units = state.units.filter((unit) => !destroyed.has(unit.id)).map((unit): Unit => {
    const fighter = setup.combatants.find((c) => c.unitId === unit.id);
    if (fighter === undefined) return unit;
    const after = outcome.get(fighter.id);
    const spent: Unit = fighter.side === "attack" ? { ...unit, movesLeft: 0, destination: null, fortified: false } : unit;
    if (after === undefined) return spent;
    // Sem sangue: quem cai perde as armas ou os cavalos e volta a ser colono. A milícia só recua.
    if (after.down && fighter.role !== "militia") return { ...spent, kind: "colonist", fortified: false, veteran: false };
    const armed = fighter.role === "musket" || fighter.role === "regular";
    if (armed && !after.down && after.knockouts >= VETERAN_KNOCKOUTS) return { ...spent, veteran: true };
    return spent;
  });
  // Milícia chamada: os colonos largaram o trabalho e a colônia perde a produção do turno.
  const mustered = result.militiaCalled
    ? state.colonies.map((c) => (c.id === setup.colonyId ? { ...c, mustered: true } : c))
    : state.colonies;
  const updated: GameState = { ...state, units, colonies: mustered };
  const colony = updated.colonies.find((c) => c.id === setup.colonyId);
  if (result.winner !== "attack" || colony === undefined) return updated;
  return captureColony(updated, colony, setup.attacker);
};

/** Resolução automática: a mesma simulação, com os dois lados posicionados automaticamente. */
export const autoResolve = (
  setup: BattleSetup,
  placement?: BattlePlacement,
  orders: readonly BattleOrder[] = [],
  auto: readonly BattleSide[] = ["attack", "defense"]
): BattleRecord => {
  const chosen = placement ?? autoPlace(setup, "both");
  const simulation = simulateBattle(setup, chosen, orders, { auto });
  return { setup, placement: chosen, orders: simulation.orders, result: simulation.result };
};

/** Monta, simula automaticamente e aplica. Devolve null se não houver batalha possível. */
export const fightColonyBattle = (
  state: GameState,
  attackerIds: readonly string[],
  colonyId: string
): { readonly state: GameState; readonly record: BattleRecord } | null => {
  const setup = setupBattle(state, attackerIds, colonyId);
  if (setup === null) return null;
  const record = autoResolve(setup);
  return { state: applyBattleResult(state, setup, record.result), record };
};
