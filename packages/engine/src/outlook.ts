/**
 * Previsões da colônia, em turnos: quando cresce, quando termina a obra, o que falta
 * para ela e que bens vão transbordar do armazém. Só lê o estado; não muda nada.
 */
import { ARTILLERY_HAMMERS, ARTILLERY_TOOLS, WAGON_HAMMERS } from "./colony.ts";
import { amountOf, GOODS, nextLevelCost, storageCapacity, type Good } from "./economy.ts";
import { colonyProduction, growthFood } from "./production.ts";
import type { Colony, GameState } from "./types.ts";

/** Até quantos turnos à frente vale avisar que o armazém enche. */
export const OVERFLOW_HORIZON = 5;

export interface ConstructionOutlook {
  /** Turnos até juntar os martelos (0 = já tem), ou null sem martelos entrando. */
  readonly turns: number | null;
  /** Ferramentas que ainda faltam no armazém para concluir. */
  readonly toolsMissing: number;
}

export interface ColonyOutlook {
  /** Turnos até nascer um colono, ou null se a comida não sobra (ou faltam bens de conforto). */
  readonly growthIn: number | null;
  /** A colônia está insatisfeita: não cresce até chegarem os bens que pede. */
  readonly wanting: boolean;
  readonly construction: ConstructionOutlook | null;
  /** Bens que passam da capacidade em até OVERFLOW_HORIZON turnos (e se perdem). */
  readonly overflow: readonly { readonly good: Good; readonly turns: number }[];
}

const turnsToReach = (missing: number, perTurn: number): number | null => {
  if (missing <= 0) return 0;
  if (perTurn <= 0) return null;
  return Math.ceil(missing / perTurn);
};

const constructionCost = (colony: Colony): { readonly hammers: number; readonly tools: number } | null => {
  if (colony.construction === null) return null;
  if (colony.construction === "wagon") return { hammers: WAGON_HAMMERS, tools: 0 };
  if (colony.construction === "artillery") return { hammers: ARTILLERY_HAMMERS, tools: ARTILLERY_TOOLS };
  return nextLevelCost(colony.buildings, colony.construction);
};

export const colonyOutlook = (state: GameState, colony: Colony): ColonyOutlook => {
  const production = colonyProduction(state, colony);
  const food = amountOf(colony.storage, "food");
  const foodNet = amountOf(production.net, "food");
  const wanting = !production.needs.met;
  const growthIn = wanting || foodNet <= 0 ? null : Math.max(1, turnsToReach(growthFood(state, colony) - food, foodNet) ?? 1);

  const cost = constructionCost(colony);
  const construction =
    cost === null
      ? null
      : {
          turns: turnsToReach(cost.hammers - colony.hammers, production.hammers),
          toolsMissing: Math.max(0, cost.tools - amountOf(colony.storage, "tools"))
        };

  const capacity = storageCapacity(colony.buildings);
  const overflow = GOODS.filter((good) => good !== "food").flatMap((good) => {
    const net = amountOf(production.net, good);
    const turns = turnsToReach(capacity - amountOf(colony.storage, good) + 1, net);
    return turns !== null && turns > 0 && turns <= OVERFLOW_HORIZON ? [{ good, turns }] : [];
  });

  return { growthIn, wanting, construction, overflow };
};
