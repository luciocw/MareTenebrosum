import { TRIBE_INFO, type CampaignId, type NationId, type Terrain, type TribeId, type UnitKind } from "@mare/engine";
import { Texture, TextureStyle } from "pixi.js";
import { cachedImage, drawPixels, paintRows, type Paint } from "../art/pixels.ts";
import { NATION_STYLES } from "../nations.ts";
import { PALETTE } from "./palette.ts";

/** Tamanho de um tile em pixels de arte. */
export const TILE = 16;

/** Variações por terreno, para o mapa não parecer carimbado. */
export const TERRAIN_VARIANTS = 3;

// Pixel art: sem suavização ao ampliar.
TextureStyle.defaultOptions.scaleMode = "nearest";

/** Hash determinístico: o mesmo tile sempre recebe o mesmo desenho. */
export const hash = (x: number, y: number, salt: number): number => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const createTexture = (width: number, height: number, draw: (paint: Paint) => void): Texture =>
  Texture.from(drawPixels(width, height, draw));

const fillTile = (paint: Paint, color: string): void => {
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) paint(x, y, color);
  }
};

/** Espalha `count` detalhes em posições pseudoaleatórias. */
const scatter = (variant: number, salt: number, count: number, draw: (x: number, y: number) => void): void => {
  for (let i = 0; i < count; i++) {
    const x = Math.floor(hash(i, variant, salt) * (TILE - 2)) + 1;
    const y = Math.floor(hash(variant, i, salt + 7) * (TILE - 2)) + 1;
    draw(x, y);
  }
};

const wave = (paint: Paint, x: number, y: number, color: string): void => {
  paint(x, y, color);
  paint(x + 1, y - 1, color);
  paint(x + 2, y - 1, color);
  paint(x + 3, y, color);
};

const TERRAIN_PAINTERS: Readonly<Record<Terrain, (paint: Paint, variant: number) => void>> = {
  ocean: (paint, v) => {
    fillTile(paint, PALETTE.ocean);
    scatter(v, 1, 2, (x, y) => wave(paint, x, y, PALETTE.oceanWave));
  },
  shallows: (paint, v) => {
    fillTile(paint, PALETTE.shallows);
    scatter(v, 2, 2, (x, y) => wave(paint, x, y, PALETTE.shallowsWave));
  },
  plains: (paint, v) => {
    fillTile(paint, PALETTE.plains);
    scatter(v, 3, 6, (x, y) => paint(x, y, PALETTE.plainsDetail));
  },
  grassland: (paint, v) => {
    fillTile(paint, PALETTE.grassland);
    scatter(v, 4, 7, (x, y) => {
      paint(x, y, PALETTE.grasslandDetail);
      paint(x, y - 1, PALETTE.grasslandDetail);
    });
  },
  forest: (paint, v) => {
    fillTile(paint, PALETTE.forest);
    scatter(v, 5, 4, (x, y) => {
      paint(x, y - 2, PALETTE.forestTree);
      paint(x - 1, y - 1, PALETTE.forestTree);
      paint(x, y - 1, PALETTE.forestTree);
      paint(x + 1, y - 1, PALETTE.forestTree);
      paint(x - 1, y, PALETTE.forestTree);
      paint(x, y, PALETTE.forestTree);
      paint(x + 1, y, PALETTE.forestTree);
      paint(x, y + 1, PALETTE.forestTrunk);
    });
  },
  hills: (paint, v) => {
    fillTile(paint, PALETTE.hills);
    scatter(v, 6, 2, (x, y) => {
      paint(x - 2, y + 1, PALETTE.hillsLine);
      paint(x - 1, y, PALETTE.hillsLine);
      paint(x, y, PALETTE.hillsLine);
      paint(x + 1, y, PALETTE.hillsLine);
      paint(x + 2, y + 1, PALETTE.hillsLine);
    });
  },
  mountains: (paint, v) => {
    fillTile(paint, PALETTE.mountains);
    const peak = (cx: number, cy: number): void => {
      for (let i = 0; i < 5; i++) {
        paint(cx - i, cy + i, PALETTE.ink);
        paint(cx + i, cy + i, PALETTE.mountainsShadow);
        for (let fillX = cx - i + 1; fillX < cx + i; fillX++) {
          paint(fillX, cy + i, fillX > cx ? PALETTE.mountainsShadow : PALETTE.mountains);
        }
      }
      paint(cx, cy, PALETTE.mountainsSnow);
      paint(cx - 1, cy + 1, PALETTE.mountainsSnow);
    };
    peak(5 + (v % 2), 4);
    peak(11 - (v % 2), 7);
  },
  marsh: (paint, v) => {
    fillTile(paint, PALETTE.marsh);
    scatter(v, 8, 4, (x, y) => {
      paint(x, y, PALETTE.marshWater);
      paint(x + 1, y, PALETTE.marshWater);
      paint(x + 2, y, PALETTE.marshWater);
      paint(x + 1, y - 1, PALETTE.forestTree);
    });
  },
  desert: (paint, v) => {
    fillTile(paint, PALETTE.desert);
    scatter(v, 9, 8, (x, y) => paint(x, y, PALETTE.desertDot));
  },
  tundra: (paint, v) => {
    fillTile(paint, PALETTE.tundra);
    scatter(v, 10, 5, (x, y) => {
      paint(x, y, PALETTE.tundraDot);
      paint(x + 1, y, PALETTE.tundraDot);
    });
  }
};

