import { Hotkey } from "./Hotkey.tsx";
import { HOTKEY_COUNCIL, HOTKEY_DIPLOMACY, HOTKEY_EUROPE } from "../state/hotkeys.ts";
import type { NationId, Season, Weather } from "@mare/engine";
import { goldIcon } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { EUROPE_PORT_KEYS } from "../i18n/names.ts";
import { Flag } from "./Flag.tsx";

interface TopBarProps {
  readonly nation: NationId;
  readonly year: number;
  readonly turn: number;
  readonly season: Season;
  /** Efeito da estação nesta campanha, ou null. */
  readonly weather: Weather;
  /** Último turno da expedição, ou null na partida completa. */
  readonly lastTurn: number | null;
  readonly gold: number;
  readonly taxRate: number;
  readonly onEurope: () => void;
  readonly onDiplomacy: () => void;
  readonly onCouncil: () => void;
  readonly onMenu: () => void;
  readonly onZoom: (step: number) => void;
}

export const TopBar = ({ nation, year, turn, season, weather, lastTurn, gold, taxRate, onEurope, onDiplomacy, onCouncil, onMenu, onZoom }: TopBarProps) => {
  const t = useTranslate();
  const port = t(EUROPE_PORT_KEYS[nation]);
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
        <span className="topbar__year">
          <span className="year-long">{t("hud.year", { year })}</span>
          <span className="year-short">{year}</span>
        </span>
        <span className="topbar__turn">
          {lastTurn === null ? t("hud.turn", { turn }) : t("hud.turnOf", { turn: Math.min(turn, lastTurn), last: lastTurn })}
          {" · "}
          <span
            className={`topbar__season${weather === null ? "" : " topbar__season--harsh"}`}
            title={weather === null ? undefined : t(`weather.${weather}.hint`)}
          >
            {t(`season.${season}`)}
          </span>
        </span>
      </div>
      <div className="topbar__tools">
        <button type="button" className="ink-button ink-button--icon" onClick={() => onZoom(-1)} aria-label="−">
          −
        </button>
        <button type="button" className="ink-button ink-button--icon" onClick={() => onZoom(1)} aria-label="+">
          +
        </button>
        <button type="button" className="ink-button" onClick={onEurope} aria-keyshortcuts={HOTKEY_EUROPE} aria-label={t("hud.europe", { port })}>
          <span className="label-long">{t("hud.europe", { port })}</span>
          <span className="label-short topbar__short">
            <span className="topbar__glyph" aria-hidden="true">⚓</span>
            <span className="topbar__caption">{t("hud.short.europe")}</span>
          </span>
          <Hotkey letter={HOTKEY_EUROPE} />
        </button>
        <button type="button" className="ink-button" onClick={onCouncil} aria-keyshortcuts={HOTKEY_COUNCIL} aria-label={t("hud.council")}>
          <span className="label-long">{t("hud.council")}</span>
          <span className="label-short topbar__short">
            <span className="topbar__glyph" aria-hidden="true">⚜</span>
            <span className="topbar__caption">{t("hud.short.council")}</span>
          </span>
          <Hotkey letter={HOTKEY_COUNCIL} />
        </button>
        <button type="button" className="ink-button topbar__diplomacy" onClick={onDiplomacy} aria-keyshortcuts={HOTKEY_DIPLOMACY} aria-label={t("hud.diplomacy")}>
          <span className="label-long">{t("hud.diplomacy")}</span>
          <span className="label-short topbar__short">
            <span className="topbar__glyph" aria-hidden="true">✉</span>
            <span className="topbar__caption">{t("hud.short.diplomacy")}</span>
          </span>
          <Hotkey letter={HOTKEY_DIPLOMACY} />
        </button>
        <button type="button" className="ink-button topbar__new" onClick={onMenu} aria-label={t("menu.open")}>
          ☰
        </button>
      </div>
    </header>
  );
};
