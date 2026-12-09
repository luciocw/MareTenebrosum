import { isExplored, score, workersOf, type GameState, type PlayerId } from "@mare/engine";
import type { MessageKey } from "../i18n/ptBR.ts";

/** Conquistas: metas que ficam registradas neste aparelho, de partida em partida. */
export const ACHIEVEMENTS = ["founder", "metropolis", "explorer", "tycoon", "council", "freedom", "fleet", "friends", "expedition", "daily"] as const;
export type AchievementId = (typeof ACHIEVEMENTS)[number];

export const ACHIEVEMENT_KEYS: Readonly<Record<AchievementId, { readonly name: MessageKey; readonly text: MessageKey }>> = {
  founder: { name: "ach.founder", text: "ach.founder.text" },
  metropolis: { name: "ach.metropolis", text: "ach.metropolis.text" },
  explorer: { name: "ach.explorer", text: "ach.explorer.text" },
  tycoon: { name: "ach.tycoon", text: "ach.tycoon.text" },
  council: { name: "ach.council", text: "ach.council.text" },
  freedom: { name: "ach.freedom", text: "ach.freedom.text" },
  fleet: { name: "ach.fleet", text: "ach.fleet.text" },
  friends: { name: "ach.friends", text: "ach.friends.text" },
  expedition: { name: "ach.expedition", text: "ach.expedition.text" },
  daily: { name: "ach.daily", text: "ach.daily.text" }
};

/** Quais conquistas este jogador cumpriu nesta partida. */
export const earnedAchievements = (game: GameState, playerId: PlayerId): AchievementId[] => {
  const player = game.players.find((p) => p.id === playerId);
  if (player === undefined) return [];
  const colonies = game.colonies.filter((c) => c.owner === playerId);
  const tiles = game.map.width * game.map.height;
  const seen = game.map.tiles.reduce((sum, _, index) => sum + (isExplored(game, playerId, { x: index % game.map.width, y: Math.floor(index / game.map.width) }) ? 1 : 0), 0);
  const ships = game.units.filter((u) => u.owner === playerId && (u.kind === "caravel" || u.kind === "frigate" || u.kind === "privateer")).length;
  const checks: Readonly<Record<AchievementId, boolean>> = {
    founder: colonies.length >= 5,
    metropolis: colonies.some((c) => workersOf(game, c.id).length >= 8),
    explorer: seen * 2 >= tiles,
    tycoon: player.gold >= 10000,
    council: player.fathers.length >= 8,
    freedom: game.outcome === "won",
    fleet: ships >= 3,
    friends: game.settlements.some((s) => s.ally === playerId),
    expedition: game.outcome !== null && game.mode.kind === "expedition" && score(game, playerId) >= 150,
    daily: game.outcome !== null && game.mode.kind === "expedition" && game.mode.daily !== null
  };
  return ACHIEVEMENTS.filter((id) => checks[id]);
};

const STORAGE_KEY = "mare-tenebrosum:achievements";

export const loadAchievements = (): AchievementId[] => {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(raw) ? ACHIEVEMENTS.filter((id) => raw.includes(id)) : [];
  } catch {
    return [];
  }
};

/** Soma as conquistas novas às já guardadas e devolve só as novas. */
export const unlockAchievements = (earned: readonly AchievementId[]): AchievementId[] => {
  const known = loadAchievements();
  const fresh = earned.filter((id) => !known.includes(id));
  if (fresh.length === 0) return [];
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...known, ...fresh]));
  } catch {
    // Sem armazenamento: as conquistas valem só nesta sessão.
  }
  return fresh;
};
