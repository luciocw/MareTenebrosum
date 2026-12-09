import { CAMPAIGN_INFO } from "./campaigns.ts";
import { runAiTurn } from "./ai.ts";
import { exploreStep } from "./explore.ts";
import { runPioneers } from "./pioneer.ts";
import { runTraining } from "./training.ts";
import { drawEvent } from "./events.ts";
import { runEscorts } from "./escort.ts";
import { continueSailHome, runRoutes } from "./routes.ts";
import { runDiplomacy } from "./diplomacy.ts";
import { advanceVoyages, progressImmigration } from "./europe.ts";
import { checkOutcome, progressFathers, runRoyalForces } from "./independence.ts";
import { recoverMarket, MARKET_RECOVERY_TURNS } from "./market.ts";
import { moveAlongPath } from "./movement.ts";
import { runNatives } from "./natives.ts";
import { runColonies } from "./production.ts";
import type { GameEvent, GameState, PlayerId, Unit } from "./types.ts";
import { UNIT_INFO } from "./rules.ts";
import { findUnit, maxMoves, replaceUnit } from "./units.ts";

/** A unidade ainda pode agir neste turno e não está seguindo uma ordem. */
export const isAwaitingOrders = (unit: Unit): boolean =>
  unit.movesLeft > 0 &&
  unit.destination === null &&
  unit.work === null &&
  !unit.fortified &&
  unit.task === null &&
  unit.route === null &&
  !unit.sailHome &&
  !unit.exploring &&
  unit.escort === null;

export type FortifyError = "no-unit" | "not-your-unit" | "is-ship" | "carried" | "working" | "in-europe";
export type FortifyResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: FortifyError };

/**
 * Fortifica uma unidade de terra: ela guarda a posição (por exemplo, como segurança da colônia),
 * defende 50% melhor e sai da fila de unidades esperando ordens. Mover a unidade desfaz a fortificação.
 */
export const fortifyUnit = (state: GameState, unitId: string): FortifyResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return { ok: false, error: "no-unit" };
  if (unit.owner !== state.currentPlayerId) return { ok: false, error: "not-your-unit" };
  if (UNIT_INFO[unit.kind].domain === "sea") return { ok: false, error: "is-ship" };
  if (unit.carriedBy !== null) return { ok: false, error: "carried" };
  if (unit.work !== null) return { ok: false, error: "working" };
  if (unit.europe !== null) return { ok: false, error: "in-europe" };
  return { ok: true, state: replaceUnit(state, unitId, (u) => ({ ...u, fortified: true, destination: null, movesLeft: 0 })) };
};

/** Tira a unidade da fortificação: ela volta a receber ordens já neste turno. */
export const unfortifyUnit = (state: GameState, unitId: string): FortifyResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return { ok: false, error: "no-unit" };
  if (unit.owner !== state.currentPlayerId) return { ok: false, error: "not-your-unit" };
  if (!unit.fortified) return { ok: true, state };
  return { ok: true, state: replaceUnit(state, unitId, (u) => ({ ...u, fortified: false, movesLeft: maxMoves(state, u) })) };
};

/**
 * Unidades do jogador atual paradas, esperando ordens neste turno.
 * Passageiros não contam: viajam com o navio, que já entra na lista.
 */
export const idleUnits = (state: GameState): Unit[] => {
  const first = nextUnitToMove(state, null);
  if (first === null) return [];
  const all: Unit[] = [];
  let current: Unit | null = first;
  while (current !== null && !all.some((u) => u.id === current?.id)) {
    all.push(current);
    current = nextUnitToMove(state, current.id);
  }
  return all.filter((unit) => unit.carriedBy === null);
};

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
  units: state.units.map((unit) => {
    if (unit.owner !== playerId || unit.work !== null || unit.task !== null) return unit;
    // Navio avariado fica parado no estaleiro até terminar o reparo.
    if (unit.repair > 0) return { ...unit, repair: unit.repair - 1, movesLeft: 0 };
    return { ...unit, movesLeft: maxMoves(state, unit) };
  })
});

/** O evento interessa ao jogador humano? */
const concerns = (state: GameState, event: GameEvent, human: PlayerId): boolean => {
  if (event.kind === "attacked" || event.kind === "navalBattle") return event.attacker === human || event.defender === human;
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
  // Pioneiros terminam antes da colheita: a madeira da derrubada já entra no armazém.
  // Rotas automáticas usam o movimento que sobrou neste turno.
  const routes = runRoutes(state, human);
  const pioneers = runPioneers(runEscorts(routes.state, human), human);
  const humanColonies = runColonies(pioneers.state, human);
  let current = humanColonies.state;
  const training = runTraining(humanColonies.state, human);
  const immigration = progressImmigration(training.state, human, humanColonies.crosses);
  current = immigration.state;
  const events: GameEvent[] = [...pioneers.events, ...humanColonies.events, ...training.events, ...immigration.events];

  for (const rival of current.players.filter((p) => p.ai && !p.crown && p.id !== human)) {
    const ai = runAiTurn(refreshUnits({ ...current, currentPlayerId: rival.id }, rival.id));
    events.push(...ai.events);
    current = runTraining(runColonies(ai.state, rival.id).state, rival.id).state;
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
  // O ano avança conforme os turnos por ano da campanha (a Oceania tem duas estações por ano).
  const info = CAMPAIGN_INFO[state.campaign];
  const year = state.turn % info.turnsPerYear === 0 ? state.year + 1 : state.year;
  current = refreshUnits({ ...diplomacy.state, turn: state.turn + 1, year }, human);
  events.push(...natives.events, ...diplomacy.events);

  const voyages = advanceVoyages(current, human);
  events.push(...voyages.events);
  current =
    current.turn % MARKET_RECOVERY_TURNS === 0
      ? { ...voyages.state, players: voyages.state.players.map((p) => ({ ...p, market: recoverMarket(p.market) })) }
      : voyages.state;
  current = drawEvent(current, human);
  current = { ...current, reports: events.filter((event) => concerns(current, event, human)) };
  current = { ...current, outcome: current.outcome ?? checkOutcome(current, human) };

  const continued = current.units
    .filter((unit) => unit.owner === human && unit.destination !== null && unit.europe === null && !unit.sailHome)
    .reduce((acc, unit) => {
      if (unit.destination === null) return acc;
      const result = moveAlongPath(acc, unit.id, unit.destination);
      // Rumor achado no caminho vai para o relatório do turno.
      if (result.ok && result.discovery !== undefined) return { ...result.state, reports: [...result.state.reports, result.discovery] };
      if (result.ok) return result.state;
      return replaceUnit(acc, unit.id, (u) => ({ ...u, destination: null }));
    }, current);
  // Navios voltando para casa seguem até o alto-mar e zarpam sozinhos.
  const homeward = continued.units
    .filter((unit) => unit.owner === human && unit.sailHome && unit.europe === null)
    .reduce((acc, unit) => {
      const live = findUnit(acc, unit.id);
      return live === null ? acc : continueSailHome(acc, live);
    }, continued);
  // Exploradores seguem para a borda do desconhecido.
  return homeward.units
    .filter((unit) => unit.owner === human && unit.exploring)
    .reduce((acc, unit) => {
      const step = exploreStep(acc, unit.id);
      return step.events.length === 0 ? step.state : { ...step.state, reports: [...step.state.reports, ...step.events] };
    }, homeward);
};
