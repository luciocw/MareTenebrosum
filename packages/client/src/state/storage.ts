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

const DAILY_KEY = "mare-tenebrosum:daily";

/** Data de hoje no fuso do aparelho, no formato do desafio (2026-12-09). */
export const todayKey = (date: Date = new Date()): string => {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** Melhor pontuação neste aparelho no desafio de um dia, ou null. */
export const dailyBest = (day: string): number | null => {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(DAILY_KEY) ?? "{}");
    if (typeof raw !== "object" || raw === null) return null;
    const value: unknown = Object.entries(raw).find(([key]) => key === day)?.[1];
    return typeof value === "number" ? value : null;
  } catch {
    return null;
  }
};

/** Guarda a pontuação do desafio se for a melhor do dia (só os últimos 30 dias ficam). */
export const saveDailyScore = (day: string, score: number): void => {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(DAILY_KEY) ?? "{}");
    const entries = typeof raw === "object" && raw !== null ? Object.entries(raw).filter((entry): entry is [string, number] => typeof entry[1] === "number") : [];
    const best = Math.max(score, entries.find(([key]) => key === day)?.[1] ?? 0);
    const kept = [...entries.filter(([key]) => key !== day), [day, best] as const].sort(([a], [b]) => a.localeCompare(b)).slice(-30);
    window.localStorage.setItem(DAILY_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // Sem armazenamento: o recorde não fica guardado.
  }
};

/** Prefixo do código de save, para reconhecer o que foi colado. */
const CODE_PREFIX = "MT1:";

const toBase64 = (bytes: Uint8Array): string => {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
};

const fromBase64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

const streamBytes = async (input: Uint8Array, transform: CompressionStream | DecompressionStream): Promise<Uint8Array> => {
  const stream = new Blob([new Uint8Array(input)]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

/** Baixa a partida como arquivo, para abrir em outro aparelho. */
export const downloadSave = (game: GameState): void => {
  const blob = new Blob([serializeGame(game)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `mare-tenebrosum-${todayKey()}-turno-${game.turn}.mtsave`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
};

/** Código curto (compactado) da partida, para copiar e colar em outro aparelho. */
export const saveCode = async (game: GameState): Promise<string> => {
  const bytes = new TextEncoder().encode(serializeGame(game));
  return CODE_PREFIX + toBase64(await streamBytes(bytes, new CompressionStream("gzip")));
};

/** Lê uma partida de um código colado ou do texto de um arquivo .mtsave. */
export const readSave = async (text: string): Promise<GameState | null> => {
  try {
    const trimmed = text.trim();
    const json = trimmed.startsWith(CODE_PREFIX)
      ? new TextDecoder().decode(await streamBytes(fromBase64(trimmed.slice(CODE_PREFIX.length)), new DecompressionStream("gzip")))
      : trimmed;
    const result = deserializeGame(json);
    return result.ok ? result.state : null;
  } catch {
    return null;
  }
};
