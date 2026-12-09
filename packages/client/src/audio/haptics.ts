import type { Cue } from "./sound.ts";

/**
 * Vibração leve nos momentos que contam, onde o aparelho permite (Android;
 * o Safari do iPhone ignora). Segue o mesmo botão de som do menu.
 */
const PATTERNS: Readonly<Partial<Record<Cue, number | readonly number[]>>> = {
  found: 30,
  build: 20,
  coin: 12,
  combat: [30, 40, 30],
  victory: [20, 30, 60],
  defeat: 80,
  letter: 15,
  error: [10, 30, 10],
  turn: 10
};

export const buzz = (cue: Cue): void => {
  const pattern = PATTERNS[cue];
  if (pattern === undefined || typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(typeof pattern === "number" ? pattern : [...pattern]);
  } catch {
    // Sem vibração disponível: nada a fazer.
  }
};
