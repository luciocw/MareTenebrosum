import type { NationId } from "@mare/engine";

/**
 * Identidade visual de cada nação, baseada nas bandeiras usadas na época
 * das navegações (séc. XV–XVII), simplificadas para pixel art 15×10.
 *
 * - Portugal: bandeira branca com o escudo real das quinas (D. Manuel I, 1495–1521).
 * - Espanha: Cruz de Borgonha, aspa vermelha "raguly" sobre branco (desde 1506).
 * - Inglaterra: Cruz de São Jorge, vermelha sobre branco.
 * - França: estandarte real, lírios dourados sobre azul.
 * - Holanda: Prinsenvlag, laranja-branco-azul (Revolta Holandesa, 1570s).
 * - Veneza: Leão de São Marcos dourado sobre vermelho-escuro, com franjas.
 * - Nórdicos: estandarte do corvo, triangular e franjado (sem registro de cores;
 *   reconstrução livre).
 *
 * `color` é a cor da nação nas unidades e na interface; foi escolhida para que
 * todas fiquem distintas entre si sobre o pergaminho do mapa.
 */

export const FLAG_WIDTH = 15;
export const FLAG_HEIGHT = 10;

type Paint = (x: number, y: number, color: string) => void;

export interface NationStyle {
  /** Cor principal da nação (unidades, bordas, destaques). */
  readonly color: string;
  /** Cor de apoio (detalhes). */
  readonly accent: string;
  readonly paintFlag: (paint: Paint) => void;
}

const INK = "#2b2118";
const WHITE = "#f1ead6";
const GOLD = "#d4a640";

const fill = (paint: Paint, color: string, x0 = 0, y0 = 0, x1 = FLAG_WIDTH - 1, y1 = FLAG_HEIGHT - 1): void => {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) paint(x, y, color);
  }
};

/** Desenha um bitmap de caracteres; "." = transparente. */
const sprite = (paint: Paint, rows: readonly string[], palette: Readonly<Record<string, string>>, ox = 0, oy = 0): void => {
  rows.forEach((row, y) => {
    [...row].forEach((char, x) => {
      const color = palette[char];
      if (color !== undefined) paint(ox + x, oy + y, color);
    });
  });
};

const PORTUGAL_BLUE = "#2f4f9a";
const PORTUGAL_RED = "#b0322a";

const portugal: NationStyle = {
  color: "#2f6b45",
  accent: PORTUGAL_BLUE,
  paintFlag: (paint) => {
    fill(paint, WHITE);
    // Escudo: bordadura vermelha com castelos dourados, quinas azuis.
    sprite(
      paint,
      ["RYRYR", "YWBWY", "RBBBR", "YWBWY", "RRYRR", ".RRR.", "..R.."],
      { R: PORTUGAL_RED, Y: GOLD, W: WHITE, B: PORTUGAL_BLUE },
      5,
      1
    );
  }
};

const SPAIN_RED = "#b5302b";

const spain: NationStyle = {
  color: "#c99a2e",
  accent: SPAIN_RED,
  paintFlag: (paint) => {
    fill(paint, WHITE);
    // Aspa de Borgonha: dois ramos cruzados com nós (raguly).
    for (let x = 0; x < FLAG_WIDTH; x++) {
      const y = Math.round((x * (FLAG_HEIGHT - 1)) / (FLAG_WIDTH - 1));
      paint(x, y, SPAIN_RED);
      paint(FLAG_WIDTH - 1 - x, y, SPAIN_RED);
      if (x % 4 === 2) {
        paint(x, Math.max(0, y - 1), SPAIN_RED);
        paint(FLAG_WIDTH - 1 - x, Math.min(FLAG_HEIGHT - 1, y + 1), SPAIN_RED);
      }
    }
  }
};

const ENGLAND_RED = "#c0392b";

