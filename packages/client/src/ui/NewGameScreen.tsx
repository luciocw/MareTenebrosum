import { CAMPAIGN_INFO, CAMPAIGNS, type CampaignId, type NationId } from "@mare/engine";
import { useState } from "react";
import { useTranslate } from "../i18n/i18n.tsx";
import { CAMPAIGN_KEYS } from "../i18n/names.ts";
import { Flag } from "./Flag.tsx";
import { LanguagePicker } from "./LanguagePicker.tsx";

interface NewGameScreenProps {
  readonly canResume: boolean;
  readonly onResume: () => void;
  readonly onStart: (nation: NationId, campaign: CampaignId) => void;
}

/** A mesa do capitão: escolha do mar, da coroa e partida. */
export const NewGameScreen = ({ canResume, onResume, onStart }: NewGameScreenProps) => {
  const t = useTranslate();
  const [campaign, setCampaign] = useState<CampaignId>("americas");
  const [nation, setNation] = useState<NationId>("portugal");
  const nations = CAMPAIGN_INFO[campaign].nations;
  const chosenNation = nations.includes(nation) ? nation : (nations[0] ?? "portugal");

  return (
    <main className="captain-table">
      <div className="captain-table__sheet">
        <LanguagePicker />
        <h1 className="captain-table__title">{t("game.title")}</h1>
        <p className="captain-table__subtitle">{t("game.subtitle")}</p>

        <h2 className="captain-table__prompt">{t("newGame.campaign")}</h2>
        <ul className="campaigns">
          {CAMPAIGNS.map((id) => (
            <li key={id}>
              <button
                type="button"
                className={`campaign${id === campaign ? " campaign--chosen" : ""}`}
                onClick={() => setCampaign(id)}
                aria-pressed={id === campaign}
              >
                <span className="campaign__name">{t(CAMPAIGN_KEYS[id].name)}</span>
                <span className="campaign__era numeral">{t(CAMPAIGN_KEYS[id].era)}</span>
                <span className="campaign__text">{t(CAMPAIGN_KEYS[id].text)}</span>
              </button>
            </li>
          ))}
        </ul>

        <h2 className="captain-table__prompt">{t("newGame.prompt")}</h2>
        <ul className="crowns">
          {nations.map((id) => (
            <li key={id}>
              <button
                type="button"
                className={`crown${id === chosenNation ? " crown--chosen" : ""}`}
                onClick={() => setNation(id)}
                aria-pressed={id === chosenNation}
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
          <button type="button" className="wax-seal wax-seal--wide" onClick={() => onStart(chosenNation, campaign)}>
            {t("newGame.start")}
          </button>
        </div>
      </div>
    </main>
  );
};
