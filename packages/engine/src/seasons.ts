import { CAMPAIGN_INFO } from "./campaigns.ts";
import type { GameState, Position } from "./types.ts";

/** As quatro estações, uma por turno, em ciclo. */
export const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
export type Season = (typeof SEASONS)[number];

/** Na campanha das Américas, o inverno só pesa na faixa norte do mapa (esta fração da altura). */
export const COLD_BAND = 0.3;

/** A estação do turno: começa na primavera e gira a cada turno. */
export const seasonOf = (turn: number): Season => SEASONS[(turn - 1) % SEASONS.length] ?? "spring";

/** Inverno rigoroso nesta casa: em Vinland, em todo o mapa; nas Américas, só no norte. */
export const isFrozen = (state: GameState, position: Position): boolean => {
  if (seasonOf(state.turn) !== "winter") return false;
  const climate = CAMPAIGN_INFO[state.campaign].climate;
  if (climate === "north") return true;
  return climate === "americas" && position.y < state.map.height * COLD_BAND;
};

/** Temporada de tempestades: o verão do Pacífico Sul, na Oceania. */
export const isStormy = (state: GameState): boolean =>
  seasonOf(state.turn) === "summer" && CAMPAIGN_INFO[state.campaign].climate === "south";

/** O que esta estação faz na campanha, para avisar o jogador quando ela chega. */
export type Weather = "harshWinter" | "storms" | null;

export const weatherOf = (state: GameState): Weather => {
  const season = seasonOf(state.turn);
  const climate = CAMPAIGN_INFO[state.campaign].climate;
  if (season === "winter" && climate !== "south") return "harshWinter";
  if (season === "summer" && climate === "south") return "storms";
  return null;
};