const england: NationStyle = {
  color: ENGLAND_RED,
  accent: WHITE,
  paintFlag: (paint) => {
    fill(paint, WHITE);
    fill(paint, ENGLAND_RED, 6, 0, 8, FLAG_HEIGHT - 1);
    fill(paint, ENGLAND_RED, 0, 4, FLAG_WIDTH - 1, 5);
  }
};

const FRANCE_BLUE = "#2c4a9e";

const france: NationStyle = {
  color: FRANCE_BLUE,
  accent: GOLD,
  paintFlag: (paint) => {
    fill(paint, FRANCE_BLUE);
    // Três lírios, dois em cima e um embaixo (France moderne).
    const lily = [".Y.", "YYY", "Y.Y"];
    sprite(paint, lily, { Y: GOLD }, 2, 1);
    sprite(paint, lily, { Y: GOLD }, 10, 1);
    sprite(paint, lily, { Y: GOLD }, 6, 6);
  }
};

const DUTCH_ORANGE = "#e07a1f";
const DUTCH_BLUE = "#2a4f8c";

const netherlands: NationStyle = {
  color: DUTCH_ORANGE,
  accent: DUTCH_BLUE,
  paintFlag: (paint) => {
    fill(paint, DUTCH_ORANGE, 0, 0, FLAG_WIDTH - 1, 2);
    fill(paint, WHITE, 0, 3, FLAG_WIDTH - 1, 6);
    fill(paint, DUTCH_BLUE, 0, 7, FLAG_WIDTH - 1, 9);
  }
};

const VENICE_RED = "#7a1e2c";

const venice: NationStyle = {
  color: "#8a2a4a",
  accent: GOLD,
  paintFlag: (paint) => {
    fill(paint, VENICE_RED, 0, 0, 11, FLAG_HEIGHT - 1);
    // Franjas (os seis sestieri) no lado do voo.
    for (let y = 0; y < FLAG_HEIGHT; y++) {
      const tongue = y % 3 !== 2;
      if (tongue) fill(paint, VENICE_RED, 12, y, FLAG_WIDTH - 1, y);
    }
    // Leão alado dourado.
    sprite(paint, ["..Y.Y..", ".YYYY..", "YYYYYYY", ".YYYYY.", ".Y.Y.Y."], { Y: GOLD }, 2, 2);
  }
};

const NORSE_CLOTH = "#e4dcc4";
const NORSE_RED = "#9b2d20";

const norse: NationStyle = {
  color: "#4a4a52",
  accent: NORSE_RED,
  paintFlag: (paint) => {
    // Estandarte triangular: borda superior reta, junto ao mastro.
    for (let y = 0; y < FLAG_HEIGHT; y++) {
      const width = Math.round(FLAG_WIDTH * (1 - y / FLAG_HEIGHT));
      if (width <= 0) continue;
      fill(paint, NORSE_CLOTH, 0, y, width - 1, y);
      if (y % 2 === 1) paint(width - 1, y, NORSE_RED);
    }
    // Corvo de asas abertas.
    sprite(paint, ["K...K", "KK.KK", ".KKK.", "..K.."], { K: INK }, 2, 1);
  }
};

export const NATION_STYLES: Readonly<Record<NationId, NationStyle>> = {
  portugal,
  spain,
  england,
  france,
  netherlands,
  venice,
  norse
};

const flagCache = new Map<NationId, string>();

/** A bandeira como imagem (data URL), gerada uma vez por nação. */
export const flagDataUrl = (nation: NationId): string => {
  const cached = flagCache.get(nation);
  if (cached !== undefined) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = FLAG_WIDTH;
  canvas.height = FLAG_HEIGHT;
  const context = canvas.getContext("2d");
  if (context === null) return "";
  NATION_STYLES[nation].paintFlag((x, y, color) => {
    context.fillStyle = color;
    context.fillRect(x, y, 1, 1);
  });
  const url = canvas.toDataURL();
  flagCache.set(nation, url);
  return url;
};
