/**
 * Combate naval: navios de guerra atacam navios inimigos no mar.
 * Quem perde é avariado (volta à colônia mais próxima para reparo, sem a carga)
 * ou afunda com tudo o que leva. O vencedor fica com a carga que couber.
 */
import type { CombatResult } from "./combat.ts";
import { atWar, raiseTension } from "./diplomacy.ts";
import { amountOf, GOODS, type GoodAmounts } from "./economy.ts";
import { chebyshevDistance, isAdjacent, isWaterAt, neighbors, samePosition, tileIndex } from "./map.ts";
import { hashToUnit, idNumber } from "./rng.ts";
import { hasNationBonus, UNIT_INFO, type UnitKind } from "./rules.ts";
import type { GameState, Position, Unit } from "./types.ts";
import { CARGO_SLOT_SIZE, findUnit, freeSlots, replaceUnit } from "./units.ts";

/** Força de ataque no mar; quem não está aqui não ataca (navios mercantes). */
export const NAVAL_ATTACK: Readonly<Partial<Record<UnitKind, number>>> = { frigate: 4, privateer: 3 };
export const NAVAL_DEFENSE: Readonly<Partial<Record<UnitKind, number>>> = { caravel: 1, frigate: 4, privateer: 2 };
/** Chance de o corsário ser reconhecido ao atacar sem guerra declarada. */
export const PRIVATEER_EXPOSURE = 0.4;
/** Tensão a mais com a vítima quando o corsário é reconhecido. */
export const PRIVATEER_TENSION = 25;
/** Turnos parado no estaleiro depois de avariado. */
export const REPAIR_TURNS = 5;
/** Chance de o perdedor afundar em vez de ficar avariado. */
export const SINK_CHANCE = 0.35;

export interface NavalOutcome {
  /** O perdedor afundou (senão, foi avariado e mandado ao estaleiro). */
  readonly sunk: boolean;
  /** Quanto de carga o vencedor tomou. */
  readonly plunder: number;
  /** O atacante era um corsário (sem bandeira). */
  readonly privateer: boolean;
  /** O corsário foi reconhecido: a vítima sabe quem mandou. */
  readonly exposed: boolean;
}

/** Navios de outro dono nesta posição do mar. */
const enemyShipsAt = (state: GameState, position: Position, owner: string): Unit[] =>
  state.units.filter(
    (u) =>
      u.owner !== owner &&
      u.europe === null &&
      u.carriedBy === null &&
      UNIT_INFO[u.kind].domain === "sea" &&
      samePosition(u.position, position)
  );

/** Colônia do dono, à beira-mar, mais perto do lugar da batalha. */
const nearestDock = (state: GameState, owner: string, from: Position): Position | null => {
  const docks = state.colonies
    .filter((c) => c.owner === owner && neighbors(state.map, c.position).some((p) => isWaterAt(state.map, p)))
    .sort((a, b) => chebyshevDistance(a.position, from) - chebyshevDistance(b.position, from));
  return docks[0]?.position ?? null;
};

/** O vencedor leva o que couber no porão. */
const takeCargo = (state: GameState, winnerId: string, goods: GoodAmounts): { state: GameState; plunder: number } => {
  let current = state;
  let plunder = 0;
  for (const good of GOODS) {
    const amount = amountOf(goods, good);
    const winner = findUnit(current, winnerId);
    if (amount <= 0 || winner === null) continue;
    const carried = amountOf(winner.goods, good);
    const partial = carried % CARGO_SLOT_SIZE === 0 ? 0 : CARGO_SLOT_SIZE - (carried % CARGO_SLOT_SIZE);
    const room = partial + Math.max(0, freeSlots(current, winner)) * CARGO_SLOT_SIZE;
    const taken = Math.min(amount, room);
    if (taken <= 0) continue;
    plunder += taken;
    current = replaceUnit(current, winnerId, (u) => ({ ...u, goods: { ...u.goods, [good]: amountOf(u.goods, good) + taken } }));
  }
  return { state: current, plunder };
};

