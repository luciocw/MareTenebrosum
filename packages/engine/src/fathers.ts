/**
 * Conselho de personagens históricos. Os sinos da liberdade atraem figuras
 * que entram no conselho da colônia e dão bônus permanentes.
 */
import type { GameState, Player, PlayerId } from "./types.ts";
import { hashToUnit } from "./rng.ts";

export const FATHERS = [
  "anchieta",
  "fernaoDias",
  "gusmao",
  "tiradentes",
  "franklin",
  "paine",
  "pocahontas",
  "bolivar",
  "nassau",
  "revere",
  "hudson",
  "deSoto"
] as const;

export type FatherId = (typeof FATHERS)[number];

/** Quantos personagens são oferecidos para escolha de cada vez. */
export const FATHER_CHOICES = 3;

/** Sinos necessários para o próximo personagem. */
export const fatherCost = (joined: number): number => 120 + joined * 80;

export const hasFather = (player: Player | null | undefined, father: FatherId): boolean =>
  player?.fathers.includes(father) ?? false;

export const playerHasFather = (state: GameState, playerId: PlayerId, father: FatherId): boolean =>
  hasFather(state.players.find((p) => p.id === playerId), father);

/** Sorteia candidatos ainda não presentes no conselho. */
export const drawCandidates = (state: GameState, player: Player): FatherId[] =>
  FATHERS.filter((father) => !player.fathers.includes(father))
    .map((father, i) => ({ father, order: hashToUnit(state.seed, player.fathers.length, i, 31) }))
    .sort((a, b) => a.order - b.order)
    .slice(0, FATHER_CHOICES)
    .map(({ father }) => father);
