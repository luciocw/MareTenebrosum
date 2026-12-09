import {
  amountOf,
  cargoOf,
  colonyAt,
  foundColonyBlocker,
  GOODS,
  chebyshevDistance,
  relationOf,
  pioneerBlocker,
  toolsCarried,
  idleUnits,
  isHighSeas,
  maxMoves,
  isWaterAt,
  MOVE_STEP,
  terrainAt,
  UNIT_INFO,
  unitsAt,
  type GameState,
  type PioneerWork,
  type Unit
} from "@mare/engine";
import type { Dispatch } from "react";
import { goodIcon } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { GOOD_NAME_KEYS, SKILL_KEYS, TERRAIN_NAME_KEYS, UNIT_NAME_KEYS } from "../i18n/names.ts";
import type { JournalEntry, UiAction } from "../state/uiReducer.ts";
import { Journal } from "./Journal.tsx";

interface OrdersPanelProps {
  readonly game: GameState;
  readonly selected: Unit | null;
  readonly journal: readonly JournalEntry[];
  readonly confirmEndTurn: boolean;
  readonly dispatch: Dispatch<UiAction>;
}

const PIONEER_ACTIONS: readonly PioneerWork[] = ["road", "plow", "clear"];

/** Movimento em passos inteiros (3 pontos = 1 passo). */
const steps = (points: number): number => Math.ceil(points / MOVE_STEP);

/**
 * Painel inferior em forma de livro-razão: diário de bordo, a unidade
 * selecionada e as ordens. O botão de fim de turno é um selo de cera,
 * sempre ao alcance do polegar.
 */
