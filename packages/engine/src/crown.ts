/**
 * Pedidos da Coroa: de tempos em tempos o Rei pede algo com prazo curto.
 * Cumprir rende ouro ou um imposto menor; falhar (ou recusar) sobe o imposto.
 */
import { MAX_TAX_RATE } from "./europe.ts";
import { hashToUnit } from "./rng.ts";
import type { CrownRequest, GameEvent, GameState, Player, PlayerId } from "./types.ts";

/** Nenhum pedido antes deste turno, e no máximo um a cada CROWN_GAP turnos. */
export const CROWN_FIRST_TURN = 10;
export const CROWN_GAP = 15;
/** Chance por turno, depois do intervalo. */
export const CROWN_CHANCE = 0.2;
/** Turnos para cumprir. */
export const CROWN_TURNS = 10;
/** Pontos de imposto a mais quando o pedido falha; recusar custa 1. */
export const CROWN_FAIL_TAX = 2;
export const CROWN_REFUSE_TAX = 1;

export type CrownError = "no-request" | "already-accepted";
export type CrownResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: CrownError };

const roll = (state: GameState, playerId: PlayerId, salt: number): number => hashToUnit(state.seed, state.turn, playerId.length, salt, 4747);

const population = (state: GameState, playerId: PlayerId): number => state.units.filter((u) => u.owner === playerId && u.work !== null).length;
const colonyCount = (state: GameState, playerId: PlayerId): number => state.colonies.filter((c) => c.owner === playerId).length;
const exploredCount = (player: Player): number => player.explored.reduce((sum, seen) => sum + seen, 0);

/** Quanto do pedido já foi feito (na mesma unidade do alvo). */
export const crownProgress = (state: GameState, player: Player): number => {
  const request = player.crownRequest;
  if (request === null) return 0;
  switch (request.kind) {
    case "ship":
      return request.progress;
    case "found":
      return Math.max(0, colonyCount(state, player.id) - request.baseline);
    case "grow":
      return Math.max(0, population(state, player.id) - request.baseline);
    case "explore":
      return Math.max(0, exploredCount(player) - request.baseline);
  }
};

const updateRequest = (state: GameState, playerId: PlayerId, update: (p: Player) => Player): GameState => ({
  ...state,
  players: state.players.map((p) => (p.id === playerId ? update(p) : p))
});

/** Começo do turno: talvez um pedido novo, e confere se o atual foi cumprido ou venceu. */
export const runCrownRequests = (state: GameState, playerId: PlayerId): { state: GameState; events: GameEvent[] } => {
  const player = state.players.find((p) => p.id === playerId);
  if (player === undefined || player.independence !== "colony") return { state, events: [] };
  const request = player.crownRequest;

  if (request !== null && request.accepted) {
    if (crownProgress(state, player) >= request.target) {
      const done = updateRequest(state, playerId, (p) => ({
        ...p,
        crownRequest: null,
        gold: p.gold + request.rewardGold,
        taxRate: Math.max(0, p.taxRate - request.rewardTax)
      }));
      return { state: done, events: [{ kind: "crownRequestDone", playerId, gold: request.rewardGold, tax: request.rewardTax }] };
    }
    if (state.turn > request.due) {
      const failed = updateRequest(state, playerId, (p) => ({ ...p, crownRequest: null, taxRate: Math.min(MAX_TAX_RATE, p.taxRate + CROWN_FAIL_TAX) }));
      return { state: failed, events: [{ kind: "crownRequestFailed", playerId, tax: CROWN_FAIL_TAX }] };
    }
    return { state, events: [] };
  }
  if (request !== null) return { state, events: [] };
  if (state.turn < CROWN_FIRST_TURN || state.turn - player.lastCrownRequest < CROWN_GAP || roll(state, playerId, 1) >= CROWN_CHANCE) return { state, events: [] };
  if (colonyCount(state, playerId) === 0) return { state, events: [] };

  const pick = roll(state, playerId, 2);
  const tradeGoods = ["sugar", "tobacco", "cotton", "furs", "rum", "cigars", "cloth", "coats"] as const;
  const good = tradeGoods[Math.floor(roll(state, playerId, 3) * tradeGoods.length)] ?? "furs";
  const goldReward = roll(state, playerId, 4) < 0.5;
  const base: Omit<CrownRequest, "kind" | "good" | "target" | "baseline"> = {
    progress: 0,
    due: state.turn + CROWN_TURNS,
    rewardGold: goldReward ? 200 + Math.floor(roll(state, playerId, 5) * 4) * 100 : 0,
    rewardTax: goldReward ? 0 : 2,
    accepted: false
  };
  const pop = population(state, playerId);
  const next: CrownRequest =
    pick < 0.4
      ? { ...base, kind: "ship", good, target: 100, baseline: 0 }
      : pick < 0.6
        ? { ...base, kind: "found", good: null, target: 1, baseline: colonyCount(state, playerId) }
        : pick < 0.8
          ? { ...base, kind: "grow", good: null, target: Math.max(2, Math.ceil(pop / 5)), baseline: pop }
          : { ...base, kind: "explore", good: null, target: 40, baseline: exploredCount(player) };
  return { state: updateRequest(state, playerId, (p) => ({ ...p, crownRequest: next, lastCrownRequest: state.turn })), events: [] };
};

/** Responder à carta do Rei: aceitar começa a contar; recusar custa um ponto de imposto. */
export const answerCrownRequest = (state: GameState, playerId: PlayerId, accept: boolean): CrownResult => {
  const player = state.players.find((p) => p.id === playerId);
  const request = player?.crownRequest ?? null;
  if (player === undefined || request === null) return { ok: false, error: "no-request" };
  if (request.accepted) return { ok: false, error: "already-accepted" };
  if (accept) return { ok: true, state: updateRequest(state, playerId, (p) => ({ ...p, crownRequest: { ...request, accepted: true, due: state.turn + CROWN_TURNS } })) };
  return { ok: true, state: updateRequest(state, playerId, (p) => ({ ...p, crownRequest: null, taxRate: Math.min(MAX_TAX_RATE, p.taxRate + CROWN_REFUSE_TAX) })) };
};
