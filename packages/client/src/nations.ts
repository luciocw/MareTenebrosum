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
 * - Vinland: normandos (leopardos), francos (auriflama), bretões (arminhos),
 *   irlandeses (harpa), anglo-saxões (serpe de Wessex), bascos (correntes de Navarra).
 * - Oceania: Estados Unidos, Rússia (tricolor mercante) e Alemanha (1871).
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

// ── Vinland (por volta do ano 1000) ─────────────────────────────

const NORMAN_RED = "#a8281f";

/** Normandos: dois leopardos dourados sobre vermelho (armas ducais, séc. XII). */
const normans: NationStyle = {
  color: "#a0522d",
  accent: GOLD,
  paintFlag: (paint) => {
    fill(paint, NORMAN_RED);
    const leopard = ["Y.YYYY.", "YYYYYYY", ".Y...Y."];
    sprite(paint, leopard, { Y: GOLD }, 4, 1);
    sprite(paint, leopard, { Y: GOLD }, 4, 6);
  }
};

const ORIFLAMME = "#c8362a";

/** Francos: a auriflama de Saint-Denis, vermelha, com pontas soltas. */
const franks: NationStyle = {
  color: "#3a5aa8",
  accent: ORIFLAMME,
  paintFlag: (paint) => {
    fill(paint, ORIFLAMME, 0, 0, 9, FLAG_HEIGHT - 1);
    for (let y = 0; y < FLAG_HEIGHT; y++) {
      if (y % 3 !== 2) fill(paint, ORIFLAMME, 10, y, FLAG_WIDTH - 1 - (y % 3), y);
    }
    sprite(paint, [".Y.", "YYY", ".Y."], { Y: GOLD }, 3, 3);
  }
};

/** Bretões: arminhos negros sobre branco (armas dos duques da Bretanha). */
const bretons: NationStyle = {
  color: "#6b4a8a",
  accent: INK,
  paintFlag: (paint) => {
    fill(paint, WHITE);
    const ermine = [".K.", "KKK", ".K.", "K.K"];
    for (const [x, y] of [
      [1, 0],
      [6, 0],
      [11, 0],
      [3, 5],
      [8, 5],
      [13, 5]
    ] as const) {
      sprite(paint, ermine, { K: INK }, x, y);
    }
  }
};

const IRISH_BLUE = "#2f5f9a";

/** Irlandeses: harpa dourada sobre azul (reconstrução livre). */
const irish: NationStyle = {
  color: "#3f8a4a",
  accent: GOLD,
  paintFlag: (paint) => {
    fill(paint, IRISH_BLUE);
    sprite(paint, ["YYYYY.", "Y..Y.Y", "Y.Y..Y", "YY...Y", "Y....Y", "Y...Y.", "YYYY.."], { Y: GOLD }, 5, 1);
  }
};

const WESSEX_RED = "#9e2b25";

/** Anglo-saxões: serpe dourada de Wessex (reconstrução livre). */
const saxons: NationStyle = {
  color: "#b8860b",
  accent: WESSEX_RED,
  paintFlag: (paint) => {
    fill(paint, WESSEX_RED);
    sprite(paint, ["..YY...", ".YYYY.Y", "YY.YYYY", "...YYY.", "..YY.Y.", ".Y...Y."], { Y: GOLD }, 4, 2);
  }
};

const NAVARRE_RED = "#b3261e";

/** Bascos: correntes douradas sobre vermelho (Reino de Navarra). */
const basques: NationStyle = {
  color: "#c0392b",
  accent: GOLD,
  paintFlag: (paint) => {
    fill(paint, NAVARRE_RED);
    for (let i = 0; i < FLAG_WIDTH; i += 2) {
      paint(i, 0, GOLD);
      paint(i, FLAG_HEIGHT - 1, GOLD);
    }
    for (let y = 0; y < FLAG_HEIGHT; y += 2) {
      paint(0, y, GOLD);
      paint(FLAG_WIDTH - 1, y, GOLD);
      paint(7, y, GOLD);
    }
    for (let x = 1; x < FLAG_WIDTH - 1; x += 2) paint(x, 4, GOLD);
    sprite(paint, ["YYY", "Y.Y", "YYY"], { Y: GOLD }, 6, 3);
  }
};

// ── Oceania (séc. XVIII–XIX) ────────────────────────────────────

const US_RED = "#b22234";
const US_BLUE = "#3c3b6e";

/** Estados Unidos: listras vermelhas e brancas, estrelas no cantão. */
const usa: NationStyle = {
  color: "#5a7fb0",
  accent: US_RED,
  paintFlag: (paint) => {
    for (let y = 0; y < FLAG_HEIGHT; y++) fill(paint, y % 2 === 0 ? US_RED : WHITE, 0, y, FLAG_WIDTH - 1, y);
    fill(paint, US_BLUE, 0, 0, 6, 4);
    for (const [x, y] of [
      [1, 1],
      [3, 1],
      [5, 1],
      [2, 3],
      [4, 3]
    ] as const) {
      paint(x, y, WHITE);
    }
  }
};

const RUSSIA_BLUE = "#2b4fa0";
const RUSSIA_RED = "#c0392b";

/** Rússia: tricolor da marinha mercante (branco, azul, vermelho). */
const russia: NationStyle = {
  color: "#3b8f8f",
  accent: RUSSIA_BLUE,
  paintFlag: (paint) => {
    fill(paint, WHITE, 0, 0, FLAG_WIDTH - 1, 2);
    fill(paint, RUSSIA_BLUE, 0, 3, FLAG_WIDTH - 1, 6);
    fill(paint, RUSSIA_RED, 0, 7, FLAG_WIDTH - 1, 9);
  }
};

/** Alemanha: preto, branco e vermelho (Império Alemão, 1871). */
const germany: NationStyle = {
  color: "#3a3a3a",
  accent: "#c8102e",
  paintFlag: (paint) => {
    fill(paint, "#1c1c1c", 0, 0, FLAG_WIDTH - 1, 2);
    fill(paint, WHITE, 0, 3, FLAG_WIDTH - 1, 6);
    fill(paint, "#c8102e", 0, 7, FLAG_WIDTH - 1, 9);
  }
};

export const NATION_STYLES: Readonly<Record<NationId, NationStyle>> = {
  portugal,
  spain,
  england,
  france,
  netherlands,
  venice,
  norse,
  normans,
  franks,
  bretons,
  irish,
  saxons,
  basques,
  usa,
  russia,
  germany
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
