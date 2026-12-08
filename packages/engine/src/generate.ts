import type { ClimateBand, MapShape } from "./campaigns.ts";
import { inBounds, neighbors, tileIndex } from "./map.ts";
import { createFractalNoise } from "./noise.ts";
import { createRng } from "./rng.ts";
import { TERRAIN_INFO, type Terrain } from "./rules.ts";
import type { GameMap, Position } from "./types.ts";

export interface MapOptions {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly shape?: MapShape;
  readonly climate?: ClimateBand;
}

/** Colunas a leste sempre oceano: é por onde os navios chegam da Europa. */
export const EAST_OCEAN_COLUMNS = 4;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

interface Climate {
  readonly elevation: number;
  /** 0 = polo, 1 = equador. */
  readonly warmth: number;
  readonly moisture: number;
}

const LAND_THRESHOLD = 0.5;

const landTerrain = ({ elevation, warmth, moisture }: Climate): Terrain => {
  if (elevation > 0.9) return "mountains";
  if (elevation > 0.8) return "hills";
  if (warmth < 0.14) return "tundra";
  if (moisture > 0.72 && warmth > 0.4) return "marsh";
  if (moisture < 0.25 && warmth > 0.5) return "desert";
  if (moisture > 0.52) return "forest";
  if (moisture > 0.38) return "grassland";
  return "plains";
};

/**
 * Gera o mapa de uma campanha: um continente a oeste (ou um arquipélago),
 * oceano aberto a leste, clima variando de norte a sul.
 * A mesma seed sempre gera o mesmo mapa.
 */
export const generateMap = ({ width, height, seed, shape = "continent", climate = "americas" }: MapOptions): GameMap => {
  const rng = createRng(seed);
  const elevationNoise = createFractalNoise(rng, width, height, [
    { cellSize: 14, weight: 0.55 },
    { cellSize: 7, weight: 0.3 },
    { cellSize: 3, weight: 0.15 }
  ]);
  const moistureNoise = createFractalNoise(rng, width, height, [
    { cellSize: 9, weight: 0.7 },
    { cellSize: 4, weight: 0.3 }
  ]);

  const tiles: Terrain[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      tiles.push(baseTerrain({ x, y }, width, height, elevationNoise(x, y), moistureNoise(x, y), shape, climate));
    }
  }

  const map: GameMap = { width, height, tiles };
  return { ...map, tiles: addShallows(map) };
};

const baseTerrain = (
  { x, y }: Position,
  width: number,
  height: number,
  noise: number,
  moisture: number,
  shape: MapShape,
  climate: ClimateBand
): Terrain => {
  if (x >= width - EAST_OCEAN_COLUMNS) return "ocean";

  // O continente ocupa o oeste: a chance de terra cai em direção ao leste
  // e perto das bordas norte e sul.
  const contrasted = clamp01((noise - 0.5) * 2 + 0.5);
  const eastward = x / width;
  // No arquipélago, a terra quase não depende do oeste: sobram ilhas espalhadas.
  const continent = shape === "archipelago" ? 0.55 * (1 - smoothstep(0.2, 0.9, eastward)) : 1 - smoothstep(0.35, 0.8, eastward);
  const edgeY = Math.min(y, height - 1 - y) / height;
  const poleFade = smoothstep(0, 0.1, edgeY);
  const elevation = (contrasted + continent * 0.65 - 0.3) * (0.5 + poleFade * 0.5);

  if (elevation < LAND_THRESHOLD) return "ocean";

  const warmth = clamp01(warmthAt(y, height, climate) + (noise - 0.5) * 0.2);
  // Relevo vem só do ruído, para as montanhas formarem cordilheiras
  // em vez de cobrir todo o interior.
  return landTerrain({ elevation: contrasted, warmth, moisture: clamp01((moisture - 0.5) * 1.6 + 0.5) });
};

/** Calor de 0 (polo) a 1 (equador) em cada linha do mapa. */
const warmthAt = (y: number, height: number, climate: ClimateBand): number => {
  if (climate === "north") return 0.42 * (y / height) + 0.06; // Vinland: tundra ao norte, florestas frias ao sul
  if (climate === "south") return 1 - 0.75 * (y / height); // Oceania: trópicos ao norte, ilhas frias ao sul
  return 1 - Math.abs(y - height / 2) / (height / 2);
};

/** Oceano encostado em terra vira águas rasas. */
const addShallows = (map: GameMap): Terrain[] =>
  map.tiles.map((terrain, index) => {
    if (terrain !== "ocean") return terrain;
    const position = { x: index % map.width, y: Math.floor(index / map.width) };
    const touchesLand = neighbors(map, position).some((n) => {
      const other = map.tiles[tileIndex(map, n)];
      return other !== undefined && !TERRAIN_INFO[other].isWater;
    });
    return touchesLand ? "shallows" : terrain;
  });

/** Posição inicial do navio do jogador: alto-mar a leste, latitude média. */
export const startingSeaPosition = (map: GameMap): Position => {
  const position = { x: map.width - 2, y: Math.floor(map.height / 2) };
  return inBounds(map, position) ? position : { x: 0, y: 0 };
};
