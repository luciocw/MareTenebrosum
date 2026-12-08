import { z } from "zod";
import { NATIONS, TERRAINS, UNIT_KINDS } from "./rules.ts";
import type { GameState } from "./types.ts";

/** Versão do formato de save. Suba quando o formato mudar e escreva a migração. */
export const SAVE_VERSION = 1;

const positionSchema = z.object({ x: z.number().int(), y: z.number().int() });

const gameStateSchema: z.ZodType<GameState> = z.object({
  version: z.literal(SAVE_VERSION),
  seed: z.number().int(),
  turn: z.number().int().positive(),
  year: z.number().int(),
  map: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    tiles: z.array(z.enum(TERRAINS))
  }),
  players: z.array(
    z.object({
      id: z.string(),
      nation: z.enum(NATIONS),
      explored: z.array(z.number().int().min(0).max(1))
    })
  ),
  currentPlayerId: z.string(),
  units: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(UNIT_KINDS),
      owner: z.string(),
      position: positionSchema,
      movesLeft: z.number().int().min(0),
      carriedBy: z.string().nullable(),
      destination: positionSchema.nullable()
    })
  ),
  nextUnitId: z.number().int().positive()
});

export type LoadResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: string };

export const serializeGame = (state: GameState): string => JSON.stringify(state);

/** Lê um save e valida tudo antes de devolver o estado. */
export const deserializeGame = (json: string): LoadResult => {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: "invalid-json" };
  }

  const parsed = gameStateSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "invalid-save" };

  const { map } = parsed.data;
  if (map.tiles.length !== map.width * map.height) return { ok: false, error: "invalid-map-size" };
  return { ok: true, state: parsed.data };
};
