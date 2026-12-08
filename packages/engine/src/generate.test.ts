import { describe, expect, it } from "vitest";
import { EAST_OCEAN_COLUMNS, generateMap, startingSeaPosition } from "./generate.ts";
import { createRng } from "./rng.ts";
import { TERRAIN_INFO } from "./rules.ts";

const options = { width: 40, height: 56, seed: 7 };

describe("createRng", () => {
  it("repete a mesma sequência para a mesma seed", () => {
    const a = createRng(123);
    const b = createRng(123);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it("gera inteiros dentro do intervalo", () => {
    const rng = createRng(5);
    const values = Array.from({ length: 200 }, () => rng.int(2, 4));
    expect(values.every((v) => v >= 2 && v <= 4)).toBe(true);
  });
});

describe("generateMap", () => {
  it("é determinístico pela seed", () => {
    expect(generateMap(options)).toEqual(generateMap(options));
    expect(generateMap(options)).not.toEqual(generateMap({ ...options, seed: 8 }));
  });

  it("tem o tamanho pedido", () => {
    const map = generateMap(options);
    expect(map.tiles).toHaveLength(options.width * options.height);
  });

  it("deixa as colunas do leste como mar aberto", () => {
    const map = generateMap(options);
    for (let y = 0; y < map.height; y++) {
      for (let x = map.width - EAST_OCEAN_COLUMNS; x < map.width; x++) {
        expect(TERRAIN_INFO[map.tiles[y * map.width + x] ?? "plains"].isWater).toBe(true);
      }
    }
  });

  it("gera um continente com proporção razoável de terra", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const map = generateMap({ ...options, seed });
      const land = map.tiles.filter((t) => !TERRAIN_INFO[t].isWater).length;
      const ratio = land / map.tiles.length;
      expect(ratio).toBeGreaterThan(0.25);
      expect(ratio).toBeLessThan(0.75);
    }
  });

  it("marca como águas rasas todo oceano encostado em terra", () => {
    const map = generateMap(options);
    map.tiles.forEach((terrain, index) => {
      if (terrain !== "ocean") return;
      const x = index % map.width;
      const y = Math.floor(index / map.width);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
          const other = map.tiles[ny * map.width + nx] ?? "ocean";
          expect(TERRAIN_INFO[other].isWater).toBe(true);
        }
      }
    });
  });

  it("começa o navio no mar", () => {
    const map = generateMap(options);
    const start = startingSeaPosition(map);
    expect(TERRAIN_INFO[map.tiles[start.y * map.width + start.x] ?? "plains"].isWater).toBe(true);
  });
});
