import { useEffect, useRef } from "react";
import type { UiAction } from "../../state/uiReducer.ts";

interface AutoBattleProps {
  /** A ação que resolve a batalha sem abrir a preparação. */
  readonly action: UiAction;
  readonly dispatch: (action: UiAction) => void;
}

/**
 * Batalha que o ajuste "Batalhas" manda resolver sozinha: dispara a resolução uma única vez
 * (a chave do componente troca entre batalhas) e não desenha nada.
 */
export const AutoBattle = ({ action, dispatch }: AutoBattleProps) => {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    dispatch(action);
  }, [action, dispatch]);
  return null;
};
