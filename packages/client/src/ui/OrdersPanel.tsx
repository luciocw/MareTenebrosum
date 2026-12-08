import {
  cargoOf,
  colonyAt,
  foundColonyBlocker,
  isWaterAt,
  MOVE_STEP,
  terrainAt,
  UNIT_INFO,
  unitsAt,
  type GameState,
  type Unit
} from "@mare/engine";
import type { Dispatch } from "react";
import { useTranslate, type Translate } from "../i18n/i18n.tsx";
import { TERRAIN_NAME_KEYS, UNIT_NAME_KEYS } from "../i18n/names.ts";
import type { JournalEntry, UiAction } from "../state/uiReducer.ts";

interface OrdersPanelProps {
  readonly game: GameState;
  readonly selected: Unit | null;
  readonly journal: readonly JournalEntry[];
  readonly dispatch: Dispatch<UiAction>;
}

/** Movimento em passos inteiros (3 pontos = 1 passo). */
const steps = (points: number): number => Math.ceil(points / MOVE_STEP);

export const translateEntry = (t: Translate, entry: JournalEntry): string => {
  const translated: Record<string, string | number> = { ...entry.params };
  for (const [name, key] of Object.entries(entry.keyParams ?? {})) translated[name] = t(key);
  return t(entry.key, translated);
};

/**
 * Painel inferior em forma de livro-razão: diário de bordo, a unidade
 * selecionada e as ordens. O botão de fim de turno é um selo de cera,
 * sempre ao alcance do polegar.
 */
export const OrdersPanel = ({ game, selected, journal, dispatch }: OrdersPanelProps) => {
  const t = useTranslate();
  const terrain = selected === null ? null : terrainAt(game.map, selected.position);
  const cargo = selected === null ? [] : cargoOf(game, selected.id);
  const slots = selected === null ? 0 : UNIT_INFO[selected.kind].cargoSlots;
  const colonyHere = selected === null ? null : colonyAt(game, selected.position);
  const canFound = selected !== null && foundColonyBlocker(game, selected.id) === null;
  const inPort = selected !== null && !isWaterAt(game.map, selected.position);
  const shipsHere =
    selected === null || selected.carriedBy !== null || UNIT_INFO[selected.kind].domain !== "land"
      ? []
      : unitsAt(game, selected.position).filter(
          (unit) => unit.owner === selected.owner && UNIT_INFO[unit.kind].cargoSlots > cargoOf(game, unit.id).length
        );

  return (
    <footer className="ledger">
      {journal.length > 0 && (
        <div className="ledger__journal">
          <span className="ledger__journal-title">{t("journal.title")}</span>
          {journal.map((entry, index) => (
            <p key={index}>{translateEntry(t, entry)}</p>
          ))}
        </div>
      )}

      <div className="ledger__body">
        {selected === null ? (
          <p className="ledger__empty">{t("hud.noSelection")}</p>
        ) : (
          <div className="ledger__unit">
            <h2 className="ledger__unit-name">{t(UNIT_NAME_KEYS[selected.kind])}</h2>
            <dl className="ledger__rows">
              <dt>{t("hud.moves")}</dt>
              <dd className="numeral">
                {steps(selected.movesLeft)}/{steps(UNIT_INFO[selected.kind].moves)}
              </dd>
              {terrain !== null && (
                <>
                  <dt>{selected.carriedBy === null ? t("hud.location") : t("hud.aboard")}</dt>
                  <dd>{colonyHere?.name ?? t(TERRAIN_NAME_KEYS[terrain])}</dd>
                </>
              )}
            </dl>
            {selected.destination !== null && <p className="ledger__note">{t("hud.onOrders")}</p>}

            {slots > 0 && (
              <div className="ledger__cargo">
                <span className="ledger__cargo-title">
                  {t("hud.cargo")} <span className="numeral">{cargo.length}/{slots}</span>
                </span>
                {cargo.length === 0 ? (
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
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "skipUnit" })} disabled={selected === null}>
            {t("action.skip")}
          </button>
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "nextUnit" })}>
            {t("action.next")}
          </button>
        </div>

        <button
          type="button"
          className={`wax-seal${selected === null ? " wax-seal--ready" : ""}`}
          onClick={() => dispatch({ type: "endTurn" })}
        >
          {t("action.endTurn")}
        </button>
      </div>
    </footer>
  );
};