export const OrdersPanel = ({ game, selected, journal, confirmEndTurn, dispatch }: OrdersPanelProps) => {
  const t = useTranslate();
  const terrain = selected === null ? null : terrainAt(game.map, selected.position);
  const cargo = selected === null ? [] : cargoOf(game, selected.id);
  const slots = selected === null ? 0 : UNIT_INFO[selected.kind].cargoSlots;
  const colonyHere = selected === null ? null : colonyAt(game, selected.position);
  const canFound = selected !== null && foundColonyBlocker(game, selected.id) === null;
  const inPort = selected !== null && !isWaterAt(game.map, selected.position);
  const canSailToEurope = selected !== null && UNIT_INFO[selected.kind].domain === "sea" && isHighSeas(game, selected);
  const idle = idleUnits(game);
  // Colônias rivais vizinhas, em paz: dá para vender a elas.
  const rivalColonies =
    selected === null
      ? []
      : game.colonies.filter(
          (c) =>
            c.owner !== selected.owner &&
            chebyshevDistance(c.position, selected.position) <= 1 &&
            relationOf(game, selected.owner, c.owner)?.stance === "peace"
        );
  const isColonist = selected !== null && selected.kind === "colonist" && selected.carriedBy === null && selected.work === null;
  const tools = selected === null ? 0 : toolsCarried(selected);
  const ownColonyHere = colonyHere !== null && selected !== null && colonyHere.owner === selected.owner;
  const canFortify = selected !== null && UNIT_INFO[selected.kind].domain === "land" && selected.carriedBy === null && selected.work === null;
  const goodsAboard = selected === null ? [] : GOODS.filter((good) => amountOf(selected.goods, good) > 0);
  const shipsHere =
    selected === null || selected.carriedBy !== null || UNIT_INFO[selected.kind].domain !== "land"
      ? []
      : unitsAt(game, selected.position).filter(
          (unit) => unit.owner === selected.owner && UNIT_INFO[unit.kind].cargoSlots > cargoOf(game, unit.id).length
        );

  return (
    <footer className="ledger">
      <Journal entries={journal} />

      <div className="ledger__body">
        {selected === null ? (
          <p className="ledger__empty">{t("hud.noSelection")}</p>
        ) : (
          <div className="ledger__unit">
            <h2 className="ledger__unit-name">{selected.skill === null ? t(UNIT_NAME_KEYS[selected.kind]) : t(SKILL_KEYS[selected.skill])}</h2>
            <dl className="ledger__rows">
              <dt>{t("hud.moves")}</dt>
              <dd className="numeral">
                {steps(selected.movesLeft)}/{steps(maxMoves(game, selected))}
              </dd>
              {terrain !== null && (
                <>
                  <dt>{selected.carriedBy === null ? t("hud.location") : t("hud.aboard")}</dt>
                  <dd>{colonyHere?.name ?? t(TERRAIN_NAME_KEYS[terrain])}</dd>
                </>
              )}
            </dl>
            {selected.destination !== null && <p className="ledger__note">{t("hud.onOrders")}</p>}
            {selected.fortified && <p className="ledger__note">{t("hud.fortified")}</p>}
            {selected.route !== null && (
              <p className="ledger__note">
                {t("hud.onRoute", {
                  stop: (() => {
                    const target = selected.route.stops[selected.route.next]?.target;
                    if (target === "europe") return t("route.europe");
                    return game.colonies.find((c) => c.id === target)?.name ?? "?";
                  })()
                })}
              </p>
            )}
            {selected.task !== null && (
              <p className="ledger__note">{t(`hud.task.${selected.task.kind}`, { turns: selected.task.turnsLeft })}</p>
            )}
            {selected.kind === "colonist" && tools > 0 && (
              <p className="ledger__note">
                <img className="pixel-icon" src={goodIcon("tools")} width={12} height={12} alt="" /> {t("hud.tools")}: {tools}
              </p>
            )}

            {slots > 0 && (
              <div className="ledger__cargo">
                <span className="ledger__cargo-title">
                  {t("hud.cargo")} <span className="numeral">{cargo.length}/{slots}</span>
                </span>
                {goodsAboard.map((good) => (
                  <span key={good} className="numeral cargo-chip">
                    <img className="pixel-icon" src={goodIcon(good)} width={14} height={14} alt="" /> {amountOf(selected?.goods ?? {}, good)}
                  </span>
                ))}
                {cargo.length === 0 && goodsAboard.length === 0 ? (
                  <span className="ledger__note">{t("hud.cargoEmpty")}</span>
                ) : (
                  cargo.map((unit) => (
                    <span key={unit.id} className="ledger__cargo-item">
                      <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "select", unitId: unit.id })}>
                        {t(UNIT_NAME_KEYS[unit.kind])} · {t("action.select")}
                      </button>
                      {inPort && (
                        <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "unload", unitId: unit.id })}>
                          {t("action.unload")}
                        </button>
                      )}
                    </span>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        <div className="ledger__actions">
          {canSailToEurope && (
            <button type="button" className="ink-button ink-button--primary" onClick={() => dispatch({ type: "sailToEurope" })}>
              {t("action.sailToEurope")}
            </button>
          )}
          {canFound && (
            <button type="button" className="ink-button ink-button--primary" onClick={() => dispatch({ type: "foundColony" })}>
              {t("colony.found")}
            </button>
          )}
          {colonyHere !== null && colonyHere.owner === game.currentPlayerId && (
            <button type="button" className="ink-button ink-button--primary" onClick={() => dispatch({ type: "openColony", colonyId: colonyHere.id })}>
              {t("colony.open")}
            </button>
          )}
          {selected !== null &&
            shipsHere.map((ship) => (
              <button key={ship.id} type="button" className="ink-button" onClick={() => dispatch({ type: "board", unitId: selected.id, shipId: ship.id })}>
                {t("action.board")} · {t(UNIT_NAME_KEYS[ship.kind])}
              </button>
            ))}
          {selected?.destination != null && (
            <button type="button" className="ink-button" onClick={() => dispatch({ type: "cancelOrder" })}>
              {t("action.cancelOrder")}
            </button>
          )}
          {isColonist && ownColonyHere && tools < 100 && (
            <button type="button" className="ink-button" onClick={() => dispatch({ type: "equipPioneer" })}>
              {t("action.equip")}
            </button>
          )}
          {isColonist &&
            tools > 0 &&
            selected.task === null &&
            PIONEER_ACTIONS.filter((work) => pioneerBlocker(game, selected, work) === null).map((work) => (
              <button key={work} type="button" className="ink-button" onClick={() => dispatch({ type: "pioneerWork", work })}>
                {t(`action.${work}`)}
              </button>
            ))}
          {selected !== null && slots > 0 && selected.carriedBy === null && (
            <button
              type="button"
              className="ink-button"
              onClick={() => dispatch({ type: selected.route === null ? "openRouteEditor" : "stopRoute" })}
            >
              {t(selected.route === null ? "action.route" : "action.stopRoute")}
            </button>
          )}
          {selected !== null &&
            slots > 0 &&
            selected.carriedBy === null &&
            rivalColonies.flatMap((colony) =>
              goodsAboard.map((good) => (
                <button
                  key={`${colony.id}-${good}`}
                  type="button"
                  className="ink-button"
                  onClick={() => dispatch({ type: "sellToRival", colonyId: colony.id, good })}
                >
                  {t("orders.sellToRival", { good: t(GOOD_NAME_KEYS[good]).toLowerCase(), colony: colony.name })}
                </button>
              ))
            )}
          {canFortify && (
            <button type="button" className="ink-button" onClick={() => dispatch({ type: "toggleFortify" })}>
              {t(selected.fortified ? "action.unfortify" : "action.fortify")}
            </button>
          )}
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "skipUnit" })} disabled={selected === null}>
            {t("action.skip")}
          </button>
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "nextUnit" })}>
            {t("action.next")}
          </button>
        </div>

        <div className="ledger__seal">
          <button
            type="button"
            className={`wax-seal${idle.length === 0 ? " wax-seal--ready" : ""}`}
            onClick={() => dispatch({ type: "requestEndTurn" })}
          >
            {t("action.endTurn")}
          </button>
          {idle.length > 0 && <span className="ledger__idle numeral">{t("hud.idleCount", { count: idle.length })}</span>}
        </div>
        {confirmEndTurn && idle.length > 0 && (
          <div className="end-turn-warning" role="alert">
            <p>{t("endTurn.warning", { units: idle.map((unit) => t(UNIT_NAME_KEYS[unit.kind])).join(", ") })}</p>
            <div className="end-turn-warning__actions">
              <button type="button" className="ink-button" onClick={() => dispatch({ type: "cancelEndTurn" })}>
                {t("endTurn.goTo")}
              </button>
              <button type="button" className="ink-button ink-button--primary" onClick={() => dispatch({ type: "endTurn" })}>
                {t("endTurn.confirm")}
              </button>
            </div>
          </div>
        )}
      </div>
    </footer>
  );
};
