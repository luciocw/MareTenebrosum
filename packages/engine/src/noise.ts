import type { Rng } from "./rng.ts";

/** Uma camada de ruído: tamanho da célula (em tiles) e peso na soma. */
export interface NoiseOctave {
  readonly cellSize: number;
  readonly weight: number;
}

export type NoiseField = (x: number, y: number) => number;

const smoothstep = (t: number): number => t * t * (3 - 2 * t);

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Ruído de valor 2D: uma grade de valores aleatórios interpolados suavemente. */
const createValueNoise = (rng: Rng, cellSize: number, width: number, height: number): NoiseField => {
  const gridWidth = Math.ceil(width / cellSize) + 2;
  const gridHeight = Math.ceil(height / cellSize) + 2;
  const grid = Array.from({ length: gridWidth * gridHeight }, () => rng.next());
  const at = (gx: number, gy: number): number => grid[gy * gridWidth + gx] ?? 0;

  return (x, y) => {
    const fx = x / cellSize;
    const fy = y / cellSize;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = smoothstep(fx - x0);
    const ty = smoothstep(fy - y0);
    const rowA = lerp(at(x0, y0), at(x0 + 1, y0), tx);
    const rowB = lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx);
    return lerp(rowA, rowB, ty);
  };
};

/** Soma de várias camadas de ruído, normalizada para [0, 1]. */
export const createFractalNoise = (
  rng: Rng,
  width: number,
  height: number,
  octaves: readonly NoiseOctave[]
): NoiseField => {
  const layers = octaves.map((octave) => ({
    field: createValueNoise(rng, octave.cellSize, width, height),
    weight: octave.weight
  }));
  const totalWeight = layers.reduce((sum, layer) => sum + layer.weight, 0);

  return (x, y) => {
    const sum = layers.reduce((acc, layer) => acc + layer.field(x, y) * layer.weight, 0);
    return totalWeight === 0 ? 0 : sum / totalWeight;
  };
};
