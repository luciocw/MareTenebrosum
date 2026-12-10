import { Hotkey } from "./Hotkey.tsx";
import { HOTKEY_MORE } from "../state/hotkeys.ts";
import {
  SERVICE_TURNS,
  amountOf,
  cargoOf,
  colonyAt,
  foundColonyBlocker,
  GOODS,
  findPlayer,
  chebyshevDistance,
  relationOf,
  toolsCarried,
  idleUnits,
  starvingColonies,
  isHighSeas,
  maxMoves,
  isWaterAt,
  MOVE_STEP,
  terrainAt,
  UNIT_INFO,
  unitsAt,
  type GameState,
  type Unit
} from "@mare/engine";
import { useState, type Dispatch } from "react";
import { goodIcon } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { EUROPE_PORT_KEYS, GOOD_NAME_KEYS, TERRAIN_NAME_KEYS, unitTitleKey } from "../i18n/names.ts";
import { loadPanelCollapsed, savePanelCollapsed } from "../state/panelPrefs.ts";
import type { JournalEntry, UiAction } from "../state/uiReducer.ts";
import { Journal } from "./Journal.tsx";
import { ActionSheet } from "./ActionSheet.tsx";
import { orderActions } from "./orderActions.ts";

interface OrdersPanelProps {
  readonly game: GameState;
  readonly selected: Unit | null;
  readonly journal: readonly JournalEntry[];
  readonly confirmEndTurn: boolean;
  readonly actionSheetOpen: boolean;
  readonly canUndo: boolean;
  readonly dispatch: Dispatch<UiAction>;
}

/** Ordens que cabem no painel antes do botão "Mais": no celular e no computador. */
const MOBILE_INLINE = 2;
const DESKTOP_INLINE = 6;

/** Movimento em passos inteiros (3 pontos = 1 passo). */
const steps = (points: number): number => Math.ceil(points / MOVE_STEP);

/**
 * Painel inferior em forma de livro-razão: diário de bordo, a unidade
 * selecionada e as ordens. O botão de fim de turno é um selo de cera,
 * sempre ao alcance do polegar.
 */
