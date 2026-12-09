/**
 * Gerador de números aleatórios com seed (mulberry32).
 * A mesma seed sempre produz a mesma sequência — essencial para partidas
 * reproduzíveis, testes e simulações.
 */
export interface Rng {
  /** Número em [0, 1). */
  readonly next: () => number;
  /** Inteiro em [min, max], inclusivo. */
  readonly int: (min: number, max: number) => number;
}

export const createRng = (seed: number): Rng => {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (min: number, max: number): number => min + Math.floor(next() * (max - min + 1));

  return { next, int };
};

/** Número em [0, 1) derivado de alguns inteiros — sorteio reproduzível sem guardar estado. */
export const hashToUnit = (...values: readonly number[]): number => {
  let h = 2166136261;
  for (const value of values) {
    h = Math.imul(h ^ (value | 0), 16777619);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

/** Parte numérica de um id como "u12" (para sortear de forma diferente por unidade). */
export const idNumber = (id: string): number => {
  const digits = Number.parseInt(id.replace(/\D/g, ""), 10);
  return Number.isNaN(digits) ? id.length : digits;
};

/** Inteiro sem sinal (32 bits) derivado de alguns inteiros: só contas inteiras, igual em qualquer aparelho. */
export const hashInt = (...values: readonly number[]): number => {
  let h = 2166136261;
  for (const value of values) {
    h = Math.imul(h ^ (value | 0), 16777619);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
};