const terrainCache = new Map<string, Texture>();

export const terrainTexture = (terrain: Terrain, variant: number): Texture => {
  const key = `${terrain}:${variant}`;
  const cached = terrainCache.get(key);
  if (cached !== undefined) return cached;
  const texture = createTexture(TILE, TILE, (paint) => TERRAIN_PAINTERS[terrain](paint, variant));
  terrainCache.set(key, texture);
  return texture;
};

/** O mesmo tile de terreno como imagem, para a interface em React. */
export const terrainImage = (terrain: Terrain, variant: number): string =>
  cachedImage(`terrain:${terrain}:${variant}`, TILE, TILE, (paint) => TERRAIN_PAINTERS[terrain](paint, variant));

let parchmentTextures: Texture[] | null = null;

/** Pergaminho em branco: o que ainda não foi explorado. */
export const parchmentTexture = (variant: number): Texture => {
  if (parchmentTextures === null) {
    parchmentTextures = Array.from({ length: TERRAIN_VARIANTS }, (_, v) =>
      createTexture(TILE, TILE, (paint) => {
        fillTile(paint, PALETTE.parchment);
        scatter(v, 20, 3, (x, y) => paint(x, y, PALETTE.parchmentSpeck));
        scatter(v, 21, 2, (x, y) => paint(x, y, PALETTE.parchmentShade));
      })
    );
  }
  return parchmentTextures[variant % TERRAIN_VARIANTS] ?? Texture.WHITE;
};

/**
 * Sprites das unidades (16×16). C = cor da nação, A = cor de apoio.
 * Desenhos originais do projeto.
 */
