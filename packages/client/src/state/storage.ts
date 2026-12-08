import { deserializeGame, OLDEST_SUPPORTED_VERSION, serializeGame, SAVE_VERSION, type GameState } from "@mare/engine";

/** Chave fixa: a versão fica dentro do save, e o motor migra saves antigos ao abrir. */
const SAVE_KEY = "mare-tenebrosum:autosave";
/** Chaves usadas até a v6, quando a versão ia no nome da chave. */
const legacyKey = (version: number): string => `mare-tenebrosum:autosave:v${version}`;

const readJson = (): string | null => {
  const current = window.localStorage.getItem(SAVE_KEY);
  if (current !== null) return current;
  for (let version = SAVE_VERSION; version >= OLDEST_SUPPORTED_VERSION; version--) {
    const legacy = window.localStorage.getItem(legacyKey(version));
    if (legacy !== null) return legacy;
  }
  return null;
};

/** Lê o save automático, se existir e for válido (migrando de versões antigas). */
export const loadAutosave = (): GameState | null => {
  try {
    const json = readJson();
    if (json === null) return null;
    const result = deserializeGame(json);
    return result.ok ? result.state : null;
  } catch {
    return null;
  }
};

export const writeAutosave = (game: GameState): void => {
  try {
    window.localStorage.setItem(SAVE_KEY, serializeGame(game));
    for (let version = OLDEST_SUPPORTED_VERSION; version <= SAVE_VERSION; version++) window.localStorage.removeItem(legacyKey(version));
  } catch {
    // Sem armazenamento disponível (modo privado, por exemplo): o jogo segue sem save.
  }
};

export const clearAutosave = (): void => {
  try {
    window.localStorage.removeItem(SAVE_KEY);
    for (let version = OLDEST_SUPPORTED_VERSION; version <= SAVE_VERSION; version++) window.localStorage.removeItem(legacyKey(version));
  } catch {
    // Nada a fazer.
  }
};
