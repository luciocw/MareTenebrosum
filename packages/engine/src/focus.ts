import { assignWork, findColony, releaseWork, workersOf } from "./colony.ts";
import { amountOf, BUILDING_INFO, BUILDINGS, buildingLevel, GOODS, tileGoods, type Good } from "./economy.ts";
import { neighbors, terrainAt } from "./map.ts";
import { bidPrice, type Market } from "./market.ts";
import { colonyProduction, type ColonyProduction } from "./production.ts";
import type { GameState, Job } from "./types.ts";

/** Foco da colônia: o que a distribuição automática de colonos privilegia. */
export const COLONY_FOCUSES = ["food", "trade", "liberty"] as const;
export type ColonyFocus = (typeof COLONY_FOCUSES)[number];

/** Cada unidade de comida em falta pesa mais que qualquer ganho: ninguém passa fome por causa do foco. */
const HUNGER_PENALTY = 1000;
/** Limite de trocas no acerto final. */
const MAX_REPAIR_ROUNDS = 20;

/** Quanto vale um turno de produção para o foco escolhido. */
const valueOf = (production: ColonyProduction, focus: ColonyFocus, market: Market | null): number => {
  const food = amountOf(production.net, "food");
  let value = food < 0 ? food * HUNGER_PENALTY : 0;
  const weight = (good: Good): number => {
    if (good === "food") return focus === "food" ? 3 : 0.5;
    if (focus === "trade") return market === null ? 1 : bidPrice(market, good);
    return focus === "food" ? 0.5 : 0.3;
  };
  for (const good of GOODS) value += amountOf(production.net, good) * weight(good);
  value += production.hammers;
  value += production.bells * (focus === "liberty" ? 20 : 1);
  value += production.crosses * 0.5;
  return value;
};

/** Todos os trabalhos que a colônia oferece: cada bem de cada tile em volta e cada prédio com vagas. */
const jobsOf = (state: GameState, colonyId: string): Job[] => {
  const colony = findColony(state, colonyId);
  if (colony === null) return [];
  const jobs: Job[] = [];
  for (const position of neighbors(state.map, colony.position)) {
    const terrain = terrainAt(state.map, position);
    if (terrain === null) continue;
    for (const good of tileGoods(terrain)) jobs.push({ kind: "tile", position, good });
  }
  for (const building of BUILDINGS) {
    if (buildingLevel(colony.buildings, building) > 0 && BUILDING_INFO[building].workerSlots > 0) jobs.push({ kind: "building", building });
  }
  return jobs;
};

export type FocusResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: "colony-not-found" | "not-your-unit" };

/**
 * Redistribui todos os colonos da colônia conforme o foco: a cada passo, escolhe o par
 * colono + trabalho que mais rende para o foco, sem deixar a comida ficar negativa quando há saída.
 * Quem não couber em nenhum trabalho volta para o que fazia.
 */
export const organizeColony = (state: GameState, colonyId: string, focus: ColonyFocus): FocusResult => {
  const colony = findColony(state, colonyId);
  if (colony === null) return { ok: false, error: "colony-not-found" };
  if (colony.owner !== state.currentPlayerId) return { ok: false, error: "not-your-unit" };
  const market = state.players.find((p) => p.id === colony.owner)?.market ?? null;
  const before = workersOf(state, colonyId);

  let current = state;
  for (const worker of before) {
    const released = releaseWork(current, worker.id);
    if (released.ok) current = released.state;
  }

  let waiting = before.map((u) => u.id);
  while (waiting.length > 0) {
    const jobs = jobsOf(current, colonyId);
    let best: { readonly state: GameState; readonly unitId: string; readonly value: number } | null = null;
    for (const unitId of waiting) {
      for (const job of jobs) {
        const trial = assignWork(current, unitId, colonyId, job);
        if (!trial.ok) continue;
        const live = findColony(trial.state, colonyId);
        if (live === null) continue;
        const value = valueOf(colonyProduction(trial.state, live), focus, market);
        if (best === null || value > best.value) best = { state: trial.state, unitId, value };
      }
    }
    if (best === null) break;
    const placed = best.unitId;
    current = best.state;
    waiting = waiting.filter((id) => id !== placed);
  }

  // Acerto final: troca um colono de trabalho por vez enquanto isso melhorar o resultado
  // (a escolha passo a passo às vezes deixa a comida negativa sem precisar).
  for (let round = 0; round < MAX_REPAIR_ROUNDS; round++) {
    const live = findColony(current, colonyId);
    if (live === null) break;
    const now = valueOf(colonyProduction(current, live), focus, market);
    let better: { readonly state: GameState; readonly value: number } | null = null;
    for (const worker of workersOf(current, colonyId)) {
      for (const job of jobsOf(current, colonyId)) {
        const trial = assignWork(current, worker.id, colonyId, job);
        if (!trial.ok) continue;
        const after = findColony(trial.state, colonyId);
        if (after === null) continue;
        const value = valueOf(colonyProduction(trial.state, after), focus, market);
        if (value > now && (better === null || value > better.value)) better = { state: trial.state, value };
      }
    }
    // Trocar dois colonos de lugar: põe o especialista onde ele rende mais.
    const workers = workersOf(current, colonyId);
    for (const a of workers) {
      for (const b of workers) {
        if (a.id >= b.id || a.work === null || b.work === null) continue;
        const freed = releaseWork(current, a.id);
        if (!freed.ok) continue;
        const first = assignWork(freed.state, b.id, colonyId, a.work.job);
        if (!first.ok) continue;
        const second = assignWork(first.state, a.id, colonyId, b.work.job);
        if (!second.ok) continue;
        const after = findColony(second.state, colonyId);
        if (after === null) continue;
        const value = valueOf(colonyProduction(second.state, after), focus, market);
        if (value > now && (better === null || value > better.value)) better = { state: second.state, value };
      }
    }
    if (better === null) break;
    current = better.state;
  }

  // Sem vaga em lugar nenhum: tenta devolver ao trabalho de antes.
  for (const unitId of waiting) {
    const old = before.find((u) => u.id === unitId)?.work?.job;
    if (old === undefined) continue;
    const back = assignWork(current, unitId, colonyId, old);
    if (back.ok) current = back.state;
  }
  return { ok: true, state: current };
};
