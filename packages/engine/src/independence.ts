/**
 * O arco final: rebeldia, conselho de personagens, declaração de
 * independência e a guerra contra a força expedicionária do Rei.
 */
import { CAMPAIGN_INFO } from "./campaigns.ts";
import { runWarrior } from "./ai.ts";
import { workersOf } from "./colony.ts";
import { BELLS_PER_REBEL } from "./economy.ts";
import { newPlayer, updatePlayer } from "./europe.ts";
import { drawCandidates, FATHER_INFO, fatherCost, type FatherId } from "./fathers.ts";
import { isWaterAt, neighbors } from "./map.ts";
import { isForeignOccupied } from "./movement.ts";
import { settlementAt } from "./natives.ts";
import { isFastPace } from "./rules.ts";
import type { Colony, GameEvent, GameState, Player, PlayerId } from "./types.ts";
import { addUnit, maxMoves } from "./units.ts";

export const DECLARATION_THRESHOLD = 50;
/** Ano final da campanha das Américas (cada campanha tem o seu em CAMPAIGN_INFO). */
export const END_YEAR = 1800;
export const CROWN_ID = "crown";
/** Soldados reais que desembarcam por turno. */
export const ROYAL_LANDING_PER_TURN = 3;
/** Turnos entre a declaração e o primeiro desembarque: tempo para armar as colônias. */
export const ROYAL_GRACE_TURNS = 2;

/** Percentual de colonos rebeldes numa colônia. */
export const rebelPercent = (state: GameState, colony: Colony): number => {
  const population = workersOf(state, colony.id).length;
  if (population === 0) return 0;
  return Math.min(100, Math.floor((colony.liberty / (population * BELLS_PER_REBEL)) * 100));
};

/** Rebeldia da nação: média das colônias, pesada pela população. */
export const nationRebelPercent = (state: GameState, playerId: PlayerId): number => {
  const colonies = state.colonies.filter((c) => c.owner === playerId);
  const population = colonies.reduce((sum, c) => sum + workersOf(state, c.id).length, 0);
  if (population === 0) return 0;
  const rebels = colonies.reduce((sum, c) => sum + (rebelPercent(state, c) / 100) * workersOf(state, c.id).length, 0);
  return Math.floor((rebels / population) * 100);
};

/** Tamanho da força expedicionária: cresce com as colônias e com o tempo. */
export const royalForceSize = (state: GameState, playerId: PlayerId): number => {
  const campaign = CAMPAIGN_INFO[state.campaign];
  const base = 8 + state.colonies.filter((c) => c.owner === playerId).length * 2 + Math.floor((state.year - campaign.startYear) / 12);
  return Math.max(1, Math.round(base * campaign.rupture.royalFactor));
};

/** Abaixo disto (soldados ÷ força do Rei, em %), as simulações não registraram nenhuma vitória. */
export const READINESS_RISKY = 30;
/** A partir disto, as simulações não registraram nenhuma derrota. */
export const READINESS_READY = 50;

export type ReadinessLevel = "weak" | "risky" | "ready";

export interface WarReadiness {
  readonly soldiers: number;
  readonly royal: number;
  /** Soldados do jogador em relação à força do Rei, em % (pode passar de 100). */
  readonly percent: number;
  readonly level: ReadinessLevel;
}

/** Prontidão para a guerra: compara os soldados do jogador com a força que o Rei mandaria hoje. */
export const warReadiness = (state: GameState, playerId: PlayerId): WarReadiness => {
  const soldiers = state.units.filter((u) => u.owner === playerId && u.kind === "soldier").length;
  const royal = royalForceSize(state, playerId);
  const percent = Math.floor((soldiers / royal) * 100);
  const level = percent >= READINESS_READY ? "ready" : percent >= READINESS_RISKY ? "risky" : "weak";
  return { soldiers, royal, percent, level };
};

export type IndependenceError = "not-your-turn" | "already-declared" | "not-enough-rebels" | "not-a-candidate";

export type IndependenceResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly error: IndependenceError };

const currentPlayer = (state: GameState): Player | null => state.players.find((p) => p.id === state.currentPlayerId) ?? null;

