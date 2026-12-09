/**
 * Troca e venda de colônias entre o jogador e uma potência rival.
 * A IA avalia cada colônia pelo tamanho (gente, prédios, armazém) e pela
 * distância das colônias dela: perto vale mais, longe vale menos.
 */
import { workersOf } from "./colony.ts";
import { atWar, PEACE_TENSION, raiseTension, relationOf } from "./diplomacy.ts";
import { amountOf, GOODS } from "./economy.ts";
import { chebyshevDistance, samePosition } from "./map.ts";
import { bidPrice } from "./market.ts";
import { UNIT_INFO } from "./rules.ts";
import type { Colony, GameState, PlayerId } from "./types.ts";

/** Valor base de uma colônia, mais o de cada colono e de cada nível de prédio. */
export const COLONY_BASE_VALUE = 600;
export const VALUE_PER_WORKER = 400;
export const VALUE_PER_BUILDING_LEVEL = 120;
/** A IA cobra este tanto a mais para vender uma colônia dela. */
export const SELLER_PREMIUM = 1.5;
/** Numa troca, o que a IA recebe precisa valer este tanto a mais do que o que entrega. */
export const SWAP_MARGIN = 1.2;
/** Negócio fechado acalma a relação. */
export const DEAL_RELIEF = 5;
/** Distância a partir da qual a colônia está "perto" das da IA. */
const NEAR = 6;

export type DealError =
  | "no-colony"
  | "not-yours"
  | "not-theirs"
  | "not-at-peace"
  | "too-tense"
  | "last-colony"
  | "their-last-colony"
  | "not-interested"
  | "cannot-afford"
  | "not-enough-gold"
  | "independent";

export type DealResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: DealError };

const fail = (error: DealError): DealResult => ({ ok: false, error });

/** Quanto a colônia vale em si: gente, prédios e o que há no armazém. */
const intrinsicValue = (state: GameState, colony: Colony): number => {
  const owner = state.players.find((p) => p.id === colony.owner);
  const people = workersOf(state, colony.id).length * VALUE_PER_WORKER;
  const buildings = Object.values(colony.buildings).reduce((sum, level) => sum + level, 0) * VALUE_PER_BUILDING_LEVEL;
  const goods = owner === undefined ? 0 : GOODS.reduce((sum, good) => sum + amountOf(colony.storage, good) * bidPrice(owner.market, good), 0);
  return COLONY_BASE_VALUE + people + buildings + goods;
};

/** Quanto a colônia vale para esta potência: perto das colônias dela vale mais. */
export const colonyValueFor = (state: GameState, colony: Colony, buyer: PlayerId): number => {
  const own = state.colonies.filter((c) => c.owner === buyer && c.id !== colony.id);
  const nearest = Math.min(...own.map((c) => chebyshevDistance(c.position, colony.position)), Number.POSITIVE_INFINITY);
  const proximity = nearest <= NEAR ? 1.3 : nearest <= NEAR * 2 ? 1 : 0.6;
  return Math.round(intrinsicValue(state, colony) * proximity);
};

const canTalk = (state: GameState, a: PlayerId, b: PlayerId): DealError | null => {
  if (atWar(state, a, b)) return "not-at-peace";
  if ((relationOf(state, a, b)?.tension ?? 100) >= PEACE_TENSION) return "too-tense";
  const human = state.players.find((p) => p.id === a);
  if (human?.independence === "declared") return "independent";
  return null;
};

/** A colônia muda de dono com quem trabalha nela e as unidades de terra no lugar (os navios ficam). */
const transfer = (state: GameState, colony: Colony, newOwner: PlayerId): GameState => ({
  ...state,
  colonies: state.colonies.map((c) => (c.id === colony.id ? { ...c, owner: newOwner, construction: null } : c)),
  units: state.units.map((u) => {
    const works = u.work?.colonyId === colony.id;
    const standing = u.europe === null && u.carriedBy === null && UNIT_INFO[u.kind].domain === "land" && samePosition(u.position, colony.position);
    if (!works && !standing) return u;
    return { ...u, owner: newOwner, destination: null, route: null, exploring: false, roadTo: null, fortified: false, task: null };
  })
});

