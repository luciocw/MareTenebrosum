import { deserializeGame, serializeGame, SAVE_VERSION, type GameState } from "@mare/engine";

const SAVE_KEY = `mare-tenebrosum:autosave:v${SAVE_VERSION}`;

/** Lê o save automático, se existir e for válido. */
export const loadAutosave = (): GameState | null => {
  try {
    const json = window.localStorage.getItem(SAVE_KEY);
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
  } catch {
    // Sem armazenamento disponível (modo privado, por exemplo): o jogo segue sem save.
  }
};

export const clearAutosave = (): void => {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Nada a fazer.
  }
};
