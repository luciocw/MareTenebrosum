import {
  DECLARATION_THRESHOLD,
  FATHERS,
  READINESS_READY,
  autonomyTerms,
  petitionTerms,
  fatherCost,
  findPlayer,
  nationRebelPercent,
  warReadiness,
  type FatherId,
  type GameState
} from "@mare/engine";
import { useState, type Dispatch } from "react";
import { portrait } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { FATHER_KEYS, RUPTURE_KEYS } from "../i18n/names.ts";
import type { JournalEntry, UiAction } from "../state/uiReducer.ts";
import { Journal } from "./Journal.tsx";

interface CouncilScreenProps {
  readonly game: GameState;
  readonly confirmDeclare: boolean;
  readonly journal: readonly JournalEntry[];
  readonly dispatch: Dispatch<UiAction>;
}

const Portrait = ({ father }: { readonly father: FatherId }) => (
  <img className="pixel-icon portrait" src={portrait(FATHERS.indexOf(father))} width={36} height={36} alt="" />
);

/** Conselho: rebeldia, personagens históricos e a declaração de independência. */
export const CouncilScreen = ({ game, confirmDeclare, journal, dispatch }: CouncilScreenProps) => {
  const t = useTranslate();
  const player = findPlayer(game, game.currentPlayerId);
  if (player === null) return null;
  const rebels = nationRebelPercent(game, player.id);
  const cost = fatherCost(player.fathers.length);
  const readiness = warReadiness(game, player.id);
  const terms = autonomyTerms(game, player.id);
  const [confirmAutonomy, setConfirmAutonomy] = useState(false);
  const petition = petitionTerms(game, player.id);
  const [confirmPetition, setConfirmPetition] = useState(false);
  const rupture = RUPTURE_KEYS[game.campaign];
  const canDeclare = player.independence === "colony" && rebels >= DECLARATION_THRESHOLD;

  return (
    <div className="colony" role="dialog" aria-label={t("council.title")}>
      <div className="colony__sheet">
        <header className="colony__header">
          <div className="colony__title">
            <h1>{t("council.title")}</h1>
            <span className="colony__population">{t("council.rebels", { percent: rebels })}</span>
          </div>
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "closeCouncil" })}>
            {t("colony.back")}
          </button>
        </header>

        <Journal entries={journal} className="colony__journal" />

        <div className="colony__columns">
          <section className="colony__section">
            <h2>{t("council.next")}</h2>
            <div className="progress">
              <span className="progress__bar" aria-hidden="true">
                <span className="progress__fill" style={{ width: `${Math.min(100, Math.round((player.fatherProgress / cost) * 100))}%` }} />
              </span>
              <span className="numeral">{t("council.progress", { bells: player.fatherProgress, cost })}</span>
            </div>
            {player.fatherCandidates.length > 0 && <p className="colony__hint">{t("council.choose")}</p>}
            <ul className="dock">
              {player.fatherCandidates.map((father) => (
                <li key={father}>
                  <button
                    type="button"
                    className={`father${player.chosenFather === father ? " father--chosen" : ""}`}
                    onClick={() => dispatch({ type: "chooseFather", father })}
                  >
                    <Portrait father={father} />
                    <span className="father__text">
                      <span className="father__name">{t(FATHER_KEYS[father].name)}</span>
                      <span className="father__bonus">{t(FATHER_KEYS[father].bonus)}</span>
                    </span>
                    {player.chosenFather === father && <span className="berth__chosen">{t("council.chosen")}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="colony__section">
            <h2>{t("council.members")}</h2>
            {player.fathers.length === 0 && <p className="colony__hint">{t("council.empty")}</p>}
            <ul className="dock">
              {player.fathers.map((father) => (
                <li key={father} className="father father--member">
                  <Portrait father={father} />
                  <span className="father__text">
                    <span className="father__name">{t(FATHER_KEYS[father].name)}</span>
                    <span className="father__bonus">{t(FATHER_KEYS[father].bonus)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="colony__section">
            <h2>{t(rupture.declare)}</h2>
            <p className="colony__hint">{t("council.rebelsHint")}</p>
            <p className="colony__hint">{t(rupture.note)}</p>
            <span className="progress__bar rebels-bar" aria-hidden="true">
              <span className="progress__fill" style={{ width: `${rebels}%` }} />
              <span className="rebels-bar__mark" style={{ left: `${DECLARATION_THRESHOLD}%` }} />
            </span>
            {player.independence === "colony" && (
              <div className={`readiness readiness--${readiness.level}`}>
                <strong>{t(`council.readiness.${readiness.level}`)}</strong>
                <span className="numeral">{t("council.readiness.count", { soldiers: readiness.soldiers, royal: readiness.royal })}</span>
                <span className="progress__bar rebels-bar" aria-hidden="true">
                  <span className="progress__fill" style={{ width: `${Math.min(100, readiness.percent)}%` }} />
                  <span className="rebels-bar__mark" style={{ left: `${READINESS_READY}%` }} />
                </span>
                <span className="colony__hint">{t(`council.readiness.${readiness.level}.text`, { needed: Math.max(0, Math.ceil((readiness.royal * READINESS_READY) / 100) - readiness.soldiers) })}</span>
              </div>
            )}
            {player.independence === "declared" ? (
              <>
                <p className="colony__hint colony__hint--active">{t("council.war", { count: player.refRemaining })}</p>
                <div className="readiness">
                  <strong>{t("council.autonomy")}</strong>
                  <span className="colony__hint">
                    {terms.available
                      ? t("council.autonomy.open")
                      : !terms.holding
                        ? t("council.autonomy.losing")
                        : t("council.autonomy.wait", { turns: terms.turnsLeft })}
                  </span>
                  {terms.available && !confirmAutonomy && (
                    <button type="button" className="ink-button" onClick={() => setConfirmAutonomy(true)}>
                      {t("council.autonomy.propose")}
                    </button>
                  )}
                  {terms.available && confirmAutonomy && (
                    <div className="settlement__confirm">
                      <span>{t("council.autonomy.warning")}</span>
                      <button type="button" className="wax-seal wax-seal--wide" onClick={() => dispatch({ type: "negotiateAutonomy" })}>
                        {t("council.autonomy.sign")}
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : confirmDeclare ? (
              <div className="settlement__confirm">
                <span>{t("council.declareWarning")}</span>
                <button type="button" className="wax-seal wax-seal--wide" onClick={() => dispatch({ type: "declareIndependence" })}>
                  {t("council.confirmDeclare")}
                </button>
              </div>
            ) : (
              <>
                <button type="button" className="ink-button ink-button--primary" disabled={!canDeclare} onClick={() => dispatch({ type: "requestDeclare" })}>
                  {t(rupture.declare)}
                </button>
                {!canDeclare && <p className="colony__hint">{t("council.declareLocked")}</p>}
                {petition.threshold !== null && (
                  <div className="readiness">
                    <strong>{t("council.petition")}</strong>
                    <span className="colony__hint">{t("council.petition.text", { percent: petition.threshold })}</span>
                    {confirmPetition ? (
                      <div className="settlement__confirm">
                        <span>{t("council.petition.warning")}</span>
                        <button type="button" className="wax-seal wax-seal--wide" onClick={() => dispatch({ type: "petitionSelfRule" })}>
                          {t("council.petition.sign")}
                        </button>
                      </div>
                    ) : (
                      <button type="button" className="ink-button" disabled={!petition.available} onClick={() => setConfirmPetition(true)}>
                        {t("council.petition.send")}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
