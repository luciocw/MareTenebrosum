import { describe, expect, it } from "vitest";
import { createGame } from "./game.ts";
import { migrateSave, type Migration } from "./migrations.ts";
import { deserializeGame, SAVE_VERSION, serializeGame } from "./save.ts";

describe("migração de saves", () => {
  const steps: Record<number, Migration> = {
    6: (save) => ({ ...save, banner: "v7" }),
    7: (save) => ({ ...save, banner: `${String(save["banner"])}+v8` })
  };

  it("aplica as migrações em sequência até a versão atual", () => {
    const result = migrateSave({ version: 6, turn: 3 }, 8, steps);
    expect(result).toEqual({ ok: true, save: { version: 8, turn: 3, banner: "v7+v8" } });
  });

  it("recusa saves antigos demais, de versões futuras ou sem migração registrada", () => {
    expect(migrateSave({ version: 5 }, 8, steps)).toEqual({ ok: false, error: "save-too-old" });
    expect(migrateSave({ version: 9 }, 8, steps)).toEqual({ ok: false, error: "save-from-newer-version" });
    expect(migrateSave({ version: 6 }, 8, { 6: steps[6] ?? ((s) => s) })).toEqual({ ok: false, error: "missing-migration-v7" });
    expect(migrateSave("lixo", 8, steps)).toEqual({ ok: false, error: "invalid-save" });
  });

  it("um save da versão atual passa direto", () => {
    const game = createGame({ seed: 5, nation: "venice" });
    expect(game.version).toBe(SAVE_VERSION);
    expect(deserializeGame(serializeGame(game))).toEqual({ ok: true, state: game });
  });
});
