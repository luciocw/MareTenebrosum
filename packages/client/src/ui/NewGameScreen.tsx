import { NATIONS, type NationId } from "@mare/engine";
import { useState } from "react";
import { useTranslate } from "../i18n/i18n.tsx";
import { Flag } from "./Flag.tsx";
import { LanguagePicker } from "./LanguagePicker.tsx";

interface NewGameScreenProps {
  readonly canResume: boolean;
  readonly onResume: () => void;
  readonly onStart: (nation: NationId) => void;
}

/** A mesa do capitão: escolha da coroa e partida. */
export const NewGameScreen = ({ canResume, onResume, onStart }: NewGameScreenProps) => {
  const t = useTranslate();
  const [nation, setNation] = useState<NationId>("portugal");

  return (
    <main className="captain-table">
      <div className="captain-table__sheet">
        <LanguagePicker />
        <h1 className="captain-table__title">{t("game.title")}</h1>
        <p className="captain-table__subtitle">{t("game.subtitle")}</p>

        <h2 className="captain-table__prompt">{t("newGame.prompt")}</h2>
        <ul className="crowns">
          {NATIONS.map((id) => (
            <li key={id}>
              <button
                type="button"
                className={`crown${id === nation ? " crown--chosen" : ""}`}
                onClick={() => setNation(id)}
                aria-pressed={id === nation}
              >
                <Flag nation={id} scale={4} />
                <span className="crown__name">{t(`nation.${id}`)}</span>
                <span className="crown__bonus">{t(`nation.${id}.bonus`)}</span>
                <span className="crown__flag-note">{t(`nation.${id}.flag`)}</span>
              </button>
            </li>
          ))}
        </ul>

        <div className="captain-table__actions">
          {canResume && (
            <button type="button" className="ink-button" onClick={onResume}>
              {t("newGame.resume")}
            </button>
          )}
          <button type="button" className="wax-seal wax-seal--wide" onClick={() => onStart(nation)}>
            {t("newGame.start")}
          </button>
        </div>
      </div>
    </main>
  );
};
