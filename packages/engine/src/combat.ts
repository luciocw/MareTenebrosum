/**
 * Combate entre potências em guerra: soldados atacam unidades e colônias.
 * Força relativa decide a chance; o sorteio é reproduzível pela seed.
 */
import { hasEffect } from "./fathers.ts";
import { colonyAt } from "./colony.ts";
import { captureColony } from "./battle/apply.ts";
import { launchAssault, type AttackPlan } from "./battle/assault.ts";
import { availableAttackers, battleSize } from "./battle/setup.ts";
import { BATTLE_MIN_UNITS, type BattleRecord } from "./battle/types.ts";
import { atWar, raiseTension } from "./diplomacy.ts";
import { BELLS_PER_REBEL } from "./economy.ts";
import { isAdjacent, samePosition, terrainAt, tileIndex } from "./map.ts";
import { hashToUnit } from "./rng.ts";
import { UNIT_INFO, type UnitKind, hasNationBonus } from "./rules.ts";
import type { Colony, GameEvent, GameState, Position, Unit } from "./types.ts";
import { findUnit, replaceUnit } from "./units.ts";
import { navalAttack, type NavalOutcome } from "./naval.ts";
import { hasAllyNear } from "./natives.ts";

/** A artilharia bate forte em colônias, mas sozinha em campo aberto defende mal. */
export const ATTACK_STRENGTH: Readonly<Partial<Record<UnitKind, number>>> = { soldier: 2, artillery: 3 };
/** Unidade fortificada defende 50% melhor. */
export const FORTIFY_BONUS = 1.5;

export const DEFENSE_STRENGTH: Readonly<Record<UnitKind, number>> = {
  soldier: 2,
  colonist: 1,
  scout: 1,
  caravel: 1,
  wagon: 1,
  frigate: 1,
  privateer: 1,
  artillery: 1,
  missionary: 1
};

export type CombatError = "unit-not-found" | "not-your-unit" | "cannot-attack" | "no-moves-left" | "not-adjacent" | "no-target" | "not-at-war";

export type CombatOutcome =
  | {
      readonly kind: "won";
      readonly defender: UnitKind;
      readonly defenderOwner: string;
      readonly captured: string | null;
      readonly colonyId: string | null;
      readonly naval?: NavalOutcome;
      /** Batalha de colônia, quando houve (para a tela reproduzir). */
      readonly battle?: BattleRecord;
    }
  | {
      readonly kind: "lost";
      readonly defender: UnitKind;
      readonly defenderOwner: string;
      readonly colonyId: string | null;
      readonly naval?: NavalOutcome;
      readonly battle?: BattleRecord;
    }
  /** Batalha marcada: o defensor (humano) vai posicionar a defesa na vez dele. */
  | { readonly kind: "pending"; readonly defender: UnitKind; readonly defenderOwner: string; readonly colonyId: string; readonly naval?: undefined; readonly battle?: undefined };

export type CombatResult =
  | { readonly ok: true; readonly state: GameState; readonly outcome: CombatOutcome }
  | { readonly ok: false; readonly error: CombatError };

const fail = (error: CombatError): CombatResult => ({ ok: false, error });

/** Unidades em terra (não embarcadas) de outro dono neste tile. */
export const enemiesAt = (state: GameState, position: Position, owner: string): Unit[] =>
  state.units.filter(
    (u) => u.owner !== owner && u.europe === null && u.carriedBy === null && samePosition(u.position, position)
  );

/** Quem defende: o melhor soldado do tile; numa colônia, também quem trabalha nela. */
const chooseDefender = (state: GameState, position: Position, owner: string, colony: Colony | null): Unit | null => {
  const standing = enemiesAt(state, position, owner).filter((u) => UNIT_INFO[u.kind].domain === "land" || colony !== null);
  const workers = colony === null ? [] : state.units.filter((u) => u.work?.colonyId === colony.id);
  const candidates = [...standing, ...workers];
  return candidates.sort((a, b) => DEFENSE_STRENGTH[b.kind] - DEFENSE_STRENGTH[a.kind])[0] ?? null;
};

