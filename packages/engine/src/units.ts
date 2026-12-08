import { samePosition } from "./map.ts";
import { UNIT_INFO, type UnitKind } from "./rules.ts";
import type { GameState, PlayerId, Position, Unit } from "./types.ts";

export const findUnit = (state: GameState, unitId: string): Unit | null =>
  state.units.find((unit) => unit.id === unitId) ?? null;

export const unitsAt = (state: GameState, position: Position): Unit[] =>
  state.units.filter((unit) => samePosition(unit.position, position));

export const cargoOf = (state: GameState, transportId: string): Unit[] =>
  state.units.filter((unit) => unit.carriedBy === transportId);

/** Um navio do jogador nesta posição que ainda tem espaço, se houver. */
export const transportWithSpaceAt = (state: GameState, owner: PlayerId, position: Position): Unit | null =>
  state.units.find(
    (unit) =>
      unit.owner === owner &&
      samePosition(unit.position, position) &&
      UNIT_INFO[unit.kind].cargoSlots > cargoOf(state, unit.id).length
  ) ?? null;

export const replaceUnit = (state: GameState, unitId: string, update: (unit: Unit) => Unit): GameState => ({
  ...state,
  units: state.units.map((unit) => (unit.id === unitId ? update(unit) : unit))
});

export interface NewUnit {
  readonly kind: UnitKind;
  readonly owner: PlayerId;
  readonly position: Position;
  readonly carriedBy?: string;
}

/** Cria uma unidade com movimentos cheios e devolve o estado e o id. */
export const addUnit = (state: GameState, spec: NewUnit): { state: GameState; unitId: string } => {
  const unitId = `u${state.nextUnitId}`;
  const unit: Unit = {
    id: unitId,
    kind: spec.kind,
    owner: spec.owner,
    position: spec.position,
    movesLeft: UNIT_INFO[spec.kind].moves,
    carriedBy: spec.carriedBy ?? null,
    destination: null,
    work: null
  };
  return {
    state: { ...state, units: [...state.units, unit], nextUnitId: state.nextUnitId + 1 },
    unitId
  };
};
