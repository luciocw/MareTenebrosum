/** Pincel de pixel art: pinta um pixel numa coordenada. */
export type Paint = (x: number, y: number, color: string) => void;

/** Cria um canvas pequeno e pinta pixel a pixel. */
export const drawPixels = (width: number, height: number, draw: (paint: Paint) => void): HTMLCanvasElement => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("Canvas 2D indisponível");
  draw((x, y, color) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    context.fillStyle = color;
    context.fillRect(x, y, 1, 1);
  });
  return canvas;
};

/** Pinta um bitmap de caracteres; caractere fora da paleta = transparente. */
export const paintRows = (
  paint: Paint,
  rows: readonly string[],
  palette: Readonly<Record<string, string>>,
  offsetX = 0,
  offsetY = 0
): void => {
  rows.forEach((row, y) => {
    [...row].forEach((char, x) => {
      const color = palette[char];
      if (color !== undefined) paint(offsetX + x, offsetY + y, color);
    });
  });
};

const imageCache = new Map<string, string>();

/** Imagem (data URL) gerada uma vez por chave, para usar em <img>. */
export const cachedImage = (key: string, width: number, height: number, draw: (paint: Paint) => void): string => {
  const cached = imageCache.get(key);
  if (cached !== undefined) return cached;
  const url = drawPixels(width, height, draw).toDataURL();
  imageCache.set(key, url);
  return url;
};