const defenseBonus = (state: GameState, position: Position, colony: Colony | null): number => {
  // Guerreiros de uma aldeia aliada ajudam a defender a colônia.
  if (colony !== null) return ((colony.buildings.stockade ?? 0) > 0 ? 2 : 1.5) * (hasAllyNear(state, colony) ? 1.5 : 1);
  const terrain = terrainAt(state.map, position);
  if (terrain === "hills" || terrain === "mountains") return 1.5;
  if (terrain === "forest") return 1.25;
  return 1;
};

/**
 * Soldado ataca o tile vizinho. Vitória: soldado inimigo perde as armas,
 * outras unidades são destruídas; colônia sem defesa armada é tomada.
 * Derrota: o atacante perde as armas.
 */
export const attack = (state: GameState, attackerId: string, target: Position): CombatResult => {
  const attacker = findUnit(state, attackerId);
  if (attacker === null) return fail("unit-not-found");
  if (UNIT_INFO[attacker.kind].domain === "sea") return navalAttack(state, attackerId, target);
  if (attacker.owner !== state.currentPlayerId) return fail("not-your-unit");
  const strength = ATTACK_STRENGTH[attacker.kind];
  if (strength === undefined || attacker.carriedBy !== null || attacker.work !== null) return fail("cannot-attack");
  if (attacker.movesLeft <= 0) return fail("no-moves-left");
  if (!isAdjacent(attacker.position, target)) return fail("not-adjacent");

  const colony = colonyAt(state, target);
  const enemyColony = colony !== null && colony.owner !== attacker.owner ? colony : null;
  const defender = chooseDefender(state, target, attacker.owner, enemyColony);
  const defenderOwner = defender?.owner ?? enemyColony?.owner;
  if (defenderOwner === undefined) return fail("no-target");
  if (!atWar(state, attacker.owner, defenderOwner)) return fail("not-at-war");

  const spent = replaceUnit(state, attacker.id, (u) => ({ ...u, movesLeft: 0, destination: null }));
  const angered = raiseTension(spent, attacker.owner, defenderOwner, 5);

  // Colônia sem ninguém dentro: cai sem combate.
  if (defender === null && enemyColony !== null) {
    return {
      ok: true,
      state: captureColony(angered, enemyColony, attacker.owner),
      outcome: { kind: "won", defender: "colonist", defenderOwner, captured: enemyColony.id, colonyId: enemyColony.id }
    };
  }
  if (defender === null) return fail("no-target");
  const colonyId = enemyColony?.id ?? null;

  // Ataque grande a uma colônia: vira batalha, com os soldados vizinhos que ainda têm movimento.
  // Entradas e ondas automáticas; o jogador escolhe na tela usando colonyAssault.
  if (enemyColony !== null) {
    const joined = [attacker, ...availableAttackers(state, attacker.owner, enemyColony).filter((u) => u.id !== attacker.id)];
    if (battleSize(joined, state, enemyColony) >= BATTLE_MIN_UNITS) {
      const fought = colonyAssault(state, joined.map((u) => u.id), enemyColony.id, null);
      if (fought.ok) return fought;
    }
  }

  const defenderPlayer = state.players.find((p) => p.id === defender.owner);
  const attackerPlayer = state.players.find((p) => p.id === attacker.owner);
  // Paul Revere: colonos armam-se para defender a colônia.
  const revere = defender.kind === "colonist" && enemyColony !== null && hasEffect(defenderPlayer, "militia");
  const baseDefense = revere ? 2 : DEFENSE_STRENGTH[defender.kind];
  // Depois da declaração, a rebeldia da colônia fortalece a defesa.
  const workers = enemyColony === null ? 0 : state.units.filter((u) => u.work?.colonyId === enemyColony.id).length;
  const rebels =
    enemyColony === null || defenderPlayer?.independence !== "declared" || workers === 0
      ? 0
      : Math.min(1, enemyColony.liberty / (workers * BELLS_PER_REBEL));
  const fortified = defender.fortified ? FORTIFY_BONUS : 1;
  const defense = baseDefense * fortified * defenseBonus(state, target, enemyColony) * (1 + rebels / 2);
  // Regulares do Rei são tropas de linha, mais fortes no ataque.
  const veteran = hasNationBonus(attackerPlayer?.nation, "conquest") || hasNationBonus(attackerPlayer?.nation, "raider") ? 1.25 : 1;
  const power = strength * (attackerPlayer?.crown === true ? 1.5 : 1) * veteran;
  const roll = hashToUnit(state.seed, state.turn, tileIndex(state.map, target), state.nextUnitId, attacker.id.length);
  const won = roll < power / (power + defense);

  if (!won) {
    // Soldado derrotado perde as armas; canhão derrotado se perde.
    const beaten =
      attacker.kind === "artillery"
        ? { ...angered, units: angered.units.filter((u) => u.id !== attacker.id) }
        : replaceUnit(angered, attacker.id, (u) => ({ ...u, kind: "colonist" }));
    return {
      ok: true,
      state: beaten,
      outcome: { kind: "lost", defender: defender.kind, defenderOwner, colonyId }
    };
  }

  if (defender.kind === "soldier") {
    return {
      ok: true,
      state: replaceUnit(angered, defender.id, (u) => ({ ...u, kind: "colonist" })),
      outcome: { kind: "won", defender: "soldier", defenderOwner, captured: null, colonyId }
    };
  }

  // Canhão vencido se perde, mesmo dentro da colônia (que não cai por isso).
  if (defender.kind === "artillery") {
    return {
      ok: true,
      state: { ...angered, units: angered.units.filter((u) => u.id !== defender.id) },
      outcome: { kind: "won", defender: "artillery", defenderOwner, captured: null, colonyId }
    };
  }

  // Defensor desarmado: numa colônia, ela é tomada; em campo, a unidade se perde.
  if (enemyColony !== null) {
    return {
      ok: true,
      state: captureColony(angered, enemyColony, attacker.owner),
      outcome: { kind: "won", defender: defender.kind, defenderOwner, captured: enemyColony.id, colonyId }
    };
  }
  return {
    ok: true,
    state: { ...angered, units: angered.units.filter((u) => u.id !== defender.id && u.carriedBy !== defender.id) },
    outcome: { kind: "won", defender: defender.kind, defenderOwner, captured: null, colonyId: null }
  };
};