export const OrdersPanel = ({ game, selected, journal, confirmEndTurn, actionSheetOpen, canUndo, dispatch }: OrdersPanelProps) => {
  const t = useTranslate();
  // Recolhido, o painel vira uma faixa (unidade e fim do turno) e devolve o mapa; os atalhos continuam valendo.
  const [collapsed, setCollapsed] = useState(loadPanelCollapsed);
  const terrain = selected === null ? null : terrainAt(game.map, selected.position);
  const cargo = selected === null ? [] : cargoOf(game, selected.id);
  const slots = selected === null ? 0 : UNIT_INFO[selected.kind].cargoSlots;
  const colonyHere = selected === null ? null : colonyAt(game, selected.position);
  // Servos e condenados também veem o botão: ao tocar, o diário explica por que não podem fundar.
  const foundBlocker = selected === null ? "unit-not-found" : foundColonyBlocker(game, selected.id);
  const canFound = foundBlocker === null || foundBlocker === "bound-cannot-found";
  const inPort = selected !== null && !isWaterAt(game.map, selected.position);
  const canSailToEurope = selected !== null && UNIT_INFO[selected.kind].domain === "sea" && isHighSeas(game, selected);
  const idle = idleUnits(game);
  const starving = starvingColonies(game, game.currentPlayerId);
  const homePort = t(EUROPE_PORT_KEYS[findPlayer(game, game.currentPlayerId)?.nation ?? "portugal"]);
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

  const actions = orderActions({
    t,
    game,
    selected,
    dispatch,
    canSailToEurope,
    canFound,
    colonyHere,
    shipsHere,
    isColonist,
    ownColonyHere,
    tools,
    slots,
    rivalColonies,
    goodsAboard,
    canFortify,
    inPort,
    cargo,
    canUndo,
    homePort
  });

  return (
    <footer className={`ledger${collapsed ? " ledger--collapsed" : ""}`}>
      <button
        type="button"
        className="ledger__toggle"
        onClick={(event) => {
          setCollapsed(!collapsed);
          savePanelCollapsed(!collapsed);
          // Solta o foco: senão a barra de espaço (fim do turno) acionaria a aba de novo.
          event.currentTarget.blur();
        }}
        aria-expanded={!collapsed}
        aria-label={t(collapsed ? "hud.expand" : "hud.collapse")}
        title={t(collapsed ? "hud.expand" : "hud.collapse")}
      >
        {collapsed ? "▴" : "▾"}
      </button>
      <Journal entries={journal} />

      <div className="ledger__body">
        {selected === null ? (
          <p className="ledger__empty">{t("hud.noSelection")}</p>
        ) : (
          <div className="ledger__unit">
            <h2 className="ledger__unit-name">{t(unitTitleKey(game.campaign, selected))}</h2>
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
            {selected.movesLeft === 0 && selected.owner === game.currentPlayerId && selected.task === null && !selected.fortified && (
              <p className="ledger__note">{t(UNIT_INFO[selected.kind].domain === "land" ? "hud.noMovesLand" : "hud.noMoves")}</p>
            )}
            {selected.kind === "colonist" && selected.origin !== "free" && (
              <p className="ledger__note">
                {t(`recruit.${selected.origin}`)}
                {SERVICE_TURNS[selected.origin] !== null &&
                  ` · ${t("origin.service", { done: selected.service, needed: SERVICE_TURNS[selected.origin] ?? 0 })}`}
              </p>
            )}
            {selected.practice !== null && selected.skill === null && (
              <p className="ledger__note">
                {t("origin.practice", { turns: selected.practice.turns, good: t(GOOD_NAME_KEYS[selected.practice.good]) })}
              </p>
            )}
            {selected.repair > 0 && <p className="ledger__note">{t("hud.repair", { turns: selected.repair })}</p>}
            {selected.escort !== null && <p className="ledger__note">{t("hud.escorting")}</p>}
            {selected.fortified && <p className="ledger__note">{t("hud.fortified")}</p>}
            {selected.exploring && <p className="ledger__note">{t("hud.exploring")}</p>}
            {selected.roadTo !== null && (
              <p className="ledger__note">{t("hud.roadTo", { colony: colonyAt(game, selected.roadTo)?.name ?? "" })}</p>
            )}
            {selected.sailHome && <p className="ledger__note">{t("hud.sailingHome")}</p>}
            {selected.route !== null && (
              <p className="ledger__note">
                {t("hud.onRoute", {
                  stop: (() => {
                    const target = selected.route.stops[selected.route.next]?.target;
                    if (target === "europe") return t("route.europe", { port: homePort });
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
                    <button
                      key={unit.id}
                      type="button"
                      className="ink-button ink-button--small"
                      onClick={() => dispatch({ type: "select", unitId: unit.id })}
                      aria-label={`${t(unitTitleKey(game.campaign, unit))} · ${t("action.select")}`}
                    >
                      {t(unitTitleKey(game.campaign, unit))}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        <div className="ledger__actions">
          {actions.map((action, index) => (
            <button
              key={action.key}
              type="button"
              className={`ink-button${action.primary ? " ink-button--primary" : ""}${index >= MOBILE_INLINE ? " action--overflow-mobile" : ""}${index >= DESKTOP_INLINE ? " action--overflow" : ""}`}
              onClick={action.run}
              disabled={action.disabled === true}
              aria-keyshortcuts={action.hotkey}
            >
              {action.label}
              <Hotkey letter={action.hotkey} />
            </button>
          ))}
          {actions.length > MOBILE_INLINE && (
            <button
              type="button"
              className={`ink-button ledger__more${actions.length <= DESKTOP_INLINE ? " ledger__more--mobile" : ""}`}
              onClick={() => dispatch({ type: "openActions" })}
              aria-haspopup="dialog"
              aria-keyshortcuts={HOTKEY_MORE}
            >
              ⋯ {t("action.more")}
              <Hotkey letter={HOTKEY_MORE} />
            </button>
          )}
        </div>

        <div className="ledger__seal">
          <button
            type="button"
            className={`wax-seal${idle.length === 0 ? " wax-seal--ready" : ""}`}
            onClick={() => dispatch({ type: "requestEndTurn" })}
            aria-keyshortcuts="Space"
          >
            {t("action.endTurn")}
            <Hotkey letter={t("keys.space")} />
          </button>
          {idle.length > 0 && <span className="ledger__idle">{t("hud.idleCount", { count: idle.length })}</span>}
        </div>
        {confirmEndTurn && (idle.length > 0 || starving.length > 0) && (
          <div className="end-turn-warning" role="alert">
            {starving.length > 0 && <p className="end-turn-warning__famine">{t("endTurn.famine", { colonies: starving.map((c) => c.name).join(", ") })}</p>}
            {idle.length > 0 && <p>{t("endTurn.warning", { units: idle.map((unit) => t(unitTitleKey(game.campaign, unit))).join(", ") })}</p>}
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
      {actionSheetOpen && (
        <ActionSheet
          title={selected === null ? t("action.more") : t(unitTitleKey(game.campaign, selected))}
          actions={actions}
          onClose={() => dispatch({ type: "closeActions" })}
        />
      )}
    </footer>
  );
};
