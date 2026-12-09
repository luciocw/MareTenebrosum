import { isExplored, nationRebelPercent, type GameState } from "@mare/engine";

/** Dicas do piloto, na ordem em que costumam aparecer numa partida. */
export const HINTS = ["welcome", "hold", "landfall", "colony", "trade", "natives", "roads", "council", "rivals", "declare"] as const;
export type HintId = (typeof HINTS)[number];

const HINTS_KEY = "mare-tenebrosum:hints";

const isHint = (value: unknown): value is HintId => HINTS.some((hint) => hint === value);

export const loadSeenHints = (): readonly HintId[] => {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(HINTS_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter(isHint) : [];
  } catch {
    return [];
  }
};

export const saveSeenHints = (seen: readonly HintId[]): void => {
  try {
    window.localStorage.setItem(HINTS_KEY, JSON.stringify(seen));
  } catch {
    // Sem armazenamento: as dicas voltam na próxima sessão.
  }
};

const ownColonies = (game: GameState) => game.colonies.filter((c) => c.owner === game.currentPlayerId);

/** Quando cada dica passa a fazer sentido. Funções puras sobre o estado da partida. */
const READY: Readonly<Record<HintId, (game: GameState) => boolean>> = {
  welcome: () => true,
  hold: (game) => game.turn >= 2,
  landfall: (game) =>
    ownColonies(game).length === 0 &&
    game.units.some((u) => u.owner === game.currentPlayerId && u.carriedBy === null && u.europe === null && u.kind === "colonist"),
  colony: (game) => ownColonies(game).length > 0,
  trade: (game) => ownColonies(game).some((c) => Object.values(c.storage).some((amount) => (amount ?? 0) >= 40)),
  natives: (game) => game.settlements.some((s) => isExplored(game, game.currentPlayerId, s.position)),
  roads: (game) => ownColonies(game).length >= 2,
  council: (game) => ownColonies(game).length > 0 && game.turn >= 12,
  rivals: (game) => game.colonies.some((c) => c.owner !== game.currentPlayerId && isExplored(game, game.currentPlayerId, c.position)),
  declare: (game) => {
    const player = game.players.find((p) => p.id === game.currentPlayerId);
    return player?.independence === "colony" && nationRebelPercent(game, game.currentPlayerId) >= 50;
  }
};

/** A próxima dica ainda não vista que já faz sentido, ou null. */
export const nextHint = (game: GameState, seen: readonly HintId[]): HintId | null =>
  HINTS.find((hint) => !seen.includes(hint) && READY[hint](game)) ?? null;
