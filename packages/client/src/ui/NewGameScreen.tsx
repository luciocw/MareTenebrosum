import { CAMPAIGN_INFO, CAMPAIGNS, dailyChallenge, EXPEDITION_TURNS, findPlayer, type CampaignId, type GameMode, type GamePace, type GameState, type NationId } from "@mare/engine";
import { useState } from "react";
import { useTranslate } from "../i18n/i18n.tsx";
import { CAMPAIGN_KEYS } from "../i18n/names.ts";
import { Flag } from "./Flag.tsx";
import { LanguagePicker } from "./LanguagePicker.tsx";
import { SaveImport } from "./SaveTransfer.tsx";

interface NewGameScreenProps {
  /** Partida salva no aparelho, se houver. */
  readonly saved: GameState | null;
  readonly onResume: () => void;
  readonly onStart: (nation: NationId, campaign: CampaignId, mode: GameMode, secondNation: NationId | null, pace: GamePace) => void;
  /** Abre uma partida trazida de outro aparelho. */
  readonly onImport: (game: GameState) => void;
  /** Começa o desafio do dia. */
  readonly onDaily: () => void;
  /** Dia de hoje e o recorde neste aparelho. */
  readonly today: string;
  readonly todayBest: number | null;
}

/** A mesa do capitão: escolha do mar, da coroa e partida. */
export const NewGameScreen = ({ saved, onResume, onStart, onImport, onDaily, today, todayBest }: NewGameScreenProps) => {
  const t = useTranslate();
  const [campaign, setCampaign] = useState<CampaignId>("americas");
  const [nation, setNation] = useState<NationId>("portugal");
  const nations = CAMPAIGN_INFO[campaign].nations;
  const chosenNation = nations.includes(nation) ? nation : (nations[0] ?? "portugal");
  const [confirmNew, setConfirmNew] = useState(false);
  const [expedition, setExpedition] = useState(false);
  // Rápido é o padrão: nas simulações, o ritmo normal deixa trechos de 40 a 70 turnos sem novidade.
  const [fast, setFast] = useState(true);
  const [twoPlayers, setTwoPlayers] = useState(false);
  // As escolhas ficam recolhidas: quem só quer jogar zarpa com o padrão em um toque.
  const [customize, setCustomize] = useState(false);
  const [second, setSecond] = useState<NationId | null>(null);
  const others = nations.filter((id) => id !== chosenNation);
  const secondNation = second !== null && others.includes(second) ? second : (others[0] ?? null);
  const [confirmDaily, setConfirmDaily] = useState(false);
  const playDaily = (): void => {
    // O desafio também apaga a partida salva: o mesmo aviso de antes.
    if (saved !== null && !confirmDaily) {
      setConfirmDaily(true);
      return;
    }
    onDaily();
  };
  const daily = dailyChallenge(today);
  const savedNation = saved === null ? null : (findPlayer(saved, saved.currentPlayerId)?.nation ?? null);

  const start = (): void => {
    // Começar outra partida apaga a salva: pede confirmação antes.
    if (saved !== null && !confirmNew) {
      setConfirmNew(true);
      return;
    }
    onStart(
      chosenNation,
      campaign,
      expedition ? { kind: "expedition", turns: EXPEDITION_TURNS, daily: null } : { kind: "campaign" },
      twoPlayers ? secondNation : null,
      fast ? "fast" : "normal"
    );
  };

  return (
    <main className="captain-table">
      <div className="captain-table__sheet">
        <LanguagePicker />
        <h1 className="captain-table__title">{t("game.title")}</h1>
        <p className="captain-table__subtitle">{t("game.subtitle")}</p>

        {saved !== null && savedNation !== null && (
          <section className="saved-voyage" aria-label={t("newGame.savedTitle")}>
            <Flag nation={savedNation} scale={3} />
            <div className="saved-voyage__text">
              <span className="saved-voyage__title">{t("newGame.savedTitle")}</span>
              <span>
                {t(`nation.${savedNation}`)} · {t(CAMPAIGN_KEYS[saved.campaign].name)}
              </span>
              <span className="numeral">
                {t("hud.year", { year: saved.year })} · {t("hud.turn", { turn: saved.turn })}
              </span>
            </div>
            <button type="button" className="wax-seal wax-seal--wide" onClick={onResume}>
              {t("newGame.resume")}
            </button>
          </section>
        )}
        <SaveImport onLoad={onImport} />

        <section className="daily" aria-label={t("daily.title")}>
          <Flag nation={daily.nation} scale={2} />
          <div className="saved-voyage__text">
            <span className="saved-voyage__title">{t("daily.title")}</span>
            <span>
              {t(`nation.${daily.nation}`)} · {t(CAMPAIGN_KEYS[daily.campaign].name)} · {t("daily.turns", { turns: EXPEDITION_TURNS })}
            </span>
            <span className="numeral">{todayBest === null ? t("daily.noRecord") : t("daily.record", { score: todayBest })}</span>
          </div>
          <button type="button" className="ink-button ink-button--primary" onClick={playDaily}>
            {confirmDaily ? t("newGame.confirmNew") : t("daily.play")}
          </button>
          {confirmDaily && (
            <p className="captain-table__warning" role="alert">
              {t("newGame.overwriteWarning")}
            </p>
          )}
        </section>
        {saved !== null && <h2 className="captain-table__prompt">{t("newGame.orNew")}</h2>}

        <section className="voyage-summary" aria-label={t("newGame.summary")}>
          <Flag nation={chosenNation} scale={3} />
          <div className="saved-voyage__text">
            <span className="saved-voyage__title">{t("newGame.summary")}</span>
            <span>
              {t(`nation.${chosenNation}`)} · {t(CAMPAIGN_KEYS[campaign].name)}
            </span>
            <span>
              {t(expedition ? "mode.expedition" : "mode.campaign")} · {t(fast ? "pace.fast" : "pace.normal")}
              {twoPlayers ? ` · ${t("players.two")}` : ""}
            </span>
          </div>
          <button type="button" className="ink-button" aria-expanded={customize} onClick={() => setCustomize(!customize)}>
            {t(customize ? "newGame.customizeClose" : "newGame.customize")}
          </button>
        </section>

        {customize && (
          <>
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

        <h2 className="captain-table__prompt">{t("newGame.mode")}</h2>
        <div className="mode-picker" role="radiogroup" aria-label={t("newGame.mode")}>
          <button type="button" role="radio" aria-checked={!expedition} className={`campaign${expedition ? "" : " campaign--chosen"}`} onClick={() => setExpedition(false)}>
            <span className="campaign__name">{t("mode.campaign")}</span>
            <span className="campaign__text">{t("mode.campaign.text")}</span>
          </button>
          <button type="button" role="radio" aria-checked={expedition} className={`campaign${expedition ? " campaign--chosen" : ""}`} onClick={() => setExpedition(true)}>
            <span className="campaign__name">{t("mode.expedition")}</span>
            <span className="campaign__text">{t("mode.expedition.text", { turns: EXPEDITION_TURNS })}</span>
          </button>
        </div>

        <h2 className="captain-table__prompt">{t("newGame.pace")}</h2>
        <div className="mode-picker" role="radiogroup" aria-label={t("newGame.pace")}>
          <button type="button" role="radio" aria-checked={!fast} className={`campaign${fast ? "" : " campaign--chosen"}`} onClick={() => setFast(false)}>
            <span className="campaign__name">{t("pace.normal")}</span>
            <span className="campaign__text">{t("pace.normal.text")}</span>
          </button>
          <button type="button" role="radio" aria-checked={fast} className={`campaign${fast ? " campaign--chosen" : ""}`} onClick={() => setFast(true)}>
            <span className="campaign__name">{t("pace.fast")}</span>
            <span className="campaign__text">{t("pace.fast.text")}</span>
          </button>
        </div>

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

        <h2 className="captain-table__prompt">{t("newGame.players")}</h2>
        <div className="mode-picker" role="radiogroup" aria-label={t("newGame.players")}>
          <button type="button" role="radio" aria-checked={!twoPlayers} className={`campaign${twoPlayers ? "" : " campaign--chosen"}`} onClick={() => setTwoPlayers(false)}>
            <span className="campaign__name">{t("players.one")}</span>
          </button>
          <button type="button" role="radio" aria-checked={twoPlayers} className={`campaign${twoPlayers ? " campaign--chosen" : ""}`} onClick={() => setTwoPlayers(true)}>
            <span className="campaign__name">{t("players.two")}</span>
            <span className="campaign__text">{t("players.two.text")}</span>
          </button>
        </div>
        {twoPlayers && (
          <>
            <h2 className="captain-table__prompt">{t("newGame.secondNation")}</h2>
            <ul className="crowns crowns--compact">
              {others.map((id) => (
                <li key={id}>
                  <button type="button" className={`crown${id === secondNation ? " crown--chosen" : ""}`} onClick={() => setSecond(id)} aria-pressed={id === secondNation}>
                    <Flag nation={id} scale={3} />
                    <span className="crown__name">{t(`nation.${id}`)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
          </>
        )}

        <div className="captain-table__actions">
          {confirmNew && (
            <button type="button" className="ink-button" onClick={() => setConfirmNew(false)}>
              {t("newGame.keepSaved")}
            </button>
          )}
          <button type="button" className={saved === null ? "wax-seal wax-seal--wide" : "ink-button"} onClick={start}>
            {confirmNew ? t("newGame.confirmNew") : t("newGame.start")}
          </button>
        </div>
        {confirmNew && (
          <p className="captain-table__warning" role="alert">
            {t("newGame.overwriteWarning")}
          </p>
        )}
      </div>
    </main>
  );
};
