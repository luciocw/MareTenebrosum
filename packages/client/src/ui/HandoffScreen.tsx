import { findPlayer, type GameState } from "@mare/engine";
import type { Dispatch } from "react";
import { useTranslate } from "../i18n/i18n.tsx";
import { NATION_NAME_KEYS } from "../i18n/names.ts";
import type { UiAction } from "../state/uiReducer.ts";
import { Flag } from "./Flag.tsx";

interface HandoffScreenProps {
  readonly game: GameState;
  readonly dispatch: Dispatch<UiAction>;
}

/** Modo de dois jogadores: cobre o mapa até o próximo jogador pegar o aparelho. */
export const HandoffScreen = ({ game, dispatch }: HandoffScreenProps) => {
  const t = useTranslate();
  const player = findPlayer(game, game.currentPlayerId);
  if (player === null) return null;
  const nation = t(NATION_NAME_KEYS[player.nation]);
  return (
    <div className="handoff" role="dialog" aria-label={t("handoff.title", { nation })}>
      <div className="handoff__card">
        <Flag nation={player.nation} scale={6} />
        <h1 className="letter__title">{t("handoff.title", { nation })}</h1>
        <p className="letter__body">{t("handoff.body", { nation, turn: game.turn })}</p>
        <button type="button" className="wax-seal wax-seal--wide" onClick={() => dispatch({ type: "takeTurn" })}>
          {t("handoff.start")}
        </button>
      </div>
    </div>
  );
};
