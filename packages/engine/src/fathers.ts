/**
 * Conselho de personagens históricos. Os sinos da liberdade atraem figuras
 * que entram no conselho da colônia e dão bônus permanentes.
 * Cada campanha tem seu elenco; o efeito de cada personagem vem de uma lista comum.
 */
import type { CampaignId } from "./campaigns.ts";
import { hashToUnit } from "./rng.ts";
import type { GameState, Player, PlayerId } from "./types.ts";

/** Efeitos possíveis de um personagem. */
export const FATHER_EFFECTS = [
  "friendlier", // aldeias +20 de atitude ao entrar
  "march", // +1 passo em terra
  "hammers", // martelos ×1,5
  "bells", // sinos ×1,5
  "diplomacy", // tensão com rivais esfria mais rápido
  "taxBells", // sinos crescem com o imposto
  "nativePeace", // nenhuma aldeia abaixo de 60 ao entrar
  "rebels", // +20% de rebeldes ao entrar
  "taxCut", // imposto −5 ao entrar
  "militia", // colonos defendem como soldados
  "furs", // peles ×1,5
  "sight" // +1 de visão
] as const;

export type FatherEffect = (typeof FATHER_EFFECTS)[number];

export const FATHERS = [
  // Américas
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
  "deSoto",
  // Vinland
  "leif",
  "freydis",
  "karlsefni",
  "gudrid",
  "bjarni",
  "snorri",
  "erik",
  "thorvald",
  "aud",
  // Oceania
  "cook",
  "tupaia",
  "bennelong",
  "macquarie",
  "laperouse",
  "chisholm",
  "parkes",
  "lalor",
  "wakefield",
  "flinders"
] as const;

export type FatherId = (typeof FATHERS)[number];

export interface FatherInfo {
  readonly campaign: CampaignId;
  readonly effect: FatherEffect;
}

export const FATHER_INFO: Readonly<Record<FatherId, FatherInfo>> = {
  anchieta: { campaign: "americas", effect: "friendlier" },
  fernaoDias: { campaign: "americas", effect: "march" },
  gusmao: { campaign: "americas", effect: "hammers" },
  tiradentes: { campaign: "americas", effect: "bells" },
  franklin: { campaign: "americas", effect: "diplomacy" },
  paine: { campaign: "americas", effect: "taxBells" },
  pocahontas: { campaign: "americas", effect: "nativePeace" },
  bolivar: { campaign: "americas", effect: "rebels" },
  nassau: { campaign: "americas", effect: "taxCut" },
  revere: { campaign: "americas", effect: "militia" },
  hudson: { campaign: "americas", effect: "furs" },
  deSoto: { campaign: "americas", effect: "sight" },

  leif: { campaign: "vinland", effect: "sight" },
  freydis: { campaign: "vinland", effect: "militia" },
  karlsefni: { campaign: "vinland", effect: "hammers" },
  gudrid: { campaign: "vinland", effect: "nativePeace" },
  bjarni: { campaign: "vinland", effect: "march" },
  snorri: { campaign: "vinland", effect: "rebels" },
  erik: { campaign: "vinland", effect: "taxCut" },
  thorvald: { campaign: "vinland", effect: "furs" },
  aud: { campaign: "vinland", effect: "bells" },

  cook: { campaign: "oceania", effect: "sight" },
  tupaia: { campaign: "oceania", effect: "nativePeace" },
  bennelong: { campaign: "oceania", effect: "friendlier" },
  macquarie: { campaign: "oceania", effect: "hammers" },
  laperouse: { campaign: "oceania", effect: "diplomacy" },
  chisholm: { campaign: "oceania", effect: "bells" },
  parkes: { campaign: "oceania", effect: "rebels" },
  lalor: { campaign: "oceania", effect: "militia" },
  wakefield: { campaign: "oceania", effect: "taxBells" },
  flinders: { campaign: "oceania", effect: "march" }
};

/** Quantos personagens são oferecidos para escolha de cada vez. */
export const FATHER_CHOICES = 3;

/** Sinos necessários para o próximo personagem. */
export const fatherCost = (joined: number): number => 120 + joined * 80;

export const hasFather = (player: Player | null | undefined, father: FatherId): boolean =>
  player?.fathers.includes(father) ?? false;

/** O jogador tem no conselho alguém com este efeito? */
export const hasEffect = (player: Player | null | undefined, effect: FatherEffect): boolean =>
  player?.fathers.some((father) => FATHER_INFO[father].effect === effect) ?? false;

export const playerHasEffect = (state: GameState, playerId: PlayerId, effect: FatherEffect): boolean =>
  hasEffect(state.players.find((p) => p.id === playerId), effect);

/** Sorteia candidatos da campanha ainda não presentes no conselho. */
export const drawCandidates = (state: GameState, player: Player): FatherId[] =>
  FATHERS.filter((father) => FATHER_INFO[father].campaign === state.campaign && !player.fathers.includes(father))
    .map((father, i) => ({ father, order: hashToUnit(state.seed, player.fathers.length, i, 31) }))
    .sort((a, b) => a.order - b.order)
    .slice(0, FATHER_CHOICES)
    .map(({ father }) => father);
