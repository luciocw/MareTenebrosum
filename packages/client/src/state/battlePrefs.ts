import { isBigBattle, type BattleSetup } from "@mare/engine";

/** Quais batalhas abrem a tela: todas, só as grandes ou nenhuma (resolução automática). */
export const BATTLE_MODES = ["always", "big", "auto"] as const;

export type BattleMode = (typeof BATTLE_MODES)[number];

const BATTLE_KEY = "mare-tenebrosum:battles";

const isBattleMode = (value: string | null): value is BattleMode => BATTLE_MODES.some((mode) => mode === value);

export const loadBattleMode = (): BattleMode => {
  try {
    const stored = window.localStorage.getItem(BATTLE_KEY);
    return isBattleMode(stored) ? stored : "big";
  } catch {
    return "big";
  }
};

export const saveBattleMode = (mode: BattleMode): void => {
  try {
    window.localStorage.setItem(BATTLE_KEY, mode);
  } catch {
    // Sem armazenamento: vale só nesta sessão.
  }
};

export const nextBattleMode = (mode: BattleMode): BattleMode => BATTLE_MODES[(BATTLE_MODES.indexOf(mode) + 1) % BATTLE_MODES.length] ?? "big";

/** Esta batalha abre a tela de preparação ou se resolve sozinha? */
export const playsBattle = (mode: BattleMode, setup: BattleSetup): boolean =>
  mode === "always" || (mode === "big" && isBigBattle(setup));
