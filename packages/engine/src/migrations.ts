import { z } from "zod";

/** Um save ainda não validado: só sabemos que é um objeto com um número de versão. */
export type RawSave = Readonly<Record<string, unknown>>;

/** Converte um save da versão N para a versão N + 1. */
export type Migration = (save: RawSave) => RawSave;

/**
 * Migrações registradas, indexadas pela versão de ORIGEM.
 * Ao subir SAVE_VERSION de N para N + 1, acrescente aqui a entrada N, que transforma
 * um save vN num save vN+1 (preenchendo campos novos com valores padrão).
 * A v6 é a primeira versão com migrações: saves anteriores (só de desenvolvimento) não são lidos.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // v7: campanhas. Toda partida anterior era nas Américas.
  6: (save) => ({ ...save, campaign: "americas" }),
  // v8: unidades fortificadas. Nenhuma unidade antiga estava fortificada.
  7: (save) => ({
    ...save,
    units: Array.isArray(save["units"])
      ? save["units"].map((unit: unknown) => (typeof unit === "object" && unit !== null ? { ...unit, fortified: false } : unit))
      : save["units"]
  }),
  // v9: pioneiros. Nenhuma estrada, campo arado ou tarefa nas partidas antigas.
  8: (save) => ({
    ...save,
    roads: [],
    plowed: [],
    units: Array.isArray(save["units"])
      ? save["units"].map((unit: unknown) => (typeof unit === "object" && unit !== null ? { ...unit, task: null } : unit))
      : save["units"]
  })
};

/** Primeira versão de save que ainda conseguimos abrir. */
export const OLDEST_SUPPORTED_VERSION = 6;

const versioned = z.object({ version: z.number().int() }).passthrough();

export type MigrationResult = { readonly ok: true; readonly save: RawSave } | { readonly ok: false; readonly error: string };

/** Aplica as migrações, uma versão por vez, até chegar na versão atual. */
export const migrateSave = (
  raw: unknown,
  target: number,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
  oldest: number = OLDEST_SUPPORTED_VERSION
): MigrationResult => {
  const parsed = versioned.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid-save" };
  let save: RawSave = parsed.data;
  let version = parsed.data.version;
  if (version > target) return { ok: false, error: "save-from-newer-version" };
  if (version < oldest) return { ok: false, error: "save-too-old" };
  while (version < target) {
    const migration = migrations[version];
    if (migration === undefined) return { ok: false, error: `missing-migration-v${version}` };
    version += 1;
    save = { ...migration(save), version };
  }
  return { ok: true, save };
};
