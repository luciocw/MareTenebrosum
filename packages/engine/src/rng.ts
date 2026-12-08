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
