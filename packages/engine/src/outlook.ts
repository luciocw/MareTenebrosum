/**
 * Previsões da colônia, em turnos: quando cresce, quando termina a obra, o que falta
 * para ela e que bens vão transbordar do armazém. Só lê o estado; não muda nada.
 */
import { ARTILLERY_HAMMERS, ARTILLERY_TOOLS, assignWork, findColony, WAGON_HAMMERS } from "./colony.ts";
import { amountOf, GOODS, nextLevelCost, storageCapacity, type Good } from "./economy.ts";
import { colonyProduction, growthFood } from "./production.ts";
import type { Colony, GameState, Job } from "./types.ts";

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

/** O que muda no saldo da colônia: um bem, martelos, sinos ou cruzes. */
export type PreviewKey = Good | "hammers" | "bells" | "crosses";

export interface PreviewChange {
  readonly key: PreviewKey;
  readonly before: number;
  readonly after: number;
}

const balanceOf = (state: GameState, colony: Colony): ReadonlyMap<PreviewKey, number> => {
  const production = colonyProduction(state, colony);
  const balance = new Map<PreviewKey, number>();
  for (const good of GOODS) balance.set(good, amountOf(production.net, good));
  balance.set("hammers", production.hammers);
  balance.set("bells", production.bells);
  balance.set("crosses", production.crosses);
  return balance;
};

/**
 * Prévia de realocação: o que muda no saldo da colônia se este colono for para
 * este trabalho. Devolve só o que muda; null se a troca não é permitida.
 */
export const previewAssignment = (state: GameState, unitId: string, colonyId: string, job: Job): readonly PreviewChange[] | null => {
  const colony = findColony(state, colonyId);
  if (colony === null) return null;
  const moved = assignWork(state, unitId, colonyId, job);
  if (!moved.ok) return null;
  const after = findColony(moved.state, colonyId);
  if (after === null) return null;
  const before = balanceOf(state, colony);
  const next = balanceOf(moved.state, after);
  const changes: PreviewChange[] = [];
  for (const [key, value] of before) {
    const nextValue = next.get(key) ?? 0;
    if (nextValue !== value) changes.push({ key, before: value, after: nextValue });
  }
  return changes;
};
