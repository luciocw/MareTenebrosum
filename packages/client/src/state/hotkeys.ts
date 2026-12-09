import type { UiAction } from "./uiReducer.ts";

/**
 * Atalhos de teclado de uma letra. Ficam juntos aqui para que a letra mostrada
 * no botão seja sempre a mesma que a tecla aciona.
 */
export const LETTER_ACTIONS: Readonly<Partial<Record<string, UiAction>>> = {
  KeyW: { type: "skipUnit" },
  KeyF: { type: "toggleFortify" },
  KeyR: { type: "pioneerWork", work: "road" },
  KeyP: { type: "pioneerWork", work: "plow" },
  KeyL: { type: "pioneerWork", work: "clear" },
  KeyT: { type: "equipPioneer" },
  KeyA: { type: "openRouteEditor" },
  KeyZ: { type: "undoMove" },
  KeyO: { type: "sailHome" },
  KeyX: { type: "explore" },
  KeyB: { type: "foundColony" },
  KeyV: { type: "openSelectedColony" },
  KeyE: { type: "openEurope" },
  KeyC: { type: "openCouncil" },
  KeyD: { type: "openDiplomacy" }
};

/** Letra de cada ordem do painel (pela chave da ordem em orderActions). */
export const ORDER_HOTKEYS: Readonly<Partial<Record<string, string>>> = {
  found: "B",
  colony: "V",
  "work-road": "R",
  "work-plow": "P",
  "work-clear": "L",
  undo: "Z",
  explore: "X",
  skip: "W",
  next: "N",
  home: "O",
  fortify: "F",
  equip: "T",
  route: "A"
};

/** Letras da barra do topo e do painel. */
export const HOTKEY_EUROPE = "E";
export const HOTKEY_COUNCIL = "C";
export const HOTKEY_DIPLOMACY = "D";
export const HOTKEY_MORE = "M";
export const HOTKEY_HELP = "?";
