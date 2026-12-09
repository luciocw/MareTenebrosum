import { isFrozen, isStormy } from "./seasons.ts";
import { hasEffect } from "./fathers.ts";
import { samePosition } from "./map.ts";
import { amountOf, GOODS } from "./economy.ts";
import { MOVE_STEP, UNIT_INFO, type UnitKind, hasNationBonus } from "./rules.ts";
import type { GameState, PlayerId, Position, Unit, Voyage, UnitOrigin } from "./types.ts";

/** Quanto de um bem cabe num espaço de porão. */
export const CARGO_SLOT_SIZE = 100;

export const findUnit = (state: GameState, unitId: string): Unit | null =>
  state.units.find((unit) => unit.id === unitId) ?? null;

/** Unidades no Novo Mundo nesta posição (quem está na Europa não conta). */
export const unitsAt = (state: GameState, position: Position): Unit[] =>
  state.units.filter((unit) => unit.europe === null && samePosition(unit.position, position));

export const cargoOf = (state: GameState, transportId: string): Unit[] =>
  state.units.filter((unit) => unit.carriedBy === transportId);

/** Espaços de porão ocupados: cada unidade e cada 100 de um bem ocupam um. */
export const slotsUsed = (state: GameState, ship: Unit): number =>
  cargoOf(state, ship.id).length + GOODS.reduce((sum, good) => sum + Math.ceil(amountOf(ship.goods, good) / CARGO_SLOT_SIZE), 0);

export const freeSlots = (state: GameState, ship: Unit): number => UNIT_INFO[ship.kind].cargoSlots - slotsUsed(state, ship);

/** Um navio do jogador nesta posição que ainda tem espaço, se houver. */
export const transportWithSpaceAt = (state: GameState, owner: PlayerId, position: Position): Unit | null =>
  state.units.find(
    (unit) =>
      unit.owner === owner &&
      unit.europe === null &&
      samePosition(unit.position, position) &&
      UNIT_INFO[unit.kind].passengers &&
      freeSlots(state, unit) > 0
  ) ?? null;

/** Movimento por turno, com o bônus português nos navios. */
export const maxMoves = (state: GameState, unit: Unit): number => {
  const base = UNIT_INFO[unit.kind].moves;
  const player = state.players.find((p) => p.id === unit.owner);
  const sea = UNIT_INFO[unit.kind].domain === "sea";
  // Portugal: navios mais rápidos. Fernão Dias no conselho: marchas mais longas em terra.
  const navigator = hasNationBonus(player?.nation, "navigator") && sea ? MOVE_STEP : 0;
  const bandeirante = hasEffect(player, "march") && !sea ? MOVE_STEP : 0;
  // Clima: inverno rigoroso atrasa quem anda; tempestades atrasam navios.
  const weather = (!sea && isFrozen(state, unit.position)) || (sea && isStormy(state)) ? MOVE_STEP : 0;
  return Math.max(MOVE_STEP, base + navigator + bandeirante - weather);
};

export const replaceUnit = (state: GameState, unitId: string, update: (unit: Unit) => Unit): GameState => ({
  ...state,
  units: state.units.map((unit) => (unit.id === unitId ? update(unit) : unit))
});

export interface NewUnit {
  readonly kind: UnitKind;
  readonly owner: PlayerId;
  readonly position: Position;
  readonly carriedBy?: string;
  readonly origin?: UnitOrigin;
  readonly europe?: Voyage;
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
    work: null,
    europe: spec.europe ?? null,
    goods: {},
    skill: null,
    fortified: false,
    task: null,
    origin: spec.origin ?? "free",
    route: null,
    sailHome: false,
    exploring: false,
    roadTo: null,
    practice: null,
    service: 0,
    repair: 0,
    escort: null,
    veteran: false
  };
  const withMoves: Unit = { ...unit, movesLeft: maxMoves(state, unit) };
  return {
    state: { ...state, units: [...state.units, withMoves], nextUnitId: state.nextUnitId + 1 },
    unitId
  };
};
