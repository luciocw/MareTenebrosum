import { advanceVoyages } from "./europe.ts";
import { recoverMarket, MARKET_RECOVERY_TURNS } from "./market.ts";
import { moveAlongPath } from "./movement.ts";
import { runNatives } from "./natives.ts";
import { runColonies } from "./production.ts";
import type { GameState, Unit } from "./types.ts";
import { findUnit, maxMoves, replaceUnit } from "./units.ts";

/** A unidade ainda pode agir neste turno e não está seguindo uma ordem. */
export const isAwaitingOrders = (unit: Unit): boolean =>
  unit.movesLeft > 0 && unit.destination === null && unit.work === null;

/**
 * Próxima unidade do jogador atual esperando ordens, em ciclo depois de `afterId`.
 */
export const nextUnitToMove = (state: GameState, afterId: string | null): Unit | null => {
  const inEurope = (unit: Unit): boolean => {
    if (unit.europe !== null) return true;
    const carrier = unit.carriedBy === null ? null : findUnit(state, unit.carriedBy);
    return carrier !== null && carrier.europe !== null;
  };
  const mine = state.units.filter((unit) => unit.owner === state.currentPlayerId && !inEurope(unit));
  const start = afterId === null ? -1 : mine.findIndex((unit) => unit.id === afterId);
  const ordered = [...mine.slice(start + 1), ...mine.slice(0, start + 1)];
  return ordered.find(isAwaitingOrders) ?? null;
};

/** A unidade encerra o turno sem se mover. */
export const skipUnit = (state: GameState, unitId: string): GameState =>
  replaceUnit(state, unitId, (unit) => ({ ...unit, movesLeft: 0 }));

/**
 * Fim de turno: as colônias produzem, o ano avança, as unidades recuperam o
 * movimento e as que têm ordem de destino continuam andando.
 */
export const endTurn = (state: GameState): GameState => {
  const colonies = runColonies(state, state.currentPlayerId);
  const refreshed: GameState = {
    ...colonies.state,
    reports: colonies.events,
    turn: state.turn + 1,
    year: state.year + 1,
    units: colonies.state.units.map((unit) =>
      unit.owner === state.currentPlayerId && unit.work === null ? { ...unit, movesLeft: maxMoves(state, unit) } : unit
    )
  };
  const voyages = advanceVoyages(refreshed, state.currentPlayerId);
  const recovered: GameState =
    refreshed.turn % MARKET_RECOVERY_TURNS === 0
      ? { ...voyages.state, players: voyages.state.players.map((p) => ({ ...p, market: recoverMarket(p.market) })) }
      : voyages.state;
  const natives = runNatives(recovered, state.currentPlayerId);
  const withReports: GameState = { ...natives.state, reports: [...colonies.events, ...voyages.events, ...natives.events] };

  return withReports.units
    .filter((unit) => unit.owner === state.currentPlayerId && unit.destination !== null && unit.europe === null)
    .reduce((acc, unit) => {
      if (unit.destination === null) return acc;
      const result = moveAlongPath(acc, unit.id, unit.destination);
      if (result.ok) return result.state;
      return replaceUnit(acc, unit.id, (u) => ({ ...u, destination: null }));
    }, withReports);
};
