import { useTranslate } from "../i18n/i18n.tsx";
import type { GameState } from "@mare/engine";
import { AchievementsList } from "./AchievementsList.tsx";
import { SaveExport } from "./SaveTransfer.tsx";
import { LanguagePicker } from "./LanguagePicker.tsx";

interface GameMenuProps {
  readonly soundOn: boolean;
  readonly onToggleSound: () => void;
  readonly onResetHints: () => void;
  readonly onKeyboardHelp: () => void;
  readonly onNewGame: () => void;
  readonly onExit: () => void;
  readonly onClose: () => void;
  readonly game: GameState;
}

/** Menu do jogo: som, dicas e nova partida. */
export const GameMenu = ({ soundOn, onToggleSound, onResetHints, onKeyboardHelp, onNewGame, onExit, onClose, game }: GameMenuProps) => {
  const t = useTranslate();
  return (
    <div className="letter-backdrop" role="dialog" aria-label={t("menu.title")} onClick={onClose}>
      <nav className="letter game-menu" onClick={(event) => event.stopPropagation()}>
        <h1 className="letter__title">{t("menu.title")}</h1>
        <LanguagePicker />
        <button type="button" className="ink-button" aria-pressed={soundOn} onClick={onToggleSound}>
          {t(soundOn ? "menu.soundOn" : "menu.soundOff")}
        </button>
        <button type="button" className="ink-button" onClick={onKeyboardHelp}>
          {t("keys.open")}
        </button>
        <SaveExport game={game} />
        <details className="game-menu__achievements">
          <summary className="ink-button">{t("ach.title")}</summary>
          <AchievementsList />
        </details>
        <button type="button" className="ink-button" onClick={onResetHints}>
          {t("menu.hints")}
        </button>
        <button type="button" className="ink-button" onClick={onNewGame}>
          {t("action.newGame")}
        </button>
        <button type="button" className="ink-button" onClick={onExit}>
          {t("menu.exit")}
        </button>
        <button type="button" className="wax-seal wax-seal--wide" onClick={onClose}>
          {t("menu.close")}
        </button>
      </nav>
    </div>
  );
};
