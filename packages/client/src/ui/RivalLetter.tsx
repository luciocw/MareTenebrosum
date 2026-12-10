import { findPlayer, type GameState } from "@mare/engine";
import type { Dispatch } from "react";
import { GOVERNOR_KEYS } from "../i18n/cast.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { NATION_NAME_KEYS } from "../i18n/names.ts";
import type { UiAction } from "../state/uiReducer.ts";
import { Flag } from "./Flag.tsx";

interface RivalLetterProps {
  readonly game: GameState;
  readonly demand: { readonly from: string; readonly gold: number };
  readonly dispatch: Dispatch<UiAction>;
}

/** Carta de um governador rival pedindo ouro. */
export const RivalLetter = ({ game, demand, dispatch }: RivalLetterProps) => {
  const t = useTranslate();
  const rival = findPlayer(game, demand.from);
  if (rival === null) return null;
  const nation = t(NATION_NAME_KEYS[rival.nation]);
  return (
    <div className="letter-backdrop" role="alertdialog" aria-label={t("rivalDemand.title")}>
      <article className="letter">
        <header className="settlement__header">
          <Flag nation={rival.nation} scale={3} />
          <h1 className="letter__title">{t("rivalDemand.title")}</h1>
        </header>
        <p className="letter__body">{t("rivalDemand.body", { nation, gold: demand.gold })}</p>
        <p className="letter__signature">— {t(GOVERNOR_KEYS[rival.nation])}</p>
        <div className="letter__actions">
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "answerRivalDemand", accept: false })}>
            {t("rivalDemand.refuse")}
          </button>
          <button type="button" className="wax-seal wax-seal--wide" onClick={() => dispatch({ type: "answerRivalDemand", accept: true })}>
            {t("rivalDemand.pay", { gold: demand.gold })}
          </button>
        </div>
      </article>
    </div>
  );
};
