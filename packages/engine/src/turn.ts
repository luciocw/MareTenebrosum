import { runAiTurn } from "./ai.ts";
import { runDiplomacy } from "./diplomacy.ts";
import { advanceVoyages } from "./europe.ts";
import { checkOutcome, progressFathers, runRoyalForces } from "./independence.ts";
import { recoverMarket, MARKET_RECOVERY_TURNS } from "./market.ts";
import { moveAlongPath } from "./movement.ts";
import { runNatives } from "./natives.ts";
import { runColonies } from "./production.ts";
import type { GameEvent, GameState, PlayerId, Unit } from "./types.ts";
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

const refreshUnits = (state: GameState, playerId: PlayerId): GameState => ({
  ...state,
  units: state.units.map((unit) => (unit.owner === playerId && unit.work === null ? { ...unit, movesLeft: maxMoves(state, unit) } : unit))
});

/** O evento interessa ao jogador humano? */
const concerns = (state: GameState, event: GameEvent, human: PlayerId): boolean => {
  if (event.kind === "attacked") return event.attacker === human || event.defender === human;
  if (event.kind === "warDeclared") return event.by === human || event.against === human;
  if (event.kind === "peaceSigned") return true;
  if (event.kind === "colonyRaided" || event.kind === "raidRepelled") {
    return state.colonies.find((c) => c.id === event.colonyId)?.owner === human;
  }
  return true;
};

/**
 * Fim de turno: as colônias do jogador produzem, cada rival joga a sua vez,
 * os nativos e a diplomacia reagem, o ano avança, as unidades recuperam o
 * movimento e as que têm ordem de destino continuam andando.
 */
export const endTurn = (state: GameState): GameState => {
  const human = state.currentPlayerId;
  const humanColonies = runColonies(state, human);
  let current = humanColonies.state;
  const events: GameEvent[] = [...humanColonies.events];

  for (const rival of current.players.filter((p) => p.ai && !p.crown && p.id !== human)) {
    const ai = runAiTurn(refreshUnits({ ...current, currentPlayerId: rival.id }, rival.id));
    events.push(...ai.events);
    current = runColonies(ai.state, rival.id).state;
  }
  current = { ...current, currentPlayerId: human };

  // Sinos atraem personagens; depois da declaração, o Rei joga a sua vez.
  const fathers = progressFathers(current, human, humanColonies.bells);
  current = fathers.state;
  events.push(...fathers.events);
  if (current.players.find((p) => p.id === human)?.independence === "declared") {
    const royal = runRoyalForces(current, human);
    current = royal.state;
    events.push(...royal.events);
  }

  const natives = runNatives(current, current.players.map((p) => p.id));
  const diplomacy = runDiplomacy(natives.state);
  current = refreshUnits({ ...diplomacy.state, turn: state.turn + 1, year: state.year + 1 }, human);
  events.push(...natives.events, ...diplomacy.events);

  const voyages = advanceVoyages(current, human);
  events.push(...voyages.events);
  current =
    current.turn % MARKET_RECOVERY_TURNS === 0
      ? { ...voyages.state, players: voyages.state.players.map((p) => ({ ...p, market: recoverMarket(p.market) })) }
      : voyages.state;
  current = { ...current, reports: events.filter((event) => concerns(current, event, human)) };
  current = { ...current, outcome: current.outcome ?? checkOutcome(current, human) };

  return current.units
    .filter((unit) => unit.owner === human && unit.destination !== null && unit.europe === null)
    .reduce((acc, unit) => {
      if (unit.destination === null) return acc;
      const result = moveAlongPath(acc, unit.id, unit.destination);
      if (result.ok) return result.state;
      return replaceUnit(acc, unit.id, (u) => ({ ...u, destination: null }));
    }, current);
};
