import { score, type GameState } from "@mare/engine";
import type { Dispatch } from "react";
import { useTranslate } from "../i18n/i18n.tsx";
import type { MessageKey } from "../i18n/ptBR.ts";
import type { UiAction } from "../state/uiReducer.ts";

interface OutcomeScreenProps {
  readonly game: GameState;
  readonly onNewGame: () => void;
  readonly dispatch: Dispatch<UiAction>;
}

const TEXTS: Readonly<Record<"won" | "lost" | "timeUp", { readonly title: MessageKey; readonly body: MessageKey }>> = {
  won: { title: "outcome.won.title", body: "outcome.won.body" },
  lost: { title: "outcome.lost.title", body: "outcome.lost.body" },
  timeUp: { title: "outcome.timeUp.title", body: "outcome.timeUp.body" }
};

/** Fim de partida: o resultado e a pontuação. */
export const OutcomeScreen = ({ game, onNewGame, dispatch }: OutcomeScreenProps) => {
  const t = useTranslate();
  if (game.outcome === null) return null;
  const text = TEXTS[game.outcome];
  return (
    <div className="letter-backdrop" role="alertdialog" aria-label={t(text.title)}>
      <article className={`letter outcome outcome--${game.outcome}`}>
        <h1 className="letter__title outcome__title">{t(text.title)}</h1>
        <p className="letter__body">{t(text.body)}</p>
        <p className="numeral outcome__score">{t("outcome.score", { score: score(game, game.currentPlayerId) })}</p>
        <div className="letter__actions">
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "dismissOutcome" })}>
            {t("outcome.continue")}
          </button>
          <button type="button" className="wax-seal wax-seal--wide" onClick={onNewGame}>
            {t("action.newGame")}
          </button>
        </div>
      </article>
    </div>
  );
};