/** Escolhe o próximo personagem a ser atraído pelos sinos. */
export const chooseFather = (state: GameState, father: FatherId): IndependenceResult => {
  const player = currentPlayer(state);
  if (player === null) return { ok: false, error: "not-your-turn" };
  if (!player.fatherCandidates.includes(father)) return { ok: false, error: "not-a-candidate" };
  return { ok: true, state: updatePlayer(state, player.id, (p) => ({ ...p, chosenFather: father })) };
};

/** Efeitos que acontecem uma vez, quando o personagem entra no conselho. */
const applyJoin = (state: GameState, playerId: PlayerId, father: FatherId): GameState => {
  switch (FATHER_INFO[father].effect) {
    case "friendlier":
      return { ...state, settlements: state.settlements.map((s) => ({ ...s, attitude: Math.min(100, s.attitude + 20) })) };
    case "nativePeace":
      return { ...state, settlements: state.settlements.map((s) => ({ ...s, attitude: Math.max(60, s.attitude) })) };
    case "rebels":
      return {
        ...state,
        colonies: state.colonies.map((c) =>
          c.owner === playerId ? { ...c, liberty: c.liberty + Math.floor(workersOf(state, c.id).length * BELLS_PER_REBEL * 0.2) } : c
        )
      };
    case "taxCut":
      return updatePlayer(state, playerId, (p) => ({ ...p, taxRate: Math.max(0, p.taxRate - 5) }));
    default:
      return state;
  }
};

/** Soma os sinos do turno e, se der, traz o personagem escolhido ao conselho. */
export const progressFathers = (state: GameState, playerId: PlayerId, bells: number): { state: GameState; events: GameEvent[] } => {
  const player = state.players.find((p) => p.id === playerId);
  if (player === undefined) return { state, events: [] };
  let current = updatePlayer(state, playerId, (p) => ({
    ...p,
    fatherProgress: p.fatherProgress + bells,
    fatherCandidates: p.fatherCandidates.length === 0 && p.chosenFather === null ? drawCandidates(state, p) : p.fatherCandidates
  }));
  const updated = current.players.find((p) => p.id === playerId);
  if (updated === undefined || updated.chosenFather === null) return { state: current, events: [] };
  const cost = fatherCost(updated.fathers.length);
  if (updated.fatherProgress < cost) return { state: current, events: [] };

  const father = updated.chosenFather;
  current = updatePlayer(current, playerId, (p) => ({
    ...p,
    fathers: [...p.fathers, father],
    fatherProgress: p.fatherProgress - cost,
    chosenFather: null,
    fatherCandidates: []
  }));
  current = applyJoin(current, playerId, father);
  const joined = current.players.find((p) => p.id === playerId);
  if (joined !== undefined) current = updatePlayer(current, playerId, (p) => ({ ...p, fatherCandidates: drawCandidates(current, joined) }));
  return { state: current, events: [{ kind: "fatherJoined", father }] };
};

/**
 * Declara a independência: o comércio com a Europa acaba, o imposto some e
 * o Rei manda a força expedicionária. Navios que estavam na Europa são confiscados.
 */
export const declareIndependence = (state: GameState): IndependenceResult => {
  const player = currentPlayer(state);
  if (player === null) return { ok: false, error: "not-your-turn" };
  if (player.independence !== "colony") return { ok: false, error: "already-declared" };
  if (nationRebelPercent(state, player.id) < DECLARATION_THRESHOLD) return { ok: false, error: "not-enough-rebels" };

  const explored = state.map.tiles.map(() => 1);
  const crown: Player = { ...newPlayer(CROWN_ID, { nation: player.nation, explored }, true), crown: true, gold: 0 };
  const seized = state.units.filter((u) => u.owner === player.id && u.europe !== null).map((u) => u.id);
  const declared = updatePlayer(state, player.id, (p) => ({
    ...p,
    independence: "declared",
    declaredTurn: state.turn,
    refRemaining: royalForceSize(state, p.id),
    taxRate: 0,
    boycotts: [],
    taxDemand: null
  }));
  return {
    ok: true,
    state: {
      ...declared,
      players: [...declared.players.filter((p) => p.id !== CROWN_ID), crown],
      units: declared.units.filter((u) => !seized.includes(u.id) && (u.carriedBy === null || !seized.includes(u.carriedBy))),
      diplomacy: [
        // Só a relação deste jogador com a Coroa é refeita (no modo de dois jogadores, o outro pode já estar em guerra com ela).
        ...declared.diplomacy.filter((r) => !((r.a === CROWN_ID && r.b === player.id) || (r.b === CROWN_ID && r.a === player.id))),
        { a: player.id, b: CROWN_ID, stance: "war", tension: 100, since: state.turn, treaty: null }
      ]
    }
  };
};

