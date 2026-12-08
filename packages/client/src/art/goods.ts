import type { BuildingOutput } from "@mare/engine";
import { cachedImage, paintRows } from "./pixels.ts";

export const ICON_SIZE = 8;

const INK = "#2b2118";

/** Ícones 8×8 dos bens. Desenhos originais do projeto. */
const ICONS: Readonly<Record<BuildingOutput, { readonly rows: readonly string[]; readonly palette: Readonly<Record<string, string>> }>> = {
  food: {
    rows: ["..a.a...", ".aaaaa..", "..a.a.a.", ".aaaaaa.", "...a.a..", "...KK...", "...KK...", "...KK..."],
    palette: { a: "#d4a640", K: "#8a6a2a" }
  },
  sugar: {
    rows: [".g...g..", ".gK..gK.", ".g...g..", ".gK..gK.", ".g...g..", ".gK..gK.", ".g...g..", ".g...g.."],
    palette: { g: "#7fa04a", K: "#4f6a35" }
  },
  tobacco: {
    rows: ["...gg...", "..gggg..", ".ggKggg.", ".gggKgg.", "..ggKg..", "...gK...", "....K...", "....K..."],
    palette: { g: "#9a8a3a", K: "#5c4a1f" }
  },
  cotton: {
    rows: ["..ww.ww.", ".wwwwwww", ".wwwwwww", "..wwwww.", "...gKg..", "....K...", "....K...", "........"],
    palette: { w: "#f1ead6", g: "#7c9150", K: "#5c4a37" }
  },
  furs: {
    rows: ["b......b", "bbbbbbbb", ".bBBBBb.", ".bBBBBb.", ".bBBBBb.", ".bbbbbb.", "b.b..b.b", "........"],
    palette: { b: "#7a5634", B: "#a07448" }
  },
  lumber: {
    rows: ["........", ".bbbbbb.", "oBBBBBBo", "obbbbbbo", "oBBBBBBo", ".bbbbbb.", "........", "........"],
    palette: { b: "#7a5634", B: "#9a7048", o: "#c9a26a" }
  },
  ore: {
    rows: ["........", "...gg...", "..gGgg..", ".gGggKg.", ".ggKggg.", "gggggKgg", ".gggggg.", "........"],
    palette: { g: "#8d8a82", G: "#c9c6bd", K: "#5a5750" }
  },
  rum: {
    rows: ["...KK...", "...bb...", "...bb...", "..bbbb..", ".bbbbbb.", ".bwwwwb.", ".bbbbbb.", "..bbbb.."],
    palette: { K: INK, b: "#7a3a22", w: "#e9dcbe" }
  },
  cigars: {
    rows: ["........", "........", "rbbbbbbw", "........", "rbbbbbbw", "........", "rbbbbbbw", "........"],
    palette: { b: "#7a5634", r: "#c0392b", w: "#d9d6c6" }
  },
  cloth: {
    rows: ["........", ".KKKKKK.", ".cccccc.", ".cCcCcc.", ".cccccc.", ".cCcCcc.", ".cccccc.", ".KKKKKK."],
    palette: { K: "#5c4a37", c: "#b9a6d8", C: "#8a75b0" }
  },
  coats: {
    rows: ["..b..b..", ".bbbbbb.", "bbbBBbbb", "b.bBBb.b", "b.bBBb.b", "..bBBb..", "..bbbb..", "..b..b.."],
    palette: { b: "#7a4a2a", B: "#a87a4a" }
  },
  tools: {
    rows: ["gggg....", "gggg....", ".bb.....", "..bb....", "...bb...", "....bb..", ".....bb.", "......b."],
    palette: { g: "#8d8a82", b: "#7a5634" }
  },
  muskets: {
    rows: [".......g", "......g.", ".....g..", "....g...", "...b....", "..bb....", ".bbb....", "bb......"],
    palette: { g: "#5a5750", b: "#7a5634" }
  },
  hammers: {
    rows: [".gggg...", ".ggggg..", ".gggg...", "...b....", "...b....", "...b....", "...b....", "...b...."],
    palette: { g: "#6e5d4b", b: "#9a7048" }
  }
};

export const goodIcon = (good: BuildingOutput): string => {
  const icon = ICONS[good];
  return cachedImage(`good:${good}`, ICON_SIZE, ICON_SIZE, (paint) => paintRows(paint, icon.rows, icon.palette));
};

/** Moeda de ouro 8×8. */
export const goldIcon = (): string =>
  cachedImage("gold", ICON_SIZE, ICON_SIZE, (paint) =>
    paintRows(paint, ["..yyyy..", ".yYYYYy.", "yYyyyyYy", "yYyKKyYy", "yYyKKyYy", "yYyyyyYy", ".yYYYYy.", "..yyyy.."], {
      y: "#b8892f",
      Y: "#e2bd5a",
      K: "#8a6a2a"
    })
  );
