import type { NationId } from "@mare/engine";
import { useTranslate } from "../i18n/i18n.tsx";
import { Flag } from "./Flag.tsx";

interface TopBarProps {
  readonly nation: NationId;
  readonly year: number;
  readonly turn: number;
  readonly onNewGame: () => void;
  readonly onZoom: (step: number) => void;
}

export const TopBar = ({ nation, year, turn, onNewGame, onZoom }: TopBarProps) => {
  const t = useTranslate();
  return (
    <header className="topbar">
      <div className="topbar__crown">
        <Flag nation={nation} scale={2} />
        <span className="topbar__nation">{t(`nation.${nation}`)}</span>
      </div>
      <div className="topbar__date">
        <span className="topbar__year">{t("hud.year", { year })}</span>
        <span className="topbar__turn">{t("hud.turn", { turn })}</span>
      </div>
      <div className="topbar__tools">
        <button type="button" className="ink-button ink-button--icon" onClick={() => onZoom(-1)} aria-label="−">
          −
        </button>
        <button type="button" className="ink-button ink-button--icon" onClick={() => onZoom(1)} aria-label="+">
          +
        </button>
        <button type="button" className="ink-button" onClick={onNewGame}>
          {t("action.newGame")}
        </button>
      </div>
    </header>
  );
};