/** Desembarca uma leva de soldados reais ao lado da maior colônia rebelde. */
const landRegulars = (state: GameState, rebelId: PlayerId): { state: GameState; landed: number } => {
  const rebel = state.players.find((p) => p.id === rebelId);
  if (rebel === undefined || rebel.refRemaining <= 0) return { state, landed: 0 };
  const target = state.colonies
    .filter((c) => c.owner === rebelId)
    .sort((a, b) => workersOf(state, b.id).length - workersOf(state, a.id).length)[0];
  if (target === undefined) return { state, landed: 0 };

  const beaches = neighbors(state.map, target.position).filter(
    (p) => !isWaterAt(state.map, p) && settlementAt(state, p) === null && !isForeignOccupied(state, CROWN_ID, p)
  );
  const beach = beaches[0];
  if (beach === undefined) return { state, landed: 0 };

  let current = state;
  const count = Math.min(ROYAL_LANDING_PER_TURN, rebel.refRemaining);
  for (let i = 0; i < count; i++) current = addUnit(current, { kind: "soldier", owner: CROWN_ID, position: beach }).state;
  current = updatePlayer(current, rebelId, (p) => ({ ...p, refRemaining: p.refRemaining - count }));
  return { state: current, landed: count };
};

/** Turno do Rei: desembarca reforços e ataca; regulares derrotados se rendem. */
export const runRoyalForces = (state: GameState, rebelId: PlayerId): { state: GameState; events: GameEvent[] } => {
  const events: GameEvent[] = [];
  const rebel = state.players.find((p) => p.id === rebelId);
  if (rebel === undefined) return { state, events };
  const veterans = new Set(state.units.filter((u) => u.owner === CROWN_ID).map((u) => u.id));
  const landing =
    state.turn < (rebel.declaredTurn ?? state.turn) + ROYAL_GRACE_TURNS ? { state, landed: 0 } : landRegulars(state, rebelId);
  if (landing.landed > 0) events.push({ kind: "royalLanding", count: landing.landed });

  let current: GameState = {
    ...landing.state,
    currentPlayerId: CROWN_ID,
    units: landing.state.units
      // Soldado real desarmado se rende.
      .filter((u) => !(u.owner === CROWN_ID && u.kind !== "soldier"))
      .map((u) => (u.owner === CROWN_ID ? { ...u, movesLeft: maxMoves(landing.state, u) } : u))
  };
  // Quem acabou de desembarcar só marcha no turno seguinte.
  for (const unit of current.units.filter((u) => u.owner === CROWN_ID && u.kind === "soldier" && veterans.has(u.id))) {
    const live = current.units.find((u) => u.id === unit.id);
    if (live === undefined || live.movesLeft <= 0) continue;
    current = runWarrior(current, live, events);
  }
  return { state: { ...current, currentPlayerId: state.currentPlayerId }, events };
};

/** Turnos de guerra até o Rei aceitar negociar: uma guerra cara e longa cansa a Coroa. */
export const AUTONOMY_WAR_TURNS = 15;
/** Pontos da autonomia negociada (a independência completa vale 500). */
export const AUTONOMY_SCORE = 250;

export interface AutonomyTerms {
  /** O Rei aceita negociar agora. */
  readonly available: boolean;
  /** Turnos de guerra que ainda faltam para o Rei ouvir uma proposta. */
  readonly turnsLeft: number;
  /** O jogador ainda tem mais colônias do que as que a Coroa retomou. */
  readonly holding: boolean;
}

/**
 * Autonomia negociada: quem resiste tempo bastante, com mais colônias do que as que o Rei retomou,
 * pode encerrar a guerra com um acordo. Vale menos que a independência completa.
 */
