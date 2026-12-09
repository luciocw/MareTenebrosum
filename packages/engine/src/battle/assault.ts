/**
 * Ataque planejado a uma colônia: o atacante escolhe quem vai, por qual entrada e em que onda.
 * A defesa da IA se posiciona sozinha; a de um jogador humano fica marcada para ele posicionar.
 */
import { atWar, raiseTension } from "../diplomacy.ts";
import { chebyshevDistance, isAdjacent } from "../map.ts";
import type { GameState, Position, Unit } from "../types.ts";
import { findUnit } from "../units.ts";
import { applyBattleResult, autoResolve } from "./apply.ts";
import { defendsInPerson, schedulePendingBattle } from "./pending.ts";
import { ASSAULT_KINDS, autoPlace, availableAttackers, battleSize, enemyColonyAt, setupBattle } from "./setup.ts";
import { type AttackerPlacement, BATTLE_MIN_UNITS, type BattleRecord, type BattleSetup, type DefenderPlacement } from "./types.ts";

/** Ondas possíveis: a primeira entra logo, a segunda e a terceira depois. */
export const MAX_WAVES = 3;
/** Distância em que um batedor enxerga a defesa da colônia. */
export const SCOUT_RANGE = 2;

/** Escolha do jogador para uma unidade: entrada e onda. */
export interface AttackPlan {
  readonly unitId: string;
  readonly entry: number;
  readonly wave: number;
}

export type AssaultError = "unit-not-found" | "not-your-unit" | "cannot-attack" | "no-moves-left" | "not-adjacent" | "no-target" | "not-at-war";

export interface AssaultPreview {
  readonly colonyId: string;
  /** Soldados que podem entrar no ataque (o escolhido primeiro). */
  readonly candidates: readonly Unit[];
  /** A batalha com todos os candidatos (o campo não muda com a escolha). */
  readonly setup: BattleSetup;
  /** Como a IA vai defender, se um batedor enxerga a colônia. */
  readonly defense: readonly DefenderPlacement[] | null;
}

export type AssaultResult =
  | { readonly ok: true; readonly state: GameState; readonly record: BattleRecord | null; readonly pending: boolean }
  | { readonly ok: false; readonly error: AssaultError };

const fail = (error: AssaultError): AssaultResult => ({ ok: false, error });

/** Um batedor do jogador perto o bastante para ver a defesa. */
export const scoutsColony = (state: GameState, owner: string, position: Position): boolean =>
  state.units.some(
    (u) => u.owner === owner && u.kind === "scout" && u.europe === null && u.carriedBy === null && chebyshevDistance(u.position, position) <= SCOUT_RANGE
  );

const checkAttacker = (state: GameState, unit: Unit | null, position: Position): AssaultError | null => {
  if (unit === null) return "unit-not-found";
  if (unit.owner !== state.currentPlayerId) return "not-your-unit";
  if (!ASSAULT_KINDS.includes(unit.kind) || unit.carriedBy !== null || unit.work !== null || unit.europe !== null) return "cannot-attack";
  if (unit.movesLeft <= 0) return "no-moves-left";
  if (!isAdjacent(unit.position, position)) return "not-adjacent";
  return null;
};

/**
 * O ataque deste soldado à colônia vira batalha? Se sim, mostra quem pode ir junto,
 * o campo e (com batedor por perto) a defesa. Senão, null: o ataque segue instantâneo.
 */
export const assaultPreview = (state: GameState, attackerId: string, target: Position): AssaultPreview | null => {
  const lead = findUnit(state, attackerId);
  if (checkAttacker(state, lead, target) !== null || lead === null) return null;
  const colony = enemyColonyAt(state, target, lead.owner);
  if (colony === null || !atWar(state, lead.owner, colony.owner)) return null;
  const candidates = [lead, ...availableAttackers(state, lead.owner, colony).filter((u) => u.id !== lead.id)];
  if (battleSize(candidates, state, colony) < BATTLE_MIN_UNITS) return null;
  const setup = setupBattle(state, candidates.map((u) => u.id), colony.id);
  if (setup === null) return null;
  const defense = scoutsColony(state, lead.owner, colony.position) ? autoPlace(setup, "defense").defense : null;
  return { colonyId: colony.id, candidates, setup, defense };
};

/** Traduz a escolha por unidade em posições da batalha (entrada inválida vira a primeira). */
const placementFor = (setup: BattleSetup, plan: readonly AttackPlan[]): AttackerPlacement[] =>
  setup.combatants
    .filter((c) => c.side === "attack")
    .map((c) => {
      const choice = plan.find((p) => p.unitId === c.unitId);
      const entry = choice !== undefined && choice.entry >= 0 && choice.entry < setup.field.entries.length ? choice.entry : 0;
      const wave = Math.min(MAX_WAVES - 1, Math.max(0, choice?.wave ?? 0));
      return { id: c.id, entry, wave };
    });

/**
 * Lança o ataque com as tropas escolhidas. Sem plano, entradas e ondas automáticas.
 * Contra um jogador humano, a batalha fica marcada para ele defender. Contra a IA, é simulada
 * na hora — ou, com `live`, fica marcada para o atacante jogar (com habilidades) e salva no jogo.
 */
export const launchAssault = (
  state: GameState,
  attackerIds: readonly string[],
  colonyId: string,
  plan: readonly AttackPlan[] | null,
  live = false
): AssaultResult => {
  const colony = state.colonies.find((c) => c.id === colonyId);
  if (colony === undefined || colony.owner === state.currentPlayerId) return fail("no-target");
  if (attackerIds.length === 0) return fail("unit-not-found");
  for (const id of attackerIds) {
    const error = checkAttacker(state, findUnit(state, id), colony.position);
    if (error !== null) return fail(error);
  }
  if (!atWar(state, state.currentPlayerId, colony.owner)) return fail("not-at-war");
  const angered = raiseTension(state, state.currentPlayerId, colony.owner, 5);
  const ids = [...new Set(attackerIds)];
  const setup = setupBattle(angered, ids, colonyId);
  if (setup === null) return fail("no-target");
  const attack = plan === null ? autoPlace(setup, "attack").attack : placementFor(setup, plan);

  if (defendsInPerson(angered, colony.owner) || live) {
    const options = defendsInPerson(angered, colony.owner) ? { attack } : { attack, resolver: state.currentPlayerId, lockedDefense: true };
    const scheduled = schedulePendingBattle(angered, ids, colonyId, options);
    if (scheduled === null) return fail("no-target");
    return { ok: true, state: scheduled, record: null, pending: true };
  }
  const record = autoResolve(setup, { defense: autoPlace(setup, "defense").defense, attack });
  return { ok: true, state: applyBattleResult(angered, setup, record.result), record, pending: false };
};
