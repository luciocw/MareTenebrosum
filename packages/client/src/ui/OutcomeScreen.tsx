import { peoplesFate, score, type GameState } from "@mare/engine";
import { useState, type Dispatch } from "react";
import { useTranslate } from "../i18n/i18n.tsx";
import { NATION_NAME_KEYS, RUPTURE_KEYS, TRIBE_NAME_KEYS } from "../i18n/names.ts";
import { ACHIEVEMENT_KEYS, earnedAchievements, unlockAchievements } from "../state/achievements.ts";
import { Chronicle } from "./Chronicle.tsx";
import { HistoryChart } from "./HistoryChart.tsx";
import type { MessageKey } from "../i18n/ptBR.ts";
import type { UiAction } from "../state/uiReducer.ts";

interface OutcomeScreenProps {
  readonly game: GameState;
  readonly onNewGame: () => void;
  readonly dispatch: Dispatch<UiAction>;
}

const TEXTS: Readonly<Record<"won" | "lost" | "autonomy" | "timeUp", { readonly title: MessageKey; readonly body: MessageKey }>> = {
  won: { title: "outcome.won.title", body: "outcome.won.body" },
  lost: { title: "outcome.lost.title", body: "outcome.lost.body" },
  autonomy: { title: "outcome.autonomy.title", body: "outcome.autonomy.body" },
  timeUp: { title: "outcome.timeUp.title", body: "outcome.timeUp.body" }
};

/** Fim de partida: o resultado e a pontuação. */
export const OutcomeScreen = ({ game, onNewGame, dispatch }: OutcomeScreenProps) => {
  const t = useTranslate();
  const [copied, setCopied] = useState(false);
  // Conquistas cumpridas nesta partida: guardadas uma vez, ao abrir o resultado.
  const [fresh] = useState(() => unlockAchievements(earnedAchievements(game, game.currentPlayerId)));
  if (game.outcome === null) return null;
  const humans = game.players.filter((p) => !p.ai && !p.crown);
  const me = game.players.find((p) => p.id === game.currentPlayerId);
  const expedition = game.mode.kind === "expedition";
  const rupture = RUPTURE_KEYS[game.campaign];
  const fates = peoplesFate(game);
  const text: { readonly title: MessageKey; readonly body: MessageKey } = expedition
    ? { title: "outcome.expedition.title", body: "outcome.expedition.body" }
    : game.outcome === "won"
      ? { title: rupture.wonTitle, body: rupture.wonBody }
      : game.outcome === "autonomy"
        ? { title: rupture.autonomyTitle, body: rupture.autonomyBody }
        : TEXTS[game.outcome];
  const points = score(game, game.currentPlayerId);
  const day = game.mode.kind === "expedition" ? game.mode.daily : null;
  const share = async (): Promise<void> => {
    const line = t("outcome.shareText", { day: day ?? "", score: points });
    try {
      await navigator.clipboard.writeText(line);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="letter-backdrop" role="alertdialog" aria-label={t(text.title)}>
      <article className={`letter outcome outcome--${game.outcome}`}>
        <h1 className="letter__title outcome__title">{t(text.title)}</h1>
        <p className="letter__body">{t(text.body)}</p>
        <p className="numeral outcome__score">{t("outcome.score", { score: points })}</p>
        {humans.length > 1 && (
          <ul className="outcome__players">
            {humans.map((p) => (
              <li key={p.id}>
                {t(NATION_NAME_KEYS[p.nation])}: <span className="numeral">{score(game, p.id)}</span>
              </li>
            ))}
          </ul>
        )}
        <HistoryChart history={me?.history ?? []} />
        <Chronicle game={game} />
        {fates.length > 0 && (
          <div className="outcome__achievements">
            <h2>{t("fate.title")}</h2>
            <ul>
              {fates.map((fate) => (
                <li key={fate.tribe}>
                  <strong>{t(TRIBE_NAME_KEYS[fate.tribe])}</strong> ·{" "}
                  {fate.villages === 0
                    ? t("fate.gone", { razed: fate.razed })
                    : `${t("fate.villages", { villages: fate.villages })} ${t(`fate.${fate.stance}`)}${fate.razed > 0 ? ` ${t("fate.razed", { razed: fate.razed })}` : ""}`}
                </li>
              ))}
            </ul>
          </div>
        )}
        {fresh.length > 0 && (
          <div className="outcome__achievements">
            <h2>{t("ach.new")}</h2>
            <ul>
              {fresh.map((id) => (
                <li key={id}>
                  <strong>{t(ACHIEVEMENT_KEYS[id].name)}</strong> · {t(ACHIEVEMENT_KEYS[id].text)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {day !== null && (
          <p className="letter__note">
            <button type="button" className="ink-button" onClick={() => void share()}>
              {copied ? t("outcome.copied") : t("outcome.share")}
            </button>
          </p>
        )}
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