export const autonomyTerms = (state: GameState, playerId: PlayerId): AutonomyTerms => {
  const player = state.players.find((p) => p.id === playerId);
  if (player === undefined || player.independence !== "declared" || player.declaredTurn === null) {
    return { available: false, turnsLeft: AUTONOMY_WAR_TURNS, holding: false };
  }
  const turnsLeft = Math.max(0, player.declaredTurn + AUTONOMY_WAR_TURNS - state.turn);
  const mine = state.colonies.filter((c) => c.owner === playerId).length;
  const crown = state.colonies.filter((c) => c.owner === CROWN_ID).length;
  const holding = mine > 0 && mine > crown;
  return { available: state.outcome === null && turnsLeft === 0 && holding, turnsLeft, holding };
};

export type AutonomyResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: "not-your-turn" | "king-refuses" };

/** Assina a autonomia: a guerra acaba e a partida termina com vitória parcial. */
export const negotiateAutonomy = (state: GameState): AutonomyResult => {
  const player = currentPlayer(state);
  if (player === null) return { ok: false, error: "not-your-turn" };
  if (!autonomyTerms(state, player.id).available) return { ok: false, error: "king-refuses" };
  return { ok: true, state: { ...state, outcome: "autonomy" } };
};

export interface PetitionTerms {
  /** Rebeldia exigida nesta campanha; null onde a petição não existe. */
  readonly threshold: number | null;
  readonly available: boolean;
}

/** Petição de governo próprio: o caminho sem guerra, só nas campanhas que o preveem. */
export const petitionTerms = (state: GameState, playerId: PlayerId): PetitionTerms => {
  // No ritmo normal os sinos rendem menos: a exigência cai junto, para o caminho caber na partida.
  const required = CAMPAIGN_INFO[state.campaign].rupture.petitionAt;
  const threshold = required === null ? null : isFastPace(state) ? required.fast : required.normal;
  const player = state.players.find((p) => p.id === playerId);
  const available =
    threshold !== null &&
    state.outcome === null &&
    state.mode.kind === "campaign" &&
    player !== undefined &&
    player.independence === "colony" &&
    nationRebelPercent(state, playerId) >= threshold;
  return { threshold, available };
};

/** Envia a petição: a metrópole concede o governo próprio e a partida termina em autonomia. */
export const petitionSelfRule = (state: GameState): AutonomyResult => {
  const player = currentPlayer(state);
  if (player === null) return { ok: false, error: "not-your-turn" };
  if (!petitionTerms(state, player.id).available) return { ok: false, error: "king-refuses" };
  return { ok: true, state: { ...state, outcome: "autonomy" } };
};

/** Vitória, derrota ou fim do tempo. */
export const checkOutcome = (state: GameState, playerId: PlayerId): GameState["outcome"] => {
  const player = state.players.find((p) => p.id === playerId);
  if (player === undefined) return state.outcome;
  const colonies = state.colonies.filter((c) => c.owner === playerId).length;
  if (player.independence === "declared") {
    const crownColonies = state.colonies.filter((c) => c.owner === CROWN_ID).length;
    if (colonies === 0 || crownColonies > colonies) return "lost";
    const regulars = state.units.filter((u) => u.owner === CROWN_ID && u.kind === "soldier").length;
    if (regulars === 0 && player.refRemaining === 0) return "won";
  }
  if (state.year >= CAMPAIGN_INFO[state.campaign].endYear) return "timeUp";
  // Expedição: termina depois do número de turnos combinado, e vale a pontuação.
  if (state.mode.kind === "expedition" && state.turn > state.mode.turns) return "timeUp";
  return null;
};

/** Pontuação: gente, riqueza, liberdade e conselho. */
export const score = (state: GameState, playerId: PlayerId): number => {
  const player = state.players.find((p) => p.id === playerId);
  if (player === undefined) return 0;
  const population = state.colonies
    .filter((c) => c.owner === playerId)
    .reduce((sum, c) => sum + workersOf(state, c.id).length, 0);
  const independence = state.outcome === "won" ? 500 : state.outcome === "autonomy" ? AUTONOMY_SCORE : 0;
  // Na expedição, explorar também conta: 1 ponto a cada 20 casas conhecidas.
  const explored = state.mode.kind === "expedition" ? Math.floor(player.explored.reduce((sum, seen) => sum + seen, 0) / 20) : 0;
  return population * 10 + Math.floor(player.gold / 100) + nationRebelPercent(state, playerId) + player.fathers.length * 20 + independence + explored;
};
