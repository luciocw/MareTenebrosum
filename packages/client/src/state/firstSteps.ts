import { UNIT_INFO, type GameState } from "@mare/engine";

/** Objetivos dos primeiros turnos, na ordem em que um novato costuma cumpri-los. */
export const FIRST_STEPS = ["land", "found", "work", "build", "europe"] as const;
export type FirstStep = (typeof FIRST_STEPS)[number];

const STEPS_KEY = "mare-tenebrosum:first-steps";

export interface FirstStepsProgress {
  /** Passos já cumpridos (ficam marcados mesmo se o estado mudar depois). */
  readonly done: readonly FirstStep[];
  /** O jogador fechou o guia. */
  readonly hidden: boolean;
}

const isStep = (value: unknown): value is FirstStep => FIRST_STEPS.some((step) => step === value);

export const loadFirstSteps = (): FirstStepsProgress => {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(STEPS_KEY) ?? "{}");
    if (typeof raw !== "object" || raw === null) return { done: [], hidden: false };
    const done = "done" in raw && Array.isArray(raw.done) ? raw.done.filter(isStep) : [];
    const hidden = "hidden" in raw && raw.hidden === true;
    return { done, hidden };
  } catch {
    return { done: [], hidden: false };
  }
};

export const saveFirstSteps = (progress: FirstStepsProgress): void => {
  try {
    window.localStorage.setItem(STEPS_KEY, JSON.stringify(progress));
  } catch {
    // Sem armazenamento: o guia recomeça na próxima sessão.
  }
};

const mine = (game: GameState) => game.colonies.filter((c) => c.owner === game.currentPlayerId);

/** Quando cada passo está cumprido. Funções puras sobre a partida. */
const DONE: Readonly<Record<FirstStep, (game: GameState) => boolean>> = {
  land: (game) =>
    mine(game).length > 0 ||
    game.units.some((u) => u.owner === game.currentPlayerId && u.kind === "colonist" && u.carriedBy === null && u.europe === null),
  found: (game) => mine(game).length > 0,
  work: (game) => {
    const ids = new Set(mine(game).map((c) => c.id));
    return game.units.filter((u) => u.work !== null && ids.has(u.work.colonyId)).length >= 2;
  },
  build: (game) => mine(game).some((c) => c.construction !== null),
  europe: (game) => game.units.some((u) => u.owner === game.currentPlayerId && UNIT_INFO[u.kind].domain === "sea" && u.europe !== null)
};

/** Junta o que já estava marcado com o que a partida cumpre agora. */
export const stepsDone = (game: GameState, previous: readonly FirstStep[]): readonly FirstStep[] =>
  FIRST_STEPS.filter((step) => previous.includes(step) || DONE[step](game));
