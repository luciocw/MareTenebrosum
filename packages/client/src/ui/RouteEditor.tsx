import { GOODS, UNIT_INFO, findPlayer, findUnit, type GameState } from "@mare/engine";
import { useState, type Dispatch } from "react";
import { goodIcon } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { EUROPE_PORT_KEYS, GOOD_NAME_KEYS, unitNameKey } from "../i18n/names.ts";
import type { JournalEntry, UiAction, UiState } from "../state/uiReducer.ts";
import { Journal } from "./Journal.tsx";

interface RouteEditorProps {
  readonly game: GameState;
  readonly editor: NonNullable<UiState["routeEditor"]>;
  readonly journal: readonly JournalEntry[];
  readonly dispatch: Dispatch<UiAction>;
}

/** Montagem da rota automática: paradas em ordem e o que carregar em cada uma. */
export const RouteEditor = ({ game, editor, journal, dispatch }: RouteEditorProps) => {
  const t = useTranslate();
  // Uma parada aberta por vez: no celular, a lista não vira um paredão de botões.
  const [open, setOpen] = useState<number | null>(null);
  const unit = findUnit(game, editor.unitId);
  if (unit === null) return null;
  const sea = UNIT_INFO[unit.kind].domain === "sea";
  const homePort = t(EUROPE_PORT_KEYS[findPlayer(game, unit.owner)?.nation ?? "portugal"]);
  const colonies = game.colonies.filter((c) => c.owner === unit.owner);
  const stopName = (target: string): string =>
    target === "europe" ? t("route.europe", { port: homePort }) : (colonies.find((c) => c.id === target)?.name ?? "?");

  return (
    <div className="letter-backdrop" role="dialog" aria-label={t("route.title")} onClick={() => dispatch({ type: "closeRouteEditor" })}>
      <article className="letter route-editor" onClick={(event) => event.stopPropagation()}>
        <h1 className="letter__title">
          {t("route.title")} · {t(unitNameKey(game.campaign, unit.kind))}
        </h1>
        <p className="letter__note">{t("route.hint")}</p>
        <Journal entries={journal} className="colony__journal" />

        <h2 className="docks__title">{t("route.stops")}</h2>
        {editor.stops.length === 0 && <p className="colony__hint">{t("route.empty")}</p>}
        <ol className="route-editor__stops">
          {editor.stops.map((stop, index) => (
            <li key={`${index}-${stop.target}`} className="route-stop">
              <div className="route-stop__head">
                <button
                  type="button"
                  className="route-stop__toggle"
                  aria-expanded={(open ?? editor.stops.length - 1) === index}
                  onClick={() => setOpen((open ?? editor.stops.length - 1) === index ? -1 : index)}
                >
                  <span className="numeral">{index + 1}.</span> <strong>{stopName(stop.target)}</strong>
                  <span className="route-stop__summary">
                    {stop.load.length === 0
                      ? t("route.loadNothing")
                      : stop.load.map((good) => <img key={good} className="pixel-icon" src={goodIcon(good)} width={14} height={14} alt={t(GOOD_NAME_KEYS[good])} />)}
                  </span>
                </button>
                <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "removeRouteStop", index })}>
                  {t("route.remove")}
                </button>
              </div>
              {(open ?? editor.stops.length - 1) === index && (
                <div className="route-goods">
                  <span className="route-goods__label">{t("route.load")}</span>
                  {GOODS.map((good) => (
                    <button
                      key={good}
                      type="button"
                      className={`route-good${stop.load.includes(good) ? " route-good--on" : ""}`}
                      aria-pressed={stop.load.includes(good)}
                      onClick={() => dispatch({ type: "toggleRouteLoad", index, good })}
                    >
                      <img className="pixel-icon" src={goodIcon(good)} width={20} height={20} alt="" />
                      <span>{t(GOOD_NAME_KEYS[good])}</span>
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>

        <h2 className="docks__title">{t("route.add")}</h2>
        <div className="tile-goods">
          {colonies.map((colony) => (
            <button key={colony.id} type="button" className="ink-button ink-button--small" onClick={() => {
                dispatch({ type: "addRouteStop", target: colony.id });
                setOpen(editor.stops.length);
              }}
            >
              + {colony.name}
            </button>
          ))}
          {sea && (
            <button type="button" className="ink-button ink-button--small" onClick={() => {
                dispatch({ type: "addRouteStop", target: "europe" });
                setOpen(editor.stops.length);
              }}
            >
              + {t("route.europe", { port: homePort })}
            </button>
          )}
        </div>

        <div className="letter__actions">
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "closeRouteEditor" })}>
            {t("menu.close")}
          </button>
          <button type="button" className="wax-seal wax-seal--wide" disabled={editor.stops.length < 2} onClick={() => dispatch({ type: "startRoute" })}>
            {t("route.start")}
          </button>
        </div>
      </article>
    </div>
  );
};
