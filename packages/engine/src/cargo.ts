import { colonyAt, replaceColony } from "./colony.ts";
import { addAmounts, amountOf, goodAmount, type Good, type GoodAmounts } from "./economy.ts";
import { UNIT_INFO } from "./rules.ts";
import type { GameState, Unit } from "./types.ts";
import { CARGO_SLOT_SIZE, findUnit, freeSlots, replaceUnit } from "./units.ts";

export type CargoError =
  | "unit-not-found"
  | "not-your-unit"
  | "not-a-ship"
  | "not-in-port"
  | "no-goods"
  | "no-space";

export type CargoResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: CargoError };

const fail = (error: CargoError): CargoResult => ({ ok: false, error });

/** Quanto mais deste bem cabe no navio (completa o espaço já iniciado + espaços livres). */
export const roomFor = (state: GameState, ship: Unit, good: Good): number => {
  const carried = amountOf(ship.goods, good);
  const partial = carried % CARGO_SLOT_SIZE === 0 ? 0 : CARGO_SLOT_SIZE - (carried % CARGO_SLOT_SIZE);
  return partial + Math.max(0, freeSlots(state, ship)) * CARGO_SLOT_SIZE;
};

const shipInOwnPort = (state: GameState, shipId: string): { ship: Unit; colonyId: string } | CargoError => {
  const ship = findUnit(state, shipId);
  if (ship === null) return "unit-not-found";
  if (ship.owner !== state.currentPlayerId) return "not-your-unit";
  if (UNIT_INFO[ship.kind].cargoSlots === 0) return "not-a-ship";
  const colony = colonyAt(state, ship.position);
  if (ship.europe !== null || colony === null || colony.owner !== ship.owner) return "not-in-port";
  return { ship, colonyId: colony.id };
};

export const changeShipGoods = (state: GameState, shipId: string, delta: GoodAmounts): GameState =>
  replaceUnit(state, shipId, (unit) => ({ ...unit, goods: addAmounts(unit.goods, delta) }));

/** Embarca bens do armazém da colônia no navio atracado. */
export const loadGoods = (state: GameState, shipId: string, good: Good, amount: number): CargoResult => {
  const found = shipInOwnPort(state, shipId);
  if (typeof found === "string") return fail(found);
  const colony = colonyAt(state, found.ship.position);
  if (colony === null) return fail("not-in-port");
  const moved = Math.min(amount, amountOf(colony.storage, good), roomFor(state, found.ship, good));
  if (amountOf(colony.storage, good) <= 0) return fail("no-goods");
  if (moved <= 0) return fail("no-space");
  const loaded = changeShipGoods(state, shipId, goodAmount(good, moved));
  return { ok: true, state: replaceColony(loaded, found.colonyId, (c) => ({ ...c, storage: addAmounts(c.storage, goodAmount(good, -moved)) })) };
};

/** Descarrega bens do navio no armazém da colônia. */
export const unloadGoods = (state: GameState, shipId: string, good: Good, amount: number): CargoResult => {
  const found = shipInOwnPort(state, shipId);
  if (typeof found === "string") return fail(found);
  const moved = Math.min(amount, amountOf(found.ship.goods, good));
  if (moved <= 0) return fail("no-goods");
  const unloaded = changeShipGoods(state, shipId, goodAmount(good, -moved));
  return { ok: true, state: replaceColony(unloaded, found.colonyId, (c) => ({ ...c, storage: addAmounts(c.storage, goodAmount(good, moved)) })) };
};
