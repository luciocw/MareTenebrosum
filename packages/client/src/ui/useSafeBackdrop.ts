import { useState } from "react";

/** Tempo em que um clique no fundo é ignorado logo depois de abrir (o fim do toque longo gera um clique). */
const GRACE_MS = 400;

/**
 * Fecha ao tocar no fundo, mas ignora o clique fantasma que o navegador gera
 * ao soltar o dedo depois de um toque longo.
 */
export const useSafeBackdrop = (onClose: () => void): (() => void) => {
  const [openedAt] = useState(() => performance.now());
  return () => {
    if (performance.now() - openedAt < GRACE_MS) return;
    onClose();
  };
};
