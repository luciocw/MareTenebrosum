/**
 * Imigração: quem espera nas docas da Europa para atravessar o mar.
 * - As docas têm sempre RECRUIT_POOL_SIZE candidatos variados, cada um com preço próprio.
 * - Servos contratados e condenados saem baratos, mas rendem menos nas oficinas.
 * - Especialistas custam mais e já sabem um ofício.
 * - As cruzes (fé) das capelas e igrejas trazem o primeiro da fila de graça.
 */
import type { Good } from "./economy.ts";
import { hashToUnit } from "./rng.ts";
import type { UnitOrigin } from "./types.ts";

export const RECRUIT_PROFILES = [
  "colonist",
  "servant",
  "convict",
  "farmer",
  "fisherman",
  "lumberjack",
  "miner",
  "trapper",
  "tobaccoPlanter",
  "cottonPlanter",
  "sugarPlanter",
  "pioneer",
  "distiller",
  "tobacconist",
  "weaver",
  "furTrader",
  "blacksmith",
  "gunsmith",
  "missionary"
] as const;

export type RecruitProfile = (typeof RECRUIT_PROFILES)[number];

export interface RecruitInfo {
  /** Multiplica o preço base de recrutamento. */
  readonly priceFactor: number;
  readonly skill: Good | null;
  readonly origin: UnitOrigin;
  /** Ferramentas que já vêm com ele (o pioneiro). */
  readonly tools: number;
  /** Peso no sorteio das docas. */
  readonly weight: number;
}

export const RECRUIT_INFO: Readonly<Record<RecruitProfile, RecruitInfo>> = {
  colonist: { priceFactor: 1, skill: null, origin: "free", tools: 0, weight: 5 },
  servant: { priceFactor: 0.55, skill: null, origin: "servant", tools: 0, weight: 4 },
  convict: { priceFactor: 0.35, skill: null, origin: "convict", tools: 0, weight: 3 },
  farmer: { priceFactor: 1.4, skill: "food", origin: "free", tools: 0, weight: 2 },
  fisherman: { priceFactor: 1.4, skill: "food", origin: "free", tools: 0, weight: 2 },
  lumberjack: { priceFactor: 1.3, skill: "lumber", origin: "free", tools: 0, weight: 2 },
  miner: { priceFactor: 1.3, skill: "ore", origin: "free", tools: 0, weight: 2 },
  trapper: { priceFactor: 1.3, skill: "furs", origin: "free", tools: 0, weight: 2 },
  tobaccoPlanter: { priceFactor: 1.4, skill: "tobacco", origin: "free", tools: 0, weight: 1 },
  cottonPlanter: { priceFactor: 1.4, skill: "cotton", origin: "free", tools: 0, weight: 1 },
  sugarPlanter: { priceFactor: 1.4, skill: "sugar", origin: "free", tools: 0, weight: 1 },
  pioneer: { priceFactor: 1.5, skill: null, origin: "free", tools: 60, weight: 2 },
  // Mestres de oficina: rendem o dobro na oficina do seu ofício.
  distiller: { priceFactor: 1.6, skill: "rum", origin: "free", tools: 0, weight: 1 },
  tobacconist: { priceFactor: 1.6, skill: "cigars", origin: "free", tools: 0, weight: 1 },
  weaver: { priceFactor: 1.6, skill: "cloth", origin: "free", tools: 0, weight: 1 },
  furTrader: { priceFactor: 1.6, skill: "coats", origin: "free", tools: 0, weight: 1 },
  blacksmith: { priceFactor: 1.7, skill: "tools", origin: "free", tools: 0, weight: 1 },
  gunsmith: { priceFactor: 1.8, skill: "muskets", origin: "free", tools: 0, weight: 1 },
  // Missionário: chega pronto para fundar missões.
  missionary: { priceFactor: 1.2, skill: null, origin: "free", tools: 0, weight: 2 }
};

/** Quantos candidatos esperam nas docas. */
export const RECRUIT_POOL_SIZE = 6;

/** Docas de uma partida nova: variadas e com opções baratas. */
export const STARTING_POOL: readonly RecruitProfile[] = ["colonist", "servant", "farmer", "convict", "lumberjack", "pioneer"];

/** Rendimento nas oficinas, paço e igreja, conforme a origem do colono. */
export const WORKSHOP_FACTOR: Readonly<Record<UnitOrigin, number>> = { free: 1, servant: 0.67, convict: 0.5, convert: 0.5 };

/** Convertidos conhecem a terra: +1 nos bens do campo (comida, peles e lavouras). */
export const CONVERT_FIELD_GOODS: ReadonlySet<Good> = new Set(["food", "furs", "cotton", "tobacco", "sugar", "lumber"]);

/** Cruzes (fé): toda colônia reza um pouco; pregadores na igreja rezam mais. */
export const BASE_CROSSES = 1;

/** Cruzes necessárias para o próximo imigrante gratuito. */
export const immigrationCost = (arrived: number): number => 60 + arrived * 30;

/** Sorteia um perfil de forma reproduzível, pelos pesos. */
export const drawRecruit = (...salt: number[]): RecruitProfile => {
  const total = RECRUIT_PROFILES.reduce((sum, profile) => sum + RECRUIT_INFO[profile].weight, 0);
  let roll = hashToUnit(...salt) * total;
  for (const profile of RECRUIT_PROFILES) {
    roll -= RECRUIT_INFO[profile].weight;
    if (roll < 0) return profile;
  }
  return "colonist";
};

/** Preço de um candidato, a partir do preço base do jogador. */
export const recruitCost = (basePrice: number, profile: RecruitProfile): number =>
  Math.round((basePrice * RECRUIT_INFO[profile].priceFactor) / 10) * 10;