const UNIT_SPRITES: Readonly<Record<UnitKind, readonly string[]>> = {
  // Corsário: casco escuro, velas cinzentas e bandeira negra, sem a cor de nenhuma nação.
  privateer: [
    "......KKK.......",
    "......KKK.......",
    "......K.........",
    ".....GGG..K.....",
    "....GGGGG.K.....",
    "...GGGGGGGGG....",
    "...GGGGGGGGGG...",
    "......K...K..G..",
    "......K...K.GG..",
    ".DDDDDDDDDDDDDD.",
    "..DKDKDKDKDKDD..",
    "...DDDDDDDDDD...",
    "....KKKKKKKK....",
    "................",
    "................",
    "................"
  ],
  // Fragata: três mastros, casco escuro com portinholas de canhão.
  frigate: [
    "..K..KCC..K.....",
    "..K..K....K.....",
    ".WWW.WWW.WWW....",
    ".WWW.WWW.WWW....",
    "..K..K....K.....",
    "WWWWWWWWWWWWW...",
    "WWWWWWWWWWWWW.W.",
    "..K..K....K..WW.",
    "DDDDDDDDDDDDDDDD",
    ".DGDGDGDGDGDGDD.",
    "..DDDDDDDDDDDD..",
    "...KKKKKKKKKK...",
    "................",
    "................",
    "................",
    "................"
  ],
  caravel: [
    "................",
    ".......KCC......",
    ".......KCC......",
    ".......KW.......",
    "......WKWW......",
    ".....WWKWWW.....",
    "....WWWKWWWW....",
    "...WWWWKWWWWW...",
    ".......K........",
    ".BBBBBBBBBBBBBB.",
    "..BDBDBDBDBDBB..",
    "...BBBBBBBBBB...",
    "....KKKKKKKK....",
    "................",
    "................",
    "................"
  ],
  colonist: [
    "................",
    "................",
    "......KKKK......",
    ".....KKKKKK.....",
    "......SSSS......",
    "......SSSS...B..",
    ".......SS....B..",
    ".....CCCCCC..B..",
    "....SCCCCCCS.B..",
    "....SCCCCCCSSB..",
    "......CCCC...B..",
    "......BBBB......",
    "......B..B......",
    ".....KK..KK.....",
    "................",
    "................"
  ],
  soldier: [
    "................",
    ".....GGGG...G...",
    "....GGGGGG..G...",
    "......SSSS..G...",
    "......SSSS..G...",
    ".......SS...B...",
    ".....CCCCCC.B...",
    "....CCAACCCSB...",
    "....SCCAACC.B...",
    "......CCCC......",
    "......KKKK......",
    "......K..K......",
    "......K..K......",
    ".....KK..KK.....",
    "................",
    "................"
  ],
  scout: [
    "................",
    ".......KK.......",
    "......KKKK......",
    ".......SS.......",
    "......CCCC......",
    ".....SCCCCS.....",
    ".BB..BBBBBBBB...",
    "BBBBBBBBBBBBBB..",
    ".B..BBBBBBBBBBB.",
    "....BBBBBBBBB.B.",
    "....B.B...B.B...",
    "....B.B...B.B...",
    "....K.K...K.K...",
    "................",
    "................",
    "................"
  ],
  // Carroça coberta com lona e uma bandeirola da nação.
  wagon: [
    "................",
    "..........C.....",
    "..........CC....",
    "....WWWWWWK.....",
    "...WWWWWWWWW....",
    "..WWWWWWWWWWW...",
    "..WKWWWKWWWKW...",
    "..WWWWWWWWWWW...",
    "..DDDDDDDDDDDB..",
    "..BBBBBBBBBBB.B.",
    "...KDK...KDK..B.",
    "..KDDDK.KDDDK...",
    "...KDK...KDK....",
    "................",
    "................",
    "................"
  ],
  // Artilharia: cano de bronze sobre a carreta, rodas grandes e flâmula da nação.
  artillery: [
    "................",
    "..C.............",
    "..CC............",
    "..K.............",
    "..K.............",
    "..K......GG.....",
    "..K....GGGGGK...",
    ".....GGGGGGGGK..",
    "...GGGGGGGGGK...",
    "..GGGBBBB..K....",
    "...KKDBBBB......",
    "..KDDDKBBBBB....",
    ".KDDDDDK..BBB...",
    ".KDDKDDK....BB..",
    "..KDDDK.........",
    "...KKK.........."
  ],
  // Missionário: hábito marrom com cordão, cruz de madeira na mão. Desenho original.
  missionary: [
    "................",
    "................",
    "......KKKK......",
    ".....KSSSSK.....",
    ".....KSSSSK..B..",
    "......KSSK..BBB.",
    ".....DDDDDD..B..",
    "....DDDDDDDD.B..",
    "....DDPPDDDDSB..",
    "....DDDDDDDD.B..",
    ".....DDDDDD..B..",
    ".....DDDDDD.....",
    "....DDDDDDDD....",
    "....DDDDDDDD....",
    "....KK....KK....",
    "................"
  ]
};

const nationPalette = (nation: NationId): Readonly<Record<string, string>> => {
  const style = NATION_STYLES[nation];
  return {
    K: PALETTE.ink,
    C: style.color,
    A: style.accent,
    S: PALETTE.skin,
    B: PALETTE.wood,
    D: PALETTE.woodDark,
    W: PALETTE.sail,
    G: PALETTE.metal,
    R: "#a8472f",
    P: PALETTE.parchment
  };
};