/**
 * Ataque planejado a uma colônia (tropas, entradas e ondas escolhidas), com o resultado
 * no mesmo formato do ataque comum.
 */
export const colonyAssault = (
  state: GameState,
  attackerIds: readonly string[],
  colonyId: string,
  plan: readonly AttackPlan[] | null,
  live = false
): CombatResult => {
  const colony = state.colonies.find((c) => c.id === colonyId);
  const lead = findUnit(state, attackerIds[0] ?? "");
  if (colony === undefined || lead === null) return fail("no-target");
  const defender = chooseDefender(state, colony.position, lead.owner, colony);
  const defenderKind = defender?.kind ?? "colonist";
  const launched = launchAssault(state, attackerIds, colonyId, plan, live);
  if (!launched.ok) return fail(launched.error);
  if (launched.record === null) {
    return { ok: true, state: launched.state, outcome: { kind: "pending", defender: defenderKind, defenderOwner: colony.owner, colonyId } };
  }
  const battle = launched.record;
  return {
    ok: true,
    state: launched.state,
    outcome:
      battle.result.winner === "attack"
        ? { kind: "won", defender: defenderKind, defenderOwner: colony.owner, captured: colonyId, colonyId, battle }
        : { kind: "lost", defender: defenderKind, defenderOwner: colony.owner, colonyId, battle }
  };
};

/** Evento de combate para o relatório do turno. */
export const combatEvent = (attackerOwner: string, outcome: CombatOutcome): GameEvent =>
  outcome.kind === "pending"
    ? { kind: "battleLooming", attacker: attackerOwner, defender: outcome.defenderOwner, colonyId: outcome.colonyId }
    : outcome.naval === undefined
    ? landCombatEvent(attackerOwner, outcome)
    : {
        kind: "navalBattle",
        attacker: attackerOwner,
        defender: outcome.defenderOwner,
        attackerWon: outcome.kind === "won",
        sunk: outcome.naval.sunk,
        plunder: outcome.naval.plunder,
        privateer: outcome.naval.privateer,
        exposed: outcome.naval.exposed
      };

const landCombatEvent = (attackerOwner: string, outcome: Exclude<CombatOutcome, { kind: "pending" }>): GameEvent => ({
  kind: "attacked",
  attacker: attackerOwner,
  defender: outcome.defenderOwner,
  attackerWon: outcome.kind === "won",
  colonyId: outcome.colonyId,
  captured: outcome.kind === "won" && outcome.captured !== null
});
