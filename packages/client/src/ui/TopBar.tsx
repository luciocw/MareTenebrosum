import type { NationId } from "@mare/engine";
import { goldIcon } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { Flag } from "./Flag.tsx";

interface TopBarProps {
  readonly nation: NationId;
  readonly year: number;
  readonly turn: number;
  readonly gold: number;
  readonly taxRate: number;
  readonly onEurope: () => void;
  readonly onDiplomacy: () => void;
  readonly onCouncil: () => void;
  readonly onNewGame: () => void;
  readonly onZoom: (step: number) => void;
}

export const TopBar = ({ nation, year, turn, gold, taxRate, onEurope, onDiplomacy, onCouncil, onNewGame, onZoom }: TopBarProps) => {
  const t = useTranslate();
  return (
    <header className="topbar">
      <div className="topbar__crown">
        <Flag nation={nation} scale={2} />
        <span className="topbar__nation">{t(`nation.${nation}`)}</span>
        <span className="topbar__gold numeral" title={t("hud.gold")}>
          <img className="pixel-icon" src={goldIcon()} width={14} height={14} alt={t("hud.gold")} /> {gold}
        </span>
        <span className="topbar__tax">{t("hud.tax", { rate: taxRate })}</span>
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
        <button type="button" className="ink-button" onClick={onEurope} aria-label={t("hud.europe")}>
          <span className="label-long">{t("hud.europe")}</span>
          <span className="label-short">⚓</span>
        </button>
        <button type="button" className="ink-button" onClick={onCouncil} aria-label={t("hud.council")}>
          <span className="label-long">{t("hud.council")}</span>
          <span className="label-short">⚜</span>
        </button>
        <button type="button" className="ink-button topbar__diplomacy" onClick={onDiplomacy} aria-label={t("hud.diplomacy")}>
          <span className="label-long">{t("hud.diplomacy")}</span>
          <span className="label-short">⚔</span>
        </button>
        <button type="button" className="ink-button topbar__new" onClick={onNewGame} aria-label={t("action.newGame")}>
          <span className="label-long">{t("action.newGame")}</span>
          <span className="label-short">{t("action.newGameShort")}</span>
        </button>
      </div>
    </header>
  );
};