/** Knörr: vela quadrada listrada, proa e popa curvas, escudos na borda. Desenho original. */
const KNORR_SPRITE: readonly string[] = [
  "................",
  ".......K........",
  ".....WCWCWC.....",
  ".....WCWCWC.....",
  ".....WCWCWC.....",
  ".....WCWCWC.....",
  ".....WCWCWC.....",
  ".......K........",
  ".B.....K......B.",
  ".BB....K.....BB.",
  "..BACBACBACBAB..",
  "...BBBBBBBBBB...",
  "....DDDDDDDD....",
  "................",
  "................",
  "................"
];

/** Brigue: dois mastros com velas redondas e casco longo. Desenho original. */
const BRIG_SPRITE: readonly string[] = [
  "....KCC..K......",
  "....K....K......",
  "...WWW..WWW.....",
  "...WWW..WWW.....",
  "....K....K......",
  "..WWWWW.WWWW....",
  "..WWWWW.WWWWW...",
  "....K....K....W.",
  "....K....K...WW.",
  "BBBBBBBBBBBBBBBB",
  ".BKBKBKBKBKBKBB.",
  "..BBBBBBBBBBBB..",
  "...KKKKKKKKKK...",
  "................",
  "................",
  "................"
];

/** Drakkar: casco longo e baixo, cabeça de dragão, fileira de escudos. Desenho original. */
const DRAKKAR_SPRITE: readonly string[] = [
  "................",
  "................",
  ".......K........",
  ".....CWCWCW.....",
  ".....CWCWCW.....",
  ".....CWCWCW.....",
  ".......K........",
  "KK.....K......B.",
  "KBB....K.....BB.",
  ".BACACACACACABB.",
  "..BBBBBBBBBBBB..",
  "...DDDDDDDDDD...",
  "..G.G.G.G.G.G...",
  "................",
  "................",
  "................"
];

const spriteRows = (kind: UnitKind, campaign: CampaignId): readonly string[] => {
  if (kind === "frigate" && campaign === "vinland") return DRAKKAR_SPRITE;
  if (kind !== "caravel") return UNIT_SPRITES[kind];
  if (campaign === "vinland") return KNORR_SPRITE;
  if (campaign === "oceania") return BRIG_SPRITE;
  return UNIT_SPRITES.caravel;
};

const paintUnit = (kind: UnitKind, nation: NationId, campaign: CampaignId): ((paint: Paint) => void) => (paint) =>
  paintRows(paint, spriteRows(kind, campaign), nationPalette(nation));

const unitCache = new Map<string, Texture>();

export const unitTexture = (kind: UnitKind, nation: NationId, campaign: CampaignId = "americas"): Texture => {
  const key = `${kind}:${nation}:${campaign}`;
  const cached = unitCache.get(key);
  if (cached !== undefined) return cached;
  const texture = createTexture(TILE, TILE, paintUnit(kind, nation, campaign));
  unitCache.set(key, texture);
  return texture;
};

/** A unidade como imagem, para a interface em React. */
export const unitImage = (kind: UnitKind, nation: NationId, campaign: CampaignId = "americas"): string =>
  cachedImage(`unit:${kind}:${nation}:${campaign}`, TILE, TILE, paintUnit(kind, nation, campaign));

/** Vila com paliçada; telhados e bandeira na cor da nação. Desenho original. */
const COLONY_SPRITE: readonly string[] = [
  "........KCC.....",
  "........KCC.....",
  "........K.......",
  "...KKK..K.KKKK..",
  "..KCCCK.KKCCCCK.",
  ".KCCCCCKKCCCCCCK",
  ".KPPPPPK.KPPPPK.",
  ".KPKPPPK.KPPKPK.",
  ".KPKPPPK.KPPKPK.",
  ".KKKKKKKKKKKKKK.",
  "B.B.B.B.B.B.B.B.",
  "BBBBBBBBBBBBBBBB",
  "BDBDBDBDBDBDBDBD",
  "BBBBBBBBBBBBBBBB",
  "................",
  "................"
];

const colonyCache = new Map<NationId, Texture>();

export const colonyTexture = (nation: NationId): Texture => {
  const cached = colonyCache.get(nation);
  if (cached !== undefined) return cached;
  const texture = createTexture(TILE, TILE, (paint) => paintRows(paint, COLONY_SPRITE, nationPalette(nation)));
  colonyCache.set(nation, texture);
  return texture;
};

