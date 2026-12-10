import { CAMPAIGN_INFO } from "./campaigns.ts";
import { workersOf } from "./colony.ts";
import { peoplesFate } from "./natives.ts";
import type { GameState, PlayerId } from "./types.ts";

/** Um fato da crônica: o cliente transforma cada um numa frase. */
export type ChronicleEntry =
  | { readonly kind: "arrival"; readonly year: number }
  | { readonly kind: "firstColony"; readonly year: number }
  | { readonly kind: "peak"; readonly year: number; readonly colonies: number; readonly population: number }
  | { readonly kind: "council"; readonly count: number }
  | { readonly kind: "peoples"; readonly pacts: number; readonly confederations: number; readonly razed: number }
  | { readonly kind: "declared"; readonly year: number }
  | { readonly kind: "ending"; readonly year: number; readonly outcome: NonNullable<GameState["outcome"]> | "ongoing" };

/** Ano em que um turno aconteceu, pela contagem de turnos por ano da campanha. */
export const yearOfTurn = (state: GameState, turn: number): number => {
  const info = CAMPAIGN_INFO[state.campaign];
  return info.startYear + Math.floor((turn - 1) / info.turnsPerYear);
};

/**
 * Crônica da partida: os fatos principais em ordem, tirados do histórico do jogador
 * e do estado final. Serve para contar a história da colônia na tela de fim de partida.
 */
export const chronicle = (state: GameState, playerId: PlayerId): ChronicleEntry[] => {
  const player = state.players.find((p) => p.id === playerId);
  if (player === undefined) return [];
  const entries: ChronicleEntry[] = [{ kind: "arrival", year: CAMPAIGN_INFO[state.campaign].startYear }];

  const first = player.history.find((point) => point.colonies > 0);
  if (first !== undefined) entries.push({ kind: "firstColony", year: yearOfTurn(state, first.turn) });

  // O auge: o ponto do histórico com mais gente (ou o estado atual, se for maior).
  const colonies = state.colonies.filter((c) => c.owner === playerId);
  const now = { turn: state.turn, colonies: colonies.length, population: colonies.reduce((sum, c) => sum + workersOf(state, c.id).length, 0) };
  const peak = [...player.history, now].reduce((best, point) => (point.population > best.population ? point : best), now);
  if (peak.population > 0) entries.push({ kind: "peak", year: yearOfTurn(state, peak.turn), colonies: peak.colonies, population: peak.population });

  if (player.fathers.length > 0) entries.push({ kind: "council", count: player.fathers.length });

  const fates = peoplesFate(state);
  const razed = state.razed.filter((r) => r.by === playerId).length;
  const pacts = fates.filter((f) => f.villages > 0 && f.stance === "pact").length;
  const confederations = fates.filter((f) => f.villages > 0 && f.stance === "confederation").length;
  // Só fala dos povos quem chegou a ter colônia: sem vizinhança, não há relação para contar.
  if (fates.length > 0 && (first !== undefined || colonies.length > 0)) entries.push({ kind: "peoples", pacts, confederations, razed });

  if (player.declaredTurn !== null) entries.push({ kind: "declared", year: yearOfTurn(state, player.declaredTurn) });
  entries.push({ kind: "ending", year: state.year, outcome: state.outcome ?? "ongoing" });
  return entries;
};
