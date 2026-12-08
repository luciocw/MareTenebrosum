import { relationOf, type GameState } from "@mare/engine";
import type { Dispatch } from "react";
import { useTranslate } from "../i18n/i18n.tsx";
import { NATION_NAME_KEYS } from "../i18n/names.ts";
import type { JournalEntry, UiAction } from "../state/uiReducer.ts";
import { Flag } from "./Flag.tsx";
import { Journal } from "./Journal.tsx";

interface DiplomacyScreenProps {
  readonly game: GameState;
  readonly journal: readonly JournalEntry[];
  readonly dispatch: Dispatch<UiAction>;
}

/** Gabinete de diplomacia: paz, guerra e tensão com cada potência rival. */
export const DiplomacyScreen = ({ game, journal, dispatch }: DiplomacyScreenProps) => {
  const t = useTranslate();
  const rivals = game.players.filter((p) => p.id !== game.currentPlayerId);

  return (
    <div className="letter-backdrop" role="dialog" aria-label={t("diplomacy.title")} onClick={() => dispatch({ type: "closeDiplomacy" })}>
      <article className="letter diplomacy" onClick={(event) => event.stopPropagation()}>
        <h1 className="letter__title">{t("diplomacy.title")}</h1>
        <Journal entries={journal} className="colony__journal" />
        <ul className="diplomacy__list">
          {rivals.map((rival) => {
            const relation = relationOf(game, game.currentPlayerId, rival.id);
            if (relation === null) return null;
            const atWar = relation.stance === "war";
            return (
              <li key={rival.id} className={`diplomacy__row${atWar ? " diplomacy__row--war" : ""}`}>
                <Flag nation={rival.nation} scale={3} />
                <div className="diplomacy__info">
                  <span className="diplomacy__name">{t(NATION_NAME_KEYS[rival.nation])}</span>
                  <span className="diplomacy__stance">{t(atWar ? "diplomacy.war" : "diplomacy.peace")}</span>
                  <span className="diplomacy__tension" aria-label={`${t("diplomacy.tension")} ${relation.tension}`}>
                    <span className="progress__bar">
                      <span className="progress__fill diplomacy__fill" style={{ width: `${relation.tension}%` }} />
                    </span>
                  </span>
                </div>
                {atWar ? (
                  <button type="button" className="ink-button" onClick={() => dispatch({ type: "proposePeace", rivalId: rival.id })}>
                    {t("diplomacy.proposePeace")}
                  </button>
                ) : (
                  <button type="button" className="ink-button ink-button--danger" onClick={() => dispatch({ type: "declareWar", rivalId: rival.id })}>
                    {t("diplomacy.declareWar")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <p className="letter__note">{t("diplomacy.hint")}</p>
        <div className="letter__actions">
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "closeDiplomacy" })}>
            {t("settlement.close")}
          </button>
        </div>
      </article>
    </div>
  );
};
