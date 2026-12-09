/**
 * Exploração automática: a unidade caminha (ou navega) sozinha até a borda do
 * desconhecido mais próxima, turno após turno, revelando o mapa.
 */
import { isExplored } from "./fog.ts";
import { chebyshevDistance, isWaterAt, neighbors, positionOf, samePosition } from "./map.ts";
import { findPath, isForeignOccupied, moveAlongPath } from "./movement.ts";
import { settlementAt } from "./natives.ts";
import { hashToUnit, idNumber } from "./rng.ts";
import { UNIT_INFO } from "./rules.ts";
import type { GameEvent, GameState, Position, Unit } from "./types.ts";
import { findUnit, replaceUnit } from "./units.ts";

/** Quantos destinos candidatos testar com o caminho completo (os mais próximos). */
const CANDIDATES = 12;

export type ExploreError = "no-unit" | "not-your-unit" | "carried" | "working" | "in-europe" | "nothing-to-explore";
export type ExploreResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: ExploreError };

/** Tiles conhecidos, que a unidade pode pisar, com algo desconhecido ao lado. */
const frontier = (state: GameState, unit: Unit): Position[] => {
  const sea = UNIT_INFO[unit.kind].domain === "sea";
  const result: Position[] = [];
  for (let index = 0; index < state.map.tiles.length; index++) {
    const position = positionOf(state.map, index);
    if (!isExplored(state, unit.owner, position) || samePosition(position, unit.position)) continue;
    if (isWaterAt(state.map, position) !== sea) continue;
    if (settlementAt(state, position) !== null || isForeignOccupied(state, unit.owner, position)) continue;
    if (neighbors(state.map, position).some((p) => !isExplored(state, unit.owner, p))) result.push(position);
  }
  return result;
};

/** Próximo destino: um dos pontos de fronteira mais próximos que tenha caminho (com um toque de acaso). */
const nextTarget = (state: GameState, unit: Unit): Position | null => {
  const ranked = frontier(state, unit)
    .map((position, i) => ({
      position,
      score: chebyshevDistance(position, unit.position) + hashToUnit(state.seed, state.turn, i, idNumber(unit.id)) * 2
    }))
    .sort((a, b) => a.score - b.score)
    .slice(0, CANDIDATES);
  for (const { position } of ranked) {
    const path = findPath(state, unit.id, position);
    if (path !== null && path.length > 0) return position;
  }
  return null;
};

/** Um passo de exploração: anda rumo à fronteira; sem fronteira alcançável, para e avisa. */
export const exploreStep = (state: GameState, unitId: string): { state: GameState; events: GameEvent[] } => {
  const unit = findUnit(state, unitId);
  if (unit === null || !unit.exploring || unit.europe !== null || unit.carriedBy !== null) return { state, events: [] };
  const target = nextTarget(state, unit);
  if (target === null) {
    return {
      state: replaceUnit(state, unitId, (u) => ({ ...u, exploring: false, destination: null })),
      events: [{ kind: "explorationDone", unitId }]
    };
  }
  const moved = moveAlongPath(state, unitId, target);
  if (!moved.ok) return { state: replaceUnit(state, unitId, (u) => ({ ...u, exploring: false, destination: null })), events: [] };
  // O destino é refeito a cada turno: a fronteira muda conforme o mapa é revelado.
  return { state: replaceUnit(moved.state, unitId, (u) => ({ ...u, destination: null })), events: [] };
};

/** Põe a unidade para explorar sozinha (e já dá o primeiro passo). */
export const startExploring = (state: GameState, unitId: string): ExploreResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return { ok: false, error: "no-unit" };
  if (unit.owner !== state.currentPlayerId) return { ok: false, error: "not-your-unit" };
  if (unit.carriedBy !== null) return { ok: false, error: "carried" };
  if (unit.work !== null) return { ok: false, error: "working" };
  if (unit.europe !== null) return { ok: false, error: "in-europe" };
  const marked = replaceUnit(state, unitId, (u) => ({
    ...u,
    exploring: true,
    route: null,
    sailHome: false,
    fortified: false,
    task: null,
    destination: null
  }));
  const step = exploreStep(marked, unitId);
  if (step.events.length > 0) return { ok: false, error: "nothing-to-explore" };
  return { ok: true, state: step.state };
};
