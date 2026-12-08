import { cargoOf, terrainAt, UNIT_INFO, MOVE_STEP, type GameState, type Unit } from "@mare/engine";
import { useTranslate } from "../i18n/i18n.tsx";
import type { JournalEntry } from "../state/uiReducer.ts";

interface OrdersPanelProps {
  readonly game: GameState;
  readonly selected: Unit | null;
  readonly journal: JournalEntry | null;
  readonly onSelect: (unitId: string) => void;
  readonly onNext: () => void;
  readonly onSkip: () => void;
  readonly onCancelOrder: () => void;
  readonly onEndTurn: () => void;
}

/** Movimento em passos inteiros (3 pontos = 1 passo). */
const steps = (points: number): number => Math.ceil(points / MOVE_STEP);

/**
 * Painel inferior em forma de livro-razão: diário de bordo, a unidade
 * selecionada e as ordens. O botão de fim de turno é um selo de cera,
 * sempre ao alcance do polegar.
 */
export const OrdersPanel = ({ game, selected, journal, onSelect, onNext, onSkip, onCancelOrder, onEndTurn }: OrdersPanelProps) => {
  const t = useTranslate();
  const terrain = selected === null ? null : terrainAt(game.map, selected.position);
  const cargo = selected === null ? [] : cargoOf(game, selected.id);
  const slots = selected === null ? 0 : UNIT_INFO[selected.kind].cargoSlots;

  return (
    <footer className="ledger">
      {journal !== null && (
        <p className="ledger__journal">
          <span className="ledger__journal-title">{t("journal.title")}</span>
          {t(journal.key, journal.params)}
        </p>
      )}

      <div className="ledger__body">
        {selected === null ? (
          <p className="ledger__empty">{t("hud.noSelection")}</p>
        ) : (
          <div className="ledger__unit">
            <h2 className="ledger__unit-name">{t(`unit.${selected.kind}`)}</h2>
            <dl className="ledger__rows">
              <dt>{t("hud.moves")}</dt>
              <dd className="numeral">
                {steps(selected.movesLeft)}/{steps(UNIT_INFO[selected.kind].moves)}
              </dd>
              {terrain !== null && (
                <>
                  <dt>{selected.carriedBy === null ? t("hud.location") : t("hud.aboard")}</dt>
                  <dd>{t(`terrain.${terrain}`)}</dd>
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
                    <button key={unit.id} type="button" className="ink-button ink-button--small" onClick={() => onSelect(unit.id)}>
                      {t(`unit.${unit.kind}`)} · {t("action.select")}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        <div className="ledger__actions">
          {selected?.destination != null && (
            <button type="button" className="ink-button" onClick={onCancelOrder}>
              {t("action.cancelOrder")}
            </button>
          )}
          <button type="button" className="ink-button" onClick={onSkip} disabled={selected === null}>
            {t("action.skip")}
          </button>
          <button type="button" className="ink-button" onClick={onNext}>
            {t("action.next")}
          </button>
        </div>

        <button
          type="button"
          className={`wax-seal${selected === null ? " wax-seal--ready" : ""}`}
          onClick={onEndTurn}
        >
          {t("action.endTurn")}
        </button>
      </div>
    </footer>
  );
};
