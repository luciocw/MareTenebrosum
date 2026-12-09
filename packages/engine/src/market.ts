/**
 * Mercado europeu: preços por bem que caem quando se vende muito e sobem
 * quando se compra. Cada nação tem o seu mercado.
 */
import { hasNationBonus } from "./rules.ts";
import { amountOf, GOODS, type Good, type GoodAmounts } from "./economy.ts";
import type { NationId } from "./rules.ts";

export interface MarketPrice {
  /** Quanto a Europa paga por unidade vendida. */
  readonly bid: number;
  /** Unidades vendidas (positivo) ou compradas (negativo) desde a última mudança de preço. */
  readonly pressure: number;
}

export type Market = Readonly<Partial<Record<Good, MarketPrice>>>;

interface GoodTerms {
  readonly bid: number;
  /** Diferença entre o preço de compra e o de venda. */
  readonly spread: number;
  /** Quantas unidades vendidas (ou compradas) mexem o preço em 1. */
  readonly elasticity: number;
}

/** Preços iniciais. Matéria-prima vale pouco; manufatura vale muito. */
export const GOOD_TERMS: Readonly<Record<Good, GoodTerms>> = {
  food: { bid: 1, spread: 6, elasticity: 600 },
  sugar: { bid: 4, spread: 2, elasticity: 400 },
  tobacco: { bid: 5, spread: 2, elasticity: 400 },
  cotton: { bid: 3, spread: 2, elasticity: 400 },
  furs: { bid: 4, spread: 2, elasticity: 400 },
  lumber: { bid: 1, spread: 1, elasticity: 600 },
  ore: { bid: 3, spread: 2, elasticity: 400 },
  rum: { bid: 11, spread: 1, elasticity: 300 },
  cigars: { bid: 11, spread: 1, elasticity: 300 },
  cloth: { bid: 11, spread: 1, elasticity: 300 },
  coats: { bid: 11, spread: 1, elasticity: 300 },
  tools: { bid: 1, spread: 1, elasticity: 300 },
  muskets: { bid: 2, spread: 1, elasticity: 300 }
};

export const MIN_PRICE = 1;
export const MAX_PRICE = 30;
/** A cada quantos turnos os preços voltam 1 ponto em direção ao inicial. */
export const MARKET_RECOVERY_TURNS = 5;

/** Bônus holandês: o mercado reage à metade da velocidade. */
const elasticityFor = (nation: NationId, good: Good): number =>
  GOOD_TERMS[good].elasticity * (hasNationBonus(nation, "market") ? 2 : 1);

export const priceOf = (market: Market, good: Good): MarketPrice =>
  market[good] ?? { bid: GOOD_TERMS[good].bid, pressure: 0 };

export const bidPrice = (market: Market, good: Good): number => priceOf(market, good).bid;

export const askPrice = (market: Market, good: Good): number => priceOf(market, good).bid + GOOD_TERMS[good].spread;

const withPrice = (market: Market, good: Good, price: MarketPrice): Market => {
  const next: Partial<Record<Good, MarketPrice>> = { ...market };
  next[good] = price;
  return next;
};

/** Registra uma venda (amount > 0) ou compra (amount < 0) e ajusta o preço. */
export const applyTrade = (market: Market, nation: NationId, good: Good, amount: number): Market => {
  const elasticity = elasticityFor(nation, good);
  let { bid, pressure } = priceOf(market, good);
  pressure += amount;
  while (pressure >= elasticity && bid > MIN_PRICE) {
    bid -= 1;
    pressure -= elasticity;
  }
  while (pressure <= -elasticity && bid < MAX_PRICE) {
    bid += 1;
    pressure += elasticity;
  }
  // No piso ou no teto, a pressão não se acumula sem fim.
  pressure = Math.max(-elasticity, Math.min(elasticity, pressure));
  return withPrice(market, good, { bid, pressure });
};

/** Com o tempo, os preços voltam devagar ao normal. */
export const recoverMarket = (market: Market): Market => {
  let next = market;
  for (const good of GOODS) {
    const { bid, pressure } = priceOf(market, good);
    const base = GOOD_TERMS[good].bid;
    if (bid === base) continue;
    next = withPrice(next, good, { bid: bid + Math.sign(base - bid), pressure: Math.trunc(pressure / 2) });
  }
  return next;
};

/** Valor de uma carga a preço de venda, sem impostos. */
export const cargoValue = (market: Market, goods: GoodAmounts): number =>
  GOODS.reduce((sum, good) => sum + amountOf(goods, good) * bidPrice(market, good), 0);
