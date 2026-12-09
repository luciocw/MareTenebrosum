/**
 * Escolta: um navio de guerra acompanha um navio próprio (por exemplo, numa rota
 * automática). Parados no mesmo lugar, quem defende é o mais forte: a escolta.
 */
import { NAVAL_ATTACK } from "./naval.ts";
import { moveAlongPath } from "./movement.ts";
import { samePosition } from "./map.ts";
import { UNIT_INFO } from "./rules.ts";
import type { GameState, PlayerId } from "./types.ts";
import { findUnit, replaceUnit } from "./units.ts";

export type EscortError = "no-unit" | "not-your-unit" | "not-a-warship" | "bad-target" | "in-europe";
export type EscortResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: EscortError };

/** O navio de guerra passa a escoltar o outro navio. */
export const startEscort = (state: GameState, escortId: string, targetId: string): EscortResult => {
  const escort = findUnit(state, escortId);
  const target = findUnit(state, targetId);
  if (escort === null) return { ok: false, error: "no-unit" };
  if (escort.owner !== state.currentPlayerId) return { ok: false, error: "not-your-unit" };
  if (NAVAL_ATTACK[escort.kind] === undefined) return { ok: false, error: "not-a-warship" };
  if (target === null || target.id === escort.id || target.owner !== escort.owner || UNIT_INFO[target.kind].domain !== "sea") {
    return { ok: false, error: "bad-target" };
  }
  if (escort.europe !== null) return { ok: false, error: "in-europe" };
  const marked = replaceUnit(state, escortId, (u) => ({
    ...u,
    escort: targetId,
    route: null,
    exploring: false,
    roadTo: null,
    sailHome: false,
    destination: null
  }));
  return { ok: true, state: followEscorted(marked, escortId) };
};

/** A escolta vai até o navio escoltado (se ele está no Novo Mundo). */
const followEscorted = (state: GameState, escortId: string): GameState => {
  const escort = findUnit(state, escortId);
  if (escort === null || escort.escort === null || escort.europe !== null || escort.repair > 0) return state;
  const target = findUnit(state, escort.escort);
  // Escoltado afundou: a escolta fica livre para novas ordens.
  if (target === null) return replaceUnit(state, escortId, (u) => ({ ...u, escort: null }));
  if (target.europe !== null || samePosition(target.position, escort.position)) return state;
  const moved = moveAlongPath(state, escortId, target.position);
  return moved.ok ? replaceUnit(moved.state, escortId, (u) => ({ ...u, destination: null })) : state;
};

/** No fim do turno, depois das rotas, cada escolta alcança o seu navio. */
export const runEscorts = (state: GameState, playerId: PlayerId): GameState =>
  state.units.filter((u) => u.owner === playerId && u.escort !== null).reduce((acc, u) => followEscorted(acc, u.id), state);