const payment = (state: GameState, from: PlayerId, to: PlayerId, gold: number): GameState => ({
  ...state,
  players: state.players.map((p) => (p.id === from ? { ...p, gold: p.gold - gold } : p.id === to ? { ...p, gold: p.gold + gold } : p))
});

/** Quanto a rival paga por uma colônia do jogador, ou o motivo de não comprar. */
export const saleOffer = (state: GameState, colonyId: string, rivalId: PlayerId): { readonly price: number } | { readonly error: DealError } => {
  const colony = state.colonies.find((c) => c.id === colonyId);
  if (colony === undefined) return { error: "no-colony" };
  if (colony.owner !== state.currentPlayerId) return { error: "not-yours" };
  const blocked = canTalk(state, colony.owner, rivalId);
  if (blocked !== null) return { error: blocked };
  if (state.colonies.filter((c) => c.owner === colony.owner).length <= 1) return { error: "last-colony" };
  const price = colonyValueFor(state, colony, rivalId);
  const rival = state.players.find((p) => p.id === rivalId);
  if (rival === undefined || rival.gold < price) return { error: "cannot-afford" };
  return { price };
};

/** Vende uma colônia do jogador à rival. */
export const sellColony = (state: GameState, colonyId: string, rivalId: PlayerId): DealResult => {
  const offer = saleOffer(state, colonyId, rivalId);
  if ("error" in offer) return fail(offer.error);
  const colony = state.colonies.find((c) => c.id === colonyId);
  if (colony === undefined) return fail("no-colony");
  const sold = transfer(payment(state, rivalId, colony.owner, offer.price), colony, rivalId);
  return { ok: true, state: raiseTension(sold, colony.owner, rivalId, -DEAL_RELIEF) };
};

/** Quanto a rival pede por uma colônia dela, ou o motivo de não vender. */
export const purchaseAsk = (state: GameState, colonyId: string): { readonly price: number } | { readonly error: DealError } => {
  const colony = state.colonies.find((c) => c.id === colonyId);
  if (colony === undefined) return { error: "no-colony" };
  const buyer = state.currentPlayerId;
  if (colony.owner === buyer) return { error: "not-theirs" };
  const blocked = canTalk(state, buyer, colony.owner);
  if (blocked !== null) return { error: blocked };
  if (state.colonies.filter((c) => c.owner === colony.owner).length <= 1) return { error: "their-last-colony" };
  return { price: Math.round(colonyValueFor(state, colony, colony.owner) * SELLER_PREMIUM) };
};

/** Compra uma colônia da rival. */
export const buyColony = (state: GameState, colonyId: string): DealResult => {
  const ask = purchaseAsk(state, colonyId);
  if ("error" in ask) return fail(ask.error);
  const colony = state.colonies.find((c) => c.id === colonyId);
  const buyer = state.players.find((p) => p.id === state.currentPlayerId);
  if (colony === undefined || buyer === undefined) return fail("no-colony");
  if (buyer.gold < ask.price) return fail("not-enough-gold");
  const bought = transfer(payment(state, buyer.id, colony.owner, ask.price), colony, buyer.id);
  return { ok: true, state: raiseTension(bought, buyer.id, colony.owner, -DEAL_RELIEF) };
};

/** Troca uma colônia do jogador por uma da rival; a IA só aceita se sair ganhando. */
export const swapColonies = (state: GameState, mineId: string, theirsId: string): DealResult => {
  const mine = state.colonies.find((c) => c.id === mineId);
  const theirs = state.colonies.find((c) => c.id === theirsId);
  if (mine === undefined || theirs === undefined) return fail("no-colony");
  if (mine.owner !== state.currentPlayerId) return fail("not-yours");
  if (theirs.owner === state.currentPlayerId) return fail("not-theirs");
  const blocked = canTalk(state, mine.owner, theirs.owner);
  if (blocked !== null) return fail(blocked);
  const gain = colonyValueFor(state, mine, theirs.owner);
  const loss = colonyValueFor(state, theirs, theirs.owner);
  if (gain < loss * SWAP_MARGIN) return fail("not-interested");
  const swapped = transfer(transfer(state, mine, theirs.owner), theirs, mine.owner);
  return { ok: true, state: raiseTension(swapped, mine.owner, theirs.owner, -DEAL_RELIEF) };
};