/** O navio derrotado afunda (com quem leva) ou vai avariado para o estaleiro. */
const defeat = (state: GameState, loser: Unit, sink: boolean): { state: GameState; sunk: boolean } => {
  const dock = sink ? null : nearestDock(state, loser.owner, loser.position);
  if (dock === null) {
    return { state: { ...state, units: state.units.filter((u) => u.id !== loser.id && u.carriedBy !== loser.id) }, sunk: true };
  }
  return {
    state: {
      ...state,
      units: state.units.map((u) => {
        if (u.carriedBy === loser.id) return { ...u, position: dock };
        if (u.id !== loser.id) return u;
        return {
          ...u,
          position: dock,
          goods: {},
          movesLeft: 0,
          destination: null,
          route: null,
          sailHome: false,
          exploring: false,
          roadTo: null,
          repair: REPAIR_TURNS
        };
      })
    },
    sunk: false
  };
};

/**
 * Navio de guerra ataca o navio inimigo mais forte no tile vizinho.
 * Entre potências em guerra; corsários atacam (e são atacados) sem guerra.
 */
export const navalAttack = (state: GameState, attackerId: string, target: Position): CombatResult => {
  const attacker = findUnit(state, attackerId);
  if (attacker === null) return { ok: false, error: "unit-not-found" };
  if (attacker.owner !== state.currentPlayerId) return { ok: false, error: "not-your-unit" };
  const strength = NAVAL_ATTACK[attacker.kind];
  if (strength === undefined || attacker.europe !== null || attacker.repair > 0) return { ok: false, error: "cannot-attack" };
  if (attacker.movesLeft <= 0) return { ok: false, error: "no-moves-left" };
  if (!isAdjacent(attacker.position, target)) return { ok: false, error: "not-adjacent" };

  const defender = enemyShipsAt(state, target, attacker.owner).sort(
    (a, b) => (NAVAL_DEFENSE[b.kind] ?? 1) - (NAVAL_DEFENSE[a.kind] ?? 1)
  )[0];
  if (defender === undefined) return { ok: false, error: "no-target" };
  // Corsários atacam sem guerra, e qualquer um pode atacar um corsário.
  const flagless = attacker.kind === "privateer" || defender.kind === "privateer";
  const war = atWar(state, attacker.owner, defender.owner);
  if (!war && !flagless) return { ok: false, error: "not-at-war" };

  const salt = tileIndex(state.map, target) + idNumber(attacker.id) * 7;
  const privateer = attacker.kind === "privateer" && !war;
  const exposed = !privateer || hashToUnit(state.seed, state.turn, salt, 7) < PRIVATEER_EXPOSURE;
  const spent = replaceUnit(state, attacker.id, (u) => ({ ...u, movesLeft: 0, destination: null }));
  // Corsário reconhecido revolta a vítima; não reconhecido, ninguém sabe a quem culpar.
  const angered = privateer
    ? exposed
      ? raiseTension(spent, attacker.owner, defender.owner, PRIVATEER_TENSION)
      : spent
    : war
      ? raiseTension(spent, attacker.owner, defender.owner, 5)
      : spent;

  const attackerPlayer = state.players.find((p) => p.id === attacker.owner);
  const defenderPlayer = state.players.find((p) => p.id === defender.owner);
  const seafarers = (nation: typeof attackerPlayer): number => (hasNationBonus(nation?.nation, "navigator") ? 1.25 : 1);
  const power = strength * seafarers(attackerPlayer) * (attackerPlayer?.crown === true ? 1.5 : 1);
  const defense = (NAVAL_DEFENSE[defender.kind] ?? 1) * seafarers(defenderPlayer);
  const won = hashToUnit(state.seed, state.turn, salt, state.nextUnitId) < power / (power + defense);
  const sink = hashToUnit(state.seed, state.turn, salt, state.nextUnitId, 99) < SINK_CHANCE;

  if (won) {
    const looted = takeCargo(angered, attacker.id, defender.goods);
    const beaten = defeat(looted.state, defender, sink);
    return {
      ok: true,
      state: beaten.state,
      outcome: {
        kind: "won",
        defender: defender.kind,
        defenderOwner: defender.owner,
        captured: null,
        colonyId: null,
        naval: { sunk: beaten.sunk, plunder: looted.plunder, privateer, exposed }
      }
    };
  }
  const live = findUnit(angered, attacker.id) ?? attacker;
  const looted = takeCargo(angered, defender.id, live.goods);
  const beaten = defeat(looted.state, live, sink);
  return {
    ok: true,
    state: beaten.state,
    outcome: { kind: "lost", defender: defender.kind, defenderOwner: defender.owner, colonyId: null, naval: { sunk: beaten.sunk, plunder: looted.plunder, privateer, exposed } }
  };
};