export const colonyImage = (nation: NationId): string =>
  cachedImage(`colony:${nation}`, TILE, TILE, (paint) => paintRows(paint, COLONY_SPRITE, nationPalette(nation)));

/** Cor de cada povo nos desenhos (adornos, tecidos). */
export const TRIBE_COLORS: Readonly<Record<TribeId, string>> = {
  tupi: "#d9a640",
  guarani: "#c4682a",
  aztec: "#2f8a7e",
  inca: "#d4a640",
  iroquois: "#8a5a32",
  sioux: "#b0382a",
  beothuk: "#a8452e",
  mikmaq: "#3f6e8c",
  innu: "#6e7f5a",
  maori: "#7a2e24",
  aboriginal: "#c0702a",
  tahitian: "#2f9a8a"
};

/** Aldeia: ocas de palha. Desenho original. */
const VILLAGE_SPRITE: readonly string[] = [
  "................",
  "................",
  "....T...........",
  "...TTT......T...",
  "..TTTTT....TTT..",
  ".TTKTTTT..TTTTT.",
  ".TTKKTTT.TTKTTT.",
  ".TTKKTTT.TTKKTT.",
  "..........TKKTT.",
  "....T...........",
  "...TTT..........",
  "..TTCTT.........",
  ".TTKKTTT........",
  ".TTKKTTT........",
  "................",
  "................"
];

/** Cidade: pirâmide escalonada com templo. Desenho original. */
const CITY_SPRITE: readonly string[] = [
  "................",
  ".......CC.......",
  "......SSSS......",
  "......SKKS......",
  ".....SSSSSS.....",
  ".....SSKKSS.....",
  "....SSSSSSSS....",
  "....SCSKKSCS....",
  "...SSSSSSSSSS...",
  "...SSSSKKSSSS...",
  "..SSSSSSSSSSSS..",
  "..SCSSSKKSSSCS..",
  ".SSSSSSSSSSSSSS.",
  ".SSSSSSKKSSSSSS.",
  "................",
  "................"
];

const settlementPainter = (tribe: TribeId) => (paint: Paint) =>
  paintRows(paint, TRIBE_INFO[tribe].cities ? CITY_SPRITE : VILLAGE_SPRITE, {
    T: "#8f6232",
    K: PALETTE.ink,
    C: TRIBE_COLORS[tribe],
    S: "#9c8c70"
  });

const settlementCache = new Map<TribeId, Texture>();

export const settlementTexture = (tribe: TribeId): Texture => {
  const cached = settlementCache.get(tribe);
  if (cached !== undefined) return cached;
  const texture = createTexture(TILE, TILE, settlementPainter(tribe));
  settlementCache.set(tribe, texture);
  return texture;
};

export const settlementImage = (tribe: TribeId): string => cachedImage(`settlement:${tribe}`, TILE, TILE, settlementPainter(tribe));

const canvasCache = new Map<string, HTMLCanvasElement>();

/** Desenho pixel a pixel guardado como canvas, para telas que desenham num canvas 2D (como a batalha). */
const cachedCanvas = (key: string, draw: (paint: Paint) => void): HTMLCanvasElement => {
  const cached = canvasCache.get(key);
  if (cached !== undefined) return cached;
  const canvas = drawPixels(TILE, TILE, draw);
  canvasCache.set(key, canvas);
  return canvas;
};

export const unitCanvas = (kind: UnitKind, nation: NationId, campaign: CampaignId = "americas"): HTMLCanvasElement =>
  cachedCanvas(`unit:${kind}:${nation}:${campaign}`, paintUnit(kind, nation, campaign));

export const terrainCanvas = (terrain: Terrain, variant: number): HTMLCanvasElement =>
  cachedCanvas(`terrain:${terrain}:${variant}`, (paint) => TERRAIN_PAINTERS[terrain](paint, variant));

export const colonyCanvas = (nation: NationId): HTMLCanvasElement =>
  cachedCanvas(`colony:${nation}`, (paint) => paintRows(paint, COLONY_SPRITE, nationPalette(nation)));
