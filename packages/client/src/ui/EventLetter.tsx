import { EVENT_COST, findPlayer, type GameState, type PendingEvent } from "@mare/engine";
import type { Dispatch } from "react";
import { useTranslate } from "../i18n/i18n.tsx";
import { EVENT_KEYS, NATION_NAME_KEYS, TRIBE_NAME_KEYS, unitNameKey } from "../i18n/names.ts";
import type { UiAction } from "../state/uiReducer.ts";

interface EventLetterProps {
  readonly game: GameState;
  readonly event: PendingEvent;
  readonly gold: number;
  readonly dispatch: Dispatch<UiAction>;
}

/** Os nomes que aparecem no texto da carta: colônia, navio, nação, aldeia. */
export const eventParams = (game: GameState, event: PendingEvent, t: (key: Parameters<ReturnType<typeof useTranslate>>[0]) => string) => {
  const colony = game.colonies.find((c) => c.id === event.colonyId)?.name ?? "";
  const ship = game.units.find((u) => u.id === event.unitId);
  const rival = event.otherId === null ? null : findPlayer(game, event.otherId);
  const village = game.settlements.find((s) => s.id === event.otherId);
  return {
    colony,
    ship: ship === undefined ? "" : t(unitNameKey(game.campaign, ship.kind)),
    nation: rival === null ? "" : t(NATION_NAME_KEYS[rival.nation]),
    tribe: village === undefined ? "" : t(TRIBE_NAME_KEYS[village.tribe])
  };
};

/** Carta de evento: uma situação e as escolhas possíveis. */
export const EventLetter = ({ game, event, gold, dispatch }: EventLetterProps) => {
  const t = useTranslate();
  const keys = EVENT_KEYS[event.card];
  const params = eventParams(game, event, t);
  return (
    <div className="letter-backdrop" role="alertdialog" aria-label={t(keys.title, params)}>
      <article className="letter event-letter">
        <p className="event-letter__label">{t("event.label")}</p>
        <h1 className="letter__title">{t(keys.title, params)}</h1>
        <p className="letter__body">{t(keys.body, params)}</p>
        <div className="event-letter__choices">
          {keys.choices.map((choice, index) => {
            const cost = EVENT_COST[`${event.card}.${index}`] ?? 0;
            return (
              <button
                key={choice}
                type="button"
                className={index === 0 ? "ink-button ink-button--primary" : "ink-button"}
                disabled={gold < cost}
                onClick={() => dispatch({ type: "resolveEvent", choice: index })}
              >
                {t(choice, params)}
              </button>
            );
          })}
        </div>
      </article>
    </div>
  );
};
